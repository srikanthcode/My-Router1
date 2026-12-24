"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2, X } from "lucide-react";

const DISMISS_STORAGE_KEY = "prorouter_launch_offer_v1_dismissed";
const ALLOWED_PREFIXES = ["/", "/models", "/pricing", "/chat", "/providers", "/free-ai-models", "/compare"];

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
        const res = await fetch("/api/auth/me", { credentials: "include", cache: "no-store" });
        if (cancelled) return;
        if (res.ok) {
          const data = (await res.json().catch(() => null)) as {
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

  function claimOffer() {
    dismiss();
    const target = "/dashboard/subscriptions?plan=deepseek-launch-1";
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

      <div className="fade-up relative w-full max-w-md overflow-hidden rounded-xl border border-line2 bg-panel shadow-2xl">
        <div className="flex items-center justify-between border-b border-line bg-panel2/60 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <span className="inline-block size-2 rounded-full bg-accent" aria-hidden="true" />
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
              ProRouter Launch Offer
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
            Unlimited deepseek-v4.1-flash-1214-free for ₹1 this month
          </h2>
          <p className="mt-2 text-[13px] leading-relaxed text-mut">
            Pay <span className="font-semibold text-fg">₹1</span> once via Razorpay to unlock full monthly access to{" "}
            <span className="font-mono font-medium text-fg">deepseek-v4.1-flash-1214-free</span> for 30 days under standard fair-use guardrails.
          </p>

          <div className="mt-4 divide-y divide-line rounded-lg border border-line bg-ink2/60 text-xs">
            <div className="flex items-center justify-between px-3.5 py-2.5">
              <span className="text-mut">Model</span>
              <span className="font-mono font-medium text-fg">deepseek-v4.1-flash-1214-free</span>
            </div>
            <div className="flex items-center justify-between px-3.5 py-2.5">
              <span className="text-mut">Capabilities</span>
              <span className="text-fg">1M context · Tools · Reasoning · Stream</span>
            </div>
            <div className="flex items-center justify-between px-3.5 py-2.5">
              <span className="text-mut">Access window</span>
              <span className="font-medium text-fg">30 days (this month)</span>
            </div>
            <div className="flex items-center justify-between px-3.5 py-2.5">
              <span className="text-mut">Launch price</span>
              <span className="font-mono font-semibold tabular-nums text-accent">₹1 one-time</span>
            </div>
          </div>

          <ul className="mt-4 space-y-1.5 text-[12px] text-mut">
            <li className="flex items-center gap-2">
              <CheckCircle2 className="size-3.5 shrink-0 text-good" aria-hidden="true" />
              <span>OpenAI-compatible API, Playground chat, and coding agents</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="size-3.5 shrink-0 text-good" aria-hidden="true" />
              <span>Up to 60 RPM and 8 concurrent streams · Manual renewal</span>
            </li>
          </ul>

          <div className="mt-5 flex flex-col gap-2">
            <button
              type="button"
              onClick={claimOffer}
              className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-accent px-4 text-[13px] font-semibold text-accent-ink transition-colors hover:bg-accent2"
            >
              <span>{isSignedIn ? "Pay ₹1 & Activate Offer" : "Create Free Account & Pay ₹1"}</span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={dismiss}
              className="inline-flex h-9 w-full cursor-pointer items-center justify-center rounded-md border border-line bg-panel2 px-4 text-[12.5px] font-medium text-mut transition-colors hover:text-fg"
            >
              Continue with Free Tier (1M tokens/day)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
