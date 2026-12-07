import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { createHmac } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";

const TEST_DB = ".data/razorpay-webhook-free-test-db";
process.env.DATABASE_DIR = TEST_DB;
process.env.DATABASE_URL = "";
process.env.AUTH_SECRET = "razorpay-webhook-free-secret-min-32-chars";
process.env.ENCRYPTION_KEY = "abcdef1234567890abcdef1234567890";
process.env.RAZORPAY_KEY_ID = "rzp_test_nowebhook_key";
process.env.RAZORPAY_KEY_SECRET = "rzp_test_nowebhook_secret_12345";
// Explicitly unset webhook secret — zero webhooks required
process.env.RAZORPAY_WEBHOOK_SECRET = "";
process.env.RAZORPAY_CAPTURE_MODE = "auto";

let app: FastifyInstance;
let userCookie = "";
let userId = "";
let otherUserCookie = "";

describe("Webhook-Free Razorpay Checkout, Reconciliation, Atomicity & Scheduler", () => {
  beforeAll(async () => {
    fs.rmSync(path.resolve(TEST_DB), { recursive: true, force: true });
    const dbPkg = await import("@pro/database");
    await dbPkg.runMigrations();
    await dbPkg.seedDatabase(true);
    const { buildApp } = await import("../apps/api/src/app.js");
    app = await buildApp();
    await app.ready();

    const r1 = await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: { email: "rzpfreeuser1@gmail.com", password: "Password123!", name: "Free Flow User" },
    });
    expect(r1.statusCode).toBe(201);
    userCookie = r1.headers["set-cookie"]!.toString().split(";")[0]!;
    userId = r1.json().user.id;

    const r2 = await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: { email: "rzpfreeother2@gmail.com", password: "Password123!", name: "Other User" },
    });
    expect(r2.statusCode).toBe(201);
    otherUserCookie = r2.headers["set-cookie"]!.toString().split(";")[0]!;
  });

  afterAll(async () => {
    await app?.close();
    const dbPkg = await import("@pro/database");
    await dbPkg.closeDb();
    fs.rmSync(path.resolve(TEST_DB), { recursive: true, force: true });
  });

  it("1. Creates ₹1 INR (100 paise) order cleanly, prevents double-clicks, and recovers ambiguous order creation timeout via receipt", async () => {
    let createOrderCalls = 0;
    let receiptLookupCalls = 0;
    const origFetch = globalThis.fetch;

    vi.stubGlobal("fetch", (async (url: string | URL, init?: RequestInit) => {
      const target = String(url);
      if (target === "https://api.razorpay.com/v1/orders" && init?.method === "POST") {
        createOrderCalls += 1;
        const body = JSON.parse(String(init.body));
        expect(body.amount).toBe(100);
        expect(body.currency).toBe("INR");
        expect(body.payment_capture).toBe(1);
        throw new Error("ETIMEDOUT simulated ambiguous Razorpay timeout");
      }
      if (target.startsWith("https://api.razorpay.com/v1/orders?receipt=")) {
        receiptLookupCalls += 1;
        const receipt = decodeURIComponent(target.split("receipt=")[1]!.split("&")[0]!);
        return new Response(
          JSON.stringify({
            items: receiptLookupCalls >= 2 ? [{ id: "order_1rs_timeout_recovered", receipt }] : [],
          }),
          { status: 200 },
        );
      }
      if (target === "https://api.razorpay.com/v1/orders/order_1rs_timeout_recovered/payments") {
        return new Response(
          JSON.stringify({
            items: [
              { id: "pay_1rs_verified", order_id: "order_1rs_timeout_recovered", status: "captured", amount: 100, currency: "INR" },
            ],
          }),
          { status: 200 },
        );
      }
      if (target.startsWith("https://api.razorpay.com/v1/payments/")) {
        return new Response(JSON.stringify({ error: { description: "Not found" } }), { status: 404 });
      }
      return origFetch(url, init);
    }) as typeof fetch);

    try {
      // Initial checkout call times out ambiguously -> persists purchase with idempotencyKey
      const coFail = await app.inject({
        method: "POST",
        url: "/wallet/checkout",
        headers: { cookie: userCookie },
        payload: { customAmountPaise: 100, currency: "INR", idempotencyKey: "ambig-1rs-retry-key" },
      });
      expect(coFail.statusCode).toBe(502);
      expect(createOrderCalls).toBe(1);

      // Retry with same idempotencyKey discovers the created order via receipt lookup WITHOUT creating a second Razorpay order
      const co1 = await app.inject({
        method: "POST",
        url: "/wallet/checkout",
        headers: { cookie: userCookie },
        payload: { customAmountPaise: 100, currency: "INR", idempotencyKey: "ambig-1rs-retry-key" },
      });
      expect(co1.statusCode).toBe(200);
      expect(co1.json().gatewayOrderId).toBe("order_1rs_timeout_recovered");
      expect(createOrderCalls).toBe(1);

      const coDoubleClick = await app.inject({
        method: "POST",
        url: "/wallet/checkout",
        headers: { cookie: userCookie },
        payload: { customAmountPaise: 100, currency: "INR", idempotencyKey: "ambig-1rs-retry-key" },
      });
      expect(coDoubleClick.statusCode).toBe(200);
      expect(coDoubleClick.json().paymentId).toBe(co1.json().paymentId);
      expect(createOrderCalls).toBe(1);

      const sig = createHmac("sha256", process.env.RAZORPAY_KEY_SECRET!)
        .update("order_1rs_timeout_recovered|pay_1rs_verified")
        .digest("hex");

      // Cross-user ownership rejected
      const crossUserVerify = await app.inject({
        method: "POST",
        url: "/wallet/verify",
        headers: { cookie: otherUserCookie },
        payload: {
          paymentId: co1.json().paymentId,
          razorpayPaymentId: "pay_1rs_verified",
          razorpayOrderId: "order_1rs_timeout_recovered",
          razorpaySignature: sig,
        },
      });
      expect(crossUserVerify.statusCode).toBe(403);

      // Invalid signature rejected with zero wallet credit
      const badSigVerify = await app.inject({
        method: "POST",
        url: "/wallet/verify",
        headers: { cookie: userCookie },
        payload: {
          paymentId: co1.json().paymentId,
          razorpayPaymentId: "pay_1rs_verified",
          razorpayOrderId: "order_1rs_timeout_recovered",
          razorpaySignature: "0".repeat(64),
        },
      });
      expect(badSigVerify.statusCode).toBe(403);

      // Genuine user verify succeeds without any webhook secret
      const okVerify = await app.inject({
        method: "POST",
        url: "/wallet/verify",
        headers: { cookie: userCookie },
        payload: {
          paymentId: co1.json().paymentId,
          razorpayPaymentId: "pay_1rs_verified",
          razorpayOrderId: "order_1rs_timeout_recovered",
          razorpaySignature: sig,
        },
      });
      expect(okVerify.statusCode).toBe(200);
      expect(okVerify.json().confirming).toBe(false);
      expect(okVerify.json().balancePaise).toBe(100);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("2. Rejects amount mismatch and order mismatch, flagging for review without crediting", async () => {
    const origFetch = globalThis.fetch;
    let mockMode: "amount_mismatch" | "order_mismatch" = "amount_mismatch";

    vi.stubGlobal("fetch", (async (url: string | URL, init?: RequestInit) => {
      const target = String(url);
      if (target === "https://api.razorpay.com/v1/orders" && init?.method === "POST") {
        return new Response(JSON.stringify({ id: "order_mismatch_check_1" }), { status: 200 });
      }
      if (target === "https://api.razorpay.com/v1/orders/order_mismatch_check_1/payments") {
        if (mockMode === "amount_mismatch") {
          return new Response(
            JSON.stringify({
              items: [{ id: "pay_amt_bad", order_id: "order_mismatch_check_1", status: "captured", amount: 5000, currency: "INR" }],
            }),
            { status: 200 },
          );
        }
        return new Response(
          JSON.stringify({
            items: [{ id: "pay_ord_bad", order_id: "order_DIFFERENT_999", status: "captured", amount: 10000, currency: "INR" }],
          }),
          { status: 200 },
        );
      }
      if (target.startsWith("https://api.razorpay.com/v1/payments/")) {
        return new Response(JSON.stringify({ error: { description: "Not found" } }), { status: 404 });
      }
      return origFetch(url, init);
    }) as typeof fetch);

    try {
      const walletBefore = (await app.inject({ method: "GET", url: "/wallet", headers: { cookie: userCookie } })).json().balancePaise;
      const co = await app.inject({
        method: "POST",
        url: "/wallet/checkout",
        headers: { cookie: userCookie },
        payload: { customAmountPaise: 10000, currency: "INR", idempotencyKey: "mismatch-test-1" },
      });
      expect(co.statusCode).toBe(200);

      const sig = createHmac("sha256", process.env.RAZORPAY_KEY_SECRET!)
        .update("order_mismatch_check_1|pay_amt_bad")
        .digest("hex");

      const verifyBadAmt = await app.inject({
        method: "POST",
        url: "/wallet/verify",
        headers: { cookie: userCookie },
        payload: {
          paymentId: co.json().paymentId,
          razorpayPaymentId: "pay_amt_bad",
          razorpayOrderId: "order_mismatch_check_1",
          razorpaySignature: sig,
        },
      });
      expect(verifyBadAmt.statusCode).toBe(403);
      expect(verifyBadAmt.json().error.message).toContain("mismatch");

      mockMode = "order_mismatch";
      const syncBadOrder = await app.inject({
        method: "POST",
        url: `/wallet/payments/${co.json().paymentId}/sync`,
        headers: { cookie: userCookie },
      });
      expect(syncBadOrder.statusCode).toBe(200);
      expect(syncBadOrder.json().state).toBe("needs_review");

      const walletAfter = (await app.inject({ method: "GET", url: "/wallet", headers: { cookie: userCookie } })).json().balancePaise;
      expect(walletAfter).toBe(walletBefore);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("3. Handles authorized payments under manual vs auto capture and failed-then-captured + duplicate capture attempts on one order", async () => {
    const reconciler = await import("../apps/api/src/lib/razorpay-reconciler.js");
    const dbPkg = await import("@pro/database");
    const db = await dbPkg.getDb();

    let scenario: "manual_auth" | "manual_now_captured" | "failed_then_dup_captured" = "manual_auth";
    const origFetch = globalThis.fetch;

    vi.stubGlobal("fetch", (async (url: string | URL, init?: RequestInit) => {
      const target = String(url);
      if (target === "https://api.razorpay.com/v1/orders" && init?.method === "POST") {
        const body = JSON.parse(String(init.body));
        return new Response(JSON.stringify({ id: `ord_${body.receipt}` }), { status: 200 });
      }
      if (target.includes("/payments") && target.includes("/v1/orders/ord_")) {
        if (scenario === "manual_auth") {
          return new Response(
            JSON.stringify({
              items: [{ id: "pay_manual_auth_01", status: "authorized", amount: 200, currency: "INR" }],
            }),
            { status: 200 },
          );
        }
        if (scenario === "manual_now_captured") {
          return new Response(
            JSON.stringify({
              items: [{ id: "pay_manual_auth_01", status: "captured", amount: 200, currency: "INR" }],
            }),
            { status: 200 },
          );
        }
        return new Response(
          JSON.stringify({
            items: [
              { id: "pay_attempt_failed_1", status: "failed", amount: 300, currency: "INR", error_reason: "gateway_error", error_description: "Temp failure" },
              { id: "pay_attempt_cap_2", status: "captured", amount: 300, currency: "INR" },
              { id: "pay_attempt_cap_3_dup", status: "captured", amount: 300, currency: "INR" },
            ],
          }),
          { status: 200 },
        );
      }
      if (target.startsWith("https://api.razorpay.com/v1/payments/")) {
        return new Response(JSON.stringify({ error: { description: "Not found" } }), { status: 404 });
      }
      return origFetch(url, init);
    }) as typeof fetch);

    try {
      const bal0 = (await app.inject({ method: "GET", url: "/wallet", headers: { cookie: userCookie } })).json().balancePaise;

      // Manual mode leaves authorized payment in "confirming" (zero credit yet)
      const coManual = await app.inject({
        method: "POST",
        url: "/wallet/checkout",
        headers: { cookie: userCookie },
        payload: { customAmountPaise: 200, currency: "INR", idempotencyKey: "manual-capture-mode-1" },
      });
      const recAuth = await reconciler.reconcilePaymentRecord(coManual.json().paymentId, {
        captureMode: "manual",
        fetchImpl: globalThis.fetch,
      });
      expect(recAuth.state).toBe("confirming");
      expect(recAuth.status).toBe("authorized");
      expect((await app.inject({ method: "GET", url: "/wallet", headers: { cookie: userCookie } })).json().balancePaise).toBe(bal0);

      // Once merchant captures manually on Razorpay, reconciler fulfills once
      scenario = "manual_now_captured";
      const recCap = await reconciler.reconcilePaymentRecord(coManual.json().paymentId, {
        captureMode: "manual",
        fetchImpl: globalThis.fetch,
      });
      expect(recCap.state).toBe("fulfilled");
      expect((await app.inject({ method: "GET", url: "/wallet", headers: { cookie: userCookie } })).json().balancePaise).toBe(bal0 + 200);

      // Failed attempt + 2 distinct captured payments on same order -> fulfills ONCE (300 paise) & flags needsReview!
      scenario = "failed_then_dup_captured";
      const coMulti = await app.inject({
        method: "POST",
        url: "/wallet/checkout",
        headers: { cookie: userCookie },
        payload: { customAmountPaise: 300, currency: "INR", idempotencyKey: "failed-then-dup-cap-1" },
      });
      const syncMulti = await app.inject({
        method: "POST",
        url: `/wallet/payments/${coMulti.json().paymentId}/sync`,
        headers: { cookie: userCookie },
      });
      expect(syncMulti.statusCode).toBe(200);
      expect(syncMulti.json().state).toBe("fulfilled");
      expect(syncMulti.json().needsReview).toBe(true);
      expect(syncMulti.json().reviewReason).toContain("Duplicate captured Razorpay payments");
      expect((await app.inject({ method: "GET", url: "/wallet", headers: { cookie: userCookie } })).json().balancePaise).toBe(bal0 + 500);

      // DB uniqueness check: another purchase CANNOT reuse the same gatewayPaymentId
      const [otherCo] = await db
        .insert(dbPkg.payments)
        .values({
          userId,
          gateway: "razorpay",
          purchaseType: "wallet_topup",
          amountPaise: 300,
          currency: "INR",
          baseAmountMinor: 300,
          status: "created",
          invoiceNumber: "DUP-PAYID-TEST-01",
        })
        .returning();
      const dupFin = await reconciler.fulfillCapturedPaymentAtomic({
        payment: otherCo!,
        gatewayPaymentId: "pay_attempt_cap_2",
      });
      expect(dupFin.alreadyCredited).toBe(true);
      const [flaggedDup] = await db.select().from(dbPkg.payments).where(eq(dbPkg.payments.id, otherCo!.id));
      expect(flaggedDup?.needsReview).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("4. Simultaneous UI /verify, /sync, and Render background recovery worker credit/activate exactly once, surviving restart & rate limits", async () => {
    const reconciler = await import("../apps/api/src/lib/razorpay-reconciler.js");
    const origFetch = globalThis.fetch;
    let simulateRateLimit = false;

    vi.stubGlobal("fetch", (async (url: string | URL, init?: RequestInit) => {
      const target = String(url);
      if (target === "https://api.razorpay.com/v1/orders" && init?.method === "POST") {
        const body = JSON.parse(String(init.body));
        return new Response(JSON.stringify({ id: `ord_race_${body.receipt}` }), { status: 200 });
      }
      if (target.includes("/payments") && target.includes("/v1/orders/ord_race_")) {
        if (simulateRateLimit) {
          return new Response("Too Many Requests", { status: 429, headers: { "retry-after": "120" } });
        }
        if (target.includes("SUB-")) {
          return new Response(
            JSON.stringify({
              items: [{ id: "pay_race_sub_199", status: "captured", amount: 19900, currency: "INR" }],
            }),
            { status: 200 },
          );
        }
        return new Response(
          JSON.stringify({
            items: [{ id: "pay_race_wallet_500", status: "captured", amount: 500, currency: "INR" }],
          }),
          { status: 200 },
        );
      }
      if (target.startsWith("https://api.razorpay.com/v1/payments/")) {
        return new Response(JSON.stringify({ error: { description: "Not found" } }), { status: 404 });
      }
      return origFetch(url, init);
    }) as typeof fetch);

    try {
      const balStart = (await app.inject({ method: "GET", url: "/wallet", headers: { cookie: userCookie } })).json().balancePaise;

      // Wallet checkout, then simulate simultaneous UI verify + manual Check status + unattended worker sweep
      const coW = await app.inject({
        method: "POST",
        url: "/wallet/checkout",
        headers: { cookie: userCookie },
        payload: { customAmountPaise: 500, currency: "INR", idempotencyKey: "race-wallet-500-1" },
      });
      const wSig = createHmac("sha256", process.env.RAZORPAY_KEY_SECRET!)
        .update(`${coW.json().gatewayOrderId}|pay_race_wallet_500`)
        .digest("hex");

      const [rVerify, rSync, rBatch] = await Promise.all([
        app.inject({
          method: "POST",
          url: "/wallet/verify",
          headers: { cookie: userCookie },
          payload: {
            paymentId: coW.json().paymentId,
            razorpayPaymentId: "pay_race_wallet_500",
            razorpayOrderId: coW.json().gatewayOrderId,
            razorpaySignature: wSig,
          },
        }),
        app.inject({
          method: "POST",
          url: `/wallet/payments/${coW.json().paymentId}/sync`,
          headers: { cookie: userCookie },
        }),
        reconciler.runRazorpayRecoveryBatch({ limit: 20, fetchImpl: globalThis.fetch }),
      ]);

      expect(rVerify.statusCode).toBe(200);
      expect(rSync.statusCode).toBe(200);
      expect(rBatch.rateLimited).toBe(false);
      // Exactly 500 paise added once across all 3 simultaneous paths!
      expect((await app.inject({ method: "GET", url: "/wallet", headers: { cookie: userCookie } })).json().balancePaise).toBe(balStart + 500);

      // Subscription one-time purchase where browser closes before /subscriptions/verify
      const coSub = await app.inject({
        method: "POST",
        url: "/subscriptions/checkout",
        headers: { cookie: userCookie },
        payload: { planSlug: "ai-text-combo", currency: "INR", idempotencyKey: "browser-closed-sub-199" },
      });
      expect(coSub.statusCode).toBe(200);

      // Simulate checkout grace window elapsing so recovery cron picks up coSub and hits 429 Retry-After
      const dbPkgInit = await import("@pro/database");
      const dbInit = await dbPkgInit.getDb();
      await dbInit
        .update(dbPkgInit.payments)
        .set({ nextReconcileAt: new Date(Date.now() - 5000) })
        .where(eq(dbPkgInit.payments.id, coSub.json().paymentId));

      // Verify rate limit backoff works cleanly when Razorpay returns 429
      simulateRateLimit = true;
      const rlBatch = await reconciler.runRazorpayRecoveryBatch({ limit: 20, fetchImpl: globalThis.fetch });
      expect(rlBatch.scanned).toBeGreaterThanOrEqual(1);
      expect(rlBatch.rateLimited).toBe(true);
      expect(rlBatch.fulfilled).toBe(0);

      // Simulated Render restart: rebuild app and run recovery once rate limit clears
      await app.close();
      const { buildApp } = await import("../apps/api/src/app.js");
      app = await buildApp();
      await app.ready();

      simulateRateLimit = false;
      const recSub = await reconciler.reconcilePaymentRecord(coSub.json().paymentId, {
        respectBackoff: false,
        fetchImpl: globalThis.fetch,
      });
      expect(recSub.state).toBe("fulfilled");
      expect(recSub.planSlug).toBe("ai-text-combo");

      const subMe = await app.inject({ method: "GET", url: "/subscriptions/me", headers: { cookie: userCookie } });
      expect(subMe.statusCode).toBe(200);
      expect(subMe.json().subscription.planSlug).toBe("ai-text-combo");
      expect(subMe.json().subscription.status).toBe("active");
      expect(subMe.json().subscription.isRecurring).toBe(false);

      // External provider refund without webhooks reconciles cleanly
      const dbPkg = await import("@pro/database");
      const db = await dbPkg.getDb();
      const [paidWalletRow] = await db.select().from(dbPkg.payments).where(eq(dbPkg.payments.id, coW.json().paymentId));
      const recRefund = await reconciler.applyRefundForPaymentAtomic({
        payment: paidWalletRow!,
        refundId: "rfnd_ext_nowebhook_01",
        refundAmountPaise: 500,
        reason: "External refund sync test",
      });
      expect(recRefund.idempotent).toBe(false);
      expect((await app.inject({ method: "GET", url: "/wallet", headers: { cookie: userCookie } })).json().balancePaise).toBe(balStart);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("5. Recovers orderless QRv2 authorized payments by invoice/payment notes and recovers attempt #2 after initial attempt #1 failed", async () => {
    const reconciler = await import("../apps/api/src/lib/razorpay-reconciler.js");
    const dbPkg = await import("@pro/database");
    const db = await dbPkg.getDb();
    const origFetch = globalThis.fetch;

    let attemptTwoDone = false;
    let qrCaptureCalled = false;
    let qrPaymentInvoice = "";

    vi.stubGlobal("fetch", (async (url: string | URL, init?: RequestInit) => {
      const target = String(url);
      if (target === "https://api.razorpay.com/v1/orders" && init?.method === "POST") {
        const body = JSON.parse(String(init.body));
        return new Response(JSON.stringify({ id: `ord_rec2_${body.receipt}` }), { status: 200 });
      }
      if (target.includes("/v1/orders/ord_rec2_") && target.endsWith("/payments")) {
        if (target.includes(qrPaymentInvoice) && qrPaymentInvoice) {
          return new Response(JSON.stringify({ items: [] }), { status: 200 });
        }
        return new Response(
          JSON.stringify({
            items: attemptTwoDone
              ? [
                  { id: "pay_fail_attempt_1", status: "failed", amount: 100, currency: "INR", error_reason: "payment_risk_check_failed" },
                  { id: "pay_success_attempt_2", status: "captured", amount: 100, currency: "INR" },
                ]
              : [{ id: "pay_fail_attempt_1", status: "failed", amount: 100, currency: "INR", error_reason: "payment_risk_check_failed" }],
          }),
          { status: 200 },
        );
      }
      if (target.startsWith("https://api.razorpay.com/v1/payments?count=")) {
        return new Response(
          JSON.stringify({
            items: qrPaymentInvoice
              ? [
                  {
                    id: "pay_qrv2_orphan_01",
                    order_id: null,
                    status: qrCaptureCalled ? "captured" : "authorized",
                    captured: qrCaptureCalled,
                    amount: 100,
                    currency: "INR",
                    description: "QRv2 Payment",
                    notes: { invoice: qrPaymentInvoice, tag: "custom-recharge" },
                  },
                ]
              : [],
          }),
          { status: 200 },
        );
      }
      if (target === "https://api.razorpay.com/v1/payments/pay_qrv2_orphan_01/capture" && init?.method === "POST") {
        qrCaptureCalled = true;
        return new Response(JSON.stringify({ id: "pay_qrv2_orphan_01", status: "captured" }), { status: 200 });
      }
      return origFetch(url, init);
    }) as typeof fetch);

    try {
      const bal0 = (await app.inject({ method: "GET", url: "/wallet", headers: { cookie: userCookie } })).json().balancePaise;

      // Case A: orderless QRv2 authorized payment matched via notes.invoice & auto-captured
      const coQr = await app.inject({
        method: "POST",
        url: "/wallet/checkout",
        headers: { cookie: userCookie },
        payload: { customAmountPaise: 100, currency: "INR", idempotencyKey: "qrv2-orphan-capture-1" },
      });
      expect(coQr.statusCode).toBe(200);
      qrPaymentInvoice = coQr.json().invoice;

      const syncQr = await app.inject({
        method: "POST",
        url: `/wallet/payments/${coQr.json().paymentId}/sync`,
        headers: { cookie: userCookie },
      });
      expect(syncQr.statusCode).toBe(200);
      expect(qrCaptureCalled).toBe(true);
      expect(syncQr.json().state).toBe("fulfilled");
      expect((await app.inject({ method: "GET", url: "/wallet", headers: { cookie: userCookie } })).json().balancePaise).toBe(bal0 + 100);

      // Case B: attempt #1 failed -> initial sync records failed with retry window -> attempt #2 captured -> recovery batch credits!
      qrPaymentInvoice = "";
      const coRetry = await app.inject({
        method: "POST",
        url: "/wallet/checkout",
        headers: { cookie: userCookie },
        payload: { customAmountPaise: 100, currency: "INR", idempotencyKey: "retry-attempt2-recover-1" },
      });
      expect(coRetry.statusCode).toBe(200);

      const syncFail1 = await app.inject({
        method: "POST",
        url: `/wallet/payments/${coRetry.json().paymentId}/sync`,
        headers: { cookie: userCookie },
      });
      expect(syncFail1.statusCode).toBe(200);
      expect(syncFail1.json().state).toBe("failed");

      // Advance nextReconcileAt to now and simulate user completing Attempt #2 inside Checkout
      attemptTwoDone = true;
      await db
        .update(dbPkg.payments)
        .set({ nextReconcileAt: new Date(Date.now() - 1000) })
        .where(eq(dbPkg.payments.id, coRetry.json().paymentId));

      const batch = await reconciler.runRazorpayRecoveryBatch({ limit: 20, fetchImpl: globalThis.fetch });
      expect(batch.fulfilled).toBeGreaterThanOrEqual(1);
      expect((await app.inject({ method: "GET", url: "/wallet", headers: { cookie: userCookie } })).json().balancePaise).toBe(bal0 + 200);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("6. Safely cancels unattempted unpaid checkouts, refuses to cancel paid/in-flight orders, and expires 15m+ zero-attempt orders", async () => {
    const reconciler = await import("../apps/api/src/lib/razorpay-reconciler.js");
    const dbPkg = await import("@pro/database");
    const db = await dbPkg.getDb();
    const origFetch = globalThis.fetch;

    let orderMode: "empty" | "captured" = "empty";

    vi.stubGlobal("fetch", (async (url: string | URL, init?: RequestInit) => {
      const target = String(url);
      if (target === "https://api.razorpay.com/v1/orders" && init?.method === "POST") {
        const body = JSON.parse(String(init.body));
        return new Response(JSON.stringify({ id: `ord_cancel_${body.receipt}` }), { status: 200 });
      }
      if (target.includes("/v1/orders/ord_cancel_") && target.endsWith("/payments")) {
        if (orderMode === "captured") {
          return new Response(
            JSON.stringify({ items: [{ id: "pay_cancel_was_paid", status: "captured", amount: 100, currency: "INR" }] }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ items: [] }), { status: 200 });
      }
      if (target.startsWith("https://api.razorpay.com/v1/payments")) {
        return new Response(JSON.stringify({ items: [] }), { status: 200 });
      }
      return origFetch(url, init);
    }) as typeof fetch);

    try {
      const bal0 = (await app.inject({ method: "GET", url: "/wallet", headers: { cookie: userCookie } })).json().balancePaise;

      // 1) Unattempted checkout -> /cancel clears it so the Pay button unblocks
      const co1 = await app.inject({
        method: "POST",
        url: "/wallet/checkout",
        headers: { cookie: userCookie },
        payload: { customAmountPaise: 100, currency: "INR", idempotencyKey: "cancel-unattempted-1" },
      });
      expect(co1.statusCode).toBe(200);
      const cancel1 = await app.inject({
        method: "POST",
        url: `/wallet/payments/${co1.json().paymentId}/cancel`,
        headers: { cookie: userCookie },
      });
      expect(cancel1.statusCode).toBe(200);
      expect(cancel1.json().cancelled).toBe(true);
      expect(cancel1.json().status).toBe("failed");

      // 2) If Razorpay actually shows a captured payment, /cancel refuses to cancel and credits wallet!
      const co2 = await app.inject({
        method: "POST",
        url: "/wallet/checkout",
        headers: { cookie: userCookie },
        payload: { customAmountPaise: 100, currency: "INR", idempotencyKey: "cancel-paid-guard-1" },
      });
      orderMode = "captured";
      const cancel2 = await app.inject({
        method: "POST",
        url: `/wallet/payments/${co2.json().paymentId}/cancel`,
        headers: { cookie: userCookie },
      });
      expect(cancel2.statusCode).toBe(200);
      expect(cancel2.json().cancelled).toBe(false);
      expect(cancel2.json().status).toBe("captured");
      expect((await app.inject({ method: "GET", url: "/wallet", headers: { cookie: userCookie } })).json().balancePaise).toBe(bal0 + 100);

      // 3) An abandoned zero-attempt checkout older than 15 minutes expires automatically on reconcile
      orderMode = "empty";
      const co3 = await app.inject({
        method: "POST",
        url: "/wallet/checkout",
        headers: { cookie: userCookie },
        payload: { customAmountPaise: 100, currency: "INR", idempotencyKey: "stale-15m-expire-1" },
      });
      await db
        .update(dbPkg.payments)
        .set({ createdAt: new Date(Date.now() - 20 * 60_000) })
        .where(eq(dbPkg.payments.id, co3.json().paymentId));

      const recStale = await reconciler.reconcilePaymentRecord(co3.json().paymentId, { fetchImpl: globalThis.fetch });
      expect(recStale.status).toBe("failed");
      expect(recStale.failureReason).toContain("expired");

      // 4) Stale >48h created order with NULL gatewayOrderId is swept & cleared by reconcilePendingPaymentsForUser
      const [stuckNoOrder] = await db
        .insert(dbPkg.payments)
        .values({
          userId,
          gateway: "razorpay",
          purchaseType: "wallet_topup",
          amountPaise: 100,
          currency: "INR",
          baseAmountMinor: 100,
          status: "created",
          gatewayOrderId: null,
          invoiceNumber: "STUCK-48H-NULL-01",
          createdAt: new Date(Date.now() - 72 * 3600_000),
        })
        .returning();

      await reconciler.reconcilePendingPaymentsForUser(userId, globalThis.fetch);
      const [clearedNoOrder] = await db.select().from(dbPkg.payments).where(eq(dbPkg.payments.id, stuckNoOrder!.id));
      expect(clearedNoOrder?.status).toBe("failed");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
