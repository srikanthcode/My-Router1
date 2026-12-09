import { createHmac, timingSafeEqual } from "node:crypto";
import { and, asc, desc, eq, inArray, isNotNull, isNull, lte, or, sql } from "drizzle-orm";
import {
  auditLogs,
  getDb,
  payments,
  subscriptions,
} from "@pro/database";
import { ApiError, env, formatMoney } from "@pro/shared";
import { eventHub } from "./events.js";
import { getUsdToInrRate } from "./pricing.js";
import { activateSubscriptionInTx } from "./subscription.js";
import { creditWalletInTx, debitWithinTx, redeemCouponInTx } from "./wallet.js";

export type CaptureMode = "auto" | "manual";

export interface RazorpayPaymentObject {
  id: string;
  order_id?: string | null;
  status: string;
  amount: number;
  amount_refunded?: number;
  currency?: string;
  captured?: boolean;
  description?: string | null;
  notes?: Record<string, string> | null;
  error_code?: string | null;
  error_description?: string | null;
  error_reason?: string | null;
  error_source?: string | null;
  error_step?: string | null;
}

export interface ReconcileResult {
  ok: boolean;
  state: "fulfilled" | "already_fulfilled" | "confirming" | "failed" | "refunded" | "needs_review";
  synced: boolean;
  status: string;
  amountPaise: number;
  paymentId: string;
  gatewayOrderId: string | null;
  gatewayPaymentId: string | null;
  failureReason?: string | null;
  needsReview?: boolean;
  reviewReason?: string | null;
  retryScheduled?: boolean;
  retryAfterMs?: number;
  planSlug?: string;
  expiresAt?: string;
}

const BACKOFF_MS = [30_000, 120_000, 300_000, 900_000, 1_800_000, 3_600_000, 10_800_000, 21_600_000];
const MAX_RECONCILE_ATTEMPTS = 12;
const MAX_UNRESOLVED_AGE_MS = 24 * 3600_000;

function computeNextRetryAt(attempts: number, retryAfterHeaderSec?: number): Date {
  const idx = Math.min(Math.max(0, attempts), BACKOFF_MS.length - 1);
  const backoff = BACKOFF_MS[idx]!;
  const delayMs = retryAfterHeaderSec && retryAfterHeaderSec > 0 ? Math.max(backoff, retryAfterHeaderSec * 1000) : backoff;
  return new Date(Date.now() + delayMs);
}

function getRazorpayAuthHeader(): string {
  if (!env.razorpayKeyId || !env.razorpayKeySecret) {
    throw new ApiError(
      "provider_unavailable",
      "Razorpay API credentials are not configured on the backend.",
    );
  }
  return `Basic ${Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString("base64")}`;
}

export function getConfiguredCaptureMode(): CaptureMode {
  return env.razorpayCaptureMode === "manual" ? "manual" : "auto";
}

/**
 * Persists the full Razorpay failure taxonomy (reason, source, step) so support can
 * tell whether a decline came from the payer's bank, the gateway, or Razorpay's own
 * risk engine without opening the dashboard.
 */
export function formatPaymentFailure(item: {
  error_code?: string | null;
  error_description?: string | null;
  error_reason?: string | null;
  error_source?: string | null;
  error_step?: string | null;
}): string {
  const tags = [
    item.error_reason || item.error_code || null,
    item.error_source ? `source=${item.error_source}` : null,
    item.error_step ? `step=${item.error_step}` : null,
  ].filter((t): t is string => Boolean(t));
  const prefix = tags.length > 0 ? `[${tags.join(" | ")}] ` : "";
  const msg = item.error_description || "Payment failed at gateway.";
  return `${prefix}${msg}`.trim().slice(0, 200);
}

function formatFailureReason(item: RazorpayPaymentObject): string {
  return formatPaymentFailure(item);
}

async function lookupOrderIdByReceipt(
  receipt: string,
  authHeader: string,
  fetchImpl: typeof fetch,
): Promise<string | null> {
  try {
    const res = await fetchImpl(
      `https://api.razorpay.com/v1/orders?receipt=${encodeURIComponent(receipt)}&count=5`,
      {
        method: "GET",
        headers: { authorization: authHeader },
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { items?: Array<{ id?: string; receipt?: string }> };
    const matched = (data?.items ?? []).find((o) => o.receipt === receipt && o.id);
    return matched?.id ?? null;
  } catch {
    return null;
  }
}

/**
 * Fallback lookup for Razorpay QRv2 Checkout payments that arrive with `order_id: null`
 * but carry our purchase `notes.prorouter_payment_id` or `notes.invoice`.
 */
async function lookupOrphanQrPayments(params: {
  payment: typeof payments.$inferSelect;
  expectedAmount: number;
  expectedCurrency: string;
  authHeader: string;
  fetchImpl: typeof fetch;
}): Promise<RazorpayPaymentObject[]> {
  const PAGE_SIZE = 50;
  const MAX_PAGES = 5;
  try {
    const fromSec = Math.max(0, Math.floor(params.payment.createdAt.getTime() / 1000) - 60);
    const matched: RazorpayPaymentObject[] = [];

    for (let page = 0; page < MAX_PAGES; page++) {
      const skip = page * PAGE_SIZE;
      const skipParam = skip > 0 ? `&skip=${skip}` : "";
      const res = await params.fetchImpl(
        `https://api.razorpay.com/v1/payments?count=${PAGE_SIZE}${skipParam}&from=${fromSec}`,
        {
          method: "GET",
          headers: { authorization: params.authHeader },
          signal: AbortSignal.timeout(8000),
        },
      );
      if (!res.ok) break;
      const data = (await res.json()) as { items?: RazorpayPaymentObject[] };
      const candidates = Array.isArray(data?.items) ? data.items : [];
      for (const p of candidates) {
        if (p.order_id) continue;
        const notes = p.notes ?? {};
        const matchesRef =
          notes.prorouter_payment_id === params.payment.id ||
          notes.uno_payment_id === params.payment.id ||
          notes.invoice === params.payment.invoiceNumber;
        if (!matchesRef) continue;
        if (Number(p.amount) !== params.expectedAmount) continue;
        if (p.currency && p.currency.toUpperCase() !== params.expectedCurrency) continue;
        matched.push(p);
      }
      if (matched.length > 0 || candidates.length < PAGE_SIZE) {
        break;
      }
    }
    return matched;
  } catch {
    return [];
  }
}

/**
 * Ensures the stored purchase row has a Razorpay order ID created server-side.
 * If a previous creation timed out ambiguously (gatewayOrderId is NULL), checks
 * Razorpay by unique `receipt` (invoiceNumber) before creating another order.
 */
export async function ensureRazorpayOrderForPayment(params: {
  payment: typeof payments.$inferSelect;
  notes: Record<string, string>;
  checkExistingReceiptFirst?: boolean;
  captureMode?: CaptureMode;
  fetchImpl?: typeof fetch;
}): Promise<{ gatewayOrderId: string }> {
  const { payment, notes } = params;
  const fetchImpl = params.fetchImpl ?? fetch;
  if (payment.gatewayOrderId) {
    return { gatewayOrderId: payment.gatewayOrderId };
  }

  const authHeader = getRazorpayAuthHeader();
  const db = await getDb();

  // Reconcile ambiguous prior timeout via receipt lookup only when retrying an existing record
  if (params.checkExistingReceiptFirst) {
    const priorOrderId = await lookupOrderIdByReceipt(payment.invoiceNumber, authHeader, fetchImpl);
    if (priorOrderId) {
      await db
        .update(payments)
        .set({
          gatewayOrderId: priorOrderId,
          nextReconcileAt: payment.nextReconcileAt ?? new Date(Date.now() + 30_000),
          updatedAt: new Date(),
        })
        .where(eq(payments.id, payment.id));
      return { gatewayOrderId: priorOrderId };
    }
  }

  const captureMode = params.captureMode ?? getConfiguredCaptureMode();
  let res: Response;
  try {
    res = await fetchImpl("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: { authorization: authHeader, "content-type": "application/json" },
      body: JSON.stringify({
        amount: Number(payment.amountPaise),
        currency: (payment.currency || "INR").toUpperCase(),
        receipt: payment.invoiceNumber,
        payment_capture: captureMode === "manual" ? 0 : 1,
        notes,
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (networkErr: any) {
    // Ambiguous network timeout: check if Razorpay created the order right before disconnecting
    const recoveredOrderId = await lookupOrderIdByReceipt(payment.invoiceNumber, authHeader, fetchImpl);
    if (recoveredOrderId) {
      await db
        .update(payments)
        .set({
          gatewayOrderId: recoveredOrderId,
          nextReconcileAt: new Date(Date.now() + 30_000),
          updatedAt: new Date(),
        })
        .where(eq(payments.id, payment.id));
      return { gatewayOrderId: recoveredOrderId };
    }
    throw new ApiError(
      "provider_error",
      `Payment gateway timed out creating order: ${networkErr?.message || "network timeout"}. Please retry.`,
    );
  }

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    if (res.status >= 500 || res.status === 429) {
      const recoveredOrderId = await lookupOrderIdByReceipt(payment.invoiceNumber, authHeader, fetchImpl);
      if (recoveredOrderId) {
        await db
          .update(payments)
          .set({
            gatewayOrderId: recoveredOrderId,
            nextReconcileAt: new Date(Date.now() + 30_000),
            updatedAt: new Date(),
          })
          .where(eq(payments.id, payment.id));
        return { gatewayOrderId: recoveredOrderId };
      }
      throw new ApiError("provider_error", `Payment gateway temporarily unavailable (${res.status}). Retry safely.`);
    }
    await db
      .update(payments)
      .set({
        status: "failed",
        failureReason: text.slice(0, 200),
        nextReconcileAt: null,
        updatedAt: new Date(),
      })
      .where(eq(payments.id, payment.id))
      .catch(() => {});
    throw new ApiError("provider_error", `Payment gateway rejected this amount/order: ${text.slice(0, 200)}`);
  }

  const order = (await res.json()) as { id: string };
  await db
    .update(payments)
    .set({
      gatewayOrderId: order.id,
      nextReconcileAt: new Date(Date.now() + 30_000),
      updatedAt: new Date(),
    })
    .where(eq(payments.id, payment.id));

  return { gatewayOrderId: order.id };
}

/**
 * Atomically records fulfillment AND credits the wallet or activates the subscription
 * inside ONE single PostgreSQL transaction. Enforces both purchase-level uniqueness
 * (`credited_at IS NULL`) and Razorpay payment ID uniqueness (`payments_gateway_payment_uq`).
 */
export async function fulfillCapturedPaymentAtomic(params: {
  payment: typeof payments.$inferSelect;
  gatewayPaymentId: string;
  duplicateCaptureReason?: string | null;
}): Promise<{
  alreadyCredited: boolean;
  status: "captured" | "already_credited" | "activated";
  amountPaise: number;
  planSlug?: string;
  expiresAt?: string;
}> {
  const { payment, gatewayPaymentId } = params;
  const db = await getDb();
  const paymentMeta = (payment.metadata ?? {}) as {
    flow?: string;
    bonusPaise?: number;
    walletCreditMinor?: number;
    lockedUsdToInrRate?: number;
    creditedInrPaise?: number;
    couponId?: string | null;
    discountPaise?: number;
    currency?: string;
    packageSlug?: string;
    planSlug?: string;
    durationDays?: number;
    autoRenew?: boolean;
    allowWalletOverage?: boolean;
  };
  const isSubscription = payment.purchaseType === "subscription" || paymentMeta.flow === "subscription";

  let txResult: {
    alreadyCredited: boolean;
    kind: "subscription" | "wallet";
    amountPaise: number;
    newBalancePaise?: number;
    planSlug?: string;
    planName?: string;
    subscriptionId?: string;
    monthlyAllowancePaise?: number;
    expiresAt?: Date;
  };

  try {
    txResult = await db.transaction(async (tx: any) => {
      const now = new Date();
      const claimed = await tx
        .update(payments)
        .set({
          status: "captured",
          gatewayPaymentId,
          failureReason: null,
          creditedAt: now,
          lastReconciledAt: now,
          nextReconcileAt: null,
          ...(params.duplicateCaptureReason
            ? {
                needsReview: true,
                reviewReason: params.duplicateCaptureReason.slice(0, 300),
              }
            : {}),
          updatedAt: now,
        })
        .where(and(eq(payments.id, payment.id), isNull(payments.creditedAt)))
        .returning();

      if (claimed.length === 0) {
        return {
          alreadyCredited: true,
          kind: isSubscription ? ("subscription" as const) : ("wallet" as const),
          amountPaise: Number(payment.amountPaise),
        };
      }

      if (isSubscription) {
        const activated = await activateSubscriptionInTx(tx, {
          userId: payment.userId,
          planSlug: paymentMeta.planSlug || "ai-text-combo",
          paymentId: payment.id,
          gatewayOrderId: payment.gatewayOrderId,
          gatewayPaymentId,
          durationDays: paymentMeta.durationDays,
          autoRenew: paymentMeta.autoRenew,
          allowWalletOverage: paymentMeta.allowWalletOverage,
          couponId: paymentMeta.couponId ?? null,
          discountPaise: paymentMeta.discountPaise ?? payment.discountPaise ?? 0,
        });
        return {
          alreadyCredited: false,
          kind: "subscription" as const,
          amountPaise: Number(payment.amountPaise),
          planSlug: activated.planSlug,
          planName: activated.planName,
          subscriptionId: activated.subscriptionId,
          monthlyAllowancePaise: activated.monthlyAllowancePaise,
          expiresAt: activated.expiresAt,
        };
      }

      const bonus = Number(paymentMeta.bonusPaise ?? 0);
      const isUSD = (payment.currency || paymentMeta.currency) === "USD";
      const baseCredit = Number(payment.baseAmountMinor) > 0 ? Number(payment.baseAmountMinor) : Number(payment.amountPaise);
      const rawCreditMinor = Number(paymentMeta.walletCreditMinor ?? baseCredit + bonus);
      const lockedRate = Number(paymentMeta.lockedUsdToInrRate ?? 0);
      const usdRate = isUSD
        ? Number.isFinite(lockedRate) && lockedRate > 0
          ? lockedRate
          : await getUsdToInrRate()
        : 1;
      const lockedCreditedInr = Number(paymentMeta.creditedInrPaise ?? 0);
      const totalCredit =
        Number.isFinite(lockedCreditedInr) && lockedCreditedInr > 0
          ? Math.round(lockedCreditedInr)
          : isUSD
            ? Math.round(rawCreditMinor * usdRate)
            : rawCreditMinor;

      const creditRes = await creditWalletInTx(tx, {
        userId: payment.userId,
        amountPaise: totalCredit,
        type: "topup",
        reference: payment.invoiceNumber,
        idempotencyKey: `pay:${payment.id}`,
        metadata: {
          paymentId: payment.id,
          gatewayPaymentId,
          bonus,
          baseAmountMinor: baseCredit,
          taxPaise: Number(payment.taxPaise ?? 0),
          gatewayFeePaise: Number(payment.gatewayFeePaise ?? 0),
          discountPaise: Number(payment.discountPaise ?? 0),
          lockedUsdToInrRate: usdRate,
          creditedInrPaise: totalCredit,
        },
      });

      if (!creditRes.deduped && paymentMeta.couponId) {
        await redeemCouponInTx(tx, {
          couponId: paymentMeta.couponId,
          userId: payment.userId,
          paymentId: payment.id,
          discountAppliedPaise: Number(payment.discountPaise ?? 0),
        });
      }

      return {
        alreadyCredited: creditRes.deduped,
        kind: "wallet" as const,
        amountPaise: totalCredit,
        newBalancePaise: creditRes.balancePaise,
      };
    });
  } catch (err: any) {
    const code = err?.code || err?.cause?.code || "";
    const msg = String(err?.message || err?.cause?.message || "");
    if (code === "23505" || msg.includes("payments_gateway_payment_uq") || msg.includes("UNIQUE")) {
      // Another purchase already claimed this Razorpay payment_id; flag current record cleanly instead of crediting twice
      await db
        .update(payments)
        .set({
          needsReview: true,
          reviewReason: `Duplicate gateway payment ID detected (${gatewayPaymentId}). Fulfillment aborted to prevent double credit.`,
          nextReconcileAt: null,
          updatedAt: new Date(),
        })
        .where(eq(payments.id, payment.id))
        .catch(() => {});
      return {
        alreadyCredited: true,
        status: "already_credited",
        amountPaise: Number(payment.amountPaise),
      };
    }
    throw err;
  }

  if (txResult.alreadyCredited) {
    return {
      alreadyCredited: true,
      status: "already_credited",
      amountPaise: txResult.amountPaise,
    };
  }

  if (txResult.kind === "subscription") {
    eventHub.publish(payment.userId, "subscription.activated", {
      subscriptionId: txResult.subscriptionId,
      planSlug: txResult.planSlug,
      planName: txResult.planName,
      expiresAt: txResult.expiresAt!.toISOString(),
      monthlyAllowancePaise: txResult.monthlyAllowancePaise,
    });
    eventHub.publish(payment.userId, "payment.completed", {
      paymentId: payment.id,
      invoice: payment.invoiceNumber,
      amountPaise: txResult.amountPaise,
      amountFormatted: formatMoney(txResult.amountPaise),
      gateway: "razorpay",
      planSlug: txResult.planSlug,
    });
    return {
      alreadyCredited: false,
      status: "activated",
      amountPaise: txResult.amountPaise,
      planSlug: txResult.planSlug,
      expiresAt: txResult.expiresAt!.toISOString(),
    };
  }

  eventHub.publish(payment.userId, "wallet.balance.updated", {
    balancePaise: txResult.newBalancePaise ?? 0,
    balanceFormatted: formatMoney(txResult.newBalancePaise ?? 0),
    currency: "INR",
  });
  eventHub.publish(payment.userId, "ledger.entry.created", {
    type: "topup",
    amountPaise: txResult.amountPaise,
    balanceAfterPaise: txResult.newBalancePaise ?? 0,
    reference: payment.invoiceNumber,
  });
  eventHub.publish(payment.userId, "payment.completed", {
    paymentId: payment.id,
    invoice: payment.invoiceNumber,
    amountPaise: txResult.amountPaise,
    amountFormatted: formatMoney(txResult.amountPaise),
    gateway: "razorpay",
  });

  return {
    alreadyCredited: false,
    status: "captured",
    amountPaise: txResult.amountPaise,
  };
}

/**
 * Reconciles provider-side refunds idempotently inside a single transaction
 * without requiring webhooks.
 */
export async function applyRefundForPaymentAtomic(params: {
  payment: typeof payments.$inferSelect;
  refundId: string;
  refundAmountPaise: number;
  reason: string;
}): Promise<{ idempotent: boolean; paymentId: string; refundId: string }> {
  const { payment, refundId, refundAmountPaise, reason } = params;
  const db = await getDb();

  const res = await db.transaction(async (tx: any) => {
    const now = new Date();
    const lockedRows = await tx
      .select()
      .from(payments)
      .where(eq(payments.id, payment.id))
      .for("update");
    const current = lockedRows[0];
    if (!current || (current.status !== "captured" && current.status !== "refunded")) {
      return { idempotent: true };
    }

    const meta = (current.metadata ?? {}) as Record<string, unknown>;
    const processedRefundIds = Array.isArray(meta.processedRefundIds)
      ? meta.processedRefundIds.map((v) => String(v))
      : current.refundId
        ? [String(current.refundId)]
        : [];
    if (processedRefundIds.includes(refundId) || current.refundId === refundId) {
      return { idempotent: true };
    }

    const paidTotalMinor = Math.max(1, Number(current.amountPaise));
    const previousRefundedTotal = Number.isFinite(Number(meta.refundedMinorTotal))
      ? Math.max(0, Number(meta.refundedMinorTotal))
      : current.status === "refunded"
        ? paidTotalMinor
        : 0;
    if (previousRefundedTotal >= paidTotalMinor) {
      return { idempotent: true };
    }

    const requestedMinor = Math.max(0, Math.round(refundAmountPaise));
    const deltaRefundMinor = refundId.startsWith("rzp_sync_")
      ? Math.max(0, Math.min(paidTotalMinor, requestedMinor) - previousRefundedTotal)
      : Math.min(requestedMinor, Math.max(0, paidTotalMinor - previousRefundedTotal));
    if (deltaRefundMinor <= 0) {
      return { idempotent: true };
    }

    const newRefundedTotal = previousRefundedTotal + deltaRefundMinor;
    const isFullRefund = newRefundedTotal >= paidTotalMinor;
    const isSubscription = current.purchaseType === "subscription" || meta.flow === "subscription";

    let clawbackInrPaise = 0;
    const alreadyClawedBack = Number.isFinite(Number(meta.clawedBackInrPaise))
      ? Math.max(0, Number(meta.clawedBackInrPaise))
      : 0;

    if (!isSubscription) {
      const lockedCreditedInr = Number(meta.creditedInrPaise ?? 0);
      let creditedInrPaise = Number.isFinite(lockedCreditedInr) && lockedCreditedInr > 0 ? Math.round(lockedCreditedInr) : 0;
      if (creditedInrPaise <= 0) {
        const creditMinor = Number(
          meta.walletCreditMinor ??
            (Number(current.baseAmountMinor) > 0 ? current.baseAmountMinor : current.amountPaise),
        );
        const isUSD = (current.currency || meta.currency) === "USD";
        const lockedRate = Number(meta.lockedUsdToInrRate ?? 0);
        const usdRate = isUSD
          ? Number.isFinite(lockedRate) && lockedRate > 0
            ? lockedRate
            : await getUsdToInrRate()
          : 1;
        creditedInrPaise = isUSD ? Math.round(creditMinor * usdRate) : creditMinor;
      }
      const targetTotalClawback = Math.round(creditedInrPaise * (newRefundedTotal / paidTotalMinor));
      clawbackInrPaise = Math.max(0, targetTotalClawback - alreadyClawedBack);
    }

    await tx
      .update(payments)
      .set({
        status: isFullRefund ? "refunded" : "captured",
        refundedAt: now,
        refundId,
        failureReason: reason.slice(0, 200),
        nextReconcileAt: isFullRefund ? null : current.nextReconcileAt,
        metadata: {
          ...meta,
          processedRefundIds: [...processedRefundIds, refundId],
          refundedMinorTotal: newRefundedTotal,
          clawedBackInrPaise: alreadyClawedBack + clawbackInrPaise,
          partialRefund: !isFullRefund,
        },
        updatedAt: now,
      })
      .where(eq(payments.id, current.id));

    if (isSubscription) {
      if (isFullRefund) {
        await tx
          .update(subscriptions)
          .set({ status: "cancelled", lifecycleStatus: "canceled", autoRenew: false, cancelledAt: now })
          .where(eq(subscriptions.lastPaymentId, current.id));
      }
    } else if (clawbackInrPaise > 0) {
      await debitWithinTx(tx, {
        userId: current.userId,
        amountPaise: clawbackInrPaise,
        type: "refund",
        reference: `refund:${current.invoiceNumber}`,
        idempotencyKey: `refund:${current.id}:${refundId}`,
        metadata: {
          kind: "razorpay_refund",
          paymentId: current.id,
          refundId,
          refundAmountMinor: deltaRefundMinor,
          cumulativeRefundedMinor: newRefundedTotal,
          reason,
        },
      });
    }

    await tx.insert(auditLogs).values({
      actorUserId: current.userId,
      action: "payment.refund_reconciled",
      targetType: "payment",
      targetId: current.id,
      metadata: {
        refundAmountPaise: deltaRefundMinor,
        cumulativeRefundedMinor: newRefundedTotal,
        isFullRefund,
        clawbackInrPaise,
        refundId,
        reason,
      } as Record<string, unknown>,
    });

    return { idempotent: false };
  });

  if (!res.idempotent) {
    eventHub.publish(payment.userId, "payment.refunded", {
      paymentId: payment.id,
      invoice: payment.invoiceNumber,
      refundId,
      refundAmountPaise,
    });
  }

  return { idempotent: res.idempotent, paymentId: payment.id, refundId };
}

/**
 * Single reusable reconciliation routine for a stored purchase record.
 * Never triggers a new customer debit; verifies Razorpay server state, enforces
 * order/amount/currency match, respects configured capture mode, handles multi-attempt
 * orders, and persists retry progress in PostgreSQL.
 */
export async function reconcilePaymentRecord(
  paymentOrId: typeof payments.$inferSelect | string,
  options: {
    hintedPaymentId?: string | null;
    captureMode?: CaptureMode;
    respectBackoff?: boolean;
    checkRefunds?: boolean;
    fetchImpl?: typeof fetch;
  } = {},
): Promise<ReconcileResult> {
  const db = await getDb();
  const payment =
    typeof paymentOrId === "string"
      ? (await db.select().from(payments).where(eq(payments.id, paymentOrId)))[0]
      : (await db.select().from(payments).where(eq(payments.id, paymentOrId.id)))[0] ?? paymentOrId;

  if (!payment) {
    throw new ApiError("not_found", "Payment purchase record not found.");
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const captureMode = options.captureMode ?? getConfiguredCaptureMode();

  if (payment.status === "refunded") {
    return {
      ok: true,
      state: "refunded",
      synced: false,
      status: "refunded",
      amountPaise: Number(payment.amountPaise),
      paymentId: payment.id,
      gatewayOrderId: payment.gatewayOrderId,
      gatewayPaymentId: payment.gatewayPaymentId,
      failureReason: payment.failureReason,
    };
  }

  if ((payment.status === "captured" || payment.creditedAt) && !options.checkRefunds) {
    return {
      ok: true,
      state: "already_fulfilled",
      synced: false,
      status: "captured",
      amountPaise: Number(payment.amountPaise),
      paymentId: payment.id,
      gatewayOrderId: payment.gatewayOrderId,
      gatewayPaymentId: payment.gatewayPaymentId,
      needsReview: payment.needsReview,
      reviewReason: payment.reviewReason,
    };
  }

  if (payment.gateway !== "razorpay") {
    return {
      ok: true,
      state: payment.status === "failed" ? "failed" : "confirming",
      synced: false,
      status: payment.status,
      amountPaise: Number(payment.amountPaise),
      paymentId: payment.id,
      gatewayOrderId: payment.gatewayOrderId,
      gatewayPaymentId: payment.gatewayPaymentId,
      failureReason: payment.failureReason,
    };
  }

  if (
    options.respectBackoff &&
    payment.nextReconcileAt &&
    payment.nextReconcileAt.getTime() > Date.now()
  ) {
    return {
      ok: true,
      state: "confirming",
      synced: false,
      status: payment.status,
      amountPaise: Number(payment.amountPaise),
      paymentId: payment.id,
      gatewayOrderId: payment.gatewayOrderId,
      gatewayPaymentId: payment.gatewayPaymentId,
      retryScheduled: true,
      retryAfterMs: payment.nextReconcileAt.getTime() - Date.now(),
    };
  }

  if (!env.razorpayKeyId || !env.razorpayKeySecret) {
    return {
      ok: false,
      state: payment.status === "failed" ? "failed" : "confirming",
      synced: false,
      status: payment.status,
      amountPaise: Number(payment.amountPaise),
      paymentId: payment.id,
      gatewayOrderId: payment.gatewayOrderId,
      gatewayPaymentId: payment.gatewayPaymentId,
      failureReason: payment.failureReason,
    };
  }

  const authHeader = getRazorpayAuthHeader();
  const now = new Date();
  const nextAttemptNumber = Number(payment.reconcileAttempts ?? 0) + 1;

  // Recover missing gatewayOrderId via unique receipt lookup if checkout timed out
  let orderId = payment.gatewayOrderId;
  if (!orderId) {
    orderId = await lookupOrderIdByReceipt(payment.invoiceNumber, authHeader, fetchImpl);
    if (orderId) {
      await db
        .update(payments)
        .set({ gatewayOrderId: orderId, updatedAt: now })
        .where(eq(payments.id, payment.id));
    } else {
      if (payment.status === "created" && Date.now() - payment.createdAt.getTime() > 15 * 60_000) {
        const initExpiredReason = "Razorpay order initialization did not complete.";
        await db
          .update(payments)
          .set({
            status: "failed",
            failureReason: initExpiredReason,
            reconcileAttempts: nextAttemptNumber,
            lastReconciledAt: now,
            nextReconcileAt: null,
            updatedAt: now,
          })
          .where(and(eq(payments.id, payment.id), isNull(payments.creditedAt)))
          .catch(() => {});
        return {
          ok: true,
          state: "failed",
          synced: true,
          status: "failed",
          amountPaise: Number(payment.amountPaise),
          paymentId: payment.id,
          gatewayOrderId: null,
          gatewayPaymentId: payment.gatewayPaymentId,
          failureReason: initExpiredReason,
        };
      }
      const expired = Date.now() - payment.createdAt.getTime() > MAX_UNRESOLVED_AGE_MS || nextAttemptNumber >= MAX_RECONCILE_ATTEMPTS;
      const retryAt = expired ? null : computeNextRetryAt(nextAttemptNumber);
      await db
        .update(payments)
        .set({
          reconcileAttempts: nextAttemptNumber,
          lastReconciledAt: now,
          nextReconcileAt: retryAt,
          ...(expired
            ? {
                needsReview: true,
                reviewReason: "Razorpay order ID never completed creation after reconciliation window.",
              }
            : {}),
          updatedAt: now,
        })
        .where(eq(payments.id, payment.id));
      return {
        ok: true,
        state: expired ? "needs_review" : "confirming",
        synced: false,
        status: payment.status,
        amountPaise: Number(payment.amountPaise),
        paymentId: payment.id,
        gatewayOrderId: null,
        gatewayPaymentId: payment.gatewayPaymentId,
        needsReview: expired,
        retryScheduled: !expired,
        retryAfterMs: retryAt ? retryAt.getTime() - Date.now() : undefined,
      };
    }
  }

  // Optional external refund sync for already captured payments
  if ((payment.status === "captured" || payment.creditedAt) && options.checkRefunds && payment.gatewayPaymentId) {
    try {
      const pRes = await fetchImpl(
        `https://api.razorpay.com/v1/payments/${encodeURIComponent(payment.gatewayPaymentId)}`,
        { method: "GET", headers: { authorization: authHeader }, signal: AbortSignal.timeout(8000) },
      );
      if (pRes.ok) {
        const pObj = (await pRes.json()) as RazorpayPaymentObject;
        const refundedMinor = Number(pObj.amount_refunded ?? 0);
        const recordedRefunded = Number(((payment.metadata ?? {}) as Record<string, unknown>).refundedMinorTotal ?? 0);
        if (pObj.status === "refunded" || refundedMinor > recordedRefunded) {
          const rfndRes = await applyRefundForPaymentAtomic({
            payment,
            refundId: `rzp_sync_${pObj.id}_${refundedMinor}`,
            refundAmountPaise: refundedMinor > 0 ? refundedMinor : Number(payment.amountPaise),
            reason: "Provider refund reconciled via Razorpay API",
          });
          const isFull = pObj.status === "refunded" || refundedMinor >= Number(payment.amountPaise);
          if (isFull) {
            return {
              ok: true,
              state: "refunded",
              synced: !rfndRes.idempotent,
              status: "refunded",
              amountPaise: Number(payment.amountPaise),
              paymentId: payment.id,
              gatewayOrderId: orderId,
              gatewayPaymentId: payment.gatewayPaymentId,
            };
          }
          return {
            ok: true,
            state: "already_fulfilled",
            synced: !rfndRes.idempotent,
            status: "captured",
            amountPaise: Number(payment.amountPaise),
            paymentId: payment.id,
            gatewayOrderId: orderId,
            gatewayPaymentId: payment.gatewayPaymentId,
          };
        }
      }
    } catch {
      /* ignore transient check errors on already captured payment */
    }
    return {
      ok: true,
      state: "already_fulfilled",
      synced: false,
      status: "captured",
      amountPaise: Number(payment.amountPaise),
      paymentId: payment.id,
      gatewayOrderId: orderId,
      gatewayPaymentId: payment.gatewayPaymentId,
    };
  }

  let items: RazorpayPaymentObject[] = [];
  let rateLimitedRetrySec: number | undefined;
  let upstreamTransientFailure = false;

  try {
    const orderPayRes = await fetchImpl(
      `https://api.razorpay.com/v1/orders/${encodeURIComponent(orderId)}/payments`,
      {
        method: "GET",
        headers: { authorization: authHeader },
        signal: AbortSignal.timeout(8000),
      },
    );

    if (orderPayRes.status === 429) {
      const ra = Number(orderPayRes.headers.get("retry-after") || "60");
      rateLimitedRetrySec = Number.isFinite(ra) && ra > 0 ? ra : 60;
      upstreamTransientFailure = true;
    } else if (orderPayRes.status === 401 || orderPayRes.status === 403) {
      const authErr = "Razorpay API credentials rejected (401/403). Verify RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.";
      return {
        ok: false,
        state: payment.status === "failed" ? "failed" : "confirming",
        synced: false,
        status: payment.status,
        amountPaise: Number(payment.amountPaise),
        paymentId: payment.id,
        gatewayOrderId: orderId,
        gatewayPaymentId: payment.gatewayPaymentId,
        failureReason: authErr,
      };
    } else if ((orderPayRes.status === 400 || orderPayRes.status === 404) && payment.status === "created" && !payment.gatewayPaymentId && Date.now() - payment.createdAt.getTime() > 15 * 60_000) {
      const missingErr = "Order does not exist on the active Razorpay account.";
      await db
        .update(payments)
        .set({ status: "failed", failureReason: missingErr, nextReconcileAt: null, lastReconciledAt: now, updatedAt: now })
        .where(and(eq(payments.id, payment.id), isNull(payments.creditedAt)))
        .catch(() => {});
      return {
        ok: true,
        state: "failed",
        synced: true,
        status: "failed",
        amountPaise: Number(payment.amountPaise),
        paymentId: payment.id,
        gatewayOrderId: orderId,
        gatewayPaymentId: null,
        failureReason: missingErr,
      };
    } else if (!orderPayRes.ok) {
      upstreamTransientFailure = orderPayRes.status >= 500;
    } else {
      const data = (await orderPayRes.json()) as { items?: RazorpayPaymentObject[] };
      items = Array.isArray(data?.items) ? data.items : [];
    }
  } catch {
    upstreamTransientFailure = true;
  }

  // Fallback check: only needed if caller supplied an explicit hintedPaymentId missing from /orders/{id}/payments
  const hintedId = options.hintedPaymentId;
  if (!upstreamTransientFailure && hintedId && !items.some((i) => i.id === hintedId)) {
    try {
      const payRes = await fetchImpl(`https://api.razorpay.com/v1/payments/${encodeURIComponent(hintedId)}`, {
        method: "GET",
        headers: { authorization: authHeader },
        signal: AbortSignal.timeout(8000),
      });
      if (payRes.status === 429 && items.length === 0) {
        const ra = Number(payRes.headers.get("retry-after") || "60");
        rateLimitedRetrySec = Number.isFinite(ra) && ra > 0 ? ra : 60;
        upstreamTransientFailure = true;
      } else if (payRes.ok) {
        const single = (await payRes.json()) as RazorpayPaymentObject;
        if (single.order_id && single.order_id !== orderId) {
          await db
            .update(payments)
            .set({
              needsReview: true,
              reviewReason: `Order mismatch: Razorpay payment ${single.id} belongs to ${single.order_id}, expected ${orderId}.`,
              nextReconcileAt: null,
              updatedAt: now,
            })
            .where(eq(payments.id, payment.id));
          return {
            ok: false,
            state: "needs_review",
            synced: false,
            status: payment.status,
            amountPaise: Number(payment.amountPaise),
            paymentId: payment.id,
            gatewayOrderId: orderId,
            gatewayPaymentId: single.id,
            needsReview: true,
            reviewReason: `Order mismatch: Razorpay payment ${single.id} does not belong to order ${orderId}.`,
          };
        }
        items.push(single);
      } else if (payRes.status >= 500 && items.length === 0) {
        upstreamTransientFailure = true;
      }
    } catch {
      if (items.length === 0) upstreamTransientFailure = true;
    }
  }

  if (upstreamTransientFailure) {
    const expired = Date.now() - payment.createdAt.getTime() > MAX_UNRESOLVED_AGE_MS || nextAttemptNumber >= MAX_RECONCILE_ATTEMPTS;
    const retryAt = expired ? null : computeNextRetryAt(nextAttemptNumber, rateLimitedRetrySec);
    await db
      .update(payments)
      .set({
        reconcileAttempts: nextAttemptNumber,
        lastReconciledAt: now,
        nextReconcileAt: retryAt,
        ...(expired
          ? {
              needsReview: true,
              reviewReason: "Razorpay reconciliation timed out or hit rate limits across max retries.",
            }
          : {}),
        updatedAt: now,
      })
      .where(eq(payments.id, payment.id));
    return {
      ok: true,
      state: expired ? "needs_review" : "confirming",
      synced: false,
      status: payment.status,
      amountPaise: Number(payment.amountPaise),
      paymentId: payment.id,
      gatewayOrderId: orderId,
      gatewayPaymentId: payment.gatewayPaymentId,
      needsReview: expired,
      retryScheduled: !expired,
      retryAfterMs: retryAt ? retryAt.getTime() - Date.now() : undefined,
    };
  }

  const expectedAmount = Number(payment.amountPaise);
  const expectedCurrency = (payment.currency || "INR").toUpperCase();
  const matchesPurchase = (p: RazorpayPaymentObject) =>
    Number(p.amount) === expectedAmount &&
    (!p.currency || p.currency.toUpperCase() === expectedCurrency) &&
    (!p.order_id || p.order_id === orderId);

  // If no valid captured/authorized attempt exists on the order, check if Razorpay created
  // an orderless QRv2 Checkout payment (`order_id: null`) tagged with our purchase notes.
  if (
    !upstreamTransientFailure &&
    !items.some((i) => (i.status === "captured" || i.status === "authorized") && matchesPurchase(i))
  ) {
    const orphanQrItems = await lookupOrphanQrPayments({
      payment,
      expectedAmount,
      expectedCurrency,
      authHeader,
      fetchImpl,
    });
    for (const qItem of orphanQrItems) {
      if (!items.some((i) => i.id === qItem.id)) {
        items.push(qItem);
      }
    }
  }

  // Flag amount/currency mismatches immediately without crediting
  const mismatchedSuccess = items.find((i) => (i.status === "captured" || i.status === "authorized") && !matchesPurchase(i));
  if (mismatchedSuccess) {
    const reason = `Amount/currency/order mismatch: expected ${expectedAmount} ${expectedCurrency} on ${orderId}, got ${mismatchedSuccess.amount} ${mismatchedSuccess.currency || "?"} on ${mismatchedSuccess.order_id || orderId} (${mismatchedSuccess.id}).`;
    await db
      .update(payments)
      .set({
        needsReview: true,
        reviewReason: reason.slice(0, 300),
        gatewayPaymentId: mismatchedSuccess.id,
        reconcileAttempts: nextAttemptNumber,
        lastReconciledAt: now,
        nextReconcileAt: null,
        updatedAt: now,
      })
      .where(eq(payments.id, payment.id));
    return {
      ok: false,
      state: "needs_review",
      synced: false,
      status: payment.status,
      amountPaise: expectedAmount,
      paymentId: payment.id,
      gatewayOrderId: orderId,
      gatewayPaymentId: mismatchedSuccess.id,
      needsReview: true,
      reviewReason: reason,
    };
  }

  const validCaptured = items.filter((i) => i.status === "captured" && matchesPurchase(i));
  if (validCaptured.length > 0) {
    const primary = validCaptured[0]!;
    const duplicateReason =
      validCaptured.length > 1
        ? `Duplicate captured Razorpay payments detected for order ${orderId}: ${validCaptured.map((c) => c.id).join(", ")}. Fulfilled once.`
        : null;

    const fin = await fulfillCapturedPaymentAtomic({
      payment,
      gatewayPaymentId: primary.id,
      duplicateCaptureReason: duplicateReason,
    });

    return {
      ok: true,
      state: fin.alreadyCredited ? "already_fulfilled" : "fulfilled",
      synced: !fin.alreadyCredited,
      status: "captured",
      amountPaise: fin.amountPaise,
      paymentId: payment.id,
      gatewayOrderId: orderId,
      gatewayPaymentId: primary.id,
      needsReview: Boolean(duplicateReason),
      reviewReason: duplicateReason,
      planSlug: fin.planSlug,
      expiresAt: fin.expiresAt,
    };
  }

  const validAuthorized = items.filter((i) => i.status === "authorized" && matchesPurchase(i));
  if (validAuthorized.length > 0) {
    const authItem = validAuthorized[0]!;
    if (captureMode === "auto") {
      try {
        const capRes = await fetchImpl(
          `https://api.razorpay.com/v1/payments/${encodeURIComponent(authItem.id)}/capture`,
          {
            method: "POST",
            headers: { authorization: authHeader, "content-type": "application/json" },
            body: JSON.stringify({
              amount: expectedAmount,
              currency: expectedCurrency,
            }),
            signal: AbortSignal.timeout(8000),
          },
        );
        if (capRes.ok) {
          const capObj = (await capRes.json().catch(() => ({}))) as Partial<RazorpayPaymentObject>;
          if (!capObj.status || capObj.status === "captured") {
            const fin = await fulfillCapturedPaymentAtomic({
              payment,
              gatewayPaymentId: authItem.id,
            });
            return {
              ok: true,
              state: fin.alreadyCredited ? "already_fulfilled" : "fulfilled",
              synced: !fin.alreadyCredited,
              status: "captured",
              amountPaise: fin.amountPaise,
              paymentId: payment.id,
              gatewayOrderId: orderId,
              gatewayPaymentId: authItem.id,
              planSlug: fin.planSlug,
              expiresAt: fin.expiresAt,
            };
          }
        } else {
          const errText = await capRes.text().catch(() => "");
          if (errText.toLowerCase().includes("already been captured")) {
            const fin = await fulfillCapturedPaymentAtomic({
              payment,
              gatewayPaymentId: authItem.id,
            });
            return {
              ok: true,
              state: fin.alreadyCredited ? "already_fulfilled" : "fulfilled",
              synced: !fin.alreadyCredited,
              status: "captured",
              amountPaise: fin.amountPaise,
              paymentId: payment.id,
              gatewayOrderId: orderId,
              gatewayPaymentId: authItem.id,
              planSlug: fin.planSlug,
              expiresAt: fin.expiresAt,
            };
          }
          // Re-check live payment state immediately in case capture finished or auto-refunded concurrently
          const recheckRes = await fetchImpl(
            `https://api.razorpay.com/v1/payments/${encodeURIComponent(authItem.id)}`,
            { method: "GET", headers: { authorization: authHeader }, signal: AbortSignal.timeout(8000) },
          ).catch(() => null);
          if (recheckRes?.ok) {
            const freshObj = (await recheckRes.json()) as RazorpayPaymentObject;
            if (freshObj.status === "captured") {
              const fin = await fulfillCapturedPaymentAtomic({ payment, gatewayPaymentId: authItem.id });
              return {
                ok: true,
                state: fin.alreadyCredited ? "already_fulfilled" : "fulfilled",
                synced: !fin.alreadyCredited,
                status: "captured",
                amountPaise: fin.amountPaise,
                paymentId: payment.id,
                gatewayOrderId: orderId,
                gatewayPaymentId: authItem.id,
                planSlug: fin.planSlug,
                expiresAt: fin.expiresAt,
              };
            }
            if (freshObj.status === "refunded") {
              const reasonMsg = "Authorized payment was already refunded at Razorpay.";
              await db
                .update(payments)
                .set({
                  status: "refunded",
                  gatewayPaymentId: authItem.id,
                  refundedAt: now,
                  failureReason: reasonMsg,
                  reconcileAttempts: nextAttemptNumber,
                  lastReconciledAt: now,
                  nextReconcileAt: null,
                  updatedAt: now,
                })
                .where(and(eq(payments.id, payment.id), isNull(payments.creditedAt)))
                .catch(() => {});
              return {
                ok: true,
                state: "refunded",
                synced: true,
                status: "refunded",
                amountPaise: expectedAmount,
                paymentId: payment.id,
                gatewayOrderId: orderId,
                gatewayPaymentId: authItem.id,
                failureReason: reasonMsg,
              };
            }
            if (freshObj.status === "failed") {
              const failReason = formatFailureReason(freshObj);
              await db
                .update(payments)
                .set({
                  status: "failed",
                  gatewayPaymentId: authItem.id,
                  failureReason: failReason,
                  reconcileAttempts: nextAttemptNumber,
                  lastReconciledAt: now,
                  nextReconcileAt: null,
                  updatedAt: now,
                })
                .where(and(eq(payments.id, payment.id), isNull(payments.creditedAt)))
                .catch(() => {});
              return {
                ok: true,
                state: "failed",
                synced: true,
                status: "failed",
                amountPaise: expectedAmount,
                paymentId: payment.id,
                gatewayOrderId: orderId,
                gatewayPaymentId: authItem.id,
                failureReason: failReason,
              };
            }
          }
        }
      } catch {
        /* capture timeout -> stay in authorized confirming state and schedule retry */
      }
    }

    // Either manual capture mode, or auto-capture timed out transiently -> persist "authorized" ("Confirming payment")
    const expired = Date.now() - payment.createdAt.getTime() > MAX_UNRESOLVED_AGE_MS || nextAttemptNumber >= MAX_RECONCILE_ATTEMPTS;
    const retryAt = expired ? null : computeNextRetryAt(nextAttemptNumber);
    await db
      .update(payments)
      .set({
        status: "authorized",
        gatewayPaymentId: authItem.id,
        reconcileAttempts: nextAttemptNumber,
        lastReconciledAt: now,
        nextReconcileAt: retryAt,
        ...(expired
          ? {
              needsReview: true,
              reviewReason: `Authorized payment ${authItem.id} remained uncaptured past reconciliation window.`,
            }
          : {}),
        updatedAt: now,
      })
      .where(and(eq(payments.id, payment.id), isNull(payments.creditedAt)))
      .catch(() => {});

    return {
      ok: true,
      state: expired ? "needs_review" : "confirming",
      synced: false,
      status: "authorized",
      amountPaise: expectedAmount,
      paymentId: payment.id,
      gatewayOrderId: orderId,
      gatewayPaymentId: authItem.id,
      needsReview: expired,
      retryScheduled: !expired,
      retryAfterMs: retryAt ? retryAt.getTime() - Date.now() : undefined,
    };
  }

  const refundedItem = items.find((i) => i.status === "refunded");
  if (refundedItem) {
    const isOrphanQrRefund = !refundedItem.order_id && String(refundedItem.description || "").includes("QRv2");
    const reasonMsg = isOrphanQrRefund
      ? "Razorpay auto-refunded this QR payment because the Checkout modal closed before UPI confirmation. Start a new payment and keep Checkout open until confirmed."
      : "Refund detected on Razorpay order";
    const rfndRes = await applyRefundForPaymentAtomic({
      payment,
      refundId: `rzp_refund_${refundedItem.id}`,
      refundAmountPaise: Number(refundedItem.amount_refunded ?? expectedAmount),
      reason: reasonMsg,
    });
    if (payment.status !== "captured" && !payment.creditedAt) {
      await db
        .update(payments)
        .set({
          status: "refunded",
          gatewayPaymentId: refundedItem.id,
          failureReason: reasonMsg,
          nextReconcileAt: null,
          updatedAt: now,
        })
        .where(and(eq(payments.id, payment.id), isNull(payments.creditedAt)))
        .catch(() => {});
    }
    return {
      ok: true,
      state: "refunded",
      synced: !rfndRes.idempotent,
      status: "refunded",
      amountPaise: expectedAmount,
      paymentId: payment.id,
      gatewayOrderId: orderId,
      gatewayPaymentId: refundedItem.id,
      failureReason: reasonMsg,
    };
  }

  const inFlightCreated = items.find((i) => i.status === "created");
  const hasInFlightCreated = Boolean(inFlightCreated);
  const latestFailed = items.find((i) => i.status === "failed");
  if (latestFailed && !hasInFlightCreated) {
    const reasonText = formatFailureReason(latestFailed);
    // Keep a short retry check window on fresh (<15m) orders so if the customer retries
    // another method in the open Razorpay modal, background reconciliation catches attempt #2.
    const keepRetryWindow =
      Date.now() - payment.createdAt.getTime() < 15 * 60_000 && nextAttemptNumber < 4;
    await db
      .update(payments)
      .set({
        status: "failed",
        gatewayPaymentId: latestFailed.id,
        failureReason: reasonText,
        reconcileAttempts: nextAttemptNumber,
        lastReconciledAt: now,
        nextReconcileAt: keepRetryWindow ? new Date(Date.now() + 90_000) : null,
        updatedAt: now,
      })
      .where(and(eq(payments.id, payment.id), isNull(payments.creditedAt)))
      .catch(() => {});
    return {
      ok: true,
      state: "failed",
      synced: payment.status !== "failed",
      status: "failed",
      amountPaise: expectedAmount,
      paymentId: payment.id,
      gatewayOrderId: orderId,
      gatewayPaymentId: latestFailed.id,
      failureReason: reasonText,
    };
  }

  // Cancelled/failed orders with zero attempts during post-dismiss grace window:
  // check a few times inside 15m for late QRv2 UPI settlements, then clear nextReconcileAt cleanly.
  if (!hasInFlightCreated && items.length === 0 && payment.status === "failed") {
    const withinGrace = Date.now() - payment.createdAt.getTime() <= 15 * 60_000 && nextAttemptNumber < 4;
    const retryAt = withinGrace ? new Date(Date.now() + 180_000) : null;
    await db
      .update(payments)
      .set({
        reconcileAttempts: nextAttemptNumber,
        lastReconciledAt: now,
        nextReconcileAt: retryAt,
        updatedAt: now,
      })
      .where(eq(payments.id, payment.id))
      .catch(() => {});
    return {
      ok: true,
      state: "failed",
      synced: false,
      status: "failed",
      amountPaise: expectedAmount,
      paymentId: payment.id,
      gatewayOrderId: orderId,
      gatewayPaymentId: payment.gatewayPaymentId,
      failureReason: payment.failureReason,
      retryScheduled: Boolean(retryAt),
      retryAfterMs: retryAt ? retryAt.getTime() - Date.now() : undefined,
    };
  }

  // Unattempted unpaid checkout older than 15 minutes with zero attempts on Razorpay -> expire cleanly
  if (!hasInFlightCreated && items.length === 0 && payment.status === "created" && Date.now() - payment.createdAt.getTime() > 15 * 60_000) {
    const expiredReason = "Checkout session expired before any payment attempt.";
    await db
      .update(payments)
      .set({
        status: "failed",
        failureReason: expiredReason,
        reconcileAttempts: nextAttemptNumber,
        lastReconciledAt: now,
        nextReconcileAt: null,
        updatedAt: now,
      })
      .where(and(eq(payments.id, payment.id), isNull(payments.creditedAt)))
      .catch(() => {});
    return {
      ok: true,
      state: "failed",
      synced: true,
      status: "failed",
      amountPaise: expectedAmount,
      paymentId: payment.id,
      gatewayOrderId: orderId,
      gatewayPaymentId: null,
      failureReason: expiredReason,
    };
  }

  // No payment attempt or payment is still "created" on Razorpay -> "Confirming payment" + schedule retry
  const expired = Date.now() - payment.createdAt.getTime() > MAX_UNRESOLVED_AGE_MS || nextAttemptNumber >= MAX_RECONCILE_ATTEMPTS;
  const flaggedReview = Boolean(payment.needsReview || expired);
  const retryAt = flaggedReview ? null : computeNextRetryAt(nextAttemptNumber);
  const effectiveGatewayPaymentId = inFlightCreated?.id ?? payment.gatewayPaymentId ?? null;
  await db
    .update(payments)
    .set({
      ...(effectiveGatewayPaymentId && !payment.gatewayPaymentId ? { gatewayPaymentId: effectiveGatewayPaymentId } : {}),
      reconcileAttempts: nextAttemptNumber,
      lastReconciledAt: now,
      nextReconcileAt: retryAt,
      ...(expired && !payment.needsReview
        ? {
            needsReview: true,
            reviewReason: `Order ${orderId} remained unresolved after ${nextAttemptNumber} checks.`,
          }
        : {}),
      updatedAt: now,
    })
    .where(eq(payments.id, payment.id))
    .catch(() => {});

  return {
    ok: !payment.needsReview,
    state: flaggedReview ? "needs_review" : "confirming",
    synced: false,
    status: payment.status,
    amountPaise: expectedAmount,
    paymentId: payment.id,
    gatewayOrderId: orderId,
    gatewayPaymentId: effectiveGatewayPaymentId,
    failureReason: payment.failureReason,
    needsReview: flaggedReview,
    reviewReason: payment.reviewReason,
    retryScheduled: !flaggedReview,
    retryAfterMs: retryAt ? retryAt.getTime() - Date.now() : undefined,
  };
}

/**
 * Safely cancels an unpaid Checkout session ONLY after verifying with Razorpay
 * that no payment has been captured, authorized, or initiated on the order.
 * If Razorpay shows a completed payment, fulfills it instead of cancelling.
 */
export async function cancelAbandonedPaymentRecord(
  paymentOrId: typeof payments.$inferSelect | string,
  options: { fetchImpl?: typeof fetch; captureMode?: CaptureMode } = {},
): Promise<{ cancelled: boolean; result: ReconcileResult }> {
  const rec = await reconcilePaymentRecord(paymentOrId, {
    captureMode: options.captureMode,
    fetchImpl: options.fetchImpl,
  });

  if (
    rec.state === "fulfilled" ||
    rec.state === "already_fulfilled" ||
    rec.state === "refunded" ||
    rec.state === "needs_review"
  ) {
    return { cancelled: false, result: rec };
  }

  // If a real Razorpay payment attempt is currently in flight (`authorized` or `created` pay_...), keep confirming
  if (rec.status === "authorized" || rec.gatewayPaymentId) {
    return { cancelled: false, result: rec };
  }

  const db = await getDb();
  const reason = "Checkout cancelled before payment was completed.";
  // Keep a short 15-minute post-dismiss grace window for fresh orders in case a QRv2 UPI payment settles right after dismiss
  const [existingRow] = await db
    .select({ createdAt: payments.createdAt })
    .from(payments)
    .where(eq(payments.id, rec.paymentId));
  const ageMs = existingRow ? Date.now() - existingRow.createdAt.getTime() : 15 * 60_000;
  const graceNextReconcileAt = ageMs < 15 * 60_000 ? new Date(Date.now() + 2 * 60_000) : null;

  const [updated] = await db
    .update(payments)
    .set({
      status: "failed",
      failureReason: reason,
      nextReconcileAt: graceNextReconcileAt,
      updatedAt: new Date(),
    })
    .where(and(eq(payments.id, rec.paymentId), isNull(payments.creditedAt)))
    .returning();

  if (!updated) {
    const refreshed = await reconcilePaymentRecord(rec.paymentId, {
      captureMode: options.captureMode,
      fetchImpl: options.fetchImpl,
    });
    return { cancelled: false, result: refreshed };
  }

  return {
    cancelled: true,
    result: {
      ...rec,
      ok: true,
      state: "failed",
      synced: true,
      status: "failed",
      failureReason: reason,
    },
  };
}

/**
 * Verifies Checkout HMAC signature against server-stored `gatewayOrderId` and
 * then runs full server-side verification & fulfillment through `reconcilePaymentRecord`.
 */
export async function verifyCheckoutAndReconcile(params: {
  userId: string;
  paymentId: string;
  expectedPurchaseType?: "wallet_topup" | "subscription";
  razorpayPaymentId: string;
  razorpayOrderId: string;
  razorpaySignature: string;
  captureMode?: CaptureMode;
  fetchImpl?: typeof fetch;
}): Promise<ReconcileResult> {
  const secret = env.razorpayKeySecret;
  if (!secret) {
    throw new ApiError("provider_unavailable", "Razorpay payment verification is not configured.");
  }

  const db = await getDb();
  const [payment] = await db.select().from(payments).where(eq(payments.id, params.paymentId));
  if (!payment) {
    throw new ApiError("not_found", "Payment record not found.");
  }
  if (payment.userId !== params.userId) {
    throw new ApiError("forbidden", "Payment belongs to another user.");
  }
  if (params.expectedPurchaseType) {
    const meta = (payment.metadata ?? {}) as { flow?: string };
    const actualType = payment.purchaseType === "subscription" || meta.flow === "subscription" ? "subscription" : "wallet_topup";
    if (actualType !== params.expectedPurchaseType) {
      throw new ApiError("invalid_request", `Purchase ${payment.id} is a ${actualType} purchase.`);
    }
  }
  if (!payment.gatewayOrderId) {
    throw new ApiError("forbidden", "Payment order ID was not initialized on server.");
  }
  if (payment.gatewayOrderId !== params.razorpayOrderId) {
    throw new ApiError("forbidden", "Payment verification failed: order ID mismatch.");
  }

  const expectedSig = createHmac("sha256", secret)
    .update(`${payment.gatewayOrderId}|${params.razorpayPaymentId}`)
    .digest("hex");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  const receivedBuf = Buffer.from(params.razorpaySignature, "utf8");
  if (expectedBuf.length !== receivedBuf.length || !timingSafeEqual(expectedBuf, receivedBuf)) {
    throw new ApiError("forbidden", "Payment verification failed: invalid signature.");
  }

  const result = await reconcilePaymentRecord(payment, {
    hintedPaymentId: params.razorpayPaymentId,
    captureMode: params.captureMode,
    fetchImpl: params.fetchImpl,
  });

  if (result.state === "needs_review") {
    throw new ApiError("forbidden", result.reviewReason || "Payment flagged for manual verification.");
  }

  return result;
}

/**
 * Reconciles a user's recent pending Razorpay purchases on dashboard read.
 */
export async function reconcilePendingPaymentsForUser(userId: string, fetchImpl?: typeof fetch): Promise<void> {
  if (process.env.VITEST && !fetchImpl) return;
  if (!env.razorpayKeyId || !env.razorpayKeySecret) return;
  try {
    const db = await getDb();
    const now = new Date();
    const pending = await db
      .select()
      .from(payments)
      .where(
        and(
          eq(payments.userId, userId),
          eq(payments.gateway, "razorpay"),
          isNull(payments.creditedAt),
          eq(payments.needsReview, false),
          or(
            and(
              inArray(payments.status, ["created", "authorized"]),
              or(isNull(payments.nextReconcileAt), lte(payments.nextReconcileAt, now)),
            ),
            and(eq(payments.status, "failed"), isNotNull(payments.nextReconcileAt), lte(payments.nextReconcileAt, now)),
          ),
        ),
      )
      .orderBy(desc(payments.createdAt))
      .limit(5);

    if (pending.length === 0) return;
    for (const p of pending) {
      const res = await reconcilePaymentRecord(p, { respectBackoff: true, fetchImpl }).catch(() => null);
      if (res?.retryAfterMs && res.retryAfterMs >= 60_000 && res.state === "confirming") {
        break;
      }
    }
  } catch {
    /* best-effort on dashboard read */
  }
}

/**
 * Bounded unattended recovery job for scheduled execution (Render Cron Job + API interval).
 * Respects PostgreSQL `next_reconcile_at` backoff and Razorpay 429 rate limits.
 */
export async function runRazorpayRecoveryBatch(options: {
  limit?: number;
  captureMode?: CaptureMode;
  fetchImpl?: typeof fetch;
} = {}): Promise<{
  scanned: number;
  fulfilled: number;
  failed: number;
  confirming: number;
  needsReview: number;
  rateLimited: boolean;
}> {
  if (!env.razorpayKeyId || !env.razorpayKeySecret) {
    return { scanned: 0, fulfilled: 0, failed: 0, confirming: 0, needsReview: 0, rateLimited: false };
  }
  const db = await getDb();
  const limit = Math.max(1, Math.min(options.limit ?? 20, 50));
  const now = new Date();

  const due = await db
    .select()
    .from(payments)
    .where(
      and(
        eq(payments.gateway, "razorpay"),
        isNull(payments.creditedAt),
        eq(payments.needsReview, false),
        or(
          and(
            inArray(payments.status, ["created", "authorized"]),
            or(isNull(payments.nextReconcileAt), lte(payments.nextReconcileAt, now)),
          ),
          and(
            eq(payments.status, "failed"),
            isNotNull(payments.nextReconcileAt),
            lte(payments.nextReconcileAt, now),
          ),
        ),
      ),
    )
    .orderBy(asc(payments.createdAt))
    .limit(limit);

  let fulfilled = 0;
  let failed = 0;
  let confirming = 0;
  let needsReview = 0;
  let rateLimited = false;

  for (const row of due) {
    const res = await reconcilePaymentRecord(row, {
      captureMode: options.captureMode,
      respectBackoff: true,
      fetchImpl: options.fetchImpl,
    }).catch(() => null);

    if (!res) continue;
    if (res.state === "fulfilled" || res.state === "already_fulfilled") fulfilled += 1;
    else if (res.state === "failed") failed += 1;
    else if (res.state === "needs_review") needsReview += 1;
    else confirming += 1;

    if (res.retryAfterMs && res.retryAfterMs >= 60_000 && res.state === "confirming") {
      // Back off remaining batch gently when rate limited
      rateLimited = true;
    }
  }

  return { scanned: due.length, fulfilled, failed, confirming, needsReview, rateLimited };
}
