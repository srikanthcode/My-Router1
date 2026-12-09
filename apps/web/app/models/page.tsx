import Link from "next/link";
import type { Metadata } from "next";
import { ArrowDown, ArrowRight, ArrowUp, Search, SearchX, Sparkles, ShieldCheck } from "lucide-react";
import { PageHeader, PublicShell } from "@/components/PublicShell";
import { Badge, Button, EmptyState, Input } from "@/components/ui";
import { ModelsTable } from "@/components/ModelsTable";
import { cx } from "@/lib/api";
import {
  compactNumber,
  fetchJson,
  formatDualPricing,
  getFilteredDefaultModels,
  unwrapProviders,
  DEFAULT_PROVIDERS,
  type ModelSummary,
  type PlansApiResponse,
  type ProvidersApiResponse,
} from "@/lib/server-api";
import { DEFAULT_USD_TO_INR_RATE } from "@/lib/pricing-engine";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "AI Model Directory — Frontier AI Models & LLMs | ProRouter",
  description:
    "Explore curated frontier AI models including DeepSeek V4.1 Flash, Qwen3.8-27B, Claude 3.7 Sonnet, Gemini Pro, and OpenAI. Compare real-time token pricing in INR and USD with India localized developer rates.",
  keywords: [
    "AI models",
    "LLM directory",
    "AI API catalog",
    "DeepSeek API",
    "Claude Sonnet API",
    "Qwen3.8-27B",
    "Gemini Pro 1M context",
    "AI API pricing",
    "ProRouter models",
    "India AI API discount",
  ],
  alternates: {
    canonical: "https://www.prorouter.in/models",
  },
  openGraph: {
    title: "AI Model Directory — Frontier AI Models & APIs | ProRouter",
    description:
      "Explore curated frontier AI models with unified API keys and transparent token pricing in INR & USD.",
    url: "https://www.prorouter.in/models",
    siteName: "ProRouter",
    type: "website",
  },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function one(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export default async function ModelsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const q = one(sp.q) ?? "";
  const provider = one(sp.provider) ?? "";
  const free = one(sp.free) ?? "";
  const category = one(sp.category) ?? "";
  const sort = one(sp.sort) ?? "popularity";
  const currency = (one(sp.currency) || "INR").toUpperCase() === "USD" ? "USD" : "INR";

  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (provider) params.set("provider", provider);
  if (free) params.set("free", free);
  if (category) params.set("category", category);
  if (sort) params.set("sort", sort);
  params.set("limit", "600");

  const [modelsRes, providersRes, plansRes] = await Promise.all([
    fetchJson<{ items: ModelSummary[]; total: number }>(`/models?${params.toString()}`),
    fetchJson<ProvidersApiResponse>("/providers"),
    fetchJson<PlansApiResponse>("/plans"),
  ]);

  const rawModels = modelsRes?.items && modelsRes.items.length > 0 ? modelsRes.items : getFilteredDefaultModels({ q, provider, free, category, sort });
  // Deduplicate models by slug so no duplicate data is ever displayed
  const seenSlugs = new Set<string>();
  const models = rawModels.filter((m) => {
    if (seenSlugs.has(m.slug)) return false;
    seenSlugs.add(m.slug);
    return true;
  });

  const liveProviders = unwrapProviders(providersRes);
  const providers = liveProviders.length > 0 ? liveProviders : DEFAULT_PROVIDERS;
  const usdToInrRate = plansRes?.config?.usdToInrRate ?? DEFAULT_USD_TO_INR_RATE;

  const freeDetails = plansRes?.config?.freeEligibleModelDetails ?? [
    { slug: "deepseek-v4.1-flash", name: "DeepSeek V4.1 Flash", status: "active" },
    { slug: "qwen3.8-27b", name: "Qwen3.8-27B", status: "active" },
  ];
  const freeModelNames = freeDetails.map((m) => m.name || m.slug).join(" & ");
  const dailyFreeAllowance = plansRes?.config?.dailyAllowanceTokens ?? 1_000_000;
  const comboAllowanceRupees = Math.round((plansRes?.config?.textComboAllowancePaise ?? 10000) / 100);
  const comboCount = plansRes?.config?.textComboModels?.length ?? 4;

  return (
    <PublicShell>
      <PageHeader
        eyebrow="Universal Model Marketplace"
        title="Curated Frontier AI Models. One Unified Gateway."
        subtitle="Transparent per-million token pricing in INR and USD. Zero latency overhead, native coding-agent tool calling, and intelligent failover."
      />

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        {/* ── India Developer Advantage Banner ── */}
        <div className="mb-6 rounded-2xl border border-line bg-panel p-5 transition-colors duration-200">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
            <div className="space-y-1.5 max-w-3xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-good/15 border border-good/30 px-3 py-0.5 text-xs font-semibold text-good">
                  🇮🇳 India Developer Advantage
                </span>
                <span className="text-[12px] font-mono text-accent">₹{usdToInrRate.toFixed(2)} INR = $1.00 USD Policy Rate · Start from ₹1</span>
              </div>
              <p className="text-[13.5px] leading-relaxed text-mut">
                Models charging <strong className="text-fg">$1.00 USD / 1M tokens</strong> globally are billed at localized INR rates in India with instant <strong className="text-fg">UPI (Google Pay, PhonePe, Paytm, BHIM)</strong>, RuPay, and custom recharges starting at <strong className="text-fg">₹1</strong> via Razorpay.
              </p>
            </div>
          </div>
        </div>

        {/* ── 1M Free Daily Allowance + ₹199 AI Text Combo Banner ── */}
        <div className="mb-6 rounded-2xl border border-accent/40 bg-panel p-6">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
            <div className="space-y-2 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-accent/15 border border-accent/35 px-3 py-1 text-xs font-semibold text-accent uppercase tracking-wider">
                  <Sparkles className="size-3.5" />
                  Free Daily Tier · {(dailyFreeAllowance / 1_000_000).toFixed(0)}M Tokens / Day
                </span>
                <span className="rounded-full border border-line2 bg-panel2 px-2.5 py-0.5 text-[11px] font-medium text-fg">
                  + ₹199 AI Text Combo ({comboCount} Models)
                </span>
              </div>
              <h2 className="text-xl font-semibold tracking-tight text-fg sm:text-2xl">
                {(dailyFreeAllowance / 1_000_000).toFixed(0)} Million Free Tokens Daily: {freeModelNames}
              </h2>
              <p className="text-xs text-mut leading-relaxed">
                Start free with {dailyFreeAllowance.toLocaleString()} tokens/day across {freeModelNames} (resets daily at midnight Asia/Kolkata IST), subscribe to the <strong className="text-fg">₹199/mo AI Text Combo</strong> ({comboCount} models with ₹{comboAllowanceRupees} metered allowance), or top up pay-as-you-go wallet credits from <strong className="text-fg">₹1</strong> for all {models.length} models.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-2.5 shrink-0">
              <Link
                href={`/chat?model=${freeDetails[0]?.slug || "deepseek-v4.1-flash"}`}
                className="w-full sm:w-auto inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-accent px-5 text-xs font-medium text-accent-ink hover:bg-accent2 transition-colors"
              >
                <span>Open Playground</span>
              </Link>
              <Link
                href="/pricing"
                className="w-full sm:w-auto inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-line2 bg-panel2 px-4 text-xs font-medium text-fg hover:border-accent/40 hover:text-accent transition-colors"
              >
                <span>View Plans &amp; ₹1 Recharge</span>
              </Link>
            </div>
          </div>
        </div>

        {/* ── Coding Agents & Unified API Quickstart Banner ── */}
        <div className="mb-6 rounded-xl border border-line bg-panel2/60 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-fg">
              <span>Ready for Cline, Kilo Code, Claude Code, Cursor &amp; Aider</span>
              <span className="rounded bg-good/15 border border-good/30 px-2 py-0.5 font-mono text-[10px] text-good">Native Tool Calls &amp; Anthropic Bridge</span>
            </div>
            <p className="text-[12px] text-mut">
              OpenAI Base URL: <code className="rounded bg-ink2 px-1.5 py-0.5 font-mono text-[11px] text-accent">https://www.prorouter.in/v1</code> · Anthropic Base URL: <code className="rounded bg-ink2 px-1.5 py-0.5 font-mono text-[11px] text-accent">https://www.prorouter.in</code>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              href="/docs#agents"
              className="inline-flex h-8 items-center rounded-lg border border-line2 bg-white/[0.04] px-3 text-xs font-medium text-fg hover:bg-white/[0.08] transition-colors"
            >
              Coding Agent Setup
            </Link>
            <Link
              href="/dashboard/keys"
              className="inline-flex h-8 items-center rounded-lg bg-accent px-3 text-xs font-semibold text-accent-ink hover:bg-accent2 transition-colors"
            >
              Create API Key
            </Link>
          </div>
        </div>

        {/* ── Token Harbor Compact Horizontal Model Marketplace Table ── */}
        <ModelsTable
          initialModels={models}
          initialProviders={providers}
          initialCurrency={currency}
          initialCategory={category}
          initialQuery={q}
          usdToInrRate={usdToInrRate}
        />
      </div>
    </PublicShell>
  );
}
