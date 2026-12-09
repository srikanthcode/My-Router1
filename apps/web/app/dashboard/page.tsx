"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity as ActivityIcon,
  AlertCircle,
  Calendar,
  ChevronDown,
  Clock,
  DollarSign,
  KeyRound,
  Layers,
  RefreshCw,
} from "lucide-react";
import { api, ApiError, cx } from "@/lib/api";
import { DEFAULT_USD_TO_INR_RATE } from "@/lib/pricing-engine";
import { useSession } from "@/components/DashboardShell";
import { useDashboardEvents } from "@/lib/useDashboardEvents";
import { Badge, Button, Card, Skeleton } from "@/components/ui";

interface ModelUsage {
  id: string;
  spend: number;
  requests: number;
  tokens: number;
  sharePercent: number;
  color: string;
}

interface DailySeriesItem {
  dateLabel: string;
  dateKey: string;
  totalRequests: number;
  totalTokens: number;
  totalSpend: number;
  breakdown: Record<string, { requests: number; tokens: number; spend: number }>;
}

interface OverviewTelemetry {
  balancePaise?: number;
  balanceFormatted?: string;
  month?: { requests: number; tokens: number; costPaise: number };
  today?: { requests: number; tokens: number; costPaise: number };
  avgLatencySec?: number;
  usdToInrRate?: number;
  models?: ModelUsage[];
  dailySeries?: DailySeriesItem[];
  activeDaysCount?: number;
  activeDaysMap?: Record<string, number>;
  dailyFreeQuota?: {
    dailyLimit: number;
    tokensConsumed: number;
    tokensReserved: number;
    tokensRemaining: number;
    timezone?: string;
    nextResetAt: string;
    eligibleModels?: string[];
  };
  subscription?: {
    hasSubscription?: boolean;
    planSlug: string;
    planName: string;
    lifecycleStatus?: string;
    hasMeteredAllowance?: boolean;
    allowance?: {
      budgetPaise: number;
      usedPaise: number;
      remainingPaise: number;
      tokensUsed: number;
    } | null;
    isProUnlimited: boolean;
    startedAt: string | null;
    expiresAt: string | null;
    eligibleModels: string[];
    durationDays?: number;
  };
}

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatResetCountdown(nextResetAt?: string): string {
  if (!nextResetAt) return "Midnight IST";
  const ms = Math.max(0, new Date(nextResetAt).getTime() - Date.now());
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return `${h}h ${m}m`;
}

export default function DashboardOverviewPage() {
  const { me, refresh } = useSession();
  const [telemetry, setTelemetry] = useState<OverviewTelemetry | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [metricTab, setMetricTab] = useState<"spend" | "requests" | "tokens">("requests");
  const [unitMode, setUnitMode] = useState<"count" | "percent">("count");
  const [userKeys, setUserKeys] = useState<Array<{ id: string; name: string; prefix: string }>>([]);
  const [selectedKeyId, setSelectedKeyId] = useState<string>("");
  const [selectedModelFilter, setSelectedModelFilter] = useState("By Model");
  const [selectedTimeFilter, setSelectedTimeFilter] = useState("This month");
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
  const filtersRef = useRef<HTMLDivElement>(null);

  const selectedKeyLabel = useMemo(() => {
    if (!selectedKeyId) return "All API keys";
    const found = userKeys.find((k) => k.id === selectedKeyId);
    return found ? `${found.name} (${found.prefix})` : "Selected key";
  }, [selectedKeyId, userKeys]);

  const buildOverviewQuery = () => {
    const query = new URLSearchParams({ time: selectedTimeFilter });
    if (selectedModelFilter && selectedModelFilter !== "By Model") {
      query.set("model", selectedModelFilter);
    }
    if (selectedKeyId) {
      query.set("apiKeyId", selectedKeyId);
    }
    return query.toString();
  };

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (filtersRef.current && !filtersRef.current.contains(e.target as Node)) {
        setActiveDropdown(null);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setActiveDropdown(null);
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  useEffect(() => {
    api<{ items?: Array<{ id: string; name: string; prefix: string; revokedAt?: string | null }> }>("/keys")
      .then((res) => {
        if (Array.isArray(res?.items)) {
          setUserKeys(res.items.filter((k) => !k.revokedAt));
        }
      })
      .catch(() => { });
  }, []);

  const fetchOverview = async () => {
    const res = await api<OverviewTelemetry>(`/dashboard/overview?${buildOverviewQuery()}`);
    setTelemetry(res);
    setErrorMsg(null);
    setLoading(false);
  };

  useEffect(() => {
    void refresh();
    let isCancelled = false;

    async function loadData() {
      try {
        const res = await api<OverviewTelemetry>(`/dashboard/overview?${buildOverviewQuery()}`);
        if (!isCancelled) {
          setTelemetry(res);
          setErrorMsg(null);
          setLoading(false);
        }
      } catch (err) {
        if (!isCancelled) {
          setErrorMsg(err instanceof ApiError ? err.message : "Could not load usage telemetry.");
          setLoading(false);
        }
      }
    }

    void loadData();
    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      void loadData();
    }, 30_000);
    const onFocus = () => void loadData();
    window.addEventListener("focus", onFocus);
    return () => {
      isCancelled = true;
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [refresh, selectedTimeFilter, selectedModelFilter, selectedKeyId]);

  useDashboardEvents((evt) => {
    if (
      evt.type === "usage.request.completed" ||
      evt.type === "usage.request.failed" ||
      evt.type === "wallet.balance.updated"
    ) {
      void fetchOverview().catch(() => { });
      void refresh();
    }
  });

  const spendFormatted = useMemo(() => {
    const cost = telemetry?.month?.costPaise ?? 0;
    const rate = telemetry?.usdToInrRate ?? DEFAULT_USD_TO_INR_RATE;
    const usd = cost > 0 ? cost / (rate * 100) : 0;
    return `$${usd.toFixed(2)}`;
  }, [telemetry]);

  const requestsCount = telemetry?.month?.requests ?? 0;
  const tokensCount = telemetry?.month?.tokens ?? 0;
  const avgLatency = (telemetry?.avgLatencySec ?? 0).toFixed(2) + "s";
  const models = telemetry?.models ?? [];
  const dailySeries = telemetry?.dailySeries ?? [];
  const activeDaysCount = telemetry?.activeDaysCount ?? 0;
  const activeDaysMap = telemetry?.activeDaysMap ?? {};

  const maxSeriesValue = useMemo(() => {
    if (!dailySeries.length) return 2;
    const vals = dailySeries.map((d) => {
      if (metricTab === "tokens") return d.totalTokens;
      if (metricTab === "spend") return d.totalSpend;
      return d.totalRequests;
    });
    const m = Math.max(...vals, 0);
    return m > 0 ? m : 2;
  }, [dailySeries, metricTab]);

  const heatmapGrid = useMemo(() => {
    const cols = 52;
    const rows = 7;
    const grid: Array<Array<{ dateKey: string; dateLabel: string; count: number; level: number }>> = [];
    const now = new Date();

    for (let c = 0; c < cols; c++) {
      const colDays = [];
      for (let r = 0; r < rows; r++) {
        const daysAgo = (cols - 1 - c) * 7 + (6 - r);
        const cellDate = new Date(now.getTime() - daysAgo * 86400000);
        const yyyy = cellDate.getUTCFullYear();
        const mm = String(cellDate.getUTCMonth() + 1).padStart(2, "0");
        const dd = String(cellDate.getUTCDate()).padStart(2, "0");
        const dateKey = `${yyyy}-${mm}-${dd}`;
        const dateLabel = `${MONTH_NAMES[cellDate.getUTCMonth()] || "Jan"} ${cellDate.getUTCDate()}, ${cellDate.getUTCFullYear()}`;
        const count = activeDaysMap[dateKey] || 0;
        let level = 0;
        if (count >= 4) level = 4;
        else if (count >= 2) level = 3;
        else if (count === 1) level = 2;
        colDays.push({ dateKey, dateLabel, count, level });
      }
      grid.push(colDays);
    }
    return grid;
  }, [activeDaysMap]);

  const quota = telemetry?.dailyFreeQuota;
  const sub = telemetry?.subscription;
  const dailyLimit = quota?.dailyLimit ?? 1_000_000;
  const tokensUsedToday = (quota?.tokensConsumed ?? 0) + (quota?.tokensReserved ?? 0);
  const tokensRemainingToday = quota?.tokensRemaining ?? Math.max(0, dailyLimit - tokensUsedToday);
  const quotaPct = Math.min(100, Math.round((tokensUsedToday / Math.max(1, dailyLimit)) * 100));

  if (loading && !telemetry) {
    return (
      <div className="mx-auto max-w-7xl space-y-6 pb-12">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-28 w-full" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  return (
    <div className="fade-up mx-auto max-w-7xl space-y-6 pb-12">
      {/* Header + Filter Controls */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-fg">Overview</h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-good/30 bg-good/10 px-2.5 py-0.5 font-mono text-[11px] text-good">
              <span className="size-1.5 rounded-full bg-good" />
              Today: {(telemetry?.today?.requests ?? 0).toLocaleString("en-IN")} req ·{" "}
              {(telemetry?.today?.tokens ?? 0).toLocaleString("en-IN")} tok
            </span>
          </div>
          <p className="mt-1 text-xs text-mut">
            Live usage for {me?.user?.email || "your account"}. Updates in real time as API requests complete.
          </p>
        </div>

        <div ref={filtersRef} className="flex flex-wrap items-center gap-2">
          {/* Keys */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setActiveDropdown(activeDropdown === "keys" ? null : "keys")}
              className="flex cursor-pointer items-center gap-2 rounded-lg border border-line2 bg-panel px-3 py-1.5 text-xs font-medium text-fg hover:border-accent/40 transition-colors"
            >
              <KeyRound className="size-3.5 text-mut" />
              <span className="max-w-[160px] truncate">{selectedKeyLabel}</span>
              <ChevronDown className="size-3 text-mut2" />
            </button>
            {activeDropdown === "keys" && (
              <div className="absolute right-0 z-30 mt-1 max-h-60 w-56 overflow-y-auto rounded-lg border border-line2 bg-panel2 py-1 shadow-xl">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedKeyId("");
                    setActiveDropdown(null);
                  }}
                  className={cx(
                    "w-full cursor-pointer px-3 py-1.5 text-left text-xs transition",
                    !selectedKeyId ? "bg-accent/10 font-semibold text-accent" : "text-mut hover:bg-white/[0.04] hover:text-fg",
                  )}
                >
                  All API keys
                </button>
                {userKeys.map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => {
                      setSelectedKeyId(k.id);
                      setActiveDropdown(null);
                    }}
                    className={cx(
                      "w-full cursor-pointer truncate px-3 py-1.5 text-left text-xs transition",
                      selectedKeyId === k.id ? "bg-accent/10 font-semibold text-accent" : "text-mut hover:bg-white/[0.04] hover:text-fg",
                    )}
                  >
                    {k.name} <span className="font-mono text-[10px] text-mut2">({k.prefix})</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Models */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setActiveDropdown(activeDropdown === "models" ? null : "models")}
              className="flex cursor-pointer items-center gap-2 rounded-lg border border-line2 bg-panel px-3 py-1.5 text-xs font-medium text-fg hover:border-accent/40 transition-colors"
            >
              <Layers className="size-3.5 text-mut" />
              <span>{selectedModelFilter}</span>
              <ChevronDown className="size-3 text-mut2" />
            </button>
            {activeDropdown === "models" && (
              <div className="absolute right-0 z-30 mt-1 max-h-60 w-48 overflow-y-auto rounded-lg border border-line2 bg-panel2 py-1 shadow-xl">
                {["By Model", ...models.map((m) => m.id)].map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      setSelectedModelFilter(opt);
                      setActiveDropdown(null);
                    }}
                    className={cx(
                      "w-full cursor-pointer truncate px-3 py-1.5 text-left font-mono text-xs transition",
                      selectedModelFilter === opt ? "bg-accent/10 font-semibold text-accent" : "text-mut hover:bg-white/[0.04] hover:text-fg",
                    )}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Time */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setActiveDropdown(activeDropdown === "time" ? null : "time")}
              className="flex cursor-pointer items-center gap-2 rounded-lg border border-line2 bg-panel px-3 py-1.5 text-xs font-medium text-fg hover:border-accent/40 transition-colors"
            >
              <Calendar className="size-3.5 text-mut" />
              <span>{selectedTimeFilter}</span>
              <ChevronDown className="size-3 text-mut2" />
            </button>
            {activeDropdown === "time" && (
              <div className="absolute right-0 z-30 mt-1 w-40 rounded-lg border border-line2 bg-panel2 py-1 shadow-xl">
                {["Today", "Last 7 days", "This month", "Last 30 days", "All time"].map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      setSelectedTimeFilter(opt);
                      setActiveDropdown(null);
                    }}
                    className={cx(
                      "w-full cursor-pointer px-3 py-1.5 text-left text-xs transition",
                      selectedTimeFilter === opt ? "bg-accent/10 font-semibold text-accent" : "text-mut hover:bg-white/[0.04] hover:text-fg",
                    )}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {errorMsg && (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-bad/40 p-4 text-xs text-bad">
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <Button size="sm" variant="secondary" onClick={() => void fetchOverview()}>
            <RefreshCw className="size-3.5" /> Retry
          </Button>
        </Card>
      )}

      {/* Active Plan, Metered Allowance & Daily 1M Quota Banner */}
      <Card className="p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] uppercase tracking-wider text-mut2">Active Entitlement</span>
              <Badge tone={sub?.hasSubscription ? "accent" : "good"}>
                {sub?.hasSubscription ? sub.planName : "Free Daily Plan · 1M / Day"}
              </Badge>
            </div>
            {sub?.allowance ? (
              <p className="text-xs text-mut">
                Metered pool:{" "}
                <strong className="font-mono text-fg">
                  ₹{(sub.allowance.remainingPaise / 100).toFixed(2)}
                </strong>{" "}
                remaining of ₹{(sub.allowance.budgetPaise / 100).toFixed(2)} · Models:{" "}
                <span className="font-mono text-fg">{(sub.eligibleModels || []).join(", ")}</span>
                {sub.expiresAt && ` · Ends ${new Date(sub.expiresAt).toLocaleDateString("en-IN")}`}
              </p>
            ) : sub?.isProUnlimited ? (
              <p className="text-xs text-mut">
                Active pass on{" "}
                <span className="font-mono text-fg">{(sub.eligibleModels || []).join(", ")}</span>{" "}
                {sub.expiresAt && `· Expires ${new Date(sub.expiresAt).toLocaleDateString("en-IN")}`}
              </p>
            ) : (
              <p className="text-xs text-mut">
                <strong className="font-mono text-fg">{tokensRemainingToday.toLocaleString()}</strong> /{" "}
                {dailyLimit.toLocaleString()} free tokens left today · Resets in{" "}
                <strong className="text-fg">{formatResetCountdown(quota?.nextResetAt)}</strong> (
                {quota?.timezone ?? "Asia/Kolkata"}) · Models:{" "}
                <span className="font-mono text-fg">{(quota?.eligibleModels ?? []).join(", ") || "Configured 2 models"}</span>
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              href="/dashboard/wallet"
              className="inline-flex h-9 items-center justify-center rounded-lg border border-line2 px-3.5 text-xs font-medium text-fg transition-colors hover:border-accent/50 hover:text-accent"
            >
              Recharge from ₹1
            </Link>
            <Link
              href="/dashboard/subscriptions"
              className={cx(
                "inline-flex h-9 shrink-0 items-center justify-center rounded-lg px-4 text-xs font-medium transition-colors",
                sub?.hasSubscription
                  ? "border border-line2 text-fg hover:border-accent/50 hover:text-accent"
                  : "bg-accent text-accent-ink hover:bg-accent2",
              )}
            >
              {sub?.hasSubscription ? "Manage Plan" : "Explore AI Text Combo (₹199)"}
            </Link>
          </div>
        </div>
        {sub?.allowance ? (
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-line">
            <div
              className={cx("h-full transition-all duration-300", sub.allowance.remainingPaise === 0 ? "bg-bad" : "bg-accent")}
              style={{
                width: `${Math.min(100, Math.round((sub.allowance.usedPaise / Math.max(1, sub.allowance.budgetPaise)) * 100))}%`,
              }}
            />
          </div>
        ) : !sub?.isProUnlimited ? (
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-line">
            <div
              className={cx("h-full transition-all duration-300", tokensRemainingToday === 0 ? "bg-bad" : "bg-accent")}
              style={{ width: `${Math.min(100, Math.max(quotaPct > 0 ? 2 : 0, quotaPct))}%` }}
            />
          </div>
        ) : null}
      </Card>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <div className="flex items-center gap-2 text-xs font-medium text-mut">
            <DollarSign className="size-4 text-accent" />
            <span>Spend ({selectedTimeFilter.toLowerCase()})</span>
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tracking-tight text-fg tabular-nums">{spendFormatted}</div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center gap-2 text-xs font-medium text-mut">
            <ActivityIcon className="size-4 text-good" />
            <span>Requests ({selectedTimeFilter.toLowerCase()})</span>
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tracking-tight text-fg tabular-nums">
            {requestsCount.toLocaleString("en-IN")}
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center gap-2 text-xs font-medium text-mut">
            <Layers className="size-4 text-accent" />
            <span>Tokens ({selectedTimeFilter.toLowerCase()})</span>
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tracking-tight text-fg tabular-nums">
            {tokensCount.toLocaleString("en-IN")}
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center gap-2 text-xs font-medium text-mut">
            <Clock className="size-4 text-warn" />
            <span>Avg latency</span>
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tracking-tight text-fg tabular-nums">{avgLatency}</div>
        </Card>
      </div>

      {/* Usage by Model Stacked Bar Chart */}
      <Card className="p-5">
        <div className="flex flex-col gap-3 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-sm font-semibold text-fg">Usage by model</h2>

          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-lg border border-line bg-ink2 p-0.5 text-xs">
              {(["spend", "requests", "tokens"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setMetricTab(tab)}
                  className={cx(
                    "cursor-pointer rounded-md px-3 py-1 font-medium capitalize transition",
                    metricTab === tab ? "bg-accent text-accent-ink" : "text-mut hover:text-fg",
                  )}
                >
                  {tab}
                </button>
              ))}
            </div>

            <div className="flex items-center rounded-lg border border-line bg-ink2 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setUnitMode("count")}
                className={cx(
                  "cursor-pointer rounded-md px-2.5 py-1 font-medium transition",
                  unitMode === "count" ? "bg-accent text-accent-ink" : "text-mut hover:text-fg",
                )}
              >
                #
              </button>
              <button
                type="button"
                onClick={() => setUnitMode("percent")}
                className={cx(
                  "cursor-pointer rounded-md px-2.5 py-1 font-medium transition",
                  unitMode === "percent" ? "bg-accent text-accent-ink" : "text-mut hover:text-fg",
                )}
              >
                %
              </button>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <div
            className="relative mt-2 h-72 w-full pt-4"
            style={{ minWidth: `${Math.max(340, dailySeries.length * 52)}px` }}
          >
            <div className="pointer-events-none absolute inset-x-0 inset-y-0 flex flex-col justify-between pb-8 pr-2">
              {[maxSeriesValue, maxSeriesValue * 0.75, maxSeriesValue * 0.5, maxSeriesValue * 0.25, 0].map((tick, i) => (
                <div key={i} className="flex items-center gap-3">
                  <span className="w-10 text-right font-mono text-[11px] text-mut2">
                    {unitMode === "percent"
                      ? `${Math.round((tick / maxSeriesValue) * 100)}%`
                      : metricTab === "spend"
                        ? `$${tick.toFixed(2)}`
                        : Math.round(tick)}
                  </span>
                  <div className="h-[1px] w-full bg-line" />
                </div>
              ))}
            </div>

            <div
              className="relative z-10 ml-12 grid h-[calc(100%-32px)] items-end gap-2 sm:gap-4"
              style={{ gridTemplateColumns: `repeat(${Math.max(1, dailySeries.length)}, minmax(24px, 1fr))` }}
            >
              {dailySeries.map((day, idx) => {
                const dayTotal =
                  metricTab === "tokens"
                    ? day.totalTokens
                    : metricTab === "spend"
                      ? day.totalSpend
                      : day.totalRequests;
                const barHeightPercent =
                  maxSeriesValue > 0 ? Math.min(100, Math.round((dayTotal / maxSeriesValue) * 100)) : 0;
                const breakdownEntries = Object.entries(day.breakdown);

                return (
                  <div key={day.dateKey || idx} className="flex h-full flex-col items-center justify-end">
                    {dayTotal > 0 ? (
                      <div
                        className="flex w-full max-w-[4.5rem] flex-col overflow-hidden rounded-t transition-all hover:opacity-90"
                        style={{ height: `${Math.max(8, barHeightPercent)}%` }}
                      >
                        {breakdownEntries.map(([modelId, stat], segIdx) => {
                          const modelMeta = models.find((m) => m.id === modelId);
                          const segColor = modelMeta?.color || "#22c55e";
                          const segVal =
                            metricTab === "tokens"
                              ? stat.tokens
                              : metricTab === "spend"
                                ? stat.spend
                                : stat.requests;
                          const segHeightPercent = dayTotal > 0 ? (segVal / dayTotal) * 100 : 100;

                          return (
                            <div
                              key={modelId + segIdx}
                              className="w-full transition-all"
                              style={{ height: `${segHeightPercent}%`, backgroundColor: segColor }}
                              title={`${modelId}: ${stat.requests} reqs (${stat.tokens} tokens)`}
                            />
                          );
                        })}
                      </div>
                    ) : (
                      <div className="h-1 w-6 sm:w-10 rounded-full bg-line" />
                    )}
                  </div>
                );
              })}
            </div>

            <div
              className="ml-12 grid gap-2 pt-2 text-center sm:gap-4"
              style={{ gridTemplateColumns: `repeat(${Math.max(1, dailySeries.length)}, minmax(24px, 1fr))` }}
            >
              {dailySeries.map((day, idx) => (
                <span
                  key={day.dateKey || idx}
                  className={cx("truncate text-[11px] sm:text-xs", idx === dailySeries.length - 1 ? "font-medium text-fg" : "text-mut2")}
                >
                  {day.dateLabel}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-6 border-t border-line pt-3 text-xs">
          {models.length === 0 ? (
            <span className="italic text-mut2">No models called in this timeframe yet.</span>
          ) : (
            models.slice(0, 6).map((m) => (
              <div key={m.id} className="flex items-center gap-2">
                <span className="size-2.5 rounded-full" style={{ backgroundColor: m.color }} />
                <span className="font-mono text-fg">{m.id}</span>
              </div>
            ))
          )}
        </div>
      </Card>

      {/* Models Table */}
      <Card className="p-5">
        <h2 className="text-sm font-semibold text-fg">Models</h2>
        <div className="mt-4 overflow-x-auto">
          {models.length === 0 ? (
            <div className="py-8 text-center text-xs text-mut2">
              No model usage recorded for this timeframe. Requests to /v1/chat/completions or Playground appear here.
            </div>
          ) : (
            <table className="w-full min-w-[520px] text-left">
              <thead>
                <tr className="border-b border-line text-[11px] font-medium uppercase tracking-wider text-mut2">
                  <th className="pb-3 pl-1 font-semibold">MODEL</th>
                  <th className="pb-3 text-right font-semibold">SPEND</th>
                  <th className="pb-3 text-right font-semibold">REQUESTS</th>
                  <th className="pb-3 text-right font-semibold">TOKENS</th>
                  <th className="pb-3 pr-1 text-right font-semibold">SHARE</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {models.map((item) => (
                  <tr key={item.id} className="transition hover:bg-white/[0.03]">
                    <td className="py-3.5 pl-1">
                      <div className="inline-flex items-center gap-2 rounded-lg border border-line bg-ink2 px-3 py-1.5">
                        <span className="h-3.5 w-1 rounded-full" style={{ backgroundColor: item.color }} />
                        <span className="font-mono text-xs font-medium text-fg">{item.id}</span>
                      </div>
                    </td>
                    <td className="py-3.5 text-right font-mono text-xs text-mut">${item.spend.toFixed(2)}</td>
                    <td className="py-3.5 text-right font-mono text-xs text-mut">
                      {item.requests.toLocaleString("en-IN")}
                    </td>
                    <td className="py-3.5 text-right font-mono text-xs text-mut">
                      {item.tokens.toLocaleString("en-IN")}
                    </td>
                    <td className="py-3.5 pr-1 text-right font-mono text-xs text-mut">
                      {item.sharePercent.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>

      {/* Activity Heatmap */}
      <Card className="p-5">
        <div className="flex flex-col gap-3 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-fg">Activity</h2>
            <p className="mt-0.5 text-xs text-mut">
              {spendFormatted} spent across {activeDaysCount} active {activeDaysCount === 1 ? "day" : "days"} in the
              last year
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-mut2">
            <span>Less</span>
            <span className="size-2.5 rounded-[2px] bg-line" />
            <span className="size-2.5 rounded-[2px] bg-accent/25" />
            <span className="size-2.5 rounded-[2px] bg-accent/50" />
            <span className="size-2.5 rounded-[2px] bg-accent/75" />
            <span className="size-2.5 rounded-[2px] bg-accent" />
            <span>More</span>
          </div>
        </div>

        <div className="mt-2 overflow-x-auto pb-2">
          <div className="min-w-[760px]">
            <div className="ml-8 grid grid-cols-12 gap-1 pb-2 text-[11px] text-mut2">
              {MONTH_NAMES.map((m, i) => (
                <span key={i} className="text-left">
                  {m}
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <div className="flex flex-col justify-between py-0.5 pr-1 font-mono text-[10px] text-mut2">
                <span>Mon</span>
                <span>Wed</span>
                <span>Fri</span>
              </div>
              <div className="flex flex-1 gap-1">
                {heatmapGrid.map((col, colIdx) => (
                  <div key={colIdx} className="flex flex-col gap-1">
                    {col.map((day, rowIdx) => {
                      let cellBg = "bg-line";
                      if (day.level === 1) cellBg = "bg-accent/25";
                      if (day.level === 2) cellBg = "bg-accent/50";
                      if (day.level === 3) cellBg = "bg-accent/75";
                      if (day.level >= 4) cellBg = "bg-accent";
                      return (
                        <div
                          key={rowIdx}
                          className={cx("size-2.5 rounded-[2px] transition-all hover:ring-1 hover:ring-accent", cellBg)}
                          title={`${day.count} requests on ${day.dateLabel}`}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
