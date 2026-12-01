import type { FastifyInstance } from "fastify";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, payments, plans, subscriptions } from "@pro/database";
import { ApiError, env, formatMoney } from "@pro/shared";
import { requireUser } from "../lib/auth.js";
import { getDailyFreeQuota } from "../lib/daily-entitlement.js";
import {
  activateSubscriptionForPayment,
  createProCheckoutOrder,
  getActiveSubscriptionState,
  verifyRazorpaySignature,
} from "../lib/subscription.js";
import { eventHub } from "../lib/events.js";

/**
 * Public plan catalogue + subscription lifecycle endpoints (§23, §46).
 */
export async function planRoutes(app: FastifyInstance) {
  app.get("/plans", async () => {
    const db = await getDb();
    const rows = await db.select().from(plans).where(eq(plans.active, true)).orderBy(plans.sortOrder);
    return {
      items: rows.map((p) => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        tagline: p.tagline,
        pricePaise: p.pricePaise,
        priceFormatted: formatMoney(p.pricePaise),
        currency: p.currency,
        period: p.period,
        freeRpm: p.freeRpm,
        freeRph: p.freeRph,
        freeRpd: p.freeRpd,
        concurrency: p.concurrency,
        queuePriority: p.queuePriority,
        features: p.features,
        eligibleModels: p.eligibleModels ?? [],
        fairUsePolicy: p.fairUsePolicy ?? {},
        sortOrder: p.sortOrder,
      })),
    };
  });

  app.get("/subscriptions/me", async (request) => {
    const user = await requireUser(request);
    const [subState, dailyFree] = await Promise.all([
      getActiveSubscriptionState(user.id),
      getDailyFreeQuota(user.id),
    ]);
    return {
      subscription: subState,
      dailyFreeQuota: dailyFree,
    };
  });

  app.post("/subscriptions/checkout", async (request, reply) => {
    const user = await requireUser(request);
    const body = z
      .object({
        planSlug: z.string().default("pro-unlimited"),
        currency: z.enum(["INR", "USD"]).optional(),
        idempotencyKey: z.string().min(8).max(128).optional(),
      })
      .parse(request.body ?? {});

    const order = await createProCheckoutOrder({
      userId: user.id,
      planSlug: body.planSlug,
      currency: body.currency ?? "INR",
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

    const secret = env.razorpayKeySecret;
    if (!secret) {
      throw new ApiError("provider_unavailable", "Razorpay verification is not configured.");
    }

    const valid = verifyRazorpaySignature({
      orderId: body.razorpayOrderId,
      paymentId: body.razorpayPaymentId,
      signature: body.razorpaySignature,
      secret,
    });
    if (!valid) {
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
      throw new ApiError("forbidden", "Order ID mismatch for payment record.");
    }

    const meta = (payment.metadata as { planSlug?: string; durationDays?: number } | undefined) ?? {};
    const planSlug = meta.planSlug || "pro-unlimited";

    if (payment.status === "captured") {
      const subState = await getActiveSubscriptionState(user.id);
      return reply.send({ success: true, status: "already_activated", subscription: subState });
    }

    await db
      .update(payments)
      .set({
        status: "captured",
        gatewayPaymentId: body.razorpayPaymentId,
        creditedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(payments.id, payment.id));

    const activated = await activateSubscriptionForPayment({
      userId: user.id,
      planSlug,
      paymentId: payment.id,
      gatewayOrderId: body.razorpayOrderId,
      gatewayPaymentId: body.razorpayPaymentId,
      durationDays: meta.durationDays,
    });

    eventHub.publish(user.id, "payment.completed", {
      paymentId: payment.id,
      invoice: payment.invoiceNumber,
      amountPaise: payment.amountPaise,
      amountFormatted: formatMoney(payment.amountPaise),
      gateway: "razorpay",
      planSlug: activated.planSlug,
    });

    return reply.send({
      success: true,
      status: "activated",
      subscriptionId: activated.subscriptionId,
      planSlug: activated.planSlug,
      expiresAt: activated.expiresAt.toISOString(),
    });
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
        cancelledAt: now,
        ...(body.immediate ? { status: "cancelled", expiresAt: now } : {}),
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
}
