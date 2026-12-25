import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { createHmac } from "node:crypto";
import type { FastifyInstance } from "fastify";

const TEST_DB = ".data/pro-sub-billing-test-db";
process.env.DATABASE_DIR = TEST_DB;
process.env.DATABASE_URL = "";
process.env.AUTH_SECRET = "billing-sub-secret-32-chars-minimum-123";
process.env.ENCRYPTION_KEY = "abcdef0123456789abcdef0123456789";
process.env.RAZORPAY_KEY_ID = "rzp_test_key_id";
process.env.RAZORPAY_KEY_SECRET = "rzp_test_key_secret_12345";
process.env.RAZORPAY_WEBHOOK_SECRET = "rzp_test_webhook_secret_67890";

let app: FastifyInstance;
let mockUpstream: http.Server;
let mockBaseUrl = "";
let adminCookie = "";
let freeUserCookie = "";
let freeUserId = "";
let comboUserCookie = "";
let comboUserId = "";

describe("Free Plan 1M/Day Quota, Key Isolation, & ₹199 AI Text Combo Subscription", () => {
  beforeAll(async () => {
    fs.rmSync(path.resolve(TEST_DB), { recursive: true, force: true });

    mockUpstream = http.createServer(async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          id: "chatcmpl-billing-mock",
          choices: [{ message: { role: "assistant", content: "Billing test OK" }, finish_reason: "stop" }],
          usage: { prompt_tokens: 1000, completion_tokens: 500, total_tokens: 1500 },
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

    const gwRows = await db.select().from(database.providers).where(eq(database.providers.slug, "prorouter-gateway"));
    const gw = gwRows[0]!;
    await db.update(database.providers).set({ endpointUrl: mockBaseUrl, status: "active" }).where(eq(database.providers.id, gw.id));
    const enc = encryptSecret("mock-billing-key");
    await db.insert(database.providerCredentials).values({
      providerId: gw.id,
      keyName: "billing-test",
      ciphertext: enc.ciphertext,
      iv: enc.iv,
      authTag: enc.authTag,
      active: true,
    });
    process.env.PROVIDER_PROROUTER_GATEWAY_API_KEY = "mock-billing-key";
    process.env.PROVIDER_PROROUTER_GATEWAY_BASE_URL = mockBaseUrl;

    // Bind all 4 combo4 models + gpt-oss-120b to prorouter-gateway mock upstream
    for (const targetSlug of ["gpt-oss-20b", "glm-5.3-flash", "deepseek-v4.1-flash", "qwen3.8-27b", "gpt-oss-120b"]) {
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
      email: "admin-billing@example.com",
      passwordHash: await hashPassword("AdminPass123!"),
      name: "Billing Admin",
      role: "admin",
      emailVerified: true,
    }).returning();
    await db.insert(database.wallets).values({ userId: adminUser.id, balancePaise: 0 });

    const { buildApp } = await import("../apps/api/src/app.js");
    app = await buildApp();

    const adminLogin = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { email: "admin-billing@example.com", password: "AdminPass123!" },
    });
    adminCookie = adminLogin.headers["set-cookie"]!.toString().split(";")[0]!;

    const freeReg = await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: { email: "free.user@gmail.com", password: "Password123!", name: "Free Dev" },
    });
    freeUserCookie = freeReg.headers["set-cookie"]!.toString().split(";")[0]!;
    freeUserId = freeReg.json().user.id;

    const comboReg = await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: { email: "combo.user@gmail.com", password: "Password123!", name: "Combo Dev" },
    });
    comboUserCookie = comboReg.headers["set-cookie"]!.toString().split(";")[0]!;
    comboUserId = comboReg.json().user.id;
  }, 300_000);

  afterAll(async () => {
    await app?.close();
    mockUpstream?.close();
    const database = await import("@pro/database");
    await database.closeDb();
    fs.rmSync(path.resolve(TEST_DB), { recursive: true, force: true });
  });

  it("Seeds 6 active plans including Free (₹0), Text Combo 4 (₹100 / ₹60 pool), Text Combo 10 (₹300 / ₹200 pool), Annual plans, and Business", async () => {
    const res = await app.inject({ method: "GET", url: "/plans" });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    const items = body.items as Array<any>;
    const slugs = items.map((p) => p.slug);
    expect(slugs).toEqual(["free", "text-combo-4", "text-combo-10", "text-combo-4-annual", "text-combo-10-annual", "business"]);

    const freePlan = items.find((p) => p.slug === "free");
    const comboPlan = items.find((p) => p.slug === "text-combo-4");
    const legacyPlan = items.find((p) => p.slug === "pro-unlimited");
    expect(legacyPlan).toBeUndefined(); // Replaced cleanly in active catalog

    expect(freePlan.pricePaise).toBe(0);
    expect(freePlan.eligibleModels).toEqual(["deepseek-v4.1-flash", "qwen3.8-27b"]);

    expect(comboPlan.name).toBe("Text Combo 4");
    expect(comboPlan.pricePaise).toBe(10000);
    expect(comboPlan.monthlyAllowancePaise).toBe(6000);
    expect(comboPlan.durationDays).toBe(30);
    expect([...comboPlan.eligibleModels].sort()).toEqual(["deepseek-v4.1-flash", "glm-5.3-flash", "gpt-oss-20b", "qwen3.8-27b"]);
    expect(body.config.dailyQuotaTimezone).toBe("Asia/Kolkata");
  });

  it("Enforces shared 1,000,000 tokens/day across both free models and atomically across multiple API keys", async () => {
    const entitlement = await import("../apps/api/src/lib/daily-entitlement.js");

    const r0 = await entitlement.reserveDailyFreeTokens({
      userId: freeUserId,
      modelSlug: "deepseek-v4.1-flash",
      estimatedTokens: 250_000,
    });
    expect(r0.reservedTokens).toBe(250_000);
    await entitlement.settleDailyFreeTokens({
      userId: freeUserId,
      modelSlug: "deepseek-v4.1-flash",
      reservedTokens: 250_000,
      actualTokens: 250_000,
    });
    const afterFirst = await entitlement.getDailyFreeQuota(freeUserId);
    expect(afterFirst.tokensConsumed).toBe(250_000);
    expect(afterFirst.tokensRemaining).toBe(750_000);

    const r1 = await entitlement.reserveDailyFreeTokens({
      userId: freeUserId,
      modelSlug: "qwen3.8-27b",
      estimatedTokens: 740_000,
    });
    await entitlement.settleDailyFreeTokens({
      userId: freeUserId,
      modelSlug: "qwen3.8-27b",
      reservedTokens: 740_000,
      actualTokens: 740_000,
    });

    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        entitlement.reserveDailyFreeTokens({
          userId: freeUserId,
          modelSlug: "deepseek-v4.1-flash",
          estimatedTokens: 5_000,
        }),
      ),
    );
    const totalReservedParallel = results.reduce((sum, r) => sum + r.reservedTokens, 0);
    expect(totalReservedParallel).toBe(10_000);
    for (const r of results) {
      await entitlement.settleDailyFreeTokens({
        userId: freeUserId,
        modelSlug: "deepseek-v4.1-flash",
        reservedTokens: r.reservedTokens,
        actualTokens: r.reservedTokens,
      });
    }

    const secrets: string[] = [];
    for (let i = 0; i < 3; i++) {
      const k = await app.inject({
        method: "POST",
        url: "/keys",
        headers: { cookie: freeUserCookie },
        payload: { name: `bypass-attempt-${i}` },
      });
      secrets.push(k.json().secret);
    }

    const exhaustedDeepseek = await app.inject({
      method: "POST",
      url: "/v1/chat/completions",
      headers: { authorization: `Bearer ${secrets[2]}` },
      payload: {
        model: "deepseek-v4.1-flash",
        messages: [{ role: "user", content: "Hello" }],
      },
    });
    expect(exhaustedDeepseek.statusCode).toBe(429);
    expect(exhaustedDeepseek.json().error.code).toBe("free_quota_exceeded");

    const exhaustedQwen = await app.inject({
      method: "POST",
      url: "/v1/chat/completions",
      headers: { authorization: `Bearer ${secrets[0]}` },
      payload: {
        model: "qwen3.8-27b",
        messages: [{ role: "user", content: "Hello" }],
      },
    });
    expect(exhaustedQwen.statusCode).toBe(429);
    expect(exhaustedQwen.json().error.code).toBe("free_quota_exceeded");
  });

  it("Activates ₹100 Text Combo 4 cleanly with ₹60 metered allowance via Razorpay signature & idempotent webhook", async () => {
    const subLib = await import("../apps/api/src/lib/subscription.js");

    const order = await subLib.createProCheckoutOrder({
      userId: comboUserId,
      planSlug: "text-combo-4",
      currency: "INR",
      idempotencyKey: "combo-order-test-1",
      fetchImpl: (async () =>
        new Response(JSON.stringify({ id: "order_rzp_combo_100" }), { status: 200 })) as any,
    });
    expect(order.amountPaise).toBe(10000); // ₹100
    expect(order.gatewayOrderId).toBe("order_rzp_combo_100");

    // Forged signature rejected
    const badVerify = await app.inject({
      method: "POST",
      url: "/subscriptions/verify",
      headers: { cookie: comboUserCookie },
      payload: {
        paymentId: order.paymentId,
        razorpayPaymentId: "pay_combo_1",
        razorpayOrderId: "order_rzp_combo_100",
        razorpaySignature: "invalid_forged_sig",
      },
    });
    expect(badVerify.statusCode).toBe(403);

    // Valid signature + authoritative Razorpay payment check activates subscription + ₹60 allowance pool
    const validSig = createHmac("sha256", process.env.RAZORPAY_KEY_SECRET!)
      .update("order_rzp_combo_100|pay_combo_1")
      .digest("hex");

    const origFetch = globalThis.fetch;
    vi.stubGlobal("fetch", (async (url: string | URL, init?: RequestInit) => {
      if (String(url) === "https://api.razorpay.com/v1/orders/order_rzp_combo_100/payments") {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: "pay_combo_1",
                order_id: "order_rzp_combo_100",
                status: "captured",
                amount: 10000,
                currency: "INR",
              },
            ],
          }),
          { status: 200 },
        );
      }
      return origFetch(url, init);
    }) as typeof fetch);

    let okVerify: any;
    try {
      okVerify = await app.inject({
        method: "POST",
        url: "/subscriptions/verify",
        headers: { cookie: comboUserCookie },
        payload: {
          paymentId: order.paymentId,
          razorpayPaymentId: "pay_combo_1",
          razorpayOrderId: "order_rzp_combo_100",
          razorpaySignature: validSig,
        },
      });
    } finally {
      vi.unstubAllGlobals();
    }
    expect(okVerify.statusCode).toBe(200);
    expect(okVerify.json().status).toBe("activated");
    expect(okVerify.json().planSlug).toBe("text-combo-4");

    // Prepaid wallet balance stays 0 (never conflated with combo subscription allowance)
    const meRes = await app.inject({
      method: "GET",
      url: "/subscriptions/me",
      headers: { cookie: comboUserCookie },
    });
    expect(meRes.statusCode).toBe(200);
    expect(meRes.json().subscription.planSlug).toBe("text-combo-4");
    expect(meRes.json().subscription.hasMeteredAllowance).toBe(true);
    expect(meRes.json().allowance.budgetPaise).toBe(6000);
    expect(meRes.json().allowance.remainingPaise).toBe(6000);
    expect(meRes.json().subscription.allowWalletOverage).toBe(false);

    // Duplicate webhook replay is safely idempotent
    const webhookBody = JSON.stringify({
      event: "payment.captured",
      payload: { payment: { entity: { id: "pay_combo_1", order_id: "order_rzp_combo_100", status: "captured" } } },
    });
    const webhookSig = createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET!).update(webhookBody).digest("hex");
    const wh1 = await app.inject({
      method: "POST",
      url: "/payments/razorpay/webhook",
      headers: { "content-type": "application/json", "x-razorpay-signature": webhookSig },
      payload: webhookBody,
    });
    expect(wh1.statusCode).toBe(200);
    expect(wh1.json().status).toBe("already_credited");

    const wh2 = await app.inject({
      method: "POST",
      url: "/payments/razorpay/webhook",
      headers: { "content-type": "application/json", "x-razorpay-signature": webhookSig },
      payload: webhookBody,
    });
    expect(wh2.json().status).toBe("duplicate_ignored");
  });

  it("Routes all 4 combo models via ₹60 metered allowance (wallet=₹0), blocks excluded models, enforces opt-in wallet overage, and cancels cleanly", async () => {
    const comboKeyRes = await app.inject({
      method: "POST",
      url: "/keys",
      headers: { cookie: comboUserCookie },
      payload: { name: "combo-dev-key" },
    });
    const comboKey = comboKeyRes.json().secret;

    // 1. All 4 combo models work with ₹0 wallet balance and bill cleanly to metered allowance
    for (const modelSlug of ["gpt-oss-20b", "glm-5.3-flash", "deepseek-v4.1-flash", "qwen3.8-27b"]) {
      const res = await app.inject({
        method: "POST",
        url: "/v1/chat/completions",
        headers: { authorization: `Bearer ${comboKey}` },
        payload: {
          model: modelSlug,
          messages: [{ role: "user", content: `Testing ${modelSlug} on combo` }],
          max_tokens: 128,
        },
      });
      expect(res.statusCode).toBe(200);
      expect(res.json().uno.billing_source).toBe("subscription_allowance");
    }

    // Check metered allowance deducted and wallet balance untouched
    const subAfter4Calls = await app.inject({
      method: "GET",
      url: "/subscriptions/me",
      headers: { cookie: comboUserCookie },
    });
    expect(subAfter4Calls.json().allowance.usedPaise).toBeGreaterThan(0);
    expect(subAfter4Calls.json().allowance.remainingPaise).toBeLessThan(6000);

    // 2. Excluded paid model (gpt-oss-120b) requires prepaid wallet balance -> 402
    const excludedRes = await app.inject({
      method: "POST",
      url: "/v1/chat/completions",
      headers: { authorization: `Bearer ${comboKey}` },
      payload: {
        model: "gpt-oss-120b",
        messages: [{ role: "user", content: "Should not be covered by text combo 4" }],
      },
    });
    expect(excludedRes.statusCode).toBe(402);

    // 3. Exhaust allowance manually & credit ₹50 wallet: with allowWalletOverage=false (default), combo request is blocked cleanly
    const database = await import("@pro/database");
    const walletLib = await import("../apps/api/src/lib/wallet.js");
    const { eq } = await import("drizzle-orm");
    const db = await database.getDb();

    await walletLib.creditWallet({
      userId: comboUserId,
      amountPaise: 5000,
      type: "topup",
      reference: "test-overage-wallet",
      idempotencyKey: "combo-overage-wallet-1",
    });

    const allowanceId = subAfter4Calls.json().allowance.allowanceId;
    await db
      .update(database.subscriptionAllowances)
      .set({ usedPaise: 6000, status: "exhausted" })
      .where(eq(database.subscriptionAllowances.id, allowanceId));

    const blockedNoConsent = await app.inject({
      method: "POST",
      url: "/v1/chat/completions",
      headers: { authorization: `Bearer ${comboKey}` },
      payload: {
        model: "deepseek-v4.1-flash",
        messages: [{ role: "user", content: "Should block without explicit overage opt-in" }],
        max_tokens: 128,
      },
    });
    expect(blockedNoConsent.statusCode).toBe(402);
    expect(blockedNoConsent.json().error.message).toContain("Authorize wallet overage");

    // 4. Explicit opt-in allows seamlessly continuing from wallet!
    const prefRes = await app.inject({
      method: "PATCH",
      url: "/subscriptions/me/preferences",
      headers: { cookie: comboUserCookie },
      payload: { allowWalletOverage: true },
    });
    expect(prefRes.statusCode).toBe(200);
    expect(prefRes.json().subscription.allowWalletOverage).toBe(true);

    const overageCall = await app.inject({
      method: "POST",
      url: "/v1/chat/completions",
      headers: { authorization: `Bearer ${comboKey}` },
      payload: {
        model: "deepseek-v4.1-flash",
        messages: [{ role: "user", content: "Allowed after explicit overage consent" }],
        max_tokens: 128,
      },
    });
    expect(overageCall.statusCode).toBe(200);
    expect(overageCall.json().uno.billing_source).toBe("wallet_overage");

    // 5. Cancellation reverts plan to free while preserving remaining wallet balance
    const balBeforeCancel = await walletLib.getBalance(comboUserId);
    expect(balBeforeCancel).toBeGreaterThan(0);

    const cancelRes = await app.inject({
      method: "POST",
      url: "/subscriptions/cancel",
      headers: { cookie: comboUserCookie },
      payload: { immediate: true },
    });
    expect(cancelRes.statusCode).toBe(200);

    const balAfterCancel = await walletLib.getBalance(comboUserId);
    expect(balAfterCancel).toBe(balBeforeCancel);

    const meAfterCancel = await app.inject({
      method: "GET",
      url: "/auth/me",
      headers: { cookie: comboUserCookie },
    });
    expect(meAfterCancel.json().plan.slug).toBe("free");
  });

  it("Unlocks all active models end-to-end after ₹100 payment for 5-Day Unlimited Pass (unlimited-5day-100)", async () => {
    const walletLib = await import("../apps/api/src/lib/wallet.js");
    const subLib = await import("../apps/api/src/lib/subscription.js");

    const regRes = await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: { email: "pass5day.user@gmail.com", password: "Pass5Day123!", name: "5-Day Pass Buyer" },
    });
    expect(regRes.statusCode).toBe(201);
    const passUserId = regRes.json().user.id as string;
    const cookieHeader = regRes.headers["set-cookie"];
    const passCookie = (Array.isArray(cookieHeader) ? cookieHeader[0] : cookieHeader!).split(";")[0];

    // 1. Before paying ₹100: zero balance cannot invoke paid model `gpt-oss-120b`
    const beforePayCall = await app.inject({
      method: "POST",
      url: "/v1/chat/completions",
      headers: { cookie: passCookie },
      payload: {
        model: "gpt-oss-120b",
        messages: [{ role: "user", content: "Test before pass" }],
        max_tokens: 64,
      },
    });
    expect(beforePayCall.statusCode).toBe(402);

    // 2. Create checkout order for ₹100 5-Day Unlimited Pass
    const order = await subLib.createProCheckoutOrder({
      userId: passUserId,
      planSlug: "unlimited-5day-100",
      currency: "INR",
      idempotencyKey: "pass5day-order-test-1",
      fetchImpl: (async () =>
        new Response(JSON.stringify({ id: "order_rzp_pass5day_100" }), { status: 200 })) as any,
    });
    expect(order.amountPaise).toBe(10000);
    expect(order.durationDays).toBe(5);
    expect(order.gatewayOrderId).toBe("order_rzp_pass5day_100");

    // 3. Verify Razorpay payment signature + captured status activates the 5-day pass
    const validSig = createHmac("sha256", process.env.RAZORPAY_KEY_SECRET!)
      .update("order_rzp_pass5day_100|pay_pass5day_1")
      .digest("hex");

    const origFetch = globalThis.fetch;
    vi.stubGlobal("fetch", (async (url: string | URL, init?: RequestInit) => {
      if (String(url) === "https://api.razorpay.com/v1/orders/order_rzp_pass5day_100/payments") {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: "pay_pass5day_1",
                order_id: "order_rzp_pass5day_100",
                status: "captured",
                amount: 10000,
                currency: "INR",
              },
            ],
          }),
          { status: 200 },
        );
      }
      return origFetch(url, init);
    }) as typeof fetch);

    let verifyRes: any;
    try {
      verifyRes = await app.inject({
        method: "POST",
        url: "/subscriptions/verify",
        headers: { cookie: passCookie },
        payload: {
          paymentId: order.paymentId,
          razorpayPaymentId: "pay_pass5day_1",
          razorpayOrderId: "order_rzp_pass5day_100",
          razorpaySignature: validSig,
        },
      });
    } finally {
      vi.unstubAllGlobals();
    }
    expect(verifyRes.statusCode).toBe(200);
    expect(verifyRes.json().status).toBe("activated");
    expect(verifyRes.json().planSlug).toBe("unlimited-5day-100");

    // 4. `/auth/me` immediately reflects unlocked all-models status
    const meRes = await app.inject({
      method: "GET",
      url: "/auth/me",
      headers: { cookie: passCookie },
    });
    expect(meRes.statusCode).toBe(200);
    expect(meRes.json().plan.slug).toBe("unlimited-5day-100");
    expect(meRes.json().plan.isProUnlimited).toBe(true);
    expect(meRes.json().subscription.eligibleModels).toContain("*");

    // 5. After payment: signed-in user works seamlessly on paid model `gpt-oss-120b`
    // even when Playground placeholder header is sent alongside session cookie
    const playgroundPaidCall = await app.inject({
      method: "POST",
      url: "/v1/chat/completions",
      headers: {
        cookie: passCookie,
        authorization: "Bearer pro_sk_live_playground_default",
      },
      payload: {
        model: "gpt-oss-120b",
        messages: [{ role: "user", content: "Hello after ₹100 pass!" }],
        max_tokens: 128,
      },
    });
    expect(playgroundPaidCall.statusCode).toBe(200);
    expect(playgroundPaidCall.json().choices[0].message.content).toBe("Billing test OK");
    expect(playgroundPaidCall.json().uno.billing_source).toBe("subscription_allowance");

    // 6. Real API key also unlocks unlimited usage across models with 0 wallet deduction
    const keyRes = await app.inject({
      method: "POST",
      url: "/keys",
      headers: { cookie: passCookie },
      payload: { name: "5-day pass key" },
    });
    expect(keyRes.statusCode).toBe(201);
    const passApiKey = keyRes.json().secret as string;

    for (const modelSlug of ["gpt-oss-120b", "gpt-oss-20b", "deepseek-v4.1-flash"]) {
      const apiCall = await app.inject({
        method: "POST",
        url: "/v1/chat/completions",
        headers: { authorization: `Bearer ${passApiKey}` },
        payload: {
          model: modelSlug,
          messages: [{ role: "user", content: `Verify ${modelSlug}` }],
          max_tokens: 64,
        },
      });
      expect(apiCall.statusCode).toBe(200);
      expect(apiCall.json().uno.billing_source).toBe("subscription_allowance");
    }

    expect(await walletLib.getBalance(passUserId)).toBe(0);

    // 7. Curated/Sybil models unlock under ₹100 pass, while HackClub-exclusive additions remain excluded
    expect(subLib.isModelCoveredByProUnlimited("gpt-oss-120b", ["*"], "unlimited-5day-100")).toBe(true);
    expect(subLib.isModelCoveredByProUnlimited("qwen3-8b", ["*"], "unlimited-5day-100")).toBe(true);
    expect(subLib.isModelCoveredByProUnlimited("gpt-6.2-cyber", ["*"], "unlimited-5day-100")).toBe(false);

    const hackClubOnlyCall = await app.inject({
      method: "POST",
      url: "/v1/chat/completions",
      headers: { authorization: `Bearer ${passApiKey}` },
      payload: {
        model: "gpt-6.2-cyber",
        messages: [{ role: "user", content: "Should not be free on 5-day pass" }],
        max_tokens: 64,
      },
    });
    expect(hackClubOnlyCall.statusCode).toBe(402);
  });
});
