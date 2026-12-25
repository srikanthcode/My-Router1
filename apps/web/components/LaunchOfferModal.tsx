"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRight, X } from "lucide-react";
import { DEFAULT_MODELS } from "@/lib/server-api";

const MODAL_DISMISS_KEY = "prorouter_launch_offer_v2_dismissed";
const DOCK_MUTE_KEY = "prorouter_launch_dock_muted";
const ALLOWED_PREFIXES = ["/", "/models", "/pricing", "/chat", "/providers", "/free-ai-models", "/compare", "/ai-api-india"];

function isEligiblePublicRoute(pathname: string): boolean {
  if (!pathname) return false;
  if (pathname === "/") return true;
  return ALLOWED_PREFIXES.some((prefix) => prefix !== "/" && (pathname === prefix || pathname.startsWith(`${prefix}/`)));
}

/** Inline Cobalt PR brand mark matching Navbar/favicon. */
function ProRouterMiniMark({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" className="shrink-0">
      <rect width="32" height="32" rx="8" className="fill-accent" />
      <rect x="0.75" y="0.75" width="30.5" height="30.5" rx="7.25" stroke="#FFFFFF" strokeOpacity="0.16" strokeWidth="1.5" />
      <g stroke="var(--color-accent-ink)" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d="M10 23.5V8.5h5.8a4.6 4.6 0 0 1 0 9.2H10" />
        <path d="M16 17.9l4.2 3.6" />
      </g>
      <circle cx="22" cy="23" r="2.35" fill="var(--color-accent-ink)" />
    </svg>
  );
}

export function LaunchOfferModal() {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const [modalOpen, setModalOpen] = useState(false);
  const [dockVisible, setDockVisible] = useState(false);
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [modelCount, setModelCount] = useState<number>(DEFAULT_MODELS.length);

  const isChatRoute = pathname === "/chat" || pathname.startsWith("/chat/");

  useEffect(() => {
    if (!isEligiblePublicRoute(pathname)) {
      setModalOpen(false);
      setDockVisible(false);
      return;
    }

    let modalDismissed = false;
    let dockMuted = false;
    try {
      modalDismissed = window.localStorage.getItem(MODAL_DISMISS_KEY) === "1";
      dockMuted = window.sessionStorage.getItem(DOCK_MUTE_KEY) === "1";
    } catch {
      /* ignore storage errors */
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
          const mData = (await modelsRes.json().catch(() => null)) as { total?: number } | null;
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

        if (cancelled) return;
        if (!modalDismissed) {
          setModalOpen(true);
        } else if (!dockMuted && !isChatRoute) {
          setDockVisible(true);
        }
      } catch {
        if (!cancelled) {
          setIsSignedIn(false);
          if (!modalDismissed) setModalOpen(true);
          else if (!dockMuted && !isChatRoute) setDockVisible(true);
        }
      }
    }, 650);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [pathname, isChatRoute]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismissModal();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  function dismissModal() {
    setModalOpen(false);
    try {
      window.localStorage.setItem(MODAL_DISMISS_KEY, "1");
    } catch {
      /* ignore storage failure */
    }
    let dockMuted = false;
    try {
      dockMuted = window.sessionStorage.getItem(DOCK_MUTE_KEY) === "1";
    } catch {
      /* ignore */
    }
    if (!dockMuted && !isChatRoute) {
      setDockVisible(true);
    }
  }

  function dismissDock() {
    setDockVisible(false);
    try {
      window.sessionStorage.setItem(DOCK_MUTE_KEY, "1");
    } catch {
      /* ignore */
    }
  }

  function claimOffer(planSlug: "unlimited-5day-100" | "deepseek-launch-1") {
    setModalOpen(false);
    setDockVisible(false);
    try {
      window.localStorage.setItem(MODAL_DISMISS_KEY, "1");
    } catch {
      /* ignore */
    }
    const target = `/dashboard/subscriptions?plan=${planSlug}`;
    if (isSignedIn) {
      router.push(target);
    } else {
      router.push(`/signup?next=${encodeURIComponent(target)}`);
    }
  }

  return (
    <>
      {/* ── Compact Launch Offer Modal ── */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="launch-offer-title"
        >
          <div
            className="absolute inset-0 bg-scrim backdrop-blur-xs"
            onClick={dismissModal}
            aria-hidden="true"
          />

          <div className="fade-up relative w-full max-w-sm overflow-hidden rounded-xl border border-line2 bg-panel shadow-2xl">
            <div className="flex items-center justify-between border-b border-line bg-ink2 px-4 py-3">
              <div className="flex items-center gap-2">
                <ProRouterMiniMark size={20} />
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-fg">
                  Limited Offer · 5 Days
                </span>
              </div>
              <button
                type="button"
                onClick={dismissModal}
                aria-label="Close launch offer"
                className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-mut transition-colors hover:bg-panel2 hover:text-fg"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5">
              <h2 id="launch-offer-title" className="text-[16px] font-semibold tracking-tight text-fg">
                All {modelCount}+ AI Models for ₹100
              </h2>
              <p className="mt-1 text-[12.5px] leading-relaxed text-mut">
                5-day unlimited API &amp; Playground access across DeepSeek V4.1, Claude 5.5, GPT-6.2, Gemini 4, Kimi K3.1, Qwen4, and more.
              </p>

              <div className="mt-3.5 rounded-lg border border-accent/40 bg-ink2/80 p-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-fg">5-Day All-Access Pass</span>
                  <span className="font-mono font-semibold tabular-nums text-accent">₹100</span>
                </div>
                <div className="mt-1 font-mono text-[11px] text-mut2">
                  Unlimited requests · {modelCount}+ models · 60 RPM · 8 streams
                </div>
                <button
                  type="button"
                  onClick={() => claimOffer("unlimited-5day-100")}
                  className="mt-2.5 inline-flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-md bg-accent px-3 text-[12.5px] font-semibold text-accent-ink transition-colors hover:bg-accent2"
                >
                  <span>{isSignedIn ? "Unlock All Models · ₹100" : "Sign Up & Pay ₹100"}</span>
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-line bg-ink2/40 px-3 py-2">
                <div className="min-w-0">
                  <div className="truncate font-mono text-[11.5px] font-medium text-fg">
                    deepseek-v4.1-flash-1214-free
                  </div>
                  <div className="text-[11px] text-mut2">1M context · 30 days</div>
                </div>
                <button
                  type="button"
                  onClick={() => claimOffer("deepseek-launch-1")}
                  className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded border border-accent/40 bg-panel px-2.5 font-mono text-[11px] font-semibold text-accent transition-colors hover:bg-accent hover:text-accent-ink"
                >
                  Pay ₹1
                </button>
              </div>

              <button
                type="button"
                onClick={dismissModal}
                className="mt-3 inline-flex h-8 w-full cursor-pointer items-center justify-center rounded-md text-[12px] font-medium text-mut transition-colors hover:bg-ink2 hover:text-fg"
              >
                Maybe later · Continue Free
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Subtle Persistent Side Notification (when modal dismissed) ── */}
      {!modalOpen && dockVisible && !isChatRoute && (
        <aside
          aria-label="Limited launch offer notification"
          className="fade-up fixed bottom-4 right-4 z-40 w-[280px] rounded-xl border border-line2 bg-panel/95 p-3 shadow-lg backdrop-blur-sm transition-all duration-200 hover:border-accent/50"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <ProRouterMiniMark size={18} />
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="size-1.5 shrink-0 rounded-full bg-good" aria-hidden="true" />
                <span className="truncate font-mono text-[10.5px] font-semibold uppercase tracking-wider text-accent">
                  Limited Offer · 5 Days Only
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={dismissDock}
              aria-label="Dismiss offer notification"
              className="inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded text-mut2 transition-colors hover:bg-ink2 hover:text-fg"
            >
              <X className="size-3.5" />
            </button>
          </div>

          <div className="mt-2">
            <div className="text-[12.5px] font-semibold text-fg leading-snug">
              All {modelCount}+ AI models · ₹100
            </div>
            <p className="mt-0.5 text-[11px] leading-snug text-mut">
              5-day unlimited requests &amp; responses · 60 RPM fair-use.
            </p>
          </div>

          <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-line pt-2">
            <button
              type="button"
              onClick={() => claimOffer("unlimited-5day-100")}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-md bg-accent/12 px-2.5 py-1.5 text-[11.5px] font-semibold text-accent transition-colors hover:bg-accent hover:text-accent-ink"
            >
              <span>Unlock 5d · ₹100</span>
              <ArrowRight className="size-3" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => claimOffer("deepseek-launch-1")}
              className="inline-flex cursor-pointer items-center rounded-md border border-line bg-ink2 px-2 py-1.5 font-mono text-[11px] font-medium text-mut transition-colors hover:border-line2 hover:text-fg"
              title="30-day DeepSeek V4.1 Flash 1214 offer"
            >
              ₹1 pass
            </button>
          </div>
        </aside>
      )}
    </>
  );
}
