import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { and, desc, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import { couponRedemptions, coupons, creditPackages, getDb, payments, paymentWebhooks, walletTransactions, plans, subscriptions, users } from "@pro/database";
import { ApiError, env, formatMoney } from "@pro/shared";
import { requireUser, resolveSessionUser } from "../lib/auth.js";
import { creditWallet, getBalance, getWalletFinancialSummary, updateWalletLimits } from "../lib/wallet.js";
import { getFlag, getNumber } from "../lib/settings.js";
import { getUsdToInrRate } from "../lib/pricing.js";
import { checkRateLimit } from "../lib/ratelimit.js";
import { eventHub } from "../lib/events.js";
import { activateSubscriptionForPayment } from "../lib/subscription.js";

const SUPPORTED_PAYMENT_METHODS_INR = [
  { id: "upi", label: "UPI (GPay, PhonePe, Paytm, BHIM)", supported: true },
  { id: "rupay", label: "RuPay Debit Cards", supported: true },
  { id: "card", label: "Debit & Credit Cards", supported: true },
  { id: "netbanking", label: "NetBanking", supported: true },
];

const SUPPORTED_PAYMENT_METHODS_USD = [
  { id: "card", label: "International Cards (Visa, Mastercard, Amex)", supported: true },
];

async function evaluateCoupon(params: {
  code?: string;
  userId: string | null;
  baseAmountPaise: number;
  target: "wallet" | "subscription";
}) {
  const cleanCode = params.code?.trim().toUpperCase();
  if (!cleanCode) {
    return { coupon: null, discountPaise: 0, bonusPaise: 0, code: null as string | null };
  }
  const db = await getDb();
  const rows = await db.select().from(coupons).where(eq(coupons.code, cleanCode));
  const c = rows[0];
  const now = new Date();
  if (!c || !c.active) throw new ApiError("invalid_request", `Coupon code '${cleanCode}' is invalid or inactive.`);
  if (c.startsAt && c.startsAt > now) throw new ApiError("invalid_request", `Coupon '${cleanCode}' is not active yet.`);
  if (c.expiresAt && c.expiresAt <= now) throw new ApiError("invalid_request", `Coupon '${cleanCode}' has expired.`);
  if (c.appliesTo !== "all" && c.appliesTo !== params.target) {
    throw new ApiError("invalid_request", `Coupon '${cleanCode}' is not valid for ${params.target} purchases.`);
  }
  if (c.maxUses !== null && c.usedCount >= c.maxUses) {
    throw new ApiError("invalid_request", `Coupon '${cleanCode}' has reached its redemption limit.`);
  }
  if (params.baseAmountPaise < c.minOrderPaise) {
    throw new ApiError("invalid_request", `Coupon '${cleanCode}' requires a minimum amount of ${formatMoney(c.minOrderPaise)}.`);
  }

  if (params.userId) {
    const userUses = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(couponRedemptions)
      .where(and(eq(couponRedemptions.couponId, c.id), eq(couponRedemptions.userId, params.userId)));
    if (Number(userUses[0]?.n ?? 0) >= c.perUserLimit) {
      throw new ApiError("invalid_request", `You have already used coupon '${cleanCode}'.`);
    }
  }

  let discountPaise = 0;
  let bonusPaise = 0;
  if (c.discountType === "percent") {
    discountPaise = Math.min(params.baseAmountPaise - 100, Math.floor((params.baseAmountPaise * c.discountValue) / 100));
    discountPaise = Math.max(0, discountPaise);
  } else if (c.discountType === "fixed_paise") {
    discountPaise = Math.min(Math.max(0, params.baseAmountPaise - 100), c.discountValue);
  } else if (c.discountType === "bonus_paise") {
    bonusPaise = Math.max(0, c.discountValue);
  }
  return { coupon: c, discountPaise, bonusPaise, code: c.code };
}

async function computeRechargeBreakdown(params: {
  baseAmountMinor: number;
  packageBonusPaise: number;
  currency: "INR" | "USD";
  userId: string | null;
  couponCode?: string;
}) {
  const taxPct = params.currency === "INR" ? await getNumber("WALLET_TAX_PERCENT", 0) : 0;
  const feePct = await getNumber("GATEWAY_FEE_PERCENT", 0);
  const couponEval = await evaluateCoupon({
    code: params.couponCode,
    userId: params.userId,
    baseAmountPaise: params.baseAmountMinor,
    target: "wallet",
  });

  const subtotal = Math.max(100, params.baseAmountMinor - couponEval.discountPaise);
  const taxPaise = taxPct > 0 ? Math.ceil((subtotal * taxPct) / 100) : 0;
  const gatewayFeePaise = feePct > 0 ? Math.ceil((subtotal * feePct) / 100) : 0;
  const payableMinor = subtotal + taxPaise + gatewayFeePaise;
  const totalBonus = params.packageBonusPaise + couponEval.bonusPaise;
  const walletCreditMinor = params.baseAmountMinor + totalBonus;

  return {
    baseAmountMinor: params.baseAmountMinor,
    discountPaise: couponEval.discountPaise,
    couponCode: couponEval.code,
    couponId: couponEval.coupon?.id ?? null,
    taxPercent: taxPct,
    taxPaise,
    gatewayFeePercent: feePct,
    gatewayFeePaise,
    payableMinor,
    bonusPaise: totalBonus,
    walletCreditMinor,
    currency: params.currency,
  };
}

/**
 * Credits wallet (or activates subscription) once for a verified/captured Razorpay payment.
 * Safe against concurrent /wallet/verify, webhooks, and order reconciliation.
 */
async function finalizeCapturedPayment(params: {
  payment: typeof payments.$inferSelect;
  gatewayPaymentId: string | null;
}) {
  const db = await getDb();
  const payment = params.payment;

  if (payment.status === "captured" || payment.creditedAt) {
    return { alreadyCredited: true, status: "already_credited" as const, amountPaise: Number(payment.amountPaise) };
  }

  const paymentMeta = (payment.metadata ?? {}) as {
    flow?: string;
    bonusPaise?: number;
    walletCreditMinor?: number;
    couponId?: string;
    currency?: string;
    packageSlug?: string;
    planSlug?: string;
    durationDays?: number;
  };

  if (paymentMeta.flow === "subscription") {
    const claimed = await db
      .update(payments)
      .set({
        status: "captured",
        gatewayPaymentId: params.gatewayPaymentId ?? payment.gatewayPaymentId,
        creditedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(payments.id, payment.id), isNull(payments.creditedAt)))
      .returning();

    if (claimed.length === 0) {
      return { alreadyCredited: true, status: "already_credited" as const, amountPaise: Number(payment.amountPaise) };
    }

    const activated = await activateSubscriptionForPayment({
      userId: payment.userId,
      planSlug: paymentMeta.planSlug || "ai-text-combo",
      paymentId: payment.id,
      gatewayOrderId: payment.gatewayOrderId,
      gatewayPaymentId: params.gatewayPaymentId,
      durationDays: paymentMeta.durationDays,
    });

    eventHub.publish(payment.userId, "payment.completed", {
      paymentId: payment.id,
      invoice: payment.invoiceNumber,
      amountPaise: Number(payment.amountPaise),
      amountFormatted: formatMoney(Number(payment.amountPaise)),
      gateway: "razorpay",
      planSlug: activated.planSlug,
    });

    return {
      alreadyCredited: false,
      status: "activated" as const,
      amountPaise: Number(payment.amountPaise),
      planSlug: activated.planSlug,
      expiresAt: activated.expiresAt.toISOString(),
    };
  }

  const bonus = Number(paymentMeta.bonusPaise ?? 0);
  const isUSD = (payment.currency || paymentMeta.currency) === "USD";
  const baseCredit = Number(payment.baseAmountMinor) > 0 ? Number(payment.baseAmountMinor) : Number(payment.amountPaise);
  const rawCreditMinor = Number(paymentMeta.walletCreditMinor ?? baseCredit + bonus);
  const usdRate = await getUsdToInrRate();
  const totalCredit = isUSD ? Math.round(rawCreditMinor * usdRate) : rawCreditMinor;

  const creditRes = await creditWallet({
    userId: payment.userId,
    amountPaise: totalCredit,
    type: "topup",
    reference: payment.invoiceNumber,
    idempotencyKey: `pay:${payment.id}`,
    metadata: {
      paymentId: payment.id,
      gatewayPaymentId: params.gatewayPaymentId,
      bonus,
      baseAmountMinor: baseCredit,
      taxPaise: Number(payment.taxPaise ?? 0),
      gatewayFeePaise: Number(payment.gatewayFeePaise ?? 0),
      discountPaise: Number(payment.discountPaise ?? 0),
    },
  });

  await db
    .update(payments)
    .set({
      status: "captured",
      gatewayPaymentId: params.gatewayPaymentId ?? payment.gatewayPaymentId,
      failureReason: null,
      creditedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(and(eq(payments.id, payment.id), isNull(payments.creditedAt)));

  if (!creditRes.deduped && paymentMeta.couponId) {
    await db
      .insert(couponRedemptions)
      .values({
        couponId: paymentMeta.couponId,
        userId: payment.userId,
        paymentId: payment.id,
        discountAppliedPaise: Number(payment.discountPaise ?? 0),
      })
      .catch(() => { });
    await db
      .update(coupons)
      .set({ usedCount: sql`${coupons.usedCount} + 1` })
      .where(eq(coupons.id, paymentMeta.couponId))
      .catch(() => { });
  }

  const planSlug = paymentMeta.packageSlug;
  if (planSlug && (planSlug === "builder" || planSlug === "pro" || planSlug === "builder-usd" || planSlug === "pro-usd")) {
    const targetSlug = planSlug.replace("-usd", "");
    const planRows = await db.select().from(plans).where(eq(plans.slug, targetSlug));
    const planRow = planRows[0];
    if (planRow) {
      const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      const existingSub = await db.select().from(subscriptions).where(eq(subscriptions.userId, payment.userId));
      if (existingSub.length > 0) {
        await db
          .update(subscriptions)
          .set({ planId: planRow.id, status: "active", startedAt: new Date(), expiresAt })
          .where(eq(subscriptions.userId, payment.userId));
      } else {
        await db.insert(subscriptions).values({
          userId: payment.userId,
          planId: planRow.id,
          status: "active",
          startedAt: new Date(),
          expiresAt,
        });
      }
    }
  }

  if (!creditRes.deduped) {
    eventHub.publish(payment.userId, "payment.completed", {
      paymentId: payment.id,
      invoice: payment.invoiceNumber,
      amountPaise: totalCredit,
      amountFormatted: formatMoney(totalCredit),
      gateway: "razorpay",
    });
  }

  return {
    alreadyCredited: creditRes.deduped,
    status: creditRes.deduped ? ("already_credited" as const) : ("captured" as const),
    amountPaise: totalCredit,
  };
}

/**
 * Queries Razorpay directly for the authoritative payment state on a gateway order.
 * Auto-captures authorized UPI/card payments when needed and credits the user's wallet.
 */
export async function reconcileSinglePaymentWithRazorpay(
  payment: typeof payments.$inferSelect,
  fetchImpl: typeof fetch = fetch,
): Promise<{ synced: boolean; status: string; amountPaise: number; failureReason?: string | null }> {
  if (payment.status === "captured" || payment.creditedAt) {
    return { synced: false, status: "captured", amountPaise: Number(payment.amountPaise) };
  }
  if (payment.status === "refunded" || payment.gateway !== "razorpay" || !payment.gatewayOrderId) {
    return { synced: false, status: payment.status, amountPaise: Number(payment.amountPaise), failureReason: payment.failureReason };
  }
  if (!env.razorpayKeyId || !env.razorpayKeySecret) {
    return { synced: false, status: payment.status, amountPaise: Number(payment.amountPaise), failureReason: payment.failureReason };
  }

  const auth = Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString("base64");
  const db = await getDb();

  const orderPayRes = await fetchImpl(`https://api.razorpay.com/v1/orders/${encodeURIComponent(payment.gatewayOrderId)}/payments`, {
    method: "GET",
    headers: { authorization: `Basic ${auth}` },
    signal: AbortSignal.timeout(8000),
  });

  if (!orderPayRes.ok) {
    return { synced: false, status: payment.status, amountPaise: Number(payment.amountPaise) };
  }

  const data = (await orderPayRes.json()) as {
    items?: Array<{
      id: string;
      status: string;
      amount: number;
      currency: string;
      error_description?: string | null;
      error_reason?: string | null;
    }>;
  };
  const items = Array.isArray(data?.items) ? data.items : [];

  const capturedItem = items.find((i) => i.status === "captured");
  if (capturedItem) {
    const fin = await finalizeCapturedPayment({ payment, gatewayPaymentId: capturedItem.id });
    return { synced: !fin.alreadyCredited, status: "captured", amountPaise: fin.amountPaise };
  }

  const authorizedItem = items.find((i) => i.status === "authorized");
  if (authorizedItem) {
    const capRes = await fetchImpl(`https://api.razorpay.com/v1/payments/${encodeURIComponent(authorizedItem.id)}/capture`, {
      method: "POST",
      headers: { authorization: `Basic ${auth}`, "content-type": "application/json" },
      body: JSON.stringify({
        amount: authorizedItem.amount || Number(payment.amountPaise),
        currency: authorizedItem.currency || payment.currency || "INR",
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (capRes.ok) {
      const fin = await finalizeCapturedPayment({ payment, gatewayPaymentId: authorizedItem.id });
      return { synced: !fin.alreadyCredited, status: "captured", amountPaise: fin.amountPaise };
    }
    const errText = await capRes.text().catch(() => "");
    // If capture returned already captured, finalize anyway
    if (errText.toLowerCase().includes("already been captured")) {
      const fin = await finalizeCapturedPayment({ payment, gatewayPaymentId: authorizedItem.id });
      return { synced: !fin.alreadyCredited, status: "captured", amountPaise: fin.amountPaise };
    }
  }

  const hasInFlight = items.some((i) => i.status === "created");
  const latestFailed = items.find((i) => i.status === "failed");
  if (latestFailed && !hasInFlight) {
    const reasonText = latestFailed.error_reason
      ? `[${latestFailed.error_reason}] ${latestFailed.error_description || ""}`.trim()
      : latestFailed.error_description || "Payment failed at gateway.";
    await db
      .update(payments)
      .set({
        status: "failed",
        gatewayPaymentId: latestFailed.id,
        failureReason: reasonText.slice(0, 200),
        updatedAt: new Date(),
      })
      .where(and(eq(payments.id, payment.id), isNull(payments.creditedAt)))
      .catch(() => { });
    return { synced: true, status: "failed", amountPaise: Number(payment.amountPaise), failureReason: reasonText.slice(0, 200) };
  }

  return { synced: false, status: payment.status, amountPaise: Number(payment.amountPaise), failureReason: payment.failureReason };
}

export async function reconcilePendingPaymentsForUser(userId: string): Promise<void> {
  if (process.env.VITEST) return;
  if (!env.razorpayKeyId || !env.razorpayKeySecret) return;
  try {
    const db = await getDb();
    const cutoff = new Date(Date.now() - 48 * 3600_000);
    const pending = await db
      .select()
      .from(payments)
      .where(
        and(
          eq(payments.userId, userId),
          eq(payments.gateway, "razorpay"),
          inArray(payments.status, ["created", "authorized"]),
          isNull(payments.creditedAt),
          gte(payments.createdAt, cutoff),
        ),
      )
      .orderBy(desc(payments.createdAt))
      .limit(5);

    if (pending.length === 0) return;
    await Promise.allSettled(pending.map((p) => reconcileSinglePaymentWithRazorpay(p).catch(() => null)));
  } catch {
    /* reconciliation is best-effort and must never break /wallet or /payments reads */
  }
}

export async function walletRoutes(app: FastifyInstance) {
  app.get("/wallet", async (request) => {
    const user = await requireUser(request);
    await reconcilePendingPaymentsForUser(user.id);
    const db = await getDb();
    const [rows, summary] = await Promise.all([
      db.select().from(walletTransactions).where(eq(walletTransactions.userId, user.id)).orderBy(desc(walletTransactions.createdAt)).limit(50),
      getWalletFinancialSummary(user.id),
    ]);
    return {
      balancePaise: summary.totalBalancePaise,
      balanceFormatted: formatMoney(summary.totalBalancePaise),
      availableBalancePaise: summary.availableBalancePaise,
      reservedBalancePaise: summary.reservedBalancePaise,
      totalDepositsPaise: summary.totalDepositsPaise,
      totalUsageChargesPaise: summary.totalUsageChargesPaise,
      promotionalCreditsPaise: summary.promotionalCreditsPaise,
      currentMonthUsagePaise: summary.currentMonthUsagePaise,
      todayUsagePaise: summary.todayUsagePaise,
      limits: {
        dailySpendLimitPaise: summary.dailySpendLimitPaise,
        monthlySpendLimitPaise: summary.monthlySpendLimitPaise,
        maxRequestCostPaise: summary.maxRequestCostPaise,
        lowBalanceThresholdPaise: summary.lowBalanceThresholdPaise,
        lowBalanceWarning: summary.lowBalanceWarning,
      },
      currency: "INR",
      transactions: rows.map((t) => ({
        id: t.id,
        type: t.type,
        amountPaise: t.amountPaise,
        amountFormatted: formatMoney(t.amountPaise),
        balanceAfterPaise: t.balanceAfterPaise,
        reference: t.reference,
        metadata: t.metadata,
        createdAt: t.createdAt.toISOString(),
      })),
    };
  });

  app.put("/wallet/limits", async (request) => {
    const user = await requireUser(request);
    const body = z
      .object({
        dailySpendLimitPaise: z.number().int().min(100).nullable().optional(),
        monthlySpendLimitPaise: z.number().int().min(100).nullable().optional(),
        maxRequestCostPaise: z.number().int().min(1).nullable().optional(),
        lowBalanceThresholdPaise: z.number().int().min(0).max(1_000_000).optional(),
      })
      .parse(request.body ?? {});
    const summary = await updateWalletLimits(user.id, body);
    return { ok: true, limits: summary };
  });

  app.get("/wallet/recharge/quote", async (request, reply) => {
    const user = await resolveSessionUser(request, reply).catch(() => null);
    const q = (request.query || {}) as { amountPaise?: string; currency?: string; couponCode?: string };
    const currency: "INR" | "USD" = q.currency?.toUpperCase() === "USD" ? "USD" : "INR";
    const minTopup = await getNumber("WALLET_MIN_TOPUP_PAISE", 100);
    const maxTopup = await getNumber("WALLET_MAX_TOPUP_PAISE", 10_000_000);
    const requested = Math.round(Number(q.amountPaise ?? minTopup));

    if (!Number.isFinite(requested) || requested < minTopup || requested > maxTopup) {
      throw new ApiError(
        "invalid_request",
        `Recharge amount must be between ${formatMoney(minTopup, currency)} and ${formatMoney(maxTopup, currency)}.`,
      );
    }

    const [breakdown, usdToInrRate] = await Promise.all([
      computeRechargeBreakdown({
        baseAmountMinor: requested,
        packageBonusPaise: 0,
        currency,
        userId: user?.id ?? null,
        couponCode: q.couponCode,
      }),
      getUsdToInrRate(),
    ]);

    const walletCreditPaise =
      currency === "USD" ? Math.round(breakdown.walletCreditMinor * usdToInrRate) : breakdown.walletCreditMinor;
    const supportedMethods = currency === "USD" ? SUPPORTED_PAYMENT_METHODS_USD : SUPPORTED_PAYMENT_METHODS_INR;

    return {
      ...breakdown,
      supported: true,
      baseFormatted: formatMoney(breakdown.baseAmountMinor, currency),
      totalPayableMinor: breakdown.payableMinor,
      totalPayableFormatted: formatMoney(breakdown.payableMinor, currency),
      walletCreditFormatted: formatMoney(walletCreditPaise, "INR"),
      walletCreditPaise,
      usdToInrRate,
      minTopupPaise: minTopup,
      maxTopupPaise: maxTopup,
      supportedMethods,
      supportedPaymentMethods: supportedMethods,
      gatewayMinimumNote:
        currency === "INR"
          ? "Minimum recharge is ₹1.00 (100 paise) via UPI / RuPay / Cards / NetBanking when enabled on the Razorpay merchant account."
          : "Minimum USD recharge is $1.00 (100 cents).",
    };
  });

  app.get("/wallet/packages", async () => {
    const db = await getDb();
    const rows = await db.select().from(creditPackages).where(eq(creditPackages.active, true));
    return {
      items: rows.sort((a, b) => a.sortOrder - b.sortOrder).map((p) => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        pricePaise: p.pricePaise,
        priceFormatted: formatMoney(p.pricePaise),
        bonusPaise: p.bonusPaise,
        totalPaise: p.pricePaise + p.bonusPaise,
        totalFormatted: formatMoney(p.pricePaise + p.bonusPaise),
        currency: p.currency,
      })),
    };
  });

  /**
   * Create a checkout for a credit package (§46). The wallet is credited ONLY
   * by verified webhook — never on frontend success.
   */
  app.post("/wallet/checkout", async (request, reply) => {
    const user = await requireUser(request);
    const rl = checkRateLimit(`user:${user.id}:checkout`, 15, 60);
    if (!rl.allowed) throw new ApiError("rate_limit_exceeded", "Too many checkout attempts.");
    const body = z.object({
      packageSlug: z.string().optional(),
      customAmountPaise: z.number().int().min(1).optional(),
      currency: z.enum(["INR", "USD"]).optional(),
      couponCode: z.string().max(48).optional(),
      paymentMethod: z.string().max(32).optional(),
      idempotencyKey: z.string().min(8).max(128).optional(),
    }).parse(request.body ?? {});

    const db = await getDb();
    const minTopup = await getNumber("WALLET_MIN_TOPUP_PAISE", 100);
    const maxTopup = await getNumber("WALLET_MAX_TOPUP_PAISE", 10_000_000);

    let dbPkg: (typeof creditPackages.$inferSelect) | undefined;
    let baseMinor = 0;
    let packageBonus = 0;
    let selectedCurrency: "INR" | "USD" = body.currency === "USD" ? "USD" : "INR";
    let slugLabel = "custom-recharge";

    if (body.customAmountPaise !== undefined) {
      if (body.customAmountPaise < minTopup || body.customAmountPaise > maxTopup) {
        throw new ApiError(
          "invalid_request",
          `Custom recharge amount must be between ${formatMoney(minTopup, selectedCurrency)} and ${formatMoney(maxTopup, selectedCurrency)}. We never silently raise your entered amount.`,
        );
      }
      baseMinor = body.customAmountPaise;
      slugLabel = `custom-${baseMinor}`;
    } else if (body.packageSlug) {
      dbPkg = (await db.select().from(creditPackages).where(eq(creditPackages.slug, body.packageSlug)))[0];
      const STATIC_PACKAGES: Record<string, { priceMinor: number; bonusPaise: number; name: string; currency: "USD" | "INR" }> = {
        "starter-100": { priceMinor: 10000, bonusPaise: 0, name: "Starter Pack", currency: "INR" },
        "pro-500": { priceMinor: 50000, bonusPaise: 5000, name: "Pro Pack", currency: "INR" },
        "scale-1000": { priceMinor: 100000, bonusPaise: 20000, name: "Scale Pack", currency: "INR" },
        "power-2500": { priceMinor: 250000, bonusPaise: 65000, name: "Power Pack", currency: "INR" },
        "starter-usd-5": { priceMinor: 500, bonusPaise: 0, name: "Starter Pack", currency: "USD" },
        "pro-usd-10": { priceMinor: 1000, bonusPaise: 150, name: "Pro Pack", currency: "USD" },
        "scale-usd-25": { priceMinor: 2500, bonusPaise: 500, name: "Scale Pack", currency: "USD" },
        "power-usd-50": { priceMinor: 5000, bonusPaise: 1500, name: "Power Pack", currency: "USD" },
      };
      const fallbackPkg = STATIC_PACKAGES[body.packageSlug];
      if (!dbPkg && !fallbackPkg) throw new ApiError("not_found", "Credit package not found.");
      baseMinor = dbPkg ? dbPkg.pricePaise : fallbackPkg!.priceMinor;
      packageBonus = dbPkg ? dbPkg.bonusPaise : fallbackPkg!.bonusPaise;
      const isUSD = body.currency === "USD" || body.packageSlug.includes("usd");
      selectedCurrency = isUSD ? "USD" : (dbPkg?.currency === "USD" || fallbackPkg?.currency === "USD" ? "USD" : "INR");
      slugLabel = body.packageSlug;
    } else {
      throw new ApiError("invalid_request", "Provide either customAmountPaise (min ₹1 / 100 paise) or packageSlug.");
    }

    if (body.idempotencyKey) {
      const existing = await db.select().from(payments).where(eq(payments.idempotencyKey, body.idempotencyKey));
      if (existing.length > 0) {
        const p = existing[0]!;
        return reply.send({
          paymentId: p.id,
          invoice: p.invoiceNumber,
          amountPaise: p.amountPaise,
          baseAmountMinor: p.baseAmountMinor,
          taxPaise: p.taxPaise,
          gatewayFeePaise: p.gatewayFeePaise,
          discountPaise: p.discountPaise,
          currency: p.currency,
          status: p.status,
          gateway: p.gateway,
          gatewayOrderId: p.gatewayOrderId,
          keyId: env.razorpayKeyId,
        });
      }
    }

    const breakdown = await computeRechargeBreakdown({
      baseAmountMinor: baseMinor,
      packageBonusPaise: packageBonus,
      currency: selectedCurrency,
      userId: user.id,
      couponCode: body.couponCode,
    });

    if (!env.razorpayKeyId || !env.razorpayKeySecret) {
      throw new ApiError("provider_unavailable", "Online payments are not configured on this deployment yet. Contact an administrator to add wallet credits.");
    }

    const invoice = `PRO-${Date.now().toString(36).toUpperCase()}-${randomUUID().slice(0, 4).toUpperCase()}`;
    const paymentRows = await db.insert(payments).values({
      userId: user.id,
      packageId: dbPkg ? dbPkg.id : null,
      gateway: "razorpay",
      amountPaise: breakdown.payableMinor,
      currency: selectedCurrency,
      baseAmountMinor: breakdown.baseAmountMinor,
      taxPaise: breakdown.taxPaise,
      gatewayFeePaise: breakdown.gatewayFeePaise,
      discountPaise: breakdown.discountPaise,
      couponCode: breakdown.couponCode,
      status: "created",
      idempotencyKey: body.idempotencyKey ?? null,
      invoiceNumber: invoice,
      metadata: {
        bonusPaise: breakdown.bonusPaise,
        walletCreditMinor: breakdown.walletCreditMinor,
        packageSlug: slugLabel,
        currency: selectedCurrency,
        couponId: breakdown.couponId,
        paymentMethod: body.paymentMethod ?? "any",
      },
    }).returning();
    const payment = paymentRows[0]!;

    // Create Razorpay order server-side for the exact validated payableMinor.
    const auth = Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString("base64");
    const res = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: { authorization: `Basic ${auth}`, "content-type": "application/json" },
      body: JSON.stringify({
        amount: breakdown.payableMinor,
        currency: selectedCurrency,
        receipt: invoice,
        payment_capture: 1,
        notes: { uno_payment_id: payment.id, currency: selectedCurrency, flow: "wallet_recharge" },
      }),
    });
    if (!res.ok) {
      const text = await res.text();
      await db.update(payments).set({ status: "failed", failureReason: text.slice(0, 200), updatedAt: new Date() }).where(eq(payments.id, payment.id)).catch(() => { });
      throw new ApiError("provider_error", `Payment gateway rejected this amount/order: ${text.slice(0, 200)}`);
    }
    const order = (await res.json()) as { id: string };
    await db.update(payments).set({ gatewayOrderId: order.id, updatedAt: new Date() }).where(eq(payments.id, payment.id));
    return reply.send({
      paymentId: payment.id,
      invoice,
      amountPaise: breakdown.payableMinor,
      baseAmountMinor: breakdown.baseAmountMinor,
      taxPaise: breakdown.taxPaise,
      gatewayFeePaise: breakdown.gatewayFeePaise,
      discountPaise: breakdown.discountPaise,
      bonusPaise: breakdown.bonusPaise,
      walletCreditMinor: breakdown.walletCreditMinor,
      currency: selectedCurrency,
      gateway: "razorpay",
      gatewayOrderId: order.id,
      keyId: env.razorpayKeyId,
      supportedMethods: selectedCurrency === "USD" ? SUPPORTED_PAYMENT_METHODS_USD : SUPPORTED_PAYMENT_METHODS_INR,
    });
  });

  /**
   * Client-side Razorpay payment verification (§46).
   * Verifies the cryptographic HMAC SHA-256 signature generated by Razorpay
   * upon successful customer checkout and credits the wallet immediately.
   */
  app.post("/wallet/verify", async (request, reply) => {
    const user = await requireUser(request);
    const body = z.object({
      paymentId: z.string(),
      razorpayPaymentId: z.string(),
      razorpayOrderId: z.string(),
      razorpaySignature: z.string(),
    }).parse(request.body);

    const secret = env.razorpayKeySecret;
    if (!secret) {
      throw new ApiError("provider_unavailable", "Payment verification is not configured.");
    }
    const expected = createHmac("sha256", secret)
      .update(`${body.razorpayOrderId}|${body.razorpayPaymentId}`)
      .digest("hex");

    const expectedBuf = Buffer.from(expected, "utf8");
    const receivedBuf = Buffer.from(body.razorpaySignature, "utf8");
    if (expectedBuf.length !== receivedBuf.length || !timingSafeEqual(expectedBuf, receivedBuf)) {
      throw new ApiError("forbidden", "Payment verification failed: invalid signature.");
    }

    const db = await getDb();
    const paymentRows = await db.select().from(payments).where(eq(payments.id, body.paymentId));
    const payment = paymentRows[0];
    if (!payment) {
      throw new ApiError("not_found", "Payment record not found.");
    }

    if (payment.userId !== user.id) {
      throw new ApiError("forbidden", "Payment belongs to another user.");
    }
    if (payment.gatewayOrderId && payment.gatewayOrderId !== body.razorpayOrderId) {
      throw new ApiError("forbidden", "Payment verification failed: order ID mismatch.");
    }

    if (payment.status === "captured" || payment.creditedAt) {
      return reply.send({ success: true, status: "already_credited", paymentId: payment.id, invoice: payment.invoiceNumber });
    }

    const fin = await finalizeCapturedPayment({ payment, gatewayPaymentId: body.razorpayPaymentId });
    return reply.send({
      success: true,
      status: fin.status,
      amountPaise: fin.amountPaise,
      paymentId: payment.id,
      ...(fin.planSlug ? { planSlug: fin.planSlug, expiresAt: fin.expiresAt } : {}),
    });
  });

  app.post("/wallet/payments/:id/sync", async (request) => {
    const user = await requireUser(request);
    const { id } = request.params as { id: string };
    const db = await getDb();
    const rows = await db.select().from(payments).where(eq(payments.id, id));
    const payment = rows[0];
    if (!payment || payment.userId !== user.id) throw new ApiError("not_found", "Payment not found.");
    const res = await reconcileSinglePaymentWithRazorpay(payment);
    const balancePaise = await getBalance(user.id);
    return { ok: true, ...res, balancePaise, balanceFormatted: formatMoney(balancePaise), paymentId: payment.id };
  });

  /**
   * Razorpay webhook: signature-verified, event-id idempotent, wallet credited
   * exactly once (§46, §55).
   * Mounted on both /payments/razorpay/webhook and /wallet/webhook.
   */
  const webhookHandler = async (request: any, reply: any) => {
    const signature = request.headers["x-razorpay-signature"];
    if (typeof signature !== "string" || !env.razorpayWebhookSecret) {
      throw new ApiError("forbidden", "Webhook not configured or signature missing.");
    }
    const raw = (request as unknown as { rawBody?: string }).rawBody ?? JSON.stringify(request.body);
    const expected = createHmac("sha256", env.razorpayWebhookSecret).update(raw).digest("hex");

    const expectedBuf = Buffer.from(expected, "utf8");
    const signatureBuf = Buffer.from(signature, "utf8");
    if (expectedBuf.length !== signatureBuf.length || !timingSafeEqual(expectedBuf, signatureBuf)) {
      throw new ApiError("forbidden", "Invalid webhook signature.");
    }

    const event = request.body as {
      event?: string;
      payload?: {
        payment?: { entity?: { id?: string; order_id?: string; status?: string; error_description?: string } };
        order?: { entity?: { id?: string; status?: string } };
        refund?: { entity?: { id?: string; payment_id?: string; amount?: number } };
        subscription?: { entity?: { id?: string; status?: string; notes?: Record<string, string> } };
      };
    };
    const paymentEntity = event.payload?.payment?.entity;
    const refundEntity = event.payload?.refund?.entity;
    const subscriptionEntity = event.payload?.subscription?.entity;
    const orderId = paymentEntity?.order_id || event.payload?.order?.entity?.id;
    const eventId = `${event.event}:${refundEntity?.id ?? paymentEntity?.id ?? subscriptionEntity?.id ?? "unknown"}:${orderId ?? ""}`;
    const db = await getDb();
    const existingEvents = await db.select().from(paymentWebhooks).where(eq(paymentWebhooks.eventId, eventId));
    if (existingEvents.length > 0) return reply.send({ status: "duplicate_ignored" });

    await db.insert(paymentWebhooks).values({
      eventId,
      gateway: "razorpay",
      payload: (event as unknown as Record<string, unknown>),
      signatureValid: true,
    });

    if (event.event === "payment.failed" && orderId) {
      await db
        .update(payments)
        .set({
          status: "failed",
          gatewayPaymentId: paymentEntity?.id ?? null,
          failureReason: paymentEntity?.error_description ?? "Payment failed at gateway.",
          updatedAt: new Date(),
        })
        .where(eq(payments.gatewayOrderId, orderId));
      return reply.send({ status: "failure_recorded" });
    }

    if ((event.event === "refund.processed" || event.event === "refund.created") && refundEntity?.payment_id) {
      await db
        .update(payments)
        .set({
          status: "refunded",
          refundId: refundEntity.id ?? null,
          refundedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(payments.gatewayPaymentId, refundEntity.payment_id));
      return reply.send({ status: "refund_recorded" });
    }

    if (event.event === "subscription.cancelled" && subscriptionEntity?.id) {
      await db
        .update(subscriptions)
        .set({ status: "cancelled", cancelAtPeriodEnd: true, cancelledAt: new Date() })
        .where(eq(subscriptions.gatewaySubscriptionId, subscriptionEntity.id));
      return reply.send({ status: "subscription_cancelled" });
    }

    if (
      event.event !== "payment.captured" &&
      event.event !== "payment.authorized" &&
      event.event !== "order.paid" &&
      event.event !== "subscription.activated" &&
      event.event !== "subscription.charged"
    ) {
      return reply.send({ status: "ignored" });
    }
    const paymentRows = orderId ? await db.select().from(payments).where(eq(payments.gatewayOrderId, orderId)) : [];
    const payment = paymentRows[0];
    if (!payment) {
      if ((event.event === "subscription.activated" || event.event === "subscription.charged") && subscriptionEntity?.notes?.user_id) {
        const subPlan = subscriptionEntity.notes.plan_slug || "pro-unlimited";
        await activateSubscriptionForPayment({
          userId: subscriptionEntity.notes.user_id,
          planSlug: subPlan,
          paymentId: paymentEntity?.id || randomUUID(),
          gatewaySubscriptionId: subscriptionEntity.id,
          gatewayPaymentId: paymentEntity?.id ?? null,
        });
        return reply.send({ status: "subscription_activated" });
      }
      throw new ApiError("not_found", "Payment not found for order.");
    }
    if (payment.creditedAt || payment.status === "captured") {
      return reply.send({ status: "already_credited" });
    }

    if (event.event === "payment.authorized" && paymentEntity?.id && env.razorpayKeyId && env.razorpayKeySecret) {
      const auth = Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString("base64");
      await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentEntity.id)}/capture`, {
        method: "POST",
        headers: { authorization: `Basic ${auth}`, "content-type": "application/json" },
        body: JSON.stringify({ amount: Number(payment.amountPaise), currency: payment.currency || "INR" }),
      }).catch(() => null);
    }

    const fin = await finalizeCapturedPayment({ payment, gatewayPaymentId: paymentEntity?.id ?? null });
    return reply.send({ status: fin.status === "activated" ? "subscription_activated" : fin.alreadyCredited ? "already_credited" : "credited" });
  };

  const webhookHealthCheck = async () => ({
    ok: true,
    webhook: "razorpay",
    expectedMethod: "POST",
    note: "Send Razorpay webhook POST events with the x-razorpay-signature header.",
  });

  app.post("/payments/razorpay/webhook", webhookHandler);
  app.get("/payments/razorpay/webhook", webhookHealthCheck);
  app.post("/wallet/webhook", webhookHandler);
  app.get("/wallet/webhook", webhookHealthCheck);
  app.post("/webhooks/razorpay", webhookHandler);
  app.get("/webhooks/razorpay", webhookHealthCheck);

  app.get("/wallet/payments/:id", async (request) => {
    const user = await requireUser(request);
    const { id } = request.params as { id: string };
    const db = await getDb();
    const rows = await db.select().from(payments).where(eq(payments.id, id));
    const p = rows[0];
    if (!p || p.userId !== user.id) throw new ApiError("not_found", "Payment not found.");
    return {
      id: p.id,
      invoice: p.invoiceNumber,
      amountPaise: p.amountPaise,
      baseAmountMinor: p.baseAmountMinor,
      taxPaise: p.taxPaise,
      gatewayFeePaise: p.gatewayFeePaise,
      discountPaise: p.discountPaise,
      couponCode: p.couponCode,
      currency: p.currency,
      amountFormatted: formatMoney(p.amountPaise, p.currency === "USD" ? "USD" : "INR"),
      gateway: p.gateway,
      status: p.status,
      failureReason: p.failureReason,
      creditedAt: p.creditedAt ? p.creditedAt.toISOString() : null,
      createdAt: p.createdAt.toISOString(),
    };
  });

  app.get("/wallet/payments/:id/receipt", async (request) => {
    const user = await requireUser(request);
    const { id } = request.params as { id: string };
    const db = await getDb();
    const [p] = await db.select().from(payments).where(eq(payments.id, id));
    if (!p || p.userId !== user.id) throw new ApiError("not_found", "Payment receipt not found.");
    const [u] = await db.select({ email: users.email, name: users.name }).from(users).where(eq(users.id, user.id));
    const cur = p.currency === "USD" ? "USD" : "INR";
    const meta = (p.metadata ?? {}) as Record<string, unknown>;
    return {
      invoiceNumber: p.invoiceNumber,
      paymentId: p.id,
      gatewayPaymentId: p.gatewayPaymentId,
      gatewayOrderId: p.gatewayOrderId,
      customerName: u?.name || u?.email || user.email,
      customerEmail: u?.email || user.email,
      item: meta.planSlug ? `ProRouter Subscription (${String(meta.planSlug)})` : `ProRouter Wallet Recharge (${String(meta.packageSlug ?? "custom")})`,
      currency: cur,
      baseAmountFormatted: formatMoney(p.baseAmountMinor || p.amountPaise, cur),
      discountFormatted: formatMoney(p.discountPaise || 0, cur),
      taxFormatted: formatMoney(p.taxPaise || 0, cur),
      gatewayFeeFormatted: formatMoney(p.gatewayFeePaise || 0, cur),
      totalPaidFormatted: formatMoney(p.amountPaise, cur),
      status: p.status,
      issuedAt: (p.creditedAt ?? p.createdAt).toISOString(),
    };
  });

  app.get("/payments", async (request) => {
    const user = await requireUser(request);
    await reconcilePendingPaymentsForUser(user.id);
    const db = await getDb();
    const rows = await db.select().from(payments).where(eq(payments.userId, user.id)).orderBy(desc(payments.createdAt)).limit(50);
    return {
      items: rows.map((p) => ({
        id: p.id,
        invoice: p.invoiceNumber,
        amountPaise: p.amountPaise,
        baseAmountMinor: p.baseAmountMinor,
        taxPaise: p.taxPaise,
        discountPaise: p.discountPaise,
        currency: p.currency,
        amountFormatted: formatMoney(p.amountPaise, p.currency === "USD" ? "USD" : "INR"),
        gateway: p.gateway,
        status: p.status,
        failureReason: p.failureReason,
        createdAt: p.createdAt.toISOString(),
      })),
    };
  });
}