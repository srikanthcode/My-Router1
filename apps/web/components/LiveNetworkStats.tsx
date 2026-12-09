"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, Cpu, Layers, Users } from "lucide-react";
import type { PlatformStats } from "@/lib/telemetry-store";

function formatCompactTokens(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "0";
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(n >= 10_000_000_000 ? 1 : 2).replace(/\.0+$/, "")}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 100_000_000 ? 1 : 2).replace(/\.0+$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0+$/, "")}K`;
  return n.toLocaleString("en-US");
}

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
      // Retain last known metrics on transient network hiccup
    } finally {
      setIsSyncing(false);
    }
  }, []);

  useEffect(() => {
    void refreshStats();
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      void refreshStats();
    }, 20_000);
    const onFocus = () => void refreshStats();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [refreshStats]);

  const cards = [
    {
      label: "Tokens Used Today",
      primary: stats ? formatCompactTokens(stats.today.totalTokens) : "—",
      detail: stats ? `${stats.today.totalTokens.toLocaleString("en-US")} tokens across all users today` : "Connecting to live telemetry…",
      icon: Layers,
      accent: true,
    },
    {
      label: "All-Time Tokens Processed",
      primary: stats ? formatCompactTokens(stats.allTime.totalTokens) : "—",
      detail: stats ? `${stats.allTime.totalTokens.toLocaleString("en-US")} total tokens routed` : "Waiting for network stats…",
      icon: Cpu,
      accent: false,
    },
    {
      label: "Total API Requests",
      primary: stats ? formatCompactTokens(stats.allTime.requests) : "—",
      detail: stats ? `${stats.today.requests.toLocaleString("en-US")} requests today · ${stats.allTime.requests.toLocaleString("en-US")} total` : "Waiting for network stats…",
      icon: Activity,
      accent: false,
    },
    {
      label: "Active Builders",
      primary: stats ? stats.today.activeUsers.toLocaleString("en-US") : "—",
      detail: stats ? `${stats.today.activeUsers.toLocaleString("en-US")} active today · ${stats.allTime.totalUsers.toLocaleString("en-US")} registered` : "Waiting for network stats…",
      icon: Users,
      accent: false,
    },
  ];

  const updatedLabel =
    mounted && stats?.updatedAt
      ? `Real-time · Updated ${new Date(stats.updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`
      : stats?.updatedAt
        ? "Real-time · Live"
        : "Connecting…";

  return (
    <div className="mx-auto mt-10 max-w-4xl">
      <div className="mb-3 flex items-center justify-between px-1">
        <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-mut2">
          <span className="relative flex size-2" aria-hidden="true">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-good opacity-75" />
            <span className="relative inline-flex size-2 rounded-full bg-good" />
          </span>
          <span>Live Network Usage Across All Users</span>
        </div>
        <span className="font-mono text-[10.5px] text-mut2">
          {isSyncing ? "Syncing…" : updatedLabel}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className={
                card.accent
                  ? "rounded-xl border border-accent/40 bg-panel/90 p-4 text-left shadow-sm backdrop-blur-xs"
                  : "rounded-xl border border-line bg-panel/80 p-4 text-left shadow-sm backdrop-blur-xs"
              }
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium uppercase tracking-wider text-mut2">{card.label}</span>
                <Icon className={card.accent ? "size-3.5 text-accent" : "size-3.5 text-mut2"} strokeWidth={1.75} aria-hidden="true" />
              </div>
              <div className="mt-1.5 font-mono text-2xl font-bold tracking-tight tabular-nums text-fg">
                {card.primary}
              </div>
              <div className="mt-1 truncate font-mono text-[11px] text-mut2" title={card.detail}>
                {card.detail}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
