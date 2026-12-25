import Link from "next/link";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { ArrowLeft, Check, GitCompare, Minus, Route } from "lucide-react";
import { PublicShell } from "@/components/PublicShell";
import { ModelPassAction } from "@/components/ModelPassAction";
import { Badge, Breadcrumbs, CopyButton, EmptyState } from "@/components/ui";
import { compactNumber, DEFAULT_MODELS, fetchJson, formatPerMillion, getDefaultModelDetail, type ModelSummary, type PlansApiResponse } from "@/lib/server-api";
import { DEFAULT_USD_TO_INR_RATE } from "@/lib/pricing-engine";
import { buildPageMetadata, NOINDEX_ROBOTS, SITE_URL } from "@/lib/seo";

interface RawProfileShape {
  id?: string;
  canonicalModelId?: string;
  name?: string;
  provider?: string;
  description?: string;
  status?: string;
  contextWindow?: number;
  maxOutputTokens?: number;
  isFree?: boolean;
  customerPricingUsd?: { inputPerMillion?: number; outputPerMillion?: number; cachedInputPerMillion?: number };
  capabilities?: Record<string, unknown>;
  routingPolicy?: { primaryBackend?: string; secondaryBackend?: string; finalFallback?: string };
  rank?: number;
  popularity?: number;
  rating?: number;
}

function normalizeModelDetailResponse(raw: unknown, usdToInrRate: number): ModelDetail | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;

  if (obj.model && typeof obj.model === "object") {
    const m = obj.model as Partial<ModelSummary>;
    const caps = (m.capabilities ?? {}) as Partial<ModelSummary["capabilities"]>;
    const pricing = (m.pricing ?? {}) as Partial<ModelSummary["pricing"]>;
    const safeModel: ModelSummary = {
      id: String(m.id ?? m.slug ?? ""),
      slug: String(m.slug ?? m.id ?? ""),
      name: String(m.name ?? m.slug ?? "AI Model"),
      description: String(m.description ?? ""),
      providerName: String(m.providerName ?? "ProRouter"),
      providerSlug: String(m.providerSlug ?? "prorouter"),
      type: String(m.type ?? "chat"),
      status: String(m.status ?? "active"),
      isFree: Boolean(m.isFree),
      pricing: {
        inputPerMillion: Number(pricing.inputPerMillion ?? 0),
        outputPerMillion: Number(pricing.outputPerMillion ?? 0),
        cachedInputPerMillion: pricing.cachedInputPerMillion !== undefined ? Number(pricing.cachedInputPerMillion) : undefined,
        currency: "INR",
      },
      customerPricingUsd: m.customerPricingUsd,
      capabilities: {
        modalities: Array.isArray(caps.modalities) && caps.modalities.length > 0 ? caps.modalities : ["text"],
        streaming: Boolean(caps.streaming ?? true),
        toolCalls: Boolean(caps.toolCalls ?? false),
        structuredOutputs: Boolean(caps.structuredOutputs ?? false),
        reasoning: Boolean(caps.reasoning ?? false),
        vision: Boolean(caps.vision ?? false),
        imageGeneration: Boolean(caps.imageGeneration ?? false),
        audio: Boolean(caps.audio ?? false),
        jsonMode: Boolean(caps.jsonMode ?? true),
      },
      contextWindow: Number(m.contextWindow ?? 128000),
      maxOutputTokens: Number(m.maxOutputTokens ?? 8192),
      rank: m.rank ?? null,
      popularity: Number(m.popularity ?? 0),
      rating: m.rating ?? null,
      latencyMs: m.latencyMs ?? null,
      available: Boolean(m.available ?? true),
    };
    const rawRoutes = Array.isArray(obj.routes) ? obj.routes : [];
    const routes = rawRoutes.map((r: any, idx: number) => ({
      providerSlug: String(r?.providerSlug ?? "prorouter"),
      providerName: String(r?.providerName ?? r?.providerSlug ?? "Provider"),
      providerModelId: String(r?.providerModelId ?? safeModel.slug),
      priority: Number(r?.priority ?? idx + 1),
      status: String(r?.status ?? "active"),
      healthy: Boolean(r?.healthy ?? true),
    }));
    const rawLimits = obj.limits as ModelDetail["limits"] | null | undefined;
    return { model: safeModel, limits: rawLimits ?? null, routes };
  }

  // Fallback: handle flat ModelProfile returned by /models/:slug when ModelCatalogService matches directly
  const p = raw as RawProfileShape;
  if (!p.id && !p.canonicalModelId) return null;
  const slug = String(p.canonicalModelId || p.id);
  const paisePerUsd = Math.max(100, usdToInrRate * 100);
  const caps = p.capabilities ?? {};
  const isSup = (k: string) => caps[k] === "supported" || caps[k] === true;
  const inputUsd = Number(p.customerPricingUsd?.inputPerMillion ?? 0);
  const outputUsd = Number(p.customerPricingUsd?.outputPerMillion ?? 0);
  const cachedUsd = p.customerPricingUsd?.cachedInputPerMillion;
  const providerSlug = String(p.provider ?? "prorouter-gateway");
  const providerName = providerSlug.charAt(0).toUpperCase() + providerSlug.slice(1);

  const safeModel: ModelSummary = {
    id: String(p.id ?? slug),
    slug,
    name: String(p.name ?? slug),
    description: String(p.description ?? `${p.name ?? slug} unified API on ProRouter.`),
    providerName,
    providerSlug,
    type: "chat",
    status: p.status === "production" ? "active" : String(p.status ?? "active"),
    isFree: Boolean(p.isFree),
    pricing: {
      inputPerMillion: Math.round(inputUsd * paisePerUsd),
      outputPerMillion: Math.round(outputUsd * paisePerUsd),
      cachedInputPerMillion: cachedUsd !== undefined ? Math.round(Number(cachedUsd) * paisePerUsd) : undefined,
      currency: "INR",
    },
    customerPricingUsd: p.customerPricingUsd ? {
      inputPerMillion: inputUsd,
      outputPerMillion: outputUsd,
      cachedInputPerMillion: cachedUsd !== undefined ? Number(cachedUsd) : undefined,
    } : undefined,
    capabilities: {
      modalities: isSup("vision") ? ["text", "image"] : ["text"],
      streaming: caps.streaming !== "unsupported",
      toolCalls: isSup("tool_calling") || isSup("function_calling"),
      structuredOutputs: isSup("json_structured"),
      reasoning: isSup("reasoning"),
      vision: isSup("vision"),
      imageGeneration: false,
      audio: false,
      jsonMode: caps.json_structured !== "unsupported",
    },
    contextWindow: Number(p.contextWindow ?? 128000),
    maxOutputTokens: Number(p.maxOutputTokens ?? 16384),
    rank: p.rank ?? null,
    popularity: Number(p.popularity ?? 0),
    rating: p.rating ?? null,
    latencyMs: null,
    available: true,
  };

  const routes: ModelDetail["routes"] = [];
  if (p.routingPolicy?.primaryBackend) {
    const prov = p.routingPolicy.primaryBackend.split("/")[0] || providerSlug;
    routes.push({ providerSlug: prov, providerName: prov, providerModelId: p.routingPolicy.primaryBackend, priority: 1, status: "active", healthy: true });
  }
  if (p.routingPolicy?.secondaryBackend) {
    const prov = p.routingPolicy.secondaryBackend.split("/")[0] || "openrouter";
    routes.push({ providerSlug: prov, providerName: prov, providerModelId: p.routingPolicy.secondaryBackend, priority: 2, status: "active", healthy: true });
  }
  if (p.routingPolicy?.finalFallback) {
    const prov = p.routingPolicy.finalFallback.split("/")[0] || "prorouter-gateway";
    routes.push({ providerSlug: prov, providerName: prov, providerModelId: p.routingPolicy.finalFallback, priority: 3, status: "active", healthy: true });
  }

  return { model: safeModel, limits: null, routes };
}

const MODEL_SLUG_REDIRECTS: Record<string, string> = {
  "claude-sonnet": "claude-3.5-sonnet",
  "claude-opus": "claude-opus-5",
  "grok": "grok-2",
};

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const canonicalTarget = MODEL_SLUG_REDIRECTS[slug.toLowerCase()];
  const resolvedSlug = canonicalTarget ?? slug;
  const raw = await fetchJson<unknown>(`/models/${encodeURIComponent(resolvedSlug)}`);
  const detail = normalizeModelDetailResponse(raw, DEFAULT_USD_TO_INR_RATE) || getDefaultModelDetail(resolvedSlug);
  if (!detail) {
    return {
      title: "Model Not Found",
      robots: NOINDEX_ROBOTS,
    };
  }

  const m = detail.model;
  const isLaunchModel = m.slug === "deepseek-v4.1-flash-1214-free";
  const isDailyFreeModel = m.slug === "deepseek-v4.1-flash" || m.slug === "qwen3.8-27b";
  const title = isLaunchModel
    ? `${m.name} API — 1M Context & ₹1 Monthly Launch Offer`
    : isDailyFreeModel
      ? `${m.name} Free API — 1M Daily Tokens & INR Pricing`
      : `${m.name} API — Low Latency Inference & INR/USD Pricing`;
  const description = isLaunchModel
    ? `Use ${m.name} on ProRouter with a 1M context window, native tool calling, reasoning, and streaming. Available in India via INR UPI for ₹1 this month.`
    : `Access ${m.name} via ProRouter using one unified OpenAI-compatible API key with INR UPI and USD billing. Context window: ${m.contextWindow.toLocaleString()} tokens, streaming, and automatic failover.`;

  return buildPageMetadata({
    title,
    description,
    path: `/models/${encodeURIComponent(m.slug)}`,
    keywords: [
      m.name,
      `${m.name} API`,
      `${m.name} pricing`,
      `${m.name} token cost`,
      `${m.name} inference`,
      "ProRouter",
      "AI model router",
      "LLM inference",
      "OpenAI compatible",
    ],
  });
}

export default async function ModelDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const canonicalTarget = MODEL_SLUG_REDIRECTS[slug.toLowerCase()];
  if (canonicalTarget && canonicalTarget !== slug) {
    permanentRedirect(`/models/${encodeURIComponent(canonicalTarget)}`);
  }
  const [rawDetail, plansRes] = await Promise.all([
    fetchJson<unknown>(`/models/${encodeURIComponent(slug)}`),
    fetchJson<PlansApiResponse>("/plans"),
  ]);
  const usdToInrRate = plansRes?.config?.usdToInrRate ?? DEFAULT_USD_TO_INR_RATE;
  const detail = normalizeModelDetailResponse(rawDetail, usdToInrRate) || getDefaultModelDetail(slug);
  if (!detail) notFound();

  const { model: m, limits, routes } = detail;
  const paisePerUsd = Math.max(100, usdToInrRate * 100);
  const apiBase = (process.env.PUBLIC_API_BASE_URL || "https://www.prorouter.in")
    .replace(/\/v1\/?$/i, "")
    .replace(/\/+$/, "");
  const inputUsd = m.customerPricingUsd?.inputPerMillion ?? (m.pricing.inputPerMillion / paisePerUsd);
  const outputUsd = m.customerPricingUsd?.outputPerMillion ?? (m.pricing.outputPerMillion / paisePerUsd);
  const cachedUsd = m.customerPricingUsd?.cachedInputPerMillion ?? (m.pricing.cachedInputPerMillion ? m.pricing.cachedInputPerMillion / paisePerUsd : undefined);
  const curl = `curl ${apiBase}/v1/chat/completions \\
  -H "Authorization: Bearer $PROROUTER_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${m.slug}",
    "messages": [{ "role": "user", "content": "Hello!" }]
  }'`;
  const sdkSnippet = `import OpenAI from "openai";

const client = new OpenAI({
  apiKey: process.env.PROROUTER_API_KEY,
  baseURL: "${apiBase}/v1",
});

const response = await client.chat.completions.create({
  model: "${m.slug}",
  messages: [{ role: "user", content: "Hello!" }],
});`;

  const capabilityRows: Array<[string, boolean | string]> = [
    ["Streaming", m.capabilities.streaming],
    ["Tool calls", m.capabilities.toolCalls],
    ["Structured outputs", m.capabilities.structuredOutputs],
    ["Reasoning", m.capabilities.reasoning],
    ["Vision", m.capabilities.vision],
    ["Image generation", m.capabilities.imageGeneration],
    ["Audio", m.capabilities.audio],
    ["JSON mode", m.capabilities.jsonMode],
  ];

  const keyFacts: Array<{ label: string; value: string; mono?: boolean }> = [
    { label: "Gateway", value: "ProRouter" },
    { label: "Context window", value: `${compactNumber(m.contextWindow)} tokens`, mono: true },
    { label: "Max output", value: `${compactNumber(m.maxOutputTokens)} tokens`, mono: true },
    { label: "Modalities", value: m.capabilities.modalities.join(", ") },
  ];

  const modelJsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: `${m.name} API`,
    applicationCategory: "DeveloperApplication",
    operatingSystem: "All",
    description: m.description,
    url: `https://www.prorouter.in/models/${m.slug}`,
    offers: {
      "@type": "Offer",
      price: m.slug === "deepseek-v4.1-flash-1214-free" ? "1.00" : m.isFree ? "0.00" : (m.pricing.inputPerMillion / 100).toFixed(2),
      priceCurrency: "INR",
      availability: "https://schema.org/InStock",
    },
    provider: {
      "@type": "Organization",
      name: "ProRouter",
      url: "https://www.prorouter.in",
    },
  };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Models", item: `${SITE_URL}/models` },
      { "@type": "ListItem", position: 3, name: m.name, item: `${SITE_URL}/models/${encodeURIComponent(m.slug)}` },
    ],
  };
  const relatedModels = DEFAULT_MODELS.filter((item) => item.slug !== m.slug).slice(0, 4);

  return (
    <PublicShell>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(modelJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "Models", href: "/models" },
              { label: m.name },
            ]}
          />
          <Link
            href="/models"
            className="group inline-flex cursor-pointer items-center gap-1.5 text-[13px] font-medium text-mut transition-colors duration-150 hover:text-fg"
          >
            <ArrowLeft className="size-3.5 transition-transform duration-150 group-hover:-translate-x-0.5" strokeWidth={1.75} aria-hidden="true" />
            All models
          </Link>
        </div>

        {/* Header */}
        <div className="mt-4 flex flex-col gap-4 border-b border-line pb-8 md:flex-row md:items-end md:justify-between">
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] uppercase tracking-wider text-accent">ProRouter</span>
              {m.isFree && <Badge tone="free">FREE TIER · 1M / DAY</Badge>}
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-fg sm:text-3xl">{m.name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <code className="rounded-md border border-line bg-panel2 px-2 py-0.5 font-mono text-[12.5px] text-fg">
                {m.canonicalModelId || m.slug}
              </code>
              <CopyButton value={m.canonicalModelId || m.slug} label="Copy model ID" />
            </div>
            <p className="mt-3 text-[14px] leading-relaxed text-mut">{m.description}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <ModelPassAction modelSlug={m.slug} modelName={m.name} />
            <Link
              href={`/compare?models=${encodeURIComponent(m.slug)}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-panel px-3.5 text-[13px] font-medium text-fg hover:bg-panel2 transition-colors"
            >
              <GitCompare className="size-3.5 text-mut" />
              Compare
            </Link>
            <Link
              href="/dashboard/keys"
              className="inline-flex h-9 items-center rounded-lg border border-line bg-panel px-3.5 text-[13px] font-medium text-fg hover:bg-panel2 transition-colors"
            >
              Get API Key
            </Link>
            <Link
              href={`/chat?model=${encodeURIComponent(m.slug)}`}
              className="inline-flex h-9 cursor-pointer items-center justify-center rounded-lg bg-accent px-4 text-[13px] font-medium text-accent-ink transition-colors duration-150 hover:bg-accent2"
            >
              Try in Playground
            </Link>
          </div>
        </div>

        {/* Pricing strip */}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-line bg-panel p-4">
            <div className="text-[12px] text-mut">Input / 1M tokens</div>
            <div className="mt-1 font-mono text-lg font-semibold">
              {m.isFree ? "FREE (Promo)" : formatPerMillion(m.pricing.inputPerMillion)}
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-mut2">
              {m.isFree ? `Spillover: $${inputUsd.toFixed(2)} USD` : `$${inputUsd.toFixed(2)} USD`}
            </div>
          </div>
          <div className="rounded-xl border border-line bg-panel p-4">
            <div className="text-[12px] text-mut">Output / 1M tokens</div>
            <div className="mt-1 font-mono text-lg font-semibold">
              {m.isFree ? "FREE (Promo)" : formatPerMillion(m.pricing.outputPerMillion)}
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-mut2">
              {m.isFree ? `Spillover: $${outputUsd.toFixed(2)} USD` : `$${outputUsd.toFixed(2)} USD`}
            </div>
          </div>
          <div className="rounded-xl border border-line bg-panel p-4">
            <div className="text-[12px] text-mut">Cached input / 1M</div>
            <div className="mt-1 font-mono text-lg font-semibold">
              {m.pricing.cachedInputPerMillion ? formatPerMillion(m.pricing.cachedInputPerMillion) : "—"}
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-mut2">
              {cachedUsd !== undefined ? `$${cachedUsd.toFixed(2)} USD` : "Standard rate"}
            </div>
          </div>
          <div className="rounded-xl border border-line bg-panel p-4">
            <div className="text-[12px] text-mut">Access &amp; Billing</div>
            <div className="mt-1 font-mono text-lg font-semibold text-good">{m.isFree ? "1M Free / Day" : "Pay-As-You-Go"}</div>
            <div className="mt-0.5 font-mono text-[11px] text-mut2">₹{usdToInrRate.toFixed(2)} INR = $1.00 USD</div>
          </div>
        </div>

        {/* Main specs */}
        <div className="mt-6 grid gap-6 md:grid-cols-3">
          {/* Key facts */}
          <div className="rounded-xl border border-line bg-panel p-5">
            <h2 className="text-sm font-semibold">Key facts</h2>
            <dl className="mt-4 divide-y divide-line text-[13px]">
              {keyFacts.map((f) => (
                <div key={f.label} className="flex items-center justify-between py-2.5 first:pt-0 last:pb-0">
                  <dt className="text-mut">{f.label}</dt>
                  <dd className={f.mono ? "font-mono tabular-nums text-fg" : "text-fg"}>{f.value}</dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Capabilities */}
          <div className="rounded-xl border border-line bg-panel p-5">
            <h2 className="text-sm font-semibold">Capabilities</h2>
            <ul className="mt-4 divide-y divide-line text-[13px]">
              {capabilityRows.map(([label, val]) => (
                <li key={label} className="flex items-center justify-between py-2 first:pt-0 last:pb-0">
                  <span className="text-mut">{label}</span>
                  {typeof val === "boolean" ? (
                    val ? (
                      <Check className="size-4 text-good" strokeWidth={2.5} aria-label="Supported" />
                    ) : (
                      <Minus className="size-4 text-mut2" aria-label="Not supported" />
                    )
                  ) : (
                    <span className="font-mono text-xs">{String(val)}</span>
                  )}
                </li>
              ))}
            </ul>
          </div>

          {/* Rate limits */}
          <div className="rounded-xl border border-line bg-panel p-5">
            <h2 className="text-sm font-semibold">Rate limits</h2>
            {limits ? (
              <dl className="mt-4 space-y-2 text-[13px]">
                <div className="flex items-center justify-between"><dt className="text-mut">Per minute</dt><dd className="font-mono tabular-nums">{limits.perMinute}</dd></div>
                <div className="flex items-center justify-between"><dt className="text-mut">Per hour</dt><dd className="font-mono tabular-nums">{limits.perHour}</dd></div>
                <div className="flex items-center justify-between"><dt className="text-mut">Per day</dt><dd className="font-mono tabular-nums">{limits.perDay}</dd></div>
                <div className="flex items-center justify-between"><dt className="text-mut">Concurrency</dt><dd className="font-mono tabular-nums">{limits.concurrency}</dd></div>
                <div className="flex items-center justify-between"><dt className="text-mut">Queue priority</dt><dd className="font-mono tabular-nums">{limits.queuePriority}</dd></div>
              </dl>
            ) : (
              <p className="mt-4 text-[13px] text-mut">No specific limits configured — your plan's default limits apply.</p>
            )}
          </div>
        </div>

        {/* Routing */}
        <div className="mt-6 rounded-xl border border-line bg-panel">
          <div className="border-b border-line px-5 py-3.5">
            <h2 className="text-sm font-semibold">Upstream routes</h2>
            <p className="mt-0.5 text-[12.5px] text-mut">Tried in priority order; the router fails over automatically when one degrades.</p>
          </div>
          {routes.length === 0 ? (
            <div className="p-5">
              <EmptyState icon={<Route className="size-6" strokeWidth={1.75} />} title="No upstream routes configured for this model yet." />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead className="text-[11px] uppercase tracking-wide text-mut2">
                  <tr className="border-b border-line">
                    <th scope="col" className="px-5 py-2.5 font-medium">Priority</th>
                    <th scope="col" className="px-3 py-2.5 font-medium">Gateway Route</th>
                    <th scope="col" className="px-3 py-2.5 font-medium">Route status</th>
                    <th scope="col" className="px-5 py-2.5 font-medium">Health</th>
                  </tr>
                </thead>
                <tbody>
                  {routes.map((r, i) => (
                    <tr key={`${r.providerSlug}-${i}`} className="border-b border-line/60 transition-colors duration-150 last:border-0 hover:bg-panel2/60">
                      <td className="whitespace-nowrap px-5 py-2.5 font-mono tabular-nums text-mut">{r.priority}</td>
                      <td className="px-3 py-2.5">ProRouter Route #{i + 1}</td>
                      <td className="px-3 py-2.5"><Badge tone={r.status === "active" ? "good" : "neutral"}>{r.status}</Badge></td>
                      <td className="px-5 py-2.5"><Badge tone={r.healthy ? "good" : "warn"}>{r.healthy ? "healthy" : "degraded"}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Usage */}
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-line bg-panel">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
              <h2 className="text-sm font-semibold">Call with cURL</h2>
              <CopyButton value={curl} label="Copy cURL" />
            </div>
            <pre className="overflow-x-auto px-5 py-4 font-mono text-[12.5px] leading-relaxed text-fg/90">{curl}</pre>
          </div>
          <div className="rounded-xl border border-line bg-panel">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
              <h2 className="text-sm font-semibold">Call with OpenAI SDK / Coding Agents</h2>
              <CopyButton value={sdkSnippet} label="Copy TypeScript" />
            </div>
            <pre className="overflow-x-auto px-5 py-4 font-mono text-[12.5px] leading-relaxed text-fg/90">{sdkSnippet}</pre>
          </div>
        </div>

        {/* Related Models & Docs (Internal Linking) */}
        <div className="mt-8 rounded-xl border border-line bg-panel p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Explore related models &amp; documentation</h2>
            <div className="flex flex-wrap gap-3 text-[12.5px] text-accent">
              <Link href="/models" className="hover:underline">All Models</Link>
              <Link href="/providers" className="hover:underline">Providers</Link>
              <Link href="/pricing" className="hover:underline">Pricing</Link>
              <Link href="/docs" className="hover:underline">API Docs</Link>
            </div>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {relatedModels.map((rm) => (
              <Link
                key={rm.slug}
                href={`/models/${encodeURIComponent(rm.slug)}`}
                className="rounded-lg border border-line bg-ink2/50 p-3 transition-colors hover:border-accent/40"
              >
                <div className="text-[13px] font-medium text-fg">{rm.name}</div>
                <div className="mt-0.5 font-mono text-[11px] text-mut2">{rm.slug}</div>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </PublicShell>
  );
}

interface ModelDetail {
  model: ModelSummary;
  limits: { perMinute: number; perHour: number; perDay: number; concurrency: number; queuePriority: number } | null;
  routes: Array<{ providerSlug: string; providerName: string; providerModelId: string; priority: number; status: string; healthy: boolean }>;
}
