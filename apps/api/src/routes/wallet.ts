import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { couponRedemptions, coupons, creditPackages, getDb, payments, paymentWebhooks, walletTransactions, subscriptions, users } from "@pro/database";
import { ApiError, env, formatMoney } from "@pro/shared";
import { requireUser, resolveSessionUser } from "../lib/auth.js";
import { getBalance, getWalletFinancialSummary, updateWalletLimits } from "../lib/wallet.js";
import { getNumber } from "../lib/settings.js";
import { getUsdToInrRate } from "../lib/pricing.js";
import { checkRateLimit } from "../lib/ratelimit.js";
import { activateSubscriptionForPayment } from "../lib/subscription.js";
import {
  applyRefundForPaymentAtomic,
  cancelAbandonedPaymentRecord,
  ensureRazorpayOrderForPayment,
  formatPaymentFailure,
  fulfillCapturedPaymentAtomic,
  reconcilePaymentRecord,
  reconcilePendingPaymentsForUser,
  verifyCheckoutAndReconcile,
} from "../lib/razorpay-reconciler.js";

export { reconcilePaymentRecord as reconcileSinglePaymentWithRazorpay, reconcilePendingPaymentsForUser };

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
   * Create a wallet recharge purchase & Razorpay order server-side before Checkout.
   * Uses idempotency keys + receipt lookup to recover ambiguous timeouts cleanly
   * without duplicate charges, and never requires webhooks to credit.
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
        if (p.userId !== user.id) {
          throw new ApiError("forbidden", "This idempotency key belongs to another account.");
        }
        if (p.purchaseType !== "wallet_topup" || p.baseAmountMinor !== baseMinor || p.currency !== selectedCurrency) {
          throw new ApiError("invalid_request", "This idempotency key is already used for a different checkout. Use a new key.");
        }
        let orderId = p.gatewayOrderId;
        if (!orderId && env.razorpayKeyId && env.razorpayKeySecret) {
          const ensured = await ensureRazorpayOrderForPayment({
            payment: p,
            checkExistingReceiptFirst: true,
            notes: { uno_payment_id: p.id, prorouter_payment_id: p.id, currency: p.currency, flow: "wallet_recharge" },
          });
          orderId = ensured.gatewayOrderId;
        }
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
          purchaseType: p.purchaseType,
          gateway: p.gateway,
          gatewayOrderId: orderId,
          keyId: env.razorpayKeyId,
          supportedMethods: selectedCurrency === "USD" ? SUPPORTED_PAYMENT_METHODS_USD : SUPPORTED_PAYMENT_METHODS_INR,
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
      purchaseType: "wallet_topup",
      amountPaise: breakdown.payableMinor,
      currency: selectedCurrency,
      baseAmountMinor: breakdown.baseAmountMinor,
      taxPaise: breakdown.taxPaise,
      gatewayFeePaise: breakdown.gatewayFeePaise,
      discountPaise: breakdown.discountPaise,
      couponCode: breakdown.couponCode,
      status: "created",
      nextReconcileAt: new Date(Date.now() + 30_000),
      idempotencyKey: body.idempotencyKey ?? null,
      invoiceNumber: invoice,
      metadata: {
        flow: "wallet_recharge",
        bonusPaise: breakdown.bonusPaise,
        walletCreditMinor: breakdown.walletCreditMinor,
        packageSlug: slugLabel,
        currency: selectedCurrency,
        couponId: breakdown.couponId,
        paymentMethod: body.paymentMethod ?? "any",
      },
    }).returning();
    const payment = paymentRows[0]!;

    const { gatewayOrderId } = await ensureRazorpayOrderForPayment({
      payment,
      notes: { uno_payment_id: payment.id, prorouter_payment_id: payment.id, invoice, currency: selectedCurrency, flow: "wallet_recharge" },
    });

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
      purchaseType: "wallet_topup",
      gateway: "razorpay",
      gatewayOrderId,
      keyId: env.razorpayKeyId,
      supportedMethods: selectedCurrency === "USD" ? SUPPORTED_PAYMENT_METHODS_USD : SUPPORTED_PAYMENT_METHODS_INR,
    });
  });

  /**
   * Webhook-free Checkout verification: validates stored order_id + HMAC signature,
   * fetches authoritative Razorpay payment state, enforces amount/currency/order match,
   * respects capture mode, and commits credit inside a single PostgreSQL transaction.
   */
  app.post("/wallet/verify", async (request, reply) => {
    const user = await requireUser(request);
    const body = z.object({
      paymentId: z.string(),
      razorpayPaymentId: z.string(),
      razorpayOrderId: z.string(),
      razorpaySignature: z.string(),
    }).parse(request.body);

    const res = await verifyCheckoutAndReconcile({
      userId: user.id,
      paymentId: body.paymentId,
      expectedPurchaseType: "wallet_topup",
      razorpayPaymentId: body.razorpayPaymentId,
      razorpayOrderId: body.razorpayOrderId,
      razorpaySignature: body.razorpaySignature,
    });

    if (res.state === "failed") {
      throw new ApiError("provider_error", res.failureReason || "Razorpay reported payment failed.");
    }

    const balancePaise = await getBalance(user.id);
    return reply.send({
      success: true,
      confirming: res.state === "confirming",
      state: res.state,
      status: res.state === "already_fulfilled" ? "already_credited" : res.status,
      amountPaise: res.amountPaise,
      balancePaise,
      balanceFormatted: formatMoney(balancePaise),
      paymentId: res.paymentId,
      gatewayPaymentId: res.gatewayPaymentId,
      gatewayOrderId: res.gatewayOrderId,
    });
  });

  app.post("/wallet/payments/:id/sync", async (request) => {
    const user = await requireUser(request);
    const { id } = request.params as { id: string };
    const db = await getDb();
    const rows = await db.select().from(payments).where(eq(payments.id, id));
    const payment = rows[0];
    if (!payment || payment.userId !== user.id) throw new ApiError("not_found", "Payment not found.");
    const res = await reconcilePaymentRecord(payment, { checkRefunds: true });
    const balancePaise = await getBalance(user.id);
    return {
      ...res,
      ok: true,
      balancePaise,
      balanceFormatted: formatMoney(balancePaise),
      paymentId: payment.id,
    };
  });

  app.post("/wallet/payments/:id/cancel", async (request) => {
    const user = await requireUser(request);
    const { id } = request.params as { id: string };
    const db = await getDb();
    const rows = await db.select().from(payments).where(eq(payments.id, id));
    const payment = rows[0];
    if (!payment || payment.userId !== user.id) throw new ApiError("not_found", "Payment not found.");
    const { cancelled, result } = await cancelAbandonedPaymentRecord(payment);
    const balancePaise = await getBalance(user.id);
    return {
      ...result,
      ok: true,
      cancelled,
      balancePaise,
      balanceFormatted: formatMoney(balancePaise),
      paymentId: payment.id,
    };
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
        payment?: {
          entity?: {
            id?: string;
            order_id?: string;
            status?: string;
            error_code?: string;
            error_description?: string;
            error_reason?: string;
            error_source?: string;
            error_step?: string;
          };
        };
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
      const pendingRows = await db
        .select()
        .from(payments)
        .where(and(eq(payments.gatewayOrderId, orderId), isNull(payments.creditedAt)))
        .orderBy(desc(payments.createdAt))
        .limit(1);
      if (pendingRows[0]) {
        await db
          .update(payments)
          .set({
            status: "failed",
            gatewayPaymentId: paymentEntity?.id ?? pendingRows[0].gatewayPaymentId,
            failureReason: paymentEntity
              ? formatPaymentFailure(paymentEntity)
              : "Payment failed at gateway.",
            nextReconcileAt: null,
            updatedAt: new Date(),
          })
          .where(and(eq(payments.id, pendingRows[0].id), isNull(payments.creditedAt)));
      }
      return reply.send({ status: "failure_recorded" });
    }

    if ((event.event === "refund.processed" || event.event === "refund.created") && refundEntity?.payment_id) {
      const refundedRows = await db
        .select()
        .from(payments)
        .where(eq(payments.gatewayPaymentId, refundEntity.payment_id));
      if (refundedRows[0]) {
        await applyRefundForPaymentAtomic({
          payment: refundedRows[0],
          refundId: refundEntity.id ?? `rzp_refund_${refundEntity.payment_id}`,
          refundAmountPaise: Number(refundEntity.amount ?? refundedRows[0].amountPaise),
          reason: "Refund webhook processed",
        });
      }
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

    if (event.event === "payment.authorized") {
      const rec = await reconcilePaymentRecord(payment, { hintedPaymentId: paymentEntity?.id ?? null });
      return reply.send({ status: rec.state === "fulfilled" || rec.state === "already_fulfilled" ? "credited" : "confirming" });
    }

    const fin = await fulfillCapturedPaymentAtomic({
      payment,
      gatewayPaymentId: paymentEntity?.id ?? payment.gatewayPaymentId ?? `rzp_${payment.id}`,
    });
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
      items: rows.map((p) => {
        const meta = (p.metadata ?? {}) as { flow?: string; packageSlug?: string; planSlug?: string };
        const state =
          p.status === "captured" || p.creditedAt
            ? "fulfilled"
            : p.needsReview
              ? "needs_review"
              : p.status === "failed"
                ? "failed"
                : p.status === "refunded"
                  ? "refunded"
                  : "confirming";
        return {
          id: p.id,
          invoice: p.invoiceNumber,
          purchaseType: p.purchaseType || (meta.flow === "subscription" ? "subscription" : "wallet_topup"),
          planSlug: meta.planSlug ?? null,
          packageSlug: meta.packageSlug ?? null,
          amountPaise: p.amountPaise,
          baseAmountMinor: p.baseAmountMinor,
          taxPaise: p.taxPaise,
          discountPaise: p.discountPaise,
          currency: p.currency,
          amountFormatted: formatMoney(p.amountPaise, p.currency === "USD" ? "USD" : "INR"),
          gateway: p.gateway,
          gatewayOrderId: p.gatewayOrderId,
          gatewayPaymentId: p.gatewayPaymentId,
          status: p.status,
          state,
          needsReview: p.needsReview,
          reviewReason: p.reviewReason,
          failureReason: p.failureReason,
          creditedAt: p.creditedAt ? p.creditedAt.toISOString() : null,
          createdAt: p.createdAt.toISOString(),
        };
      }),
    };
  });
}