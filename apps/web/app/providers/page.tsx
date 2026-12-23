import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, ServerOff } from "lucide-react";
import { PageHeader, PublicShell } from "@/components/PublicShell";
import { Badge, EmptyState } from "@/components/ui";
import { fetchJson, unwrapProviders, DEFAULT_PROVIDERS, type ProvidersApiResponse } from "@/lib/server-api";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Supported AI Providers — OpenAI, Anthropic, DeepSeek, Moonshot & More",
  description:
    "ProRouter routes across top AI providers including DeepSeek, Anthropic, OpenAI, Moonshot, Mistral, and Google with real-time health checks, multi-region routing, and automatic fallback.",
  path: "/providers",
  keywords: [
    "AI providers",
    "DeepSeek provider",
    "OpenAI upstream",
    "Anthropic API provider",
    "Moonshot AI",
    "Mistral AI",
    "AI router providers",
    "automatic LLM fallback",
  ],
  openGraphTitle: "Supported AI Providers — OpenAI, Anthropic, DeepSeek & More | ProRouter",
});

const statusTone: Record<string, "good" | "warn" | "bad" | "neutral"> = {
  active: "good",
  degraded: "warn",
  disabled: "bad",
};

function formatRetentionLabel(policy?: string | null): string {
  if (!policy || policy === "unknown") return "Retention: Unknown";
  return `Retention: ${policy.replace(/_/g, " ")}`;
}

export default async function ProvidersPage() {
  const providersRes = await fetchJson<ProvidersApiResponse>("/providers");
  const liveProviders = unwrapProviders(providersRes);
  const providers = (liveProviders.length > 0 ? liveProviders : DEFAULT_PROVIDERS).filter(
    (p) => p.status !== "disabled"
  );

  return (
    <PublicShell>
      <PageHeader
        eyebrow="Providers"
        title="Inference Provider Directory"
        subtitle="Verified upstream routes, regional availability, and documented data retention policies."
        actions={
          <Link
            href="/status"
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-panel px-3 py-1.5 text-xs font-medium text-fg hover:bg-panel2 transition-colors"
          >
            Live status
            <ArrowRight className="size-3.5 text-mut" />
          </Link>
        }
      />

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        {providers.length === 0 ? (
          <EmptyState icon={<ServerOff className="size-6" strokeWidth={1.75} />} title="No active providers published yet." />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {providers.map((p, idx) => (
              <div key={p.slug} className="flex flex-col rounded-xl border border-line bg-panel p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate text-[15px] font-semibold text-fg">ProRouter Route #{idx + 1}</h2>
                    <div className="mt-1 font-mono text-[11.5px] text-mut2">pro-router-route-{idx + 1}</div>
                  </div>
                  <Badge tone={statusTone[p.status] ?? "neutral"}>{p.status}</Badge>
                </div>

                <p className="mt-3 flex-1 text-[13px] leading-relaxed text-mut">Managed ProRouter inference route supporting unified OpenAI and Anthropic API requests.</p>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  <Badge tone="neutral">{p.region || "Region: Standard"}</Badge>
                  <Badge tone="neutral">
                    <span className="font-mono tabular-nums">{p.modelCount}</span> model{p.modelCount === 1 ? "" : "s"}
                  </Badge>
                  <Badge tone="neutral">{formatRetentionLabel(p.retentionPolicy)}</Badge>
                </div>

                {p.supportedCapabilities?.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {p.supportedCapabilities.map((c) => (
                      <span key={c} className="rounded-md border border-line bg-panel2 px-1.5 py-0.5 font-mono text-[10.5px] text-mut">
                        {c}
                      </span>
                    ))}
                  </div>
                )}

                <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-3 text-[12.5px]">
                  <span className="text-mut2 text-xs">Managed via gateway key</span>
                  <Link
                    href="/models"
                    className="group inline-flex cursor-pointer items-center gap-1.5 font-medium text-accent transition-colors duration-150 hover:text-accent2"
                  >
                    View models
                    <ArrowRight className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5" strokeWidth={1.75} aria-hidden="true" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-8 rounded-xl border border-line bg-panel2 p-6">
          <h2 className="text-sm font-semibold text-fg">Automatic Failover &amp; Data Privacy</h2>
          <p className="mt-2 max-w-3xl text-[13.5px] leading-relaxed text-mut">
            Models with multiple active routes automatically fail over to the next healthy provider when an upstream returns a transient error or times out.
            Data retention reflects each provider&apos;s published API terms; providers without a verified zero-retention guarantee are explicitly labeled as unknown.
          </p>
          <Link
            href="/status"
            className="mt-4 inline-flex h-9 cursor-pointer items-center rounded-lg border border-line bg-panel px-4 text-[13px] font-medium text-fg transition-colors duration-150 hover:bg-panel2"
          >
            Check live provider health
          </Link>
        </div>
      </div>
    </PublicShell>
  );
}
