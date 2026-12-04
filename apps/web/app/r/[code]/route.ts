import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const BACKEND_BASE = (process.env.API_BASE_URL || process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:4000")
  .replace(/\/v1\/?$/i, "")
  .replace(/\/+$/, "");

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ code: string }> | { code: string } },
) {
  const { code } = await Promise.resolve(params);
  const cleanCode = encodeURIComponent((code || "").trim());
  const targetSignup = new URL("/signup", req.nextUrl.origin);

  if (!cleanCode) {
    return NextResponse.redirect(targetSignup);
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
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
    return NextResponse.redirect(targetSignup);
  }
}
