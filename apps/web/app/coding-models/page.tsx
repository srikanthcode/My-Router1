import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, Code2, Terminal } from "lucide-react";
import { PageHeader, PublicShell } from "@/components/PublicShell";
import { Badge } from "@/components/ui";
import { compactNumber, fetchJson, getFilteredDefaultModels, type ModelSummary } from "@/lib/server-api";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: "Best Coding AI Models API — Tool Calling & Agent Ready | ProRouter",
  description:
    "Discover tool-calling AI models on ProRouter for Cline, Kilo Code, Claude Code, Cursor, OpenCode, and Aider. Compare INR/USD token pricing and context limits.",
  path: "/coding-models",
  keywords: [
    "coding AI models API",
    "Cline API models",
    "Claude Code alternative API",
    "tool calling LLMs",
    "Qwen coding model API",
  ],
});

export default async function CodingModelsPage() {
  const res = await fetchJson<{ items: ModelSummary[] }>("/models?limit=150");
  const all =
    res?.items && res.items.length > 0
      ? res.items
      : getFilteredDefaultModels({ sort: "popularity" });

  const codingModels = all
    .filter((m) => m.capabilities?.toolCalls || m.category === "coding")
    .slice(0, 24);

  return (
    <PublicShell>
      <PageHeader
        eyebrow="Coding Workflows"
        title="Coding & Agent-Ready AI Models"
        subtitle="Models supporting streaming SSE and tool calling across OpenAI (/v1/chat/completions) and Anthropic (/v1/messages) endpoints."
        actions={
          <Link
            href="/integrations/opencode"
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-panel px-3.5 py-2 text-xs font-medium text-fg hover:bg-panel2 transition-colors"
          >
            <Terminal className="size-3.5 text-mut" />
            Coding agent setup
          </Link>
        }
      />

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {codingModels.map((m) => (
            <div key={m.slug} className="rounded-xl border border-line bg-panel p-5 flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-accent">
                    <Code2 className="size-3.5" /> {m.providerName}
                  </span>
                  <Badge tone="neutral">{compactNumber(m.contextWindow)} ctx</Badge>
                </div>
                <h2 className="mt-2.5 text-base font-semibold text-fg">
                  <Link href={`/models/${m.slug}`} className="hover:text-accent">
                    {m.name}
                  </Link>
                </h2>
                <div className="mt-0.5 font-mono text-[11px] text-mut2">{m.canonicalModelId || m.slug}</div>
                <p className="mt-2 text-xs text-mut line-clamp-2">{m.description}</p>
              </div>

              <div className="flex items-center justify-between border-t border-line pt-3 text-xs">
                <span className="font-mono tabular-nums text-fg">
                  ₹{(m.pricing.inputPerMillion / 100).toFixed(2)} / ₹{(m.pricing.outputPerMillion / 100).toFixed(2)}
                </span>
                <Link
                  href={`/chat?model=${encodeURIComponent(m.slug)}`}
                  className="inline-flex items-center gap-1 text-accent hover:underline font-medium"
                >
                  <span>Playground</span>
                  <ArrowRight className="size-3" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>
    </PublicShell>
  );
}
