import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import cookie from "@fastify/cookie";
import { sql } from "drizzle-orm";
import { ZodError } from "zod";
import { ApiError, env, isApiError } from "@pro/shared";
import { getDb, getDbDiagnostics } from "@pro/database";
import { authRoutes } from "./routes/auth.js";
import { keyRoutes } from "./routes/keys.js";
import { catalogRoutes } from "./routes/catalog.js";
import { chatRoutes } from "./routes/chat.js";
import { messagesRoutes } from "./routes/messages.js";
import { walletRoutes } from "./routes/wallet.js";
import { promotionRoutes } from "./routes/promotions.js";
import { referralRoutes } from "./routes/referrals.js";
import { adminRoutes } from "./routes/admin.js";
import { dashboardRoutes } from "./routes/dashboard.js";
import { planRoutes } from "./routes/plans.js";
import { usageRoutes } from "./routes/usage.js";
import { eventRoutes } from "./routes/events.js";
import { randomBytes } from "node:crypto";

function getExplicitAllowedOrigins(): string[] {
  const base = [
    ...env.corsAllowedOrigins,
    env.webBaseUrl,
    env.apiBaseUrl,
    env.publicApiBaseUrl,
    "https://www.prorouter.in",
    "https://prorouter.in",
  ];
  if (!env.isProd) {
    base.push(
      "http://localhost:3000",
      "http://127.0.0.1:3000",
      "http://localhost:3100",
      "http://127.0.0.1:3100",
      "http://localhost:4000",
      "http://127.0.0.1:4000",
      "http://localhost:4100",
      "http://127.0.0.1:4100",
    );
  }
  return base;
}

function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin) return true;
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
  if (parsed.username || parsed.password) return false;
  if (env.isProd && parsed.protocol !== "https:" && !env.corsAllowedOrigins.includes(origin)) {
    return false;
  }

  for (const candidate of getExplicitAllowedOrigins()) {
    try {
      const url = new URL(candidate);
      if (url.protocol === parsed.protocol && url.host === parsed.host) return true;
    } catch {
      /* ignore malformed configured origins */
    }
  }
  return false;
}

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: env.logLevel,
    },
    trustProxy: env.trustProxyHops > 0 ? (_address: string, hop: number) => hop < env.trustProxyHops : false,
    connectionTimeout: 10_000,
    keepAliveTimeout: 65_000,
    requestTimeout: 300_000,
    bodyLimit: 4 * 1024 * 1024,
  });

  await app.register(cors, {
    origin: (origin, cb) => {
      if (isAllowedOrigin(origin)) return cb(null, true);
      cb(null, false);
    },
    credentials: true,
    allowedHeaders: ["Authorization", "Content-Type", "x-api-key", "anthropic-version", "x-request-id", "x-title", "http-referer"],
    exposedHeaders: ["x-request-id", "retry-after", "x-prorouter-usage-source"],
  });

  await app.register(cookie, { secret: env.authSecret });

  // Keep the raw body for payment webhook signature verification (§46)
  app.addContentTypeParser("application/json", { parseAs: "string" }, (req, body, done) => {
    const raw = typeof body === "string" ? body : body.toString("utf8");
    (req as { rawBody?: string }).rawBody = raw;
    if (raw.trim() === "") {
      done(null, {});
      return;
    }
    try {
      done(null, JSON.parse(raw));
    } catch {
      done(new ApiError("invalid_request", "Malformed JSON request body."), undefined);
    }
  });

  // Every request gets an id (§52)
  app.addHook("onRequest", async (request, reply) => {
    const incoming = request.headers["x-request-id"];
    const rid = typeof incoming === "string" && /^[\w-]{8,64}$/.test(incoming) ? incoming : `req_${randomBytes(12).toString("hex")}`;
    (request as { requestId?: string }).requestId = rid;
    reply.header("x-request-id", rid);
  });

  // Security headers + no-store on sensitive endpoints
  app.addHook("onSend", async (request, reply) => {
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("X-Frame-Options", "DENY");
    reply.header("Referrer-Policy", "strict-origin-when-cross-origin");
    if (env.isProd || request.protocol === "https") {
      reply.header("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
    const urlPath = request.url.split("?")[0] || "/";
    if (
      urlPath.startsWith("/auth/") ||
      urlPath.startsWith("/keys") ||
      urlPath.startsWith("/admin/") ||
      urlPath.startsWith("/api/admin/") ||
      urlPath.startsWith("/wallet")
    ) {
      if (!reply.hasHeader("Cache-Control")) {
        reply.header("Cache-Control", "no-store");
      }
    }
  });

  // CSRF hardening for cookie-authenticated mutations: enforce Origin / Sec-Fetch-Site / Referer (§45)
  app.addHook("onRequest", async (request) => {
    if (request.method === "GET" || request.method === "HEAD" || request.method === "OPTIONS") return;
    const urlPath = request.url.split("?")[0] || "/";
    if (
      urlPath === "/payments/razorpay/webhook" ||
      urlPath === "/wallet/webhook" ||
      urlPath === "/webhooks/razorpay"
    ) {
      return;
    }
    const hasApiAuthHeader = Boolean(
      request.headers.authorization || request.headers["x-api-key"] || request.headers["api-key"],
    );
    const hasSessionCookie = Boolean(
      request.cookies?.uno_session || request.headers.cookie?.includes("uno_session="),
    );
    if (hasApiAuthHeader && !hasSessionCookie) return; // Non-cookie API-key requests are not cookie CSRF targets

    const secFetchSite =
      typeof request.headers["sec-fetch-site"] === "string"
        ? request.headers["sec-fetch-site"].toLowerCase()
        : undefined;
    if (secFetchSite === "cross-site") {
      throw new ApiError("forbidden", "Cross-site request blocked.");
    }

    const origin = typeof request.headers.origin === "string" ? request.headers.origin : undefined;
    if (origin && !isAllowedOrigin(origin)) {
      throw new ApiError("forbidden", "Cross-origin request blocked.");
    }
    if (!origin && typeof request.headers.referer === "string") {
      try {
        const refOrigin = new URL(request.headers.referer).origin;
        if (!isAllowedOrigin(refOrigin)) {
          throw new ApiError("forbidden", "Cross-origin request blocked.");
        }
      } catch (e) {
        if (isApiError(e)) throw e;
        throw new ApiError("forbidden", "Cross-origin request blocked.");
      }
    }
  });

  app.setErrorHandler((err, request, reply) => {
    const rid = (request as { requestId?: string }).requestId ?? "unknown";
    if (err instanceof ZodError) {
      return reply.status(400).send({
        error: { code: "invalid_request", message: "Request validation failed.", request_id: rid, details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })) },
      });
    }
    if (isApiError(err)) {
      if (err.retryAfter !== undefined) reply.header("retry-after", String(err.retryAfter));
      if (err.status === 404) {
        request.log.debug({ code: err.code, status: err.status, rid }, "resource not found");
      } else {
        request.log.warn({ code: err.code, status: err.status, rid }, "api error");
      }
      return reply.status(err.status).send(err.toBody(rid));
    }
    const fastifyErr = err as { statusCode?: number; code?: string };
    if (fastifyErr.statusCode === 413) {
      return reply.status(413).send(new ApiError("payload_too_large", "Request body too large.").toBody(rid));
    }
    if (fastifyErr.code === "FST_ERR_CTP_INVALID_MEDIA_TYPE") {
      return reply.status(400).send(new ApiError("invalid_request", "Content-Type must be application/json.").toBody(rid));
    }
    request.log.error({ err, rid }, "unhandled error");
    return reply.status(500).send(new ApiError("internal_error", "An unexpected error occurred.").toBody(rid));
  });

  app.setNotFoundHandler((request, reply) => {
    const rid = (request as { requestId?: string }).requestId ?? "unknown";
    return reply.status(404).send({ error: { code: "not_found", message: `Route ${request.method} ${request.url} not found.`, request_id: rid } });
  });

  // ── Health / status ───────────────────────────────────────────────
  const health = async (_request: unknown, reply: any) => {
    const diag = getDbDiagnostics();
    let dbHealthy = false;
    if (diag.migrationsStatus === "ok") {
      try {
        const db = await getDb();
        await db.execute(sql`SELECT 1`);
        dbHealthy = true;
      } catch {
        dbHealthy = false;
      }
    }
    const ready = diag.migrationsStatus === "ok" && dbHealthy;
    const payload = {
      status: ready ? "ok" : "degraded",
      time: new Date().toISOString(),
      db: { engine: diag.engine, migrationsStatus: diag.migrationsStatus, connected: dbHealthy },
    };
    return reply.status(ready ? 200 : 503).send(payload);
  };
  app.get("/health", health);
  app.get("/", async () => ({ status: "ok", service: "prorouter-backend", time: new Date().toISOString() }));
  app.get("/api/health", health);

  // ── API routes ────────────────────────────────────────────────────
  await app.register(authRoutes);
  await app.register(keyRoutes);
  await app.register(catalogRoutes);
  await app.register(planRoutes);
  await app.register(chatRoutes);
  await app.register(messagesRoutes);
  await app.register(usageRoutes);
  await app.register(walletRoutes);
  await app.register(promotionRoutes);
  await app.register(referralRoutes);
  await app.register(adminRoutes);
  await app.register(dashboardRoutes);
  await app.register(eventRoutes);

  return app;
}