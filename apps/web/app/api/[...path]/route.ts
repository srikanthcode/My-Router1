import { NextRequest, NextResponse } from "next/server";
import { handleFallback } from "@/lib/builtin-gateway";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const BACKEND_BASE = (process.env.API_BASE_URL || process.env.NEXT_PUBLIC_API_URL || "")
  .replace(/\/v1\/?$/i, "")
  .replace(/\/+$/, "");

let lastBackendFailureTime = 0;
const BACKEND_FAILURE_COOLDOWN_MS = 10_000; // 10 seconds cooldown for public fallback only
const PROXY_TIMEOUT_MS = 30_000; // 30 seconds timeout to handle Render cold starts cleanly

const STATEFUL_PREFIXES = new Set([
  "auth",
  "keys",
  "dashboard",
  "subscriptions",
  "wallet",
  "payments",
  "webhooks",
  "promotions",
  "referrals",
  "admin",
  "usage",
  "notifications",
]);

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function proxyRequest(req: NextRequest, path: string[]) {
  const firstSegment = (path[0] || "").toLowerCase();
  const isStateful = STATEFUL_PREFIXES.has(firstSegment);
  const hasExternalBackend = Boolean(
    BACKEND_BASE && !BACKEND_BASE.includes("127.0.0.1") && !BACKEND_BASE.includes("localhost"),
  );
  const isCooldownActive = !isStateful && Date.now() - lastBackendFailureTime < BACKEND_FAILURE_COOLDOWN_MS;

  // Stateful/authenticated routes must ALWAYS hit the authoritative backend when configured,
  // never falling back to stateless builtin-gateway which lacks DB sessions (preventing fake 401 logouts).
  if (hasExternalBackend && !isCooldownActive) {
    const subpath = path.join("/");
    const search = req.nextUrl.search || "";
    const targetUrl = `${BACKEND_BASE}/${subpath}${search}`;

    const forwardHeaders = new Headers();
    req.headers.forEach((val: string, key: string) => {
      const k = key.toLowerCase();
      if (k !== "host" && k !== "content-length" && k !== "connection") {
        forwardHeaders.set(key, val);
      }
    });

    if (!forwardHeaders.has("origin")) {
      forwardHeaders.set("origin", req.nextUrl.origin);
    }

    let body: ArrayBuffer | undefined = undefined;
    if (req.method === "POST" || req.method === "PUT" || req.method === "PATCH") {
      const buf = await req.arrayBuffer();
      if (buf.byteLength > 0) {
        body = buf;
      }
    }

    const isEventStream = subpath.includes("events") || req.headers.get("accept")?.includes("text/event-stream");
    const isIdempotentVerifyOrSync =
      req.method === "POST" &&
      (subpath === "wallet/verify" ||
        subpath === "subscriptions/verify" ||
        /^(wallet|subscriptions)\/payments\/[^/]+\/sync$/i.test(subpath));
    const maxAttempts = req.method === "GET" || req.method === "HEAD" || isIdempotentVerifyOrSync ? 2 : 1;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const controller = new AbortController();
      const timeoutId = isEventStream ? null : setTimeout(() => controller.abort(), PROXY_TIMEOUT_MS);
      try {
        const backendRes = await fetch(targetUrl, {
          method: req.method,
          headers: forwardHeaders,
          body,
          signal: controller.signal,
          redirect: "manual",
        });
        if (timeoutId) clearTimeout(timeoutId);

        const contentType = backendRes.headers.get("content-type") || "";

        // Forward ALL authoritative < 500 responses from backend directly (including non-JSON 404/405/text)
        if (backendRes.status < 500) {
          lastBackendFailureTime = 0;
          const resHeaders = new Headers();
          backendRes.headers.forEach((val: string, key: string) => {
            const k = key.toLowerCase();
            if (k !== "content-encoding" && k !== "content-length") {
              resHeaders.set(key, val);
            }
          });

          const rawSetCookies =
            (backendRes.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie?.() || [];
          if (rawSetCookies.length > 0) {
            resHeaders.delete("set-cookie");
            for (const sc of rawSetCookies) {
              resHeaders.append("set-cookie", sc);
            }
          }

          return new Response(backendRes.body, {
            status: backendRes.status,
            statusText: backendRes.statusText,
            headers: resHeaders,
          });
        }

        if (backendRes.status >= 500) {
          if (attempt < maxAttempts && (backendRes.status === 502 || backendRes.status === 503 || backendRes.status === 504)) {
            await sleep(700);
            continue;
          }
          if (!isStateful) lastBackendFailureTime = Date.now();
          if (isStateful) {
            if (backendRes.status !== 502 && backendRes.status !== 503 && backendRes.status !== 504 && contentType.includes("application/json")) {
              const errText = await backendRes.text().catch(() => "");
              if (errText) {
                return new Response(errText, {
                  status: backendRes.status,
                  headers: { "content-type": contentType },
                });
              }
            }
            return NextResponse.json(
              {
                error: {
                  code: "upstream_temporarily_unavailable",
                  message: "Authentication or backend service is temporarily waking up. Please retry.",
                },
              },
              { status: 503 },
            );
          }
        }
      } catch {
        if (timeoutId) clearTimeout(timeoutId);
        if (attempt < maxAttempts) {
          await sleep(700);
          continue;
        }
        if (!isStateful) lastBackendFailureTime = Date.now();
        if (isStateful) {
          return NextResponse.json(
            {
              error: {
                code: "upstream_temporarily_unavailable",
                message: "Backend service is temporarily unreachable. Please retry in a moment.",
              },
            },
            { status: 503 },
          );
        }
      }
    }
  }

  // Stateful routes must NEVER fall back to stateless builtin-gateway in production or when external backend is configured
  if (isStateful && (hasExternalBackend || process.env.NODE_ENV === "production")) {
    return NextResponse.json(
      {
        error: {
          code: "upstream_temporarily_unavailable",
          message: "Backend service is temporarily unavailable. Please retry in a moment.",
        },
      },
      { status: 503 },
    );
  }

  // Built-in resilient fallback gateway (local dev or public non-stateful routes only)
  return handleFallback(req, path);
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  return proxyRequest(req, path || []);
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  return proxyRequest(req, path || []);
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  return proxyRequest(req, path || []);
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  return proxyRequest(req, path || []);
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  return proxyRequest(req, path || []);
}
