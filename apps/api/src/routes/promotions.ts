import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { and, desc, eq, gt, lt, sql } from "drizzle-orm";
import { astraCampaigns, astraEntitlements, auditLogs, getDb, giftCodeRedemptions, giftCodes, notifications } from "@pro/database";
import { ApiError, formatMoney, randomCode, isDailyFreeEligible, resolveDailyFreeEligibleId, getNextResetTimeForTimezone } from "@pro/shared";
import { requireSessionUser } from "../lib/auth.js";
import { authenticateRequest } from "../lib/request-auth.js";
import { checkRateLimit } from "../lib/ratelimit.js";
import { getDailyFreeQuota, getConfiguredFreeModels, getDailyQuotaTimezone, getDailyAllowanceLimit } from "../lib/daily-entitlement.js";
import { getFlag } from "../lib/settings.js";

const activatePromoSchema = z.object({
  canonicalModelId: z.string().trim().min(1).max(120).optional(),
  modelId: z.string().trim().min(1).max(120).optional(),
});

async function getActiveCampaign() {
  const db = await getDb();
  const now = new Date();
  const rows = await db.select().from(astraCampaigns).where(and(eq(astraCampaigns.active, true), lt(astraCampaigns.startsAt, now))).orderBy(desc(astraCampaigns.startsAt));
  return rows.find((c) => !c.endsAt || c.endsAt > now) ?? null;
}

/** Every eligible user has a personal code (§29) — created lazily on first view. */
async function getOrCreatePersonalCode(userId: string, campaignId: string): Promise<string> {
  const db = await getDb();
  const existing = await db.select().from(giftCodes).where(and(eq(giftCodes.ownerUserId, userId), eq(giftCodes.campaignId, campaignId)));
  if (existing[0]) return existing[0].code;
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = `PRO-${randomCode(6)}`;
    const clash = await db.select({ id: giftCodes.id }).from(giftCodes).where(eq(giftCodes.code, code));
    if (clash.length === 0) {
      await db.insert(giftCodes).values({ campaignId, code, ownerUserId: userId, status: "active" });
      return code;
    }
  }
  throw new ApiError("internal_error", "Could not allocate a referral code. Please retry.");
}

export async function promotionRoutes(app: FastifyInstance) {
  // Public campaign info (for the landing/promo UI)
  app.get("/promotions/astra", async (request) => {
    const ip = request.ip || "unknown";
    const rl = checkRateLimit(`ip:${ip}:promo:astra`, 60, 60);
    if (!rl.allowed) throw new ApiError("rate_limit_exceeded", "Too many requests. Try again shortly.", { retryAfter: rl.retryAfterSec });
    const enabled = await getFlag("astra_promotion", true);
    const campaign = await getActiveCampaign();
    if (!enabled || !campaign) return { available: false, campaign: null };
    let entitlement: { activatedAt: string; expiresAt: string; daysLeft: number } | null = null;
    let myCode: string | null = null;
    const auth = await authenticateRequest(request, { optional: true }).catch(() => null);
    if (auth) {
      const db = await getDb();
      const ent = await db.select().from(astraEntitlements).where(and(eq(astraEntitlements.userId, auth.user.id), eq(astraEntitlements.status, "active"), gt(astraEntitlements.expiresAt, new Date()))).orderBy(desc(astraEntitlements.activatedAt));
      if (ent[0]) {
        const msLeft = ent[0].expiresAt.getTime() - Date.now();
        entitlement = { activatedAt: ent[0].activatedAt.toISOString(), expiresAt: ent[0].expiresAt.toISOString(), daysLeft: Math.max(0, Math.ceil(msLeft / 86400_000)) };
      }
      myCode = await getOrCreatePersonalCode(auth.user.id, campaign.id);
    }
    return {
      available: true,
      campaign: {
        name: campaign.name,
        originalPricePaise: campaign.originalPricePaise,
        originalPriceFormatted: formatMoney(campaign.originalPricePaise),
        discountPercent: campaign.discountPercent,
        promoPricePaise: campaign.promoPricePaise,
        promoPriceFormatted: formatMoney(campaign.promoPricePaise),
        trialDays: campaign.trialDays,
        endsAt: campaign.endsAt?.toISOString() ?? null,
        active: campaign.active,
      },
      entitlement,
      myCode,
    };
  });

  // Redeem a referral/gift code (§26, §49, §50)
  app.post("/promotions/astra/redeem", async (request, reply) => {
    const user = await requireSessionUser(request);
    const ip = request.ip || "unknown";
    const userRl = checkRateLimit(`user:${user.id}:promo:redeem`, 10, 60);
    if (!userRl.allowed) throw new ApiError("rate_limit_exceeded", "Too many redemption attempts. Try again shortly.", { retryAfter: userRl.retryAfterSec });
    const ipRl = checkRateLimit(`ip:${ip}:promo:redeem`, 20, 60);
    if (!ipRl.allowed) throw new ApiError("rate_limit_exceeded", "Too many redemption attempts. Try again shortly.", { retryAfter: ipRl.retryAfterSec });

    const enabled = await getFlag("astra_promotion", true);
    if (!enabled) throw new ApiError("campaign_inactive", "The Astra promotion is currently inactive.");
    const body = z.object({ code: z.string().min(4).max(32) }).parse(request.body);
    const rawCode = body.code.trim().toUpperCase();
    const db = await getDb();

    const campaign = await getActiveCampaign();
    if (!campaign) throw new ApiError("campaign_inactive", "No active Astra campaign.");

    // Lock the giftCodes row with FOR UPDATE inside a single transaction to prevent concurrent over-redemption.
    const activatedAt = new Date();
    const expiresAt = new Date(activatedAt.getTime() + campaign.trialDays * 86400_000);
    try {
      await db.transaction(async (tx: any) => {
        const codes = await tx.select().from(giftCodes).where(eq(giftCodes.code, rawCode)).for("update");
        const code = codes[0];
        if (!code) throw new ApiError("invalid_code", "This code is not valid.");
        if (code.status !== "active") throw new ApiError("invalid_code", "This code has been suspended or revoked.");
        if (code.expiresAt && code.expiresAt < activatedAt) throw new ApiError("code_expired", "This code has expired.");

        // Server-side self-redemption check — owner id NEVER comes from client (§50)
        if (code.ownerUserId && code.ownerUserId === user.id) {
          throw new ApiError("self_redemption_not_allowed", "You cannot redeem your own referral code. Share it with a friend instead.");
        }

        const already = await tx
          .select({ id: giftCodeRedemptions.id })
          .from(giftCodeRedemptions)
          .where(and(eq(giftCodeRedemptions.codeId, code.id), eq(giftCodeRedemptions.redeemerUserId, user.id)));
        if (already.length > 0) throw new ApiError("already_redeemed", "You have already redeemed this code.");

        const maxPerCode = code.maxRedemptions ?? campaign.maxRedemptionsPerCode ?? null;
        if (!campaign.allowMultiRedeem && code.redemptionCount > 0) {
          throw new ApiError("already_redeemed", "This code has already been used.");
        }
        if (maxPerCode !== null && code.redemptionCount >= maxPerCode) {
          throw new ApiError("invalid_code", "This code has reached its redemption limit.");
        }

        await tx.insert(giftCodeRedemptions).values({ campaignId: campaign.id, codeId: code.id, redeemerUserId: user.id });
        await tx.update(giftCodes).set({ redemptionCount: sql`${giftCodes.redemptionCount} + 1` }).where(eq(giftCodes.id, code.id));
        await tx.insert(astraEntitlements).values({ userId: user.id, campaignId: campaign.id, sourceCodeId: code.id, activatedAt, expiresAt, status: "active" });
        await tx.insert(notifications).values({
          userId: user.id,
          type: "astra_activated",
          title: "🎉 Astra activated!",
          body: `Your GPT Astra access is active for ${campaign.trialDays} days.`,
          href: "/dashboard/astra",
        });
        await tx.insert(auditLogs).values({ actorUserId: user.id, action: "astra.redeem", targetType: "gift_code", targetId: code.id, metadata: { campaign: campaign.slug } });
      });
    } catch (err) {
      if (String((err as Error).message).includes("redemptions_code_user_uq")) {
        throw new ApiError("already_redeemed", "You have already redeemed this code.");
      }
      if (String((err as Error).message).includes("astra_entitlements_code_user_uq")) {
        throw new ApiError("already_redeemed", "You have already redeemed this code.");
      }
      throw err;
    }

    return reply.send({
      success: true,
      entitlement: { activatedAt: activatedAt.toISOString(), expiresAt: expiresAt.toISOString(), daysLeft: campaign.trialDays },
      message: "Astra activated!",
    });
  });

  // Referral dashboard data (§29)
  app.get("/promotions/astra/referral", async (request) => {
    const user = await requireSessionUser(request);
    const rl = checkRateLimit(`user:${user.id}:promo:referral`, 60, 60);
    if (!rl.allowed) throw new ApiError("rate_limit_exceeded", "Too many requests. Try again shortly.", { retryAfter: rl.retryAfterSec });
    const enabled = await getFlag("referral_system", true);
    if (!enabled) throw new ApiError("forbidden", "Referral system is disabled.");
    const campaign = await getActiveCampaign();
    if (!campaign) throw new ApiError("campaign_inactive", "No active campaign.");
    const db = await getDb();
    const code = await getOrCreatePersonalCode(user.id, campaign.id);
    const codes = await db.select().from(giftCodes).where(eq(giftCodes.code, code));
    const codeRow = codes[0];
    const redemptions = await db.select({ count: sql<number>`count(*)::int` }).from(giftCodeRedemptions).where(eq(giftCodeRedemptions.codeId, codeRow!.id));
    const activeCount = await db.select({ count: sql<number>`count(*)::int` }).from(astraEntitlements).where(and(eq(astraEntitlements.sourceCodeId, codeRow!.id), eq(astraEntitlements.status, "active"), gt(astraEntitlements.expiresAt, new Date())));
    return {
      code,
      sharePath: `/redeem?code=${code}`,
      successfulRedemptions: redemptions[0]?.count ?? 0,
      activeAstraUsers: activeCount[0]?.count ?? 0,
      trialDays: campaign.trialDays,
    };
  });

  // ── Permanent Daily Free-Token Entitlement (§Phase 5) ──
  const getPromoStatusHandler = async (request: any) => {
    const ip = request.ip || "unknown";
    const rl = checkRateLimit(`ip:${ip}:promo:status`, 120, 60);
    if (!rl.allowed) throw new ApiError("rate_limit_exceeded", "Too many requests. Try again shortly.", { retryAfter: rl.retryAfterSec });
    const q = z.object({ modelId: z.string().trim().max(120).optional() }).parse(request.query ?? {});
    const queryModel = q.modelId;
    const configuredModels = await getConfiguredFreeModels();
    const tz = await getDailyQuotaTimezone();
    const dailyLimit = await getDailyAllowanceLimit();
    const isModelEligible = queryModel ? resolveDailyFreeEligibleId(queryModel, configuredModels) !== null : true;
    const nextReset = getNextResetTimeForTimezone(tz);

    let status = {
      campaign: "daily-free-entitlement",
      name: "Daily Free Token Entitlement",
      eligibleModels: configuredModels,
      timezone: tz,
      modelId: queryModel ?? null,
      isModelEligible,
      activated: true,
      active: true,
      dailyAllowanceTokens: dailyLimit,
      tokensConsumedToday: 0,
      tokensRemainingToday: dailyLimit,
      nextResetAt: nextReset.toISOString(),
      remainingMs: nextReset.getTime() - Date.now(),
      remainingFormatted: `${dailyLimit.toLocaleString()} / ${dailyLimit.toLocaleString()} free tokens remaining`,
      quota: {
        maxRequestsPerDay: 5000,
        requestsConsumed: 0,
        maxTokensPerDay: dailyLimit,
        tokensConsumed: 0,
        tokensRemaining: dailyLimit,
        quotaExceeded: false,
      },
    };

    const auth = await authenticateRequest(request, { optional: true }).catch(() => null);
    if (auth) {
      const quota = await getDailyFreeQuota(auth.user.id);
      const remainingMs = Math.max(0, new Date(quota.nextResetAt).getTime() - Date.now());
      const hours = Math.floor(remainingMs / (1000 * 60 * 60));
      const minutes = Math.floor((remainingMs % (1000 * 60 * 60)) / (1000 * 60));

      status = {
        ...status,
        activated: true,
        active: quota.tokensRemaining > 0,
        dailyAllowanceTokens: quota.dailyLimit,
        tokensConsumedToday: quota.tokensConsumed,
        tokensRemainingToday: quota.tokensRemaining,
        nextResetAt: quota.nextResetAt,
        remainingMs,
        remainingFormatted: `${quota.tokensRemaining.toLocaleString()} tokens left · Resets in ${hours}h ${minutes}m`,
        quota: {
          maxRequestsPerDay: 5000,
          requestsConsumed: 0,
          maxTokensPerDay: quota.dailyLimit,
          tokensConsumed: quota.tokensConsumed,
          tokensRemaining: quota.tokensRemaining,
          quotaExceeded: quota.tokensRemaining <= 0,
        },
      };
    }

    return status;
  };

  const activatePromoHandler = async (request: any) => {
    const user = await requireSessionUser(request);
    const rl = checkRateLimit(`user:${user.id}:promo:activate`, 20, 60);
    if (!rl.allowed) throw new ApiError("rate_limit_exceeded", "Too many activation requests. Try again shortly.", { retryAfter: rl.retryAfterSec });
    const body = activatePromoSchema.parse(request.body ?? {});
    const modelToActivate = body.canonicalModelId || body.modelId;

    if (modelToActivate && !isDailyFreeEligible(modelToActivate)) {
      throw new ApiError(
        "not_eligible",
        `Model '${modelToActivate}' is not eligible for the daily free token entitlement. Only DeepSeek V4.1 Flash and Qwen 27B qualify.`
      );
    }

    const quota = await getDailyFreeQuota(user.id);
    return {
      ok: true,
      alreadyActivated: true,
      active: quota.tokensRemaining > 0,
      dailyAllowanceTokens: quota.dailyLimit,
      tokensConsumedToday: quota.tokensConsumed,
      tokensRemainingToday: quota.tokensRemaining,
      nextResetAt: quota.nextResetAt,
      remainingFormatted: `${quota.tokensRemaining.toLocaleString()} / ${quota.dailyLimit.toLocaleString()} free tokens remaining`,
      eligibleModels: ["deepseek-v4.1-flash", "qwen3.8-27b"],
      quota: {
        maxTokensPerDay: quota.dailyLimit,
        tokensConsumed: quota.tokensConsumed,
        tokensRemaining: quota.tokensRemaining,
        quotaExceeded: quota.tokensRemaining <= 0,
      },
    };
  };

  app.get("/promotions/daily-entitlement", getPromoStatusHandler);
  app.get("/promotions/launch-48h", getPromoStatusHandler);
  app.get("/promotions/status", getPromoStatusHandler);
  app.get("/api/promotions/status", getPromoStatusHandler);

  app.post("/promotions/daily-entitlement/activate", activatePromoHandler);
  app.post("/promotions/launch-48h/activate", activatePromoHandler);
  app.post("/promotions/activate", activatePromoHandler);
  app.post("/api/promotions/activate", activatePromoHandler);
}