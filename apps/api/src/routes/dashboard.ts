import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { apiKeys, freeUsage, getDb, models, notifications, providers, requestAttempts, requests } from "@pro/database";
import { ApiError, formatMoney } from "@pro/shared";
import { requireUser } from "../lib/auth.js";
import { getBalance } from "../lib/wallet.js";
import { getDailyFreeQuota } from "../lib/daily-entitlement.js";
import { getActiveSubscriptionState } from "../lib/subscription.js";
import { getUsdToInrRate } from "../lib/pricing.js";
import { queueSnapshot } from "../lib/queue.js";
import { plans, subscriptions, astraEntitlements, incidents, providerHealth } from "@pro/database";
import { and as and2, eq as eq2, gte as gte2 } from "drizzle-orm";

const uuidSchema = z.string().uuid();

function parseOptionalApiKeyId(raw?: string): string | null {
  if (!raw || raw === "all" || raw === "All API keys") return null;
  return uuidSchema.parse(raw);
}

export async function dashboardRoutes(app: FastifyInstance) {
  // Overview for the dashboard home (§84)
  app.get("/dashboard/overview", async (request) => {
    const user = await requireUser(request);
    const q = z
      .object({
        time: z.string().max(40).optional(),
        model: z.string().max(120).optional(),
        apiKeyId: z.string().max(64).optional(),
      })
      .parse(request.query ?? {});

    const db = await getDb();
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const timeKey = (q.time ?? "").trim().toLowerCase();
    let windowStart: Date | null = startOfMonth;
    let daysToShow = 4;
    if (timeKey === "today" || timeKey === "24h") {
      windowStart = startOfDay;
      daysToShow = 1;
    } else if (timeKey === "last 7 days" || timeKey === "7d") {
      windowStart = new Date(now.getTime() - 7 * 86400_000);
      daysToShow = 7;
    } else if (timeKey === "last 30 days" || timeKey === "30d") {
      windowStart = new Date(now.getTime() - 30 * 86400_000);
      daysToShow = 30;
    } else if (timeKey === "all time" || timeKey === "all") {
      windowStart = null;
      daysToShow = 30;
    }

    const modelFilter = q.model && q.model !== "By Model" && q.model !== "all" ? q.model.trim() : null;
    const apiKeyFilter = parseOptionalApiKeyId(q.apiKeyId);

    const [balance, subscriptionState, dailyFreeQuota, usdToInrRate] = await Promise.all([
      getBalance(user.id),
      getActiveSubscriptionState(user.id),
      getDailyFreeQuota(user.id),
      getUsdToInrRate(),
    ]);
    const paisePerUsd = Math.max(1, usdToInrRate * 100);

    const todayConditions = [eq(requests.userId, user.id), gte(requests.createdAt, startOfDay)];
    if (apiKeyFilter) todayConditions.push(eq(requests.apiKeyId, apiKeyFilter));
    if (modelFilter) todayConditions.push(sql`coalesce(${models.slug}, ${requests.requestedModel}, 'unknown') = ${modelFilter}`);

    const [today] = await db
      .select({
        n: sql<number>`count(*)::int`,
        tokens: sql<number>`coalesce(sum(${requests.totalTokens}),0)::int`,
        cost: sql<number>`coalesce(sum(${requests.costPaise}),0)::bigint`,
      })
      .from(requests)
      .leftJoin(models, eq2(models.id, requests.modelId))
      .where(and(...todayConditions));

    const windowConditions = [eq(requests.userId, user.id)];
    if (windowStart) windowConditions.push(gte(requests.createdAt, windowStart));
    if (apiKeyFilter) windowConditions.push(eq(requests.apiKeyId, apiKeyFilter));
    if (modelFilter) windowConditions.push(sql`coalesce(${models.slug}, ${requests.requestedModel}, 'unknown') = ${modelFilter}`);

    const [monthStats] = await db
      .select({
        n: sql<number>`count(*)::int`,
        tokens: sql<number>`coalesce(sum(${requests.totalTokens}),0)::int`,
        cost: sql<number>`coalesce(sum(${requests.costPaise}),0)::bigint`,
        avgLatencyMs: sql<number>`coalesce(avg(${requests.latencyMs}),0)::float`,
      })
      .from(requests)
      .leftJoin(models, eq2(models.id, requests.modelId))
      .where(and(...windowConditions));

    const userKeyRows = await db
      .select({ id: apiKeys.id, name: apiKeys.name, prefix: apiKeys.prefix, revokedAt: apiKeys.revokedAt })
      .from(apiKeys)
      .where(eq(apiKeys.userId, user.id))
      .orderBy(desc(apiKeys.createdAt));
    const activeKeyRows = userKeyRows.filter((k) => !k.revokedAt);

    const subRows = await db.select({ plan: plans }).from(subscriptions).innerJoin(plans, eq2(subscriptions.planId, plans.id)).where(eq2(subscriptions.userId, user.id));
    const plan = subRows.find((s) => s.plan)?.plan ?? null;
    const [freeToday] = await db.select({ n: sql<number>`coalesce(sum(count),0)::int` }).from(freeUsage).where(eq2(freeUsage.userId, user.id));
    const astraRows = await db.select().from(astraEntitlements).where(and2(eq2(astraEntitlements.userId, user.id), eq2(astraEntitlements.status, "active"), gte2(astraEntitlements.expiresAt, now)));
    const astra = astraRows[0] ?? null;

    const totalMonthRequests = monthStats?.n ?? 0;
    const modelUsageRows = await db
      .select({
        id: sql<string>`coalesce(${models.slug}, ${requests.requestedModel}, 'unknown')`,
        requests: sql<number>`count(*)::int`,
        tokens: sql<number>`coalesce(sum(${requests.totalTokens}),0)::int`,
        costPaise: sql<number>`coalesce(sum(${requests.costPaise}),0)::bigint`,
      })
      .from(requests)
      .leftJoin(models, eq2(models.id, requests.modelId))
      .where(and(...windowConditions))
      .groupBy(sql`coalesce(${models.slug}, ${requests.requestedModel}, 'unknown')`)
      .orderBy(desc(sql`count(*)`));

    const PALETTE = ["#3b82f6", "#10b981", "#8b5cf6", "#f59e0b", "#06b6d4", "#ec4899", "#6366f1", "#14b8a6", "#f97316", "#84cc16"];
    const modelsList = modelUsageRows
      .filter((r) => r.id && r.id !== "unknown")
      .map((r, idx) => ({
        id: r.id,
        spend: Number((Number(r.costPaise) / paisePerUsd).toFixed(2)),
        requests: r.requests,
        tokens: r.tokens,
        sharePercent: totalMonthRequests > 0 ? Number(((r.requests / totalMonthRequests) * 100).toFixed(1)) : 0,
        color: PALETTE[idx % PALETTE.length],
      }));

    const sinceSeries = new Date(Date.now() - (daysToShow - 1) * 86400_000);
    const seriesConditions = [eq(requests.userId, user.id), gte2(requests.createdAt, windowStart && windowStart > sinceSeries ? windowStart : sinceSeries)];
    if (apiKeyFilter) seriesConditions.push(eq(requests.apiKeyId, apiKeyFilter));
    if (modelFilter) seriesConditions.push(sql`coalesce(${models.slug}, ${requests.requestedModel}, 'unknown') = ${modelFilter}`);

    const recentRows = await db
      .select({
        createdAt: requests.createdAt,
        model: sql<string>`coalesce(${models.slug}, ${requests.requestedModel}, 'unknown')`,
        totalTokens: requests.totalTokens,
        costPaise: requests.costPaise,
      })
      .from(requests)
      .leftJoin(models, eq2(models.id, requests.modelId))
      .where(and(...seriesConditions));

    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const dailySeries: Array<{
      dateLabel: string;
      dateKey: string;
      totalRequests: number;
      totalTokens: number;
      totalSpend: number;
      breakdown: Record<string, { requests: number; tokens: number; spend: number }>;
    }> = [];

    for (let i = daysToShow - 1; i >= 0; i--) {
      const targetDate = new Date(now.getTime() - i * 86400_000);
      const yyyy = targetDate.getUTCFullYear();
      const mm = String(targetDate.getUTCMonth() + 1).padStart(2, "0");
      const dd = String(targetDate.getUTCDate()).padStart(2, "0");
      const dateKey = `${yyyy}-${mm}-${dd}`;
      const dateLabel = `${monthNames[targetDate.getUTCMonth()]} ${targetDate.getUTCDate()}`;

      const dayRecords = recentRows.filter((r) => r.createdAt.toISOString().startsWith(dateKey));
      const breakdown: Record<string, { requests: number; tokens: number; spend: number }> = {};
      let dayReqs = 0;
      let dayTokens = 0;
      let daySpend = 0;

      for (const r of dayRecords) {
        dayReqs += 1;
        dayTokens += r.totalTokens || 0;
        const spend = (r.costPaise || 0) / paisePerUsd;
        daySpend += spend;
        const mKey = r.model || "unknown";
        if (!breakdown[mKey]) {
          breakdown[mKey] = { requests: 0, tokens: 0, spend: 0 };
        }
        breakdown[mKey].requests += 1;
        breakdown[mKey].tokens += r.totalTokens || 0;
        breakdown[mKey].spend += spend;
      }

      dailySeries.push({
        dateLabel,
        dateKey,
        totalRequests: dayReqs,
        totalTokens: dayTokens,
        totalSpend: Number(daySpend.toFixed(2)),
        breakdown,
      });
    }

    // Heatmap: past 365 days
    const sinceYear = new Date(Date.now() - 365 * 86400_000);
    const yearConditions = [eq2(requests.userId, user.id), gte2(requests.createdAt, sinceYear)];
    if (apiKeyFilter) yearConditions.push(eq(requests.apiKeyId, apiKeyFilter));
    if (modelFilter) yearConditions.push(sql`coalesce(${models.slug}, ${requests.requestedModel}, 'unknown') = ${modelFilter}`);

    const yearRows = await db
      .select({
        createdAt: requests.createdAt,
      })
      .from(requests)
      .leftJoin(models, eq2(models.id, requests.modelId))
      .where(and(...yearConditions));

    const activeDaysMap: Record<string, number> = {};
    for (const r of yearRows) {
      const dateKey = r.createdAt.toISOString().slice(0, 10);
      activeDaysMap[dateKey] = (activeDaysMap[dateKey] || 0) + 1;
    }
    const activeDaysCount = Object.keys(activeDaysMap).length;
    const avgLatencySec = totalMonthRequests > 0 ? Number(((monthStats?.avgLatencyMs ?? 0) / 1000).toFixed(2)) : 0;

    return {
      balancePaise: balance,
      balanceFormatted: formatMoney(balance),
      usdToInrRate,
      today: { requests: today?.n ?? 0, tokens: today?.tokens ?? 0, costPaise: Number(today?.cost ?? 0) },
      month: { requests: totalMonthRequests, tokens: monthStats?.tokens ?? 0, costPaise: Number(monthStats?.cost ?? 0) },
      avgLatencySec,
      models: modelsList,
      dailySeries,
      activeDaysCount,
      activeDaysMap,
      activeKeys: activeKeyRows.length,
      apiKeys: activeKeyRows.map((k) => ({ id: k.id, name: k.name, prefix: k.prefix })),
      freeUsed: freeToday?.n ?? 0,
      dailyFreeQuota,
      subscription: subscriptionState,
      plan: {
        slug: subscriptionState.planSlug,
        name: subscriptionState.planName,
        freeRpm: subscriptionState.freeRpm,
        queuePriority: subscriptionState.queuePriority,
        isProUnlimited: subscriptionState.isProUnlimited,
        expiresAt: subscriptionState.expiresAt,
      },
      astra: astra ? { active: true, expiresAt: astra.expiresAt.toISOString(), daysLeft: Math.max(0, Math.ceil((astra.expiresAt.getTime() - now.getTime()) / 86400_000)) } : { active: false, expiresAt: null },
      queue: queueSnapshot(),
    };
  });

  // Time series for dashboard charts — real data only (§80)
  app.get("/dashboard/series", async (request) => {
    const user = await requireUser(request);
    const q = z
      .object({
        days: z.coerce.number().int().min(1).max(90).default(7),
        model: z.string().max(120).optional(),
        apiKeyId: z.string().max(64).optional(),
      })
      .parse(request.query ?? {});
    const days = q.days;
    const modelFilter = q.model && q.model !== "By Model" && q.model !== "all" ? q.model.trim() : null;
    const apiKeyFilter = parseOptionalApiKeyId(q.apiKeyId);
    const db = await getDb();
    const since = new Date(Date.now() - days * 86400_000);
    const conditions = [eq(requests.userId, user.id), gte(requests.createdAt, since)];
    if (apiKeyFilter) conditions.push(eq(requests.apiKeyId, apiKeyFilter));
    if (modelFilter) conditions.push(sql`coalesce(${models.slug}, ${requests.requestedModel}, 'unknown') = ${modelFilter}`);

    const rows = await db
      .select({
        createdAt: requests.createdAt,
        totalTokens: requests.totalTokens,
        costPaise: requests.costPaise,
        status: requests.status,
      })
      .from(requests)
      .leftJoin(models, eq2(models.id, requests.modelId))
      .where(and(...conditions));
    const buckets = new Map<string, { date: string; requests: number; tokens: number; costPaise: number; errors: number }>();
    for (let i = 0; i < days; i++) {
      const d = new Date(Date.now() - (days - 1 - i) * 86400_000);
      const key = d.toISOString().slice(0, 10);
      buckets.set(key, { date: key, requests: 0, tokens: 0, costPaise: 0, errors: 0 });
    }
    for (const r of rows) {
      const key = r.createdAt.toISOString().slice(0, 10);
      const b = buckets.get(key);
      if (!b) continue;
      b.requests++;
      b.tokens += r.totalTokens;
      b.costPaise += r.costPaise;
      if (r.status === "error") b.errors++;
    }
    return { items: [...buckets.values()] };
  });

  // Activity / request log (§17)
  app.get("/dashboard/activity", async (request) => {
    const user = await requireUser(request);
    const q = z
      .object({
        limit: z.coerce.number().int().min(1).max(100).default(25),
        offset: z.coerce.number().int().min(0).max(100_000).default(0),
        status: z.string().max(32).optional(),
        model: z.string().max(120).optional(),
        days: z.coerce.number().int().min(1).max(365).optional(),
      })
      .parse(request.query ?? {});
    const db = await getDb();
    const conditions = [eq(requests.userId, user.id)];
    if (q.status === "errors" || q.status === "error" || q.status === "failed") conditions.push(eq(requests.status, "error"));
    if (q.status === "success") conditions.push(eq(requests.status, "success"));
    if (q.days) {
      conditions.push(gte(requests.createdAt, new Date(Date.now() - q.days * 86400_000)));
    }
    if (q.model && q.model !== "all") {
      conditions.push(sql`coalesce(${models.slug}, ${requests.requestedModel}, 'unknown') = ${q.model}`);
    }
    const rows = await db.select({ r: requests, m: models, p: providers }).from(requests)
      .leftJoin(models, eq2(models.id, requests.modelId))
      .leftJoin(providers, eq2(providers.id, requests.providerId))
      .where(and(...conditions))
      .orderBy(desc(requests.createdAt))
      .limit(q.limit)
      .offset(q.offset);
    const [total] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(requests)
      .leftJoin(models, eq2(models.id, requests.modelId))
      .where(and(...conditions));
    return {
      total: total?.n ?? 0,
      items: rows.map((x) => ({
        id: x.r.id,
        createdAt: x.r.createdAt.toISOString(),
        completedAt: x.r.completedAt ? x.r.completedAt.toISOString() : null,
        model: x.m?.slug ?? x.r.requestedModel ?? null,
        modelName: x.m?.name ?? x.r.requestedModel ?? null,
        provider: x.p?.slug ?? null,
        providerModel: x.r.providerModel ?? null,
        endpoint: x.r.endpoint ?? "/v1/chat/completions",
        status: x.r.status,
        httpStatus: x.r.httpStatus,
        inputTokens: x.r.inputTokens,
        outputTokens: x.r.outputTokens,
        totalTokens: x.r.totalTokens,
        cachedTokens: x.r.cachedTokens,
        reasoningTokens: x.r.reasoningTokens,
        toolCount: x.r.toolCount,
        latencyMs: x.r.latencyMs,
        ttftMs: x.r.ttftMs,
        costPaise: x.r.costPaise,
        isFree: x.r.isFree,
        streaming: x.r.streaming,
        usageSource: x.r.usageSource,
        errorCode: x.r.errorCode,
        errorMessage: x.r.errorMessage,
        route: x.r.route,
        queueWaitMs: x.r.queueWaitMs,
      })),
    };
  });

  // Request inspector (§36)
  app.get("/dashboard/activity/:id", async (request) => {
    const user = await requireUser(request);
    const { id } = z.object({ id: z.string().trim().min(1).max(128).regex(/^[\w-]+$/) }).parse(request.params);
    const db = await getDb();
    const rows = await db.select({ r: requests, m: models, p: providers, k: apiKeys }).from(requests)
      .leftJoin(models, eq2(models.id, requests.modelId))
      .leftJoin(providers, eq2(providers.id, requests.providerId))
      .leftJoin(apiKeys, eq2(apiKeys.id, requests.apiKeyId))
      .where(eq2(requests.id, id));
    const row = rows[0];
    if (!row || row.r.userId !== user.id) throw new ApiError("not_found", "Request not found.");
    const attempts = await db.select().from(requestAttempts).where(eq2(requestAttempts.requestId, id)).orderBy(requestAttempts.attempt);
    return {
      request: {
        id: row.r.id,
        createdAt: row.r.createdAt.toISOString(),
        completedAt: row.r.completedAt ? row.r.completedAt.toISOString() : null,
        model: row.m?.slug ?? row.r.requestedModel ?? null,
        provider: row.p?.slug ?? null,
        providerModel: row.r.providerModel ?? null,
        endpoint: row.r.endpoint ?? "/v1/chat/completions",
        status: row.r.status,
        httpStatus: row.r.httpStatus,
        route: row.r.route,
        latencyMs: row.r.latencyMs,
        ttftMs: row.r.ttftMs,
        queueWaitMs: row.r.queueWaitMs,
        inputTokens: row.r.inputTokens,
        outputTokens: row.r.outputTokens,
        totalTokens: row.r.totalTokens,
        cachedTokens: row.r.cachedTokens,
        reasoningTokens: row.r.reasoningTokens,
        toolCount: row.r.toolCount,
        diagnosticTrace: row.r.diagnosticTrace ?? null,
        costPaise: row.r.costPaise,
        streaming: row.r.streaming,
        isFree: row.r.isFree,
        errorCode: row.r.errorCode,
        errorMessage: row.r.errorMessage,
        apiKey: row.k ? { name: row.k.name, prefix: row.k.prefix } : null,
      },
      attempts: attempts.map((a) => ({
        step: a.attempt,
        provider: null,
        providerModelId: a.providerModelId ?? null,
        status: a.status,
        httpStatus: a.httpStatus,
        latencyMs: a.latencyMs,
        retryReason: a.retryReason ?? null,
        error: a.error,
        at: a.createdAt.toISOString(),
      })),
      timeline: [
        { step: "Request received", at: row.r.createdAt.toISOString() },
        { step: "Authentication", ok: true },
        { step: "Model resolution", model: row.m?.slug ?? null },
        { step: "Provider selection", provider: row.p?.slug ?? null, route: row.r.route },
        ...(row.r.queueWaitMs ? [{ step: "Free queue wait", ms: row.r.queueWaitMs }] : []),
        ...(row.r.ttftMs ? [{ step: "First token", ms: row.r.ttftMs }] : []),
        { step: "Completion", status: row.r.status, ms: row.r.latencyMs },
        { step: "Billing", costPaise: row.r.costPaise },
      ],
    };
  });

  // Usage aggregates by model/provider (strictly scoped to the authenticated user)
  app.get("/dashboard/usage", async (request) => {
    const user = await requireUser(request);
    const q = z.object({ days: z.coerce.number().int().min(1).max(365).default(30) }).parse(request.query ?? {});
    const days = q.days;
    const db = await getDb();
    const now = new Date();
    const startOfUtcDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const since = new Date(now.getTime() - days * 86400_000);

    const [byModel, byProvider, [todayStats], [windowStats]] = await Promise.all([
      db.select({
        model: sql<string>`coalesce(${models.slug}, ${requests.requestedModel}, 'unknown')`,
        provider: sql<string>`coalesce(max(${providers.slug}), 'prorouter')`,
        n: sql<number>`count(*)::int`,
        inputTokens: sql<number>`coalesce(sum(${requests.inputTokens}),0)::bigint`,
        outputTokens: sql<number>`coalesce(sum(${requests.outputTokens}),0)::bigint`,
        tokens: sql<number>`coalesce(sum(${requests.totalTokens}),0)::bigint`,
        cost: sql<number>`coalesce(sum(${requests.costPaise}),0)::bigint`,
      }).from(requests)
        .leftJoin(models, eq2(models.id, requests.modelId))
        .leftJoin(providers, eq2(providers.id, requests.providerId))
        .where(and(eq2(requests.userId, user.id), gte2(requests.createdAt, since)))
        .groupBy(sql`coalesce(${models.slug}, ${requests.requestedModel}, 'unknown')`)
        .orderBy(desc(sql`count(*)`)),
      db.select({
        provider: sql<string>`coalesce(${providers.slug}, 'prorouter')`,
        n: sql<number>`count(*)::int`,
        tokens: sql<number>`coalesce(sum(${requests.totalTokens}),0)::bigint`,
      }).from(requests)
        .leftJoin(providers, eq2(providers.id, requests.providerId))
        .where(and(eq2(requests.userId, user.id), gte2(requests.createdAt, since)))
        .groupBy(sql`coalesce(${providers.slug}, 'prorouter')`)
        .orderBy(desc(sql`count(*)`)),
      db.select({
        requests: sql<number>`count(*)::int`,
        successCount: sql<number>`coalesce(sum(case when ${requests.status} = 'success' then 1 else 0 end),0)::int`,
        failedCount: sql<number>`coalesce(sum(case when ${requests.status} <> 'success' then 1 else 0 end),0)::int`,
        inputTokens: sql<number>`coalesce(sum(${requests.inputTokens}),0)::bigint`,
        outputTokens: sql<number>`coalesce(sum(${requests.outputTokens}),0)::bigint`,
        totalTokens: sql<number>`coalesce(sum(${requests.totalTokens}),0)::bigint`,
        costPaise: sql<number>`coalesce(sum(${requests.costPaise}),0)::bigint`,
      }).from(requests)
        .where(and(eq2(requests.userId, user.id), gte2(requests.createdAt, startOfUtcDay))),
      db.select({
        requests: sql<number>`count(*)::int`,
        successCount: sql<number>`coalesce(sum(case when ${requests.status} = 'success' then 1 else 0 end),0)::int`,
        failedCount: sql<number>`coalesce(sum(case when ${requests.status} <> 'success' then 1 else 0 end),0)::int`,
        avgLatencyMs: sql<number>`coalesce(avg(${requests.latencyMs}),0)::float`,
        inputTokens: sql<number>`coalesce(sum(${requests.inputTokens}),0)::bigint`,
        outputTokens: sql<number>`coalesce(sum(${requests.outputTokens}),0)::bigint`,
        totalTokens: sql<number>`coalesce(sum(${requests.totalTokens}),0)::bigint`,
        costPaise: sql<number>`coalesce(sum(${requests.costPaise}),0)::bigint`,
      }).from(requests)
        .where(and(eq2(requests.userId, user.id), gte2(requests.createdAt, since))),
    ]);

    return {
      byModel: byModel.map((r) => ({
        model: r.model,
        provider: r.provider,
        n: Number(r.n),
        inputTokens: Number(r.inputTokens),
        outputTokens: Number(r.outputTokens),
        tokens: Number(r.tokens),
        cost: Number(r.cost),
      })),
      byProvider: byProvider.map((r) => ({
        provider: r.provider,
        n: Number(r.n),
        tokens: Number(r.tokens),
      })),
      today: {
        requests: Number(todayStats?.requests ?? 0),
        successCount: Number(todayStats?.successCount ?? 0),
        failedCount: Number(todayStats?.failedCount ?? 0),
        inputTokens: Number(todayStats?.inputTokens ?? 0),
        outputTokens: Number(todayStats?.outputTokens ?? 0),
        totalTokens: Number(todayStats?.totalTokens ?? 0),
        costPaise: Number(todayStats?.costPaise ?? 0),
      },
      window: {
        days,
        requests: Number(windowStats?.requests ?? 0),
        successCount: Number(windowStats?.successCount ?? 0),
        failedCount: Number(windowStats?.failedCount ?? 0),
        uniqueModels: byModel.length,
        avgLatencyMs: Math.round(Number(windowStats?.avgLatencyMs ?? 0)),
        inputTokens: Number(windowStats?.inputTokens ?? 0),
        outputTokens: Number(windowStats?.outputTokens ?? 0),
        totalTokens: Number(windowStats?.totalTokens ?? 0),
        costPaise: Number(windowStats?.costPaise ?? 0),
      },
      updatedAt: now.toISOString(),
    };
  });

  // Notifications (§38)
  app.get("/notifications", async (request) => {
    const user = await requireUser(request);
    const db = await getDb();
    const rows = await db.select().from(notifications).where(eq(notifications.userId, user.id)).orderBy(desc(notifications.createdAt)).limit(30);
    return { items: rows.map((n) => ({ ...n, createdAt: n.createdAt.toISOString(), readAt: n.readAt?.toISOString() ?? null })) };
  });

  app.post("/notifications/read", async (request) => {
    const user = await requireUser(request);
    const db = await getDb();
    await db.update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.userId, user.id), sql`${notifications.readAt} IS NULL`));
    return { ok: true };
  });

  // Status page (§37)
  app.get("/status", async () => {
    const db = await getDb();
    const providerRows = await db.select().from(providers);
    const healthRows = await db.select().from(providerHealth).orderBy(desc(providerHealth.checkedAt)).limit(50);
    const incidentRows = await db.select().from(incidents).orderBy(desc(incidents.startedAt)).limit(20);
    const snapshot = queueSnapshot();
    const services = [
      { name: "API", operational: true },
      { name: "Chat completions", operational: true },
      { name: "Dashboard", operational: true },
      { name: "Billing", operational: true },
      { name: "Free model queue", operational: true },
    ];
    return {
      services: services.map((s) => ({ ...s, status: s.operational ? "operational" : "degraded" })),
      providers: providerRows.map((p) => {
        const h = healthRows.find((x) => x.providerId === p.id);
        const status =
          h && h.available
            ? "operational"
            : h && !h.available
              ? "degraded"
              : p.status === "active"
                ? "operational"
                : p.status === "degraded"
                  ? "degraded"
                  : p.status === "disabled"
                    ? "disabled"
                    : "unverified";
        return {
          slug: p.slug,
          name: p.name,
          status,
          lastChecked: (p.lastHealthAt ?? h?.checkedAt)?.toISOString() ?? null,
          latencyMs: h?.latencyMs ?? null,
          message: p.healthMessage ?? (p.lastHealthAt ? null : "Awaiting initial health probe"),
        };
      }),
      queue: snapshot,
      incidents: incidentRows.map((i) => ({ id: i.id, service: i.service, severity: i.severity, status: i.status, title: i.title, body: i.body, startedAt: i.startedAt.toISOString(), resolvedAt: i.resolvedAt?.toISOString() ?? null })),
    };
  });
}