"use client";

import React from "react";
import Link from "next/link";
import { Activity, ArrowUpRight, Zap } from "lucide-react";

export interface SeriesPoint {
  date: string;
  requests: number;
  tokens: number;
  costPaise: number;
  errors: number;
}

const axisLabel = "font-mono text-[10.5px] tabular-nums text-mut2";

export type ChartMetric = "requests" | "tokens" | "costPaise" | "errors";

function formatValue(metric: ChartMetric, value: number): string {
  const v = value ?? 0;
  if (metric === "costPaise") return `₹${(v / 100).toFixed(2)}`;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`;
  return v.toLocaleString("en-IN");
}

/** Real-time animated bar chart displaying strictly live account telemetry (no simulated data). */
export function BarChart({
  data,
  metric = "requests",
  height = 175,
}: {
  data: SeriesPoint[];
  metric?: ChartMetric;
  height?: number;
}) {
  const activeData = Array.isArray(data) ? data : [];
  const values = activeData.map((d) => d[metric] ?? 0);
  const max = Math.max(...values, 0);
  const hasRealData = activeData.length > 0 && max > 0;

  if (!hasRealData) {
    return (
      <div
        className="relative flex flex-col items-center justify-center overflow-hidden rounded-xl border border-line2/70 bg-gradient-to-b from-panel2/60 via-panel to-panel2/40 p-6 text-center"
        style={{ height }}
        role="img"
        aria-label="Chart — zero real usage recorded yet"
      >
        <div className="mb-3 flex items-center justify-center">
          <div className="relative flex size-8 items-center justify-center rounded-full border border-accent/40 bg-accent/15 text-accent">
            <Activity className="size-4" />
          </div>
        </div>

        <div className="z-10 flex items-center gap-2">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-accent opacity-75" />
            <span className="relative inline-flex size-2 rounded-full bg-accent" />
          </span>
          <span className="font-mono text-[12px] font-medium tracking-wide text-fg">
            Live Telemetry Active · 0 Requests Yet
          </span>
        </div>

        <p className="z-10 mt-1 max-w-sm text-[12px] text-mut">
          Send a request via your API key or Playground to see real-time token and request bars here.
        </p>

        <div className="z-10 mt-3 flex items-center gap-2.5">
          <Link
            href="/chat"
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-accent/30 bg-accent/10 px-3 py-1.5 text-[11.5px] font-medium text-accent transition-colors duration-200 hover:bg-accent/20"
          >
            Open Playground <ArrowUpRight className="size-3" />
          </Link>
        </div>
      </div>
    );
  }

  const first = activeData[0]?.date ? activeData[0].date.slice(5) : "";
  const mid =
    activeData.length > 2 && activeData[Math.floor(activeData.length / 2)]?.date
      ? activeData[Math.floor(activeData.length / 2)].date.slice(5)
      : "";
  const last =
    activeData.length > 1 && activeData[activeData.length - 1]?.date
      ? activeData[activeData.length - 1].date.slice(5)
      : "";

  return (
    <div className="w-full">
      <div className="relative pt-6" style={{ height }} role="img" aria-label={`Daily ${metric} chart`}>
        {[0, 50, 100].map((p) => (
          <div
            key={p}
            className="absolute inset-x-0 border-t border-line/60"
            style={{ top: `calc(${p}% * 0.78 + 1.5rem)` }}
            aria-hidden="true"
          />
        ))}

        <div className="absolute inset-x-0 bottom-0 top-6 flex items-end gap-[3px]">
          {activeData.map((d, i) => {
            const val = values[i] ?? 0;
            const hasVal = val > 0;
            const barHeight = hasVal ? Math.max((val / max) * 100, 6) : 2;
            const tooltipPos =
              i <= 1 ? "left-0" : i >= activeData.length - 2 ? "right-0" : "left-1/2 -translate-x-1/2";

            return (
              <div key={d.date} className="group relative flex h-full flex-1 items-end">
                <div
                  className={`w-full rounded-t-[4px] transition-all duration-500 ease-out ${hasVal
                      ? "bg-gradient-to-t from-accent/50 via-accent/80 to-accent2 shadow-[0_0_8px_rgba(34,197,94,0.25)] group-hover:from-accent group-hover:to-accent2 group-hover:shadow-[0_0_16px_rgba(34,197,94,0.6)]"
                      : "bg-line2/40 group-hover:bg-line2"
                    }`}
                  style={{ height: `${barHeight}%` }}
                />

                <div
                  className={`pointer-events-none absolute -top-12 ${tooltipPos} z-30 whitespace-nowrap rounded-lg border border-accent/30 bg-panel2/95 px-2.5 py-1.5 font-mono text-[11px] tabular-nums shadow-xl backdrop-blur-md opacity-0 transition-all duration-200 group-hover:-translate-y-1 group-hover:opacity-100`}
                >
                  <div className="font-semibold text-fg">
                    {d.date.slice(5)} · {formatValue(metric, val)}
                  </div>
                  <div className="text-[10px] text-mut2">
                    {d.tokens ? `${d.tokens.toLocaleString("en-IN")} tok` : "0 tok"} · ₹{(d.costPaise / 100).toFixed(2)}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-2.5 flex justify-between border-t border-line/40 pt-1.5">
        <span className={axisLabel}>{first}</span>
        {mid ? <span className={axisLabel}>{mid}</span> : null}
        {last ? <span className={axisLabel}>{last}</span> : null}
      </div>
    </div>
  );
}

const PROVIDER_BAR_GRADIENTS: Record<string, string> = {
  deepseek: "from-emerald-500 to-teal-400 shadow-[0_0_8px_rgba(34,197,94,0.4)]",
  qwen: "from-indigo-500 to-violet-400 shadow-[0_0_8px_rgba(99,102,241,0.4)]",
  claude: "from-amber-500 to-orange-400 shadow-[0_0_8px_rgba(245,158,11,0.4)]",
  anthropic: "from-amber-500 to-orange-400 shadow-[0_0_8px_rgba(245,158,11,0.4)]",
  openai: "from-cyan-500 to-blue-400 shadow-[0_0_8px_rgba(6,182,212,0.4)]",
  gpt: "from-cyan-500 to-blue-400 shadow-[0_0_8px_rgba(6,182,212,0.4)]",
  meta: "from-blue-600 to-indigo-500 shadow-[0_0_8px_rgba(37,99,235,0.4)]",
  google: "from-rose-500 to-pink-400 shadow-[0_0_8px_rgba(244,63,94,0.4)]",
};

function getBarGradient(label: string): string {
  const l = label.toLowerCase();
  for (const [key, grad] of Object.entries(PROVIDER_BAR_GRADIENTS)) {
    if (l.includes(key)) return grad;
  }
  return "from-accent to-accent2 shadow-[0_0_8px_rgba(34,197,94,0.35)]";
}

/** Real usage breakdown bars (zero fake or simulated entries). */
export function UsageBars({
  items,
  total,
}: {
  items: Array<{ label: string; value: number; hint?: string }>;
  total: number;
}) {
  const activeItems = (items || []).filter((it) => (it?.value ?? 0) > 0);
  const effectiveTotal = total > 0 ? total : activeItems.reduce((s, it) => s + (it.value ?? 0), 0);

  if (activeItems.length === 0 || effectiveTotal <= 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line2/60 py-7 text-center">
        <Zap className="mb-2 size-5 text-accent" />
        <p className="text-[12.5px] font-medium text-fg">No real consumption recorded yet</p>
        <p className="mt-0.5 text-[11.5px] text-mut">Breakdown updates in real time as your requests complete.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {activeItems.slice(0, 6).map((it) => {
        const pct = Math.min(100, Math.max(0, Math.round(((it.value ?? 0) / effectiveTotal) * 100)));
        const widthPct = Math.min(100, Math.max(3, ((it.value ?? 0) / effectiveTotal) * 100));
        const gradientClass = getBarGradient(it.label);

        return (
          <div key={it.label} className="group">
            <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[12.5px]">
              <span className="truncate font-medium text-fg/90 transition-colors duration-200 group-hover:text-accent">
                {it.label}
                {it.hint ? <span className="font-normal text-mut2"> · {it.hint}</span> : null}
              </span>
              <span className="font-mono text-[12px] font-semibold tabular-nums text-fg">{pct}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-white/[0.06] p-[1px]">
              <div
                className={`h-full rounded-full bg-gradient-to-r ${gradientClass} transition-all duration-700 ease-out`}
                style={{ width: `${widthPct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function Sparkline({ points, className }: { points: number[]; className?: string }) {
  if (points.length < 2) return null;
  const max = Math.max(...points, 1);
  const path = points.map((p, i) => `${i === 0 ? "M" : "L"}${(i / (points.length - 1)) * 100},${28 - (p / max) * 26}`).join(" ");
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className={className ?? "h-8 w-full"} aria-hidden="true">
      <path d={path} fill="none" stroke="var(--color-accent)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
