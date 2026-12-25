import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, ServerOff } from "lucide-react";
import { PageHeader, PublicShell } from "@/components/PublicShell";
import { EmptyState } from "@/components/ui";
import { compactNumber, DEFAULT_MODELS, fetchJson, type ModelSummary } from "@/lib/server-api";
import { getDeveloperBrand, type DeveloperBrand } from "@/lib/developer-brand";
import { buildPageMetadata } from "@/lib/seo";
import { cx } from "@/lib/api";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = buildPageMetadata({
  title: "AI Model Providers — DeepSeek, Anthropic, OpenAI, Moonshot, MiniMax & NVIDIA",
  description:
    "Browse available AI model families on ProRouter including DeepSeek, Moonshot (Kimi), MiniMax, NVIDIA, Anthropic, OpenAI, Google, Qwen, and Z.ai with live model counts.",
  path: "/providers",
  keywords: [
    "AI model providers",
    "DeepSeek models",
    "Moonshot Kimi models",
    "MiniMax models",
    "NVIDIA Nemotron models",
    "Qwen models",
    "Anthropic Claude API",
    "OpenAI API",
  ],
  openGraphTitle: "AI Model Providers & Model Counts | ProRouter",
});

interface DeveloperGroup {
  brand: DeveloperBrand;
  models: ModelSummary[];
  maxContext: number;
  capabilities: string[];
}

export default async function ProvidersPage() {
  const modelsRes = await fetchJson<{ items: ModelSummary[] }>("/models?limit=600&sort=popularity");
  const rawModels = modelsRes?.items && modelsRes.items.length > 0 ? modelsRes.items : DEFAULT_MODELS;

  const seenSlugs = new Set<string>();
  const uniqueModels = rawModels.filter((m) => {
    if (seenSlugs.has(m.slug)) return false;
    seenSlugs.add(m.slug);
    return true;
  });

  const groupMap = new Map<string, DeveloperGroup>();
  for (const m of uniqueModels) {
    const brand = getDeveloperBrand(m);
    const existing = groupMap.get(brand.label) ?? {
      brand,
      models: [],
      maxContext: 0,
      capabilities: [],
    };
    existing.models.push(m);
    if ((m.contextWindow || 0) > existing.maxContext) {
      existing.maxContext = m.contextWindow || 0;
    }
    const caps = new Set(existing.capabilities);
    if (m.capabilities?.reasoning) caps.add("Reasoning");
    if (m.capabilities?.toolCalls) caps.add("Tools");
    if (m.capabilities?.vision) caps.add("Vision");
    if (m.capabilities?.streaming) caps.add("Streaming");
    existing.capabilities = Array.from(caps);
    groupMap.set(brand.label, existing);
  }

  const groups = Array.from(groupMap.values()).sort((a, b) => {
    if (b.models.length !== a.models.length) return b.models.length - a.models.length;
    return a.brand.label.localeCompare(b.brand.label);
  });

  return (
    <PublicShell>
      <PageHeader
        eyebrow="Providers"
        title="Model Providers"
        subtitle={`Explore ${uniqueModels.length} active AI models grouped by developer across ${groups.length} model families.`}
        actions={
          <Link
            href="/models"
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-panel px-3 py-1.5 text-xs font-medium text-fg hover:bg-panel2 transition-colors"
          >
            All {uniqueModels.length} models
            <ArrowRight className="size-3.5 text-mut" />
          </Link>
        }
      />

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        {groups.length === 0 ? (
          <EmptyState icon={<ServerOff className="size-6" strokeWidth={1.75} />} title="No model providers available yet." />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {groups.map(({ brand, models, maxContext, capabilities }) => (
              <div key={brand.label} className="flex flex-col rounded-xl border border-line bg-panel p-5 transition-colors hover:border-line2">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={cx(
                        "inline-flex size-9 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-bold",
                        brand.badgeClass,
                      )}
                      aria-hidden="true"
                    >
                      {brand.short}
                    </span>
                    <div className="min-w-0">
                      <h2 className="truncate text-[15.5px] font-semibold text-fg">{brand.label}</h2>
                      <div className="mt-0.5 font-mono text-[11.5px] tabular-nums text-accent font-medium">
                        {models.length} model{models.length === 1 ? "" : "s"} available
                      </div>
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded border border-good/30 bg-good/10 px-2 py-0.5 font-mono text-[10.5px] font-medium text-good">
                    <span className="size-1.5 rounded-full bg-good" aria-hidden="true" />
                    Active
                  </span>
                </div>

                <p className="mt-3 text-[13px] leading-relaxed text-mut">{brand.summary}</p>

                <div className="mt-3.5 flex flex-wrap gap-1.5">
                  {maxContext > 0 && (
                    <span className="rounded border border-line bg-ink2 px-2 py-0.5 font-mono text-[11px] text-fg">
                      Up to {compactNumber(maxContext)} ctx
                    </span>
                  )}
                  {capabilities.slice(0, 3).map((cap) => (
                    <span key={cap} className="rounded border border-line bg-ink2 px-2 py-0.5 font-mono text-[11px] text-mut">
                      {cap}
                    </span>
                  ))}
                </div>

                <div className="mt-4 flex-1 border-t border-line pt-3">
                  <div className="mb-1.5 font-mono text-[10.5px] uppercase tracking-wider text-mut2">
                    Available models
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {models.slice(0, 4).map((m) => (
                      <Link
                        key={m.slug}
                        href={`/models/${m.slug}`}
                        className="rounded border border-line bg-ink2/70 px-2 py-0.5 font-mono text-[11px] text-fg hover:border-accent/50 hover:text-accent transition-colors"
                      >
                        {m.name}
                      </Link>
                    ))}
                    {models.length > 4 && (
                      <span className="px-1.5 py-0.5 font-mono text-[11px] text-mut2">
                        +{models.length - 4} more
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-3 text-[12.5px]">
                  <span className="text-xs text-mut2">Unified OpenAI API</span>
                  <Link
                    href={`/models?developer=${encodeURIComponent(brand.label)}`}
                    className="group inline-flex cursor-pointer items-center gap-1.5 font-medium text-accent transition-colors duration-150 hover:text-accent2"
                  >
                    View all {models.length} model{models.length === 1 ? "" : "s"}
                    <ArrowRight className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5" strokeWidth={1.75} aria-hidden="true" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </PublicShell>
  );
}
