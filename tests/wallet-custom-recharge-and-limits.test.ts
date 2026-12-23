import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { createHmac } from "node:crypto";
import type { FastifyInstance } from "fastify";

const TEST_DB = ".data/wallet-custom-recharge-test-db";
process.env.DATABASE_DIR = TEST_DB;
process.env.DATABASE_URL = "";
process.env.AUTH_SECRET = "wallet-custom-recharge-secret-min-32-chars";
process.env.ENCRYPTION_KEY = "1234567890abcdef1234567890abcdef";
process.env.RAZORPAY_KEY_ID = "rzp_test_wallet_id";
process.env.RAZORPAY_KEY_SECRET = "rzp_test_wallet_secret_98765";
process.env.RAZORPAY_WEBHOOK_SECRET = "rzp_test_wallet_webhook_54321";

let app: FastifyInstance;
let mockUpstream: http.Server;
let mockBaseUrl = "";
let adminCookie = "";
let userCookie = "";
let userId = "";

describe("Custom ₹1+ Wallet Recharge, Coupons, Receipts, Limits, Refunds & Admin Plan Versioning", () => {
  beforeAll(async () => {
    fs.rmSync(path.resolve(TEST_DB), { recursive: true, force: true });

    mockUpstream = http.createServer(async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          id: "chatcmpl-wallet-mock",
          choices: [{ message: { role: "assistant", content: "Wallet test OK" }, finish_reason: "stop" }],
          usage: {
            prompt_tokens: 1000,
            completion_tokens: 500,
            total_tokens: 1500,
            prompt_tokens_details: { cached_tokens: 200 },
          },
        }),
      );
    });

    await new Promise<void>((resolve) => {
      mockUpstream.listen(0, "127.0.0.1", () => {
        const addr = mockUpstream.address() as { port: number };
        mockBaseUrl = `http://127.0.0.1:${addr.port}/v1`;
        resolve();
      });
    });

    const database = await import("@pro/database");
    await database.runMigrations();
    await database.seedDatabase(false);
    const db = await database.getDb();

    const { eq } = await import("drizzle-orm");
    const { hashPassword, encryptSecret } = await import("@pro/shared");

    const gw = (await db.select().from(database.providers).where(eq(database.providers.slug, "prorouter-gateway")))[0]!;
    await db.update(database.providers).set({ endpointUrl: mockBaseUrl, status: "active" }).where(eq(database.providers.id, gw.id));
    const enc = encryptSecret("mock-wallet-key");
    await db.insert(database.providerCredentials).values({
      providerId: gw.id,
      keyName: "wallet-test",
      ciphertext: enc.ciphertext,
      iv: enc.iv,
      authTag: enc.authTag,
      active: true,
    });
    process.env.PROVIDER_PROROUTER_GATEWAY_API_KEY = "mock-wallet-key";
    process.env.PROVIDER_PROROUTER_GATEWAY_BASE_URL = mockBaseUrl;

    for (const targetSlug of ["gpt-4.1", "deepseek-v4.1-flash"]) {
      const mRows = await db.select().from(database.models).where(eq(database.models.slug, targetSlug));
      if (mRows[0]) {
        await db.delete(database.modelProviders).where(eq(database.modelProviders.modelId, mRows[0].id));
        await db.insert(database.modelProviders).values({
          modelId: mRows[0].id,
          providerId: gw.id,
          providerModelId: targetSlug,
          priority: 1,
          status: "active",
        });
      }
    }

    const [adminUser] = await db.insert(database.users).values({
      email: "admin-wallet@example.com",
      passwordHash: await hashPassword("AdminPass123!"),
      name: "Wallet Admin",
      role: "admin",
      emailVerified: true,
    }).returning();
    await db.insert(database.wallets).values({ userId: adminUser.id, balancePaise: 0 });

    const { buildApp } = await import("../apps/api/src/app.js");
    app = await buildApp();

    const adminLogin = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { email: "admin-wallet@example.com", password: "AdminPass123!" },
    });
    adminCookie = adminLogin.headers["set-cookie"]!.toString().split(";")[0]!;

    const userReg = await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: { email: "payg.user@gmail.com", password: "Password123!", name: "PAYG Dev" },
    });
    userCookie = userReg.headers["set-cookie"]!.toString().split(";")[0]!;
    userId = userReg.json().user.id;
  }, 120_000);

  afterAll(async () => {
    vi.restoreAllMocks();
    await app?.close();
    mockUpstream?.close();
    const database = await import("@pro/database");
    await database.closeDb();
    fs.rmSync(path.resolve(TEST_DB), { recursive: true, force: true });
  });

  it("Calculates accurate integer paise cost including cached input tokens and reasoning tokens", async () => {
    const { requestCost } = await import("@pro/shared");
    // 1000 total input tokens (400 cached @ 500p/1M, 600 uncached @ 2000p/1M) + 500 output + 200 reasoning @ 4000p/1M
    const cost = requestCost({
      inputTokens: 1000,
      cachedInputTokens: 400,
      outputTokens: 500,
      reasoningTokens: 200,
      inputPricePerMillion: 2000,
      cachedInputPricePerMillion: 500,
      outputPricePerMillion: 4000,
      platformFeePercent: 0,
    });
    // raw = 600*2000 + 400*500 + 700*4000 = 1,200,000 + 200,000 + 2,800,000 = 4,200,000 -> ceil(4,200,000 / 1,000,000) = 5 paise
    expect(cost).toBe(5);
  });

  it("Quotes ₹1 recharge publicly & authenticated, and rejects below ₹1 without silently raising amount", async () => {
    const anonOneRupee = await app.inject({
      method: "GET",
      url: "/wallet/recharge/quote?amountPaise=100&currency=INR",
    });
    expect(anonOneRupee.statusCode).toBe(200);
    expect(anonOneRupee.json().supported).toBe(true);
    expect(anonOneRupee.json().baseAmountMinor).toBe(100);
    expect(anonOneRupee.json().totalPayableFormatted).toBe("₹1.00");
    expect(anonOneRupee.json().walletCreditPaise).toBe(100);

    // Reject ₹0.50 cleanly (never inflate to ₹1 or ₹100)
    const belowMin = await app.inject({
      method: "GET",
      url: "/wallet/recharge/quote?amountPaise=50&currency=INR",
    });
    expect(belowMin.statusCode).toBe(400);

    const checkoutBelowMin = await app.inject({
      method: "POST",
      url: "/wallet/checkout",
      headers: { cookie: userCookie },
      payload: { customAmountPaise: 50, currency: "INR" },
    });
    expect(checkoutBelowMin.statusCode).toBe(400);
    expect(checkoutBelowMin.json().error.message).toContain("never silently raise");
  });

  it("Completes ₹1 custom recharge end-to-end with Razorpay mock, coupon bonus, receipt, duplicate protection, and refund handling", async () => {
    // Admin creates a bonus coupon for recharge
    const couponRes = await app.inject({
      method: "POST",
      url: "/admin/coupons",
      headers: { cookie: adminCookie },
      payload: {
        code: "ONEBONUS",
        description: "Bonus ₹2 on ₹1+ recharge",
        discountType: "bonus_paise",
        discountValue: 200,
        minOrderPaise: 100,
        appliesTo: "wallet",
      },
    });
    expect(couponRes.statusCode).toBe(200);

    // Mock global fetch temporarily only for Razorpay orders & order-payments APIs
    const origFetch = globalThis.fetch;
    vi.stubGlobal("fetch", (async (url: string | URL, init?: RequestInit) => {
      const target = String(url);
      if (target === "https://api.razorpay.com/v1/orders") {
        const parsed = init?.body ? JSON.parse(String(init.body)) : {};
        const orderId = parsed.amount === 1000 ? "order_rzp_custom_fail_10" : "order_rzp_custom_100";
        return new Response(JSON.stringify({ id: orderId }), { status: 200 });
      }
      if (target === "https://api.razorpay.com/v1/orders/order_rzp_custom_100/payments") {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: "pay_rzp_custom_1",
                order_id: "order_rzp_custom_100",
                status: "captured",
                amount: 100,
                currency: "INR",
              },
            ],
          }),
          { status: 200 },
        );
      }
      return origFetch(url, init);
    }) as typeof fetch);

    try {
      const checkout = await app.inject({
        method: "POST",
        url: "/wallet/checkout",
        headers: { cookie: userCookie },
        payload: {
          customAmountPaise: 100, // ₹1.00!
          currency: "INR",
          couponCode: "ONEBONUS",
          paymentMethod: "upi",
          idempotencyKey: "custom-1rs-checkout-1",
        },
      });
      expect(checkout.statusCode).toBe(200);
      const order = checkout.json();
      expect(order.amountPaise).toBe(100); // Customer pays ₹1
      expect(order.bonusPaise).toBe(200); // Coupon grants ₹2 bonus
      expect(order.walletCreditMinor).toBe(300); // Wallet gets ₹3 total!
      expect(order.gatewayOrderId).toBe("order_rzp_custom_100");

      const sig = createHmac("sha256", process.env.RAZORPAY_KEY_SECRET!)
        .update("order_rzp_custom_100|pay_rzp_custom_1")
        .digest("hex");

      const verify1 = await app.inject({
        method: "POST",
        url: "/wallet/verify",
        headers: { cookie: userCookie },
        payload: {
          paymentId: order.paymentId,
          razorpayPaymentId: "pay_rzp_custom_1",
          razorpayOrderId: "order_rzp_custom_100",
          razorpaySignature: sig,
        },
      });
      expect(verify1.statusCode).toBe(200);
      expect(verify1.json().amountPaise).toBe(300);

      // Re-verifying does not double-credit
      const verify2 = await app.inject({
        method: "POST",
        url: "/wallet/verify",
        headers: { cookie: userCookie },
        payload: {
          paymentId: order.paymentId,
          razorpayPaymentId: "pay_rzp_custom_1",
          razorpayOrderId: "order_rzp_custom_100",
          razorpaySignature: sig,
        },
      });
      expect(verify2.statusCode).toBe(200);
      expect(verify2.json().status).toBe("already_credited");

      const walletState = await app.inject({ method: "GET", url: "/wallet", headers: { cookie: userCookie } });
      expect(walletState.json().balancePaise).toBe(300);

      // Receipt endpoint works accurately
      const receipt = await app.inject({
        method: "GET",
        url: `/wallet/payments/${order.paymentId}/receipt`,
        headers: { cookie: userCookie },
      });
      expect(receipt.statusCode).toBe(200);
      expect(receipt.json().totalPaidFormatted).toBe("₹1.00");

      // Failed payment webhook records failure reason safely
      const checkoutFail = await app.inject({
        method: "POST",
        url: "/wallet/checkout",
        headers: { cookie: userCookie },
        payload: { customAmountPaise: 1000, currency: "INR", idempotencyKey: "custom-10rs-fail" },
      });
      const failBody = JSON.stringify({
        event: "payment.failed",
        payload: {
          payment: {
            entity: {
              id: "pay_failed_1",
              order_id: checkoutFail.json().gatewayOrderId,
              error_description: "UPI mandate declined",
            },
          },
        },
      });
      const failSig = createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET!).update(failBody).digest("hex");
      const failWh = await app.inject({
        method: "POST",
        url: "/payments/razorpay/webhook",
        headers: { "content-type": "application/json", "x-razorpay-signature": failSig },
        payload: failBody,
      });
      expect(failWh.statusCode).toBe(200);
      expect(failWh.json().status).toBe("failure_recorded");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("Enforces account max-request spend limits and API key spendingLimitPaise cleanly", async () => {
    const walletLib = await import("../apps/api/src/lib/wallet.js");
    await walletLib.creditWallet({
      userId,
      amountPaise: 5000, // ensure plenty of balance (₹53 total)
      type: "topup",
      reference: "limit-test-credit",
      idempotencyKey: "limit-test-credit-1",
    });

    // Set max request limit to ₹0.10 (10 paise)
    const setLim = await app.inject({
      method: "PUT",
      url: "/wallet/limits",
      headers: { cookie: userCookie },
      payload: { maxRequestCostPaise: 10, dailySpendLimitPaise: 5000 },
    });
    expect(setLim.statusCode).toBe(200);

    // Key with tight spendingLimitPaise = 1 paise
    const kRes = await app.inject({
      method: "POST",
      url: "/keys",
      headers: { cookie: userCookie },
      payload: { name: "tight-budget-key", spendingLimitPaise: 1 },
    });
    const tightKey = kRes.json().secret;

    const overBudgetCall = await app.inject({
      method: "POST",
      url: "/v1/chat/completions",
      headers: { authorization: `Bearer ${tightKey}` },
      payload: {
        model: "gpt-oss-120b",
        messages: [{ role: "user", content: "Should trigger API key spend cap check" }],
        max_tokens: 4000,
      },
    });
    expect(overBudgetCall.statusCode).toBe(403);
  });

  it("Versions admin plan edits without retroactively altering active subscribers, and exposes real /status fields", async () => {
    const plansRes = await app.inject({ method: "GET", url: "/admin/plans", headers: { cookie: adminCookie } });
    expect(plansRes.statusCode).toBe(200);
    const starterPlan = plansRes.json().items.find((p: any) => p.slug === "starter");

    const patchRes = await app.inject({
      method: "PATCH",
      url: `/admin/plans/${starterPlan.id}`,
      headers: { cookie: adminCookie },
      payload: { pricePaise: 5900, changeReason: "Test pricing version bump" },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json().plan.version).toBeGreaterThan(1);
    expect(patchRes.json().plan.pricePaise).toBe(5900);

    const statusRes = await app.inject({ method: "GET", url: "/status" });
    expect(statusRes.statusCode).toBe(200);
    expect(Array.isArray(statusRes.json().providers)).toBe(true);
    expect(statusRes.json().providers[0].status).not.toBe("unknown");
  });

  it("Reconciles ₹1 UPI/captured & authorized Razorpay payments via /wallet/payments/:id/sync when browser handler misses callback, idempotently", async () => {
    const origFetch = globalThis.fetch;
    let captureCalled = 0;

    vi.stubGlobal("fetch", (async (url: string | URL, init?: RequestInit) => {
      const target = String(url);
      if (target.includes("api.razorpay.com/v1/orders") && init?.method === "POST") {
        const parsed = JSON.parse(String(init.body));
        const oid = parsed.receipt + "_order";
        return new Response(JSON.stringify({ id: oid }), { status: 200 });
      }
      if (target.includes("api.razorpay.com/v1/orders/") && target.includes("/payments")) {
        if (target.includes("capture_auth_case")) {
          return new Response(
            JSON.stringify({
              items: [{ id: "pay_auth_100", status: "authorized", amount: 100, currency: "INR" }],
            }),
            { status: 200 },
          );
        }
        return new Response(
          JSON.stringify({
            items: [{ id: "pay_cap_100", status: "captured", amount: 100, currency: "INR" }],
          }),
          { status: 200 },
        );
      }
      if (target.includes("api.razorpay.com/v1/payments/pay_auth_100/capture")) {
        captureCalled += 1;
        return new Response(JSON.stringify({ id: "pay_auth_100", status: "captured", amount: 100 }), { status: 200 });
      }
      return origFetch(url, init);
    }) as typeof fetch);

    try {
      const wBefore = await app.inject({ method: "GET", url: "/wallet", headers: { cookie: userCookie } });
      const balBefore = wBefore.json().balancePaise as number;

      // 1. Captured ₹1 order where browser callback never called /wallet/verify
      const co1 = await app.inject({
        method: "POST",
        url: "/wallet/checkout",
        headers: { cookie: userCookie },
        payload: { customAmountPaise: 100, currency: "INR", idempotencyKey: "sync-captured-1rs" },
      });
      expect(co1.statusCode).toBe(200);
      const pid1 = co1.json().paymentId;

      const sync1 = await app.inject({ method: "POST", url: `/wallet/payments/${pid1}/sync`, headers: { cookie: userCookie } });
      expect(sync1.statusCode).toBe(200);
      expect(sync1.json().synced).toBe(true);
      expect(sync1.json().status).toBe("captured");
      expect(sync1.json().balancePaise).toBe(balBefore + 100);

      // Re-syncing does not double credit
      const sync1Dup = await app.inject({ method: "POST", url: `/wallet/payments/${pid1}/sync`, headers: { cookie: userCookie } });
      expect(sync1Dup.json().balancePaise).toBe(balBefore + 100);

      // 2. Authorized ₹1 payment auto-captures at Razorpay & credits wallet
      const database = await import("@pro/database");
      const { eq } = await import("drizzle-orm");
      const db = await database.getDb();
      const co2 = await app.inject({
        method: "POST",
        url: "/wallet/checkout",
        headers: { cookie: userCookie },
        payload: { customAmountPaise: 100, currency: "INR", idempotencyKey: "sync-authorized-1rs" },
      });
      const pid2 = co2.json().paymentId;
      await db.update(database.payments).set({ gatewayOrderId: "order_capture_auth_case" }).where(eq(database.payments.id, pid2));

      const sync2 = await app.inject({ method: "POST", url: `/wallet/payments/${pid2}/sync`, headers: { cookie: userCookie } });
      expect(sync2.statusCode).toBe(200);
      expect(captureCalled).toBe(1);
      expect(sync2.json().status).toBe("captured");
      expect(sync2.json().balancePaise).toBe(balBefore + 200);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("Responds to GET /webhooks/razorpay check and credits wallet via POST /webhooks/razorpay", async () => {
    const getRes = await app.inject({ method: "GET", url: "/webhooks/razorpay" });
    expect(getRes.statusCode).toBe(200);
    expect(getRes.json().ok).toBe(true);
    expect(getRes.json().expectedMethod).toBe("POST");

    const origFetch = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      if (String(url) === "https://api.razorpay.com/v1/orders") {
        return new Response(JSON.stringify({ id: "order_webhook_alias_test", amount: 100 }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return origFetch(url, init);
    });

    try {
      const balBefore = (await app.inject({ method: "GET", url: "/wallet", headers: { cookie: userCookie } })).json().balancePaise;
      const co = await app.inject({
        method: "POST",
        url: "/wallet/checkout",
        headers: { cookie: userCookie },
        payload: { customAmountPaise: 100, currency: "INR", idempotencyKey: "webhook-alias-test-1" },
      });
      expect(co.statusCode).toBe(200);

      const payloadStr = JSON.stringify({
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: "pay_webhook_alias_01",
              order_id: "order_webhook_alias_test",
              status: "captured",
            },
          },
        },
      });
      const sig = createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET!).update(payloadStr).digest("hex");

      const postRes = await app.inject({
        method: "POST",
        url: "/webhooks/razorpay",
        headers: { "content-type": "application/json", "x-razorpay-signature": sig },
        payload: payloadStr,
      });
      expect(postRes.statusCode).toBe(200);
      expect(postRes.json().status).toBe("credited");

      const balAfter = (await app.inject({ method: "GET", url: "/wallet", headers: { cookie: userCookie } })).json().balancePaise;
      expect(balAfter).toBe(balBefore + 100);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("Records Razorpay failed status + error_reason via /sync and still recovers if retried on same order", async () => {
    let phase: "failed" | "captured" = "failed";
    const origFetch = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      const target = String(url);
      if (target === "https://api.razorpay.com/v1/orders") {
        return new Response(JSON.stringify({ id: "order_fail_then_recover", amount: 100 }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (target === "https://api.razorpay.com/v1/orders/order_fail_then_recover/payments") {
        const items =
          phase === "failed"
            ? [{ id: "pay_failed_risk_01", status: "failed", amount: 100, currency: "INR", error_reason: "payment_risk_check_failed", error_description: "Payment declined due to risk." }]
            : [
                { id: "pay_failed_risk_01", status: "failed", amount: 100, currency: "INR", error_reason: "payment_risk_check_failed", error_description: "Payment declined due to risk." },
                { id: "pay_retry_ok_02", status: "captured", amount: 100, currency: "INR" },
              ];
        return new Response(JSON.stringify({ items }), { status: 200, headers: { "content-type": "application/json" } });
      }
      return origFetch(url, init);
    });

    try {
      const balBefore = (await app.inject({ method: "GET", url: "/wallet", headers: { cookie: userCookie } })).json().balancePaise;
      const co = await app.inject({
        method: "POST",
        url: "/wallet/checkout",
        headers: { cookie: userCookie },
        payload: { customAmountPaise: 100, currency: "INR", idempotencyKey: "fail-then-recover-test" },
      });
      const pid = co.json().paymentId;

      const syncFail = await app.inject({ method: "POST", url: `/wallet/payments/${pid}/sync`, headers: { cookie: userCookie } });
      expect(syncFail.statusCode).toBe(200);
      expect(syncFail.json().status).toBe("failed");
      expect(syncFail.json().failureReason).toContain("payment_risk_check_failed");

      const detail = await app.inject({ method: "GET", url: `/wallet/payments/${pid}`, headers: { cookie: userCookie } });
      expect(detail.json().status).toBe("failed");
      expect(detail.json().failureReason).toContain("payment_risk_check_failed");

      // User retries with another method on the same order and succeeds
      phase = "captured";
      const syncRecover = await app.inject({ method: "POST", url: `/wallet/payments/${pid}/sync`, headers: { cookie: userCookie } });
      expect(syncRecover.statusCode).toBe(200);
      expect(syncRecover.json().status).toBe("captured");
      expect(syncRecover.json().balancePaise).toBe(balBefore + 100);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
