import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { PageHeader, PublicShell } from "@/components/PublicShell";
import { Breadcrumbs } from "@/components/ui";
import { buildPageMetadata, SITE_URL } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "About ProRouter — Unified AI API Gateway & Model Router",
  description:
    "Learn about ProRouter, an OpenAI- and Anthropic-compatible AI model router offering transparent INR UPI and USD billing, free daily model access, and multi-provider reliability.",
  path: "/about",
});

export default function AboutPage() {
  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "About", item: `${SITE_URL}/about` },
    ],
  };

  return (
    <PublicShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }} />
      <div className="mx-auto max-w-4xl px-4 pt-6 sm:px-6">
        <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "About" }]} />
      </div>

      <PageHeader
        eyebrow="Company"
        title="About ProRouter"
        subtitle="Developer-first AI API gateway built to make frontier text and coding models accessible in India and worldwide with transparent billing."
      />

      <div className="mx-auto max-w-4xl space-y-8 px-4 py-10 text-[14.5px] leading-relaxed text-mut sm:px-6">
        <section className="rounded-lg border border-line bg-panel p-6">
          <h2 className="text-lg font-semibold text-fg">What ProRouter Solves</h2>
          <p className="mt-2">
            Developers building AI applications and coding workflows often face fragmented SDKs, international credit-card barriers, and unpredictable wallet overages. ProRouter exposes a single OpenAI-compatible (<code className="font-mono text-xs text-fg">/v1/chat/completions</code>) and Anthropic-compatible (<code className="font-mono text-xs text-fg">/v1/messages</code>) endpoint with transparent INR (Razorpay UPI, RuPay, cards, NetBanking) and USD pricing.
          </p>
        </section>

        <section className="rounded-lg border border-line bg-panel p-6">
          <h2 className="text-lg font-semibold text-fg">Platform Principles</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5">
            <li><strong className="text-fg">Transparent Pricing:</strong> Clear per-million token input/output rates, ₹1+ Pay-As-You-Go top-ups, and opt-in overage protection on monthly plans.</li>
            <li><strong className="text-fg">Honest Routing &amp; Capabilities:</strong> Tool calling, reasoning, streaming, and context limits are surfaced accurately per model without silent downgrades.</li>
            <li><strong className="text-fg">Built-In Security:</strong> Server-side credential encryption, per-key spend budgets and model allowlists, and strict separation between public docs and private dashboards.</li>
          </ul>
          <div className="mt-5 flex flex-wrap gap-4 text-[13.5px]">
            <Link href="/models" className="inline-flex items-center gap-1 font-medium text-accent hover:underline">
              Browse Models <ArrowRight className="size-3.5" />
            </Link>
            <Link href="/contact" className="inline-flex items-center gap-1 font-medium text-accent hover:underline">
              Contact &amp; Support <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </section>
      </div>
    </PublicShell>
  );
}
