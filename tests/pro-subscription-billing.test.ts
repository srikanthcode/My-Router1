import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { createHmac } from "node:crypto";
import type { FastifyInstance } from "fastify";

const TEST_DB = ".data/pro-sub-billing-test-db";
process.env.DATABASE_DIR = TEST_DB;
process.env.DATABASE_URL = "";
process.env.AUTH_SECRET = "billing-sub-secret";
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
let proUserCookie = "";
let proUserId = "";

describe("Free Plan Per-Model 1M/Day Quota, Key Isolation, & ₹100 Pro Unlimited Subscription", () => {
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

    // Bind deepseek-v4.1-flash, qwen3.8-27b and gpt-4.1 to prorouter-gateway mock upstream so tests run offline deterministically
    for (const targetSlug of ["deepseek-v4.1-flash", "qwen3.8-27b", "gpt-4.1"]) {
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

    const proReg = await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: { email: "pro.user@gmail.com", password: "Password123!", name: "Pro Dev" },
    });
    proUserCookie = proReg.headers["set-cookie"]!.toString().split(";")[0]!;
    proUserId = proReg.json().user.id;
  }, 120_000);

  afterAll(async () => {
    await app?.close();
    mockUpstream?.close();
    const database = await import("@pro/database");
    await database.closeDb();
    fs.rmSync(path.resolve(TEST_DB), { recursive: true, force: true });
  });

  it("Seeds Free (₹0) and 15-Day Unlimited Pass (₹100 / $1, 15 days, non-recurring) accurately", async () => {
    const res = await app.inject({ method: "GET", url: "/plans" });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    const items = body.items as Array<any>;
    const freePlan = items.find((p) => p.slug === "free");
    const passPlan = items.find((p) => p.slug === "pro-unlimited");
    expect(freePlan.pricePaise).toBe(0);
    expect(freePlan.eligibleModels).toEqual(["deepseek-v4.1-flash", "qwen3.8-27b"]);
    expect(passPlan.name).toBe("15-Day Unlimited Pass");
    expect(passPlan.pricePaise).toBe(10000);
    expect(passPlan.priceUsdCents).toBe(100);
    expect(passPlan.durationDays).toBe(15);
    expect(passPlan.isRecurring).toBe(false);
    expect(passPlan.eligibleModels).toEqual(["deepseek-v4.1-flash", "qwen3.8-27b"]);
    expect(body.config.dailyQuotaTimezone).toBe("Asia/Kolkata");
    expect(passPlan.fairUsePolicy).toBeDefined();
  });

  it("Enforces shared 1,000,000 tokens/day across both free models and atomically across multiple API keys", async () => {
    const entitlement = await import("../apps/api/src/lib/daily-entitlement.js");

    // Consume 250,000 on DeepSeek V4.1 Flash -> 750,000 remaining across both models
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
    expect(afterFirst.timezone).toBe("Asia/Kolkata");

    // Exhaust 740,000 more on Qwen3.8-27B -> 10,000 remaining total in shared pool
    const r1 = await entitlement.reserveDailyFreeTokens({
      userId: freeUserId,
      modelSlug: "qwen3.8-27b",
      estimatedTokens: 740_000,
    });
    expect(r1.reservedTokens).toBe(740_000);
    await entitlement.settleDailyFreeTokens({
      userId: freeUserId,
      modelSlug: "qwen3.8-27b",
      reservedTokens: 740_000,
      actualTokens: 740_000,
    });

    // Concurrent race protection: 5 parallel reservations of 5,000 tokens can only succeed for remaining 10,000 total!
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
    expect(totalReservedParallel).toBe(10_000); // Never exceeds 1,000,000 limit!
    for (const r of results) {
      await entitlement.settleDailyFreeTokens({
        userId: freeUserId,
        modelSlug: "deepseek-v4.1-flash",
        reservedTokens: r.reservedTokens,
        actualTokens: r.reservedTokens,
      });
    }

    // Create 3 different API keys for the same Free user (attempt key-multiplication bypass)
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

    // Key #3 calling deepseek-v4.1-flash must be blocked with 429 free_quota_exceeded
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

    // Key #1 calling qwen3.8-27b MUST also be blocked because shared 1M daily allowance is exhausted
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

  it("Rejects forged Razorpay signature, activates ₹100 Pro Unlimited on valid verify/webhook idempotently, and prevents wallet double-credit", async () => {
    const database = await import("@pro/database");
    const subLib = await import("../apps/api/src/lib/subscription.js");
    const db = await database.getDb();

    // Create checkout order using mocked Razorpay API fetch
    const order = await subLib.createProCheckoutOrder({
      userId: proUserId,
      planSlug: "pro-unlimited",
      currency: "INR",
      idempotencyKey: "sub-order-test-1",
      fetchImpl: (async () =>
        new Response(JSON.stringify({ id: "order_rzp_mock_100" }), { status: 200 })) as any,
    });
    expect(order.amountPaise).toBe(10000); // ₹100
    expect(order.gatewayOrderId).toBe("order_rzp_mock_100");

    // 1. Invalid signature must fail 403
    const badVerify = await app.inject({
      method: "POST",
      url: "/subscriptions/verify",
      headers: { cookie: proUserCookie },
      payload: {
        paymentId: order.paymentId,
        razorpayPaymentId: "pay_rzp_1",
        razorpayOrderId: "order_rzp_mock_100",
        razorpaySignature: "invalid_forged_sig",
      },
    });
    expect(badVerify.statusCode).toBe(403);

    // 2. Valid HMAC SHA-256 signature activates subscription cleanly
    const validSig = createHmac("sha256", process.env.RAZORPAY_KEY_SECRET!)
      .update("order_rzp_mock_100|pay_rzp_1")
      .digest("hex");

    const okVerify = await app.inject({
      method: "POST",
      url: "/subscriptions/verify",
      headers: { cookie: proUserCookie },
      payload: {
        paymentId: order.paymentId,
        razorpayPaymentId: "pay_rzp_1",
        razorpayOrderId: "order_rzp_mock_100",
        razorpaySignature: validSig,
      },
    });
    expect(okVerify.statusCode).toBe(200);
    expect(okVerify.json().status).toBe("activated");
    expect(okVerify.json().planSlug).toBe("pro-unlimited");

    // Wallet balance must remain 0 (₹100 bought subscription, NOT topup wallet credit)
    const balRes = await app.inject({
      method: "GET",
      url: "/v1/account/balance",
      headers: { cookie: proUserCookie },
    });
    expect(balRes.json().balance_paise).toBe(0);
    expect(balRes.json().subscription.is_pro_unlimited).toBe(true);

    // 3. Replayed / duplicate webhook with same payment must not double-activate or fail
    const webhookBody = JSON.stringify({
      event: "payment.captured",
      payload: { payment: { entity: { id: "pay_rzp_1", order_id: "order_rzp_mock_100", status: "captured" } } },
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

  it("Covers ONLY the 2 designated eligible models under 15-Day Pass, blocks non-eligible paid models without balance, and reverts cleanly on cancel/expiry", async () => {
    const proKeyRes = await app.inject({
      method: "POST",
      url: "/keys",
      headers: { cookie: proUserCookie },
      payload: { name: "pass-15d-key" },
    });
    const proKey = proKeyRes.json().secret;

    // 1. Designated eligible model (qwen3.8-27b) works at ₹0 even past free limits
    const eligibleCall = await app.inject({
      method: "POST",
      url: "/v1/chat/completions",
      headers: { authorization: `Bearer ${proKey}` },
      payload: {
        model: "qwen3.8-27b",
        messages: [{ role: "user", content: "Test 15-Day Pass coverage" }],
      },
    });
    expect(eligibleCall.statusCode).toBe(200);
    expect(eligibleCall.json().uno.cost_paise).toBe(0);

    // 2. Non-eligible paid model (gpt-4.1) MUST NOT be unlocked by the 15-Day Pass (returns 402 with ₹0 wallet)
    const nonEligibleCall = await app.inject({
      method: "POST",
      url: "/v1/chat/completions",
      headers: { authorization: `Bearer ${proKey}` },
      payload: {
        model: "gpt-4.1",
        messages: [{ role: "user", content: "Should require paid wallet balance" }],
      },
    });
    expect(nonEligibleCall.statusCode).toBe(402);

    // 3. Fair-use hard guardrail blocks excessive context size cleanly (> 262,144 tokens) on eligible model
    const hugeContext = "word ".repeat(250000);
    const hugeRes = await app.inject({
      method: "POST",
      url: "/v1/chat/completions",
      headers: { authorization: `Bearer ${proKey}` },
      payload: {
        model: "qwen3.8-27b",
        messages: [{ role: "user", content: hugeContext }],
      },
    });
    expect(hugeRes.statusCode).toBe(400);
    expect(hugeRes.json().error.message).toContain("fair-use context guardrail");

    // 4. Admin can configure USD cents, duration days, & fair-use thresholds live
    const cfgRes = await app.inject({
      method: "PUT",
      url: "/admin/billing/config",
      headers: { cookie: adminCookie },
      payload: { proFairUseRpm: 45, proUnlimitedPriceUsdCents: 100, proUnlimitedDurationDays: 15 },
    });
    expect(cfgRes.statusCode).toBe(200);
    expect(cfgRes.json().proFairUseRpm).toBe(45);
    expect(cfgRes.json().proUnlimitedPriceUsdCents).toBe(100);
    expect(cfgRes.json().proUnlimitedDurationDays).toBe(15);

    // 5. USD checkout order honors exact $1 (100 cents)
    const subLib = await import("../apps/api/src/lib/subscription.js");
    const usdOrder = await subLib.createProCheckoutOrder({
      userId: proUserId,
      planSlug: "pro-unlimited",
      currency: "USD",
      idempotencyKey: "sub-order-usd-1",
      fetchImpl: (async () =>
        new Response(JSON.stringify({ id: "order_rzp_mock_usd_100" }), { status: 200 })) as any,
    });
    expect(usdOrder.amountPaise).toBe(100);
    expect(usdOrder.currency).toBe("USD");
    expect(usdOrder.amountFormatted).toBe("$1.00");

    // 6. Immediate cancel revokes active pass cleanly
    const cancelRes = await app.inject({
      method: "POST",
      url: "/subscriptions/cancel",
      headers: { cookie: proUserCookie },
      payload: { immediate: true },
    });
    expect(cancelRes.statusCode).toBe(200);
    expect(cancelRes.json().status).toBe("cancelled");

    const meAfterCancel = await app.inject({
      method: "GET",
      url: "/auth/me",
      headers: { cookie: proUserCookie },
    });
    expect(meAfterCancel.json().plan.slug).toBe("free");
    expect(meAfterCancel.json().plan.isProUnlimited).toBe(false);
  });
});
