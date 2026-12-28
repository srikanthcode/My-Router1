import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { PageHeader, PublicShell } from "@/components/PublicShell";
import { Breadcrumbs, CopyButton } from "@/components/ui";
import {
  ALTERNATIVE_PROVIDERS,
  getAlternativeBySlug,
} from "@/lib/alternatives-data";
import { buildPageMetadata, SITE_URL } from "@/lib/seo";

export const dynamicParams = false;

export function generateStaticParams() {
  return ALTERNATIVE_PROVIDERS.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const provider = getAlternativeBySlug(slug);
  if (!provider) return {};

  return buildPageMetadata({
    title: `Best ${provider.name} Alternative in India — ProRouter (INR UPI from ₹1)`,
    description: `Looking for a ${provider.name} alternative? ProRouter is an India-based OpenAI & Anthropic-compatible AI API gateway with INR UPI billing from ₹1, 1M free daily tokens, and zero international card fees.`,
    path: `/alternatives/${provider.slug}`,
    keywords: [
      `${provider.name} alternative`,
      `${provider.name} alternative India`,
      `ProRouter vs ${provider.name}`,
      "free AI router",
      "INR AI API gateway",
      "UPI AI API billing",
      "OpenAI compatible gateway",
    ],
  });
}

export default async function ProviderAlternativePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const provider = getAlternativeBySlug(slug);
  if (!provider) notFound();

  const related = provider.relatedSlugs
    .map((s) => getAlternativeBySlug(s))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const migrationSnippet = `from openai import OpenAI

# Switch from ${provider.name} to ProRouter by updating base_url & api_key
client = OpenAI(
    base_url="https://www.prorouter.in/v1",
    api_key="YOUR_PROROUTER_API_KEY",
)

response = client.chat.completions.create(
    model="deepseek-v4.1-flash-1214-free",
    messages=[{"role": "user", "content": "Hello from ProRouter!"}],
)
print(response.choices[0].message.content)`;

  const rows = [
    {
      dimension: "Category",
      prorouter: "Unified Multi-Model AI API Gateway",
      competitor: provider.category,
    },
    {
      dimension: "INR & UPI Payments (India)",
      prorouter: "Native Razorpay UPI, RuPay, domestic cards & NetBanking from ₹1",
      competitor: provider.typicalBilling,
    },
    {
      dimension: "Free Daily Developer Tier",
      prorouter: "1,000,000 free tokens/day (DeepSeek V4.1 Flash & Qwen3.8-27B, 00:00 IST reset)",
      competitor: "Varies by upstream provider; check official docs",
    },
    {
      dimension: "Launch Offer",
      prorouter: "₹1 / 30 days for 1M-context deepseek-v4.1-flash-1214-free (fair-use safeguards)",
      competitor: "Not applicable",
    },
    {
      dimension: "API Protocols",
      prorouter: "OpenAI (/v1/chat/completions, /v1/responses) & Anthropic (/v1/messages)",
      competitor: "Check official provider docs",
    },
    {
      dimension: "Coding Agent Compatibility",
      prorouter: "OpenCode, Cline, Kilo Code, Claude Code, Cursor, Aider",
      competitor: "Depends on OpenAI/Anthropic SDK support",
    },
    {
      dimension: "Monthly Bundles",
      prorouter: "Text Combo 4 (₹100/mo) & Text Combo 10 (₹300/mo) plus PAYG wallet",
      competitor: "See provider pricing page",
    },
  ];

  const faqs = [
    {
      q: `Why do Indian developers choose ProRouter as a ${provider.name} alternative?`,
      a: provider.whySwitchToProRouter,
    },
    {
      q: `How do I migrate from ${provider.name} to ProRouter?`,
      a: "Change your OpenAI SDK base_url to https://www.prorouter.in/v1 and use your ProRouter API key (pro_sk_live_...). For Anthropic Claude Code workflows, set ANTHROPIC_BASE_URL=https://www.prorouter.in.",
    },
    {
      q: `When might ${provider.name} still be the better fit?`,
      a: `${provider.name} specializes in: ${provider.primaryStrength}. Evaluate both platforms against your specific model requirements, compliance needs, and billing currency.`,
    },
  ];

  const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Alternatives", item: `${SITE_URL}/alternatives` },
      {
        "@type": "ListItem",
        position: 3,
        name: `${provider.name} Alternative`,
        item: `${SITE_URL}/alternatives/${provider.slug}`,
      },
    ],
  };

  const softwareLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "ProRouter",
    applicationCategory: "DeveloperApplication",
    operatingSystem: "Web, API",
    url: `${SITE_URL}/alternatives/${provider.slug}`,
    description: `India-based OpenAI- and Anthropic-compatible AI API gateway alternative to ${provider.name} with INR UPI billing from ₹1.`,
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "INR",
      description: "Free Developer tier with 1,000,000 tokens/day; prepaid wallet starts at ₹1 INR.",
    },
  };

  return (
    <PublicShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareLd) }} />

      <div className="mx-auto max-w-5xl px-4 pt-6 sm:px-6">
        <Breadcrumbs
          items={[
            { label: "Home", href: "/" },
            { label: "Alternatives", href: "/alternatives" },
            { label: `${provider.name} Alternative` },
          ]}
        />
      </div>

      <PageHeader
        eyebrow={`${provider.category} Comparison`}
        title={`${provider.name} Alternative: ProRouter vs ${provider.name}`}
        subtitle={`An India-native ${provider.name} alternative featuring Razorpay UPI/INR billing from ₹1, 1M daily free tokens, and drop-in OpenAI/Anthropic API compatibility.`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/signup"
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-4 text-xs font-medium text-accent-ink hover:bg-accent2"
            >
              <span>Get Free API Key</span>
              <ArrowRight className="size-3.5" />
            </Link>
            <Link
              href="/models"
              className="inline-flex h-9 items-center rounded-md border border-line bg-panel px-4 text-xs font-medium text-fg hover:bg-panel2"
            >
              Browse Models
            </Link>
          </div>
        }
      />

      <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6">
        <div className="rounded-xl border border-line bg-panel overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-line bg-panel2 font-mono text-[11px] uppercase tracking-wider text-mut2">
                <th className="py-3.5 px-4 w-52">Dimension</th>
                <th className="py-3.5 px-4 text-accent">ProRouter (India &amp; Global)</th>
                <th className="py-3.5 px-4">{provider.name}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.dimension} className="hover:bg-panel2/50">
                  <td className="py-3.5 px-4 font-semibold text-fg align-top">{r.dimension}</td>
                  <td className="py-3.5 px-4 text-fg leading-relaxed align-top">{r.prorouter}</td>
                  <td className="py-3.5 px-4 text-mut leading-relaxed align-top">{r.competitor}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <section className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-accent/30 bg-panel p-5 space-y-2">
            <h2 className="text-sm font-semibold text-fg flex items-center gap-2">
              <CheckCircle2 className="size-4 text-accent" />
              When to choose ProRouter
            </h2>
            <p className="text-xs leading-relaxed text-mut">{provider.whySwitchToProRouter}</p>
          </div>
          <div className="rounded-xl border border-line bg-panel p-5 space-y-2">
            <h2 className="text-sm font-semibold text-fg">When to choose {provider.name}</h2>
            <p className="text-xs leading-relaxed text-mut">{provider.primaryStrength}.</p>
            {provider.website && (
              <a
                href={provider.website}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="inline-block text-xs text-accent hover:underline"
              >
                Visit {provider.name} official site →
              </a>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-line bg-panel p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-fg">
              1-Line Migration from {provider.name} to ProRouter
            </h2>
            <CopyButton value={migrationSnippet} />
          </div>
          <pre className="overflow-x-auto rounded-lg border border-line bg-panel2 p-4 font-mono text-xs text-fg">
            {migrationSnippet}
          </pre>
        </section>

        <section className="space-y-3">
          <h2 className="text-base font-semibold text-fg">Frequently Asked Questions</h2>
          <div className="grid gap-3">
            {faqs.map((f) => (
              <div key={f.q} className="rounded-xl border border-line bg-panel p-4">
                <h3 className="text-xs font-semibold text-fg">{f.q}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-mut">{f.a}</p>
              </div>
            ))}
          </div>
        </section>

        {related.length > 0 && (
          <section className="space-y-3 border-t border-line pt-6">
            <h2 className="text-sm font-semibold text-fg">Related AI Gateway Comparisons</h2>
            <div className="flex flex-wrap gap-2">
              {related.map((r) => (
                <Link
                  key={r.slug}
                  href={`/alternatives/${r.slug}`}
                  className="rounded-lg border border-line bg-panel px-3 py-1.5 text-xs font-medium text-fg hover:border-accent/50 hover:text-accent"
                >
                  {r.name} Alternative
                </Link>
              ))}
              <Link
                href="/free-ai-router"
                className="rounded-lg border border-accent/40 bg-accent/10 px-3 py-1.5 text-xs font-medium text-accent hover:bg-accent/20"
              >
                Free AI Router
              </Link>
              <Link
                href="/ai-api-india"
                className="rounded-lg border border-line bg-panel px-3 py-1.5 text-xs font-medium text-fg hover:border-accent/50 hover:text-accent"
              >
                AI API India (UPI)
              </Link>
              {provider.slug === "openrouter" && (
                <Link
                  href="/docs/migration/openrouter"
                  className="rounded-lg border border-accent/40 bg-accent/10 px-3 py-1.5 text-xs font-medium text-accent hover:bg-accent/20"
                >
                  OpenRouter Migration Guide →
                </Link>
              )}
            </div>
            <p className="pt-2 text-[11.5px] text-mut2">
              Disclosure: This comparison is published by ProRouter (operated by Aixphonic). ProRouter is not affiliated with {provider.name}.
            </p>
          </section>
        )}
      </div>
    </PublicShell>
  );
}
