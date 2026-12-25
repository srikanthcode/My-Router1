import type { FastifyRequest } from "fastify";
import { apiKeys } from "@pro/database";
import { ApiError } from "@pro/shared";
import { resolveApiKey, resolveSessionUser, type AuthedUser } from "./auth.js";
import { checkRateLimit } from "./ratelimit.js";

export interface AuthContext {
  user: AuthedUser;
  apiKey: (typeof apiKeys.$inferSelect) | null;
}

export function authenticateRequest(request: FastifyRequest): Promise<AuthContext>;
export function authenticateRequest(request: FastifyRequest, opts: { optional?: false }): Promise<AuthContext>;
export function authenticateRequest(request: FastifyRequest, opts: { optional: true }): Promise<AuthContext | null>;
export async function authenticateRequest(
  request: FastifyRequest,
  opts: { optional?: boolean } = {},
): Promise<AuthContext | null> {
  const rawToken = [
    request.headers["x-api-key"],
    request.headers["api-key"],
    typeof request.headers.authorization === "string"
      ? request.headers.authorization.replace(/^Bearer\s+/i, "")
      : undefined,
  ]
    .find((val): val is string => typeof val === "string" && val.trim().length > 0)
    ?.trim();

  let fromKey = null;
  if (rawToken && rawToken !== "pro_sk_live_playground_default") {
    try {
      fromKey = await resolveApiKey(request);
    } catch (err) {
      if (opts.optional && err instanceof ApiError && err.code === "invalid_api_key") {
        fromKey = null;
      } else {
        throw err;
      }
    }
  }
  if (fromKey) return { user: fromKey.user, apiKey: fromKey.apiKey };
  const session = await resolveSessionUser(request);
  if (session) return { user: session, apiKey: null };
  if (opts.optional) return null;
  const hasRealBearer = Boolean(rawToken && rawToken !== "pro_sk_live_playground_default");
  throw new ApiError(
    hasRealBearer ? "invalid_api_key" : "unauthenticated",
    hasRealBearer ? "Invalid API key provided." : "Authentication required. Use an API key or sign in.",
  );
}

export function enforceRateLimits(request: FastifyRequest, auth: AuthContext) {
  const ip = request.ip || "unknown";
  const configuredRpm = (auth.apiKey as { rateLimitRpm?: number | null } | null)?.rateLimitRpm;
  const keyLimit = typeof configuredRpm === "number" && configuredRpm > 0 ? configuredRpm : 60;
  const userLimit = Math.max(60, keyLimit);
  const ipLimit = Math.max(120, keyLimit);
  const checks = [
    { key: `ip:${ip}`, limit: ipLimit, window: 60 },
    { key: `user:${auth.user.id}`, limit: userLimit, window: 60 },
  ];
  if (auth.apiKey) checks.push({ key: `key:${auth.apiKey.id}`, limit: keyLimit, window: 60 });
  for (const c of checks) {
    const r = checkRateLimit(c.key, c.limit, c.window);
    if (!r.allowed) {
      throw new ApiError("rate_limit_exceeded", `Rate limit exceeded. Try again in ${r.retryAfterSec}s.`, { retryAfter: r.retryAfterSec });
    }
  }
}
