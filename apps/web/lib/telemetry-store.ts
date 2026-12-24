// Real-time Unified Telemetry Store for ProRouter
// Tracks real requests from /v1/* and Playground with strict per-user isolation
// and provides aggregated live platform stats for the public homepage.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export interface TelemetryRecord {
  id: string;
  createdAt: string;
  model: string;
  provider?: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  latencyMs: number;
  costPaise: number;
  status: "success" | "error";
  userId?: string;
  userEmail?: string;
  accountNumber?: string;
  apiKey?: string;
  apiKeyId?: string;
}

export interface TelemetryUserScope {
  userId?: string;
  userEmail?: string;
}

export interface PlatformStats {
  today: {
    requests: number;
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    activeUsers: number;
  };
  allTime: {
    requests: number;
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    totalUsers: number;
  };
  live?: {
    activeNow: number;
    requestsLast15m: number;
  };
  updatedAt: string;
}

type TelemetryEventListener = (event: string, data: Record<string, any>) => void;

declare global {
  // eslint-disable-next-line no-var
  var __PRO_ROUTER_TELEMETRY__: TelemetryRecord[] | undefined;
  // eslint-disable-next-line no-var
  var __PRO_ROUTER_TELEMETRY_LOADED__: boolean | undefined;
  // eslint-disable-next-line no-var
  var __PRO_ROUTER_EVENT_LISTENERS__: Map<string, Set<TelemetryEventListener>> | undefined;
}

const MAX_RECORDS = 10_000;

function resolveStoreFilePath(): string {
  const candidates = [
    path.join(/*turbopackIgnore: true*/ os.tmpdir(), "prorouter-web-telemetry.json"),
  ];
  for (const candidate of candidates) {
    try {
      const dir = path.dirname(candidate);
      if (!fs.existsSync(/*turbopackIgnore: true*/ dir)) {
        fs.mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true });
      }
      fs.accessSync(/*turbopackIgnore: true*/ dir, fs.constants.W_OK);
      return candidate;
    } catch {
      continue;
    }
  }
  return candidates[0];
}

function getListenerMap(): Map<string, Set<TelemetryEventListener>> {
  if (!globalThis.__PRO_ROUTER_EVENT_LISTENERS__) {
    globalThis.__PRO_ROUTER_EVENT_LISTENERS__ = new Map();
  }
  return globalThis.__PRO_ROUTER_EVENT_LISTENERS__;
}

export function subscribeTelemetryEvents(userId: string, listener: TelemetryEventListener): () => void {
  const map = getListenerMap();
  let set = map.get(userId);
  if (!set) {
    set = new Set();
    map.set(userId, set);
  }
  set.add(listener);
  return () => {
    set?.delete(listener);
    if (set && set.size === 0) map.delete(userId);
  };
}

export function publishTelemetryEvent(userId: string | undefined, event: string, data: Record<string, any>): void {
  if (!userId) return;
  const set = getListenerMap().get(userId);
  if (!set || set.size === 0) return;
  for (const listener of set) {
    try {
      listener(event, data);
    } catch {
      // Ignore individual SSE connection write failures
    }
  }
}

function getStore(): TelemetryRecord[] {
  if (!globalThis.__PRO_ROUTER_TELEMETRY__) {
    globalThis.__PRO_ROUTER_TELEMETRY__ = [];
  }
  if (!globalThis.__PRO_ROUTER_TELEMETRY_LOADED__ && !process.env.VITEST) {
    globalThis.__PRO_ROUTER_TELEMETRY_LOADED__ = true;
    try {
      const file = resolveStoreFilePath();
      if (fs.existsSync(/*turbopackIgnore: true*/ file)) {
        const parsed = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ file, "utf8"));
        if (Array.isArray(parsed)) {
          globalThis.__PRO_ROUTER_TELEMETRY__ = parsed.slice(0, MAX_RECORDS);
        }
      }
    } catch {
      // Non-fatal: operate purely in memory on read-only environments
    }
  }
  return globalThis.__PRO_ROUTER_TELEMETRY__;
}

function persistStore(store: TelemetryRecord[]): void {
  if (process.env.VITEST) return;
  try {
    const file = resolveStoreFilePath();
    fs.writeFileSync(/*turbopackIgnore: true*/ file, JSON.stringify(store.slice(0, MAX_RECORDS)), "utf8");
  } catch {
    // Ignore disk persistence errors in restricted environments
  }
}

export function recordTelemetryRequest(data: {
  model: string;
  provider?: string;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  latencyMs?: number;
  costPaise?: number;
  status?: "success" | "error";
  userId?: string;
  userEmail?: string;
  accountNumber?: string;
  apiKey?: string;
  apiKeyId?: string;
}): TelemetryRecord {
  const store = getStore();
  const isError = data.status === "error";
  const pt = Math.max(0, Math.round(data.promptTokens ?? 0));
  const ct = Math.max(0, Math.round(data.completionTokens ?? 0));
  const tt = isError
    ? 0
    : Math.max(pt + ct, Math.round(data.totalTokens ?? (pt + ct)));

  const resolvedModel = (data.model || "deepseek-v4.1-flash").toLowerCase();
  const inferredProvider =
    data.provider ||
    (resolvedModel.includes("/") ? resolvedModel.split("/")[0] : "prorouter");

  const record: TelemetryRecord = {
    id: "req_" + Math.random().toString(16).slice(2, 10),
    createdAt: new Date().toISOString(),
    model: resolvedModel,
    provider: inferredProvider,
    promptTokens: pt,
    completionTokens: ct,
    totalTokens: tt,
    latencyMs: Math.max(1, Math.round(data.latencyMs || 1200)),
    costPaise: Math.max(0, Math.round(data.costPaise || 0)),
    status: data.status || "success",
    userId: data.userId,
    userEmail: data.userEmail?.toLowerCase(),
    accountNumber: data.accountNumber,
    apiKey: data.apiKey,
    apiKeyId: data.apiKeyId,
  };

  store.unshift(record);
  if (store.length > MAX_RECORDS) {
    store.length = MAX_RECORDS;
  }
  persistStore(store);

  if (record.userId) {
    publishTelemetryEvent(
      record.userId,
      record.status === "error" ? "usage.request.failed" : "usage.request.completed",
      {
        requestId: record.id,
        model: record.model,
        provider: record.provider,
        inputTokens: record.promptTokens,
        outputTokens: record.completionTokens,
        totalTokens: record.totalTokens,
        costPaise: record.costPaise,
        latencyMs: record.latencyMs,
      }
    );
  }

  return record;
}

function matchesUserScope(r: TelemetryRecord, scope?: TelemetryUserScope): boolean {
  if (!scope) return true;
  if (!scope.userId && !scope.userEmail) return false;
  if (scope.userId && r.userId && r.userId === scope.userId) return true;
  if (scope.userEmail && r.userEmail && r.userEmail.toLowerCase() === scope.userEmail.toLowerCase()) return true;
  return false;
}

const PALETTE = [
  "#3b82f6",
  "#10b981",
  "#8b5cf6",
  "#f59e0b",
  "#06b6d4",
  "#ec4899",
  "#6366f1",
  "#14b8a6",
  "#f97316",
  "#84cc16",
];

export function getTelemetryOverview(
  timeFilter = "This month",
  modelFilter = "By Model",
  userScope?: TelemetryUserScope,
  daysWindow?: number
) {
  const store = getStore().filter((r) => matchesUserScope(r, userScope));
  const now = new Date();
  const todayDateStr = now.toISOString().slice(0, 10);
  const currentMonth = now.getUTCMonth();
  const currentYear = now.getUTCFullYear();

  const filtered = store.filter((r) => {
    const d = new Date(r.createdAt);
    if (modelFilter !== "By Model" && r.model !== modelFilter.toLowerCase()) {
      return false;
    }
    if (timeFilter === "Today") {
      return d.toISOString().slice(0, 10) === todayDateStr;
    }
    if (timeFilter === "Last 7 days") {
      return now.getTime() - d.getTime() <= 7 * 86400000;
    }
    if (timeFilter === "This month") {
      return d.getUTCMonth() === currentMonth && d.getUTCFullYear() === currentYear;
    }
    if (timeFilter === "Last 30 days") {
      return now.getTime() - d.getTime() <= 30 * 86400000;
    }
    return true;
  });

  const activeRecords = filtered;
  const totalRequests = activeRecords.length;
  const totalTokens = activeRecords.reduce((acc, r) => acc + (r.totalTokens || 0), 0);
  const totalCostPaise = activeRecords.reduce((acc, r) => acc + (r.costPaise || 0), 0);
  const totalLatencyMs = activeRecords.reduce((acc, r) => acc + (r.latencyMs || 0), 0);
  const avgLatencySec = totalRequests > 0 ? Number((totalLatencyMs / totalRequests / 1000).toFixed(2)) : 0;

  const modelMap = new Map<string, { spendUsd: number; costPaise: number; requests: number; inputTokens: number; outputTokens: number; tokens: number }>();
  for (const r of activeRecords) {
    const existing = modelMap.get(r.model) || { spendUsd: 0, costPaise: 0, requests: 0, inputTokens: 0, outputTokens: 0, tokens: 0 };
    existing.requests += 1;
    existing.inputTokens += r.promptTokens || 0;
    existing.outputTokens += r.completionTokens || 0;
    existing.tokens += r.totalTokens || 0;
    existing.costPaise += r.costPaise || 0;
    existing.spendUsd += (r.costPaise || 0) / 8500;
    modelMap.set(r.model, existing);
  }

  const modelsList = Array.from(modelMap.entries())
    .map(([id, stats], idx) => ({
      id,
      spend: Number(stats.spendUsd.toFixed(2)),
      costPaise: stats.costPaise,
      requests: stats.requests,
      inputTokens: stats.inputTokens,
      outputTokens: stats.outputTokens,
      tokens: stats.tokens,
      sharePercent: totalRequests > 0 ? Number(((stats.requests / totalRequests) * 100).toFixed(1)) : 0,
      color: PALETTE[idx % PALETTE.length],
    }))
    .sort((a, b) => b.requests - a.requests);

  const daysToShow = Math.min(Math.max(daysWindow ?? 4, 1), 90);
  const dailySeries: Array<{
    date: string;
    dateLabel: string;
    dateKey: string;
    requests: number;
    tokens: number;
    costPaise: number;
    errors: number;
    totalRequests: number;
    totalTokens: number;
    totalSpend: number;
    breakdown: Record<string, { requests: number; tokens: number; spend: number }>;
  }> = [];

  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  for (let i = daysToShow - 1; i >= 0; i--) {
    const targetDate = new Date(now.getTime() - i * 86400000);
    const yyyy = targetDate.getUTCFullYear();
    const mm = String(targetDate.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(targetDate.getUTCDate()).padStart(2, "0");
    const dateKey = `${yyyy}-${mm}-${dd}`;
    const dateLabel = `${monthNames[targetDate.getUTCMonth()]} ${targetDate.getUTCDate()}`;

    const dayRecords = store.filter((r) => r.createdAt.startsWith(dateKey));
    const breakdown: Record<string, { requests: number; tokens: number; spend: number }> = {};
    let dayReqs = 0;
    let dayTokens = 0;
    let dayCostPaise = 0;
    let daySpend = 0;
    let dayErrors = 0;

    for (const r of dayRecords) {
      dayReqs += 1;
      dayTokens += r.totalTokens || 0;
      dayCostPaise += r.costPaise || 0;
      const spend = (r.costPaise || 0) / 8500;
      daySpend += spend;
      if (r.status === "error") dayErrors += 1;
      if (!breakdown[r.model]) {
        breakdown[r.model] = { requests: 0, tokens: 0, spend: 0 };
      }
      breakdown[r.model].requests += 1;
      breakdown[r.model].tokens += r.totalTokens || 0;
      breakdown[r.model].spend += spend;
    }

    dailySeries.push({
      date: dateKey,
      dateLabel,
      dateKey,
      requests: dayReqs,
      tokens: dayTokens,
      costPaise: dayCostPaise,
      errors: dayErrors,
      totalRequests: dayReqs,
      totalTokens: dayTokens,
      totalSpend: Number(daySpend.toFixed(2)),
      breakdown,
    });
  }

  const activeDaysMap: Record<string, number> = {};
  for (const r of store) {
    const dateKey = r.createdAt.slice(0, 10);
    activeDaysMap[dateKey] = (activeDaysMap[dateKey] || 0) + 1;
  }
  const uniqueActiveDaysCount = Object.keys(activeDaysMap).length;
  const todayRecords = store.filter((r) => r.createdAt.startsWith(todayDateStr));

  return {
    balancePaise: 0,
    balanceFormatted: "₹0.00",
    month: {
      requests: totalRequests,
      tokens: totalTokens,
      costPaise: totalCostPaise,
    },
    today: {
      requests: todayRecords.length,
      tokens: todayRecords.reduce((acc, r) => acc + (r.totalTokens || 0), 0),
      costPaise: todayRecords.reduce((acc, r) => acc + (r.costPaise || 0), 0),
    },
    avgLatencySec,
    models: modelsList,
    dailySeries,
    activeDaysCount: uniqueActiveDaysCount,
    activeDaysMap,
  };
}

export function getUserUsageSummary(userScope: TelemetryUserScope, days = 30) {
  const safeDays = Math.min(Math.max(Number(days) || 30, 1), 365);
  const store = getStore().filter((r) => matchesUserScope(r, userScope));
  const now = new Date();
  const todayDateStr = now.toISOString().slice(0, 10);
  const sinceMs = now.getTime() - safeDays * 86400000;

  const todayRecords = store.filter((r) => r.createdAt.startsWith(todayDateStr));
  const windowRecords = store.filter((r) => new Date(r.createdAt).getTime() >= sinceMs);

  const modelMap = new Map<string, { provider: string; n: number; inputTokens: number; outputTokens: number; tokens: number; cost: number }>();
  const providerMap = new Map<string, { n: number; tokens: number }>();

  let winInput = 0;
  let winOutput = 0;
  let winTotal = 0;
  let winCost = 0;
  let winSuccess = 0;
  let winFailed = 0;
  let winLatencySum = 0;

  for (const r of windowRecords) {
    winInput += r.promptTokens || 0;
    winOutput += r.completionTokens || 0;
    winTotal += r.totalTokens || 0;
    winCost += r.costPaise || 0;
    winLatencySum += r.latencyMs || 0;
    if (r.status === "error") winFailed += 1;
    else winSuccess += 1;

    const pKey = r.provider || "prorouter";
    const mEntry = modelMap.get(r.model) || { provider: pKey, n: 0, inputTokens: 0, outputTokens: 0, tokens: 0, cost: 0 };
    mEntry.n += 1;
    mEntry.provider = pKey;
    mEntry.inputTokens += r.promptTokens || 0;
    mEntry.outputTokens += r.completionTokens || 0;
    mEntry.tokens += r.totalTokens || 0;
    mEntry.cost += r.costPaise || 0;
    modelMap.set(r.model, mEntry);

    const pEntry = providerMap.get(pKey) || { n: 0, tokens: 0 };
    pEntry.n += 1;
    pEntry.tokens += r.totalTokens || 0;
    providerMap.set(pKey, pEntry);
  }

  return {
    byModel: Array.from(modelMap.entries())
      .map(([model, s]) => ({ model, ...s }))
      .sort((a, b) => b.n - a.n),
    byProvider: Array.from(providerMap.entries())
      .map(([provider, s]) => ({ provider, ...s }))
      .sort((a, b) => b.n - a.n),
    today: {
      requests: todayRecords.length,
      successCount: todayRecords.filter((r) => r.status !== "error").length,
      failedCount: todayRecords.filter((r) => r.status === "error").length,
      inputTokens: todayRecords.reduce((a, r) => a + (r.promptTokens || 0), 0),
      outputTokens: todayRecords.reduce((a, r) => a + (r.completionTokens || 0), 0),
      totalTokens: todayRecords.reduce((a, r) => a + (r.totalTokens || 0), 0),
      costPaise: todayRecords.reduce((a, r) => a + (r.costPaise || 0), 0),
    },
    window: {
      days: safeDays,
      requests: windowRecords.length,
      successCount: winSuccess,
      failedCount: winFailed,
      uniqueModels: modelMap.size,
      avgLatencyMs: windowRecords.length > 0 ? Math.round(winLatencySum / windowRecords.length) : 0,
      inputTokens: winInput,
      outputTokens: winOutput,
      totalTokens: winTotal,
      costPaise: winCost,
    },
    updatedAt: now.toISOString(),
  };
}

export function getUserDailyFreeTokensUsed(userScope: TelemetryUserScope): number {
  const store = getStore().filter((r) => matchesUserScope(r, userScope));
  const todayDateStr = new Date().toISOString().slice(0, 10);
  let total = 0;
  for (const r of store) {
    if (!r.createdAt.startsWith(todayDateStr)) continue;
    if (r.model.includes("deepseek-v4.1") || r.model.includes("qwen3.8")) {
      total += r.totalTokens || 0;
    }
  }
  return total;
}

export function getPlatformStats(registeredUserCount = 0): PlatformStats {
  const store = getStore();
  const now = new Date();
  const todayDateStr = now.toISOString().slice(0, 10);
  const fifteenMinutesAgoMs = now.getTime() - 15 * 60 * 1000;

  let todayReqs = 0;
  let todayIn = 0;
  let todayOut = 0;
  let todayTotal = 0;
  const todayActors = new Set<string>();
  const liveActors = new Set<string>();
  let requestsLast15m = 0;

  let allIn = 0;
  let allOut = 0;
  let allTotal = 0;
  const allActors = new Set<string>();

  for (const r of store) {
    const actor = r.userId || r.userEmail || r.apiKey || "playground-guest";
    allActors.add(actor);
    allIn += r.promptTokens || 0;
    allOut += r.completionTokens || 0;
    allTotal += r.totalTokens || 0;

    if (r.createdAt.startsWith(todayDateStr)) {
      todayReqs += 1;
      todayIn += r.promptTokens || 0;
      todayOut += r.completionTokens || 0;
      todayTotal += r.totalTokens || 0;
      todayActors.add(actor);
    }
    const createdMs = Date.parse(r.createdAt);
    if (!Number.isNaN(createdMs) && createdMs >= fifteenMinutesAgoMs) {
      requestsLast15m += 1;
      liveActors.add(actor);
    }
  }

  return {
    today: {
      requests: todayReqs,
      inputTokens: todayIn,
      outputTokens: todayOut,
      totalTokens: todayTotal,
      activeUsers: todayActors.size,
    },
    allTime: {
      requests: store.length,
      inputTokens: allIn,
      outputTokens: allOut,
      totalTokens: allTotal,
      totalUsers: Math.max(registeredUserCount, allActors.size),
    },
    live: {
      activeNow: liveActors.size,
      requestsLast15m,
    },
    updatedAt: now.toISOString(),
  };
}

export function getAllActivity(
  limit = 25,
  offset = 0,
  userScope?: TelemetryUserScope,
  statusFilter?: string
) {
  let store = getStore().filter((r) => matchesUserScope(r, userScope));
  if (statusFilter === "errors") store = store.filter((r) => r.status === "error");
  if (statusFilter === "success") store = store.filter((r) => r.status === "success");
  const page = store.slice(offset, offset + limit);
  return {
    total: store.length,
    items: page.map((r) => ({
      id: r.id,
      createdAt: r.createdAt,
      model: r.model,
      modelName: r.model,
      provider: r.provider || (r.model.includes("/") ? r.model.split("/")[0] : "prorouter"),
      status: r.status,
      httpStatus: r.status === "error" ? 502 : 200,
      inputTokens: r.promptTokens,
      outputTokens: r.completionTokens,
      totalTokens: r.totalTokens,
      latencyMs: r.latencyMs,
      costPaise: r.costPaise,
      isFree: r.costPaise === 0,
      streaming: true,
    })),
  };
}
