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

  const allowedSlugs = new Set(DEFAULT_MODELS.map((m) => m.slug.toLowerCase()));
  const filteredApiModels = modelsRes?.items?.filter((m) => allowedSlugs.has(m.slug.toLowerCase())) ?? [];
  const defaultModels = getFilteredDefaultModels({ q, provider, free, category, sort });
  const rawModels = filteredApiModels.length > 0 ? [...defaultModels.filter((m) => m.slug.startsWith("prorouter/")), ...filteredApiModels] : defaultModels;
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
        eyebrow="Model Catalog"
        title="AI Models & API Pricing"
        subtitle="Compare verified capabilities, context windows, inference routes, and per-million token pricing in INR and USD."
        actions={
          <div className="flex items-center gap-2">
            <Link
              href="/compare"
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-panel px-3 py-1.5 text-xs font-medium text-fg hover:bg-panel2 transition-colors"
            >
              <GitCompare className="size-3.5 text-mut" />
              Compare models
            </Link>
            <Link
              href="/pricing-calculator"
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-panel px-3 py-1.5 text-xs font-medium text-fg hover:bg-panel2 transition-colors"
            >
              Cost calculator
            </Link>
          </div>
        }
      />

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-5">
        {/* Compact single entitlement strip derived from backend plan config */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-line bg-panel2 px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-mut">
            <span className="inline-flex items-center gap-1.5 font-medium text-fg">
              <ShieldCheck className="size-3.5 text-accent" />
              Free Tier: {compactNumber(dailyFreeAllowance)} tokens/day
            </span>
            <span className="text-line2">|</span>
            <span>
              Designated models ({freeDetails.length}): <strong className="font-medium text-fg">{freeModelNames}</strong>
            </span>
            <span className="text-line2 hidden md:inline">|</span>
            <span className="hidden md:inline">
              UPI / Razorpay from ₹1 · OpenAI &amp; Anthropic API compatible
            </span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <Link href="/free-ai-models" className="text-accent hover:underline font-medium">
              Free tier details
            </Link>
            <Link href="/pricing" className="inline-flex items-center gap-1 text-fg hover:text-accent font-medium">
              <span>Plans &amp; pricing</span>
              <ArrowRight className="size-3" />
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
