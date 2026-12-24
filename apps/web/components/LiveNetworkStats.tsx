"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { PlatformStats } from "@/lib/telemetry-store";

function formatCompactCount(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "0";
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(n >= 10_000_000_000 ? 1 : 2).replace(/\.0+$/, "")}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 100_000_000 ? 1 : 2).replace(/\.0+$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0+$/, "")}K`;
  return n.toLocaleString("en-US");
}

/**
 * Medium-height live platform telemetry bar rendered below the Hero.
 * Consumes real aggregated counts from GET /api/public/stats (requests, tokens, and user counts).
 */
export function LiveNetworkStats({ initialStats }: { initialStats: PlatformStats | null }) {
  const [stats, setStats] = useState<PlatformStats | null>(initialStats);
  const [isSyncing, setIsSyncing] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const refreshStats = useCallback(async () => {
    try {
      setIsSyncing(true);
      const res = await fetch("/api/public/stats", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as PlatformStats;
      if (data && data.today && data.allTime) {
        setStats(data);
      }
    } catch {
      // Retain last verified metrics on transient network interruption
    } finally {
      setIsSyncing(false);
    }
  }, []);

  useEffect(() => {
    void refreshStats();
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      void refreshStats();
    }, 15_000);
    const onFocus = () => void refreshStats();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [refreshStats]);

  const activeNow = stats?.live?.activeNow ?? 0;
  const requestsLast15m = stats?.live?.requestsLast15m ?? 0;
  const activeToday = stats?.today.activeUsers ?? 0;
  const hasLiveTraffic = activeNow > 0 || requestsLast15m > 0;
  const hasTodayUsers = activeToday > 0;

  const updatedLabel =
    mounted && stats?.updatedAt
      ? `Synced ${new Date(stats.updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`
      : stats?.updatedAt
        ? "Live telemetry"
        : "Connecting…";

  return (
    <section aria-label="Live platform usage telemetry" className="border-b border-line bg-ink">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <div className="overflow-hidden rounded-lg border border-line bg-panel">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-ink2 px-4 py-2">
            <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-mut2">
              <span className="relative flex size-2" aria-hidden="true">
                {hasLiveTraffic && (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-good opacity-75" />
                )}
                <span
                  className={
                    hasLiveTraffic || hasTodayUsers
                      ? "relative inline-flex size-2 rounded-full bg-good"
                      : "relative inline-flex size-2 rounded-full bg-mut2/60"
                  }
                />
              </span>
              <span>Live Platform Telemetry</span>
            </div>
            <div className="flex items-center gap-3 font-mono text-[11px] text-mut2">
              <span className="tabular-nums">{isSyncing ? "Refreshing…" : updatedLabel}</span>
              <Link href="/status" className="text-accent hover:text-accent2">
                Status
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-5">
            <div className="border-b border-r border-line px-4 py-3.5 sm:px-5 lg:border-b-0">
              <div className="text-[11.5px] font-medium text-mut2">Total Tokens Generated</div>
              <div
                className="mt-1 font-mono text-xl font-semibold tracking-tight tabular-nums text-fg sm:text-2xl"
                title={stats ? `${stats.allTime.totalTokens.toLocaleString("en-US")} total tokens` : undefined}
              >
                {stats ? formatCompactCount(stats.allTime.totalTokens) : "—"}
              </div>
              <div className="mt-0.5 truncate font-mono text-[11px] tabular-nums text-mut2">
                {stats
                  ? `${formatCompactCount(stats.allTime.inputTokens)} in · ${formatCompactCount(stats.allTime.outputTokens)} out`
                  : "Loading live metrics…"}
              </div>
            </div>

            <div className="border-b border-line px-4 py-3.5 sm:px-5 lg:border-b-0 lg:border-r">
              <div className="text-[11.5px] font-medium text-mut2">Tokens Generated Today</div>
              <div
                className="mt-1 font-mono text-xl font-semibold tracking-tight tabular-nums text-fg sm:text-2xl"
                title={stats ? `${stats.today.totalTokens.toLocaleString("en-US")} tokens today (UTC)` : undefined}
              >
                {stats ? formatCompactCount(stats.today.totalTokens) : "—"}
              </div>
              <div className="mt-0.5 truncate font-mono text-[11px] tabular-nums text-mut2">
                {stats
                  ? `${formatCompactCount(stats.today.inputTokens)} in · ${formatCompactCount(stats.today.outputTokens)} out`
                  : "Loading today's usage…"}
              </div>
            </div>

            <div className="border-b border-r border-line px-4 py-3.5 sm:px-5 lg:border-b-0">
              <div className="text-[11.5px] font-medium text-mut2">Requests Sent</div>
              <div
                className="mt-1 font-mono text-xl font-semibold tracking-tight tabular-nums text-fg sm:text-2xl"
                title={stats ? `${stats.allTime.requests.toLocaleString("en-US")} total requests` : undefined}
              >
                {stats ? formatCompactCount(stats.allTime.requests) : "—"}
              </div>
              <div className="mt-0.5 truncate font-mono text-[11px] tabular-nums text-mut2">
                {stats
                  ? `${stats.today.requests.toLocaleString("en-US")} today · ${requestsLast15m.toLocaleString("en-US")} / 15m`
                  : "Loading request volume…"}
              </div>
            </div>

            <div className="border-b border-line px-4 py-3.5 sm:px-5 lg:border-b-0 lg:border-r">
              <div className="text-[11.5px] font-medium text-mut2">Registered Developers</div>
              <div className="mt-1 font-mono text-xl font-semibold tracking-tight tabular-nums text-fg sm:text-2xl">
                {stats ? stats.allTime.totalUsers.toLocaleString("en-US") : "—"}
              </div>
              <div className="mt-0.5 truncate font-mono text-[11px] text-mut2">
                Verified ProRouter accounts
              </div>
            </div>

            <div className="col-span-2 px-4 py-3.5 sm:px-5 lg:col-span-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11.5px] font-medium text-mut2">Active Users Today</span>
                {stats && (
                  <span
                    className={
                      hasLiveTraffic
                        ? "inline-flex items-center gap-1.5 rounded border border-good/30 bg-good/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-good"
                        : hasTodayUsers
                          ? "inline-flex items-center gap-1.5 rounded border border-good/25 bg-good/5 px-1.5 py-0.5 font-mono text-[10px] font-medium text-good"
                          : "inline-flex items-center gap-1.5 rounded border border-line px-1.5 py-0.5 font-mono text-[10px] text-mut2"
                    }
                  >
                    <span
                      className={
                        hasLiveTraffic || hasTodayUsers
                          ? "size-1.5 rounded-full bg-good"
                          : "size-1.5 rounded-full bg-mut2/60"
                      }
                      aria-hidden="true"
                    />
                    {hasLiveTraffic ? `${activeNow} live` : hasTodayUsers ? "Active" : "Idle"}
                  </span>
                )}
              </div>
              <div className="mt-1 font-mono text-xl font-semibold tracking-tight tabular-nums text-fg sm:text-2xl">
                {stats ? activeToday.toLocaleString("en-US") : "—"}
              </div>
              <div className="mt-0.5 truncate font-mono text-[11px] tabular-nums text-mut2">
                {stats
                  ? hasLiveTraffic
                    ? `${activeNow.toLocaleString("en-US")} active in last 15m`
                    : `${activeToday.toLocaleString("en-US")} unique users today`
                  : "Checking live sessions…"}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
