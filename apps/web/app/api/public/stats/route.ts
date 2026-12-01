import { NextRequest, NextResponse } from "next/server";
import { getRegisteredBuiltinUserCount } from "@/lib/builtin-gateway";
import { getPlatformStats } from "@/lib/telemetry-store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const BACKEND_BASE = (process.env.API_BASE_URL || process.env.NEXT_PUBLIC_API_URL || "")
  .replace(/\/v1\/?$/i, "")
  .replace(/\/+$/, "");

export async function GET(_req: NextRequest) {
  if (
    BACKEND_BASE &&
    !BACKEND_BASE.includes("127.0.0.1") &&
    !BACKEND_BASE.includes("localhost")
  ) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);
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
      // Fall back to local/telemetry stats cleanly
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
      // Fall back cleanly
    }
  }

  const stats = getPlatformStats(getRegisteredBuiltinUserCount());
  return NextResponse.json(stats, {
    headers: { "Cache-Control": "no-store, no-cache, must-revalidate" },
  });
}
