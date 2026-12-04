import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import type { FastifyInstance } from "fastify";

const TEST_DB = ".data/referral-rewards-test-db";
process.env.DATABASE_DIR = TEST_DB;
process.env.DATABASE_URL = "";
process.env.AUTH_SECRET = "referral-rewards-test-secret-32-chars-min";
process.env.ENCRYPTION_KEY = "fedcba9876543210fedcba9876543210";
process.env.WEB_BASE_URL = "https://www.prorouter.in";

let app: FastifyInstance;
let mockUpstream: http.Server;
let mockBaseUrl = "";

function extractCookieValue(setCookieHeader: string | string[] | undefined, cookieName: string): string | null {
  const list = Array.isArray(setCookieHeader) ? setCookieHeader : setCookieHeader ? [setCookieHeader] : [];
  for (const item of list) {
    const firstPart = item.split(";")[0] ?? "";
    const eqIdx = firstPart.indexOf("=");
    if (eqIdx > 0 && firstPart.slice(0, eqIdx).trim() === cookieName) {
      return `${cookieName}=${firstPart.slice(eqIdx + 1).trim()}`;
    }
  }
  return null;
}

describe("Referral Rewards System (Links, Cookie Attribution, Duplicate Guards & Token Metering)", () => {
  beforeAll(async () => {
    fs.rmSync(path.resolve(TEST_DB), { recursive: true, force: true });

    mockUpstream = http.createServer(async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          id: "chatcmpl-referral-mock",
          choices: [{ message: { role: "assistant", content: "Referral token inference OK" }, finish_reason: "stop" }],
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
    const { encryptSecret, hashPassword } = await import("@pro/shared");

    const gw = (await db.select().from(database.providers).where(eq(database.providers.slug, "prorouter-gateway")))[0]!;
    await db.update(database.providers).set({ endpointUrl: mockBaseUrl, status: "active" }).where(eq(database.providers.id, gw.id));
    const enc = encryptSecret("mock-referral-key");
    await db.insert(database.providerCredentials).values({
      providerId: gw.id,
      keyName: "referral-test",
      ciphertext: enc.ciphertext,
      iv: enc.iv,
      authTag: enc.authTag,
      active: true,
    });
    process.env.PROVIDER_PROROUTER_GATEWAY_API_KEY = "mock-referral-key";
    process.env.PROVIDER_PROROUTER_GATEWAY_BASE_URL = mockBaseUrl;

    for (const targetSlug of ["gpt-oss-20b", "deepseek-v4.1-flash", "qwen3.8-27b"]) {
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

    // Seed a legacy pre-existing user BEFORE referral system interaction to confirm backward compatibility
    const [legacyUser] = await db
      .insert(database.users)
      .values({
        email: "existing.user@gmail.com",
        passwordHash: await hashPassword("Password123!"),
        name: "Existing Dev",
        role: "user",
        emailVerified: true,
      })
      .returning();
    await db.insert(database.wallets).values({ userId: legacyUser.id, balancePaise: 0 });

    const { buildApp } = await import("../apps/api/src/app.js");
    app = await buildApp();
  }, 120_000);

  afterAll(async () => {
    await app?.close();
    mockUpstream?.close();
    const database = await import("@pro/database");
    await database.closeDb();
    fs.rmSync(path.resolve(TEST_DB), { recursive: true, force: true });
  });

  let aliceCookie = "";
  let aliceId = "";
  let aliceCode = "";
  let bobId = "";

  it("Creates one stable, PII-free permanent referral link per account (both new and existing accounts)", async () => {
    const aliceReg = await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: { email: "alice.referrer@gmail.com", password: "Password123!", name: "Alice" },
    });
    expect(aliceReg.statusCode).toBe(201);
    aliceCookie = extractCookieValue(aliceReg.headers["set-cookie"], "uno_session")!;
    aliceId = aliceReg.json().user.id;

    const r1 = await app.inject({ method: "GET", url: "/referrals/me", headers: { cookie: aliceCookie } });
    expect(r1.statusCode).toBe(200);
    const body1 = r1.json();
    aliceCode = body1.referralCode;
    expect(aliceCode).toMatch(/^[A-Z2-9]{10}$/);
    expect(body1.referralUrl).toBe(`https://www.prorouter.in/r/${aliceCode}`);
    expect(body1.referralUrl).not.toContain("alice");
    expect(body1.referralUrl).not.toContain(aliceId);

    // Refresh / second session returns exact same link
    const aliceLogin = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { email: "alice.referrer@gmail.com", password: "Password123!" },
    });
    const aliceCookie2 = extractCookieValue(aliceLogin.headers["set-cookie"], "uno_session")!;
    const r2 = await app.inject({ method: "GET", url: "/referrals/me", headers: { cookie: aliceCookie2 } });
    expect(r2.json().referralCode).toBe(aliceCode);
    expect(r2.json().referralUrl).toBe(body1.referralUrl);

    // Pre-existing legacy user also receives a permanent referral link lazily
    const legacyLogin = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { email: "existing.user@gmail.com", password: "Password123!" },
    });
    const legacyCookie = extractCookieValue(legacyLogin.headers["set-cookie"], "uno_session")!;
    const legacyRef = await app.inject({ method: "GET", url: "/referrals/me", headers: { cookie: legacyCookie } });
    expect(legacyRef.statusCode).toBe(200);
    expect(legacyRef.json().referralCode).toMatch(/^[A-Z2-9]{10}$/);
  });

  it("Awards exactly 1,000,000 tokens once when Bob joins via Alice's link, preventing duplicate awards on repeat logins & concurrent callbacks", async () => {
    // Bob opens Alice's referral link
    const visit = await app.inject({ method: "GET", url: `/r/${aliceCode}` });
    expect(visit.statusCode).toBe(302);
    expect(visit.headers.location).toBe("/signup");
    const proRefCookie = extractCookieValue(visit.headers["set-cookie"], "pro_ref")!;
    expect(proRefCookie).toContain("pro_ref=");

    // Bob registers with signed cookie preserved -> auto-authenticated first sign-in
    const bobReg = await app.inject({
      method: "POST",
      url: "/auth/register",
      headers: { cookie: proRefCookie },
      payload: { email: "bob.invitee@gmail.com", password: "Password123!", name: "Bob" },
    });
    expect(bobReg.statusCode).toBe(201);
    bobId = bobReg.json().user.id;
    const bobSessionCookie = extractCookieValue(bobReg.headers["set-cookie"], "uno_session")!;

    // Bob keeps normal signup benefits (1,000,000 daily free tokens)
    const bobPromo = await app.inject({
      method: "GET",
      url: "/promotions/daily-entitlement",
      headers: { cookie: bobSessionCookie },
    });
    expect(bobPromo.json().dailyAllowanceTokens).toBe(1_000_000);

    // Alice receives exactly 1,000,000 promotional tokens (currency wallet balance stays 0!)
    const aliceMe1 = await app.inject({ method: "GET", url: "/referrals/me", headers: { cookie: aliceCookie } });
    expect(aliceMe1.json().successfulReferrals).toBe(1);
    expect(aliceMe1.json().lifetimeReferralTokensEarned).toBe(1_000_000);
    expect(aliceMe1.json().spendableReferralTokens).toBe(1_000_000);
    // Privacy check: history contains NO invitee email or userId
    expect(JSON.stringify(aliceMe1.json().history)).not.toContain("bob.invitee@gmail.com");
    expect(JSON.stringify(aliceMe1.json().history)).not.toContain(bobId);

    const aliceWallet = await app.inject({ method: "GET", url: "/wallet", headers: { cookie: aliceCookie } });
    expect(aliceWallet.json().balancePaise).toBe(0);

    // Bob logs in again + concurrent reward callbacks race -> Alice stays at 1,000,000!
    await app.inject({
      method: "POST",
      url: "/auth/login",
      headers: { cookie: proRefCookie },
      payload: { email: "bob.invitee@gmail.com", password: "Password123!" },
    });
    const refLib = await import("../apps/api/src/lib/referral.js");
    await Promise.all([
      refLib.awardPendingReferralOnSignIn(bobId),
      refLib.awardPendingReferralOnSignIn(bobId),
      refLib.awardPendingReferralOnSignIn(bobId),
    ]);

    const aliceMeAfterDup = await app.inject({ method: "GET", url: "/referrals/me", headers: { cookie: aliceCookie } });
    expect(aliceMeAfterDup.json().successfulReferrals).toBe(1);
    expect(aliceMeAfterDup.json().lifetimeReferralTokensEarned).toBe(1_000_000);
    expect(aliceMeAfterDup.json().spendableReferralTokens).toBe(1_000_000);
  });

  it("Accumulates 2,000,000 tokens for second new user, enforces first-touch attribution, blocks existing-account/self-referral abuse, and preserves deferred login award", async () => {
    // 1. Second new user Charlie clicks Alice's link, then Bob's link (first valid referral wins!), and registers
    const v1 = await app.inject({ method: "GET", url: `/r/${aliceCode}` });
    const firstCookie = extractCookieValue(v1.headers["set-cookie"], "pro_ref")!;

    const bobLogin = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { email: "bob.invitee@gmail.com", password: "Password123!" },
    });
    const bobCookie = extractCookieValue(bobLogin.headers["set-cookie"], "uno_session")!;
    const bobRef = await app.inject({ method: "GET", url: "/referrals/me", headers: { cookie: bobCookie } });
    const bobCode = bobRef.json().referralCode;

    // Clicking Bob's link while holding valid first cookie must keep Alice's cookie intact
    const v2 = await app.inject({ method: "GET", url: `/r/${bobCode}`, headers: { cookie: firstCookie } });
    expect(extractCookieValue(v2.headers["set-cookie"], "pro_ref")).toBeNull();

    const charlieReg = await app.inject({
      method: "POST",
      url: "/auth/register",
      headers: { cookie: firstCookie },
      payload: { email: "charlie.second@gmail.com", password: "Password123!", name: "Charlie" },
    });
    expect(charlieReg.statusCode).toBe(201);

    const aliceMe2 = await app.inject({ method: "GET", url: "/referrals/me", headers: { cookie: aliceCookie } });
    expect(aliceMe2.json().successfulReferrals).toBe(2);
    expect(aliceMe2.json().lifetimeReferralTokensEarned).toBe(2_000_000);
    expect(aliceMe2.json().spendableReferralTokens).toBe(2_000_000);

    // Bob got 0 because first-touch attribution belonged to Alice
    const bobMe = await app.inject({ method: "GET", url: "/referrals/me", headers: { cookie: bobCookie } });
    expect(bobMe.json().lifetimeReferralTokensEarned).toBe(0);

    // 2. Existing user opens Alice's link while logged in OR before logging in -> NO reward
    const existingLogin = await app.inject({
      method: "POST",
      url: "/auth/login",
      headers: { cookie: firstCookie },
      payload: { email: "existing.user@gmail.com", password: "Password123!" },
    });
    expect(existingLogin.statusCode).toBe(200);
    const existingCookie = extractCookieValue(existingLogin.headers["set-cookie"], "uno_session")!;
    const existingVisit = await app.inject({ method: "GET", url: `/r/${aliceCode}`, headers: { cookie: existingCookie } });
    expect(existingVisit.statusCode).toBe(302);
    expect(existingVisit.headers.location).toBe("/dashboard");

    // 3. Self-referral rejected
    const refLib = await import("../apps/api/src/lib/referral.js");
    const selfAttempt = await refLib.attachReferralAttribution({
      newUserId: aliceId,
      newUserEmail: "alice.referrer@gmail.com",
      referralCode: aliceCode,
    });
    expect(selfAttempt.attached).toBe(false);

    // 4. Invalid referral link still lets visitor register normally
    const badVisit = await app.inject({ method: "GET", url: "/r/INVALID999" });
    expect(badVisit.statusCode).toBe(302);
    expect(badVisit.headers.location).toBe("/signup");
    expect(extractCookieValue(badVisit.headers["set-cookie"], "pro_ref")).toBeNull();
    const normalReg = await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: { email: "frank.normal@gmail.com", password: "Password123!", name: "Frank" },
    });
    expect(normalReg.statusCode).toBe(201);

    // Alice still at exactly 2,000,000
    const aliceMeStill2 = await app.inject({ method: "GET", url: "/referrals/me", headers: { cookie: aliceCookie } });
    expect(aliceMeStill2.json().lifetimeReferralTokensEarned).toBe(2_000_000);

    // 5. Deferred first-sign-in attribution (simulating user registered pending OAuth / email verification) completes on first login
    const database = await import("@pro/database");
    const { hashPassword } = await import("@pro/shared");
    const db = await database.getDb();
    const [deferredUser] = await db
      .insert(database.users)
      .values({
        email: "dana.deferred@gmail.com",
        passwordHash: await hashPassword("Password123!"),
        name: "Dana",
        role: "user",
        emailVerified: true,
      })
      .returning();
    await db.insert(database.wallets).values({ userId: deferredUser.id, balancePaise: 0 });
    await refLib.attachReferralAttribution({
      newUserId: deferredUser.id,
      newUserEmail: "dana.deferred@gmail.com",
      referralCode: aliceCode,
    });

    // Not signed in yet -> status still pending, Alice still at 2,000,000
    const alicePending = await app.inject({ method: "GET", url: "/referrals/me", headers: { cookie: aliceCookie } });
    expect(alicePending.json().pendingReferrals).toBe(1);
    expect(alicePending.json().lifetimeReferralTokensEarned).toBe(2_000_000);

    // Dana's first sign-in awards the 3rd million!
    const danaLogin = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { email: "dana.deferred@gmail.com", password: "Password123!" },
    });
    expect(danaLogin.statusCode).toBe(200);
    const aliceMe3 = await app.inject({ method: "GET", url: "/referrals/me", headers: { cookie: aliceCookie } });
    expect(aliceMe3.json().successfulReferrals).toBe(3);
    expect(aliceMe3.json().pendingReferrals).toBe(0);
    expect(aliceMe3.json().lifetimeReferralTokensEarned).toBe(3_000_000);
    expect(aliceMe3.json().spendableReferralTokens).toBe(3_000_000);
  });

  it("Consumes Alice's referral tokens during real AI API requests, reducing spendable balance while keeping lifetime earnings fixed", async () => {
    const keyRes = await app.inject({
      method: "POST",
      url: "/keys",
      headers: { cookie: aliceCookie },
      payload: { name: "alice-referral-key" },
    });
    const aliceKey = keyRes.json().secret;

    // Alice calls gpt-oss-20b with ₹0 currency wallet -> covered cleanly by referral promotional tokens (1500 tokens from mock)
    const chatRes = await app.inject({
      method: "POST",
      url: "/v1/chat/completions",
      headers: { authorization: `Bearer ${aliceKey}` },
      payload: {
        model: "gpt-oss-20b",
        messages: [{ role: "user", content: "Use my earned referral tokens!" }],
        max_tokens: 512,
      },
    });
    expect(chatRes.statusCode).toBe(200);
    expect(chatRes.json().uno.billing_source).toBe("promotional_tokens");
    expect(chatRes.json().uno.cost_paise).toBe(0);

    const aliceAfterUse = await app.inject({ method: "GET", url: "/referrals/me", headers: { cookie: aliceCookie } });
    const data = aliceAfterUse.json();
    expect(data.spendableReferralTokens).toBe(3_000_000 - 1500);
    expect(data.spentReferralTokens).toBe(1500);
    // Lifetime earnings MUST NOT decrease when tokens are spent!
    expect(data.lifetimeReferralTokensEarned).toBe(3_000_000);

    // Wallet balance stays untouched at 0 paise
    const walletRes = await app.inject({ method: "GET", url: "/wallet", headers: { cookie: aliceCookie } });
    expect(walletRes.json().balancePaise).toBe(0);

    // Ledger recorded both referral_reward credits and api_usage debit
    const usageEntry = data.ledger.find((l: any) => l.reason === "api_usage");
    expect(usageEntry).toBeDefined();
    expect(usageEntry.deltaTokens).toBe(-1500);
    expect(usageEntry.balanceAfterTokens).toBe(3_000_000 - 1500);
  });
});
