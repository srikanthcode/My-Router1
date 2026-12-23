import type { Metadata } from "next";
import { PageHeader, PublicShell } from "@/components/PublicShell";
import { CompareClient } from "./CompareClient";
import {
  DEFAULT_PROVIDERS,
  fetchJson,
  getFilteredDefaultModels,
  unwrapProviders,
  type ModelSummary,
  type PlansApiResponse,
  type ProvidersApiResponse,
} from "@/lib/server-api";
import { DEFAULT_USD_TO_INR_RATE } from "@/lib/pricing-engine";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: "Compare AI Models — Pricing, Context Window & Capabilities",
  description:
    "Side-by-side comparison of AI models on ProRouter. Compare per-million token input and output pricing in INR and USD, context limits, reasoning, vision, and tool calling.",
  path: "/compare",
  keywords: [
    "compare AI models",
    "LLM pricing comparison",
    "DeepSeek vs Qwen",
    "Claude vs GPT pricing",
    "INR AI token cost comparison",
  ],
});

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function CompareModelsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const modelsParam = Array.isArray(sp.models) ? sp.models[0] : sp.models;
  const initialSlugs = modelsParam
    ? modelsParam
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 4)
    : ["deepseek-v4.1-flash", "qwen3.8-27b", "gpt-oss-20b"];

  const [modelsRes, providersRes, plansRes] = await Promise.all([
    fetchJson<{ items: ModelSummary[] }>("/models?limit=300"),
    fetchJson<ProvidersApiResponse>("/providers"),
    fetchJson<PlansApiResponse>("/plans"),
  ]);

  const rawModels =
    modelsRes?.items && modelsRes.items.length > 0
      ? modelsRes.items
      : getFilteredDefaultModels({ sort: "popularity" });
  const seen = new Set<string>();
  const models = rawModels.filter((m) => {
    if (seen.has(m.slug)) return false;
    seen.add(m.slug);
    return true;
  });

  const liveProviders = unwrapProviders(providersRes);
  const providers = liveProviders.length > 0 ? liveProviders : DEFAULT_PROVIDERS;
  const usdToInrRate = plansRes?.config?.usdToInrRate ?? DEFAULT_USD_TO_INR_RATE;
  const freeSlugs = plansRes?.config?.freeEligibleModels ?? ["deepseek-v4.1-flash", "qwen3.8-27b"];

  return (
    <PublicShell>
      <PageHeader
        eyebrow="Comparison"
        title="Compare AI Models Side by Side"
        subtitle="Evaluate verified token pricing in INR and USD, context windows, output limits, and supported API capabilities across up to four models."
      />
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <CompareClient
          models={models}
          initialSlugs={initialSlugs}
          usdToInrRate={usdToInrRate}
          freeSlugs={freeSlugs}
          providerCount={providers.length}
        />
      </div>
    </PublicShell>
  );
}
