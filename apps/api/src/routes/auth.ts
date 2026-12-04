import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb, users, wallets, notifications, auditLogs, plans, subscriptions } from "@pro/database";
import { ApiError, env, hashPassword, isStrongPassword, verifyPassword, isValidGmail, canonicalizeEmail, generateDeterministicAccountNumber } from "@pro/shared";
import { createSession, destroySession, getActiveAstra, requireUser, resolveSessionUser } from "../lib/auth.js";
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

function publicUser(u: { id: string; email: string; name: string; role: string; status: string }) {
  const accountNumber = generateDeterministicAccountNumber(u.email || u.id);
  return { id: u.id, email: u.email, name: u.name, role: u.role, status: u.status, accountNumber };
}

export async function authRoutes(app: FastifyInstance) {
  app.post("/auth/register", async (request, reply) => {
    const ip = request.ip || "unknown";
    const rl = checkRateLimit(`ip:${ip}:register`, 12, 60);
    if (!rl.allowed) throw new ApiError("rate_limit_exceeded", "Too many sign-up attempts. Try again shortly.");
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
    const allUsers = await db.select({ id: users.id, email: users.email }).from(users);
    const existing = allUsers.find((u) => canonicalizeEmail(u.email) === canonical || u.email === email);
    if (existing) throw new ApiError("invalid_request", "An account with this Gmail address already exists.");

    const inserted = await db.insert(users).values({ email, passwordHash: await hashPassword(body.password), name: body.name ?? "", emailVerified: false }).returning();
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

    // Signup above automatically creates an authenticated session (first sign-in complete):
    // credit referrer atomically if reward is pending; never block signup on transient failures.
    await awardPendingReferralOnSignIn(user.id).catch(() => null);

    return reply.status(201).send({ user: publicUser(authed) });
  });

  app.post("/auth/login", async (request, reply) => {
    const ip = request.ip || "unknown";
    const rl = checkRateLimit(`ip:${ip}:login`, 10, 60);
    if (!rl.allowed) throw new ApiError("rate_limit_exceeded", "Too many sign-in attempts. Try again shortly.");
    const body = z.object({ email: z.string().email(), password: z.string().min(1) }).parse(request.body);
    const db = await getDb();
    const inputEmail = body.email.toLowerCase().trim();
    const canonical = canonicalizeEmail(inputEmail);
    const candidates = await db.select({ id: users.id, email: users.email }).from(users);
    const match = candidates.find((u) => u.email === inputEmail || canonicalizeEmail(u.email) === canonical);
    const user = match ? (await db.select().from(users).where(eq(users.id, match.id)))[0] : undefined;
    const ok = await verifyPassword(body.password, user?.passwordHash ?? DUMMY_PASSWORD_HASH);
    if (!user || !ok) throw new ApiError("unauthenticated", "Invalid email or password.");
    if (user.status === "suspended") throw new ApiError("forbidden", "This account has been suspended. Contact support.");
    const authed = { id: user.id, email: user.email, name: user.name, role: user.role, status: user.status };
    await createSession(authed, reply, ip, request.headers["user-agent"]);
    await db.insert(auditLogs).values({ actorUserId: user.id, action: "auth.login", targetType: "user", targetId: user.id, ip });

    // Complete any still-pending referral reward on verified sign-in (never attach a referrer to existing accounts)
    await awardPendingReferralOnSignIn(user.id).catch(() => null);

    return reply.send({ user: publicUser(authed) });
  });

  app.post("/auth/logout", async (request, reply) => {
    await destroySession(request, reply);
    return reply.send({ ok: true });
  });

  app.post("/auth/refresh", async (request, reply) => {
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
    const user = await requireUser(request);
    const body = z.object({ name: z.string().max(80).optional() }).parse(request.body);
    const db = await getDb();
    await db.update(users).set({ name: body.name ?? "", updatedAt: new Date() }).where(eq(users.id, user.id));
    return reply.send({ ok: true });
  });

  app.post("/auth/password", async (request, reply) => {
    const user = await requireUser(request);
    const body = z.object({ currentPassword: z.string(), newPassword: z.string().min(8) }).parse(request.body);
    if (!isStrongPassword(body.newPassword)) {
      throw new ApiError("invalid_request", "New password must be at least 8 characters and include a letter and a number.");
    }
    const db = await getDb();
    const rows = await db.select().from(users).where(eq(users.id, user.id));
    const ok = await verifyPassword(body.currentPassword, rows[0]!.passwordHash);
    if (!ok) throw new ApiError("unauthenticated", "Current password is incorrect.");
    await db.update(users).set({ passwordHash: await hashPassword(body.newPassword), updatedAt: new Date() }).where(eq(users.id, user.id));
    await db.insert(auditLogs).values({ actorUserId: user.id, action: "auth.password_changed", targetType: "user", targetId: user.id });
    return reply.send({ ok: true });
  });
}