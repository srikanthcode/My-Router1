import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const BACKEND_BASE = (
  process.env.API_BASE_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  (process.env.NODE_ENV !== "production" ? "http://127.0.0.1:4000" : "")
)
  .replace(/\/v1\/?$/i, "")
  .replace(/\/+$/, "");

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ code: string }> },
) {
  const { code } = await params;
  const cleanCode = encodeURIComponent((code || "").trim());
  const targetSignup = new URL("/signup", req.nextUrl.origin);

  if (!cleanCode) {
    return NextResponse.redirect(targetSignup);
  }

  if (!BACKEND_BASE) {
    targetSignup.searchParams.set("ref", (code || "").trim());
    return NextResponse.redirect(targetSignup, 302);
  }

  for (let attempt = 1; attempt <= 2; attempt++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    try {
      const forwardHeaders = new Headers();
      const cookieHeader = req.headers.get("cookie");
      if (cookieHeader) forwardHeaders.set("cookie", cookieHeader);

      const backendRes = await fetch(`${BACKEND_BASE}/r/${cleanCode}`, {
        method: "GET",
        headers: forwardHeaders,
        redirect: "manual",
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (attempt === 1 && (backendRes.status === 502 || backendRes.status === 503 || backendRes.status === 504)) {
        await new Promise((r) => setTimeout(r, 700));
        continue;
      }

      const locationHeader = backendRes.headers.get("location");
      const destination =
        locationHeader && locationHeader.startsWith("/")
          ? new URL(locationHeader, req.nextUrl.origin)
          : targetSignup;

      const response = NextResponse.redirect(destination, 302);
      const rawSetCookies =
        (backendRes.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie?.() || [];
      for (const sc of rawSetCookies) {
        response.headers.append("set-cookie", sc);
      }
      return response;
    } catch {
      clearTimeout(timeout);
      if (attempt === 1) {
        await new Promise((r) => setTimeout(r, 700));
        continue;
      }
    }
  }

  targetSignup.searchParams.set("ref", (code || "").trim());
  return NextResponse.redirect(targetSignup, 302);
}
