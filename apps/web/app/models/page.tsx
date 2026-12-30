import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, GitCompare, ShieldCheck } from "lucide-react";
import { PageHeader, PublicShell } from "@/components/PublicShell";
import { ModelsTable } from "@/components/ModelsTable";
import {
  compactNumber,
  DEFAULT_MODELS,
  fetchJson,
  getFilteredDefaultModels,
  unwrapProviders,
  DEFAULT_PROVIDERS,
  type ModelSummary,
  type PlansApiResponse,
  type ProvidersApiResponse,
} from "@/lib/server-api";
import { DEFAULT_USD_TO_INR_RATE } from "@/lib/pricing-engine";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = buildPageMetadata({
  title: "AI Model Directory — Frontier AI Models & LLMs",
  description:
    "Explore curated frontier AI models including DeepSeek V4.1 Flash, Qwen3.8-27B, Claude 3.7 Sonnet, Gemini Pro, and OpenAI. Compare real-time token pricing in INR and USD with India localized developer rates.",
  path: "/models",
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
  openGraphTitle: "AI Model Directory — Frontier AI Models & APIs | ProRouter",
});

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function one(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export default async function ModelsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const q = one(sp.q) ?? "";
  const provider = one(sp.provider) ?? "";
  const developer = one(sp.developer) ?? "";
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
  params.set("limit", "2500");

  const [modelsRes, providersRes, plansRes] = await Promise.all([
    fetchJson<{ items: ModelSummary[]; total: number }>(`/models?${params.toString()}`),
    fetchJson<ProvidersApiResponse>("/providers"),
    fetchJson<PlansApiResponse>("/plans"),
  ]);

  const rawModels = getFilteredDefaultModels({ q, provider, free, category, sort });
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
      <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8 space-y-4">
        {/* Compact utility header — keeps first model rows high above the fold */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-line pb-4">
          <div className="min-w-0">
            <div className="flex items-baseline gap-2.5">
              <h1 className="text-[28px] font-semibold tracking-tight text-fg leading-tight">
                Models
              </h1>
              <span className="font-mono text-[13px] font-medium tabular-nums text-mut2">
                {models.length}
              </span>
            </div>
            <p className="mt-0.5 text-[14px] text-mut">
              Compare verified context windows, capabilities, and per-million token pricing in INR and USD.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              href="/free-ai-models"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-panel px-3 text-[13px] font-medium text-good hover:bg-hover transition-colors whitespace-nowrap"
            >
              <ShieldCheck className="size-3.5" />
              <span>Free &amp; Offers</span>
            </Link>
            <Link
              href="/compare"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-panel px-3 text-[13px] font-medium text-fg hover:bg-hover transition-colors whitespace-nowrap"
            >
              <GitCompare className="size-3.5 text-mut" />
              <span>Compare</span>
            </Link>
            <Link
              href="/pricing-calculator"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-panel px-3 text-[13px] font-medium text-fg hover:bg-hover transition-colors whitespace-nowrap"
            >
              <span>Calculator</span>
            </Link>
          </div>
        </div>

        <ModelsTable
          initialModels={models}
          initialProviders={providers}
          initialCurrency={currency}
          initialCategory={category}
          initialDeveloper={developer}
          initialQuery={q}
          usdToInrRate={usdToInrRate}
          freeEligibleSlugs={freeDetails.map((m) => m.slug)}
        />
      </div>
    </PublicShell>
  );
}
