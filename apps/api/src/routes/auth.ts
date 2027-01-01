import type { FastifyInstance } from "fastify";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { and, eq, or } from "drizzle-orm";
import { getDb, users, wallets, notifications, auditLogs, plans, subscriptions } from "@pro/database";
import { ApiError, env, hashPassword, isStrongPassword, verifyPassword, isValidGmail, canonicalizeEmail, generateDeterministicAccountNumber } from "@pro/shared";
import { createSession, destroySession, getActiveAstra, requireSessionUser, resolveSessionUser, revokeAllUserSessions } from "../lib/auth.js";
import { checkRateLimit } from "../lib/ratelimit.js";
import { getBalance } from "../lib/wallet.js";
import { getActiveSubscriptionState } from "../lib/subscription.js";
import {
  attachReferralAttribution,
  awardPendingReferralOnSignIn,
  clearReferralCookie,
  extractValidReferralCookieCode,
  getOrCreateReferralProfile,
  getPromotionalTokenBalance,
} from "../lib/referral.js";

const registerSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(8).max(128),
  name: z.string().max(80).optional(),
});

const DUMMY_PASSWORD_HASH = `scrypt$${"0".repeat(32)}$${"0".repeat(128)}`;

const RECOVERY_PASS_GRANTS: ReadonlyArray<{ email: string; planSlug: string; durationDays: number; note: string }> = [
  {
    email: "openchat.codes@gmail.com",
    planSlug: "unlimited-5day-100",
    durationDays: 5,
    note: "Account recovery grant — ₹100 5-Day All-Models Unlimited Pass unlocked.",
  },
];

async function maybeGrantPendingRecoveryPass(user: { id: string; email: string }): Promise<void> {
  const userCanonical = canonicalizeEmail(user.email.toLowerCase().trim());
  const grant = RECOVERY_PASS_GRANTS.find((g) => canonicalizeEmail(g.email) === userCanonical);
  if (!grant) return;

  const db = await getDb();
  const planRows = await db.select().from(plans).where(eq(plans.slug, grant.planSlug)).limit(1);
  const plan = planRows[0];
  if (!plan) return;

  const existing = await db
    .select({ id: subscriptions.id, metadata: subscriptions.metadata })
    .from(subscriptions)
    .where(and(eq(subscriptions.userId, user.id), eq(subscriptions.planId, plan.id)));

  if (existing.some((s) => (s.metadata as { recoveryGrant?: boolean } | null)?.recoveryGrant === true)) {
    return;
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + grant.durationDays * 86_400_000);
  await db.insert(subscriptions).values({
    userId: user.id,
    planId: plan.id,
    status: "active",
    lifecycleStatus: "active",
    startedAt: now,
    expiresAt,
    gateway: "manual_recovery",
    metadata: { recoveryGrant: true, note: grant.note },
  });

  await db.insert(notifications).values({
    userId: user.id,
    type: "plan_activated",
    title: "All-Models Unlimited Pass Unlocked",
    body: "Your 5-Day All-Models Unlimited Pass (137+ models) has been activated on your account.",
    href: "/dashboard/plans",
  });

  await db.insert(auditLogs).values({
    actorUserId: user.id,
    action: "subscription.recovery_grant",
    targetType: "subscription",
    targetId: user.id,
    metadata: { email: user.email, planSlug: grant.planSlug, expiresAt: expiresAt.toISOString() },
  });
}

function publicUser(u: { id: string; email: string; name: string; role: string; status: string }) {
  const accountNumber = generateDeterministicAccountNumber(u.email || u.id);
  return { id: u.id, email: u.email, name: u.name, role: u.role, status: u.status, accountNumber };
}

export async function authRoutes(app: FastifyInstance) {
  app.post("/auth/register", async (request, reply) => {
    const ip = request.ip || "unknown";
    const rl = checkRateLimit(`ip:${ip}:register`, 12, 60);
    if (!rl.allowed) throw new ApiError("rate_limit_exceeded", "Too many sign-up attempts. Try again shortly.", { retryAfter: rl.retryAfterSec });
    const body = registerSchema.parse(request.body);
    if (!isStrongPassword(body.password)) {
      throw new ApiError("invalid_request", "Password must be at least 8 characters and include a letter and a number.");
    }
    const db = await getDb();
    const email = body.email.toLowerCase().trim();
    if (!isValidGmail(email)) {
      throw new ApiError("invalid_request", "Only official standard Google Gmail accounts (@gmail.com) are allowed. Temporary emails, dot-trick aliases, and aliases with '+' are not permitted.");
    }
    const canonical = canonicalizeEmail(email);
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(or(eq(users.canonicalEmail, canonical), eq(users.email, email)))
      .limit(1);
    if (existing[0]) throw new ApiError("invalid_request", "An account with this Gmail address already exists.");

    let inserted: Array<typeof users.$inferSelect>;
    try {
      inserted = await db
        .insert(users)
        .values({
          email,
          canonicalEmail: canonical,
          passwordHash: await hashPassword(body.password),
          name: body.name ?? "",
          emailVerified: false,
        })
        .returning();
    } catch (err) {
      const msg = String((err as Error)?.message ?? "");
      const code = (err as { code?: string })?.code;
      if (code === "23505" || msg.includes("users_canonical_email_uq") || msg.includes("users_email_uq")) {
        throw new ApiError("invalid_request", "An account with this Gmail address already exists.");
      }
      throw err;
    }
    const user = inserted[0]!;
    await db.insert(wallets).values({ userId: user.id, balancePaise: 0 }).onConflictDoNothing({ target: wallets.userId });

    const freePlan = (await db.select().from(plans).where(eq(plans.slug, "free")))[0];
    if (freePlan) {
      await db.insert(subscriptions).values({ userId: user.id, planId: freePlan.id, status: "active" }).onConflictDoNothing();
    }
    await db.insert(notifications).values({
      userId: user.id,
      type: "welcome",
      title: "Welcome to ProRouter",
      body: "One API. Every Model. Create an API key to start building.",
      href: "/dashboard/keys",
    });
    await db.insert(auditLogs).values({ actorUserId: user.id, action: "auth.register", targetType: "user", targetId: user.id, ip });

    // Generate permanent referral code for new user & capture signed referral cookie (first-touch, never self-referral)
    await getOrCreateReferralProfile(user.id).catch(() => null);
    const refCode = await extractValidReferralCookieCode(request).catch(() => null);
    if (refCode) {
      await attachReferralAttribution({
        newUserId: user.id,
        newUserEmail: user.email,
        referralCode: refCode,
      }).catch(() => null);
      clearReferralCookie(reply);
    }

    const authed = { id: user.id, email: user.email, name: user.name, role: user.role, status: user.status };
    await createSession(authed, reply, ip, request.headers["user-agent"]);

    // Signup above issues an authenticated session after strict Gmail validation, canonical
    // uniqueness, and per-IP rate limiting; awardPendingReferralOnSignIn settles any pending
    // first-touch referral reward atomically without blocking signup on transient errors.
    await awardPendingReferralOnSignIn(user.id).catch(() => null);
    await maybeGrantPendingRecoveryPass(authed).catch(() => null);

    return reply.status(201).send({ user: publicUser(authed) });
  });

  app.post("/auth/login", async (request, reply) => {
    const ip = request.ip || "unknown";
    const rl = checkRateLimit(`ip:${ip}:login`, 10, 60);
    if (!rl.allowed) throw new ApiError("rate_limit_exceeded", "Too many sign-in attempts. Try again shortly.", { retryAfter: rl.retryAfterSec });
    const body = z.object({ email: z.string().email().max(254), password: z.string().min(1).max(128) }).parse(request.body);
    const db = await getDb();
    const inputEmail = body.email.toLowerCase().trim();
    const canonical = canonicalizeEmail(inputEmail);
    const candidates = await db
      .select()
      .from(users)
      .where(or(eq(users.email, inputEmail), eq(users.canonicalEmail, canonical)))
      .limit(2);
    const user = candidates.find((u) => u.email === inputEmail) ?? candidates[0];
    const ok = await verifyPassword(body.password, user?.passwordHash ?? DUMMY_PASSWORD_HASH);
    if (!user || !ok) throw new ApiError("unauthenticated", "Invalid email or password.");
    if (user.status === "suspended") throw new ApiError("forbidden", "This account has been suspended. Contact support.");
    const authed = { id: user.id, email: user.email, name: user.name, role: user.role, status: user.status };
    await createSession(authed, reply, ip, request.headers["user-agent"]);
    await db.insert(auditLogs).values({ actorUserId: user.id, action: "auth.login", targetType: "user", targetId: user.id, ip });

    // Complete any still-pending referral reward on verified sign-in (never attach a referrer to existing accounts)
    await awardPendingReferralOnSignIn(user.id).catch(() => null);
    await maybeGrantPendingRecoveryPass(authed).catch(() => null);

    return reply.send({ user: publicUser(authed) });
  });

  app.post("/auth/logout", async (request, reply) => {
    await destroySession(request, reply);
    return reply.send({ ok: true });
  });

  app.post("/auth/logout-all", async (request, reply) => {
    const user = await requireSessionUser(request);
    const ip = request.ip || "unknown";
    await revokeAllUserSessions(user.id);
    await destroySession(request, reply);
    const db = await getDb();
    await db.insert(auditLogs).values({ actorUserId: user.id, action: "auth.logout_all", targetType: "user", targetId: user.id, ip });
    return reply.send({ ok: true });
  });

  app.post("/auth/refresh", async (request, reply) => {
    const ip = request.ip || "unknown";
    const rl = checkRateLimit(`ip:${ip}:refresh`, 30, 60);
    if (!rl.allowed) throw new ApiError("rate_limit_exceeded", "Too many refresh requests. Try again shortly.", { retryAfter: rl.retryAfterSec });
    const user = await resolveSessionUser(request, reply, { forceExtend: true });
    if (!user) {
      await destroySession(request, reply);
      return reply.status(401).send({ user: null, error: { code: "unauthenticated", message: "Session expired or invalid." } });
    }
    const expiresAt = new Date(Date.now() + env.sessionTtlHours * 3600_000).toISOString();
    return reply.send({ ok: true, user: publicUser(user), expiresAt });
  });

  app.get("/auth/me", async (request, reply) => {
    const user = await resolveSessionUser(request, reply);
    if (!user) return reply.status(401).send({ user: null });
    const [balancePaise, subState, astra, promoBalance] = await Promise.all([
      getBalance(user.id),
      getActiveSubscriptionState(user.id),
      getActiveAstra(user.id),
      getPromotionalTokenBalance(user.id),
    ]);
    return reply.send({
      user: publicUser(user),
      balancePaise,
      promotionalTokens: promoBalance,
      plan: {
        slug: subState.planSlug,
        name: subState.planName,
        freeRpm: subState.freeRpm,
        queuePriority: subState.queuePriority,
        isProUnlimited: subState.isProUnlimited,
        expiresAt: subState.expiresAt,
      },
      subscription: subState,
      astra: astra ? { active: true, expiresAt: astra.expiresAt.toISOString() } : { active: false, expiresAt: null },
    });
  });

  app.patch("/auth/profile", async (request, reply) => {
    const user = await requireSessionUser(request);
    const rl = checkRateLimit(`user:${user.id}:profile`, 20, 60);
    if (!rl.allowed) throw new ApiError("rate_limit_exceeded", "Too many profile updates. Try again shortly.", { retryAfter: rl.retryAfterSec });
    const body = z.object({ name: z.string().max(80).optional() }).parse(request.body);
    const db = await getDb();
    await db.update(users).set({ name: body.name ?? "", updatedAt: new Date() }).where(eq(users.id, user.id));
    return reply.send({ ok: true });
  });

  app.post("/auth/password", async (request, reply) => {
    const user = await requireSessionUser(request);
    const rl = checkRateLimit(`user:${user.id}:password`, 5, 300);
    if (!rl.allowed) throw new ApiError("rate_limit_exceeded", "Too many password change attempts. Try again shortly.", { retryAfter: rl.retryAfterSec });
    const body = z.object({ currentPassword: z.string().min(1).max(128), newPassword: z.string().min(8).max(128) }).parse(request.body);
    if (!isStrongPassword(body.newPassword)) {
      throw new ApiError("invalid_request", "New password must be at least 8 characters and include a letter and a number.");
    }
    const db = await getDb();
    const rows = await db.select().from(users).where(eq(users.id, user.id));
    const ok = await verifyPassword(body.currentPassword, rows[0]!.passwordHash);
    if (!ok) throw new ApiError("unauthenticated", "Current password is incorrect.");
    await db.update(users).set({ passwordHash: await hashPassword(body.newPassword), updatedAt: new Date() }).where(eq(users.id, user.id));
    // Revoke all existing sessions so stolen tokens cannot survive a password change, then rotate current session.
    await revokeAllUserSessions(user.id);
    await createSession(user, reply, request.ip, request.headers["user-agent"]);
    await db.insert(auditLogs).values({ actorUserId: user.id, action: "auth.password_changed", targetType: "user", targetId: user.id, ip: request.ip || "unknown" });
    return reply.send({ ok: true });
  });

  // ── Google OAuth 2.0 (proxied same-origin via /api/auth/google*) ──────────
  const getGoogleOAuthConfig = () => {
    const clientId = (process.env.GOOGLE_CLIENT_ID || "").trim();
    const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || "").trim();
    const appOrigin = (env.isProd ? "https://www.prorouter.in" : env.webBaseUrl || "http://localhost:3000").replace(/\/+$/, "");
    const redirectUri = (process.env.GOOGLE_OAUTH_REDIRECT_URI || `${appOrigin}/api/auth/google/callback`).trim();
    return { clientId, clientSecret, appOrigin, redirectUri };
  };

  const sanitizeNextPath = (raw: unknown): string => {
    if (typeof raw !== "string") return "/dashboard";
    const trimmed = raw.trim();
    if (trimmed.startsWith("/") && !trimmed.startsWith("//") && !trimmed.startsWith("/\\")) {
      return trimmed;
    }
    return "/dashboard";
  };

  const startGoogleOAuth = async (request: any, reply: any) => {
    const { clientId, clientSecret, appOrigin, redirectUri } = getGoogleOAuthConfig();
    if (!clientId || !clientSecret) {
      return reply.redirect(`${appOrigin}/login?error=google_not_configured`);
    }
    const state = randomBytes(24).toString("base64url");
    const nextPath = sanitizeNextPath((request.query as { next?: string } | undefined)?.next);
    const cookieOpts = {
      path: "/",
      httpOnly: true,
      sameSite: "lax" as const,
      secure: env.isProd,
      maxAge: 600,
    };
    reply.setCookie("pr_oauth_state", state, cookieOpts);
    reply.setCookie("pr_oauth_next", nextPath, cookieOpts);

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: "openid email profile",
      state,
      prompt: "select_account",
    });
    return reply.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  };

  const callbackGoogleOAuth = async (request: any, reply: any) => {
    const { clientId, clientSecret, appOrigin, redirectUri } = getGoogleOAuthConfig();
    const clearOauthCookies = () => {
      reply.clearCookie("pr_oauth_state", { path: "/" });
      reply.clearCookie("pr_oauth_next", { path: "/" });
    };

    const query = (request.query || {}) as { code?: string; state?: string; error?: string };
    const nextPath = sanitizeNextPath(request.cookies?.pr_oauth_next);

    if (query.error || !query.code || !query.state) {
      clearOauthCookies();
      return reply.redirect(`${appOrigin}/login?error=google_cancelled`);
    }

    const expectedState = String(request.cookies?.pr_oauth_state || "");
    const gotBuf = Buffer.from(String(query.state), "utf8");
    const expBuf = Buffer.from(expectedState, "utf8");
    if (!expectedState || gotBuf.length !== expBuf.length || !timingSafeEqual(gotBuf, expBuf)) {
      clearOauthCookies();
      return reply.redirect(`${appOrigin}/login?error=google_state_mismatch`);
    }

    if (!clientId || !clientSecret) {
      clearOauthCookies();
      return reply.redirect(`${appOrigin}/login?error=google_not_configured`);
    }

    let tokenData: { access_token?: string };
    try {
      const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code: query.code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          grant_type: "authorization_code",
        }),
      });
      if (!tokenRes.ok) {
        clearOauthCookies();
        return reply.redirect(`${appOrigin}/login?error=google_token_failed`);
      }
      tokenData = (await tokenRes.json()) as { access_token?: string };
    } catch {
      clearOauthCookies();
      return reply.redirect(`${appOrigin}/login?error=google_token_failed`);
    }

    if (!tokenData.access_token) {
      clearOauthCookies();
      return reply.redirect(`${appOrigin}/login?error=google_token_failed`);
    }

    let profile: { email?: string; email_verified?: boolean; name?: string };
    try {
      const userRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      if (!userRes.ok) {
        clearOauthCookies();
        return reply.redirect(`${appOrigin}/login?error=google_profile_failed`);
      }
      profile = (await userRes.json()) as { email?: string; email_verified?: boolean; name?: string };
    } catch {
      clearOauthCookies();
      return reply.redirect(`${appOrigin}/login?error=google_profile_failed`);
    }

    const email = (profile.email || "").toLowerCase().trim();
    if (!email || profile.email_verified !== true) {
      clearOauthCookies();
      return reply.redirect(`${appOrigin}/login?error=google_email_unverified`);
    }

    const canonical = canonicalizeEmail(email);
    const db = await getDb();
    const ip = request.ip || "unknown";

    const existingRows = await db
      .select()
      .from(users)
      .where(or(eq(users.email, email), eq(users.canonicalEmail, canonical)))
      .limit(2);
    let user = existingRows.find((u) => u.email === email) ?? existingRows[0];

    if (!user) {
      const randomPassword = randomBytes(32).toString("base64url");
      const inserted = await db
        .insert(users)
        .values({
          email,
          canonicalEmail: canonical,
          passwordHash: await hashPassword(randomPassword),
          name: (profile.name || "").slice(0, 80),
          emailVerified: true,
        })
        .returning();
      user = inserted[0]!;
      await db.insert(wallets).values({ userId: user.id, balancePaise: 0 }).onConflictDoNothing({ target: wallets.userId });
      const freePlan = (await db.select().from(plans).where(eq(plans.slug, "free")))[0];
      if (freePlan) {
        await db.insert(subscriptions).values({ userId: user.id, planId: freePlan.id, status: "active" }).onConflictDoNothing();
      }
      await db.insert(notifications).values({
        userId: user.id,
        type: "welcome",
        title: "Welcome to ProRouter",
        body: "One API. Every Model. Create an API key to start building.",
        href: "/dashboard/keys",
      });
      await db.insert(auditLogs).values({
        actorUserId: user.id,
        action: "auth.google_register",
        targetType: "user",
        targetId: user.id,
        ip,
      });
      await getOrCreateReferralProfile(user.id).catch(() => null);
      const refCode = await extractValidReferralCookieCode(request).catch(() => null);
      if (refCode) {
        await attachReferralAttribution({ newUserId: user.id, newUserEmail: user.email, referralCode: refCode }).catch(() => null);
        clearReferralCookie(reply);
      }
    } else if (user.status === "suspended") {
      clearOauthCookies();
      return reply.redirect(`${appOrigin}/login?error=account_suspended`);
    } else if (!user.emailVerified) {
      await db.update(users).set({ emailVerified: true, updatedAt: new Date() }).where(eq(users.id, user.id)).catch(() => null);
    }

    const authed = { id: user.id, email: user.email, name: user.name, role: user.role, status: user.status };
    clearOauthCookies();
    await createSession(authed, reply, ip, request.headers["user-agent"]);
    await db.insert(auditLogs).values({
      actorUserId: user.id,
      action: "auth.google_login",
      targetType: "user",
      targetId: user.id,
      ip,
    });
    await awardPendingReferralOnSignIn(user.id).catch(() => null);
    await maybeGrantPendingRecoveryPass(authed).catch(() => null);

    return reply.redirect(`${appOrigin}${nextPath}`);
  };

  app.get("/auth/google", startGoogleOAuth);
  app.get("/api/auth/google", startGoogleOAuth);
  app.get("/auth/google/callback", callbackGoogleOAuth);
  app.get("/api/auth/google/callback", callbackGoogleOAuth);
}