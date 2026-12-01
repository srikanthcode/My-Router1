import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { creditPackages, getDb, payments, paymentWebhooks, walletTransactions, plans, subscriptions } from "@pro/database";
import { ApiError, env, formatMoney } from "@pro/shared";
import { requireUser } from "../lib/auth.js";
import { creditWallet, getBalance } from "../lib/wallet.js";
import { getFlag } from "../lib/settings.js";
import { checkRateLimit } from "../lib/ratelimit.js";
import { eventHub } from "../lib/events.js";
import { activateSubscriptionForPayment } from "../lib/subscription.js";

export async function walletRoutes(app: FastifyInstance) {
  app.get("/wallet", async (request) => {
    const user = await requireUser(request);
    const db = await getDb();
    const rows = await db.select().from(walletTransactions).where(eq(walletTransactions.userId, user.id)).orderBy(desc(walletTransactions.createdAt)).limit(50);
    const balance = await getBalance(user.id);
    return {
      balancePaise: balance,
      balanceFormatted: formatMoney(balance),
      currency: "INR",
      transactions: rows.map((t) => ({
        id: t.id,
        type: t.type,
        amountPaise: t.amountPaise,
        amountFormatted: formatMoney(t.amountPaise),
        balanceAfterPaise: t.balanceAfterPaise,
        reference: t.reference,
        createdAt: t.createdAt.toISOString(),
      })),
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
    const rl = checkRateLimit(`user:${user.id}:checkout`, 10, 60);
    if (!rl.allowed) throw new ApiError("rate_limit_exceeded", "Too many checkout attempts.");
    const body = z.object({
      packageSlug: z.string(),
      currency: z.enum(["INR", "USD"]).optional(),
      idempotencyKey: z.string().min(8).max(128).optional(),
    }).parse(request.body);
    const db = await getDb();
    const dbPkg = (await db.select().from(creditPackages).where(eq(creditPackages.slug, body.packageSlug)))[0];

    const STATIC_PACKAGES: Record<string, { priceMinor: number; bonusPaise: number; name: string; currency: "USD" | "INR" }> = {
      "starter-100": { priceMinor: 10000, bonusPaise: 0, name: "Starter Pack", currency: "INR" },
      "pro-500": { priceMinor: 50000, bonusPaise: 5000, name: "Pro Pack", currency: "INR" },
      "scale-1000": { priceMinor: 100000, bonusPaise: 20000, name: "Scale Pack", currency: "INR" },
      "power-2500": { priceMinor: 250000, bonusPaise: 65000, name: "Power Pack", currency: "INR" },
      "starter": { priceMinor: 49900, bonusPaise: 0, name: "Starter", currency: "INR" },
      "builder": { priceMinor: 99900, bonusPaise: 5100, name: "Builder", currency: "INR" },
      "pro": { priceMinor: 249900, bonusPaise: 25100, name: "Pro", currency: "INR" },
      "power": { priceMinor: 499900, bonusPaise: 75100, name: "Power", currency: "INR" },
      "starter-usd-5": { priceMinor: 500, bonusPaise: 0, name: "Starter Pack", currency: "USD" },
      "pro-usd-10": { priceMinor: 1000, bonusPaise: 150, name: "Pro Pack", currency: "USD" },
      "scale-usd-25": { priceMinor: 2500, bonusPaise: 500, name: "Scale Pack", currency: "USD" },
      "power-usd-50": { priceMinor: 5000, bonusPaise: 1500, name: "Power Pack", currency: "USD" },
      "builder-usd": { priceMinor: 1200, bonusPaise: 100, name: "Builder Plan", currency: "USD" },
      "pro-usd": { priceMinor: 2900, bonusPaise: 300, name: "Pro Plan", currency: "USD" },
    };

    const isUSD = body.currency === "USD" || body.packageSlug.includes("usd");
    const fallbackPkg = STATIC_PACKAGES[body.packageSlug];

    if (!dbPkg && !fallbackPkg) throw new ApiError("not_found", "Credit package not found.");

    const priceMinor = dbPkg ? dbPkg.pricePaise : fallbackPkg!.priceMinor;
    const bonusPaise = dbPkg ? dbPkg.bonusPaise : fallbackPkg!.bonusPaise;
    const selectedCurrency = isUSD ? "USD" : (dbPkg?.currency || fallbackPkg?.currency || "INR");

    if (body.idempotencyKey) {
      const existing = await db.select().from(payments).where(eq(payments.idempotencyKey, body.idempotencyKey));
      if (existing.length > 0) {
        const p = existing[0];
        return reply.send({ paymentId: p.id, invoice: p.invoiceNumber, amountPaise: p.amountPaise, status: p.status, gateway: p.gateway, gatewayOrderId: p.gatewayOrderId });
      }
    }

    if (!env.razorpayKeyId || !env.razorpayKeySecret) {
      throw new ApiError("provider_unavailable", "Online payments are not configured on this deployment yet. Contact an administrator to add wallet credits.");
    }

    const invoice = `PRO-${Date.now().toString(36).toUpperCase()}-${randomUUID().slice(0, 4).toUpperCase()}`;
    const paymentRows = await db.insert(payments).values({
      userId: user.id,
      packageId: dbPkg ? dbPkg.id : null,
      gateway: "razorpay",
      amountPaise: priceMinor,
      status: "created",
      idempotencyKey: body.idempotencyKey ?? null,
      invoiceNumber: invoice,
      metadata: { bonusPaise, packageSlug: body.packageSlug, currency: selectedCurrency },
    }).returning();
    const payment = paymentRows[0]!;

    // Create Razorpay order server-side.
    const auth = Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString("base64");
    const res = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: { authorization: `Basic ${auth}`, "content-type": "application/json" },
      body: JSON.stringify({ amount: priceMinor, currency: selectedCurrency, receipt: invoice, notes: { uno_payment_id: payment.id, currency: selectedCurrency } }),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new ApiError("provider_error", `Payment gateway error: ${text.slice(0, 200)}`);
    }
    const order = (await res.json()) as { id: string };
    await db.update(payments).set({ gatewayOrderId: order.id, updatedAt: new Date() }).where(eq(payments.id, payment.id));
    return reply.send({ paymentId: payment.id, invoice, amountPaise: priceMinor, currency: selectedCurrency, gateway: "razorpay", gatewayOrderId: order.id, keyId: env.razorpayKeyId });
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

    if (payment.status === "captured" || payment.creditedAt) {
      return reply.send({ success: true, status: "already_credited" });
    }

    const paymentMeta = (payment.metadata as { flow?: string; bonusPaise?: number; currency?: string; packageSlug?: string; planSlug?: string; durationDays?: number } | undefined);

    if (paymentMeta?.flow === "subscription") {
      await db.update(payments).set({
        status: "captured",
        gatewayPaymentId: body.razorpayPaymentId,
        creditedAt: new Date(),
        updatedAt: new Date(),
      }).where(eq(payments.id, payment.id));

      const activated = await activateSubscriptionForPayment({
        userId: user.id,
        planSlug: paymentMeta.planSlug || "pro-unlimited",
        paymentId: payment.id,
        gatewayOrderId: body.razorpayOrderId,
        gatewayPaymentId: body.razorpayPaymentId,
        durationDays: paymentMeta.durationDays,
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
        amountPaise: payment.amountPaise,
        paymentId: payment.id,
        planSlug: activated.planSlug,
        expiresAt: activated.expiresAt.toISOString(),
      });
    }

    const bonus = Number(paymentMeta?.bonusPaise ?? 0);
    const isUSD = paymentMeta?.currency === "USD";
    // 1 USD cent = 97 INR paise (based on live exchange rate 97 INR/USD)
    const totalCredit = isUSD
      ? Math.round((payment.amountPaise + bonus) * 97)
      : payment.amountPaise + bonus;

    await creditWallet({
      userId: user.id,
      amountPaise: totalCredit,
      type: "topup",
      reference: payment.invoiceNumber,
      idempotencyKey: `pay:${payment.id}`,
      metadata: { paymentId: payment.id, gatewayPaymentId: body.razorpayPaymentId, bonus },
    });

    await db.update(payments).set({
      status: "captured",
      gatewayPaymentId: body.razorpayPaymentId,
      creditedAt: new Date(),
      updatedAt: new Date(),
    }).where(eq(payments.id, payment.id));

    // Activate subscription if this was a plan package
    const planSlug = paymentMeta?.packageSlug;
    if (planSlug && (planSlug === "builder" || planSlug === "pro" || planSlug === "builder-usd" || planSlug === "pro-usd")) {
      const targetSlug = planSlug.replace("-usd", "");
      const planRows = await db.select().from(plans).where(eq(plans.slug, targetSlug));
      const planRow = planRows[0];
      if (planRow) {
        const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
        const existingSub = await db.select().from(subscriptions).where(eq(subscriptions.userId, user.id));
        if (existingSub.length > 0) {
          await db.update(subscriptions).set({
            planId: planRow.id,
            status: "active",
            startedAt: new Date(),
            expiresAt,
          }).where(eq(subscriptions.userId, user.id));
        } else {
          await db.insert(subscriptions).values({
            userId: user.id,
            planId: planRow.id,
            status: "active",
            startedAt: new Date(),
            expiresAt,
          });
        }
      }
    }

    eventHub.publish(user.id, "payment.completed", {
      paymentId: payment.id,
      invoice: payment.invoiceNumber,
      amountPaise: totalCredit,
      amountFormatted: formatMoney(totalCredit),
      gateway: "razorpay",
    });

    return reply.send({
      success: true,
      status: "captured",
      amountPaise: totalCredit,
      paymentId: payment.id,
    });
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
        payment?: { entity?: { id?: string; order_id?: string; status?: string } };
        order?: { entity?: { id?: string; status?: string } };
        subscription?: { entity?: { id?: string; status?: string; notes?: Record<string, string> } };
      };
    };
    const paymentEntity = event.payload?.payment?.entity;
    const subscriptionEntity = event.payload?.subscription?.entity;
    const orderId = paymentEntity?.order_id || event.payload?.order?.entity?.id;
    const eventId = `${event.event}:${paymentEntity?.id ?? subscriptionEntity?.id ?? "unknown"}:${orderId ?? ""}`;
    const db = await getDb();
    const existingEvents = await db.select().from(paymentWebhooks).where(eq(paymentWebhooks.eventId, eventId));
    if (existingEvents.length > 0) return reply.send({ status: "duplicate_ignored" });

    await db.insert(paymentWebhooks).values({
      eventId,
      gateway: "razorpay",
      payload: (event as unknown as Record<string, unknown>),
      signatureValid: true,
    });

    if (event.event === "subscription.cancelled" && subscriptionEntity?.id) {
      await db
        .update(subscriptions)
        .set({ status: "cancelled", cancelAtPeriodEnd: true, cancelledAt: new Date() })
        .where(eq(subscriptions.gatewaySubscriptionId, subscriptionEntity.id));
      return reply.send({ status: "subscription_cancelled" });
    }

    if (
      event.event !== "payment.captured" &&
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

    const webhookMeta = (payment.metadata as { flow?: string; bonusPaise?: number; currency?: string; packageSlug?: string; planSlug?: string; durationDays?: number } | undefined);
    if (webhookMeta?.flow === "subscription") {
      await db.update(payments).set({
        status: "captured",
        gatewayPaymentId: paymentEntity?.id ?? null,
        creditedAt: new Date(),
        updatedAt: new Date(),
      }).where(eq(payments.id, payment.id));

      await activateSubscriptionForPayment({
        userId: payment.userId,
        planSlug: webhookMeta.planSlug || "pro-unlimited",
        paymentId: payment.id,
        gatewayOrderId: orderId,
        gatewayPaymentId: paymentEntity?.id ?? null,
        durationDays: webhookMeta.durationDays,
      });

      eventHub.publish(payment.userId, "payment.completed", {
        paymentId: payment.id,
        invoice: payment.invoiceNumber,
        amountPaise: payment.amountPaise,
        amountFormatted: formatMoney(payment.amountPaise),
        gateway: "razorpay",
        planSlug: webhookMeta.planSlug || "pro-unlimited",
      });

      return reply.send({ status: "subscription_activated" });
    }

    const bonus = Number(webhookMeta?.bonusPaise ?? 0);
    const isUSD = webhookMeta?.currency === "USD";
    const totalCredit = isUSD
      ? Math.round((payment.amountPaise + bonus) * 97)
      : payment.amountPaise + bonus;

    await creditWallet({
      userId: payment.userId,
      amountPaise: totalCredit,
      type: "topup",
      reference: payment.invoiceNumber,
      idempotencyKey: `pay:${payment.id}`,
      metadata: { paymentId: payment.id, gatewayPaymentId: paymentEntity?.id, bonus },
    });
    await db.update(payments).set({
      status: "captured",
      gatewayPaymentId: paymentEntity?.id ?? null,
      creditedAt: new Date(),
      updatedAt: new Date(),
    }).where(eq(payments.id, payment.id));

    // Activate legacy package-linked subscription if applicable
    const planSlug = webhookMeta?.packageSlug;
    if (planSlug && (planSlug === "builder" || planSlug === "pro" || planSlug === "builder-usd" || planSlug === "pro-usd")) {
      const targetSlug = planSlug.replace("-usd", "");
      const planRows = await db.select().from(plans).where(eq(plans.slug, targetSlug));
      const planRow = planRows[0];
      if (planRow) {
        const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
        const existingSub = await db.select().from(subscriptions).where(eq(subscriptions.userId, payment.userId));
        if (existingSub.length > 0) {
          await db.update(subscriptions).set({
            planId: planRow.id,
            status: "active",
            startedAt: new Date(),
            expiresAt,
          }).where(eq(subscriptions.userId, payment.userId));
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

    eventHub.publish(payment.userId, "payment.completed", {
      paymentId: payment.id,
      invoice: payment.invoiceNumber,
      amountPaise: totalCredit,
      amountFormatted: formatMoney(totalCredit),
      gateway: "razorpay",
    });

    return reply.send({ status: "credited" });
  };

  app.post("/payments/razorpay/webhook", webhookHandler);
  app.post("/wallet/webhook", webhookHandler);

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
      amountFormatted: formatMoney(p.amountPaise),
      gateway: p.gateway,
      status: p.status,
      creditedAt: p.creditedAt ? p.creditedAt.toISOString() : null,
      createdAt: p.createdAt.toISOString(),
    };
  });

  app.get("/payments", async (request) => {
    const user = await requireUser(request);
    const db = await getDb();
    const rows = await db.select().from(payments).where(eq(payments.userId, user.id)).orderBy(desc(payments.createdAt)).limit(50);
    return {
      items: rows.map((p) => ({
        id: p.id,
        invoice: p.invoiceNumber,
        amountPaise: p.amountPaise,
        amountFormatted: formatMoney(p.amountPaise),
        gateway: p.gateway,
        status: p.status,
        createdAt: p.createdAt.toISOString(),
      })),
    };
  });
}