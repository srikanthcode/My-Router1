import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { and, desc, eq, gt, lte, ne, sql } from "drizzle-orm";
import {
  allowanceReservations,
  getDb,
  notifications,
  payments,
  plans,
  requests,
  subscriptionAllowances,
  subscriptions,
} from "@pro/database";
import {
  ApiError,
  COMBO_4_MODELS,
  COMBO_10_MODELS,
  DAILY_FREE_ELIGIBLE_MODELS,
  DAILY_QUOTA_TIMEZONE,
  DEFAULT_PRO_FAIR_USE_POLICY,
  PRO_UNLIMITED_DURATION_DAYS,
  PRO_UNLIMITED_PRICE_PAISE,
  PRO_UNLIMITED_PRICE_USD_CENTS,
  TEXT_COMBO_4_ALLOWANCE_PAISE,
  TEXT_COMBO_10_ALLOWANCE_PAISE,
  env,
  formatMoney,
  getStartOfDayForTimezone,
  isUnlimited100PassEligibleSlug,
  resolveDailyFreeEligibleId,
  type ProFairUsePolicy,
} from "@pro/shared";
import { checkRateLimit } from "./ratelimit.js";
import { InternationalPaymentsDisabledError, isUsdCheckoutSupported } from "./razorpay-capability.js";
import { ensureRazorpayOrderForPayment } from "./razorpay-reconciler.js";
import { getNumber, getSetting } from "./settings.js";
import { getDailyQuotaTimezone } from "./daily-entitlement.js";
import { getUsdToInrRate } from "./pricing.js";
import { eventHub } from "./events.js";
import { evaluateCouponForCheckout, redeemCouponInTx } from "./wallet.js";

export interface AllowanceSummary {
  allowanceId: string;
  budgetPaise: number;
  usedPaise: number;
  reservedPaise: number;
  remainingPaise: number;
  tokensUsed: number;
  status: string;
  exhausted: boolean;
  periodStart: string;
  periodEnd: string;
}

export interface ActiveSubscriptionInfo {
  hasSubscription: boolean;
  subscriptionId: string | null;
  planSlug: string;
  planName: string;
  billingMode: string;
  isProUnlimited: boolean;
  hasMeteredAllowance: boolean;
  isRecurring: boolean;
  autoRenew: boolean;
  allowWalletOverage: boolean;
  durationDays: number;
  status: string;
  lifecycleStatus: string;
  expiresAt: string | null;
  startedAt: string | null;
  cancelAtPeriodEnd: boolean;
  freeRpm: number;
  freeRph: number;
  freeRpd: number;
  concurrency: number;
  queuePriority: number;
  eligibleModels: string[];
  monthlyAllowancePaise: number;
  allowance: AllowanceSummary | null;
  fairUsePolicy: ProFairUsePolicy;
}

const LEGACY_UNLIMITED_SLUGS = new Set(["pro-unlimited", "ultra", "deepseek-launch-1", "unlimited-5day-100"]);

function parseModelList(raw: unknown, fallback: readonly string[]): string[] {
  const parsed = Array.isArray(raw)
    ? raw.map((m) => String(m).trim().toLowerCase()).filter(Boolean)
    : typeof raw === "string"
      ? raw.split(",").map((m) => m.trim().toLowerCase()).filter(Boolean)
      : [];
  return parsed.length > 0 ? parsed : [...fallback];
}

export async function getProFairUseConfig(): Promise<{
  pricePaise: number;
  priceUsdCents: number;
  durationDays: number;
  eligibleModels: string[];
  textComboAllowancePaise: number;
  textComboModels: string[];
  textCombo4AllowancePaise: number;
  textCombo4Models: string[];
  textCombo10AllowancePaise: number;
  textCombo10Models: string[];
  fairUse: ProFairUsePolicy;
}> {
  const pricePaise = await getNumber("PRO_UNLIMITED_PRICE_PAISE", PRO_UNLIMITED_PRICE_PAISE);
  const priceUsdCents = await getNumber("PRO_UNLIMITED_PRICE_USD_CENTS", PRO_UNLIMITED_PRICE_USD_CENTS);
  const durationDays = await getNumber("PRO_UNLIMITED_DURATION_DAYS", PRO_UNLIMITED_DURATION_DAYS);
  const textComboAllowancePaise = await getNumber("TEXT_COMBO_ALLOWANCE_PAISE", 10000);
  const defaultComboModels = ["deepseek-v4.1-flash", "qwen3.8-27b", "gpt-oss-20b", "ling-3.1-flash"];
  const rawCombo = await getSetting<unknown>("TEXT_COMBO_ELIGIBLE_MODELS", defaultComboModels);
  const textComboModels = parseModelList(rawCombo, defaultComboModels);
  const textCombo4AllowancePaise = await getNumber("TEXT_COMBO_4_ALLOWANCE_PAISE", TEXT_COMBO_4_ALLOWANCE_PAISE);
  const textCombo4Models = parseModelList(
    await getSetting<unknown>("TEXT_COMBO_4_ELIGIBLE_MODELS", [...COMBO_4_MODELS]),
    COMBO_4_MODELS,
  );
  const textCombo10AllowancePaise = await getNumber("TEXT_COMBO_10_ALLOWANCE_PAISE", TEXT_COMBO_10_ALLOWANCE_PAISE);
  const textCombo10Models = parseModelList(
    await getSetting<unknown>("TEXT_COMBO_10_ELIGIBLE_MODELS", [...COMBO_10_MODELS]),
    COMBO_10_MODELS,
  );

  const defaultFree = await getSetting<unknown>("DAILY_FREE_ELIGIBLE_MODELS", [...DAILY_FREE_ELIGIBLE_MODELS]);
  const fallbackTwo = Array.isArray(defaultFree)
    ? defaultFree.map((m) => String(m).trim().toLowerCase()).filter(Boolean).slice(0, 2)
    : [...DAILY_FREE_ELIGIBLE_MODELS];

  const rawEligible = await getSetting<unknown>("PRO_UNLIMITED_ELIGIBLE_MODELS", fallbackTwo);
  let eligibleModels = Array.isArray(rawEligible)
    ? rawEligible.map((m) => String(m).trim().toLowerCase()).filter(Boolean)
    : typeof rawEligible === "string"
      ? rawEligible.split(",").map((m) => m.trim().toLowerCase()).filter(Boolean)
      : fallbackTwo;

  if (eligibleModels.length === 0 || (eligibleModels.length === 1 && eligibleModels[0] === "*")) {
    eligibleModels = fallbackTwo.length > 0 ? fallbackTwo : [...DAILY_FREE_ELIGIBLE_MODELS];
  }

  const rpmLimit = await getNumber("PRO_FAIR_USE_RPM", DEFAULT_PRO_FAIR_USE_POLICY.rpmLimit);
  const concurrencyLimit = await getNumber("PRO_FAIR_USE_CONCURRENCY", DEFAULT_PRO_FAIR_USE_POLICY.concurrencyLimit);
  const dailySoftTokenCap = await getNumber(
    "PRO_FAIR_USE_DAILY_SOFT_TOKENS",
    DEFAULT_PRO_FAIR_USE_POLICY.dailySoftTokenCap,
  );

  return {
    pricePaise,
    priceUsdCents,
    durationDays,
    eligibleModels: eligibleModels.slice(0, 2),
    textComboAllowancePaise,
    textComboModels: textComboModels.length > 0 ? textComboModels : defaultComboModels,
    textCombo4AllowancePaise,
    textCombo4Models,
    textCombo10AllowancePaise,
    textCombo10Models,
    fairUse: {
      rpmLimit,
      concurrencyLimit,
      dailySoftTokenCap,
      maxContextTokens: DEFAULT_PRO_FAIR_USE_POLICY.maxContextTokens,
      maxOutputTokens: DEFAULT_PRO_FAIR_USE_POLICY.maxOutputTokens,
      policySummary: `Metered monthly usage allowance per plan terms under fair-use safeguards (${rpmLimit} req/min, ${concurrencyLimit} concurrent streams).`,
    },
  };
}

/**
 * Resolves the user's authoritative active subscription state from Postgres.
 * Expired subscriptions automatically transition cleanly WITHOUT deleting keys or wallet funds.
 * Preserves grandfathered subscriptions even when retired from new public checkout.
 */
export async function getActiveSubscriptionState(userId: string): Promise<ActiveSubscriptionInfo> {
  const db = await getDb();
  const proCfg = await getProFairUseConfig();
  const rows = await db
    .select({ sub: subscriptions, plan: plans })
    .from(subscriptions)
    .innerJoin(plans, eq(subscriptions.planId, plans.id))
    .where(eq(subscriptions.userId, userId))
    .orderBy(desc(subscriptions.createdAt));

  const now = new Date();
  let matched: (typeof rows)[number] | undefined;

  for (const row of rows) {
    const lc = row.sub.lifecycleStatus || row.sub.status;
    if (
      row.sub.status === "expired" ||
      row.sub.status === "cancelled" ||
      lc === "expired" ||
      lc === "canceled" ||
      lc === "cancelled" ||
      lc === "suspended" ||
      lc === "pending"
    ) {
      continue;
    }
    if (row.sub.expiresAt && row.sub.expiresAt <= now) {
      await db
        .update(subscriptions)
        .set({ status: "expired", lifecycleStatus: "expired" })
        .where(eq(subscriptions.id, row.sub.id))
        .catch(() => {});
      await db
        .update(subscriptionAllowances)
        .set({ status: "expired", updatedAt: now })
        .where(and(eq(subscriptionAllowances.subscriptionId, row.sub.id), eq(subscriptionAllowances.status, "active")))
        .catch(() => {});
      continue;
    }
    if (row.sub.status === "active" || row.sub.lifecycleStatus === "active") {
      matched = row;
      break;
    }
  }

  if (!matched) {
    const freePlanRows = await db.select().from(plans).where(eq(plans.slug, "free"));
    const freePlan = freePlanRows[0];
    return {
      hasSubscription: false,
      subscriptionId: null,
      planSlug: "free",
      planName: freePlan?.name ?? "Free",
      billingMode: "daily_free_tokens",
      isProUnlimited: false,
      hasMeteredAllowance: false,
      isRecurring: false,
      autoRenew: false,
      allowWalletOverage: false,
      durationDays: 1,
      status: "free",
      lifecycleStatus: "active",
      expiresAt: null,
      startedAt: null,
      cancelAtPeriodEnd: false,
      freeRpm: freePlan?.freeRpm ?? 10,
      freeRph: freePlan?.freeRph ?? 200,
      freeRpd: freePlan?.freeRpd ?? 2000,
      concurrency: freePlan?.concurrency ?? 2,
      queuePriority: freePlan?.queuePriority ?? 10,
      eligibleModels:
        Array.isArray(freePlan?.eligibleModels) && freePlan.eligibleModels.length > 0
          ? freePlan.eligibleModels
          : [...DAILY_FREE_ELIGIBLE_MODELS],
      monthlyAllowancePaise: 0,
      allowance: null,
      fairUsePolicy: proCfg.fairUse,
    };
  }

  const slug = matched.plan.slug;
  const isProUnlimited = LEGACY_UNLIMITED_SLUGS.has(slug) || matched.plan.billingMode === "legacy_pass";
  const hasMeteredAllowance =
    !isProUnlimited &&
    slug !== "free" &&
    (matched.plan.billingMode === "metered_allowance" || matched.plan.monthlyAllowancePaise > 0);

  const rawPlanEligible =
    slug === "ai-text-combo"
      ? proCfg.textComboModels
      : slug === "text-combo-4"
        ? proCfg.textCombo4Models
        : slug === "text-combo-10"
          ? proCfg.textCombo10Models
          : slug === "text-combo-4-annual"
            ? proCfg.textCombo4Models
            : slug === "text-combo-10-annual"
              ? proCfg.textCombo10Models
              : Array.isArray(matched.plan.eligibleModels) && matched.plan.eligibleModels.length > 0
                ? matched.plan.eligibleModels
                : isProUnlimited
                  ? proCfg.eligibleModels
                  : ["*"];

  const planEligible =
    slug === "unlimited-5day-100"
      ? ["*"]
      : isProUnlimited && rawPlanEligible.length === 1 && rawPlanEligible[0] === "*"
        ? proCfg.eligibleModels
        : rawPlanEligible;

  let allowanceSummary: AllowanceSummary | null = null;
  if (hasMeteredAllowance) {
    const allowRows = await db
      .select()
      .from(subscriptionAllowances)
      .where(eq(subscriptionAllowances.subscriptionId, matched.sub.id))
      .orderBy(desc(subscriptionAllowances.createdAt))
      .limit(1);
    const a = allowRows[0];
    if (a) {
      await db
        .update(allowanceReservations)
        .set({ status: "expired", updatedAt: now })
        .where(
          and(
            eq(allowanceReservations.allowanceId, a.id),
            eq(allowanceReservations.status, "active"),
            lte(allowanceReservations.expiresAt, now),
          ),
        )
        .catch(() => {});

      const activeResRows = await db
        .select({ amount: allowanceReservations.amountPaise })
        .from(allowanceReservations)
        .where(
          and(
            eq(allowanceReservations.allowanceId, a.id),
            eq(allowanceReservations.status, "active"),
            gt(allowanceReservations.expiresAt, now),
          ),
        );
      const liveReservedPaise = activeResRows.reduce((s, r) => s + Math.max(0, Number(r.amount)), 0);
      if (liveReservedPaise !== Number(a.reservedPaise)) {
        await db
          .update(subscriptionAllowances)
          .set({ reservedPaise: liveReservedPaise, updatedAt: now })
          .where(eq(subscriptionAllowances.id, a.id))
          .catch(() => {});
      }

      const remaining = Math.max(0, Number(a.budgetPaise) - Number(a.usedPaise) - liveReservedPaise);
      allowanceSummary = {
        allowanceId: a.id,
        budgetPaise: Number(a.budgetPaise),
        usedPaise: Number(a.usedPaise),
        reservedPaise: liveReservedPaise,
        remainingPaise: remaining,
        tokensUsed: Number(a.tokensUsed ?? 0),
        status: a.status,
        exhausted: remaining <= 0 || a.status === "exhausted",
        periodStart: a.periodStart.toISOString(),
        periodEnd: a.periodEnd.toISOString(),
      };
    }
  }

  const planFairUse = matched.plan.fairUsePolicy as Partial<ProFairUsePolicy> | undefined;
  const mergedFairUse: ProFairUsePolicy = {
    rpmLimit: Number(planFairUse?.rpmLimit ?? matched.plan.freeRpm ?? proCfg.fairUse.rpmLimit),
    concurrencyLimit: Number(planFairUse?.concurrencyLimit ?? matched.plan.concurrency ?? proCfg.fairUse.concurrencyLimit),
    dailySoftTokenCap: Number(planFairUse?.dailySoftTokenCap ?? proCfg.fairUse.dailySoftTokenCap),
    maxContextTokens: Number(planFairUse?.maxContextTokens ?? proCfg.fairUse.maxContextTokens),
    maxOutputTokens: Number(planFairUse?.maxOutputTokens ?? proCfg.fairUse.maxOutputTokens),
    policySummary: String(planFairUse?.policySummary ?? proCfg.fairUse.policySummary),
  };

  return {
    hasSubscription: true,
    subscriptionId: matched.sub.id,
    planSlug: slug,
    planName: slug === "pro-unlimited" ? "15-Day Unlimited Pass (Legacy)" : matched.plan.name,
    billingMode: matched.plan.billingMode || (isProUnlimited ? "legacy_pass" : "metered_allowance"),
    isProUnlimited,
    hasMeteredAllowance,
    isRecurring: Boolean(matched.sub.autoRenew),
    autoRenew: Boolean(matched.sub.autoRenew),
    allowWalletOverage: Boolean(matched.sub.allowWalletOverage),
    durationDays: matched.plan.durationDays || 30,
    status: matched.sub.status,
    lifecycleStatus: matched.sub.lifecycleStatus || matched.sub.status,
    expiresAt: matched.sub.expiresAt ? matched.sub.expiresAt.toISOString() : null,
    startedAt: matched.sub.startedAt.toISOString(),
    cancelAtPeriodEnd: matched.sub.cancelAtPeriodEnd,
    freeRpm: matched.plan.freeRpm,
    freeRph: matched.plan.freeRph,
    freeRpd: matched.plan.freeRpd,
    concurrency: mergedFairUse.concurrencyLimit,
    queuePriority: matched.plan.queuePriority,
    eligibleModels: planEligible,
    monthlyAllowancePaise: Number(allowanceSummary?.budgetPaise ?? matched.plan.monthlyAllowancePaise ?? 0),
    allowance: allowanceSummary,
    fairUsePolicy: mergedFairUse,
  };
}

export function isModelCoveredByPlan(modelSlug: string, eligibleModels: string[]): boolean {
  if (!eligibleModels || eligibleModels.length === 0) return false;
  const cleanEligible = eligibleModels.map((m) => m.trim().toLowerCase()).filter(Boolean);
  if (cleanEligible.includes("*")) return true;
  if (resolveDailyFreeEligibleId(modelSlug, cleanEligible) !== null) return true;
  const normalized = modelSlug.trim().toLowerCase();
  return cleanEligible.some((entry) => {
    return (
      entry === normalized ||
      entry === `prorouter/${normalized}` ||
      `prorouter/${entry}` === normalized ||
      normalized.endsWith(`/${entry}`) ||
      entry.endsWith(`/${normalized}`)
    );
  });
}

export function isModelCoveredByProUnlimited(
  modelSlug: string,
  eligibleModels: string[],
  planSlug?: string,
): boolean {
  if (!eligibleModels || eligibleModels.length === 0) return false;
  const cleanEligible = eligibleModels.map((m) => m.trim().toLowerCase()).filter(Boolean);
  if (planSlug === "unlimited-5day-100" && cleanEligible.includes("*")) {
    return isUnlimited100PassEligibleSlug(modelSlug);
  }
  if (cleanEligible.length === 0 || (cleanEligible.length === 1 && cleanEligible[0] === "*")) {
    return resolveDailyFreeEligibleId(modelSlug, DAILY_FREE_ELIGIBLE_MODELS) !== null;
  }
  return isModelCoveredByPlan(modelSlug, cleanEligible);
}

/**
 * Concurrency-safe reservation against a subscription's metered monthly allowance pool.
 * Uses FOR UPDATE row lock so concurrent streams never overspend the allowance.
 */
export async function reserveSubscriptionAllowance(params: {
  allowanceId: string;
  userId: string;
  requestId: string;
  amountPaise: number;
  timeoutMs?: number;
}): Promise<{
  reservedPaise: number;
  spilloverPaise: number;
  remainingPaise: number;
  budgetPaise: number;
}> {
  const db = await getDb();
  const est = Math.max(0, Math.round(params.amountPaise));
  const expiresAt = new Date(Date.now() + (params.timeoutMs ?? 5 * 60_000));

  return db.transaction(async (tx: any) => {
    const locked = await tx
      .select()
      .from(subscriptionAllowances)
      .where(and(eq(subscriptionAllowances.id, params.allowanceId), eq(subscriptionAllowances.userId, params.userId)))
      .for("update");
    const row = locked[0];
    if (!row || row.status === "expired" || row.periodEnd <= new Date()) {
      return { reservedPaise: 0, spilloverPaise: est, remainingPaise: 0, budgetPaise: Number(row?.budgetPaise ?? 0) };
    }

    // Reap expired stale active reservations lazily inside this lock
    const activeResRows = await tx
      .select({ amount: allowanceReservations.amountPaise })
      .from(allowanceReservations)
      .where(
        and(
          eq(allowanceReservations.allowanceId, params.allowanceId),
          eq(allowanceReservations.status, "active"),
          gt(allowanceReservations.expiresAt, new Date()),
        ),
      );
    const activeSum = activeResRows.reduce((s: number, r: { amount: number }) => s + Number(r.amount), 0);
    const budget = Number(row.budgetPaise);
    const used = Number(row.usedPaise);
    const remainingBefore = Math.max(0, budget - used - activeSum);
    const reservedPaise = Math.min(remainingBefore, est);
    const spilloverPaise = Math.max(0, est - reservedPaise);

    if (reservedPaise > 0) {
      const inserted = await tx
        .insert(allowanceReservations)
        .values({
          allowanceId: params.allowanceId,
          userId: params.userId,
          requestId: params.requestId,
          amountPaise: reservedPaise,
          status: "active",
          expiresAt,
        })
        .onConflictDoNothing({ target: allowanceReservations.requestId })
        .returning({ id: allowanceReservations.id, amountPaise: allowanceReservations.amountPaise });

      if (inserted.length > 0) {
        await tx
          .update(subscriptionAllowances)
          .set({
            reservedPaise: activeSum + reservedPaise,
            updatedAt: new Date(),
          })
          .where(eq(subscriptionAllowances.id, params.allowanceId));
      } else {
        const [existingRes] = await tx
          .select({ amountPaise: allowanceReservations.amountPaise })
          .from(allowanceReservations)
          .where(eq(allowanceReservations.requestId, params.requestId));
        return {
          reservedPaise: Number(existingRes?.amountPaise ?? 0),
          spilloverPaise: Math.max(0, est - Number(existingRes?.amountPaise ?? 0)),
          remainingPaise: remainingBefore,
          budgetPaise: budget,
        };
      }
    }

    return {
      reservedPaise,
      spilloverPaise,
      remainingPaise: Math.max(0, remainingBefore - reservedPaise),
      budgetPaise: budget,
    };
  });
}

export async function settleSubscriptionAllowance(params: {
  allowanceId: string;
  userId: string;
  requestId: string;
  actualAmountPaise: number;
  tokensUsed: number;
}): Promise<{
  allowanceDeductedPaise: number;
  spilloverPaidPaise: number;
  exhaustedNow: boolean;
}> {
  const db = await getDb();
  const actual = Math.max(0, Math.round(params.actualAmountPaise));

  const res = await db.transaction(async (tx: any) => {
    // Lock allowance before reservation to keep lock ordering consistent with reserveSubscriptionAllowance
    const allowRows = await tx
      .select()
      .from(subscriptionAllowances)
      .where(eq(subscriptionAllowances.id, params.allowanceId))
      .for("update");
    const allowance = allowRows[0];

    const resRows = await tx
      .select()
      .from(allowanceReservations)
      .where(eq(allowanceReservations.requestId, params.requestId))
      .for("update");
    const reservation = resRows[0];
    if (reservation && reservation.status !== "active") {
      return {
        allowanceDeductedPaise: Number(reservation.settledPaise ?? 0),
        spilloverPaidPaise: Math.max(0, actual - Number(reservation.settledPaise ?? 0)),
        exhaustedNow: false,
        planSlug: "",
        notifyExhausted: false,
      };
    }

    if (!allowance) {
      return {
        allowanceDeductedPaise: 0,
        spilloverPaidPaise: actual,
        exhaustedNow: false,
        planSlug: "",
        notifyExhausted: false,
      };
    }

    const now = new Date();
    const otherActiveRows = await tx
      .select({ amount: allowanceReservations.amountPaise })
      .from(allowanceReservations)
      .where(
        and(
          eq(allowanceReservations.allowanceId, params.allowanceId),
          eq(allowanceReservations.status, "active"),
          gt(allowanceReservations.expiresAt, now),
          ne(allowanceReservations.requestId, params.requestId),
        ),
      );
    const otherActiveReserved = otherActiveRows.reduce(
      (s: number, r: { amount: number }) => s + Math.max(0, Number(r.amount)),
      0,
    );

    const budget = Number(allowance.budgetPaise);
    const currentUsed = Number(allowance.usedPaise);
    const unencumberedPool = Math.max(0, budget - currentUsed - otherActiveReserved);
    const deducted = Math.min(actual, unencumberedPool);
    const newUsed = currentUsed + deducted;
    const newReserved = otherActiveReserved;
    const remainingAfter = Math.max(0, budget - newUsed);
    const isExhausted = remainingAfter <= 0;
    const notifyExhausted = isExhausted && !allowance.exhaustedNotifiedAt;

    await tx
      .update(subscriptionAllowances)
      .set({
        usedPaise: newUsed,
        reservedPaise: newReserved,
        tokensUsed: Number(allowance.tokensUsed ?? 0) + Math.max(0, params.tokensUsed),
        status: isExhausted ? "exhausted" : "active",
        ...(notifyExhausted ? { exhaustedNotifiedAt: now } : {}),
        updatedAt: now,
      })
      .where(eq(subscriptionAllowances.id, params.allowanceId));

    if (reservation) {
      await tx
        .update(allowanceReservations)
        .set({ status: "settled", settledPaise: deducted, updatedAt: now })
        .where(eq(allowanceReservations.id, reservation.id));
    }

    return {
      allowanceDeductedPaise: deducted,
      spilloverPaidPaise: Math.max(0, actual - deducted),
      exhaustedNow: isExhausted,
      planSlug: allowance.planSlug,
      notifyExhausted,
    };
  });

  if (res.notifyExhausted) {
    await db
      .insert(notifications)
      .values({
        userId: params.userId,
        type: "subscription_allowance_exhausted",
        title: "Monthly Plan Allowance Exhausted",
        body: `Your ${res.planSlug || "monthly"} usage allowance has been fully used for this period. Authorize wallet overage or add prepaid credits to continue.`,
        href: "/dashboard/subscriptions",
      })
      .catch(() => {});
  }

  return {
    allowanceDeductedPaise: res.allowanceDeductedPaise,
    spilloverPaidPaise: res.spilloverPaidPaise,
    exhaustedNow: res.exhaustedNow,
  };
}

export async function releaseSubscriptionAllowance(params: {
  allowanceId: string;
  userId: string;
  requestId: string;
}): Promise<void> {
  const db = await getDb();
  await db
    .transaction(async (tx: any) => {
      const resRows = await tx
        .select()
        .from(allowanceReservations)
        .where(
          and(
            eq(allowanceReservations.requestId, params.requestId),
            eq(allowanceReservations.userId, params.userId),
            eq(allowanceReservations.status, "active"),
          ),
        )
        .for("update");
      const reservation = resRows[0];
      if (!reservation) return;

      await tx
        .update(allowanceReservations)
        .set({ status: "released", updatedAt: new Date() })
        .where(eq(allowanceReservations.id, reservation.id));

      await tx
        .update(subscriptionAllowances)
        .set({
          reservedPaise: sql`GREATEST(${subscriptionAllowances.reservedPaise} - ${reservation.amountPaise}, 0)`,
          updatedAt: new Date(),
        })
        .where(eq(subscriptionAllowances.id, params.allowanceId));
    })
    .catch(() => {});
}

const DAILY_TOKENS_CACHE_TTL_MS = 20_000;
const QUOTA_TZ_CACHE_TTL_MS = 300_000;
const dailyTokensCache = new Map<string, { tokens: number; expiresAt: number }>();
let cachedQuotaTimezone: { value: string; expiresAt: number } | null = null;

async function getCachedDailyQuotaTimezone(): Promise<string> {
  const now = Date.now();
  if (cachedQuotaTimezone && cachedQuotaTimezone.expiresAt > now) {
    return cachedQuotaTimezone.value;
  }
  const tz = await getDailyQuotaTimezone().catch(() => DAILY_QUOTA_TIMEZONE);
  cachedQuotaTimezone = { value: tz, expiresAt: now + QUOTA_TZ_CACHE_TTL_MS };
  return tz;
}

export function bumpProDailyTokensCache(userId: string, tokensUsed: number): void {
  if (!tokensUsed || tokensUsed <= 0) return;
  const prefix = `${userId}:`;
  const now = Date.now();
  for (const [k, v] of dailyTokensCache) {
    if (k.startsWith(prefix) && v.expiresAt > now) {
      v.tokens += tokensUsed;
    }
  }
}

export async function checkProFairUse(params: {
  userId: string;
  fairUse: ProFairUsePolicy;
  estimatedInputTokens: number;
  requestedMaxTokens: number;
}): Promise<{ fairUseFlagged: boolean; dailyTokensUsed: number }> {
  const rpm = checkRateLimit(`pro_fair:${params.userId}`, params.fairUse.rpmLimit, 60);
  if (!rpm.allowed) {
    throw new ApiError(
      "rate_limit_exceeded",
      `Plan fair-use RPM limit reached (${params.fairUse.rpmLimit} requests/min). Retry in ${rpm.retryAfterSec}s.`,
      { retryAfter: rpm.retryAfterSec },
    );
  }

  if (params.estimatedInputTokens > params.fairUse.maxContextTokens) {
    throw new ApiError(
      "invalid_request",
      `Request context (${params.estimatedInputTokens} tokens) exceeds fair-use context guardrail (${params.fairUse.maxContextTokens} tokens).`,
    );
  }

  const timezone = await getCachedDailyQuotaTimezone();
  const startOfTzDay = getStartOfDayForTimezone(timezone);
  const cacheKey = `${params.userId}:${startOfTzDay.toISOString()}`;
  const now = Date.now();
  const cached = dailyTokensCache.get(cacheKey);
  let dailyTokensUsed: number;

  if (cached && cached.expiresAt > now) {
    dailyTokensUsed = cached.tokens;
  } else {
    const db = await getDb();
    const agg = await db
      .select({
        tokens: sql<number>`coalesce(sum(${requests.totalTokens}), 0)::int`,
      })
      .from(requests)
      .where(and(eq(requests.userId, params.userId), sql`${requests.createdAt} >= ${startOfTzDay}`));

    dailyTokensUsed = Number(agg[0]?.tokens ?? 0);
    if (dailyTokensCache.size > 10_000) {
      for (const [k, v] of dailyTokensCache) {
        if (v.expiresAt <= now) dailyTokensCache.delete(k);
      }
    }
    dailyTokensCache.set(cacheKey, {
      tokens: dailyTokensUsed,
      expiresAt: now + DAILY_TOKENS_CACHE_TTL_MS,
    });
  }

  const softCap = params.fairUse.dailySoftTokenCap;
  const hardAntiAbuseCap = softCap * 2;

  if (dailyTokensUsed >= hardAntiAbuseCap) {
    throw new ApiError(
      "free_quota_exceeded",
      `Daily fair-use anti-abuse threshold reached (${(dailyTokensUsed / 1_000_000).toFixed(1)}M tokens used today). Resets daily at midnight ${timezone}.`,
      { retryAfter: 3600 },
    );
  }

  return {
    fairUseFlagged: dailyTokensUsed >= softCap,
    dailyTokensUsed,
  };
}

export function verifyRazorpaySignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
  secret: string;
}): boolean {
  const expected = createHmac("sha256", params.secret)
    .update(`${params.orderId}|${params.paymentId}`)
    .digest("hex");
  const expectedBuf = Buffer.from(expected, "utf8");
  const receivedBuf = Buffer.from(params.signature, "utf8");
  return expectedBuf.length === receivedBuf.length && timingSafeEqual(expectedBuf, receivedBuf);
}

export function verifyRazorpayWebhookSignature(params: {
  rawBody: string;
  signature: string;
  webhookSecret: string;
}): boolean {
  const expected = createHmac("sha256", params.webhookSecret)
    .update(params.rawBody)
    .digest("hex");
  const expectedBuf = Buffer.from(expected, "utf8");
  const receivedBuf = Buffer.from(params.signature, "utf8");
  return expectedBuf.length === receivedBuf.length && timingSafeEqual(expectedBuf, receivedBuf);
}

/**
 * Transactional inner activation helper so fulfillment and `payments.creditedAt`
 * commit inside ONE PostgreSQL transaction.
 */
export async function activateSubscriptionInTx(
  tx: any,
  params: {
    userId: string;
    planSlug: string;
    paymentId?: string | null;
    gatewayOrderId?: string | null;
    gatewayPaymentId?: string | null;
    gatewaySubscriptionId?: string | null;
    durationDays?: number;
    autoRenew?: boolean;
    allowWalletOverage?: boolean;
    couponId?: string | null;
    discountPaise?: number;
  },
): Promise<{
  subscriptionId: string;
  planSlug: string;
  planName: string;
  expiresAt: Date;
  monthlyAllowancePaise: number;
}> {
  const targetSlug = params.planSlug.replace("-usd", "");
  const planRows = await tx.select().from(plans).where(eq(plans.slug, targetSlug));
  const planRow = planRows[0];
  if (!planRow) {
    throw new ApiError("not_found", `Subscription plan '${targetSlug}' not found.`);
  }

  const proCfg = await getProFairUseConfig();
  const durationDays =
    params.durationDays ??
    planRow.durationDays ??
    (targetSlug === "pro-unlimited" ? proCfg.durationDays : 30);
  const now = new Date();

  const existing = await tx
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.userId, params.userId))
    .orderBy(desc(subscriptions.createdAt))
    .for("update");

  const current = existing.find((s: any) => s.status === "active") ?? existing[0];
  const isSamePlanRenewal =
    current &&
    current.status === "active" &&
    current.expiresAt &&
    current.expiresAt > now &&
    current.planId === planRow.id;

  const baseStart = isSamePlanRenewal && current.expiresAt ? current.expiresAt : now;
  const expiresAt = new Date(baseStart.getTime() + durationDays * 24 * 60 * 60 * 1000);

  const safePaymentId = params.paymentId ?? null;
  let subId: string;
  if (current) {
    await tx
      .update(subscriptions)
      .set({
        planId: planRow.id,
        status: "active",
        lifecycleStatus: "active",
        gateway: "razorpay",
        gatewayOrderId: params.gatewayOrderId ?? current.gatewayOrderId,
        gatewaySubscriptionId: params.gatewaySubscriptionId ?? current.gatewaySubscriptionId,
        lastPaymentId: safePaymentId ?? current.lastPaymentId,
        cancelAtPeriodEnd: false,
        cancelledAt: null,
        renewedAt: now,
        autoRenew: params.autoRenew ?? current.autoRenew ?? false,
        allowWalletOverage: params.allowWalletOverage ?? current.allowWalletOverage ?? false,
        planVersion: planRow.version ?? 1,
        lockedPricePaise: planRow.pricePaise,
        startedAt: isSamePlanRenewal ? current.startedAt : now,
        expiresAt,
      })
      .where(eq(subscriptions.id, current.id));
    subId = current.id;
  } else {
    const [inserted] = await tx
      .insert(subscriptions)
      .values({
        userId: params.userId,
        planId: planRow.id,
        status: "active",
        lifecycleStatus: "active",
        gateway: "razorpay",
        gatewayOrderId: params.gatewayOrderId ?? null,
        gatewaySubscriptionId: params.gatewaySubscriptionId ?? null,
        lastPaymentId: safePaymentId,
        cancelAtPeriodEnd: false,
        autoRenew: Boolean(params.autoRenew),
        allowWalletOverage: Boolean(params.allowWalletOverage),
        planVersion: planRow.version ?? 1,
        lockedPricePaise: planRow.pricePaise,
        startedAt: now,
        expiresAt,
      })
      .returning();
    subId = inserted!.id;
  }

  const budgetPaise =
    targetSlug === "ai-text-combo"
      ? proCfg.textComboAllowancePaise
      : targetSlug === "text-combo-4"
        ? proCfg.textCombo4AllowancePaise
        : targetSlug === "text-combo-10"
          ? proCfg.textCombo10AllowancePaise
          : targetSlug === "text-combo-4-annual"
            ? proCfg.textCombo4AllowancePaise * 12
            : targetSlug === "text-combo-10-annual"
              ? proCfg.textCombo10AllowancePaise * 12
              : Number(planRow.monthlyAllowancePaise ?? 0);

  if (budgetPaise > 0) {
    if (!isSamePlanRenewal) {
      await tx
        .update(subscriptionAllowances)
        .set({ status: "expired", updatedAt: now })
        .where(and(eq(subscriptionAllowances.userId, params.userId), eq(subscriptionAllowances.status, "active")))
        .catch(() => {});
    }
    const eligibleForPool =
      targetSlug === "ai-text-combo"
        ? proCfg.textComboModels
        : targetSlug === "text-combo-4"
          ? proCfg.textCombo4Models
          : targetSlug === "text-combo-10"
            ? proCfg.textCombo10Models
            : targetSlug === "text-combo-4-annual"
              ? proCfg.textCombo4Models
              : targetSlug === "text-combo-10-annual"
                ? proCfg.textCombo10Models
                : (planRow.eligibleModels ?? []);
    await tx.insert(subscriptionAllowances).values({
      subscriptionId: subId,
      userId: params.userId,
      planSlug: planRow.slug,
      periodStart: isSamePlanRenewal && current?.expiresAt ? current.expiresAt : now,
      periodEnd: expiresAt,
      budgetPaise,
      usedPaise: 0,
      reservedPaise: 0,
      tokensUsed: 0,
      eligibleModels: eligibleForPool,
      status: "active",
    });
  }

  if (params.couponId) {
    await redeemCouponInTx(tx, {
      couponId: params.couponId,
      userId: params.userId,
      paymentId: safePaymentId,
      discountAppliedPaise: params.discountPaise ?? 0,
    });
  }

  return {
    subscriptionId: subId,
    planSlug: planRow.slug,
    planName: planRow.name,
    expiresAt,
    monthlyAllowancePaise: budgetPaise,
  };
}

/**
 * Idempotently activate, renew, upgrade, or downgrade a user's subscription for a verified payment.
 * Creates the period's separate `subscription_allowances` metered pool for metered plans.
 */
export async function activateSubscriptionForPayment(params: {
  userId: string;
  planSlug: string;
  paymentId?: string | null;
  gatewayOrderId?: string | null;
  gatewayPaymentId?: string | null;
  gatewaySubscriptionId?: string | null;
  durationDays?: number;
  autoRenew?: boolean;
  allowWalletOverage?: boolean;
  couponId?: string | null;
  discountPaise?: number;
}): Promise<{ subscriptionId: string; planSlug: string; expiresAt: Date }> {
  const db = await getDb();
  const res = await db.transaction(async (tx: any) => activateSubscriptionInTx(tx, params));

  eventHub.publish(params.userId, "subscription.activated", {
    subscriptionId: res.subscriptionId,
    planSlug: res.planSlug,
    planName: res.planName,
    expiresAt: res.expiresAt.toISOString(),
    monthlyAllowancePaise: res.monthlyAllowancePaise,
  });

  return { subscriptionId: res.subscriptionId, planSlug: res.planSlug, expiresAt: res.expiresAt };
}

export async function createProCheckoutOrder(params: {
  userId: string;
  planSlug?: string;
  currency?: "INR" | "USD";
  couponCode?: string;
  autoRenew?: boolean;
  allowWalletOverage?: boolean;
  idempotencyKey?: string;
  fetchImpl?: typeof fetch;
}) {
  const db = await getDb();
  const requestedSlug = (params.planSlug || "text-combo-4").trim().toLowerCase();
  const planRows = await db.select().from(plans).where(eq(plans.slug, requestedSlug));
  const plan = planRows[0];
  const isLaunchOfferPlan = requestedSlug === "deepseek-launch-1" || requestedSlug === "unlimited-5day-100";
  if (!plan || (!plan.active && !isLaunchOfferPlan)) {
    throw new ApiError("not_found", `Subscription plan '${requestedSlug}' not found or unavailable.`);
  }
  if (isLaunchOfferPlan) {
    const activeSub = await getActiveSubscriptionState(params.userId);
    if (activeSub.hasSubscription && activeSub.planSlug === requestedSlug) {
      throw new ApiError(
        "invalid_request",
        requestedSlug === "unlimited-5day-100"
          ? "Your ₹105 5-Day All-Models Unlimited Pass is already active."
          : "Your ₹50 DeepSeek V4.1 Flash Launch Pass is already active for this month.",
      );
    }
  }
  if (plan.isCustom) {
    throw new ApiError("invalid_request", "Business plan uses custom invoicing. Submit a Business inquiry instead.");
  }
  if (plan.pricePaise <= 0) {
    throw new ApiError("invalid_request", "The Free plan requires no payment checkout.");
  }

  const currency = params.currency ?? "INR";
  if (currency === "USD" && !(await isUsdCheckoutSupported({ fetchImpl: params.fetchImpl }))) {
    throw new InternationalPaymentsDisabledError();
  }

  if (params.idempotencyKey) {
    const existing = await db.select().from(payments).where(eq(payments.idempotencyKey, params.idempotencyKey));
    if (existing[0]) {
      const existingPayment = existing[0];
      if (existingPayment.userId !== params.userId) {
        throw new ApiError("forbidden", "This idempotency key belongs to another account.");
      }
      const existingMeta = (existingPayment.metadata ?? {}) as { planSlug?: string };
      if (
        existingPayment.purchaseType !== "subscription" ||
        existingMeta.planSlug !== plan.slug ||
        existingPayment.currency !== currency
      ) {
        throw new ApiError(
          "invalid_request",
          "This idempotency key is already used for a different subscription checkout. Use a new key.",
        );
      }

      let orderId = existingPayment.gatewayOrderId;
      if (!orderId && env.razorpayKeyId && env.razorpayKeySecret) {
        const ensured = await ensureRazorpayOrderForPayment({
          payment: existingPayment,
          checkExistingReceiptFirst: true,
          notes: {
            prorouter_payment_id: existingPayment.id,
            prorouter_flow: "subscription",
            plan_slug: plan.slug,
            user_id: params.userId,
          },
          fetchImpl: params.fetchImpl,
        });
        orderId = ensured.gatewayOrderId;
      }
      return {
        paymentId: existingPayment.id,
        invoice: existingPayment.invoiceNumber,
        amountPaise: existingPayment.amountPaise,
        discountPaise: existingPayment.discountPaise,
        amountFormatted:
          existingPayment.currency === "USD"
            ? `$${(existingPayment.amountPaise / 100).toFixed(2)}`
            : formatMoney(existingPayment.amountPaise),
        currency: existingPayment.currency,
        gateway: "razorpay",
        gatewayOrderId: orderId,
        keyId: env.razorpayKeyId,
        planSlug: plan.slug,
        durationDays: plan.durationDays || 30,
      };
    }
  }

  const proCfg = await getProFairUseConfig();
  const usdRate = await getUsdToInrRate();
  const effectiveInrPaise = requestedSlug === "pro-unlimited" ? proCfg.pricePaise : plan.pricePaise;
  const baseCheckoutMinor =
    currency === "USD"
      ? requestedSlug === "unlimited-5day-100"
        ? 500
        : requestedSlug === "deepseek-launch-1"
          ? 100
          : requestedSlug === "pro-unlimited"
            ? proCfg.priceUsdCents
            : Math.max(100, Math.ceil(effectiveInrPaise / usdRate))
      : effectiveInrPaise;

  const couponEval = await evaluateCouponForCheckout({
    code: params.couponCode,
    userId: params.userId,
    baseAmountMinor: baseCheckoutMinor,
    currency,
    usdToInrRate: usdRate,
    target: "subscription",
  });

  const amountMinor = Math.max(100, baseCheckoutMinor - couponEval.discountMinor);
  const couponId = couponEval.coupon?.id ?? null;
  const normalizedCouponCode = couponEval.code;
  const couponDiscountPaise = couponEval.discountMinor;

  if (!env.razorpayKeyId || !env.razorpayKeySecret) {
    throw new ApiError(
      "provider_unavailable",
      "Razorpay checkout is not configured on this server. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.",
    );
  }

  const invoice = `SUB-${Date.now().toString(36).toUpperCase()}-${randomUUID().slice(0, 4).toUpperCase()}`;
  const durationDays = plan.durationDays || 30;
  const [payment] = await db
    .insert(payments)
    .values({
      userId: params.userId,
      packageId: null,
      gateway: "razorpay",
      purchaseType: "subscription",
      amountPaise: amountMinor,
      currency,
      baseAmountMinor: amountMinor,
      taxPaise: 0,
      gatewayFeePaise: 0,
      discountPaise: couponDiscountPaise,
      couponCode: normalizedCouponCode,
      status: "created",
      nextReconcileAt: new Date(Date.now() + 30_000),
      idempotencyKey: params.idempotencyKey ?? null,
      invoiceNumber: invoice,
      metadata: {
        flow: "subscription",
        planSlug: plan.slug,
        planId: plan.id,
        currency,
        lockedUsdToInrRate: currency === "USD" ? usdRate : 1,
        creditedInrPaise: currency === "USD" ? Math.round(amountMinor * usdRate) : amountMinor,
        durationDays,
        autoRenew: Boolean(params.autoRenew),
        allowWalletOverage: Boolean(params.allowWalletOverage),
        couponId,
        discountPaise: couponDiscountPaise,
        discountInrPaise: couponEval.discountInrPaise,
        monthlyAllowancePaise:
          plan.slug === "ai-text-combo"
            ? proCfg.textComboAllowancePaise
            : plan.slug === "text-combo-4"
              ? proCfg.textCombo4AllowancePaise
              : plan.slug === "text-combo-10"
                ? proCfg.textCombo10AllowancePaise
                : plan.slug === "text-combo-4-annual"
                  ? proCfg.textCombo4AllowancePaise * 12
                  : plan.slug === "text-combo-10-annual"
                    ? proCfg.textCombo10AllowancePaise * 12
                    : plan.monthlyAllowancePaise,
      },
    })
    .returning();

  const { gatewayOrderId } = await ensureRazorpayOrderForPayment({
    payment: payment!,
    notes: {
      prorouter_payment_id: payment!.id,
      prorouter_flow: "subscription",
      plan_slug: plan.slug,
      user_id: params.userId,
    },
    fetchImpl: params.fetchImpl,
  });

  return {
    paymentId: payment!.id,
    invoice,
    amountPaise: amountMinor,
    discountPaise: couponDiscountPaise,
    amountFormatted: currency === "USD" ? `$${(amountMinor / 100).toFixed(2)}` : formatMoney(amountMinor),
    currency,
    gateway: "razorpay",
    gatewayOrderId,
    keyId: env.razorpayKeyId,
    planSlug: plan.slug,
    durationDays,
  };
}
