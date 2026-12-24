import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { PageHeader, PublicShell } from "@/components/PublicShell";
import { Breadcrumbs, CopyButton } from "@/components/ui";
import { buildPageMetadata, SITE_URL } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "AI API Gateway in India — Pay in INR via UPI from ₹1",
  description:
    "ProRouter is an AI API gateway built for Indian developers, startups, and students. Pay in Indian Rupees (INR) via UPI, RuPay, cards, or NetBanking from ₹1, start free with 1M daily tokens, or unlock 1M-context deepseek-v4.1-flash-1214-free for ₹1.",
  path: "/ai-api-india",
  keywords: [
    "AI API India",
    "INR AI API payment",
    "UPI AI API gateway",
    "OpenRouter alternative India",
    "cheapest AI API provider in India",
    "DeepSeek V4.1 Flash 1214 India",
    "Razorpay AI API billing",
  ],
});

const pythonSnippet = `from openai import OpenAI

client = OpenAI(
    api_key="YOUR_PROROUTER_API_KEY",
    base_url="https://www.prorouter.in/v1",
)

res = client.chat.completions.create(
    model="deepseek-v4.1-flash-1214-free",
    messages=[{"role": "user", "content": "Build a UPI webhook verifier in Python."}],
)
print(res.choices[0].message.content)`;

const faqs = [
  {
    q: "Can Indian developers pay for AI API usage without an international credit card?",
    a: "Yes. ProRouter processes INR payments natively via Razorpay, supporting UPI (Google Pay, PhonePe, Paytm, BHIM), RuPay debit cards, domestic credit cards, and NetBanking starting from ₹1.",
  },
  {
    q: "What free and launch-offer AI models are available for India?",
    a: "Every verified account gets 1,000,000 free tokens per day across DeepSeek V4.1 Flash and Qwen3.8 27B (resetting at 00:00 IST). New users can also claim the 30-day ₹1 Launch Pass for 1M-context deepseek-v4.1-flash-1214-free under fair-use safeguards.",
  },
  {
    q: "What monthly plans are available in INR?",
    a: "In addition to ₹1+ Pay-As-You-Go wallet top-ups, ProRouter offers Text Combo 4 at ₹100/month (₹60 metered allowance across 4 models) and Text Combo 10 at ₹300/month (₹200 metered allowance across 10 models).",
  },
  {
    q: "Does ProRouter work with existing OpenAI SDKs and coding agents?",
    a: "Yes. Point any OpenAI-compatible client (OpenAI Node/Python SDKs, Cline, Kilo Code, Roo Code, OpenCode, Cursor) to https://www.prorouter.in/v1, or use https://www.prorouter.in for Anthropic-format Claude Code workflows.",
  },
];

export default function AiApiIndiaPage() {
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
      { "@type": "ListItem", position: 2, name: "AI API India", item: `${SITE_URL}/ai-api-india` },
    ],
  };

  return (
    <PublicShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }} />

      <div className="mx-auto max-w-5xl px-4 pt-6 sm:px-6">
        <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "AI API India" }]} />
      </div>

      <PageHeader
        eyebrow="India Developer Infrastructure"
        title="Unified AI API Gateway with Indian Rupee (INR) & UPI Billing"
        subtitle="Built for developers, students, and startups in India. Pay natively in INR via Razorpay UPI from ₹1, start free with 1M daily tokens, and integrate through one OpenAI-compatible endpoint."
        actions={
          <>
            <Link
              href="/signup"
              className="inline-flex h-9 items-center rounded-md bg-accent px-4 text-[13px] font-medium text-accent-ink hover:bg-accent2"
            >
              Get API Key Free
            </Link>
            <Link
              href="/pricing"
              className="inline-flex h-9 items-center rounded-md border border-line2 bg-panel px-4 text-[13px] font-medium text-fg hover:bg-ink2"
            >
              View INR Pricing
            </Link>
          </>
        }
      />

      <div className="mx-auto max-w-5xl space-y-12 px-4 py-10 sm:px-6">
        <section className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-lg border border-line bg-panel p-5">
            <div className="font-mono text-[11px] uppercase tracking-wider text-accent">INR &amp; UPI Ready</div>
            <h2 className="mt-1.5 text-[16px] font-semibold text-fg">Recharge from ₹1</h2>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-mut">
              Accepts Google Pay, PhonePe, Paytm, BHIM UPI, RuPay, domestic cards, and NetBanking via Razorpay without international FX fees.
            </p>
          </div>
          <div className="rounded-lg border border-line bg-panel p-5">
            <div className="font-mono text-[11px] uppercase tracking-wider text-accent">Launch Offer</div>
            <h2 className="mt-1.5 text-[16px] font-semibold text-fg">1M Context for ₹1</h2>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-mut">
              Activate <span className="font-mono text-fg">deepseek-v4.1-flash-1214-free</span> (1M context, tool calling, reasoning, streaming) for ₹1 for 30 days under fair-use limits.
            </p>
          </div>
          <div className="rounded-lg border border-line bg-panel p-5">
            <div className="font-mono text-[11px] uppercase tracking-wider text-accent">Daily Free Tier</div>
            <h2 className="mt-1.5 text-[16px] font-semibold text-fg">1M Tokens / Day at ₹0</h2>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-mut">
              Includes 1,000,000 free tokens per day resetting at midnight IST (Asia/Kolkata) across DeepSeek V4.1 Flash and Qwen3.8 27B.
            </p>
          </div>
        </section>

        <section>
          <h2 className="text-xl font-semibold tracking-tight text-fg">Quickstart Integration</h2>
          <p className="mt-1.5 text-[14px] text-mut">
            Use the standard OpenAI SDK with <code className="rounded bg-panel2 px-1.5 py-0.5 font-mono text-xs text-fg">https://www.prorouter.in/v1</code>.
          </p>
          <div className="mt-4 overflow-hidden rounded-lg border border-line bg-panel">
            <div className="flex items-center justify-between border-b border-line bg-ink2 px-4 py-2">
              <span className="font-mono text-[11.5px] text-mut">python — OpenAI SDK</span>
              <CopyButton value={pythonSnippet} />
            </div>
            <pre className="overflow-x-auto px-4 py-3.5 font-mono text-[12.5px] leading-relaxed text-fg">{pythonSnippet}</pre>
          </div>
        </section>

        <section>
          <h2 className="text-xl font-semibold tracking-tight text-fg">Plan Options in Indian Rupees (INR)</h2>
          <div className="mt-4 space-y-2.5 text-[14px] text-mut">
            <div className="flex items-start gap-2.5 rounded-lg border border-line bg-panel p-4">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-good" aria-hidden="true" />
              <div>
                <strong className="text-fg">Free Developer (₹0):</strong> 1,000,000 free tokens/day across <span className="font-mono text-fg">deepseek-v4.1-flash</span> and <span className="font-mono text-fg">qwen3.8-27b</span>.
              </div>
            </div>
            <div className="flex items-start gap-2.5 rounded-lg border border-line bg-panel p-4">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-good" aria-hidden="true" />
              <div>
                <strong className="text-fg">Launch Offer (₹1 / 30 days):</strong> Monthly access to 1M-context <span className="font-mono text-fg">deepseek-v4.1-flash-1214-free</span> (60 RPM, 8 concurrent streams).
              </div>
            </div>
            <div className="flex items-start gap-2.5 rounded-lg border border-line bg-panel p-4">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-good" aria-hidden="true" />
              <div>
                <strong className="text-fg">Text Combo 4 (₹100/month) &amp; Text Combo 10 (₹300/month):</strong> Metered monthly bundles with ₹60 and ₹200 usage allowances and no automatic overage surprises.
              </div>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-4 text-[13.5px]">
            <Link href="/models" className="inline-flex items-center gap-1 font-medium text-accent hover:underline">
              Explore all models <ArrowRight className="size-3.5" />
            </Link>
            <Link href="/compare/openrouter" className="inline-flex items-center gap-1 font-medium text-accent hover:underline">
              ProRouter vs OpenRouter <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </section>

        <section>
          <h2 className="text-xl font-semibold tracking-tight text-fg">Frequently Asked Questions</h2>
          <div className="mt-4 divide-y divide-line rounded-lg border border-line bg-panel">
            {faqs.map((f) => (
              <div key={f.q} className="p-5">
                <h3 className="text-[14.5px] font-semibold text-fg">{f.q}</h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-mut">{f.a}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </PublicShell>
  );
}
