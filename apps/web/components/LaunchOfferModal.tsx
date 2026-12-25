"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2, Layers, X } from "lucide-react";
import { DEFAULT_MODELS } from "@/lib/server-api";

const DISMISS_STORAGE_KEY = "prorouter_launch_offer_v2_dismissed";
const ALLOWED_PREFIXES = ["/", "/models", "/pricing", "/chat", "/providers", "/free-ai-models", "/compare", "/ai-api-india"];

function isEligiblePublicRoute(pathname: string): boolean {
  if (!pathname) return false;
  if (pathname === "/") return true;
  return ALLOWED_PREFIXES.some((prefix) => prefix !== "/" && (pathname === prefix || pathname.startsWith(`${prefix}/`)));
}

export function LaunchOfferModal() {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [modelCount, setModelCount] = useState<number>(DEFAULT_MODELS.length);

  useEffect(() => {
    if (!isEligiblePublicRoute(pathname)) return;
    try {
      if (window.localStorage.getItem(DISMISS_STORAGE_KEY) === "1") return;
    } catch {
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const [meRes, modelsRes] = await Promise.all([
          fetch("/api/auth/me", { credentials: "include", cache: "no-store" }),
          fetch("/api/models?limit=1", { cache: "no-store" }).catch(() => null),
        ]);
        if (cancelled) return;
        if (modelsRes && modelsRes.ok) {
          const mData = (await modelsRes.json().catch(() => null)) as { total?: number; items?: unknown[] } | null;
          if (typeof mData?.total === "number" && mData.total > 0) {
            setModelCount(mData.total);
          }
        }
        if (meRes.ok) {
          const data = (await meRes.json().catch(() => null)) as {
            user?: { id?: string } | null;
            plan?: { slug?: string } | null;
          } | null;
          const authed = Boolean(data?.user?.id);
          setIsSignedIn(authed);
          const planSlug = data?.plan?.slug || "free";
          if (authed && planSlug !== "free") {
            return;
          }
        } else {
          setIsSignedIn(false);
        }
        if (!cancelled) setOpen(true);
      } catch {
        if (!cancelled) {
          setIsSignedIn(false);
          setOpen(true);
        }
      }
    }, 650);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  function dismiss() {
    setOpen(false);
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, "1");
    } catch {
      /* ignore storage failure */
    }
  }

  function claimOffer(planSlug: "unlimited-5day-100" | "deepseek-launch-1") {
    dismiss();
    const target = `/dashboard/subscriptions?plan=${planSlug}`;
    if (isSignedIn) {
      router.push(target);
    } else {
      router.push(`/signup?next=${encodeURIComponent(target)}`);
    }
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="launch-offer-title"
    >
      <div
        className="absolute inset-0 bg-scrim backdrop-blur-xs"
        onClick={dismiss}
        aria-hidden="true"
      />

      <div className="fade-up relative w-full max-w-lg overflow-hidden rounded-xl border border-line2 bg-panel shadow-2xl">
        <div className="flex items-center justify-between border-b border-line bg-panel2/60 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <span className="inline-block size-2 rounded-full bg-accent" aria-hidden="true" />
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
              ProRouter Launch Offer · {modelCount}+ Models
            </span>
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Close launch offer"
            className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-mut transition-colors hover:bg-ink2 hover:text-fg"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6">
          <h2 id="launch-offer-title" className="text-lg font-semibold tracking-tight text-fg">
            Unlimited AI API Access Across {modelCount}+ Models
          </h2>
          <p className="mt-1.5 text-[13px] leading-relaxed text-mut">
            Start with <span className="font-semibold text-fg">DeepSeek V4.1, Claude 5.5, GPT-6.2, Gemini 4, Kimi K3.1, GLM 5.4, Qwen4, Nemotron, Llama</span> and more via one OpenAI-compatible endpoint.
          </p>

          {/* Option 1: ₹100 for 5 Days All-Models Unlimited */}
          <div className="mt-4 rounded-lg border border-accent/45 bg-ink2/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2">
                <Layers className="size-4 text-accent" aria-hidden="true" />
                <span className="text-[13.5px] font-semibold text-fg">
                  All {modelCount}+ Models · 5-Day Unlimited Pass
                </span>
              </div>
              <span className="rounded border border-accent/35 bg-accent/15 px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-accent">
                ₹100 · 5 Days
              </span>
            </div>
            <p className="mt-1.5 text-[12px] leading-relaxed text-mut">
              Send unlimited requests &amp; responses across every active model in the ProRouter catalog for 5 full days under standard fair-use concurrency (60 RPM · 8 concurrent streams).
            </p>
            <button
              type="button"
              onClick={() => claimOffer("unlimited-5day-100")}
              className="mt-3 inline-flex h-9 w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-accent px-4 text-[12.5px] font-semibold text-accent-ink transition-colors hover:bg-accent2"
            >
              <span>{isSignedIn ? `Pay ₹100 & Unlock All ${modelCount}+ Models (5 Days)` : `Sign Up & Pay ₹100 for All ${modelCount}+ Models`}</span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </button>
          </div>

          {/* Option 2: ₹1 for 30 Days DeepSeek V4.1 */}
          <div className="mt-3 rounded-lg border border-line bg-ink2/40 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-mono text-[12.5px] font-semibold text-fg">
                  deepseek-v4.1-flash-1214-free (1M Context)
                </div>
                <div className="mt-0.5 text-[11.5px] text-mut">
                  30-day unlimited monthly pass for DeepSeek V4.1 Flash 1214
                </div>
              </div>
              <button
                type="button"
                onClick={() => claimOffer("deepseek-launch-1")}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-accent/40 bg-panel px-3 font-mono text-[11.5px] font-semibold text-accent transition-colors hover:bg-accent hover:text-accent-ink"
              >
                <span>Pay ₹1 · 30d</span>
                <ArrowRight className="size-3" aria-hidden="true" />
              </button>
            </div>
          </div>

          <ul className="mt-4 space-y-1.5 text-[12px] text-mut">
            <li className="flex items-center gap-2">
              <CheckCircle2 className="size-3.5 shrink-0 text-good" aria-hidden="true" />
              <span>Instant Razorpay UPI, RuPay, cards &amp; NetBanking activation</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="size-3.5 shrink-0 text-good" aria-hidden="true" />
              <span>OpenAI SDK, Anthropic messages, Playground &amp; coding agents</span>
            </li>
          </ul>

          <button
            type="button"
            onClick={dismiss}
            className="mt-4 inline-flex h-9 w-full cursor-pointer items-center justify-center rounded-md border border-line bg-panel2 px-4 text-[12.5px] font-medium text-mut transition-colors hover:text-fg"
          >
            Continue with Free Tier (1M tokens/day)
          </button>
        </div>
      </div>
    </div>
  );
}
