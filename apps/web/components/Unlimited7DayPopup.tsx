"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Sparkles, X } from "lucide-react";

const DISMISS_KEY = "prorouter_7day_unlimited_popup_dismissed";
const PROMO_END_MS = Date.parse("2027-01-07T18:29:59.000Z");
const PUBLIC_ROUTES = ["/", "/models", "/free-ai-models", "/pricing", "/chat", "/providers"];

const PROMO_MODELS = [
  {
    slug: "deepseek-v4.1-flash-1214-batch-free",
    name: "DeepSeek V4.1 Flash 1214 Batch (Free)",
    meta: "200K · Tools · Vision",
  },
  {
    slug: "deepseek-v4.1-flash-1214-flex-free",
    name: "DeepSeek V4.1 Flash 1214 Flex (Free)",
    meta: "1M · Tools · Reasoning",
  },
  {
    slug: "muse-ember-1.1-free",
    name: "ProRouter Muse Ember 1.1 (Free)",
    meta: "1M · Vision · Reasoning",
  },
  {
    slug: "muse-ember-1.1",
    name: "ProRouter Muse Ember 1.1",
    meta: "1M · Vision · Reasoning",
  },
] as const;

export function Unlimited7DayPopup() {
  const pathname = usePathname() || "/";
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (Date.now() > PROMO_END_MS) {
      setVisible(false);
      return;
    }
    const isAllowed =
      pathname === "/" ||
      PUBLIC_ROUTES.some((p) => p !== "/" && (pathname === p || pathname.startsWith(`${p}/`)));
    if (!isAllowed) {
      setVisible(false);
      return;
    }
    try {
      if (window.sessionStorage.getItem(DISMISS_KEY) === "1") {
        setVisible(false);
        return;
      }
    } catch {
      /* ignore storage errors */
    }
    const timer = window.setTimeout(() => setVisible(true), 800);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  function dismiss() {
    setVisible(false);
    try {
      window.sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* ignore */
    }
  }

  if (!visible) return null;

  return (
    <aside
      aria-label="7 Days Unlimited Free Usage Promotion"
      className="fixed bottom-4 left-4 z-50 w-[min(360px,calc(100vw-2rem))] rounded-xl border border-good/40 bg-panel shadow-2xl shadow-black/25 p-4 text-xs"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-md border border-good/40 bg-good/15 text-good">
            <Sparkles className="size-3.5" />
          </span>
          <div>
            <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-good">
              New Year Offer · Dec 31 – Jan 7
            </div>
            <div className="text-sm font-semibold text-fg leading-tight">
              4 AI Models — 7 Days Unlimited Free
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Close promotion popup"
          className="rounded-md p-1 text-mut2 hover:bg-panel2 hover:text-fg transition-colors cursor-pointer"
        >
          <X className="size-3.5" />
        </button>
      </div>

      <p className="mt-2 text-[11.5px] text-mut leading-relaxed">
        New Year Special (Dec 31 – Jan 7, 2027): Use these 4 models with <strong className="text-fg">₹0 cost &amp; unlimited usage</strong> via ProRouter API and Chat:
      </p>

      <ul className="mt-2.5 space-y-1.5">
        {PROMO_MODELS.map((m) => (
          <li key={m.slug}>
            <Link
              href={`/chat?model=${m.slug}`}
              onClick={dismiss}
              className="flex items-center justify-between gap-2 rounded-lg border border-line bg-ink2/60 px-2.5 py-1.5 hover:border-good/50 hover:bg-good/8 transition-colors"
            >
              <span className="truncate font-medium text-fg">{m.name}</span>
              <span className="shrink-0 font-mono text-[10px] text-good">{m.meta}</span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="mt-3 flex items-center justify-between gap-2 pt-1">
        <Link
          href="/free-ai-models"
          onClick={dismiss}
          className="inline-flex items-center gap-1 rounded-lg bg-good px-3 py-1.5 font-medium text-white hover:opacity-90 transition-opacity"
        >
          <span>View Free Models</span>
          <ArrowRight className="size-3" />
        </Link>
        <Link
          href="/chat?model=deepseek-v4.1-flash-1214-batch-free"
          onClick={dismiss}
          className="font-mono text-[11px] font-medium text-accent hover:underline"
        >
          Try in Chat →
        </Link>
      </div>
    </aside>
  );
}
