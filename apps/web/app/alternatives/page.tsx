import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { PageHeader, PublicShell } from "@/components/PublicShell";
import { Breadcrumbs } from "@/components/ui";
import { ALTERNATIVE_PROVIDERS, type ProviderCategory } from "@/lib/alternatives-data";
import { buildPageMetadata, SITE_URL } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "AI API Gateway & OpenRouter Alternatives Directory (India & INR UPI)",
  description:
    "Compare ProRouter as an India-based, INR UPI-enabled alternative to OpenRouter, Kilo Gateway, Vercel AI Gateway, NanoGPT, Eden AI, LLM Gateway, AIHubMix, Requesty, 302.AI, Novita AI, DeepInfra, SiliconFlow, Groq, Together AI, and 45+ other AI providers.",
  path: "/alternatives",
  keywords: [
    "OpenRouter alternative",
    "free AI router",
    "LLM gateway alternatives",
    "AI API provider comparison",
    "AI API gateway India",
    "INR UPI AI API",
    "multi-model API router",
  ],
});

const CATEGORY_ORDER: ProviderCategory[] = [
  "Multi-Model Gateway",
  "Proxy & Observability Gateway",
  "Hosted Inference Provider",
  "Direct AI Lab / Cloud",
];

export default function AlternativesDirectoryPage() {
  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Alternatives", item: `${SITE_URL}/alternatives` },
    ],
  };

  const collectionLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "ProRouter — AI API Gateway & LLM Provider Alternatives",
    url: `${SITE_URL}/alternatives`,
    description:
      "Factual comparisons of ProRouter against global multi-model gateways, proxy gateways, hosted inference providers, and direct AI labs.",
    hasPart: ALTERNATIVE_PROVIDERS.map((p) => ({
      "@type": "WebPage",
      name: `ProRouter vs ${p.name}`,
      url: `${SITE_URL}/alternatives/${p.slug}`,
    })),
  };

  return (
    <PublicShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionLd) }} />

      <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
        <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Alternatives" }]} />
      </div>

      <PageHeader
        eyebrow="Gateway Comparisons"
        title="Compare ProRouter Against Global AI Routers & Providers"
        subtitle={`Explore ${ALTERNATIVE_PROVIDERS.length} factual comparisons covering multi-model gateways, hosted inference providers, and direct AI labs — focused on INR UPI billing from ₹1, 1M daily free tokens, and OpenAI/Anthropic API compatibility.`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/free-ai-router"
              className="inline-flex h-9 items-center rounded-md bg-accent px-4 text-xs font-medium text-accent-ink hover:bg-accent2"
            >
              Free AI Router Guide
            </Link>
            <Link
              href="/ai-api-india"
              className="inline-flex h-9 items-center rounded-md border border-line bg-panel px-4 text-xs font-medium text-fg hover:bg-panel2"
            >
              INR &amp; UPI Billing
            </Link>
          </div>
        }
      />

      <div className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-6">
        {CATEGORY_ORDER.map((category) => {
          const items = ALTERNATIVE_PROVIDERS.filter((p) => p.category === category);
          if (items.length === 0) return null;
          return (
            <section key={category} className="space-y-4">
              <div className="flex items-baseline justify-between border-b border-line pb-2">
                <h2 className="text-lg font-semibold text-fg">{category}s</h2>
                <span className="font-mono text-xs text-mut2">{items.length} providers</span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((p) => (
                  <Link
                    key={p.slug}
                    href={`/alternatives/${p.slug}`}
                    className="group flex flex-col justify-between rounded-xl border border-line bg-panel p-4 transition-colors hover:border-accent/50 hover:bg-panel2"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-fg group-hover:text-accent">
                          {p.name} Alternative
                        </span>
                        <ArrowRight className="size-3.5 text-mut group-hover:text-accent transition-transform group-hover:translate-x-0.5" />
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-mut line-clamp-2">
                        {p.whySwitchToProRouter}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          );
        })}

        <div className="rounded-xl border border-line bg-panel2 p-5 text-xs text-mut leading-relaxed">
          <strong className="text-fg">Editorial Transparency:</strong> All comparisons summarize publicly known billing structures and protocol styles. ProRouter does not publish fabricated competitor pricing or unverified latency claims. Check each provider&apos;s official website for current enterprise terms and region-specific rates.
        </div>
      </div>
    </PublicShell>
  );
}
