import type { FastifyReply, FastifyRequest } from "fastify";
import { and, eq, gt } from "drizzle-orm";
import { apiKeys, getDb, sessions, users, astraEntitlements } from "@pro/database";
import { generateSessionToken, hashToken, ApiError, env, safeEqual } from "@pro/shared";

const SESSION_COOKIE = "uno_session";

export interface AuthedUser {
  id: string;
  email: string;
  name: string;
  role: "user" | "admin" | "support";
  status: "active" | "suspended" | "pending";
}

export async function createSession(user: AuthedUser, reply: FastifyReply, ip?: string, userAgent?: string) {
  const { token, hash } = generateSessionToken();
  const db = await getDb();
  const expiresAt = new Date(Date.now() + env.sessionTtlHours * 3600_000);
  await db.insert(sessions).values({ userId: user.id, tokenHash: hash, expiresAt, ip, userAgent });
  reply.setCookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.isProd,
    path: "/",
    expires: expiresAt,
  });
  return token;
}

export async function destroySession(request: FastifyRequest, reply: FastifyReply) {
  const token = request.cookies[SESSION_COOKIE];
  if (token) {
    const db = await getDb();
    await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
  }
  reply.clearCookie(SESSION_COOKIE, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: env.isProd,
  });
}

export async function resolveSessionUser(
  request: FastifyRequest,
  reply?: FastifyReply,
  opts?: { forceExtend?: boolean },
): Promise<AuthedUser | null> {
  const token = request.cookies[SESSION_COOKIE];
  if (!token) return null;
  const db = await getDb();
  const now = new Date();
  const rows = await db
    .select({ session: sessions, user: users })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, now)));
  const row = rows[0];
  if (!row) return null;
  if (row.user.status === "suspended") return null;

  const sessionTtlMs = env.sessionTtlHours * 3600_000;
  // Cap absolute session lifetime at 2x configured TTL so stolen tokens cannot renew forever.
  const absoluteMaxExpiresAt = row.session.createdAt.getTime() + sessionTtlMs * 2;
  if (now.getTime() >= absoluteMaxExpiresAt) {
    await db.delete(sessions).where(eq(sessions.id, row.session.id)).catch(() => {});
    return null;
  }

  const remainingMs = row.session.expiresAt.getTime() - now.getTime();
  const shouldExtend = Boolean(opts?.forceExtend) || remainingMs < sessionTtlMs * 0.5;

  if (shouldExtend) {
    const newExpiresAt = new Date(Math.min(now.getTime() + sessionTtlMs, absoluteMaxExpiresAt));
    await db
      .update(sessions)
      .set({ expiresAt: newExpiresAt, lastSeenAt: now })
      .where(eq(sessions.id, row.session.id))
      .catch(() => {});
    if (reply) {
      reply.setCookie(SESSION_COOKIE, token, {
        httpOnly: true,
        sameSite: "lax",
        secure: env.isProd,
        path: "/",
        expires: newExpiresAt,
      });
    }
  } else if (now.getTime() - row.session.lastSeenAt.getTime() > 60_000) {
    void db.update(sessions).set({ lastSeenAt: now }).where(eq(sessions.id, row.session.id));
  }

  return {
    id: row.user.id,
    email: row.user.email,
    name: row.user.name,
    role: row.user.role,
    status: row.user.status,
  };
}

/** Revoke all active sessions for a user (used on logout-all, password change, and suspension). */
export async function revokeAllUserSessions(userId: string): Promise<void> {
  const db = await getDb();
  await db.delete(sessions).where(eq(sessions.userId, userId));
}

export interface ApiKeyAuth {
  user: AuthedUser;
  apiKey: typeof apiKeys.$inferSelect;
}

/** Authenticate `Authorization: Bearer pro_sk_live_…` or `x-api-key: …` (§15). */
export async function resolveApiKey(request: FastifyRequest): Promise<ApiKeyAuth | null> {
  const authHeader = typeof request.headers.authorization === "string" ? request.headers.authorization : undefined;
  const xApiKey = typeof request.headers["x-api-key"] === "string" ? request.headers["x-api-key"] : undefined;
  const apiKeyHeader = typeof request.headers["api-key"] === "string" ? request.headers["api-key"] : undefined;

  let raw = "";
  if (xApiKey?.trim()) {
    raw = xApiKey.trim();
  } else if (apiKeyHeader?.trim()) {
    raw = apiKeyHeader.trim();
  } else if (authHeader?.trim()) {
    raw = authHeader.replace(/^Bearer\s+/i, "").trim();
  }

  if (!raw) return null;
  const db = await getDb();
  const rows = await db
    .select({ key: apiKeys, user: users })
    .from(apiKeys)
    .innerJoin(users, eq(apiKeys.userId, users.id))
    .where(eq(apiKeys.keyHash, hashToken(raw)));
  const row = rows[0];
  if (row) {
    if (row.key.revokedAt) throw new ApiError("invalid_api_key", "This API key has been revoked.");
    if (row.key.expiresAt && row.key.expiresAt < new Date()) throw new ApiError("invalid_api_key", "This API key has expired.");
    if (row.user.status === "suspended") throw new ApiError("forbidden", "Account suspended. Contact support.");
    return {
      user: {
        id: row.user.id,
        email: row.user.email,
        name: row.user.name,
        role: row.user.role,
        status: row.user.status,
      },
      apiKey: row.key,
    };
  }

  // Optional operator master key. Only exact, constant-time matches of an
  // explicitly configured PROROUTER_MASTER_KEY are accepted — never upstream provider keys.
  const adminCredentials = [process.env.PROROUTER_MASTER_KEY]
    .map((value) => value?.trim())
    .filter((value): value is string => Boolean(value && value.length >= 20));

  const isMatchedAdmin = adminCredentials.some((candidate) => safeEqual(candidate, raw));
  if (isMatchedAdmin) {
    // Fail closed: require an explicit active admin user; never elevate an arbitrary first user.
    const adminUserRows = await db
      .select()
      .from(users)
      .where(and(eq(users.role, "admin"), eq(users.status, "active")))
      .limit(1);
    const adminUser = adminUserRows[0];
    if (adminUser) {
      return {
        user: {
          id: adminUser.id,
          email: adminUser.email,
          name: adminUser.name,
          role: "admin",
          status: "active",
        },
        apiKey: {
          id: "admin-master-key",
          userId: adminUser.id,
          name: "Master Gateway Key",
          keyPrefix: raw.slice(0, 8),
          keyHash: hashToken(raw),
          status: "active",
          createdAt: new Date(),
          lastUsedAt: new Date(),
          revokedAt: null,
          expiresAt: null,
          spendPaise: 0,
          requestCount: 0,
          rateLimitRpm: 1000,
          allowedModels: [],
          allowedIps: [],
        } as unknown as typeof apiKeys.$inferSelect,
      };
    }
  }

  throw new ApiError("invalid_api_key", "Invalid API key provided.");
}

/**
 * Require a signed-in browser session (never ordinary inference API keys).
 * When allowMasterKey is true, the explicit PROROUTER_MASTER_KEY is also accepted.
 */
export async function requireSessionUser(
  request: FastifyRequest,
  opts: { allowMasterKey?: boolean } = {},
): Promise<AuthedUser> {
  if (opts.allowMasterKey) {
    const fromKey = await resolveApiKey(request);
    if (fromKey) {
      if (fromKey.apiKey.id === "admin-master-key") {
        return fromKey.user;
      }
      throw new ApiError("forbidden", "Session authentication is required for this endpoint.");
    }
  } else if (
    typeof request.headers.authorization === "string" ||
    typeof request.headers["x-api-key"] === "string" ||
    typeof request.headers["api-key"] === "string"
  ) {
    const sessionUser = await resolveSessionUser(request);
    if (sessionUser) return sessionUser;
    throw new ApiError("forbidden", "Session authentication is required for this endpoint.");
  }

  const user = await resolveSessionUser(request);
  if (!user) throw new ApiError("unauthenticated", "You must be signed in.");
  return user;
}

/** Require a signed-in user (session cookie or API key). */
export async function requireUser(request: FastifyRequest): Promise<AuthedUser> {
  const fromKey = await resolveApiKey(request);
  if (fromKey) return fromKey.user;
  const user = await resolveSessionUser(request);
  if (!user) throw new ApiError("unauthenticated", "You must be signed in.");
  return user;
}

export async function requireRole(request: FastifyRequest, roles: Array<"admin" | "support">): Promise<AuthedUser> {
  const user = await requireSessionUser(request, { allowMasterKey: true });
  if (!roles.includes(user.role as "admin" | "support")) {
    throw new ApiError("forbidden", "Administrator access required.");
  }
  return user;
}

/** Active (non-expired) GPT Astra entitlement, if any (§49). */
export async function getActiveAstra(userId: string): Promise<{ expiresAt: Date } | null> {
  const db = await getDb();
  const rows = await db
    .select()
    .from(astraEntitlements)
    .where(and(eq(astraEntitlements.userId, userId), eq(astraEntitlements.status, "active"), gt(astraEntitlements.expiresAt, new Date())));
  const row = rows[0];
  return row ? { expiresAt: row.expiresAt } : null;
}

export { SESSION_COOKIE };