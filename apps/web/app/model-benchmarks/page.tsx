import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, Check, Minus } from "lucide-react";
import { PageHeader, PublicShell } from "@/components/PublicShell";
import { Badge } from "@/components/ui";
import { compactNumber, fetchJson, getFilteredDefaultModels, type ModelSummary } from "@/lib/server-api";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: "Model Specifications & Capability Matrix — ProRouter",
  description:
    "Verified capabilities, context windows, output token limits, and live testing links across ProRouter models. No fabricated synthetic benchmark claims.",
  path: "/model-benchmarks",
  keywords: [
    "AI model capabilities",
    "LLM context windows",
    "tool calling models",
    "reasoning AI models",
    "ProRouter model specs",
  ],
});

export default async function ModelBenchmarksPage() {
  const res = await fetchJson<{ items: ModelSummary[] }>("/models?limit=100");
  const models =
    res?.items && res.items.length > 0
      ? res.items
      : getFilteredDefaultModels({ sort: "popularity" });

  return (
    <PublicShell>
      <PageHeader
        eyebrow="Specifications"
        title="Verified Model Capabilities & Limits"
        subtitle="Factual context windows, max output limits, and route-supported features. Synthetic third-party benchmark scores are intentionally omitted unless independently verified."
        actions={
          <Link
            href="/chat"
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-medium text-accent-ink hover:bg-accent2 transition-colors"
          >
            <span>Test latency live in Playground</span>
            <ArrowRight className="size-3.5" />
          </Link>
        }
      />

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
        <div className="rounded-xl border border-line bg-panel2 px-4 py-3 text-xs text-mut leading-relaxed">
          <strong className="text-fg">Measurement Methodology:</strong> Every capability flag below reflects what the configured ProRouter inference route accepts (streaming, native tool calling, structured JSON, reasoning tokens, and vision). You can measure real-world time-to-first-token (TTFT) and generation speed directly in{" "}
          <Link href="/chat" className="text-accent hover:underline font-medium">
            Playground
          </Link>{" "}
          or via <Link href="/status" className="text-accent hover:underline font-medium">Live Provider Status</Link>.
        </div>

        <div className="rounded-xl border border-line bg-panel overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-line bg-panel2 font-mono text-[11px] uppercase tracking-wider text-mut2">
                <th className="py-3 px-4">Model</th>
                <th className="py-3 px-3">Provider</th>
                <th className="py-3 px-3 text-right">Context</th>
                <th className="py-3 px-3 text-right">Max Output</th>
                <th className="py-3 px-3 text-center">Stream</th>
                <th className="py-3 px-3 text-center">Tools</th>
                <th className="py-3 px-3 text-center">Reasoning</th>
                <th className="py-3 px-3 text-center">Vision</th>
                <th className="py-3 px-4 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {models.slice(0, 40).map((m) => (
                <tr key={m.slug} className="hover:bg-panel2/60">
                  <td className="py-3 px-4">
                    <Link href={`/models/${m.slug}`} className="font-semibold text-fg hover:text-accent">
                      {m.name}
                    </Link>
                    <div className="font-mono text-[11px] text-mut2">{m.canonicalModelId || m.slug}</div>
                  </td>
                  <td className="py-3 px-3">
                    <Badge tone="neutral">{m.providerName}</Badge>
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-fg">
                    {compactNumber(m.contextWindow)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-mut">
                    {m.maxOutputTokens ? compactNumber(m.maxOutputTokens) : "—"}
                  </td>
                  <td className="py-3 px-3 text-center">
                    {m.capabilities?.streaming ? <Check className="size-3.5 text-good mx-auto" /> : <Minus className="size-3.5 text-mut2 mx-auto" />}
                  </td>
                  <td className="py-3 px-3 text-center">
                    {m.capabilities?.toolCalls ? <Check className="size-3.5 text-good mx-auto" /> : <Minus className="size-3.5 text-mut2 mx-auto" />}
                  </td>
                  <td className="py-3 px-3 text-center">
                    {m.capabilities?.reasoning ? <Check className="size-3.5 text-good mx-auto" /> : <Minus className="size-3.5 text-mut2 mx-auto" />}
                  </td>
                  <td className="py-3 px-3 text-center">
                    {m.capabilities?.vision ? <Check className="size-3.5 text-good mx-auto" /> : <Minus className="size-3.5 text-mut2 mx-auto" />}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <Link href={`/compare?models=${encodeURIComponent(m.slug)}`} className="text-accent hover:underline font-medium">
                      Compare
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </PublicShell>
  );
}
