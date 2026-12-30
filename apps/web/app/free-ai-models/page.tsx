import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, Check, Play } from "lucide-react";
import { PageHeader, PublicShell } from "@/components/PublicShell";
import { Badge } from "@/components/ui";
import { compactNumber, fetchJson, getFilteredDefaultModels, type ModelSummary, type PlansApiResponse } from "@/lib/server-api";
import { buildPageMetadata, SITE_URL } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: "Free AI Models API — 1M Free Tokens/Day & ₹1 DeepSeek V4.1 Launch | ProRouter",
  description:
    "Access DeepSeek V4.1 Flash, deepseek-v4.1-flash-1214-free (1M context), and Qwen3.8 27B via unified OpenAI-compatible API with 1,000,000 free tokens daily on ProRouter.",
  path: "/free-ai-models",
  keywords: [
    "free AI API",
    "free AI models",
    "free AI API provider India",
    "DeepSeek V4.1 Flash free API",
    "deepseek-v4.1-flash-1214-free",
    "Qwen3.8-27B free API",
    "1M free tokens daily",
  ],
});

export default async function FreeAiModelsPage() {
  const [modelsRes, plansRes] = await Promise.all([
    fetchJson<{ items: ModelSummary[] }>("/models?limit=100"),
    fetchJson<PlansApiResponse>("/plans"),
  ]);

  const allModels =
    modelsRes?.items && modelsRes.items.length > 0
      ? modelsRes.items
      : getFilteredDefaultModels({ sort: "popularity" });

  const freeSlugs = new Set(plansRes?.config?.freeEligibleModels ?? ["deepseek-v4.1-flash", "qwen3.8-27b"]);
  const freeModels = allModels.filter((m) => freeSlugs.has(m.slug));
  const unlimited7DaySlugs = new Set([
    "deepseek-v4.1-flash-1214-batch-free",
    "deepseek-v4.1-flash-1214-flex-free",
    "muse-ember-1.1-free",
    "muse-ember-1.1",
  ]);
  const unlimited7DayModels = getFilteredDefaultModels({ sort: "rank" }).filter((m) => unlimited7DaySlugs.has(m.slug));
  const dailyTokens = plansRes?.config?.dailyAllowanceTokens ?? 1_000_000;
  const resetTz = plansRes?.config?.dailyQuotaTimezone ?? "Asia/Kolkata";

  const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: [
      {
        "@type": "Question",
        name: "Which models are included in ProRouter's Free Developer tier?",
        acceptedAnswer: {
          "@type": "Answer",
          text: `ProRouter includes ${freeModels.map((m) => m.name).join(" and ")} in its Free Developer tier, sharing a ${dailyTokens.toLocaleString()} token daily allowance.`,
        },
      },
      {
        "@type": "Question",
        name: "When does the 1,000,000 daily free token quota reset?",
        acceptedAnswer: {
          "@type": "Answer",
          text: `The daily free allowance resets at midnight (${resetTz}) across your registered account and API keys.`,
        },
      },
    ],
  };

  return (
    <PublicShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />
      <PageHeader
        eyebrow="Free Developer Tier"
        title="Free AI Models API — 1M Tokens Daily"
        subtitle={`Start prototyping with ${dailyTokens.toLocaleString()} shared free tokens every day (${resetTz} reset), backed by OpenAI and Anthropic compatible endpoints.`}
        actions={
          <Link
            href="/signup"
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-medium text-accent-ink hover:bg-accent2 transition-colors"
          >
            <span>Get Free API Key</span>
            <ArrowRight className="size-3.5" />
          </Link>
        }
      />

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-8">
        {unlimited7DayModels.length > 0 && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-fg">New Year Offer: 7-Day Unlimited Usage Models (Dec 31 – Jan 7, 2027)</h2>
                <p className="text-xs text-mut">Unlimited API &amp; playground usage for 7 days (Dec 31, 2026 – Jan 7, 2027) — no daily token cap.</p>
              </div>
              <Badge tone="good">7 Days Unlimited</Badge>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {unlimited7DayModels.map((m) => (
                <div key={m.slug} className="rounded-xl border border-good/35 bg-panel p-5 flex flex-col justify-between space-y-3">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <Badge tone="good">Unlimited · 7 Days</Badge>
                      <span className="font-mono text-xs text-mut2">{compactNumber(m.contextWindow)} ctx · {compactNumber(m.maxOutputTokens)} out</span>
                    </div>
                    <h3 className="mt-2.5 text-base font-semibold text-fg">{m.name}</h3>
                    <p className="mt-1 font-mono text-[11px] text-mut2">{m.canonicalModelId || m.slug}</p>
                    <p className="mt-2 text-xs text-mut">{m.description}</p>
                  </div>
                  <div className="flex items-center justify-between border-t border-line pt-3 text-xs">
                    <span className="font-mono text-good">₹0 / Unlimited for 7 days</span>
                    <div className="flex items-center gap-3">
                      <Link href={`/models/${m.slug}`} className="text-mut hover:text-fg">Details</Link>
                      <Link href={`/chat?model=${m.slug}`} className="inline-flex items-center gap-1 font-medium text-accent hover:underline">
                        <Play className="size-3" />
                        <span>Try in Chat</span>
                      </Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          {freeModels.map((m) => (
            <div key={m.slug} className="rounded-xl border border-line bg-panel p-6 flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="accent">1M Free / Day</Badge>
                  <span className="font-mono text-xs text-mut2">ProRouter</span>
                </div>
                <h2 className="mt-3 text-xl font-semibold text-fg">{m.name}</h2>
                <div className="mt-1 font-mono text-xs text-mut">{m.canonicalModelId || m.slug}</div>
                <p className="mt-2.5 text-xs leading-relaxed text-mut">{m.description}</p>
              </div>

              <div className="space-y-3 border-t border-line pt-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-mut">Context window</span>
                  <span className="font-mono font-semibold text-fg">{compactNumber(m.contextWindow)} tokens</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-mut">Included daily quota</span>
                  <span className="font-mono font-semibold text-good">₹0.00 (up to 1M tokens/day)</span>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <Link
                    href={`/chat?model=${encodeURIComponent(m.slug)}`}
                    className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-accent px-3 text-xs font-medium text-accent-ink hover:bg-accent2"
                  >
                    <Play className="size-3.5" /> Test in Playground
                  </Link>
                  <Link
                    href={`/models/${encodeURIComponent(m.slug)}`}
                    className="inline-flex h-9 items-center justify-center rounded-lg border border-line bg-panel2 px-3 text-xs font-medium text-fg hover:bg-panel"
                  >
                    API Specs
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-line bg-panel2 p-6 space-y-3">
          <h2 className="text-base font-semibold text-fg">Fair-Use &amp; Spillover Transparency</h2>
          <ul className="space-y-2 text-xs text-mut">
            <li className="flex items-start gap-2">
              <Check className="size-3.5 text-good shrink-0 mt-0.5" />
              <span>Daily free quota applies to {freeModels.map((m) => m.name).join(" and ")} and is tracked at the account level.</span>
            </li>
            <li className="flex items-start gap-2">
              <Check className="size-3.5 text-good shrink-0 mt-0.5" />
              <span>No credit card is required to register or issue your first API key.</span>
            </li>
            <li className="flex items-start gap-2">
              <Check className="size-3.5 text-good shrink-0 mt-0.5" />
              <span>If you exceed the daily allowance and have prepaid wallet balance (top-ups start at ₹1), requests can bill transparently at published per-token rates; otherwise requests return a clear quota-reached error.</span>
            </li>
          </ul>
          <div className="pt-2 flex flex-wrap gap-3 text-xs">
            <Link href="/models" className="text-accent hover:underline font-medium">Browse full catalog →</Link>
            <Link href="/pricing" className="text-fg hover:text-accent font-medium">View paid &amp; combo plans →</Link>
          </div>
        </div>
      </div>
    </PublicShell>
  );
}
