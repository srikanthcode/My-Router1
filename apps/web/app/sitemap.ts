import type { MetadataRoute } from "next";
import { ALTERNATIVE_PROVIDERS } from "@/lib/alternatives-data";
import { DEFAULT_MODELS, fetchJson, type ModelSummary } from "@/lib/server-api";
import { MODEL_PROFILES_500 } from "@/lib/model-profiles-data";
import { isPreviewDeployment, SITE_URL } from "@/lib/seo";

export const revalidate = 3600;

const STATIC_RELEASE_DATE = "2026-12-28T00:00:00.000Z";

function safeLastModified(raw?: string | null): string {
  if (!raw) return STATIC_RELEASE_DATE;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? STATIC_RELEASE_DATE : d.toISOString();
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (isPreviewDeployment()) {
    return [];
  }

  const coreRoutes: MetadataRoute.Sitemap = [
    { url: SITE_URL, lastModified: STATIC_RELEASE_DATE, changeFrequency: "daily", priority: 1.0 },
    { url: `${SITE_URL}/models`, lastModified: STATIC_RELEASE_DATE, changeFrequency: "daily", priority: 0.95 },
    { url: `${SITE_URL}/compare`, lastModified: STATIC_RELEASE_DATE, changeFrequency: "weekly", priority: 0.85 },
    { url: `${SITE_URL}/pricing`, lastModified: STATIC_RELEASE_DATE, changeFrequency: "weekly", priority: 0.9 },
    { url: `${SITE_URL}/pricing-calculator`, lastModified: STATIC_RELEASE_DATE, changeFrequency: "weekly", priority: 0.8 },
    { url: `${SITE_URL}/free-ai-models`, lastModified: STATIC_RELEASE_DATE, changeFrequency: "weekly", priority: 0.85 },
    { url: `${SITE_URL}/free-ai-router`, lastModified: STATIC_RELEASE_DATE, changeFrequency: "weekly", priority: 0.9 },
    { url: `${SITE_URL}/alternatives`, lastModified: STATIC_RELEASE_DATE, changeFrequency: "weekly", priority: 0.9 },
    { url: `${SITE_URL}/ai-gateways`, lastModified: STATIC_RELEASE_DATE, changeFrequency: "weekly", priority: 0.9 },
    { url: `${SITE_URL}/llm-gateways`, lastModified: STATIC_RELEASE_DATE, changeFrequency: "weekly", priority: 0.85 },
    { url: `${SITE_URL}/multi-model-api`, lastModified: STATIC_RELEASE_DATE, changeFrequency: "weekly", priority: 0.85 },
    { url: `${SITE_URL}/unified-ai-api`, lastModified: STATIC_RELEASE_DATE, changeFrequency: "weekly", priority: 0.85 },
    { url: `${SITE_URL}/openai-compatible-api`, lastModified: STATIC_RELEASE_DATE, changeFrequency: "weekly", priority: 0.85 },
    { url: `${SITE_URL}/ai-gateway-for-developers`, lastModified: STATIC_RELEASE_DATE, changeFrequency: "weekly", priority: 0.85 },
    { url: `${SITE_URL}/ai-gateway-for-coding-agents`, lastModified: STATIC_RELEASE_DATE, changeFrequency: "weekly", priority: 0.85 },
    { url: `${SITE_URL}/docs/migration/openrouter`, lastModified: STATIC_RELEASE_DATE, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/ai-api-india`, lastModified: STATIC_RELEASE_DATE, changeFrequency: "weekly", priority: 0.9 },
    { url: `${SITE_URL}/coding-models`, lastModified: STATIC_RELEASE_DATE, changeFrequency: "weekly", priority: 0.85 },
    { url: `${SITE_URL}/compare/openrouter`, lastModified: STATIC_RELEASE_DATE, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/integrations/opencode`, lastModified: STATIC_RELEASE_DATE, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/model-benchmarks`, lastModified: STATIC_RELEASE_DATE, changeFrequency: "weekly", priority: 0.8 },
    { url: `${SITE_URL}/chat`, lastModified: STATIC_RELEASE_DATE, changeFrequency: "daily", priority: 0.85 },
    { url: `${SITE_URL}/providers`, lastModified: STATIC_RELEASE_DATE, changeFrequency: "weekly", priority: 0.85 },
    { url: `${SITE_URL}/rankings`, lastModified: STATIC_RELEASE_DATE, changeFrequency: "daily", priority: 0.8 },
    { url: `${SITE_URL}/docs`, lastModified: STATIC_RELEASE_DATE, changeFrequency: "weekly", priority: 0.85 },
    { url: `${SITE_URL}/about`, lastModified: STATIC_RELEASE_DATE, changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}/contact`, lastModified: STATIC_RELEASE_DATE, changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}/status`, lastModified: STATIC_RELEASE_DATE, changeFrequency: "hourly", priority: 0.7 },
    { url: `${SITE_URL}/changelog`, lastModified: STATIC_RELEASE_DATE, changeFrequency: "weekly", priority: 0.6 },
    { url: `${SITE_URL}/terms`, lastModified: STATIC_RELEASE_DATE, changeFrequency: "monthly", priority: 0.3 },
    { url: `${SITE_URL}/privacy`, lastModified: STATIC_RELEASE_DATE, changeFrequency: "monthly", priority: 0.3 },
    { url: `${SITE_URL}/security`, lastModified: STATIC_RELEASE_DATE, changeFrequency: "monthly", priority: 0.3 },
    { url: `${SITE_URL}/refund`, lastModified: STATIC_RELEASE_DATE, changeFrequency: "monthly", priority: 0.3 },
  ];

  const liveRes = await fetchJson<{ items?: Array<ModelSummary & { updatedAt?: string }> }>("/models?limit=2500");
  const liveModels = Array.isArray(liveRes?.items) ? liveRes.items : [];

  const slugMap = new Map<string, string>();
  const addSlug = (slug: string | undefined, updatedAt?: string | null) => {
    if (!slug) return;
    const clean = slug.trim();
    if (!clean || clean.includes("/") || clean.includes("?") || clean.includes("#")) return;
    if (!slugMap.has(clean)) {
      slugMap.set(clean, safeLastModified(updatedAt));
    }
  };

  for (const m of liveModels) {
    if (m.status && m.status !== "active" && m.status !== "production") continue;
    addSlug(m.slug, m.updatedAt);
  }
  if (liveModels.length === 0) {
    for (const m of DEFAULT_MODELS) {
      addSlug(m.slug);
    }
    for (const m of MODEL_PROFILES_500) {
      addSlug(m.canonicalModelId || m.slug);
    }
  }

  const modelRoutes: MetadataRoute.Sitemap = Array.from(slugMap.entries()).map(([slug, lastModified]) => ({
    url: `${SITE_URL}/models/${encodeURIComponent(slug)}`,
    lastModified,
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  const alternativeRoutes: MetadataRoute.Sitemap = ALTERNATIVE_PROVIDERS.map((p) => ({
    url: `${SITE_URL}/alternatives/${p.slug}`,
    lastModified: STATIC_RELEASE_DATE,
    changeFrequency: "weekly",
    priority: p.popular ? 0.85 : 0.75,
  }));

  return [...coreRoutes, ...alternativeRoutes, ...modelRoutes];
}
