"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Clock,
  Cpu,
  Download,
  IndianRupee,
  Layers,
  RefreshCw,
  TriangleAlert,
} from "lucide-react";
import { ApiError, api, cx, formatINR } from "@/lib/api";
import { Badge, Button, Card, Skeleton } from "@/components/ui";
import { useSession } from "@/components/DashboardShell";
import { BarChart, UsageBars, type SeriesPoint } from "@/components/Charts";
import { useDashboardEvents } from "@/lib/useDashboardEvents";

interface UsageByModel {
  model: string | null;
  provider?: string | null;
  n: number;
  inputTokens?: number;
  outputTokens?: number;
  tokens: number;
  cost: number;
}

interface UsagePeriod {
  requests: number;
  successCount?: number;
  failedCount?: number;
  uniqueModels?: number;
  avgLatencyMs?: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  costPaise: number;
}

interface Usage {
  byModel: UsageByModel[];
  byProvider: Array<{ provider: string | null; n: number; tokens: number }>;
  today?: UsagePeriod;
  window?: UsagePeriod & { days: number };
  updatedAt?: string;
}

interface ActivityItem {
  id: string;
  createdAt: string;
  model: string | null;
  provider: string | null;
  status: string;
  httpStatus?: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  latencyMs: number | null;
  costPaise: number;
  errorCode?: string | null;
}

type Metric = "requests" | "tokens" | "costPaise";

function compact(n: number): string {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString("en-IN");
}

const segBtn =
  "cursor-pointer rounded-md font-medium transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
const segBtnActive = "bg-white/[0.06] text-fg";
const segBtnIdle = "text-mut hover:text-fg";

export default function UsagePage() {
  const { me, refresh } = useSession();
  const [usage, setUsage] = useState<Usage | null>(null);
  const [series, setSeries] = useState<SeriesPoint[]>([]);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [activityTotal, setActivityTotal] = useState(0);
  const [activityPage, setActivityPage] = useState(0);
  const [activityStatus, setActivityStatus] = useState<"all" | "success" | "errors">("all");
  const [activityModel, setActivityModel] = useState<string>("all");
  const [days, setDays] = useState(30);
  const [metric, setMetric] = useState<Metric>("requests");
  const [error, setError] = useState<string | null>(null);
  const [liveEnabled, setLiveEnabled] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const pageSize = 15;

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setIsRefreshing(true);
    try {
      const activityQuery = new URLSearchParams({
        limit: String(pageSize),
        offset: String(activityPage * pageSize),
        days: String(days),
      });
      if (activityStatus !== "all") activityQuery.set("status", activityStatus);
      if (activityModel !== "all") activityQuery.set("model", activityModel);

      const [u, s, act] = await Promise.all([
        api<Usage>(`/dashboard/usage?days=${days}`),
        api<{ items: SeriesPoint[] }>(`/dashboard/series?days=${days}`),
        api<{ total: number; items: ActivityItem[] }>(`/dashboard/activity?${activityQuery.toString()}`),
      ]);
      setUsage(u);
      setSeries(Array.isArray(s?.items) ? s.items : Array.isArray(s) ? (s as unknown as SeriesPoint[]) : []);
      setActivity(Array.isArray(act?.items) ? act.items : []);
      setActivityTotal(Number(act?.total ?? 0));
      setError(null);
    } catch (e) {
      if (!quiet) {
        setError(e instanceof ApiError ? e.message : "Could not load usage.");
      }
    } finally {
      if (!quiet) setIsRefreshing(false);
    }
  }, [days, activityPage, activityStatus, activityModel]);

  useEffect(() => {
    void refresh();
    void load(false);
  }, [load, refresh]);

  useEffect(() => {
    if (!liveEnabled) return;
    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      void load(true);
    }, 2500);
    const onFocus = () => void load(true);
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [liveEnabled, load]);

  useDashboardEvents((evt) => {
    if (
      evt.type === "usage.request.completed" ||
      evt.type === "usage.request.failed" ||
      evt.type === "wallet.balance.updated"
    ) {
      void load(true);
      void refresh();
    }
  });

  const exportUsageCsv = () => {
    if (!usage || !usage.byModel) return;
    const headers = ["Model", "Provider", "Requests", "Input Tokens", "Output Tokens", "Total Tokens", "Avg Tokens", "Cost (INR)", "Cost (USD)"];
    const rows = usage.byModel.map((m) => [
      m.model || "unknown",
      m.provider || "prorouter",
      m.n,
      m.inputTokens ?? 0,
      m.outputTokens ?? 0,
      m.tokens,
      Math.round(m.tokens / Math.max(1, m.n)),
      `₹${(m.cost / 100).toFixed(2)}`,
      `${(m.cost / 100 / 85).toFixed(4)}`,
    ]);
    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const link = document.createElement("a");
    link.setAttribute("href", encodeURI(csvContent));
    link.setAttribute("download", `prorouter_usage_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (error) return <div className="rounded-xl border border-bad/30 bg-bad/10 p-4 text-sm text-bad" role="alert">{error}</div>;
  if (!usage) return <div className="space-y-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-32 w-full" />)}</div>;

  const modelTotalRequests = (usage.byModel || []).reduce((a, m) => a + (m?.n || 0), 0);
  const modelTotalTokens = (usage.byModel || []).reduce((a, m) => a + (m?.tokens || 0), 0);
  const modelTotalCost = (usage.byModel || []).reduce((a, m) => a + (m?.cost || 0), 0);

  const seriesRequests = (series || []).reduce((a, s) => a + (s?.requests || 0), 0);
  const seriesTokens = (series || []).reduce((a, s) => a + (s?.tokens || 0), 0);
  const seriesCost = (series || []).reduce((a, s) => a + (s?.costPaise || 0), 0);
  const seriesErrors = (series || []).reduce((a, s) => a + (s?.errors || 0), 0);

  const windowRequests = usage.window?.requests ?? Math.max(modelTotalRequests, seriesRequests);
  const failedCount = usage.window?.failedCount ?? seriesErrors;
  const successCount = usage.window?.successCount ?? Math.max(0, windowRequests - failedCount);
  const windowInput = usage.window?.inputTokens ?? (usage.byModel || []).reduce((a, m) => a + (m.inputTokens || 0), 0);
  const windowOutput = usage.window?.outputTokens ?? (usage.byModel || []).reduce((a, m) => a + (m.outputTokens || 0), 0);
  const windowTokens = usage.window?.totalTokens ?? Math.max(modelTotalTokens, seriesTokens, windowInput + windowOutput);
  const windowCost = usage.window?.costPaise ?? Math.max(modelTotalCost, seriesCost);
  const uniqueModels = usage.window?.uniqueModels ?? usage.byModel.filter((m) => m.model).length;
  const avgLatencyMs = usage.window?.avgLatencyMs ?? 0;
  const todayRequests = usage.today?.requests ?? 0;

  const cards = [
    {
      label: `Total Requests (${days}d)`,
      value: windowRequests.toLocaleString("en-IN"),
      sub: `${todayRequests.toLocaleString("en-IN")} today`,
      icon: Activity,
    },
    {
      label: "Successful Responses",
      value: successCount.toLocaleString("en-IN"),
      sub: windowRequests > 0 ? `${((successCount / windowRequests) * 100).toFixed(1)}% success rate` : "No traffic yet",
      icon: CheckCircle2,
    },
    {
      label: "Failed Requests",
      value: failedCount.toLocaleString("en-IN"),
      sub: windowRequests > 0 ? `${((failedCount / windowRequests) * 100).toFixed(1)}% error rate` : "0.0% error rate",
      icon: TriangleAlert,
    },
    {
      label: "Total Input Tokens",
      value: windowInput.toLocaleString("en-IN"),
      sub: compact(windowInput) + " prompt tokens",
      icon: Layers,
    },
    {
      label: "Total Output Tokens",
      value: windowOutput.toLocaleString("en-IN"),
      sub: compact(windowOutput) + " completion tokens",
      icon: Cpu,
    },
    {
      label: `Total Tokens (${days}d)`,
      value: windowTokens.toLocaleString("en-IN"),
      sub: `${formatINR(windowCost)} total spend`,
      icon: IndianRupee,
    },
    {
      label: "Unique Models Used",
      value: uniqueModels.toLocaleString("en-IN"),
      sub: `${usage.byProvider.length} provider(s)`,
      icon: Cpu,
    },
    {
      label: "Average Latency",
      value: avgLatencyMs > 0 ? `${avgLatencyMs.toLocaleString("en-IN")} ms` : "—",
      sub: "All completed/failed requests",
      icon: Clock,
    },
  ];

  const distinctModels = usage.byModel.map((m) => m.model).filter((m): m is string => Boolean(m));
  const totalPages = Math.max(1, Math.ceil(activityTotal / pageSize));

  return (
    <div className="fade-up space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Usage &amp; Tokens</h1>
            {me?.user?.email && <Badge tone="neutral">{me.user.email}</Badge>}
            <button
              type="button"
              onClick={() => setLiveEnabled((v) => !v)}
              className={cx(
                "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] transition-colors",
                liveEnabled ? "border-good/40 bg-good/10 text-good" : "border-line bg-panel2 text-mut2"
              )}
              title="Toggle 2.5s live auto-refresh"
            >
              <span className={cx("size-1.5 rounded-full", liveEnabled ? "bg-good animate-pulse" : "bg-mut2")} />
              <span>{liveEnabled ? "Live · 2.5s" : "Paused"}</span>
            </button>
          </div>
          <p className="mt-1 text-[13.5px] text-mut">
            Real database-backed requests and tokens scoped strictly to your account.
            {usage.updatedAt && (
              <span className="ml-2 font-mono text-[11.5px] text-mut2">
                Updated {new Date(usage.updatedAt).toLocaleTimeString()}
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void load(false)}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-panel2/80 px-2.5 text-xs text-mut transition-colors hover:text-fg"
            aria-label="Refresh usage now"
          >
            <RefreshCw className={cx("size-3.5", isRefreshing && "animate-spin")} />
            <span>Refresh</span>
          </button>

          <div className="inline-flex items-center gap-0.5 rounded-lg border border-line p-0.5" role="group" aria-label="Time window">
            {[7, 14, 30, 90].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => {
                  setActivityPage(0);
                  setDays(d);
                }}
                aria-current={days === d ? "true" : undefined}
                className={`${segBtn} px-3 py-1 text-[12.5px] ${days === d ? segBtnActive : segBtnIdle}`}
              >
                {d}d
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Card key={c.label} className="p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[11.5px] uppercase tracking-wide text-mut2">{c.label}</div>
                <Icon className="size-3.5 shrink-0 text-accent" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-fg">{c.value}</div>
              <div className="mt-1 font-mono text-[11px] text-mut2">{c.sub}</div>
            </Card>
          );
        })}
      </div>

      <Card className="p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold">Daily breakdown · last {days} days</h2>
          <div className="inline-flex items-center gap-0.5 rounded-lg border border-line p-0.5" role="group" aria-label="Chart metric">
            {([["requests", "Requests"], ["tokens", "Tokens"], ["costPaise", "Cost"]] as const).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setMetric(k)}
                aria-current={metric === k ? "true" : undefined}
                className={`${segBtn} px-2.5 py-1 text-[12px] ${metric === k ? segBtnActive : segBtnIdle}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <BarChart data={series} metric={metric} />
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-1 text-sm font-semibold">By model · {days} days</h2>
          <p className="mb-4 text-[12.5px] text-mut2">Share of your real requests per model.</p>
          <UsageBars
            items={usage.byModel.filter((m) => m.model).map((m) => ({ label: m.model!, value: m.n, hint: `${compact(m.tokens)} tok` }))}
            total={modelTotalRequests}
          />
        </Card>

        <Card className="p-5">
          <h2 className="mb-1 text-sm font-semibold">By provider · {days} days</h2>
          <p className="mb-4 text-[12.5px] text-mut2">Upstream providers serving your requests.</p>
          <UsageBars
            items={usage.byProvider.filter((p) => p.provider).map((p) => ({ label: p.provider!, value: p.n, hint: `${compact(p.tokens)} tok` }))}
            total={modelTotalRequests}
          />
        </Card>
      </div>

      {/* Model-Wise Table */}
      <Card>
        <div className="border-b border-line px-5 py-3.5">
          <div className="flex items-center justify-between w-full">
            <h2 className="text-sm font-semibold">Model-Wise Consumption &amp; Analytics · {days} Days</h2>
            {usage.byModel.length > 0 && (
              <button
                type="button"
                onClick={exportUsageCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-panel2/80 px-2.5 py-1 text-xs text-mut hover:text-fg transition-colors cursor-pointer"
              >
                <Download className="size-3" />
                <span>Export CSV</span>
              </button>
            )}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="text-[11px] uppercase tracking-wide text-mut2">
              <tr className="border-b border-line">
                <th scope="col" className="px-5 py-2.5 font-medium">Model</th>
                <th scope="col" className="px-3 py-2.5 font-medium">Provider</th>
                <th scope="col" className="px-3 py-2.5 font-medium">Requests</th>
                <th scope="col" className="px-3 py-2.5 font-medium">Input Tokens</th>
                <th scope="col" className="px-3 py-2.5 font-medium">Output Tokens</th>
                <th scope="col" className="px-3 py-2.5 font-medium">Total Tokens</th>
                <th scope="col" className="px-3 py-2.5 font-medium">Avg / Req</th>
                <th scope="col" className="px-5 py-2.5 font-medium">Cost</th>
              </tr>
            </thead>
            <tbody>
              {usage.byModel.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-8 text-center text-mut text-xs">
                    No model usage recorded in this window yet.
                  </td>
                </tr>
              ) : (
                usage.byModel.map((m) => (
                  <tr key={m.model ?? "unknown"} className="border-b border-line/60 transition-colors duration-200 last:border-0 hover:bg-white/[0.03]">
                    <td className="whitespace-nowrap px-5 py-2.5 font-mono text-[12.5px]">{m.model ?? "unknown"}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[12px] text-mut">{m.provider ?? "prorouter"}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono tabular-nums">{m.n.toLocaleString("en-IN")}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono tabular-nums text-mut">{(m.inputTokens ?? 0).toLocaleString("en-IN")}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono tabular-nums text-mut">{(m.outputTokens ?? 0).toLocaleString("en-IN")}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono tabular-nums font-medium text-fg">{m.tokens.toLocaleString("en-IN")}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono tabular-nums text-mut">{Math.round(m.tokens / Math.max(1, m.n)).toLocaleString("en-IN")}</td>
                    <td className="whitespace-nowrap px-5 py-2.5 font-mono tabular-nums">
                      {m.cost === 0 ? <Badge tone="free">FREE</Badge> : formatINR(m.cost)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {usage.byModel.length > 0 && (
              <tfoot>
                <tr className="border-t border-line">
                  <td className="px-5 py-2.5 text-[12px] uppercase tracking-wide text-mut2">Total</td>
                  <td className="px-3 py-2.5" />
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono tabular-nums">{modelTotalRequests.toLocaleString("en-IN")}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono tabular-nums text-mut">{windowInput.toLocaleString("en-IN")}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono tabular-nums text-mut">{windowOutput.toLocaleString("en-IN")}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono tabular-nums font-semibold text-fg">{modelTotalTokens.toLocaleString("en-IN")}</td>
                  <td className="px-3 py-2.5" />
                  <td className="whitespace-nowrap px-5 py-2.5 font-mono tabular-nums">{formatINR(modelTotalCost)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </Card>

      {/* Recent API Activity Table */}
      <Card>
        <div className="border-b border-line px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">Recent API Activity</h2>
            <p className="text-[11.5px] text-mut">{activityTotal.toLocaleString("en-IN")} total request(s) in window</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by status"
              value={activityStatus}
              onChange={(e) => {
                setActivityPage(0);
                setActivityStatus(e.target.value as "all" | "success" | "errors");
              }}
              className="h-8 rounded-lg border border-line bg-panel2 px-2.5 text-xs text-fg focus:border-accent focus:outline-none"
            >
              <option value="all">All statuses</option>
              <option value="success">Success only</option>
              <option value="errors">Failed only</option>
            </select>

            <select
              aria-label="Filter by model"
              value={activityModel}
              onChange={(e) => {
                setActivityPage(0);
                setActivityModel(e.target.value);
              }}
              className="h-8 rounded-lg border border-line bg-panel2 px-2.5 text-xs text-fg focus:border-accent focus:outline-none"
            >
              <option value="all">All models</option>
              {distinctModels.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12.5px]">
            <thead className="text-[11px] uppercase tracking-wide text-mut2">
              <tr className="border-b border-line">
                <th className="px-5 py-2.5 font-medium">Time</th>
                <th className="px-3 py-2.5 font-medium">Model</th>
                <th className="px-3 py-2.5 font-medium">Provider</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-3 py-2.5 font-medium text-right">Input</th>
                <th className="px-3 py-2.5 font-medium text-right">Output</th>
                <th className="px-5 py-2.5 font-medium text-right">Duration</th>
              </tr>
            </thead>
            <tbody>
              {activity.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-mut text-xs">
                    No recent API requests recorded for this filter.
                  </td>
                </tr>
              ) : (
                activity.map((item) => (
                  <tr key={item.id} className="border-b border-line/60 last:border-0 hover:bg-white/[0.03] font-mono">
                    <td className="whitespace-nowrap px-5 py-2.5 text-mut">
                      {new Date(item.createdAt).toLocaleString()}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-fg">{item.model ?? "unknown"}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-mut">{item.provider ?? "prorouter"}</td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <Badge tone={item.status === "success" ? "good" : "bad"}>
                        {item.errorCode || item.status}
                      </Badge>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-mut">{item.inputTokens.toLocaleString("en-IN")}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-mut">{item.outputTokens.toLocaleString("en-IN")}</td>
                    <td className="whitespace-nowrap px-5 py-2.5 text-right tabular-nums text-mut">
                      {item.latencyMs !== null ? `${item.latencyMs} ms` : "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-line px-5 py-3 text-xs text-mut">
            <span>Page {activityPage + 1} of {totalPages}</span>
            <div className="flex items-center gap-2">
              <Button variant="secondary" disabled={activityPage === 0} onClick={() => setActivityPage((p) => Math.max(0, p - 1))}>
                Prev
              </Button>
              <Button variant="secondary" disabled={activityPage >= totalPages - 1} onClick={() => setActivityPage((p) => p + 1)}>
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
