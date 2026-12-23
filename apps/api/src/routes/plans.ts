import type { FastifyInstance } from "fastify";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { auditLogs, getDb, models, notifications, payments, plans, subscriptions } from "@pro/database";
import { ApiError, env, formatMoney } from "@pro/shared";
import { requireUser } from "../lib/auth.js";
import { getDailyAllowanceLimit, getDailyFreeQuota, getDailyQuotaTimezone, getConfiguredFreeModels } from "../lib/daily-entitlement.js";
import { getUsdToInrRate } from "../lib/pricing.js";
import { isUsdCheckoutSupported } from "../lib/razorpay-capability.js";
import {
  createProCheckoutOrder,
  getActiveSubscriptionState,
  getProFairUseConfig,
} from "../lib/subscription.js";
import { eventHub } from "../lib/events.js";
import {
  cancelAbandonedPaymentRecord,
  reconcilePaymentRecord,
  reconcilePendingPaymentsForUser,
  verifyCheckoutAndReconcile,
} from "../lib/razorpay-reconciler.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Public plan catalogue + subscription lifecycle endpoints (§23, §46).
 */
export async function planRoutes(app: FastifyInstance) {
  app.get("/plans", async () => {
    const db = await getDb();
    const [rows, proCfg, dailyAllowanceTokens, dailyQuotaTimezone, configuredFreeModels, usdRate, usdCheckoutSupported] = await Promise.all([
      db.select().from(plans).where(eq(plans.active, true)).orderBy(plans.sortOrder),
      getProFairUseConfig(),
      getDailyAllowanceLimit(),
      getDailyQuotaTimezone(),
      getConfiguredFreeModels(),
      getUsdToInrRate(),
      isUsdCheckoutSupported(),
    ]);

    const allSlugs = Array.from(
      new Set([
        ...configuredFreeModels,
        ...proCfg.textComboModels,
        ...proCfg.textCombo4Models,
        ...proCfg.textCombo10Models,
        ...rows.flatMap((r) => (Array.isArray(r.eligibleModels) ? r.eligibleModels.filter((m) => m !== "*") : [])),
      ]),
    );
    const catalogRows =
      allSlugs.length > 0
        ? await db
          .select({ slug: models.slug, name: models.name, status: models.status, description: models.description })
          .from(models)
          .where(inArray(models.slug, allSlugs))
        : [];
    const modelDetailsMap = new Map(catalogRows.map((m) => [m.slug.toLowerCase(), m]));

    const resolveModels = (slugs: string[]) =>
      slugs.map((slug) => {
        if (slug === "*") return { slug: "*", name: "All Active Catalog Models", status: "active" };
        const hit = modelDetailsMap.get(slug.toLowerCase());
        return {
          slug,
          name: hit?.name ?? slug,
          status: hit?.status ?? "active",
        };
      });

    return {
      usdCheckoutSupported,
      config: {
        dailyAllowanceTokens,
        dailyQuotaTimezone,
        freeEligibleModels: configuredFreeModels,
        freeEligibleModelDetails: resolveModels(configuredFreeModels),
        textComboAllowancePaise: proCfg.textComboAllowancePaise,
        textComboModels: proCfg.textComboModels,
        textComboModelDetails: resolveModels(proCfg.textComboModels),
        textCombo4AllowancePaise: proCfg.textCombo4AllowancePaise,
        textCombo4Models: proCfg.textCombo4Models,
        textCombo4ModelDetails: resolveModels(proCfg.textCombo4Models),
        textCombo10AllowancePaise: proCfg.textCombo10AllowancePaise,
        textCombo10Models: proCfg.textCombo10Models,
        textCombo10ModelDetails: resolveModels(proCfg.textCombo10Models),
        usdToInrRate: usdRate,
        usdCheckoutSupported,
        fairUsePolicy: proCfg.fairUse,
      },
      items: rows.map((p) => {
        const isFree = p.slug === "free";
        const comboCfg: Record<string, { allowancePaise: number; models: string[] }> = {
          "ai-text-combo": { allowancePaise: proCfg.textComboAllowancePaise, models: proCfg.textComboModels },
          "text-combo-4": { allowancePaise: proCfg.textCombo4AllowancePaise, models: proCfg.textCombo4Models },
          "text-combo-10": { allowancePaise: proCfg.textCombo10AllowancePaise, models: proCfg.textCombo10Models },
          "text-combo-4-annual": {
            allowancePaise: proCfg.textCombo4AllowancePaise * 12,
            models: proCfg.textCombo4Models,
          },
          "text-combo-10-annual": {
            allowancePaise: proCfg.textCombo10AllowancePaise * 12,
            models: proCfg.textCombo10Models,
          },
        };
        const combo = comboCfg[p.slug];
        const allowancePaise = combo ? combo.allowancePaise : Number(p.monthlyAllowancePaise ?? 0);
        const eligibleModels = isFree
          ? configuredFreeModels
          : combo
            ? combo.models
            : (p.eligibleModels ?? []);
        const usdCents = p.pricePaise > 0 ? Math.max(100, Math.ceil(p.pricePaise / usdRate)) : 0;
        const isAnnual = (p.durationDays ?? 30) >= 365;
        return {
          id: p.id,
          slug: p.slug,
          name: p.name,
          tagline: p.tagline,
          pricePaise: p.pricePaise,
          priceFormatted: p.isCustom ? "Custom" : formatMoney(p.pricePaise),
          priceUsdCents: usdCents,
          currency: p.currency,
          period: p.period,
          durationDays: p.durationDays ?? 30,
          isAnnual,
          monthlyAllowancePaise: allowancePaise,
          monthlyAllowanceFormatted: allowancePaise > 0 ? formatMoney(allowancePaise) : null,
          monthlyTokenLimit: p.monthlyTokenLimit ?? null,
          isCustom: Boolean(p.isCustom),
          billingMode: p.billingMode,
          version: p.version ?? 1,
          isRecurring: false,
          freeRpm: p.freeRpm,
          freeRph: p.freeRph,
          freeRpd: p.freeRpd,
          concurrency: p.concurrency,
          queuePriority: p.queuePriority,
          features: p.features,
          eligibleModels,
          eligibleModelDetails: resolveModels(eligibleModels),
          fairUsePolicy: p.fairUsePolicy ?? {},
          sortOrder: p.sortOrder,
        };
      }),
    };
  });

  app.get("/plans/:slug", async (request) => {
    const { slug } = request.params as { slug: string };
    const db = await getDb();
    const [p] = await db.select().from(plans).where(eq(plans.slug, slug.trim().toLowerCase()));
    if (!p) throw new ApiError("not_found", `Plan '${slug}' not found.`);
    return { plan: p };
  });

  app.get("/subscriptions/me", async (request) => {
    const user = await requireUser(request);
    await reconcilePendingPaymentsForUser(user.id);
    const db = await getDb();
    const [subState, dailyFree, proCfg, usdCheckoutSupported, recentSubPayments] = await Promise.all([
      getActiveSubscriptionState(user.id),
      getDailyFreeQuota(user.id),
      getProFairUseConfig(),
      isUsdCheckoutSupported(),
      db
        .select()
        .from(payments)
        .where(and(eq(payments.userId, user.id), eq(payments.purchaseType, "subscription")))
        .orderBy(desc(payments.createdAt))
        .limit(10),
    ]);
    const latestPending = recentSubPayments.find(
      (p) => (p.status === "created" || p.status === "authorized") && !p.creditedAt,
    );
    const latestFailed = !latestPending && recentSubPayments[0]?.status === "failed" ? recentSubPayments[0] : null;
    const formatSubPayment = (p: typeof payments.$inferSelect) => {
      const meta = (p.metadata ?? {}) as { planSlug?: string };
      return {
        paymentId: p.id,
        invoice: p.invoiceNumber,
        planSlug: meta.planSlug ?? null,
        amountPaise: p.amountPaise,
        amountFormatted: formatMoney(p.amountPaise, p.currency === "USD" ? "USD" : "INR"),
        currency: p.currency,
        gatewayOrderId: p.gatewayOrderId,
        gatewayPaymentId: p.gatewayPaymentId,
        status: p.status,
        state:
          p.status === "captured" || p.creditedAt
            ? "fulfilled"
            : p.needsReview
              ? "needs_review"
              : p.status === "failed"
                ? "failed"
                : p.status === "refunded"
                  ? "refunded"
                  : "confirming",
        needsReview: p.needsReview,
        reviewReason: p.reviewReason,
        failureReason: p.failureReason,
        createdAt: p.createdAt.toISOString(),
      };
    };

    return {
      usdCheckoutSupported,
      subscription: subState,
      allowance: subState.allowance,
      dailyFreeQuota: dailyFree,
      pendingPayment: latestPending ? formatSubPayment(latestPending) : latestFailed ? formatSubPayment(latestFailed) : null,
      recentPayments: recentSubPayments.map(formatSubPayment),
      comboConfig: {
        allowancePaise: proCfg.textComboAllowancePaise,
        eligibleModels: proCfg.textComboModels,
        fairUsePolicy: proCfg.fairUse,
      },
    };
  });

  /** Explicitly update opt-in user preferences: wallet overage consent & auto-renewal. */
  app.patch("/subscriptions/me/preferences", async (request) => {
    const user = await requireUser(request);
    const body = z
      .object({
        allowWalletOverage: z.boolean().optional(),
        autoRenew: z.boolean().optional(),
      })
      .parse(request.body ?? {});

    const db = await getDb();
    const rows = await db
      .select()
      .from(subscriptions)
      .where(and(eq(subscriptions.userId, user.id), eq(subscriptions.status, "active")))
      .orderBy(desc(subscriptions.createdAt))
      .limit(1);
    const sub = rows[0];
    if (!sub) {
      throw new ApiError("not_found", "No active subscription found to update preferences.");
    }

    const patch: Record<string, unknown> = {};
    if (body.allowWalletOverage !== undefined) patch.allowWalletOverage = body.allowWalletOverage;
    if (body.autoRenew !== undefined) patch.autoRenew = body.autoRenew;
    if (Object.keys(patch).length > 0) {
      await db.update(subscriptions).set(patch).where(eq(subscriptions.id, sub.id));
      await db.insert(auditLogs).values({
        actorUserId: user.id,
        action: "subscription.preferences.update",
        targetType: "subscription",
        targetId: sub.id,
        metadata: patch,
      });
    }

    const updated = await getActiveSubscriptionState(user.id);
    return { ok: true, subscription: updated };
  });

  app.post("/subscriptions/checkout", async (request, reply) => {
    const user = await requireUser(request);
    const body = z
      .object({
        planSlug: z.string().default("text-combo-4"),
        currency: z.enum(["INR", "USD"]).optional(),
        couponCode: z.string().max(48).optional(),
        autoRenew: z.boolean().optional(),
        allowWalletOverage: z.boolean().optional(),
        idempotencyKey: z.string().min(8).max(128).optional(),
      })
      .parse(request.body ?? {});

    const order = await createProCheckoutOrder({
      userId: user.id,
      planSlug: body.planSlug,
      currency: body.currency ?? "INR",
      couponCode: body.couponCode,
      autoRenew: body.autoRenew,
      allowWalletOverage: body.allowWalletOverage,
      idempotencyKey: body.idempotencyKey,
    });
    return reply.send(order);
  });

  app.post("/subscriptions/verify", async (request, reply) => {
    const user = await requireUser(request);
    const body = z
      .object({
        paymentId: z.string().uuid(),
        razorpayPaymentId: z.string().min(4),
        razorpayOrderId: z.string().min(4),
        razorpaySignature: z.string().min(10),
      })
      .parse(request.body);

    const res = await verifyCheckoutAndReconcile({
      userId: user.id,
      paymentId: body.paymentId,
      expectedPurchaseType: "subscription",
      razorpayPaymentId: body.razorpayPaymentId,
      razorpayOrderId: body.razorpayOrderId,
      razorpaySignature: body.razorpaySignature,
    });

    if (res.state === "failed") {
      throw new ApiError("provider_error", res.failureReason || "Razorpay reported subscription payment failed.");
    }

    const subState = await getActiveSubscriptionState(user.id);
    if (res.state === "confirming") {
      return reply.send({
        success: true,
        confirming: true,
        state: "confirming",
        status: res.status,
        paymentId: res.paymentId,
        subscription: subState,
      });
    }

    return reply.send({
      success: true,
      confirming: false,
      state: res.state,
      status: res.state === "already_fulfilled" ? "already_activated" : "activated",
      subscriptionId: subState.subscriptionId,
      planSlug: res.planSlug ?? subState.planSlug,
      expiresAt: res.expiresAt ?? subState.expiresAt,
      subscription: subState,
    });
  });

  app.post("/subscriptions/payments/:id/sync", async (request) => {
    const user = await requireUser(request);
    const { id } = request.params as { id: string };
    if (!UUID_RE.test(id)) throw new ApiError("not_found", "Subscription payment not found.");
    const db = await getDb();
    const [payment] = await db.select().from(payments).where(eq(payments.id, id));
    if (!payment || payment.userId !== user.id) {
      throw new ApiError("not_found", "Subscription payment not found.");
    }
    const res = await reconcilePaymentRecord(payment, { checkRefunds: true });
    const subState = await getActiveSubscriptionState(user.id);
    return {
      ...res,
      ok: true,
      subscription: subState,
      paymentId: payment.id,
    };
  });

  app.post("/subscriptions/payments/:id/cancel", async (request) => {
    const user = await requireUser(request);
    const { id } = request.params as { id: string };
    if (!UUID_RE.test(id)) throw new ApiError("not_found", "Subscription payment not found.");
    const db = await getDb();
    const [payment] = await db.select().from(payments).where(eq(payments.id, id));
    if (!payment || payment.userId !== user.id) {
      throw new ApiError("not_found", "Subscription payment not found.");
    }
    const { cancelled, result } = await cancelAbandonedPaymentRecord(payment);
    const subState = await getActiveSubscriptionState(user.id);
    return {
      ...result,
      ok: true,
      cancelled,
      subscription: subState,
      paymentId: payment.id,
    };
  });

  app.post("/subscriptions/cancel", async (request, reply) => {
    const user = await requireUser(request);
    const body = z
      .object({
        immediate: z.boolean().optional(),
      })
      .parse(request.body ?? {});

    const db = await getDb();
    const rows = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.userId, user.id))
      .orderBy(desc(subscriptions.createdAt));

    const current = rows[0];
    if (!current || current.status !== "active") {
      throw new ApiError("not_found", "No active subscription found to cancel.");
    }

    const now = new Date();
    await db
      .update(subscriptions)
      .set({
        cancelAtPeriodEnd: true,
        autoRenew: false,
        cancelledAt: now,
        ...(body.immediate ? { status: "cancelled", lifecycleStatus: "canceled", expiresAt: now } : {}),
      })
      .where(eq(subscriptions.id, current.id));

    eventHub.publish(user.id, "subscription.cancelled", {
      subscriptionId: current.id,
      immediate: Boolean(body.immediate),
      expiresAt: body.immediate ? now.toISOString() : current.expiresAt?.toISOString() ?? null,
    });

    return reply.send({
      success: true,
      status: body.immediate ? "cancelled" : "cancel_scheduled",
      cancelAtPeriodEnd: true,
      expiresAt: body.immediate ? now.toISOString() : current.expiresAt?.toISOString() ?? null,
    });
  });

  /** Business custom tier inquiry intake (logged to audit_logs & admin notice). */
  app.post("/subscriptions/business-inquiry", async (request, reply) => {
    const body = z
      .object({
        name: z.string().min(2).max(80),
        email: z.string().email().max(254),
        company: z.string().max(120).optional().default(""),
        monthlyBudgetInr: z.number().int().min(1000).optional(),
        expectedMonthlyBudget: z.string().max(120).optional(),
        useCase: z.string().max(1000).optional(),
        notes: z.string().max(1000).optional(),
      })
      .parse(request.body ?? {});

    const db = await getDb();
    await db.insert(auditLogs).values({
      action: "business.inquiry.created",
      targetType: "plan",
      targetId: "business",
      metadata: body as Record<string, unknown>,
      ip: request.ip,
    });

    return reply.status(201).send({
      ok: true,
      message: "Business inquiry received. Our infrastructure team will respond with a tailored SLA and invoice plan.",
    });
  });
}
