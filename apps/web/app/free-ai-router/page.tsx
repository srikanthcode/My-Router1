import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { PageHeader, PublicShell } from "@/components/PublicShell";
import { Breadcrumbs, CopyButton } from "@/components/ui";
import { getPopularAlternatives } from "@/lib/alternatives-data";
import { buildPageMetadata, SITE_URL } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Free AI Router & LLM API Gateway — 1M Free Tokens/Day | ProRouter",
  description:
    "ProRouter is a free-to-start OpenAI- and Anthropic-compatible AI model router offering 1,000,000 free tokens daily on DeepSeek V4.1 Flash and Qwen3.8-27B, plus ₹1 INR UPI wallet top-ups.",
  path: "/free-ai-router",
  keywords: [
    "free AI router",
    "free LLM router",
    "free OpenRouter alternative",
    "free AI API gateway",
    "free OpenAI compatible API",
    "free AI router India",
    "1M free tokens daily",
  ],
});

const quickStart = `curl https://www.prorouter.in/v1/chat/completions \\
  -H "Authorization: Bearer $PROROUTER_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "deepseek-v4.1-flash",
    "messages": [{ "role": "user", "content": "Hello from ProRouter free router!" }]
  }'`;

const faqs = [
  {
    q: "Is ProRouter free to start without a credit card?",
    a: "Yes. Verified accounts get 1,000,000 shared free tokens every day across designated free models (DeepSeek V4.1 Flash and Qwen3.8-27B), resetting at 00:00 IST, with no credit card required.",
  },
  {
    q: "How is ProRouter different from other free AI routers?",
    a: "ProRouter pairs a generous daily free developer allowance with instant Razorpay UPI/INR upgrades starting at ₹1 — plus a ₹1 / 30-day launch pass for 1M-context deepseek-v4.1-flash-1214-free.",
  },
  {
    q: "Does ProRouter support coding agents like Cline, Kilo Code, and OpenCode?",
    a: "Yes. Point any OpenAI-compatible client to https://www.prorouter.in/v1 or Anthropic Claude Code to https://www.prorouter.in.",
  },
];

export default function FreeAiRouterPage() {
  const popular = getPopularAlternatives();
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
      { "@type": "ListItem", position: 2, name: "Free AI Router", item: `${SITE_URL}/free-ai-router` },
    ],
  };

  return (
    <PublicShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }} />

      <div className="mx-auto max-w-5xl px-4 pt-6 sm:px-6">
        <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Free AI Router" }]} />
      </div>

      <PageHeader
        eyebrow="Free LLM Router"
        title="Free AI Model Router — 1,000,000 Tokens Every Day"
        subtitle="Route chat, coding, and reasoning requests through one OpenAI- & Anthropic-compatible API. Start free with no card, scale in INR via UPI from ₹1."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/signup"
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-4 text-xs font-medium text-accent-ink hover:bg-accent2"
            >
              <span>Create Free Key</span>
              <ArrowRight className="size-3.5" />
            </Link>
            <Link
              href="/alternatives"
              className="inline-flex h-9 items-center rounded-md border border-line bg-panel px-4 text-xs font-medium text-fg hover:bg-panel2"
            >
              Compare Gateways
            </Link>
          </div>
        }
      />

      <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6">
        <section className="grid gap-4 sm:grid-cols-3">
          {[
            { label: "Free Daily Tier", title: "1M Tokens / Day", desc: "Shared across DeepSeek V4.1 Flash and Qwen3.8-27B. Resets midnight IST." },
            { label: "India-First Billing", title: "Upgrade from ₹1", desc: "Top up with UPI, RuPay, domestic cards, or NetBanking — no FX markup." },
            { label: "Standard APIs", title: "OpenAI & Anthropic", desc: "One key works with OpenAI SDKs, Claude Code, OpenCode, Cline, and Kilo Code." },
          ].map((c) => (
            <div key={c.title} className="rounded-xl border border-line bg-panel p-5">
              <div className="font-mono text-[11px] uppercase tracking-wider text-accent">{c.label}</div>
              <h2 className="mt-1.5 text-base font-semibold text-fg flex items-center gap-1.5">
                <CheckCircle2 className="size-4 text-good" />
                {c.title}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-mut">{c.desc}</p>
            </div>
          ))}
        </section>

        <section className="rounded-xl border border-line bg-panel p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-fg">Quick Start — cURL</h2>
            <CopyButton value={quickStart} />
          </div>
          <pre className="overflow-x-auto rounded-lg border border-line bg-panel2 p-4 font-mono text-xs text-fg">
            {quickStart}
          </pre>
        </section>

        <section className="space-y-3">
          <h2 className="text-base font-semibold text-fg">Compare ProRouter Against Popular AI Routers</h2>
          <div className="flex flex-wrap gap-2">
            {popular.map((p) => (
              <Link
                key={p.slug}
                href={`/alternatives/${p.slug}`}
                className="rounded-lg border border-line bg-panel px-3 py-1.5 text-xs font-medium text-fg hover:border-accent/50 hover:text-accent"
              >
                {p.name} Alternative
              </Link>
            ))}
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-base font-semibold text-fg">FAQs</h2>
          <div className="grid gap-3">
            {faqs.map((f) => (
              <div key={f.q} className="rounded-xl border border-line bg-panel p-4">
                <h3 className="text-xs font-semibold text-fg">{f.q}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-mut">{f.a}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </PublicShell>
  );
}
