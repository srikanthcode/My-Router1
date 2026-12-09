import { NextRequest, NextResponse } from "next/server";
import { getRegisteredBuiltinUserCount } from "@/lib/builtin-gateway";
import { getPlatformStats } from "@/lib/telemetry-store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const BACKEND_BASE = (process.env.API_BASE_URL || process.env.NEXT_PUBLIC_API_URL || "")
  .replace(/\/v1\/?$/i, "")
  .replace(/\/+$/, "");

export async function GET(_req: NextRequest) {
  const hasExternalBackend = Boolean(
    BACKEND_BASE &&
      !BACKEND_BASE.includes("127.0.0.1") &&
      !BACKEND_BASE.includes("localhost"),
  );

  if (hasExternalBackend) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 12_000);
      try {
        const res = await fetch(`${BACKEND_BASE}/public/stats`, {
          cache: "no-store",
          signal: controller.signal,
        });
        clearTimeout(timeoutId);
        if (res.ok) {
          const data = await res.json();
          return NextResponse.json(data, {
            headers: { "Cache-Control": "no-store, no-cache, must-revalidate" },
          });
        }
        if (attempt === 1 && (res.status === 502 || res.status === 503 || res.status === 504)) {
          await new Promise((r) => setTimeout(r, 700));
          continue;
        }
        return NextResponse.json(
          { error: { code: "stats_unavailable", message: `Backend stats returned ${res.status}.` } },
          { status: res.status >= 500 ? 503 : res.status, headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } },
        );
      } catch {
        clearTimeout(timeoutId);
        if (attempt === 1) {
          await new Promise((r) => setTimeout(r, 700));
          continue;
        }
        return NextResponse.json(
          { error: { code: "stats_unavailable", message: "Live network stats are temporarily unavailable." } },
          { status: 503, headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } },
        );
      }
    }
  } else if (BACKEND_BASE && process.env.NODE_ENV !== "production") {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 1200);
      const res = await fetch(`${BACKEND_BASE}/public/stats`, {
        cache: "no-store",
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      if (res.ok) {
        const data = await res.json();
        return NextResponse.json(data, {
          headers: { "Cache-Control": "no-store, no-cache, must-revalidate" },
        });
      }
    } catch {
      // Fall back cleanly in local dev
    }
  }

  if (process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { error: { code: "stats_unavailable", message: "Backend API is not configured for live network stats." } },
      { status: 503, headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } },
    );
  }

  const stats = getPlatformStats(getRegisteredBuiltinUserCount());
  return NextResponse.json(stats, {
    headers: { "Cache-Control": "no-store, no-cache, must-revalidate" },
  });
}
