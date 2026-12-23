import type { Metadata } from "next";
import { PageHeader, PublicShell } from "@/components/PublicShell";
import { CalculatorClient } from "./CalculatorClient";
import { fetchJson, getFilteredDefaultModels, type ModelSummary, type PlansApiResponse } from "@/lib/server-api";
import { DEFAULT_USD_TO_INR_RATE } from "@/lib/pricing-engine";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: "AI API Token Cost Calculator — INR & USD Estimator",
  description:
    "Estimate monthly AI inference spend in INR and USD based on input tokens, output tokens, and model selection. Compare Pay-As-You-Go vs ProRouter subscription plans.",
  path: "/pricing-calculator",
  keywords: [
    "AI token cost calculator",
    "LLM pricing estimator INR",
    "DeepSeek API cost",
    "Qwen API cost",
    "AI subscription calculator",
  ],
});

export default async function PricingCalculatorPage() {
  const [modelsRes, plansRes] = await Promise.all([
    fetchJson<{ items: ModelSummary[] }>("/models?limit=300"),
    fetchJson<PlansApiResponse>("/plans"),
  ]);

  const models =
    modelsRes?.items && modelsRes.items.length > 0
      ? modelsRes.items
      : getFilteredDefaultModels({ sort: "popularity" });
  const usdToInrRate = plansRes?.config?.usdToInrRate ?? DEFAULT_USD_TO_INR_RATE;
  const freeSlugs = plansRes?.config?.freeEligibleModels ?? ["deepseek-v4.1-flash", "qwen3.8-27b"];

  return (
    <PublicShell>
      <PageHeader
        eyebrow="Estimator"
        title="AI API Token Cost Calculator"
        subtitle="Estimate monthly inference spend across input and output volumes in INR and USD using verified catalog rates."
      />
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <CalculatorClient models={models} usdToInrRate={usdToInrRate} freeSlugs={freeSlugs} />
      </div>
    </PublicShell>
  );
}
