import { createHmac } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import { desc, eq, sql } from "drizzle-orm";
import {
  auditLogs,
  getDb,
  notifications,
  promotionalTokenBalances,
  promotionalTokenLedger,
  referralAttributions,
  referralProfiles,
  users,
} from "@pro/database";
import { canonicalizeEmail, env, randomCode, resolveDailyFreeEligibleId, safeEqual } from "@pro/shared";
import { getNumber, getSetting } from "./settings.js";
import { eventHub } from "./events.js";

export const REFERRAL_COOKIE_NAME = "pro_ref";
export const REFERRAL_COOKIE_TTL_SEC = 30 * 24 * 3600;
export const DEFAULT_REFERRAL_REWARD_TOKENS = 1_000_000;
export const DEFAULT_REFERRAL_ELIGIBLE_MODELS = [
  "deepseek-v4.1-flash",
  "qwen3.8-27b",
  "gpt-oss-20b",
  "ling-3.1-flash",
] as const;

const REFERRAL_CODE_REGEX = /^[A-Z2-9]{6,20}$/;

function signReferralPayload(payload: string): string {
  return createHmac("sha256", env.authSecret).update(`prorouter:ref:v1:${payload}`).digest("base64url");
}

export function buildSignedReferralCookie(code: string, nowSec = Math.floor(Date.now() / 1000)): string {
  const clean = code.trim().toUpperCase();
  const payload = `${clean}.${nowSec}`;
  const sig = signReferralPayload(payload);
  return `${payload}.${sig}`;
}

export function parseSignedReferralCookie(raw: string | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const parts = raw.trim().split(".");
  if (parts.length !== 3) return null;
  const [code, tsStr, sig] = parts as [string, string, string];
  if (!REFERRAL_CODE_REGEX.test(code)) return null;
  const ts = Number(tsStr);
  if (!Number.isFinite(ts) || ts <= 0) return null;
  const ageSec = Math.floor(Date.now() / 1000) - ts;
  if (ageSec < -300 || ageSec > REFERRAL_COOKIE_TTL_SEC) return null;

  const expected = signReferralPayload(`${code}.${tsStr}`);
  if (!safeEqual(sig, expected)) return null;
  return code;
}

export function setReferralCookie(reply: FastifyReply, code: string) {
  const value = buildSignedReferralCookie(code);
  reply.setCookie(REFERRAL_COOKIE_NAME, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.isProd,
    path: "/",
    maxAge: REFERRAL_COOKIE_TTL_SEC,
  });
}

export function clearReferralCookie(reply: FastifyReply) {
  reply.clearCookie(REFERRAL_COOKIE_NAME, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.isProd,
    path: "/",
  });
}

export function getPublicAppBaseUrl(): string {
  const configured = (process.env.NEXT_PUBLIC_APP_URL || env.webBaseUrl || "https://www.prorouter.in").trim();
  return configured.replace(/\/+$/, "");
}

export async function getReferralRewardTokens(): Promise<number> {
  const configured = await getNumber("REFERRAL_REWARD_TOKENS", DEFAULT_REFERRAL_REWARD_TOKENS);
  return Math.max(1, Math.round(configured));
}

export async function getConfiguredReferralEligibleModels(): Promise<string[]> {
  const raw = await getSetting<unknown>("REFERRAL_ELIGIBLE_MODELS", [...DEFAULT_REFERRAL_ELIGIBLE_MODELS]);
  if (Array.isArray(raw)) {
    const cleaned = raw.map((s) => String(s).trim().toLowerCase()).filter(Boolean);
    if (cleaned.length > 0) return cleaned;
  }
  if (typeof raw === "string") {
    const cleaned = raw.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    if (cleaned.length > 0) return cleaned;
  }
  return [...DEFAULT_REFERRAL_ELIGIBLE_MODELS];
}

export async function isModelEligibleForReferralTokens(modelSlug: string, modelIsFree = false): Promise<boolean> {
  if (modelIsFree) return true;
  const normalized = modelSlug.trim().toLowerCase();
  const eligible = await getConfiguredReferralEligibleModels();
  if (eligible.includes("*") || eligible.includes(normalized)) return true;
  const canonicalDaily = resolveDailyFreeEligibleId(normalized, eligible);
  return canonicalDaily !== null;
}

/** Ensures every user has exactly one permanent, server-generated referral code. */
export async function getOrCreateReferralProfile(userId: string): Promise<{
  referralCode: string;
  sharePath: string;
  referralUrl: string;
}> {
  const db = await getDb();
  const existing = await db.select().from(referralProfiles).where(eq(referralProfiles.userId, userId));
  if (existing[0]) {
    const code = existing[0].referralCode;
    return {
      referralCode: code,
      sharePath: `/r/${code}`,
      referralUrl: `${getPublicAppBaseUrl()}/r/${code}`,
    };
  }

  for (let attempt = 0; attempt < 10; attempt++) {
    const candidate = randomCode(10);
    await db
      .insert(referralProfiles)
      .values({ userId, referralCode: candidate })
      .onConflictDoNothing();

    const row = (await db.select().from(referralProfiles).where(eq(referralProfiles.userId, userId)))[0];
    if (row) {
      return {
        referralCode: row.referralCode,
        sharePath: `/r/${row.referralCode}`,
        referralUrl: `${getPublicAppBaseUrl()}/r/${row.referralCode}`,
      };
    }
  }

  throw new Error("Could not allocate unique referral code.");
}

export async function resolveReferralCodeOwner(rawCode: string): Promise<{ userId: string; referralCode: string } | null> {
  const clean = rawCode.trim().toUpperCase();
  if (!REFERRAL_CODE_REGEX.test(clean)) return null;
  const db = await getDb();
  const rows = await db
    .select({ userId: referralProfiles.userId, referralCode: referralProfiles.referralCode })
    .from(referralProfiles)
    .where(eq(referralProfiles.referralCode, clean));
  return rows[0] ?? null;
}

export async function extractValidReferralCookieCode(request: FastifyRequest): Promise<string | null> {
  const rawCookie = request.cookies?.[REFERRAL_COOKIE_NAME];
  const parsed = parseSignedReferralCookie(rawCookie);
  if (!parsed) return null;
  const owner = await resolveReferralCodeOwner(parsed);
  return owner ? owner.referralCode : null;
}

/**
 * Attaches a pending referral attribution strictly to a newly registered account.
 * Rejects self-referrals and never attaches duplicate attributions.
 */
export async function attachReferralAttribution(params: {
  newUserId: string;
  newUserEmail?: string;
  referralCode: string | null | undefined;
}): Promise<{ attached: boolean; attributionId?: string; referrerUserId?: string }> {
  if (!params.referralCode) return { attached: false };
  const owner = await resolveReferralCodeOwner(params.referralCode);
  if (!owner) return { attached: false };

  // Block self-referrals (by user ID or canonical Gmail)
  if (owner.userId === params.newUserId) return { attached: false };

  const db = await getDb();
  if (params.newUserEmail) {
    const referrerRows = await db.select({ email: users.email }).from(users).where(eq(users.id, owner.userId));
    const referrerEmail = referrerRows[0]?.email;
    if (referrerEmail && canonicalizeEmail(referrerEmail) === canonicalizeEmail(params.newUserEmail)) {
      return { attached: false };
    }
  }

  const rewardTokens = await getReferralRewardTokens();
  const inserted = await db
    .insert(referralAttributions)
    .values({
      referrerUserId: owner.userId,
      referredUserId: params.newUserId,
      referralCode: owner.referralCode,
      status: "pending",
      rewardTokens,
    })
    .onConflictDoNothing({ target: referralAttributions.referredUserId })
    .returning();

  if (!inserted[0]) {
    return { attached: false };
  }

  return {
    attached: true,
    attributionId: inserted[0].id,
    referrerUserId: owner.userId,
  };
}

/**
 * Atomically awards 1,000,000 promotional usage tokens to the referrer once
 * the invited account completes its first verified sign-in.
 * Retry-safe and immune to concurrent callbacks or repeat sign-ins.
 */
export async function awardPendingReferralOnSignIn(referredUserId: string): Promise<{
  rewarded: boolean;
  alreadyRewarded?: boolean;
  referrerUserId?: string;
  rewardTokens?: number;
}> {
  const db = await getDb();
  const now = new Date();

  const result = await db.transaction(async (tx: any) => {
    const lockedAttr = (
      await tx
        .select()
        .from(referralAttributions)
        .where(eq(referralAttributions.referredUserId, referredUserId))
        .for("update")
    )[0];

    if (!lockedAttr) {
      return { rewarded: false };
    }
    if (lockedAttr.status === "rewarded") {
      return { rewarded: false, alreadyRewarded: true, referrerUserId: lockedAttr.referrerUserId };
    }
    if (lockedAttr.status !== "pending" || lockedAttr.referrerUserId === referredUserId) {
      return { rewarded: false };
    }

    const rewardTokens = Math.max(1, Number(lockedAttr.rewardTokens || DEFAULT_REFERRAL_REWARD_TOKENS));
    const ledgerRef = `referral_reward:${lockedAttr.id}`;

    // Double-check ledger idempotency
    const existingLedger = await tx
      .select({ id: promotionalTokenLedger.id })
      .from(promotionalTokenLedger)
      .where(eq(promotionalTokenLedger.referenceId, ledgerRef));

    if (existingLedger.length > 0) {
      await tx
        .update(referralAttributions)
        .set({ status: "rewarded", qualifiedAt: lockedAttr.qualifiedAt ?? now, rewardedAt: lockedAttr.rewardedAt ?? now })
        .where(eq(referralAttributions.id, lockedAttr.id));
      return { rewarded: false, alreadyRewarded: true, referrerUserId: lockedAttr.referrerUserId };
    }

    await tx
      .insert(promotionalTokenBalances)
      .values({
        userId: lockedAttr.referrerUserId,
        lifetimeEarnedTokens: 0,
        availableTokens: 0,
        reservedTokens: 0,
        spentTokens: 0,
        updatedAt: now,
      })
      .onConflictDoNothing({ target: promotionalTokenBalances.userId });

    const balRow = (
      await tx
        .select()
        .from(promotionalTokenBalances)
        .where(eq(promotionalTokenBalances.userId, lockedAttr.referrerUserId))
        .for("update")
    )[0]!;

    const nextAvailable = Number(balRow.availableTokens ?? 0) + rewardTokens;
    const nextLifetime = Number(balRow.lifetimeEarnedTokens ?? 0) + rewardTokens;

    await tx
      .update(promotionalTokenBalances)
      .set({
        lifetimeEarnedTokens: nextLifetime,
        availableTokens: nextAvailable,
        updatedAt: now,
      })
      .where(eq(promotionalTokenBalances.userId, lockedAttr.referrerUserId));

    await tx
      .update(referralAttributions)
      .set({
        status: "rewarded",
        qualifiedAt: now,
        rewardedAt: now,
      })
      .where(eq(referralAttributions.id, lockedAttr.id));

    await tx.insert(promotionalTokenLedger).values({
      userId: lockedAttr.referrerUserId,
      attributionId: lockedAttr.id,
      deltaTokens: rewardTokens,
      balanceAfterTokens: nextAvailable,
      reason: "referral_reward",
      referenceId: ledgerRef,
      metadata: {
        referralCode: lockedAttr.referralCode,
        attributionId: lockedAttr.id,
      },
      createdAt: now,
    });

    await tx.insert(notifications).values({
      userId: lockedAttr.referrerUserId,
      type: "referral_reward",
      title: "+1,000,000 Free Tokens Earned",
      body: "A friend joined ProRouter using your referral link and signed in. 1,000,000 free usage tokens have been credited to your account.",
      href: "/dashboard/referrals",
    });

    await tx.insert(auditLogs).values({
      actorUserId: lockedAttr.referrerUserId,
      action: "referral.reward_credited",
      targetType: "referral_attribution",
      targetId: lockedAttr.id,
      metadata: { rewardTokens, referralCode: lockedAttr.referralCode },
    });

    return {
      rewarded: true,
      referrerUserId: lockedAttr.referrerUserId,
      rewardTokens,
      availableTokens: nextAvailable,
      lifetimeEarnedTokens: nextLifetime,
    };
  });

  if (result.rewarded && result.referrerUserId) {
    eventHub.publish(result.referrerUserId, "referral.rewarded", {
      rewardTokens: result.rewardTokens,
      availableTokens: result.availableTokens,
      lifetimeEarnedTokens: result.lifetimeEarnedTokens,
    });
  }

  return result;
}

export async function getPromotionalTokenBalance(userId: string) {
  const db = await getDb();
  const row = (
    await db
      .select()
      .from(promotionalTokenBalances)
      .where(eq(promotionalTokenBalances.userId, userId))
  )[0];
  const lifetimeEarnedTokens = Number(row?.lifetimeEarnedTokens ?? 0);
  const availableTokens = Number(row?.availableTokens ?? 0);
  const reservedTokens = Number(row?.reservedTokens ?? 0);
  const spentTokens = Number(row?.spentTokens ?? 0);
  const spendableTokens = Math.max(0, availableTokens - reservedTokens);
  return {
    lifetimeEarnedTokens,
    availableTokens,
    reservedTokens,
    spendableTokens,
    spentTokens,
  };
}

/**
 * Atomically reserves promotional free tokens for an in-flight AI request.
 * Uses FOR UPDATE row locks so parallel requests cannot overdraw tokens.
 */
export async function reservePromotionalTokens(params: {
  userId: string;
  estimatedTokens: number;
}): Promise<{
  reservedTokens: number;
  spilloverTokens: number;
  spendableAfter: number;
}> {
  const est = Math.max(0, Math.round(params.estimatedTokens));
  if (est <= 0) return { reservedTokens: 0, spilloverTokens: 0, spendableAfter: 0 };

  const db = await getDb();
  return await db.transaction(async (tx: any) => {
    const existing = (
      await tx
        .select()
        .from(promotionalTokenBalances)
        .where(eq(promotionalTokenBalances.userId, params.userId))
        .for("update")
    )[0];

    if (!existing || Number(existing.availableTokens ?? 0) <= 0) {
      return { reservedTokens: 0, spilloverTokens: est, spendableAfter: 0 };
    }

    const available = Number(existing.availableTokens ?? 0);
    const reserved = Number(existing.reservedTokens ?? 0);
    const spendable = Math.max(0, available - reserved);
    const actualToReserve = Math.min(spendable, est);

    if (actualToReserve > 0) {
      await tx
        .update(promotionalTokenBalances)
        .set({
          reservedTokens: reserved + actualToReserve,
          updatedAt: new Date(),
        })
        .where(eq(promotionalTokenBalances.userId, params.userId));
    }

    return {
      reservedTokens: actualToReserve,
      spilloverTokens: Math.max(0, est - actualToReserve),
      spendableAfter: Math.max(0, spendable - actualToReserve),
    };
  });
}

/**
 * Settles actual token usage against reserved promotional free tokens,
 * recording an immutable negative ledger entry while preserving lifetimeEarnedTokens.
 */
export async function settlePromotionalTokens(params: {
  userId: string;
  requestId: string;
  reservedTokens: number;
  actualTokens: number;
  modelSlug: string;
  providerSlug: string;
}): Promise<{
  promoTokensSettled: number;
  spilloverPaidTokens: number;
}> {
  const db = await getDb();
  const actual = Math.max(0, Math.round(params.actualTokens));
  const reserved = Math.max(0, Math.round(params.reservedTokens));
  const ledgerRef = `promo_usage:${params.requestId}`;

  return await db.transaction(async (tx: any) => {
    const dup = await tx
      .select({ deltaTokens: promotionalTokenLedger.deltaTokens })
      .from(promotionalTokenLedger)
      .where(eq(promotionalTokenLedger.referenceId, ledgerRef));
    if (dup[0]) {
      const settled = Math.max(0, -Number(dup[0].deltaTokens ?? 0));
      return {
        promoTokensSettled: settled,
        spilloverPaidTokens: Math.max(0, actual - settled),
      };
    }

    const row = (
      await tx
        .select()
        .from(promotionalTokenBalances)
        .where(eq(promotionalTokenBalances.userId, params.userId))
        .for("update")
    )[0];

    if (!row) {
      return { promoTokensSettled: 0, spilloverPaidTokens: actual };
    }

    const curAvail = Number(row.availableTokens ?? 0);
    const curRes = Number(row.reservedTokens ?? 0);
    const curSpent = Number(row.spentTokens ?? 0);

    // Never deduct tokens held by other concurrent in-flight reservations
    const otherReserved = Math.max(0, curRes - reserved);
    const unencumberedAvail = Math.max(0, curAvail - otherReserved);
    const settled = Math.min(actual, unencumberedAvail);
    const spillover = Math.max(0, actual - settled);
    const nextAvail = Math.max(0, curAvail - settled);
    const nextRes = otherReserved;
    const nextSpent = curSpent + settled;

    await tx
      .update(promotionalTokenBalances)
      .set({
        availableTokens: nextAvail,
        reservedTokens: nextRes,
        spentTokens: nextSpent,
        updatedAt: new Date(),
      })
      .where(eq(promotionalTokenBalances.userId, params.userId));

    if (settled > 0) {
      await tx.insert(promotionalTokenLedger).values({
        userId: params.userId,
        deltaTokens: -settled,
        balanceAfterTokens: nextAvail,
        reason: "api_usage",
        referenceId: ledgerRef,
        metadata: {
          requestId: params.requestId,
          modelSlug: params.modelSlug,
          providerSlug: params.providerSlug,
        },
        createdAt: new Date(),
      });
    }

    return {
      promoTokensSettled: settled,
      spilloverPaidTokens: spillover,
    };
  });
}

export async function releasePromotionalTokens(params: { userId: string; reservedTokens: number }): Promise<void> {
  if (params.reservedTokens <= 0) return;
  const db = await getDb();
  await db.execute(sql`
    UPDATE promotional_token_balances
    SET
      reserved_tokens = GREATEST(reserved_tokens - ${Math.round(params.reservedTokens)}, 0),
      updated_at = now()
    WHERE user_id = ${params.userId}
  `).catch(() => {});
}

export async function getReferralDashboardSummary(userId: string) {
  const [profile, balance, rewardTokens, eligibleModels, db] = await Promise.all([
    getOrCreateReferralProfile(userId),
    getPromotionalTokenBalance(userId),
    getReferralRewardTokens(),
    getConfiguredReferralEligibleModels(),
    getDb(),
  ]);

  const attrRows = await db
    .select({
      id: referralAttributions.id,
      status: referralAttributions.status,
      rewardTokens: referralAttributions.rewardTokens,
      createdAt: referralAttributions.createdAt,
      rewardedAt: referralAttributions.rewardedAt,
    })
    .from(referralAttributions)
    .where(eq(referralAttributions.referrerUserId, userId))
    .orderBy(desc(referralAttributions.createdAt))
    .limit(100);

  const ledgerRows = await db
    .select({
      id: promotionalTokenLedger.id,
      deltaTokens: promotionalTokenLedger.deltaTokens,
      balanceAfterTokens: promotionalTokenLedger.balanceAfterTokens,
      reason: promotionalTokenLedger.reason,
      referenceId: promotionalTokenLedger.referenceId,
      createdAt: promotionalTokenLedger.createdAt,
    })
    .from(promotionalTokenLedger)
    .where(eq(promotionalTokenLedger.userId, userId))
    .orderBy(desc(promotionalTokenLedger.createdAt))
    .limit(50);

  const successfulReferrals = attrRows.filter((r) => r.status === "rewarded").length;
  const pendingReferrals = attrRows.filter((r) => r.status === "pending").length;
  const lifetimeAttributionTokens = attrRows
    .filter((r) => r.status === "rewarded")
    .reduce((sum, r) => sum + Number(r.rewardTokens ?? 0), 0);

  return {
    referralCode: profile.referralCode,
    sharePath: profile.sharePath,
    referralUrl: profile.referralUrl,
    rewardPerReferralTokens: rewardTokens,
    successfulReferrals,
    pendingReferrals,
    lifetimeReferralTokensEarned: Math.max(balance.lifetimeEarnedTokens, lifetimeAttributionTokens),
    spendableReferralTokens: balance.spendableTokens,
    reservedReferralTokens: balance.reservedTokens,
    spentReferralTokens: balance.spentTokens,
    eligibleModels,
    // Strictly sanitized history: date, status, and tokens awarded only (zero invitee PII)
    history: attrRows.map((r) => ({
      id: r.id,
      date: (r.rewardedAt ?? r.createdAt).toISOString(),
      status: r.status,
      tokensAwarded: r.status === "rewarded" ? Number(r.rewardTokens ?? rewardTokens) : 0,
    })),
    ledger: ledgerRows.map((l) => ({
      id: l.id,
      deltaTokens: Number(l.deltaTokens),
      balanceAfterTokens: Number(l.balanceAfterTokens),
      reason: l.reason,
      referenceId: l.referenceId,
      createdAt: l.createdAt.toISOString(),
    })),
  };
}
