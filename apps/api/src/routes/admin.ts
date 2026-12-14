import type { FastifyInstance } from "fastify";
import { randomUUID } from "node:crypto";
import dns from "node:dns/promises";
import net from "node:net";
import { z } from "zod";
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { astraCampaigns, astraEntitlements, auditLogs, coupons, couponRedemptions, creditPackages, dailyFreeTokenUsage, featureFlags, giftCodeRedemptions, giftCodes, getDb, modelAliases, modelBenchmarks, modelCapabilities, modelLimits, modelPricing, modelProviders, models, notifications, paymentWebhooks, payments, plans, planVersions, pricingTiers, providerCredentials, providers, providerHealth, requests, subscriptionAllowances, subscriptions, systemSettings, users, wallets, walletTransactions, requestAttempts, pricingAuditLogs, pricingSyncLogs, providerCosts, pricingVersions, exchangeRates } from "@pro/database";
import { ApiError, DAILY_FREE_ELIGIBLE_MODELS, DAILY_QUOTA_TIMEZONE, PRO_UNLIMITED_DURATION_DAYS, PRO_UNLIMITED_PRICE_PAISE, PRO_UNLIMITED_PRICE_USD_CENTS, encryptSecret, env, formatMoney, randomCode, calculateModelPricing, calculateTokenPrice, DEFAULT_USD_TO_INR_DISPLAY_RATE, isStrictlyPromotionalEligible, generateDeterministicAccountNumber } from "@pro/shared";
import { requireRole, requireUser, revokeAllUserSessions } from "../lib/auth.js";
import { creditWallet, debitWithinTx } from "../lib/wallet.js";
import { eventHub } from "../lib/events.js";
import { applyRefundForPaymentAtomic, reconcilePaymentRecord } from "../lib/razorpay-reconciler.js";
import { getAdapter } from "../lib/pipeline.js";
import { getUsdToInrRate } from "../lib/pricing.js";
import { getNumber, loadSettings } from "../lib/settings.js";
import { checkRateLimit } from "../lib/ratelimit.js";
import { ProviderHealthMonitor, ModelProfileRegistry, IntelligentModelRouter, ModelCatalogService, BackendModelRegistry } from "@pro/routing";

const uuidParamSchema = z.object({ id: z.string().uuid() });

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split(".").map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 169 && b === 254) return true; // Link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
  if (a === 192 && b === 168) return true; // RFC1918
  if (a === 192 && b === 0 && (parts[2] === 0 || parts[2] === 2)) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a >= 224) return true; // Multicast / reserved
  return false;
}

function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.toLowerCase().replace(/^\[|\]$/g, "").split("%")[0] || "";
  if (net.isIPv4(ip)) return isPrivateOrReservedIpv4(ip);
  if (!net.isIPv6(ip)) return true;
  if (ip === "::" || ip === "::1") return true;
  if (ip.startsWith("::ffff:")) {
    return isPrivateOrReservedIpv4(ip.slice("::ffff:".length));
  }
  if (ip.startsWith("fc") || ip.startsWith("fd")) return true; // ULA
  if (/^fe[89ab]/.test(ip)) return true; // Link-local
  if (ip.startsWith("ff")) return true; // Multicast
  return false;
}

async function assertSafeProviderEndpointUrl(rawUrl: string): Promise<void> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new ApiError("invalid_request", "Invalid provider endpoint URL.");
  }
  if (parsed.username || parsed.password) {
    throw new ApiError("invalid_request", "Provider endpoint URL must not embed credentials.");
  }
  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  const isAllowedTestStub = Boolean(
    process.env.VITEST &&
      process.env.STUB_PORT &&
      parsed.protocol === "http:" &&
      hostname === "127.0.0.1" &&
      parsed.port === process.env.STUB_PORT,
  );
  if (isAllowedTestStub) return;

  if (parsed.protocol !== "https:") {
    throw new ApiError("invalid_request", "Provider endpoint URL must use HTTPS.");
  }
  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname === "metadata" ||
    hostname === "metadata.google.internal"
  ) {
    throw new ApiError("invalid_request", "Provider endpoint URL cannot target local or internal hosts.");
  }
  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new ApiError("invalid_request", "Provider endpoint URL cannot target private, loopback, or metadata IPs.");
    }
    return;
  }
  try {
    const resolved = await dns.lookup(hostname, { all: true });
    if (resolved.some((addr) => isPrivateOrReservedIp(addr.address))) {
      throw new ApiError("invalid_request", "Provider endpoint URL resolves to a private or reserved IP address.");
    }
  } catch (err) {
    if (err instanceof ApiError) throw err;
    // If DNS lookup fails (e.g., offline test environment), allow valid non-local HTTPS hostnames at save time.
  }
}

function sanitizeGatewayError(status: number, bodyText: string): string {
  try {
    const parsed = JSON.parse(bodyText) as { error?: { description?: string; code?: string; message?: string } };
    const detail = parsed?.error?.description || parsed?.error?.message || parsed?.error?.code;
    if (detail) {
      return `Razorpay refund failed (${status}): ${String(detail).replace(/<[^>]*>/g, "").slice(0, 140)}`;
    }
  } catch {
    // non-JSON response
  }
  return `Razorpay refund failed with status ${status}.`;
}

/** Run a live health check against a provider and persist the result (§43). */
export async function runHealthCheck(providerId: string) {
  const db = await getDb();
  const rows = await db.select().from(providers).where(eq(providers.id, providerId));
  const provider = rows[0];
  if (!provider) throw new ApiError("not_found", "Provider not found.");
  await assertSafeProviderEndpointUrl(provider.endpointUrl);
  const creds = await db.select().from(providerCredentials).where(eq(providerCredentials.providerId, providerId));
  const candidate = {
    linkId: "", providerId: provider.id, providerSlug: provider.slug, providerName: provider.name,
    upstreamModelId: "", linkPriority: 0, providerPriority: provider.priority,
    providerStatus: provider.status, linkStatus: "active" as const, timeoutMs: provider.timeoutMs,
    retryCount: provider.retryCount, health: null, inputPerMillion: 0, outputPerMillion: 0, isFree: false,
  };
  const adapter = await getAdapter(candidate);
  const result = await adapter.healthCheck();
  const status = result.available ? "active" : creds.length > 0 ? "degraded" : "unknown";
  await db.insert(providerHealth).values({ providerId, available: result.available, latencyMs: result.latencyMs, successRateBp: result.available ? 10000 : 0, errorRateBp: result.available ? 0 : 10000, message: result.message ?? null });
  await db.update(providers).set({ status, healthMessage: result.message ?? null, lastHealthAt: new Date(), updatedAt: new Date() }).where(eq(providers.id, providerId));
  return { available: result.available, latencyMs: result.latencyMs, message: result.message ?? null, status };
}

const providerSchema = z.object({
  name: z.string().min(1).max(64),
  slug: z.string().min(1).max(64).regex(/^[a-z0-9-]+$/),
  endpointUrl: z.string().url(),
  adapterType: z.enum(["openai", "anthropic", "openrouter", "groq", "mistral", "ollama", "custom_openai", "freemodels"]).default("openai"),
  region: z.string().max(32).default("global"),
  priority: z.number().int().min(1).max(1000).default(100),
  timeoutMs: z.number().int().min(1000).max(300000).default(60000),
  retryCount: z.number().int().min(0).max(10).default(2),
  description: z.string().max(500).default(""),
  capabilities: z.array(z.string()).default([]),
  retentionPolicy: z.string().max(64).default("zero_retention"),
});

const modelSchema = z.object({
  slug: z.string().min(1).max(96).regex(/^[a-z0-9.\-]+$/),
  name: z.string().min(1).max(96),
  description: z.string().max(1000).default(""),
  status: z.enum(["active", "coming_soon", "disabled", "archived"]).default("active"),
  isFree: z.boolean().default(false),
  contextWindow: z.number().int().min(1000).max(10_000_000).default(128000),
  maxOutputTokens: z.number().int().min(100).max(2_000_000).default(8192),
  rank: z.number().int().min(0).max(10000).default(100),
  pricingTier: z.string().min(1).max(48).regex(/^[a-z0-9-]+$/).nullable().optional(),
  inputPerMillion: z.number().int().min(0).default(0),
  outputPerMillion: z.number().int().min(0).default(0),
  reasoning: z.boolean().default(false),
  toolCalls: z.boolean().default(false),
  vision: z.boolean().default(false),
  structuredOutputs: z.boolean().default(false),
  links: z.array(z.object({ providerSlug: z.string(), providerModelId: z.string().min(1), priority: z.number().int().default(100) })).default([]),
});

const pricingTierSchema = z.object({
  slug: z.string().min(1).max(48).regex(/^[a-z0-9-]+$/),
  name: z.string().min(1).max(64),
  description: z.string().max(500).default(""),
  inputUsdCentsPerMillion: z.number().int().min(0).max(10_000_000),
  outputUsdCentsPerMillion: z.number().int().min(0).max(10_000_000),
  cachedInputUsdCentsPerMillion: z.number().int().min(0).max(10_000_000).nullable().optional(),
  sortOrder: z.number().int().min(0).max(10_000).default(100),
  active: z.boolean().default(true),
});

const pricingTierPatchSchema = z.object({
  slug: z.string().min(1).max(48).regex(/^[a-z0-9-]+$/).optional(),
  name: z.string().min(1).max(64).optional(),
  description: z.string().max(500).optional(),
  inputUsdCentsPerMillion: z.number().int().min(0).max(10_000_000).optional(),
  outputUsdCentsPerMillion: z.number().int().min(0).max(10_000_000).optional(),
  cachedInputUsdCentsPerMillion: z.number().int().min(0).max(10_000_000).nullable().optional(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
  active: z.boolean().optional(),
});

async function assertPricingTier(slug: string) {
  const db = await getDb();
  const rows = await db.select({ id: pricingTiers.id }).from(pricingTiers).where(eq(pricingTiers.slug, slug));
  if (!rows[0]) throw new ApiError("invalid_request", `Unknown pricing tier '${slug}'.`);
}

export async function adminRoutes(app: FastifyInstance) {
  // ── Overview / analytics (§56) ─────────────────────────────────────
  app.get("/admin/overview", async (request) => {
    const admin = await requireRole(request, ["admin", "support"]);
    const rl = checkRateLimit(`admin:${admin.id}:overview`, 120, 60);
    if (!rl.allowed) throw new ApiError("rate_limit_exceeded", "Too many admin requests.", { retryAfter: rl.retryAfterSec });
    const db = await getDb();
    const since = new Date(Date.now() - 30 * 86400_000);
    const [
      [userCount],
      [reqAgg],
      revenue,
      spend,
      balance,
      [redemptions],
      [ents],
      [freeReqs],
      paymentCounts,
      topModelRows,
      usdToInrRate,
    ] = await Promise.all([
      db.select({ n: sql<number>`count(*)::int` }).from(users),
      db
        .select({
          total: sql<number>`count(*)::int`,
          successCount: sql<number>`coalesce(sum(case when ${requests.status} = 'success' then 1 else 0 end),0)::int`,
          totalTokens: sql<number>`coalesce(sum(${requests.totalTokens}),0)::bigint`,
          revenuePaise: sql<number>`coalesce(sum(${requests.costPaise}),0)::bigint`,
        })
        .from(requests)
        .where(gte(requests.createdAt, since)),
      db.select({ total: sql<number>`coalesce(sum(${payments.amountPaise}),0)::bigint` }).from(payments).where(eq(payments.status, "captured")),
      db.select({ total: sql<number>`coalesce(sum(-${walletTransactions.amountPaise}),0)::bigint` }).from(walletTransactions).where(eq(walletTransactions.type, "usage")),
      db.select({ total: sql<number>`coalesce(sum(${wallets.balancePaise}),0)::bigint` }).from(wallets),
      db.select({ n: sql<number>`count(*)::int` }).from(giftCodeRedemptions),
      db.select({ n: sql<number>`count(*)::int` }).from(astraEntitlements).where(gte(astraEntitlements.expiresAt, new Date())),
      db.select({ n: sql<number>`count(*)::int` }).from(requests).where(and(gte(requests.createdAt, since), eq(requests.isFree, true))),
      db
        .select({
          captured: sql<number>`coalesce(sum(case when ${payments.status} = 'captured' then 1 else 0 end),0)::int`,
          failed: sql<number>`coalesce(sum(case when ${payments.status} = 'failed' then 1 else 0 end),0)::int`,
        })
        .from(payments),
      db
        .select({
          modelId: sql<string>`coalesce(${models.slug}, ${requests.requestedModel}, 'unknown')`,
          name: sql<string>`coalesce(max(${models.name}), max(${requests.requestedModel}), 'unknown')`,
          provider: sql<string>`coalesce(max(${providers.name}), max(${providers.slug}), 'prorouter')`,
          requests: sql<number>`count(*)::int`,
          tokens: sql<number>`coalesce(sum(${requests.totalTokens}),0)::bigint`,
          revenuePaise: sql<number>`coalesce(sum(${requests.costPaise}),0)::bigint`,
        })
        .from(requests)
        .leftJoin(models, eq(models.id, requests.modelId))
        .leftJoin(providers, eq(providers.id, requests.providerId))
        .where(gte(requests.createdAt, since))
        .groupBy(sql`coalesce(${models.slug}, ${requests.requestedModel}, 'unknown')`)
        .orderBy(desc(sql`count(*)`))
        .limit(10),
      getUsdToInrRate(),
    ]);

    const totalReqs = reqAgg?.total ?? 0;
    const successReqs = reqAgg?.successCount ?? 0;
    const capturedCount = paymentCounts[0]?.captured ?? 0;
    const failedCount = paymentCounts[0]?.failed ?? 0;
    const totalPaymentAttempts = capturedCount + failedCount;

    return {
      users: userCount?.n ?? 0,
      totalUsers: userCount?.n ?? 0,
      requests30d: totalReqs,
      successRequests30d: successReqs,
      successRatePercent: totalReqs > 0 ? Number(((successReqs / totalReqs) * 100).toFixed(2)) : 100,
      totalTokens30d: Number(reqAgg?.totalTokens ?? 0),
      freeRequests30d: freeReqs?.n ?? 0,
      revenuePaise: Number(revenue[0]?.total ?? 0),
      revenueFormatted: formatMoney(Number(revenue[0]?.total ?? 0)),
      usageRevenuePaise30d: Number(reqAgg?.revenuePaise ?? 0),
      usdToInrRate,
      creditsConsumedPaise: Number(spend[0]?.total ?? 0),
      walletBalancePaise: Number(balance[0]?.total ?? 0),
      astraRedemptions: redemptions?.n ?? 0,
      activeAstraUsers: ents?.n ?? 0,
      capturedPaymentsCount: capturedCount,
      failedPaymentsCount: failedCount,
      paymentSuccessRatePercent: totalPaymentAttempts > 0 ? Number(((capturedCount / totalPaymentAttempts) * 100).toFixed(1)) : 100,
      topModels: topModelRows.map((m) => ({
        modelId: m.modelId,
        name: m.name,
        provider: m.provider,
        requests: m.requests,
        tokens: Number(m.tokens),
        revenuePaise: Number(m.revenuePaise),
      })),
    };
  });

  app.get("/admin/requests", async (request) => {
    await requireRole(request, ["admin", "support"]);
    const q = z.object({ limit: z.coerce.number().int().min(1).max(200).default(50) }).parse(request.query ?? {});
    const db = await getDb();
    const rows = await db.select({ r: requests, u: email(users), m: slug(models), p: slug(providers) }).from(requests)
      .leftJoin(users, eq(users.id, requests.userId))
      .leftJoin(models, eq(models.id, requests.modelId))
      .leftJoin(providers, eq(providers.id, requests.providerId))
      .orderBy(desc(requests.createdAt)).limit(q.limit);
    return { items: rows.map((x) => ({ id: x.r.id, createdAt: x.r.createdAt.toISOString(), user: x.u, model: x.m, provider: x.p, status: x.r.status, httpStatus: x.r.httpStatus, latencyMs: x.r.latencyMs, costPaise: x.r.costPaise, tokens: x.r.totalTokens, errorCode: x.r.errorCode })) };
  });

  // ── Providers (§42) ────────────────────────────────────────────────
  app.get("/admin/providers", async (request) => {
    await requireRole(request, ["admin", "support"]);
    const db = await getDb();
    const rows = await db.select().from(providers).orderBy(providers.priority);
    const creds = await db.select().from(providerCredentials);
    return { items: rows.map((p) => ({ ...p, hasCredential: creds.some((c) => c.providerId === p.id), createdAt: p.createdAt.toISOString(), updatedAt: p.updatedAt.toISOString() })) };
  });

  app.post("/admin/providers", async (request, reply) => {
    const admin = await requireRole(request, ["admin"]);
    const body = providerSchema.parse(request.body);
    await assertSafeProviderEndpointUrl(body.endpointUrl);
    const db = await getDb();
    const rows = await db.insert(providers).values(body).returning();
    await db.insert(auditLogs).values({ actorUserId: admin.id, action: "provider.create", targetType: "provider", targetId: rows[0].id, metadata: { slug: body.slug } });
    return reply.status(201).send({ provider: rows[0] });
  });

  app.patch("/admin/providers/:id", async (request) => {
    const admin = await requireRole(request, ["admin"]);
    const { id } = uuidParamSchema.parse(request.params);
    const body = providerSchema.partial().parse(request.body);
    if (body.endpointUrl) await assertSafeProviderEndpointUrl(body.endpointUrl);
    const db = await getDb();
    const rows = await db.update(providers).set({ ...body, updatedAt: new Date() }).where(eq(providers.id, id)).returning();
    if (!rows[0]) throw new ApiError("not_found", "Provider not found.");
    await db.insert(auditLogs).values({ actorUserId: admin.id, action: "provider.update", targetType: "provider", targetId: id, metadata: body as Record<string, unknown> });
    return { provider: rows[0] };
  });

  // Store an encrypted credential — value never returned again (§42)
  app.put("/admin/providers/:id/credential", async (request) => {
    const admin = await requireRole(request, ["admin"]);
    const { id } = uuidParamSchema.parse(request.params);
    const body = z.object({ apiKey: z.string().min(1).max(512) }).parse(request.body);
    const db = await getDb();
    const prov = await db.select().from(providers).where(eq(providers.id, id));
    if (!prov[0]) throw new ApiError("not_found", "Provider not found.");
    const enc = encryptSecret(body.apiKey);
    await db.insert(providerCredentials).values({ providerId: id, keyName: "default", ciphertext: enc.ciphertext, iv: enc.iv, authTag: enc.authTag, active: true })
      .onConflictDoUpdate({ target: [providerCredentials.providerId, providerCredentials.keyName], set: { ciphertext: enc.ciphertext, iv: enc.iv, authTag: enc.authTag, active: true } });
    await db.insert(auditLogs).values({ actorUserId: admin.id, action: "provider.credential_set", targetType: "provider", targetId: id });
    return { ok: true, message: "Credential stored encrypted." };
  });

  app.post("/admin/providers/:id/check", async (request) => {
    await requireRole(request, ["admin", "support"]);
    const { id } = uuidParamSchema.parse(request.params);
    return runHealthCheck(id);
  });

  // ── Models (§41) ───────────────────────────────────────────────────
  app.get("/admin/models", async (request) => {
    await requireRole(request, ["admin", "support"]);
    const db = await getDb();
    const rows = await db
      .select({ m: models, p: modelPricing, t: pricingTiers })
      .from(models)
      .leftJoin(modelPricing, eq(modelPricing.modelId, models.id))
      .leftJoin(pricingTiers, eq(pricingTiers.slug, models.pricingTier))
      .orderBy(models.rank);
    return { items: rows.map((r) => ({ ...r.m, pricing: r.p, tier: r.t })) };
  });

  app.post("/admin/models", async (request, reply) => {
    const admin = await requireRole(request, ["admin"]);
    const body = modelSchema.parse(request.body);
    const db = await getDb();
    const exists = await db.select({ id: models.id }).from(models).where(eq(models.slug, body.slug));
    if (exists[0]) throw new ApiError("invalid_request", "A model with this slug already exists.");
    const pricingTier = body.pricingTier ?? null;
    if (pricingTier) await assertPricingTier(pricingTier);
    const [model] = await db.insert(models).values({ slug: body.slug, name: body.name, description: body.description, status: body.status, isFree: body.isFree, contextWindow: body.contextWindow, maxOutputTokens: body.maxOutputTokens, rank: body.rank, pricingTier, type: "chat" }).returning();
    if (!pricingTier) {
      await db.insert(modelPricing).values({ modelId: model!.id, inputPerMillion: body.inputPerMillion, outputPerMillion: body.outputPerMillion, currency: "INR" });
    }
    await db.insert(modelCapabilities).values({ modelId: model!.id, reasoning: body.reasoning, toolCalls: body.toolCalls, vision: body.vision, structuredOutputs: body.structuredOutputs, streaming: true, jsonMode: true });
    if (body.isFree) await db.insert(modelLimits).values({ modelId: model!.id, perMinute: 1, perHour: 30, perDay: 200, concurrency: 1, queuePriority: 5 });
    for (const link of body.links) {
      const prov = (await db.select().from(providers).where(eq(providers.slug, link.providerSlug)))[0];
      if (!prov) continue;
      await db.insert(modelProviders).values({ modelId: model!.id, providerId: prov.id, providerModelId: link.providerModelId, priority: link.priority, status: "active" }).onConflictDoNothing();
    }
    await db.insert(auditLogs).values({ actorUserId: admin.id, action: "model.create", targetType: "model", targetId: model!.id, metadata: { slug: body.slug } });
    return reply.status(201).send({ model });
  });

  app.patch("/admin/models/:id", async (request) => {
    const admin = await requireRole(request, ["admin"]);
    const { id } = uuidParamSchema.parse(request.params);
    const body = z.object({
      name: z.string().optional(), description: z.string().optional(), status: z.enum(["active", "coming_soon", "disabled", "archived"]).optional(),
      isFree: z.boolean().optional(), rank: z.number().int().optional(), contextWindow: z.number().int().optional(),
      pricingTier: z.string().min(1).max(48).regex(/^[a-z0-9-]+$/).nullable().optional(),
      inputPerMillion: z.number().int().min(0).optional(), outputPerMillion: z.number().int().min(0).optional(),
    }).parse(request.body);
    const db = await getDb();
    const { inputPerMillion, outputPerMillion, pricingTier, ...modelFields } = body;
    if (pricingTier) await assertPricingTier(pricingTier);
    const updated = await db.update(models).set({ ...modelFields, ...(pricingTier !== undefined && { pricingTier }), updatedAt: new Date() }).where(eq(models.id, id)).returning();
    if (!updated[0]) throw new ApiError("not_found", "Model not found.");
    if (inputPerMillion !== undefined || outputPerMillion !== undefined) {
      await db.update(modelPricing).set({ ...(inputPerMillion !== undefined && { inputPerMillion }), ...(outputPerMillion !== undefined && { outputPerMillion }) }).where(eq(modelPricing.modelId, id));
    }
    await db.insert(auditLogs).values({ actorUserId: admin.id, action: "model.update", targetType: "model", targetId: id, metadata: body as Record<string, unknown> });
    return { model: updated[0] };
  });

  // ── Pricing tiers ──────────────────────────────────────────────────
  app.get("/admin/pricing-tiers", async (request) => {
    await requireRole(request, ["admin", "support"]);
    const db = await getDb();
    const items = await db.select().from(pricingTiers).orderBy(pricingTiers.sortOrder);
    const usdToInrRate = await getNumber("USD_TO_INR_RATE", 97);
    return { items, usdToInrRate };
  });

  app.post("/admin/pricing-tiers", async (request, reply) => {
    const admin = await requireRole(request, ["admin"]);
    const body = pricingTierSchema.parse(request.body);
    const db = await getDb();
    const exists = await db.select({ id: pricingTiers.id }).from(pricingTiers).where(eq(pricingTiers.slug, body.slug));
    if (exists[0]) throw new ApiError("invalid_request", "A pricing tier with this slug already exists.");
    const [tier] = await db.insert(pricingTiers).values(body).returning();
    await db.insert(auditLogs).values({ actorUserId: admin.id, action: "pricing_tier.create", targetType: "pricing_tier", targetId: tier!.id, metadata: { slug: body.slug } });
    return reply.status(201).send({ tier });
  });

  app.patch("/admin/pricing-tiers/:id", async (request) => {
    const admin = await requireRole(request, ["admin"]);
    const { id } = uuidParamSchema.parse(request.params);
    const body = pricingTierPatchSchema.parse(request.body);
    const db = await getDb();
    const rows = await db.update(pricingTiers).set({ ...body, updatedAt: new Date() }).where(eq(pricingTiers.id, id)).returning();
    if (!rows[0]) throw new ApiError("not_found", "Pricing tier not found.");
    await db.insert(auditLogs).values({ actorUserId: admin.id, action: "pricing_tier.update", targetType: "pricing_tier", targetId: id, metadata: body as Record<string, unknown> });
    return { tier: rows[0] };
  });

  // ── Users (§3) ─────────────────────────────────────────────────────
  app.get("/admin/users", async (request) => {
    await requireRole(request, ["admin", "support"]);
    const q = z
      .object({
        q: z.string().max(120).optional(),
        limit: z.coerce.number().int().min(1).max(200).default(50),
      })
      .parse(request.query ?? {});
    const db = await getDb();
    let userRows;
    if (q.q && q.q.trim()) {
      const escaped = q.q.trim().toLowerCase().replace(/[\\%_]/g, "\\$&");
      const pattern = `%${escaped}%`;
      userRows = await db
        .select()
        .from(users)
        .where(sql`lower(${users.email}) LIKE ${pattern} ESCAPE '\\'`)
        .orderBy(desc(users.createdAt))
        .limit(q.limit);
    } else {
      userRows = await db.select().from(users).orderBy(desc(users.createdAt)).limit(q.limit);
    }

    const userIds = userRows.map((u) => u.id);
    const balanceMap = new Map<string, number>();
    const planMap = new Map<string, string>();
    if (userIds.length > 0) {
      const [walletRows, subRows] = await Promise.all([
        db
          .select({ userId: wallets.userId, balancePaise: wallets.balancePaise })
          .from(wallets)
          .where(inArray(wallets.userId, userIds)),
        db
          .select({ userId: subscriptions.userId, planSlug: plans.slug })
          .from(subscriptions)
          .innerJoin(plans, eq(subscriptions.planId, plans.id))
          .where(and(inArray(subscriptions.userId, userIds), eq(subscriptions.status, "active"))),
      ]);
      for (const w of walletRows) balanceMap.set(w.userId, w.balancePaise);
      for (const s of subRows) planMap.set(s.userId, s.planSlug);
    }

    const enriched = userRows.map((u) => ({
      id: u.id,
      accountNumber: generateDeterministicAccountNumber(u.email || u.id),
      email: u.email,
      name: u.name,
      role: u.role,
      status: u.status,
      balancePaise: balanceMap.get(u.id) ?? 0,
      plan: planMap.get(u.id) ?? "free",
      createdAt: u.createdAt.toISOString(),
    }));
    return { items: enriched, users: enriched };
  });

  app.patch("/admin/users/:id", async (request) => {
    const admin = await requireRole(request, ["admin", "support"]);
    const { id } = uuidParamSchema.parse(request.params);
    const body = z.object({ status: z.enum(["active", "suspended", "pending"]).optional(), role: z.enum(["user", "admin", "support"]).optional() }).parse(request.body);
    if (body.role && admin.role !== "admin") throw new ApiError("forbidden", "Only admins can change roles.");
    if (body.role && id === admin.id) throw new ApiError("invalid_request", "You cannot change your own role.");
    const db = await getDb();
    const existingRows = await db.select().from(users).where(eq(users.id, id));
    const target = existingRows[0];
    if (!target) throw new ApiError("not_found", "User not found.");
    if (target.role === "admin" && admin.role !== "admin") {
      throw new ApiError("forbidden", "Only admins can modify admin accounts.");
    }
    const rows = await db.update(users).set({ ...body, updatedAt: new Date() }).where(eq(users.id, id)).returning();
    if (!rows[0]) throw new ApiError("not_found", "User not found.");
    if (body.status === "suspended") {
      await revokeAllUserSessions(id);
    }
    await db.insert(auditLogs).values({ actorUserId: admin.id, action: "user.update", targetType: "user", targetId: id, metadata: body as Record<string, unknown> });
    return { user: { id: rows[0].id, email: rows[0].email, status: rows[0].status, role: rows[0].role } };
  });

  // Manual wallet adjustment (§18) — atomic via creditWallet / debitWithinTx
  app.post("/admin/users/:id/wallet", async (request) => {
    const admin = await requireRole(request, ["admin"]);
    const { id } = uuidParamSchema.parse(request.params);
    const body = z.object({ amountPaise: z.number().int().min(-1_000_000_000).max(1_000_000_000).refine((n) => n !== 0, "Amount cannot be zero"), reason: z.string().min(3).max(200) }).parse(request.body);
    const db = await getDb();
    const target = await db.select().from(users).where(eq(users.id, id));
    if (!target[0]) throw new ApiError("not_found", "User not found.");
    const idempotencyKey = `adj:${admin.id}:${randomUUID()}`;
    if (body.amountPaise > 0) {
      await creditWallet({ userId: id, amountPaise: body.amountPaise, type: "adjustment", reference: `admin:${admin.id}`, idempotencyKey, metadata: { reason: body.reason } });
    } else if (body.amountPaise < 0) {
      const debitRes = await db.transaction((tx: any) =>
        debitWithinTx(tx, {
          userId: id,
          amountPaise: Math.abs(body.amountPaise),
          type: "adjustment",
          reference: `admin:${admin.id}`,
          idempotencyKey,
          metadata: { reason: body.reason },
        }),
      );
      if (!debitRes.deduped && debitRes.deductedPaise > 0) {
        eventHub.publish(id, "wallet.balance.updated", {
          balancePaise: debitRes.balancePaise,
          balanceFormatted: formatMoney(debitRes.balancePaise),
          currency: "INR",
        });
      }
    }
    await db.insert(auditLogs).values({ actorUserId: admin.id, action: "wallet.adjust", targetType: "user", targetId: id, metadata: { amountPaise: body.amountPaise, reason: body.reason } });
    const w = await db.select().from(wallets).where(eq(wallets.userId, id));
    return { balancePaise: w[0]?.balancePaise ?? 0 };
  });

  // ── Astra campaign & codes (§27) ───────────────────────────────────
  app.get("/admin/promotions/astra", async (request) => {
    await requireRole(request, ["admin", "support"]);
    const db = await getDb();
    const campaign = (await db.select().from(astraCampaigns).orderBy(desc(astraCampaigns.createdAt)))[0];
    if (!campaign) return { campaign: null, stats: null, codes: [] };
    const [codeCount] = await db.select({ n: sql<number>`count(*)::int` }).from(giftCodes).where(eq(giftCodes.campaignId, campaign.id));
    const [redCount] = await db.select({ n: sql<number>`count(*)::int` }).from(giftCodeRedemptions).where(eq(giftCodeRedemptions.campaignId, campaign.id));
    const [activeUsers] = await db.select({ n: sql<number>`count(*)::int` }).from(astraEntitlements).where(and(eq(astraEntitlements.campaignId, campaign.id), eq(astraEntitlements.status, "active"), gte(astraEntitlements.expiresAt, new Date())));
    const codes = await db.select().from(giftCodes).where(eq(giftCodes.campaignId, campaign.id)).orderBy(desc(giftCodes.createdAt)).limit(200);
    return {
      campaign,
      stats: { totalCodes: codeCount?.n ?? 0, totalRedemptions: redCount?.n ?? 0, activeAstraUsers: activeUsers?.n ?? 0, conversions: codeCount?.n ? Math.round(((redCount?.n ?? 0) / codeCount.n) * 100) : 0 },
      codes: codes.map((c) => ({ id: c.id, code: c.code, status: c.status, redemptions: c.redemptionCount, maxRedemptions: c.maxRedemptions, ownerUserId: c.ownerUserId, createdAt: c.createdAt.toISOString() })),
    };
  });

  app.patch("/admin/promotions/astra", async (request) => {
    const admin = await requireRole(request, ["admin"]);
    const body = z.object({
      active: z.boolean().optional(), originalPricePaise: z.number().int().min(0).optional(), discountPercent: z.number().int().min(0).max(100).optional(),
      promoPricePaise: z.number().int().min(0).optional(), trialDays: z.number().int().min(1).max(365).optional(),
      endsAt: z.string().datetime().nullable().optional(), allowMultiRedeem: z.boolean().optional(), maxRedemptionsPerCode: z.number().int().min(1).nullable().optional(),
    }).parse(request.body);
    const db = await getDb();
    const campaign = (await db.select().from(astraCampaigns).orderBy(desc(astraCampaigns.createdAt)))[0];
    if (!campaign) throw new ApiError("not_found", "No campaign configured.");
    const rows = await db.update(astraCampaigns).set({ ...body, endsAt: body.endsAt === null ? null : body.endsAt ? new Date(body.endsAt) : undefined, updatedAt: new Date() }).where(eq(astraCampaigns.id, campaign.id)).returning();
    await db.insert(auditLogs).values({ actorUserId: admin.id, action: "campaign.update", targetType: "astra_campaign", targetId: campaign.id, metadata: body as Record<string, unknown> });
    await loadSettings(true);
    return { campaign: rows[0] };
  });

  app.post("/admin/promotions/astra/codes", async (request) => {
    const admin = await requireRole(request, ["admin"]);
    const body = z.object({ count: z.number().int().min(1).max(500), ownerUserId: z.string().uuid().nullable().optional(), maxRedemptions: z.number().int().min(1).nullable().optional() }).parse(request.body);
    const db = await getDb();
    const campaign = (await db.select().from(astraCampaigns).orderBy(desc(astraCampaigns.createdAt)))[0];
    if (!campaign) throw new ApiError("not_found", "No campaign configured.");
    const created: string[] = [];
    for (let i = 0; i < body.count; i++) {
      let code = "";
      for (let attempt = 0; attempt < 10; attempt++) {
        code = `PRO-${randomCode(6)}`;
        const clash = await db.select({ id: giftCodes.id }).from(giftCodes).where(eq(giftCodes.code, code));
        if (!clash[0]) break;
      }
      await db.insert(giftCodes).values({ campaignId: campaign.id, code, ownerUserId: body.ownerUserId ?? null, maxRedemptions: body.maxRedemptions ?? null, status: "active" });
      created.push(code);
    }
    await db.insert(auditLogs).values({ actorUserId: admin.id, action: "codes.generate", targetType: "astra_campaign", targetId: campaign.id, metadata: { count: body.count } });
    return { created, count: created.length };
  });

  app.patch("/admin/promotions/astra/codes/:id", async (request) => {
    const admin = await requireRole(request, ["admin"]);
    const { id } = uuidParamSchema.parse(request.params);
    const body = z.object({ status: z.enum(["active", "suspended", "revoked"]) }).parse(request.body);
    const db = await getDb();
    const rows = await db.update(giftCodes).set({ status: body.status }).where(eq(giftCodes.id, id)).returning();
    if (!rows[0]) throw new ApiError("not_found", "Code not found.");
    await db.insert(auditLogs).values({ actorUserId: admin.id, action: "code.status", targetType: "gift_code", targetId: id, metadata: { status: body.status } });
    return { code: rows[0] };
  });

  // ── Plans, versions, coupons, packages, settings, flags ────────────
  const getPlansAdminHandler = async (request: any) => {
    await requireRole(request, ["admin", "support"]);
    const db = await getDb();
    const [planList, versionList] = await Promise.all([
      db.select().from(plans).orderBy(plans.sortOrder),
      db.select().from(planVersions).orderBy(desc(planVersions.version)).limit(100),
    ]);
    return { items: planList, versions: versionList };
  };
  app.get("/admin/plans", getPlansAdminHandler);
  app.get("/api/admin/plans", getPlansAdminHandler);

  const createPlanHandler = async (request: any) => {
    const admin = await requireRole(request, ["admin"]);
    const body = z
      .object({
        slug: z.string().min(2).max(64).regex(/^[a-z0-9-]+$/),
        name: z.string().min(2).max(96),
        tagline: z.string().max(240).default(""),
        pricePaise: z.number().int().min(0).max(50_000_000),
        period: z.string().min(1).max(32).default("month"),
        durationDays: z.number().int().min(1).max(3650).default(30),
        monthlyAllowancePaise: z.number().int().min(0).max(50_000_000).default(0),
        monthlyTokenLimit: z.number().int().min(0).nullable().optional(),
        isCustom: z.boolean().default(false),
        billingMode: z.enum(["free_daily", "metered_allowance", "wallet_only", "hybrid", "enterprise_custom"]).default("metered_allowance"),
        freeRpm: z.number().int().min(1).default(30),
        freeRph: z.number().int().min(1).default(600),
        freeRpd: z.number().int().min(1).default(5000),
        concurrency: z.number().int().min(1).default(5),
        queuePriority: z.number().int().min(1).max(10).default(2),
        features: z.array(z.string()).default([]),
        eligibleModels: z.array(z.string()).default([]),
        fairUsePolicy: z.record(z.string(), z.unknown()).default({}),
        active: z.boolean().default(true),
        sortOrder: z.number().int().min(0).max(1000).default(100),
        changeReason: z.string().max(240).default("Admin created plan"),
      })
      .parse(request.body);
    const db = await getDb();
    const existing = await db.select({ id: plans.id }).from(plans).where(eq(plans.slug, body.slug));
    if (existing[0]) throw new ApiError("invalid_request", `Plan '${body.slug}' already exists.`);
    const now = new Date();
    const [created] = await db
      .insert(plans)
      .values({
        slug: body.slug,
        name: body.name,
        tagline: body.tagline,
        pricePaise: body.pricePaise,
        period: body.period,
        durationDays: body.durationDays,
        monthlyAllowancePaise: body.monthlyAllowancePaise,
        monthlyTokenLimit: body.monthlyTokenLimit ?? null,
        isCustom: body.isCustom,
        billingMode: body.billingMode,
        version: 1,
        effectiveAt: now,
        freeRpm: body.freeRpm,
        freeRph: body.freeRph,
        freeRpd: body.freeRpd,
        concurrency: body.concurrency,
        queuePriority: body.queuePriority,
        features: body.features,
        eligibleModels: body.eligibleModels,
        fairUsePolicy: body.fairUsePolicy,
        active: body.active,
        sortOrder: body.sortOrder,
      })
      .returning();
    await db.insert(planVersions).values({
      planId: created.id,
      version: 1,
      name: created.name,
      tagline: created.tagline,
      pricePaise: created.pricePaise,
      monthlyAllowancePaise: created.monthlyAllowancePaise,
      durationDays: created.durationDays,
      eligibleModels: created.eligibleModels,
      fairUsePolicy: created.fairUsePolicy,
      effectiveAt: now,
      createdByUserId: admin.id,
      changeReason: body.changeReason,
    });
    await db.insert(auditLogs).values({
      actorUserId: admin.id,
      action: "plan.create",
      targetType: "plan",
      targetId: created.id,
      metadata: body as Record<string, unknown>,
    });
    return { plan: created };
  };
  app.post("/admin/plans", createPlanHandler);
  app.post("/api/admin/plans", createPlanHandler);

  const updatePlanHandler = async (request: any) => {
    const admin = await requireRole(request, ["admin"]);
    const { id } = uuidParamSchema.parse(request.params);
    const body = z
      .object({
        name: z.string().min(2).max(96).optional(),
        tagline: z.string().max(240).optional(),
        pricePaise: z.number().int().min(0).max(50_000_000).optional(),
        period: z.string().min(1).max(32).optional(),
        durationDays: z.number().int().min(1).max(3650).optional(),
        monthlyAllowancePaise: z.number().int().min(0).max(50_000_000).optional(),
        monthlyTokenLimit: z.number().int().min(0).nullable().optional(),
        isCustom: z.boolean().optional(),
        billingMode: z.enum(["free_daily", "metered_allowance", "wallet_only", "hybrid", "enterprise_custom"]).optional(),
        freeRpm: z.number().int().min(1).optional(),
        freeRph: z.number().int().min(1).optional(),
        freeRpd: z.number().int().min(1).optional(),
        concurrency: z.number().int().min(1).optional(),
        queuePriority: z.number().int().min(1).max(10).optional(),
        active: z.boolean().optional(),
        sortOrder: z.number().int().min(0).max(1000).optional(),
        features: z.array(z.string()).optional(),
        eligibleModels: z.array(z.string()).optional(),
        fairUsePolicy: z.record(z.string(), z.unknown()).optional(),
        changeReason: z.string().max(240).optional(),
      })
      .parse(request.body);
    const db = await getDb();
    const existingRows = await db.select().from(plans).where(eq(plans.id, id));
    const current = existingRows[0];
    if (!current) throw new ApiError("not_found", "Plan not found.");

    const { changeReason, ...patchFields } = body;
    const commercialChanged =
      (body.pricePaise !== undefined && body.pricePaise !== current.pricePaise) ||
      (body.monthlyAllowancePaise !== undefined && body.monthlyAllowancePaise !== current.monthlyAllowancePaise) ||
      (body.durationDays !== undefined && body.durationDays !== current.durationDays) ||
      body.eligibleModels !== undefined;
    const nextVersion = commercialChanged ? (current.version ?? 1) + 1 : current.version ?? 1;
    const effectiveAt = new Date();

    const rows = await db
      .update(plans)
      .set({
        ...patchFields,
        version: nextVersion,
        ...(commercialChanged ? { effectiveAt } : {}),
      })
      .where(eq(plans.id, id))
      .returning();
    const updated = rows[0];

    if (commercialChanged) {
      await db.insert(planVersions).values({
        planId: updated.id,
        version: nextVersion,
        name: updated.name,
        tagline: updated.tagline,
        pricePaise: updated.pricePaise,
        monthlyAllowancePaise: updated.monthlyAllowancePaise,
        durationDays: updated.durationDays,
        eligibleModels: updated.eligibleModels,
        fairUsePolicy: updated.fairUsePolicy,
        effectiveAt,
        createdByUserId: admin.id,
        changeReason: changeReason ?? "Admin updated plan pricing/allowance",
      });
    }

    await db.insert(auditLogs).values({
      actorUserId: admin.id,
      action: "plan.update",
      targetType: "plan",
      targetId: id,
      metadata: { ...body, previousPricePaise: current.pricePaise, newVersion: nextVersion } as Record<string, unknown>,
    });
    return { plan: updated };
  };
  app.patch("/admin/plans/:id", updatePlanHandler);
  app.patch("/api/admin/plans/:id", updatePlanHandler);

  // Admin Coupons CRUD
  const listCouponsHandler = async (request: any) => {
    await requireRole(request, ["admin", "support"]);
    const db = await getDb();
    const rows = await db.select().from(coupons).orderBy(desc(coupons.createdAt));
    return {
      items: rows.map((c) => ({
        ...c,
        startsAt: c.startsAt.toISOString(),
        expiresAt: c.expiresAt ? c.expiresAt.toISOString() : null,
        createdAt: c.createdAt.toISOString(),
      })),
    };
  };
  app.get("/admin/coupons", listCouponsHandler);
  app.get("/api/admin/coupons", listCouponsHandler);

  const createCouponHandler = async (request: any) => {
    const admin = await requireRole(request, ["admin"]);
    const body = z
      .object({
        code: z.string().min(2).max(40).regex(/^[a-zA-Z0-9_-]+$/),
        description: z.string().max(240).default(""),
        discountType: z.enum(["percent", "fixed_paise", "bonus_paise"]).default("percent"),
        discountValue: z.number().int().min(1).max(1_000_000),
        minOrderPaise: z.number().int().min(100).max(50_000_000).default(100),
        appliesTo: z.enum(["all", "wallet", "subscription"]).default("all"),
        maxUses: z.number().int().min(1).nullable().optional(),
        perUserLimit: z.number().int().min(1).max(100).default(1),
        expiresAt: z.string().datetime().nullable().optional(),
        active: z.boolean().default(true),
      })
      .parse(request.body);
    const db = await getDb();
    const upperCode = body.code.trim().toUpperCase();
    const [created] = await db
      .insert(coupons)
      .values({
        code: upperCode,
        description: body.description,
        discountType: body.discountType,
        discountValue: body.discountValue,
        minOrderPaise: body.minOrderPaise,
        appliesTo: body.appliesTo,
        maxUses: body.maxUses ?? null,
        perUserLimit: body.perUserLimit,
        expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
        active: body.active,
      })
      .returning();
    await db.insert(auditLogs).values({
      actorUserId: admin.id,
      action: "coupon.create",
      targetType: "coupon",
      targetId: created.id,
      metadata: body as Record<string, unknown>,
    });
    return { coupon: created };
  };
  app.post("/admin/coupons", createCouponHandler);
  app.post("/api/admin/coupons", createCouponHandler);

  const updateCouponHandler = async (request: any) => {
    const admin = await requireRole(request, ["admin"]);
    const { id } = uuidParamSchema.parse(request.params);
    const body = z
      .object({
        description: z.string().max(240).optional(),
        discountValue: z.number().int().min(1).max(1_000_000).optional(),
        minOrderPaise: z.number().int().min(100).max(50_000_000).optional(),
        appliesTo: z.enum(["all", "wallet", "subscription"]).optional(),
        maxUses: z.number().int().min(1).nullable().optional(),
        perUserLimit: z.number().int().min(1).max(100).optional(),
        expiresAt: z.string().datetime().nullable().optional(),
        active: z.boolean().optional(),
      })
      .parse(request.body);
    const db = await getDb();
    const rows = await db
      .update(coupons)
      .set({
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.discountValue !== undefined ? { discountValue: body.discountValue } : {}),
        ...(body.minOrderPaise !== undefined ? { minOrderPaise: body.minOrderPaise } : {}),
        ...(body.appliesTo !== undefined ? { appliesTo: body.appliesTo } : {}),
        ...(body.maxUses !== undefined ? { maxUses: body.maxUses } : {}),
        ...(body.perUserLimit !== undefined ? { perUserLimit: body.perUserLimit } : {}),
        ...(body.expiresAt !== undefined ? { expiresAt: body.expiresAt ? new Date(body.expiresAt) : null } : {}),
        ...(body.active !== undefined ? { active: body.active } : {}),
      })
      .where(eq(coupons.id, id))
      .returning();
    if (!rows[0]) throw new ApiError("not_found", "Coupon not found.");
    await db.insert(auditLogs).values({
      actorUserId: admin.id,
      action: "coupon.update",
      targetType: "coupon",
      targetId: id,
      metadata: body as Record<string, unknown>,
    });
    return { coupon: rows[0] };
  };
  app.patch("/admin/coupons/:id", updateCouponHandler);
  app.patch("/api/admin/coupons/:id", updateCouponHandler);

  app.get("/admin/packages", async (request) => {
    await requireRole(request, ["admin", "support"]);
    const db = await getDb();
    return { items: await db.select().from(creditPackages).orderBy(creditPackages.sortOrder) };
  });

  app.patch("/admin/packages/:id", async (request) => {
    const admin = await requireRole(request, ["admin"]);
    const { id } = uuidParamSchema.parse(request.params);
    const body = z.object({ name: z.string().optional(), pricePaise: z.number().int().min(0).optional(), bonusPaise: z.number().int().min(0).optional(), active: z.boolean().optional() }).parse(request.body);
    const db = await getDb();
    const rows = await db.update(creditPackages).set(body).where(eq(creditPackages.id, id)).returning();
    if (!rows[0]) throw new ApiError("not_found", "Package not found.");
    await db.insert(auditLogs).values({ actorUserId: admin.id, action: "package.update", targetType: "credit_package", targetId: id, metadata: body as Record<string, unknown> });
    return { package: rows[0] };
  });

  app.get("/admin/settings", async (request) => {
    await requireRole(request, ["admin"]);
    const db = await getDb();
    const [settings, flags] = [await db.select().from(systemSettings), await db.select().from(featureFlags)];
    return { settings, flags };
  });

  app.patch("/admin/settings/:key", async (request) => {
    const admin = await requireRole(request, ["admin"]);
    const { key } = request.params as { key: string };
    const body = z.object({ value: z.unknown() }).parse(request.body);
    const db = await getDb();
    await db.update(systemSettings).set({ value: body.value as never, updatedAt: new Date() }).where(eq(systemSettings.key, key));
    await db.insert(auditLogs).values({ actorUserId: admin.id, action: "setting.update", targetType: "system_setting", targetId: key });
    await loadSettings(true);
    return { ok: true };
  });

  app.patch("/admin/flags/:key", async (request) => {
    const admin = await requireRole(request, ["admin"]);
    const { key } = request.params as { key: string };
    const body = z.object({ enabled: z.boolean() }).parse(request.body);
    const db = await getDb();
    await db.update(featureFlags).set({ enabled: body.enabled, updatedAt: new Date() }).where(eq(featureFlags.key, key));
    await db.insert(auditLogs).values({ actorUserId: admin.id, action: "flag.update", targetType: "feature_flag", targetId: key, metadata: { enabled: body.enabled } });
    await loadSettings(true);
    return { ok: true };
  });

  // ── Intelligent Routing & 500+ Model Monitoring Endpoints ──
  app.get("/admin/model-health", async (request) => {
    await requireRole(request, ["admin", "support"]);
    return ProviderHealthMonitor.getReport();
  });

  app.get("/admin/models-catalog", async (request) => {
    await requireRole(request, ["admin", "support"]);
    return {
      total: ModelProfileRegistry.count(),
      categories: ModelCatalogService.getCategoryDistribution(),
      items: ModelProfileRegistry.getAll(),
    };
  });

  app.get("/admin/routing-metrics", async (request) => {
    await requireRole(request, ["admin", "support"]);
    return IntelligentModelRouter.getMetrics();
  });

  // ── Centralized Pricing Manager Endpoints (§Phase 2, §Phase 3) ──
  const getAdminPricingHandler = async (request: any) => {
    await requireRole(request, ["admin", "support"]);
    const all = ModelProfileRegistry.getAll();
    const displayRate = DEFAULT_USD_TO_INR_DISPLAY_RATE;

    const items = all.map((m) => {
      const isPromo = isStrictlyPromotionalEligible(m.id);
      const inputUsd = m.customerPricingUsd?.inputPerMillion ?? 0;
      const outputUsd = m.customerPricingUsd?.outputPerMillion ?? 0;
      const upstreamInput = m.upstreamCostUsd?.inputPerMillion ?? 0;
      const upstreamOutput = m.upstreamCostUsd?.outputPerMillion ?? 0;

      const inMargin = inputUsd > 0 ? ((inputUsd - upstreamInput) / inputUsd) * 100 : 0;
      const outMargin = outputUsd > 0 ? ((outputUsd - upstreamOutput) / outputUsd) * 100 : 0;
      const prov = m.provider || (m.routingPolicy?.preferredProvider ?? m.routingPolicy?.primaryBackend?.split("/")[0]) || "other";

      return {
        modelId: m.id,
        canonicalModelId: m.canonicalModelId ?? m.id,
        name: m.name,
        provider: prov,
        category: m.category,
        pricingStatus: m.pricingStatus ?? "approved",
        isPromotional: isPromo,
        promoDurationHours: 0,
        operationalReservePercent: 10,
        targetGrossMarginPercent: 30,
        upstreamCostUsd: {
          inputPerMillion: upstreamInput,
          outputPerMillion: upstreamOutput,
          cachedInputPerMillion: m.upstreamCostUsd?.cachedInputPerMillion ?? null,
        },
        customerPricingUsd: {
          inputPerMillion: inputUsd,
          outputPerMillion: outputUsd,
          cachedInputPerMillion: m.customerPricingUsd?.cachedInputPerMillion ?? null,
        },
        customerPricingInrPaise: {
          inputPaisePer1M: Math.ceil(inputUsd * displayRate * 100),
          outputPaisePer1M: Math.ceil(outputUsd * displayRate * 100),
        },
        realizedMarginPercent: {
          input: Number(inMargin.toFixed(2)),
          output: Number(outMargin.toFixed(2)),
        },
      };
    });

    const approvedCount = items.filter((i) => i.pricingStatus === "approved").length;
    const pendingCount = items.filter((i) => i.pricingStatus === "pricing_pending").length;
    const promoCount = items.filter((i) => i.isPromotional).length;

    return {
      summary: {
        totalModels: items.length,
        approvedCount,
        pendingCount,
        promotionalCount: promoCount,
        defaultOperationalReserve: 0.10,
        defaultTargetGrossMargin: 0.30,
        displayExchangeRate: displayRate,
      },
      items,
    };
  };

  app.get("/admin/pricing", getAdminPricingHandler);
  app.get("/api/admin/pricing", getAdminPricingHandler);

  const patchModelPricingHandler = async (request: any) => {
    const admin = await requireRole(request, ["admin"]);
    const { modelId } = request.params as { modelId: string };
    const body = z.object({
      pricingStatus: z.enum(["approved", "pricing_pending", "disabled"]).optional(),
      operationalReserve: z.number().min(0).max(1).optional(),
      targetGrossMargin: z.number().min(0.01).max(0.95).optional(),
      manualInputOverrideUsd: z.number().min(0).optional(),
      manualOutputOverrideUsd: z.number().min(0).optional(),
      reason: z.string().default("Admin updated model pricing"),
    }).parse(request.body);

    const model = ModelProfileRegistry.get(modelId);
    if (!model) throw new ApiError("not_found", `Model '${modelId}' not found.`);

    const oldPricing = {
      pricingStatus: model.pricingStatus,
      customerPricingUsd: model.customerPricingUsd,
      upstreamCostUsd: model.upstreamCostUsd,
    };

    const calc = calculateModelPricing(
      {
        inputUsdPer1M: body.manualInputOverrideUsd ?? model.upstreamCostUsd?.inputPerMillion ?? 0.20,
        outputUsdPer1M: body.manualOutputOverrideUsd ?? model.upstreamCostUsd?.outputPerMillion ?? 0.80,
      },
      {
        operationalReserve: body.operationalReserve ?? 0.10,
        targetGrossMargin: body.targetGrossMargin ?? 0.30,
        manualPriceOverrideUsd: body.manualInputOverrideUsd,
      }
    );

    const newStatus = body.pricingStatus ?? calc.pricingStatus;

    // Update in-memory registry
    model.pricingStatus = newStatus as any;
    model.customerPricingUsd = {
      inputPerMillion: body.manualInputOverrideUsd ?? calc.input.customerPriceUsdPer1M,
      outputPerMillion: body.manualOutputOverrideUsd ?? calc.output.customerPriceUsdPer1M,
    };

    const db = await getDb();
    // Audit log
    await db.insert(pricingAuditLogs).values({
      modelSlug: model.id,
      actorUserId: admin.id,
      action: "pricing.update",
      oldPricing,
      newPricing: {
        pricingStatus: newStatus,
        customerPricingUsd: model.customerPricingUsd,
        targetGrossMargin: body.targetGrossMargin ?? 0.30,
        operationalReserve: body.operationalReserve ?? 0.10,
      },
      reason: body.reason,
    });

    return {
      ok: true,
      modelId: model.id,
      pricingStatus: newStatus,
      customerPricingUsd: model.customerPricingUsd,
      updatedAt: new Date().toISOString(),
    };
  };

  app.patch("/admin/pricing/:modelId", patchModelPricingHandler);
  app.patch("/api/admin/pricing/:modelId", patchModelPricingHandler);

  const bulkUpdatePricingHandler = async (request: any) => {
    const admin = await requireRole(request, ["admin"]);
    const body = z.object({
      modelIds: z.array(z.string()).optional(),
      category: z.string().optional(),
      operationalReserve: z.number().min(0).max(1).optional(),
      targetGrossMargin: z.number().min(0.01).max(0.95).optional(),
      pricingStatus: z.enum(["approved", "pricing_pending", "disabled"]).optional(),
      reason: z.string().default("Bulk admin pricing adjustment"),
    }).parse(request.body);

    const all = ModelProfileRegistry.getAll();
    const targets = all.filter((m) => {
      if (body.modelIds && body.modelIds.length > 0) return body.modelIds.includes(m.id);
      if (body.category) return m.category === body.category;
      return true;
    });

    const db = await getDb();
    let updatedCount = 0;

    for (const model of targets) {
      const calc = calculateModelPricing(
        {
          inputUsdPer1M: model.upstreamCostUsd?.inputPerMillion ?? 0.20,
          outputUsdPer1M: model.upstreamCostUsd?.outputPerMillion ?? 0.80,
        },
        {
          operationalReserve: body.operationalReserve ?? 0.10,
          targetGrossMargin: body.targetGrossMargin ?? 0.30,
        }
      );

      const newStatus = body.pricingStatus ?? calc.pricingStatus;
      model.pricingStatus = newStatus as any;
      model.customerPricingUsd = {
        inputPerMillion: calc.input.customerPriceUsdPer1M,
        outputPerMillion: calc.output.customerPriceUsdPer1M,
      };

      updatedCount++;
    }

    await db.insert(pricingAuditLogs).values({
      modelSlug: "BULK_UPDATE",
      actorUserId: admin.id,
      action: "pricing.bulk_update",
      oldPricing: { targetCount: targets.length },
      newPricing: {
        updatedCount,
        category: body.category ?? "all",
        targetGrossMargin: body.targetGrossMargin,
        operationalReserve: body.operationalReserve,
        pricingStatus: body.pricingStatus,
      },
      reason: body.reason,
    });

    return {
      ok: true,
      updatedCount,
      totalMatched: targets.length,
      appliedConfig: {
        operationalReserve: body.operationalReserve ?? 0.10,
        targetGrossMargin: body.targetGrossMargin ?? 0.30,
        pricingStatus: body.pricingStatus,
      },
    };
  };

  app.post("/admin/pricing/bulk-update", bulkUpdatePricingHandler);
  app.post("/api/admin/pricing/bulk-update", bulkUpdatePricingHandler);

  const syncPricingHandler = async (request: any) => {
    await requireRole(request, ["admin"]);
    const body = z.object({ provider: z.string().trim().min(1).max(64).optional() }).parse(request.body ?? {});
    const provider = body.provider || "all";

    const all = ModelProfileRegistry.getAll();
    let synced = 0;
    for (const m of all) {
      const prov = m.provider || (m.routingPolicy?.preferredProvider ?? m.routingPolicy?.primaryBackend?.split("/")[0]) || "other";
      if (provider !== "all" && prov !== provider) continue;
      if (m.upstreamCostUsd) {
        const calc = calculateModelPricing(
          {
            inputUsdPer1M: m.upstreamCostUsd.inputPerMillion,
            outputUsdPer1M: m.upstreamCostUsd.outputPerMillion,
          },
          { operationalReserve: 0.10, targetGrossMargin: 0.30 }
        );
        m.customerPricingUsd = {
          inputPerMillion: calc.input.customerPriceUsdPer1M,
          outputPerMillion: calc.output.customerPriceUsdPer1M,
        };
        m.pricingStatus = calc.pricingStatus as any;
        synced++;
      }
    }

    const db = await getDb();
    await db.insert(pricingSyncLogs).values({
      provider,
      syncType: "manual_admin",
      status: "completed",
      modelsUpdated: synced,
      errors: [],
    }).catch(() => { });

    return {
      ok: true,
      provider,
      modelsSynced: synced,
      timestamp: new Date().toISOString(),
    };
  };

  app.post("/admin/pricing/sync", syncPricingHandler);
  app.post("/api/admin/pricing/sync", syncPricingHandler);

  const getAuditLogsHandler = async (request: any) => {
    await requireRole(request, ["admin"]);
    const db = await getDb();
    const rows = await db
      .select()
      .from(pricingAuditLogs)
      .orderBy(desc(pricingAuditLogs.createdAt))
      .limit(100);
    return {
      items: rows.map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
      })),
    };
  };

  app.get("/admin/pricing/audit-logs", getAuditLogsHandler);
  app.get("/api/admin/pricing/audit-logs", getAuditLogsHandler);

  // ── Billing Usage & Transactions Endpoints ──
  app.get("/api/billing/usage", async (request) => {
    const user = await requireUser(request);
    const db = await getDb();
    const rows = await db
      .select({
        id: requests.id,
        modelId: requests.modelId,
        isFree: requests.isFree,
        status: requests.status,
        inputTokens: requests.inputTokens,
        outputTokens: requests.outputTokens,
        totalTokens: requests.totalTokens,
        costPaise: requests.costPaise,
        createdAt: requests.createdAt,
      })
      .from(requests)
      .where(user.role === "admin" ? undefined : eq(requests.userId, user.id))
      .orderBy(desc(requests.createdAt))
      .limit(200);

    return {
      items: rows.map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
      })),
    };
  });

  app.get("/api/billing/transactions", async (request) => {
    const user = await requireUser(request);
    const db = await getDb();
    const rows = await db
      .select()
      .from(walletTransactions)
      .where(user.role === "admin" ? undefined : eq(walletTransactions.userId, user.id))
      .orderBy(desc(walletTransactions.createdAt))
      .limit(200);

    return {
      items: rows.map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
      })),
    };
  });

  app.get("/admin/audit", async (request) => {
    await requireRole(request, ["admin"]);
    const db = await getDb();
    const rows = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(200);
    return { items: rows.map((a) => ({ ...a, createdAt: a.createdAt.toISOString() })) };
  });

  // ── Request Diagnostics & Observability (§Phase 4) ──
  const getDiagnosticsHandler = async (request: any) => {
    await requireRole(request, ["admin", "support"]);
    const q = z
      .object({
        limit: z.coerce.number().int().min(1).max(200).default(50),
        status: z.string().max(32).optional(),
      })
      .parse(request.query ?? {});
    const limit = q.limit;
    const db = await getDb();

    const rows = await db
      .select({
        r: requests,
        modelSlug: models.slug,
        providerSlug: providers.slug,
      })
      .from(requests)
      .leftJoin(models, eq(models.id, requests.modelId))
      .leftJoin(providers, eq(providers.id, requests.providerId))
      .orderBy(desc(requests.createdAt))
      .limit(limit);

    const filtered = q.status ? rows.filter((row) => row.r.status === q.status) : rows;

    return {
      total: filtered.length,
      items: filtered.map(({ r, modelSlug, providerSlug }) => ({
        requestId: r.id,
        userId: r.userId,
        apiKeyId: r.apiKeyId,
        requestedModel: r.requestedModel ?? modelSlug,
        resolvedModel: modelSlug,
        resolvedProvider: providerSlug,
        providerModel: r.providerModel,
        endpoint: r.endpoint ?? "/v1/chat/completions",
        requestMethod: r.requestMethod ?? "POST",
        status: r.status,
        httpStatus: r.httpStatus,
        route: r.route,
        latencyMs: r.latencyMs,
        ttftMs: r.ttftMs,
        queueWaitMs: r.queueWaitMs,
        inputTokens: r.inputTokens,
        outputTokens: r.outputTokens,
        totalTokens: r.totalTokens,
        cachedTokens: r.cachedTokens,
        reasoningTokens: r.reasoningTokens,
        toolCount: r.toolCount,
        retryCount: r.retryCount,
        fairUseFlagged: r.fairUseFlagged,
        diagnosticTrace: r.diagnosticTrace ?? null,
        completedAt: r.completedAt ? r.completedAt.toISOString() : null,
        streaming: r.streaming,
        isFree: r.isFree,
        usageSource: r.usageSource,
        costPaise: r.costPaise,
        errorCode: r.errorCode,
        errorMessage: r.errorMessage,
        createdAt: r.createdAt.toISOString(),
      })),
      providerHealth: ProviderHealthMonitor.getReport(),
    };
  };

  app.get("/admin/diagnostics", getDiagnosticsHandler);
  app.get("/api/admin/diagnostics", getDiagnosticsHandler);

  // ── Free Plan & 15-Day Unlimited Pass Admin Config (§Phase 11) ──
  const getBillingConfigHandler = async (request: any) => {
    await requireRole(request, ["admin", "support"]);
    await loadSettings(true);
    const db = await getDb();
    const settingRows = await db.select().from(systemSettings);
    const map = new Map(settingRows.map((s) => [s.key, s.value]));
    const planRows = await db.select().from(plans).orderBy(plans.sortOrder);

    const modelRows = await db
      .select({ id: models.id, slug: models.slug, name: models.name, status: models.status })
      .from(models)
      .orderBy(models.rank);
    const mpRows = await db
      .select({
        linkId: modelProviders.id,
        modelId: modelProviders.modelId,
        providerId: modelProviders.providerId,
        providerSlug: providers.slug,
        providerName: providers.name,
        providerModelId: modelProviders.providerModelId,
        priority: modelProviders.priority,
        status: modelProviders.status,
      })
      .from(modelProviders)
      .innerJoin(providers, eq(modelProviders.providerId, providers.id));

    const freeModels = Array.isArray(map.get("DAILY_FREE_ELIGIBLE_MODELS"))
      ? (map.get("DAILY_FREE_ELIGIBLE_MODELS") as string[])
      : [...DAILY_FREE_ELIGIBLE_MODELS];

    const rawPassModels = map.get("PRO_UNLIMITED_ELIGIBLE_MODELS");
    const passModels =
      Array.isArray(rawPassModels) && !(rawPassModels.length === 1 && rawPassModels[0] === "*")
        ? (rawPassModels as string[])
        : freeModels;

    const linksByModel = new Map<string, typeof mpRows>();
    for (const l of mpRows) {
      const list = linksByModel.get(l.modelId) ?? [];
      list.push(l);
      linksByModel.set(l.modelId, list);
    }

    return {
      dailyFreeTokensPerModel: Number(map.get("DAILY_FREE_TOKENS_ENTITLEMENT") ?? 1_000_000),
      dailyAllowanceTokens: Number(map.get("DAILY_FREE_TOKENS_ENTITLEMENT") ?? 1_000_000),
      dailyFreeEligibleModels: freeModels,
      dailyQuotaTimezone: String(map.get("DAILY_QUOTA_TIMEZONE") ?? DAILY_QUOTA_TIMEZONE),
      walletMinTopupPaise: Number(map.get("WALLET_MIN_TOPUP_PAISE") ?? 100),
      walletMaxTopupPaise: Number(map.get("WALLET_MAX_TOPUP_PAISE") ?? 10_000_000),
      walletTaxPercent: Number(map.get("WALLET_TAX_PERCENT") ?? 0),
      gatewayFeePercent: Number(map.get("GATEWAY_FEE_PERCENT") ?? 0),
      usdToInrRate: Number(map.get("USD_TO_INR_RATE") ?? DEFAULT_USD_TO_INR_DISPLAY_RATE),
      textComboPricePaise: Number(map.get("TEXT_COMBO_PRICE_PAISE") ?? 19_900),
      textComboAllowancePaise: Number(map.get("TEXT_COMBO_ALLOWANCE_PAISE") ?? 10_000),
      textComboEligibleModels: Array.isArray(map.get("TEXT_COMBO_ELIGIBLE_MODELS"))
        ? (map.get("TEXT_COMBO_ELIGIBLE_MODELS") as string[])
        : ["gpt-oss-20b", "ling-3.1-flash", "deepseek-v4.1-flash", "qwen3.8-27b"],
      proUnlimitedPricePaise: Number(map.get("PRO_UNLIMITED_PRICE_PAISE") ?? PRO_UNLIMITED_PRICE_PAISE),
      proUnlimitedPriceUsdCents: Number(map.get("PRO_UNLIMITED_PRICE_USD_CENTS") ?? PRO_UNLIMITED_PRICE_USD_CENTS),
      proUnlimitedDurationDays: Number(map.get("PRO_UNLIMITED_DURATION_DAYS") ?? PRO_UNLIMITED_DURATION_DAYS),
      proUnlimitedEligibleModels: passModels,
      proFairUseRpm: Number(map.get("PRO_FAIR_USE_RPM") ?? 60),
      proFairUseConcurrency: Number(map.get("PRO_FAIR_USE_CONCURRENCY") ?? 8),
      proFairUseDailySoftTokens: Number(map.get("PRO_FAIR_USE_DAILY_SOFT_TOKENS") ?? 25_000_000),
      plans: planRows,
      catalogModels: modelRows.map((m) => ({
        ...m,
        providers: linksByModel.get(m.id) ?? [],
      })),
    };
  };

  app.get("/admin/billing/config", getBillingConfigHandler);
  app.get("/api/admin/billing/config", getBillingConfigHandler);

  const updateBillingConfigHandler = async (request: any) => {
    const admin = await requireRole(request, ["admin"]);
    const body = z
      .object({
        dailyFreeTokensPerModel: z.number().int().min(1000).max(50_000_000).optional(),
        dailyAllowanceTokens: z.number().int().min(1000).max(50_000_000).optional(),
        dailyFreeEligibleModels: z.array(z.string().min(1)).min(1).max(2).optional(),
        dailyQuotaTimezone: z.string().min(2).max(64).optional(),
        walletMinTopupPaise: z.number().int().min(100).max(100_000).optional(),
        walletMaxTopupPaise: z.number().int().min(100).max(100_000_000).optional(),
        walletTaxPercent: z.number().min(0).max(50).optional(),
        gatewayFeePercent: z.number().min(0).max(15).optional(),
        usdToInrRate: z.number().min(10).max(500).optional(),
        textComboPricePaise: z.number().int().min(100).max(1_000_000).optional(),
        textComboAllowancePaise: z.number().int().min(100).max(1_000_000).optional(),
        textComboEligibleModels: z.array(z.string().min(1)).min(1).max(12).optional(),
        proUnlimitedPricePaise: z.number().int().min(100).max(1_000_000).optional(),
        proUnlimitedPriceUsdCents: z.number().int().min(50).max(100_000).optional(),
        proUnlimitedDurationDays: z.number().int().min(1).max(365).optional(),
        proUnlimitedEligibleModels: z.array(z.string().min(1)).min(1).max(2).optional(),
        proFairUseRpm: z.number().int().min(1).max(1000).optional(),
        proFairUseConcurrency: z.number().int().min(1).max(100).optional(),
        proFairUseDailySoftTokens: z.number().int().min(100_000).max(500_000_000).optional(),
      })
      .parse(request.body ?? {});

    const db = await getDb();
    const pairs: Array<[string, unknown]> = [];
    const effectiveAllowance = body.dailyAllowanceTokens ?? body.dailyFreeTokensPerModel;
    if (effectiveAllowance !== undefined) pairs.push(["DAILY_FREE_TOKENS_ENTITLEMENT", effectiveAllowance]);
    if (body.dailyFreeEligibleModels !== undefined) pairs.push(["DAILY_FREE_ELIGIBLE_MODELS", body.dailyFreeEligibleModels]);
    if (body.dailyQuotaTimezone !== undefined) pairs.push(["DAILY_QUOTA_TIMEZONE", body.dailyQuotaTimezone]);
    if (body.walletMinTopupPaise !== undefined) pairs.push(["WALLET_MIN_TOPUP_PAISE", body.walletMinTopupPaise]);
    if (body.walletMaxTopupPaise !== undefined) pairs.push(["WALLET_MAX_TOPUP_PAISE", body.walletMaxTopupPaise]);
    if (body.walletTaxPercent !== undefined) pairs.push(["WALLET_TAX_PERCENT", body.walletTaxPercent]);
    if (body.gatewayFeePercent !== undefined) pairs.push(["GATEWAY_FEE_PERCENT", body.gatewayFeePercent]);
    if (body.usdToInrRate !== undefined) pairs.push(["USD_TO_INR_RATE", body.usdToInrRate]);
    if (body.textComboPricePaise !== undefined) pairs.push(["TEXT_COMBO_PRICE_PAISE", body.textComboPricePaise]);
    if (body.textComboAllowancePaise !== undefined) pairs.push(["TEXT_COMBO_ALLOWANCE_PAISE", body.textComboAllowancePaise]);
    if (body.textComboEligibleModels !== undefined) pairs.push(["TEXT_COMBO_ELIGIBLE_MODELS", body.textComboEligibleModels]);
    if (body.proUnlimitedPricePaise !== undefined) pairs.push(["PRO_UNLIMITED_PRICE_PAISE", body.proUnlimitedPricePaise]);
    if (body.proUnlimitedPriceUsdCents !== undefined) pairs.push(["PRO_UNLIMITED_PRICE_USD_CENTS", body.proUnlimitedPriceUsdCents]);
    if (body.proUnlimitedDurationDays !== undefined) pairs.push(["PRO_UNLIMITED_DURATION_DAYS", body.proUnlimitedDurationDays]);
    if (body.proUnlimitedEligibleModels !== undefined) pairs.push(["PRO_UNLIMITED_ELIGIBLE_MODELS", body.proUnlimitedEligibleModels]);
    if (body.proFairUseRpm !== undefined) pairs.push(["PRO_FAIR_USE_RPM", body.proFairUseRpm]);
    if (body.proFairUseConcurrency !== undefined) pairs.push(["PRO_FAIR_USE_CONCURRENCY", body.proFairUseConcurrency]);
    if (body.proFairUseDailySoftTokens !== undefined) pairs.push(["PRO_FAIR_USE_DAILY_SOFT_TOKENS", body.proFairUseDailySoftTokens]);

    for (const [key, value] of pairs) {
      await db
        .insert(systemSettings)
        .values({ key, value, description: `Admin configured ${key}`, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: systemSettings.key,
          set: { value, updatedAt: new Date() },
        });
    }

    if (body.dailyFreeEligibleModels) {
      await db
        .update(plans)
        .set({ eligibleModels: body.dailyFreeEligibleModels })
        .where(eq(plans.slug, "free"));
    }
    if (
      body.textComboPricePaise !== undefined ||
      body.textComboAllowancePaise !== undefined ||
      body.textComboEligibleModels !== undefined
    ) {
      const comboPatch: Record<string, unknown> = {};
      if (body.textComboPricePaise !== undefined) comboPatch.pricePaise = body.textComboPricePaise;
      if (body.textComboAllowancePaise !== undefined) comboPatch.monthlyAllowancePaise = body.textComboAllowancePaise;
      if (body.textComboEligibleModels !== undefined) comboPatch.eligibleModels = body.textComboEligibleModels;
      await db.update(plans).set(comboPatch).where(eq(plans.slug, "ai-text-combo"));
    }
    if (
      body.proUnlimitedPricePaise !== undefined ||
      body.proUnlimitedDurationDays !== undefined ||
      body.proUnlimitedEligibleModels !== undefined ||
      body.proFairUseRpm !== undefined ||
      body.proFairUseConcurrency !== undefined ||
      body.proFairUseDailySoftTokens !== undefined
    ) {
      const patch: Record<string, unknown> = {};
      if (body.proUnlimitedPricePaise !== undefined) patch.pricePaise = body.proUnlimitedPricePaise;
      if (body.proUnlimitedDurationDays !== undefined) patch.period = `${body.proUnlimitedDurationDays} days`;
      if (body.proUnlimitedEligibleModels !== undefined) patch.eligibleModels = body.proUnlimitedEligibleModels;
      if (body.proFairUseRpm !== undefined) patch.freeRpm = body.proFairUseRpm;
      if (body.proFairUseConcurrency !== undefined) patch.concurrency = body.proFairUseConcurrency;
      await db.update(plans).set(patch).where(eq(plans.slug, "pro-unlimited"));
    }

    await loadSettings(true);
    await db.insert(auditLogs).values({
      actorUserId: admin.id,
      action: "billing.config.update",
      targetType: "system_settings",
      targetId: "billing",
      metadata: body as Record<string, unknown>,
    });

    return await getBillingConfigHandler(request);
  };

  app.put("/admin/billing/config", updateBillingConfigHandler);
  app.put("/api/admin/billing/config", updateBillingConfigHandler);

  // Admin: configure upstream routing / provider mapping for a designated model
  app.put("/admin/models/:id/providers", async (request) => {
    const admin = await requireRole(request, ["admin"]);
    const { id } = uuidParamSchema.parse(request.params);
    const body = z
      .object({
        publicSlug: z.string().min(1).max(120).optional(),
        links: z.array(
          z.object({
            providerSlug: z.string().min(1),
            providerModelId: z.string().min(1),
            priority: z.number().int().min(1).max(100).default(1),
            status: z.enum(["active", "disabled"]).default("active"),
          }),
        ).min(1),
      })
      .parse(request.body ?? {});

    const db = await getDb();
    const modelRows = await db.select().from(models).where(eq(models.id, id));
    const model = modelRows[0];
    if (!model) throw new ApiError("not_found", "Model not found.");

    if (body.publicSlug && body.publicSlug !== model.slug) {
      await db.update(models).set({ slug: body.publicSlug.trim(), updatedAt: new Date() }).where(eq(models.id, id));
    }

    await db.delete(modelProviders).where(eq(modelProviders.modelId, id));
    for (const link of body.links) {
      const prov = (await db.select().from(providers).where(eq(providers.slug, link.providerSlug)))[0];
      if (!prov) throw new ApiError("not_found", `Provider '${link.providerSlug}' not found.`);
      await db.insert(modelProviders).values({
        modelId: id,
        providerId: prov.id,
        providerModelId: link.providerModelId.trim(),
        priority: link.priority,
        status: link.status,
      });
    }

    await db.insert(auditLogs).values({
      actorUserId: admin.id,
      action: "model.providers.update",
      targetType: "model",
      targetId: id,
      metadata: body as Record<string, unknown>,
    });

    return { ok: true, modelId: id };
  });

  // Admin: live passes, recent payments/failures, allowances & daily free quota usage
  const getBillingOverviewHandler = async (request: any) => {
    await requireRole(request, ["admin", "support"]);
    const db = await getDb();
    const [subRows, payRows, quotaRows, allowanceRows] = await Promise.all([
      db
        .select({
          id: subscriptions.id,
          userId: subscriptions.userId,
          email: users.email,
          planSlug: plans.slug,
          planName: plans.name,
          status: subscriptions.status,
          lifecycleStatus: subscriptions.lifecycleStatus,
          autoRenew: subscriptions.autoRenew,
          allowWalletOverage: subscriptions.allowWalletOverage,
          lockedPricePaise: subscriptions.lockedPricePaise,
          startedAt: subscriptions.startedAt,
          expiresAt: subscriptions.expiresAt,
          createdAt: subscriptions.createdAt,
        })
        .from(subscriptions)
        .innerJoin(users, eq(subscriptions.userId, users.id))
        .innerJoin(plans, eq(subscriptions.planId, plans.id))
        .orderBy(desc(subscriptions.createdAt))
        .limit(100),
      db
        .select({
          id: payments.id,
          userId: payments.userId,
          email: users.email,
          invoice: payments.invoiceNumber,
          amountPaise: payments.amountPaise,
          currency: payments.currency,
          baseAmountMinor: payments.baseAmountMinor,
          taxPaise: payments.taxPaise,
          gatewayFeePaise: payments.gatewayFeePaise,
          discountPaise: payments.discountPaise,
          couponCode: payments.couponCode,
          failureReason: payments.failureReason,
          purchaseType: payments.purchaseType,
          reconcileAttempts: payments.reconcileAttempts,
          needsReview: payments.needsReview,
          reviewReason: payments.reviewReason,
          refundedAt: payments.refundedAt,
          refundId: payments.refundId,
          status: payments.status,
          gateway: payments.gateway,
          gatewayOrderId: payments.gatewayOrderId,
          gatewayPaymentId: payments.gatewayPaymentId,
          metadata: payments.metadata,
          createdAt: payments.createdAt,
        })
        .from(payments)
        .innerJoin(users, eq(payments.userId, users.id))
        .orderBy(desc(payments.createdAt))
        .limit(100),
      db
        .select({
          userId: dailyFreeTokenUsage.userId,
          email: users.email,
          modelSlug: dailyFreeTokenUsage.modelSlug,
          dayKey: dailyFreeTokenUsage.dayKey,
          tokensConsumed: dailyFreeTokenUsage.tokensConsumed,
          tokensReserved: dailyFreeTokenUsage.tokensReserved,
          updatedAt: dailyFreeTokenUsage.updatedAt,
        })
        .from(dailyFreeTokenUsage)
        .innerJoin(users, eq(dailyFreeTokenUsage.userId, users.id))
        .orderBy(desc(dailyFreeTokenUsage.updatedAt))
        .limit(100),
      db
        .select({
          id: subscriptionAllowances.id,
          userId: subscriptionAllowances.userId,
          email: users.email,
          planSlug: subscriptionAllowances.planSlug,
          budgetPaise: subscriptionAllowances.budgetPaise,
          usedPaise: subscriptionAllowances.usedPaise,
          reservedPaise: subscriptionAllowances.reservedPaise,
          tokensUsed: subscriptionAllowances.tokensUsed,
          status: subscriptionAllowances.status,
          periodEnd: subscriptionAllowances.periodEnd,
        })
        .from(subscriptionAllowances)
        .innerJoin(users, eq(subscriptionAllowances.userId, users.id))
        .orderBy(desc(subscriptionAllowances.updatedAt))
        .limit(100),
    ]);

    return {
      subscriptions: subRows.map((s) => ({
        ...s,
        startedAt: s.startedAt.toISOString(),
        expiresAt: s.expiresAt ? s.expiresAt.toISOString() : null,
        createdAt: s.createdAt.toISOString(),
      })),
      payments: payRows.map((p) => ({
        ...p,
        refundedAt: p.refundedAt ? p.refundedAt.toISOString() : null,
        createdAt: p.createdAt.toISOString(),
      })),
      quotas: quotaRows.map((q) => ({
        ...q,
        updatedAt: q.updatedAt.toISOString(),
      })),
      allowances: allowanceRows.map((a) => ({
        ...a,
        periodEnd: a.periodEnd.toISOString(),
      })),
    };
  };

  app.get("/admin/billing/overview", getBillingOverviewHandler);
  app.get("/api/admin/billing/overview", getBillingOverviewHandler);

  // Admin: update subscription lifecycle status (active, past_due, suspended, canceled, expired)
  const updateAdminSubscriptionHandler = async (request: any) => {
    const admin = await requireRole(request, ["admin"]);
    const { id } = uuidParamSchema.parse(request.params);
    const body = z
      .object({
        lifecycleStatus: z.enum(["active", "past_due", "suspended", "canceled", "expired"]).optional(),
        autoRenew: z.boolean().optional(),
        allowWalletOverage: z.boolean().optional(),
        expiresAt: z.string().datetime().nullable().optional(),
        reason: z.string().max(240).default("Admin updated subscription lifecycle"),
      })
      .parse(request.body ?? {});
    const db = await getDb();
    const existing = (await db.select().from(subscriptions).where(eq(subscriptions.id, id)))[0];
    if (!existing) throw new ApiError("not_found", "Subscription not found.");

    const dbStatus =
      body.lifecycleStatus === "canceled" || body.lifecycleStatus === "suspended"
        ? "cancelled"
        : body.lifecycleStatus === "expired"
          ? "expired"
          : body.lifecycleStatus === "active"
            ? "active"
            : existing.status;

    const [updated] = await db
      .update(subscriptions)
      .set({
        ...(body.lifecycleStatus ? { lifecycleStatus: body.lifecycleStatus, status: dbStatus } : {}),
        ...(body.autoRenew !== undefined ? { autoRenew: body.autoRenew } : {}),
        ...(body.allowWalletOverage !== undefined ? { allowWalletOverage: body.allowWalletOverage } : {}),
        ...(body.expiresAt !== undefined ? { expiresAt: body.expiresAt ? new Date(body.expiresAt) : null } : {}),
        ...(body.lifecycleStatus === "canceled" ? { cancelledAt: new Date(), cancelAtPeriodEnd: false } : {}),
      })
      .where(eq(subscriptions.id, id))
      .returning();

    await db.insert(auditLogs).values({
      actorUserId: admin.id,
      action: "subscription.admin_update",
      targetType: "subscription",
      targetId: id,
      metadata: { ...body, previousLifecycleStatus: existing.lifecycleStatus } as Record<string, unknown>,
    });

    return { subscription: updated };
  };
  app.patch("/admin/subscriptions/:id", updateAdminSubscriptionHandler);
  app.patch("/api/admin/subscriptions/:id", updateAdminSubscriptionHandler);

  // Admin: issue Razorpay refund or record refund with wallet/ledger reconciliation
  const refundPaymentHandler = async (request: any) => {
    const admin = await requireRole(request, ["admin"]);
    const { id } = uuidParamSchema.parse(request.params);
    const body = z
      .object({
        refundAmountPaise: z.number().int().min(100).optional(),
        reason: z.string().min(3).max(240).default("Admin initiated refund"),
      })
      .parse(request.body ?? {});

    const db = await getDb();
    const rows = await db.select().from(payments).where(eq(payments.id, id));
    const payment = rows[0];
    if (!payment) throw new ApiError("not_found", "Payment not found.");
    if (payment.status === "refunded") {
      return { ok: true, idempotent: true, paymentId: payment.id, refundId: payment.refundId };
    }
    if (payment.status !== "captured") {
      throw new ApiError("invalid_request", `Only captured payments can be refunded (current: ${payment.status}).`);
    }

    const refundPaise = Math.min(body.refundAmountPaise ?? payment.amountPaise, payment.amountPaise);
    let refundId = `rfnd_local_${Date.now()}`;

    if (payment.gateway === "razorpay" && payment.gatewayPaymentId && env.razorpayKeyId && env.razorpayKeySecret) {
      const auth = Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString("base64");
      const rzpRes = await fetch(`https://api.razorpay.com/v1/payments/${payment.gatewayPaymentId}/refund`, {
        method: "POST",
        headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
        body: JSON.stringify({ amount: refundPaise, notes: { reason: body.reason, adminId: admin.id } }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!rzpRes.ok) {
        const text = await rzpRes.text().catch(() => "");
        request.log?.warn?.({ status: rzpRes.status, paymentId: payment.id, body: text.slice(0, 300) }, "razorpay refund upstream error");
        throw new ApiError("upstream_error", sanitizeGatewayError(rzpRes.status, text));
      }
      const data = (await rzpRes.json()) as { id?: string };
      if (data.id) refundId = data.id;
    }

    await applyRefundForPaymentAtomic({
      payment,
      refundId,
      refundAmountPaise: refundPaise,
      reason: body.reason,
    });

    await db.insert(auditLogs).values({
      actorUserId: admin.id,
      action: "payment.refund",
      targetType: "payment",
      targetId: payment.id,
      metadata: { refundPaise, refundId, reason: body.reason } as Record<string, unknown>,
    });

    return { ok: true, paymentId: payment.id, refundId, refundPaise };
  };
  app.post("/admin/payments/:id/refund", refundPaymentHandler);
  app.post("/api/admin/payments/:id/refund", refundPaymentHandler);

  const reconcileAdminPaymentHandler = async (request: any) => {
    const admin = await requireRole(request, ["admin"]);
    const { id } = uuidParamSchema.parse(request.params);
    const db = await getDb();
    const [payment] = await db.select().from(payments).where(eq(payments.id, id));
    if (!payment) throw new ApiError("not_found", "Payment not found.");
    const res = await reconcilePaymentRecord(payment, { checkRefunds: true });
    await db.insert(auditLogs).values({
      actorUserId: admin.id,
      action: "payment.admin_reconcile",
      targetType: "payment",
      targetId: payment.id,
      metadata: res as unknown as Record<string, unknown>,
    });
    return res;
  };
  app.post("/admin/payments/:id/reconcile", reconcileAdminPaymentHandler);
  app.post("/api/admin/payments/:id/reconcile", reconcileAdminPaymentHandler);

  // ── Consolidated Backend Models & Benchmarks ──────────────────────────────
  const getBenchmarksHandler = async (request: any) => {
    await requireRole(request, ["admin", "support"]);
    const db = await getDb();
    const dbRows = await db.select().from(modelBenchmarks).orderBy(desc(modelBenchmarks.testedAt));
    const byId = new Map(dbRows.map((r) => [r.backendModelId, r]));
    const consolidated = BackendModelRegistry.getVerifiedConsolidated().map((b) => {
      const bm = byId.get(b.id);
      return {
        id: b.id,
        name: b.name,
        provider: b.provider,
        upstreamModelId: b.upstreamModelId,
        tier: b.tier ?? "medium",
        contextWindow: b.contextWindow,
        maxOutputTokens: b.maxOutputTokens,
        supportsStreaming: Boolean(b.supportsStreamingTools),
        supportsTools: Boolean(b.supportsNativeTools),
        supportsVision: Boolean(b.supportsVision),
        supportsReasoning: Boolean(b.supportsReasoning),
        healthStatus: b.healthStatus,
        benchmark: bm ?? null,
      };
    });
    return {
      powerful: consolidated.filter((m) => m.tier === "powerful"),
      medium: consolidated.filter((m) => m.tier !== "powerful"),
      totalVerified: consolidated.length,
    };
  };
  app.get("/admin/benchmarks", getBenchmarksHandler);
  app.get("/api/admin/benchmarks", getBenchmarksHandler);

  // ── Frontend Alias-to-Backend Mapping Management ──────────────────────────
  const getAliasesHandler = async (request: any) => {
    await requireRole(request, ["admin", "support"]);
    const query = (request.query ?? {}) as { q?: string; limit?: string; offset?: string };
    const limit = Math.min(500, Math.max(1, Number(query.limit) || 100));
    const offset = Math.max(0, Number(query.offset) || 0);
    const q = (query.q ?? "").trim().toLowerCase();

    const db = await getDb();
    const dbAliases = await db.select().from(modelAliases);
    const overrideMap = new Map(dbAliases.map((a) => [a.alias.toLowerCase(), a]));

    const allProfiles = ModelProfileRegistry.getAll().map((p) => {
      const ov = overrideMap.get(p.id.toLowerCase());
      const cfg = (ov?.profileConfig ?? {}) as Record<string, unknown>;
      const backendModelId = String(cfg.backendModelId ?? p.routingPolicy.primaryBackend);
      const backend = BackendModelRegistry.get(backendModelId);
      return {
        alias: p.id,
        displayName: String(cfg.displayName ?? p.name),
        category: String(cfg.category ?? p.category),
        backendProvider: ov?.providerSlug ?? backend?.provider ?? backendModelId.split("/")[0],
        backendModelId,
        actualPoweringModel: backend?.upstreamModelId ?? backendModelId,
        fallbackModel: String(cfg.fallbackModel ?? p.routingPolicy.secondaryBackend ?? p.routingPolicy.finalFallback),
        temperature: typeof cfg.temperature === "number" ? cfg.temperature : undefined,
        maxOutputTokens: typeof cfg.maxOutputTokens === "number" ? cfg.maxOutputTokens : p.maxOutputTokens,
        systemPrompt: typeof cfg.systemPrompt === "string" ? cfg.systemPrompt : undefined,
        active: ov ? ov.active : true,
        isOverridden: Boolean(ov),
      };
    });

    const filtered = q
      ? allProfiles.filter(
          (a) =>
            a.alias.toLowerCase().includes(q) ||
            a.displayName.toLowerCase().includes(q) ||
            a.backendModelId.toLowerCase().includes(q) ||
            a.category.toLowerCase().includes(q),
        )
      : allProfiles;

    return {
      total: filtered.length,
      items: filtered.slice(offset, offset + limit),
      backends: BackendModelRegistry.getVerifiedConsolidated().map((b) => ({
        id: b.id,
        name: b.name,
        provider: b.provider,
        upstreamModelId: b.upstreamModelId,
        tier: b.tier ?? "medium",
      })),
    };
  };
  app.get("/admin/aliases", getAliasesHandler);
  app.get("/api/admin/aliases", getAliasesHandler);

  const upsertAliasSchema = z.object({
    backendModelId: z.string().min(2).max(200),
    providerSlug: z.string().min(1).max(80).optional(),
    displayName: z.string().max(160).optional(),
    category: z.string().max(60).optional(),
    fallbackModel: z.string().max(200).optional(),
    systemPrompt: z.string().max(4000).optional(),
    temperature: z.number().min(0).max(2).optional(),
    topP: z.number().min(0).max(1).optional(),
    maxOutputTokens: z.number().int().min(16).max(262144).optional(),
    active: z.boolean().optional(),
  });

  const updateAliasHandler = async (request: any) => {
    const admin = await requireRole(request, ["admin"]);
    const rawAlias = String((request.params as { alias?: string }).alias || "").trim();
    if (!rawAlias || rawAlias.length > 160) {
      throw new ApiError("invalid_request", "Invalid model alias.");
    }
    const body = upsertAliasSchema.parse(request.body);
    const backend = BackendModelRegistry.get(body.backendModelId);
    const resolvedProvider = body.providerSlug || backend?.provider || body.backendModelId.split("/")[0];
    const db = await getDb();

    const profileConfig: Record<string, unknown> = {
      backendModelId: body.backendModelId,
      ...(body.displayName ? { displayName: body.displayName } : {}),
      ...(body.category ? { category: body.category } : {}),
      ...(body.fallbackModel ? { fallbackModel: body.fallbackModel } : {}),
      ...(body.systemPrompt !== undefined ? { systemPrompt: body.systemPrompt } : {}),
      ...(body.temperature !== undefined ? { temperature: body.temperature } : {}),
      ...(body.topP !== undefined ? { topP: body.topP } : {}),
      ...(body.maxOutputTokens !== undefined ? { maxOutputTokens: body.maxOutputTokens } : {}),
    };

    const existing = await db.select().from(modelAliases).where(eq(modelAliases.alias, rawAlias));
    if (existing[0]) {
      await db
        .update(modelAliases)
        .set({
          canonicalModelId: body.backendModelId,
          providerSlug: resolvedProvider,
          description: body.displayName || existing[0].description,
          profileConfig,
          active: body.active ?? existing[0].active,
          updatedAt: new Date(),
        })
        .where(eq(modelAliases.id, existing[0].id));
    } else {
      await db.insert(modelAliases).values({
        alias: rawAlias,
        canonicalModelId: body.backendModelId,
        providerSlug: resolvedProvider,
        description: body.displayName || `Mapped to ${body.backendModelId}`,
        profileConfig,
        active: body.active ?? true,
      });
    }

    await db.insert(auditLogs).values({
      actorUserId: admin.id,
      action: "model.alias.update",
      targetType: "model_alias",
      targetId: rawAlias,
      metadata: { backendModelId: body.backendModelId, providerSlug: resolvedProvider } as Record<string, unknown>,
    });

    return { ok: true, alias: rawAlias, backendModelId: body.backendModelId, providerSlug: resolvedProvider };
  };
  app.put("/admin/aliases/:alias", updateAliasHandler);
  app.put("/api/admin/aliases/:alias", updateAliasHandler);

  // ── Admin Provider Live Test ──────────────────────────────────────────────
  const testProviderHandler = async (request: any) => {
    const admin = await requireRole(request, ["admin"]);
    const { id } = uuidParamSchema.parse(request.params);
    const db = await getDb();
    const [prov] = await db.select().from(providers).where(eq(providers.id, id));
    if (!prov) throw new ApiError("not_found", "Provider not found.");

    await assertSafeProviderEndpointUrl(prov.endpointUrl);
    const start = Date.now();
    let ok = false;
    let statusCode = 0;
    let message = "";

    try {
      const res = await fetch(`${prov.endpointUrl.replace(/\/+$/, "")}/models`, {
        method: "GET",
        signal: AbortSignal.timeout(10_000),
      });
      statusCode = res.status;
      ok = res.ok;
      message = ok ? `HTTP ${res.status} OK` : `HTTP ${res.status}`;
    } catch (err) {
      message = err instanceof Error ? err.message.slice(0, 120) : "Request failed";
    }

    const latencyMs = Date.now() - start;
    await db.insert(providerHealth).values({
      providerId: prov.id,
      available: ok,
      latencyMs,
      successRateBp: ok ? 10000 : 0,
      errorRateBp: ok ? 0 : 10000,
      message,
    });
    await db
      .update(providers)
      .set({
        lastHealthAt: new Date(),
        healthMessage: message,
        updatedAt: new Date(),
      })
      .where(eq(providers.id, prov.id));

    await db.insert(auditLogs).values({
      actorUserId: admin.id,
      action: "provider.test",
      targetType: "provider",
      targetId: prov.id,
      metadata: { ok, statusCode, latencyMs, message } as Record<string, unknown>,
    });

    return { ok, providerId: prov.id, slug: prov.slug, statusCode, latencyMs, message };
  };
  app.post("/admin/providers/:id/test", testProviderHandler);
  app.post("/api/admin/providers/:id/test", testProviderHandler);
}

// small helpers for typed column refs in select
function email(u: typeof users) { return u.email; }
function slug(m: typeof models | typeof providers) { return m.slug; }