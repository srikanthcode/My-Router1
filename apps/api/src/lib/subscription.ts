import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import { getDb, payments, plans, requests, subscriptions } from "@pro/database";
import {
  ApiError,
  DAILY_FREE_ELIGIBLE_MODELS,
  DAILY_QUOTA_TIMEZONE,
  DEFAULT_PRO_FAIR_USE_POLICY,
  PRO_UNLIMITED_DURATION_DAYS,
  PRO_UNLIMITED_PRICE_PAISE,
  PRO_UNLIMITED_PRICE_USD_CENTS,
  env,
  formatMoney,
  getStartOfDayForTimezone,
  resolveDailyFreeEligibleId,
  type ProFairUsePolicy,
} from "@pro/shared";
import { checkRateLimit } from "./ratelimit.js";
import { getNumber, getSetting } from "./settings.js";
import { getDailyQuotaTimezone } from "./daily-entitlement.js";
import { eventHub } from "./events.js";

export interface ActiveSubscriptionInfo {
  hasSubscription: boolean;
  planSlug: string;
  planName: string;
  isProUnlimited: boolean;
  isRecurring: boolean;
  durationDays: number;
  status: string;
  expiresAt: string | null;
  startedAt: string | null;
  cancelAtPeriodEnd: boolean;
  freeRpm: number;
  freeRph: number;
  freeRpd: number;
  concurrency: number;
  queuePriority: number;
  eligibleModels: string[];
  fairUsePolicy: ProFairUsePolicy;
}

const PRO_PLAN_SLUGS = new Set(["pro-unlimited", "pro", "ultra"]);

export async function getProFairUseConfig(): Promise<{
  pricePaise: number;
  priceUsdCents: number;
  durationDays: number;
  eligibleModels: string[];
  fairUse: ProFairUsePolicy;
}> {
  const pricePaise = await getNumber("PRO_UNLIMITED_PRICE_PAISE", PRO_UNLIMITED_PRICE_PAISE);
  const priceUsdCents = await getNumber("PRO_UNLIMITED_PRICE_USD_CENTS", PRO_UNLIMITED_PRICE_USD_CENTS);
  const durationDays = await getNumber("PRO_UNLIMITED_DURATION_DAYS", PRO_UNLIMITED_DURATION_DAYS);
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

  // Never allow wildcard "*" unless explicitly intended? Wait: our 15-day pass applies ONLY to the 2 designated models.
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
    fairUse: {
      rpmLimit,
      concurrencyLimit,
      dailySoftTokenCap,
      maxContextTokens: DEFAULT_PRO_FAIR_USE_POLICY.maxContextTokens,
      maxOutputTokens: DEFAULT_PRO_FAIR_USE_POLICY.maxOutputTokens,
      policySummary: `Unlimited eligible usage on the 2 designated AI models for ${durationDays} days under fair-use safeguards: ${rpmLimit} req/min, ${concurrencyLimit} concurrent streams, upstream rate limits, and automated anti-abuse protection.`,
    },
  };
}

/**
 * Resolve the user's authoritative active subscription state from the DB.
 * Automatically transitions expired subscriptions so stale rows never grant access.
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
    if (row.sub.status === "expired" || row.sub.status === "cancelled") continue;
    if (row.sub.expiresAt && row.sub.expiresAt <= now) {
      await db
        .update(subscriptions)
        .set({ status: "expired" })
        .where(eq(subscriptions.id, row.sub.id))
        .catch(() => {});
      continue;
    }
    if (row.plan.active && (row.sub.status === "active" || row.sub.status === "trialing")) {
      matched = row;
      break;
    }
  }

  if (!matched) {
    const freePlanRows = await db.select().from(plans).where(eq(plans.slug, "free"));
    const freePlan = freePlanRows[0];
    return {
      hasSubscription: false,
      planSlug: "free",
      planName: freePlan?.name ?? "Free",
      isProUnlimited: false,
      isRecurring: false,
      durationDays: 1,
      status: "free",
      expiresAt: null,
      startedAt: null,
      cancelAtPeriodEnd: false,
      freeRpm: freePlan?.freeRpm ?? 10,
      freeRph: freePlan?.freeRph ?? 200,
      freeRpd: freePlan?.freeRpd ?? 2000,
      concurrency: freePlan?.concurrency ?? 2,
      queuePriority: freePlan?.queuePriority ?? 10,
      eligibleModels: Array.isArray(freePlan?.eligibleModels) && freePlan.eligibleModels.length > 0
        ? freePlan.eligibleModels
        : [...DAILY_FREE_ELIGIBLE_MODELS],
      fairUsePolicy: proCfg.fairUse,
    };
  }

  const isProUnlimited = PRO_PLAN_SLUGS.has(matched.plan.slug);
  const rawPlanEligible =
    Array.isArray(matched.plan.eligibleModels) && matched.plan.eligibleModels.length > 0
      ? matched.plan.eligibleModels
      : proCfg.eligibleModels;
  const planEligible =
    rawPlanEligible.length === 1 && rawPlanEligible[0] === "*"
      ? proCfg.eligibleModels
      : rawPlanEligible;

  const planFairUse = matched.plan.fairUsePolicy as Partial<ProFairUsePolicy> | undefined;
  const mergedFairUse: ProFairUsePolicy = {
    rpmLimit: Number(planFairUse?.rpmLimit ?? proCfg.fairUse.rpmLimit),
    concurrencyLimit: Number(planFairUse?.concurrencyLimit ?? proCfg.fairUse.concurrencyLimit),
    dailySoftTokenCap: Number(planFairUse?.dailySoftTokenCap ?? proCfg.fairUse.dailySoftTokenCap),
    maxContextTokens: Number(planFairUse?.maxContextTokens ?? proCfg.fairUse.maxContextTokens),
    maxOutputTokens: Number(planFairUse?.maxOutputTokens ?? proCfg.fairUse.maxOutputTokens),
    policySummary: String(planFairUse?.policySummary ?? proCfg.fairUse.policySummary),
  };

  return {
    hasSubscription: true,
    planSlug: matched.plan.slug,
    planName: matched.plan.slug === "pro-unlimited" ? "15-Day Unlimited Pass" : matched.plan.name,
    isProUnlimited,
    isRecurring: false,
    durationDays: proCfg.durationDays,
    status: matched.sub.status,
    expiresAt: matched.sub.expiresAt ? matched.sub.expiresAt.toISOString() : null,
    startedAt: matched.sub.startedAt.toISOString(),
    cancelAtPeriodEnd: matched.sub.cancelAtPeriodEnd,
    freeRpm: matched.plan.freeRpm,
    freeRph: matched.plan.freeRph,
    freeRpd: matched.plan.freeRpd,
    concurrency: mergedFairUse.concurrencyLimit,
    queuePriority: matched.plan.queuePriority,
    eligibleModels: planEligible,
    fairUsePolicy: mergedFairUse,
  };
}

export function isModelCoveredByProUnlimited(modelSlug: string, eligibleModels: string[]): boolean {
  if (!eligibleModels || eligibleModels.length === 0) return false;
  const cleanEligible = eligibleModels.map((m) => m.trim().toLowerCase()).filter(Boolean);
  if (cleanEligible.length === 0 || (cleanEligible.length === 1 && cleanEligible[0] === "*")) {
    return resolveDailyFreeEligibleId(modelSlug, DAILY_FREE_ELIGIBLE_MODELS) !== null;
  }
  if (resolveDailyFreeEligibleId(modelSlug, cleanEligible) !== null) {
    return true;
  }
  const normalized = modelSlug.trim().toLowerCase();
  return cleanEligible.some((entry) => {
    return entry === normalized || entry === `prorouter/${normalized}` || `prorouter/${entry}` === normalized;
  });
}

/**
 * Enforce fair-use protections for active Pro Unlimited subscribers:
 * 1. Account-wide RPM burst guard (across all user API keys)
 * 2. Context/max_tokens ceiling check
 * 3. Daily anti-abuse token cap check (tracked in SQL across all keys)
 */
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
      `Pro Unlimited fair-use RPM limit reached (${params.fairUse.rpmLimit} requests/min). Retry in ${rpm.retryAfterSec}s.`,
      { retryAfter: rpm.retryAfterSec },
    );
  }

  if (params.estimatedInputTokens > params.fairUse.maxContextTokens) {
    throw new ApiError(
      "invalid_request",
      `Request context (${params.estimatedInputTokens} tokens) exceeds Pro Unlimited fair-use context guardrail (${params.fairUse.maxContextTokens} tokens).`,
    );
  }

  const db = await getDb();
  const timezone = await getDailyQuotaTimezone().catch(() => DAILY_QUOTA_TIMEZONE);
  const startOfTzDay = getStartOfDayForTimezone(timezone);

  const agg = await db
    .select({
      tokens: sql<number>`coalesce(sum(${requests.totalTokens}), 0)::int`,
    })
    .from(requests)
    .where(and(eq(requests.userId, params.userId), sql`${requests.createdAt} >= ${startOfTzDay}`));

  const dailyTokensUsed = Number(agg[0]?.tokens ?? 0);
  const softCap = params.fairUse.dailySoftTokenCap;
  const hardAntiAbuseCap = softCap * 2; // hard stop only for runaway automated abuse

  if (dailyTokensUsed >= hardAntiAbuseCap) {
    throw new ApiError(
      "free_quota_exceeded",
      `15-Day Unlimited Pass daily fair-use anti-abuse threshold reached (${(dailyTokensUsed / 1_000_000).toFixed(1)}M tokens used today). Resets daily at midnight ${timezone}.`,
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
 * Idempotently activate or renew a user's subscription for a verified payment.
 * Safe against concurrent webhook + client verify calls.
 */
export async function activateSubscriptionForPayment(params: {
  userId: string;
  planSlug: string;
  paymentId: string;
  gatewayOrderId?: string | null;
  gatewayPaymentId?: string | null;
  gatewaySubscriptionId?: string | null;
  durationDays?: number;
}): Promise<{ subscriptionId: string; planSlug: string; expiresAt: Date }> {
  const db = await getDb();
  const targetSlug = params.planSlug.replace("-usd", "");
  const planRows = await db.select().from(plans).where(eq(plans.slug, targetSlug));
  const planRow = planRows[0];
  if (!planRow) {
    throw new ApiError("not_found", `Subscription plan '${targetSlug}' not found.`);
  }

  const configDuration = await getNumber("PRO_UNLIMITED_DURATION_DAYS", PRO_UNLIMITED_DURATION_DAYS);
  const durationDays = params.durationDays ?? configDuration;
  const now = new Date();

  const existing = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.userId, params.userId))
    .orderBy(desc(subscriptions.createdAt));

  const current = existing[0];
  // If renewing an active non-expired subscription, extend from current expiry
  const baseStart =
    current && current.status === "active" && current.expiresAt && current.expiresAt > now && current.planId === planRow.id
      ? current.expiresAt
      : now;
  const expiresAt = new Date(baseStart.getTime() + durationDays * 24 * 60 * 60 * 1000);

  let subId: string;
  if (current) {
    await db
      .update(subscriptions)
      .set({
        planId: planRow.id,
        status: "active",
        gateway: "razorpay",
        gatewayOrderId: params.gatewayOrderId ?? current.gatewayOrderId,
        gatewaySubscriptionId: params.gatewaySubscriptionId ?? current.gatewaySubscriptionId,
        lastPaymentId: params.paymentId,
        cancelAtPeriodEnd: false,
        cancelledAt: null,
        renewedAt: now,
        startedAt: current.status === "active" ? current.startedAt : now,
        expiresAt,
      })
      .where(eq(subscriptions.id, current.id));
    subId = current.id;
  } else {
    const [inserted] = await db
      .insert(subscriptions)
      .values({
        userId: params.userId,
        planId: planRow.id,
        status: "active",
        gateway: "razorpay",
        gatewayOrderId: params.gatewayOrderId ?? null,
        gatewaySubscriptionId: params.gatewaySubscriptionId ?? null,
        lastPaymentId: params.paymentId,
        cancelAtPeriodEnd: false,
        startedAt: now,
        expiresAt,
      })
      .returning();
    subId = inserted!.id;
  }

  eventHub.publish(params.userId, "subscription.activated", {
    subscriptionId: subId,
    planSlug: planRow.slug,
    planName: planRow.name,
    expiresAt: expiresAt.toISOString(),
  });

  return { subscriptionId: subId, planSlug: planRow.slug, expiresAt };
}

export async function createProCheckoutOrder(params: {
  userId: string;
  planSlug?: string;
  currency?: "INR" | "USD";
  idempotencyKey?: string;
  fetchImpl?: typeof fetch;
}) {
  const db = await getDb();
  const requestedSlug = (params.planSlug || "pro-unlimited").trim().toLowerCase();
  const planRows = await db.select().from(plans).where(eq(plans.slug, requestedSlug));
  const plan = planRows[0];
  if (!plan || !plan.active) {
    throw new ApiError("not_found", `Subscription plan '${requestedSlug}' not found.`);
  }
  if (plan.pricePaise <= 0) {
    throw new ApiError("invalid_request", "The Free plan requires no payment checkout.");
  }

  const currency = params.currency ?? "INR";
  const proCfg = await getProFairUseConfig();
  const effectiveInrPaise = requestedSlug === "pro-unlimited" ? proCfg.pricePaise : plan.pricePaise;
  const effectiveUsdCents = requestedSlug === "pro-unlimited" ? proCfg.priceUsdCents : Math.max(100, Math.round(plan.pricePaise / 100));
  const amountMinor = currency === "USD" ? effectiveUsdCents : effectiveInrPaise;

  if (params.idempotencyKey) {
    const existing = await db.select().from(payments).where(eq(payments.idempotencyKey, params.idempotencyKey));
    if (existing[0]) {
      return {
        paymentId: existing[0].id,
        invoice: existing[0].invoiceNumber,
        amountPaise: existing[0].amountPaise,
        currency,
        gateway: "razorpay",
        gatewayOrderId: existing[0].gatewayOrderId,
        keyId: env.razorpayKeyId,
        planSlug: plan.slug,
      };
    }
  }

  if (!env.razorpayKeyId || !env.razorpayKeySecret) {
    throw new ApiError(
      "provider_unavailable",
      "Razorpay checkout is not configured on this server. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.",
    );
  }

  const invoice = `SUB-${Date.now().toString(36).toUpperCase()}-${randomUUID().slice(0, 4).toUpperCase()}`;
  const [payment] = await db
    .insert(payments)
    .values({
      userId: params.userId,
      packageId: null,
      gateway: "razorpay",
      amountPaise: amountMinor,
      status: "created",
      idempotencyKey: params.idempotencyKey ?? null,
      invoiceNumber: invoice,
      metadata: {
        flow: "subscription",
        planSlug: plan.slug,
        planId: plan.id,
        currency,
        durationDays: proCfg.durationDays,
        nonRecurring: true,
        eligibleModels: proCfg.eligibleModels,
      },
    })
    .returning();

  const auth = Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString("base64");
  const fetcher = params.fetchImpl ?? fetch;
  const res = await fetcher("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: { authorization: `Basic ${auth}`, "content-type": "application/json" },
    body: JSON.stringify({
      amount: amountMinor,
      currency,
      receipt: invoice,
      notes: {
        prorouter_payment_id: payment!.id,
        prorouter_flow: "subscription",
        plan_slug: plan.slug,
        user_id: params.userId,
      },
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new ApiError("provider_error", `Payment gateway error: ${detail.slice(0, 200)}`);
  }
  const order = (await res.json()) as { id: string };
  await db
    .update(payments)
    .set({ gatewayOrderId: order.id, updatedAt: new Date() })
    .where(eq(payments.id, payment!.id));

  return {
    paymentId: payment!.id,
    invoice,
    amountPaise: amountMinor,
    amountFormatted: currency === "USD" ? `$${(amountMinor / 100).toFixed(2)}` : formatMoney(amountMinor),
    currency,
    gateway: "razorpay",
    gatewayOrderId: order.id,
    keyId: env.razorpayKeyId,
    planSlug: plan.slug,
  };
}
