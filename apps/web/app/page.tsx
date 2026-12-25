import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, ArrowUpRight, CheckCircle2, FileText, KeyRound, ShieldCheck, Terminal } from "lucide-react";
import { PublicNav } from "@/components/PublicNav";
import { Footer } from "@/components/Footer";
import { LiveNetworkStats } from "@/components/LiveNetworkStats";
import { AnimatedModelCount } from "@/components/AnimatedModelCount";
import { CopyButton } from "@/components/ui";
import type { PlatformStats } from "@/lib/telemetry-store";
import {
  compactNumber,
  DEFAULT_MODELS,
  fetchJson,
  formatDualPricing,
  type ModelSummary,
  type PlansApiResponse,
} from "@/lib/server-api";
import { DEFAULT_USD_TO_INR_RATE } from "@/lib/pricing-engine";
import { SITE_URL } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: {
    absolute: "ProRouter (Pro Router) — 1,000+ AI Models API Gateway | INR, UPI & Free DeepSeek",
  },
  description:
    "ProRouter (Pro Router) provides 1,000+ AI models through one OpenAI-compatible API with Indian currency (INR & UPI via Razorpay from ₹1), free DeepSeek V3 & DeepSeek V4.1 Flash models, and 1M free daily tokens.",
  keywords: [
    "ProRouter",
    "Pro Router",
    "1000+ AI models",
    "AI API India",
    "Indian currency accepting AI API provider",
    "UPI AI API gateway",
    "OpenRouter alternative India",
    "free AI models API",
    "deepseek-v3",
    "deepseek-v3 free",
    "DeepSeek V4.1 Flash 1214 API",
    "deepseek-v4.1-flash-1214-free",
    "cheapest DeepSeek API India",
  ],
  alternates: {
    canonical: SITE_URL,
  },
};

const curlExample = `curl https://www.prorouter.in/v1/chat/completions \\
  -H "Authorization: Bearer $PROROUTER_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "deepseek-v4.1-flash",
    "messages": [
      { "role": "user", "content": "Explain HTTP keep-alive concisely." }
    ],
    "stream": true
  }'`;

const nodeSdkExample = `import OpenAI from "openai";

const client = new OpenAI({
  apiKey: process.env.PROROUTER_API_KEY,
  baseURL: "https://www.prorouter.in/v1",
});

const stream = await client.chat.completions.create({
  model: "qwen3.8-27b",
  messages: [{ role: "user", content: "Write a binary search in TypeScript." }],
  stream: true,
});

for await (const chunk of stream) {
  process.stdout.write(chunk.choices[0]?.delta?.content ?? "");
}`;

const pythonSdkExample = `from openai import OpenAI

client = OpenAI(
    api_key="PROROUTER_API_KEY",
    base_url="https://www.prorouter.in/v1",
)

resp = client.chat.completions.create(
    model="deepseek-v4.1-flash",
    messages=[{"role": "user", "content": "Summarize REST vs GraphQL."}],
)
print(resp.choices[0].message.content)`;

const faqs = [
  {
    q: "Where can developers access free AI models and DeepSeek V4.1 on ProRouter?",
    a: "Every registered ProRouter account includes the Free Developer tier at ₹0 with 1,000,000 free tokens per day across DeepSeek V4.1 Flash and Qwen3.8 27B (resetting daily at 00:00 IST), plus a ₹1 monthly launch offer for 1M-context deepseek-v4.1-flash-1214-free.",
  },
  {
    q: "Can Indian developers pay in Indian Rupees (INR) and UPI without an international credit card?",
    a: "Yes. ProRouter accepts Indian Rupees (INR) via Razorpay, including UPI (Google Pay, PhonePe, Paytm, BHIM), RuPay debit cards, domestic credit cards, and NetBanking starting from ₹1—eliminating USD-only card declines and FX markups.",
  },
  {
    q: "How does ProRouter support OpenAI-compatible SDKs and coding agents?",
    a: "Point the official OpenAI TypeScript or Python SDK, or coding agents like OpenCode, Cline, and Roo Code, to https://www.prorouter.in/v1 using your ProRouter API key. Streaming SSE and native tool calling are supported where provided by the selected model route.",
  },
  {
    q: "How do monthly combo plans compare to Pay-As-You-Go?",
    a: "Pay-As-You-Go lets you recharge a prepaid INR wallet starting from ₹1 with permanent balance rollover across the catalog. Monthly plans include Text Combo 4 (₹100/month with ₹60 allowance) and Text Combo 10 (₹300/month with ₹200 allowance), plus clear rate limits.",
  },
  {
    q: "Which payment methods are supported?",
    a: "ProRouter processes INR payments via Razorpay, supporting UPI (Google Pay, PhonePe, Paytm, BHIM), RuPay, domestic cards, and NetBanking. Every checkout calculates applicable amounts transparently before payment.",
  },
  {
    q: "Can I test and compare models before integrating an API key?",
    a: "Yes. Use the interactive Playground at /chat to stream responses from live models, or open /compare to inspect pricing, context windows, and verified capabilities side by side.",
  },
];

function CodePanel({ label, code }: { label: string; code: string }) {
  return (
    <div className="min-w-0 max-w-full overflow-hidden rounded-lg border border-line bg-panel">
      <div className="flex items-center justify-between gap-2 border-b border-line bg-ink2 px-4 py-2">
        <span className="truncate font-mono text-[11.5px] font-medium text-mut">{label}</span>
        <CopyButton value={code} />
      </div>
      <pre className="max-w-full overflow-x-auto px-4 py-3.5 font-mono text-[12.5px] leading-relaxed text-fg">{code}</pre>
    </div>
  );
}

export default async function LandingPage() {
  const [modelsRes, plansRes, initialStats] = await Promise.all([
    fetchJson<{ items: ModelSummary[]; total?: number }>("/models?limit=12&sort=popularity"),
    fetchJson<PlansApiResponse>("/plans"),
    fetchJson<PlatformStats>("/public/stats"),
  ]);

  const rawModels = modelsRes?.items && modelsRes.items.length > 0 ? modelsRes.items : DEFAULT_MODELS;
  const totalModelCount = Math.max(modelsRes?.total ?? 0, DEFAULT_MODELS.length);
  const seen = new Set<string>();
  const previewModels = rawModels
    .filter((m) => {
      if (seen.has(m.slug)) return false;
      seen.add(m.slug);
      return true;
    })
    .slice(0, 8);

  const usdToInrRate = plansRes?.config?.usdToInrRate ?? DEFAULT_USD_TO_INR_RATE;

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: {
        "@type": "Answer",
        text: f.a,
      },
    })),
  };

  return (
    <div className="min-h-screen bg-ink text-fg">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />

      <PublicNav />

      {/* ── Hero ─────────────────────────────────────────────── */}
      <section className="border-b border-line bg-ink">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:items-center lg:py-20">
          <div className="min-w-0 lg:col-span-6">
            <div className="mb-3 font-mono text-[11.5px] font-medium uppercase tracking-wider text-accent">
              Unified AI API Gateway
            </div>
            <h1 className="text-4xl font-semibold leading-[1.08] tracking-tight text-fg sm:text-5xl lg:text-[54px]">
              One API. Access the world&apos;s AI models.
            </h1>
            <p className="mt-4 max-w-xl text-[15.5px] leading-relaxed text-mut">
              Access AI models through a unified OpenAI-compatible API with transparent INR and USD pricing,
              intelligent routing, and developer-first infrastructure.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                href="/models"
                className="inline-flex h-10 items-center rounded-md bg-accent px-5 text-[14px] font-medium text-accent-ink transition-colors duration-150 hover:bg-accent2"
              >
                Explore Models
              </Link>
              <Link
                href="/signup"
                className="inline-flex h-10 items-center rounded-md border border-line2 bg-panel px-5 text-[14px] font-medium text-fg transition-colors duration-150 hover:bg-ink2"
              >
                Get API Key
              </Link>
              <Link
                href="/chat"
                className="inline-flex h-10 items-center gap-1.5 px-3 text-[14px] font-medium text-mut transition-colors duration-150 hover:text-fg"
              >
                <span>Open Playground</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>

            <dl className="mt-8 grid grid-cols-2 gap-4 border-t border-line pt-6 text-[13px] sm:grid-cols-4">
              <div>
                <dt className="flex items-center gap-1.5 text-mut2">
                  <span className="size-1.5 rounded-full bg-good" aria-hidden="true" />
                  <span>AI Models</span>
                </dt>
                <dd className="mt-0.5 font-mono font-semibold tabular-nums text-fg">
                  <Link
                    href="/models"
                    className="inline-flex items-baseline gap-1 transition-colors hover:text-accent"
                    title={`${totalModelCount.toLocaleString("en-US")}+ active AI models`}
                  >
                    <AnimatedModelCount target={totalModelCount} suffix="+" className="text-fg" />
                    <span className="text-[11.5px] font-normal text-mut2">live</span>
                  </Link>
                </dd>
              </div>
              <div>
                <dt className="text-mut2">Free Daily Tier</dt>
                <dd className="mt-0.5 font-mono font-semibold tabular-nums text-fg">1M tokens / day</dd>
              </div>
              <div>
                <dt className="text-mut2">Prepaid Minimum</dt>
                <dd className="mt-0.5 font-mono font-semibold tabular-nums text-fg">₹1+ via UPI</dd>
              </div>
              <div>
                <dt className="text-mut2">API Standard</dt>
                <dd className="mt-0.5 font-mono font-semibold text-fg">OpenAI /v1</dd>
              </div>
            </dl>
          </div>

          <div className="min-w-0 lg:col-span-6">
            <CodePanel label="quickstart — POST /v1/chat/completions" code={curlExample} />
          </div>
        </div>
      </section>

      <LiveNetworkStats initialStats={initialStats} />

      {/* ── Model Discovery Preview Table ────────────────────── */}
      <section className="border-b border-line bg-ink2">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <div className="font-mono text-[11px] font-medium uppercase tracking-wider text-accent">
                Model Marketplace
              </div>
              <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-fg sm:text-[28px]">
                Compare models, context windows, and pricing
              </h2>
              <p className="mt-1.5 max-w-2xl text-[14px] text-mut">
                Verified identifiers, capabilities, and per-million token rates across available routes.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Link
                href="/compare"
                className="inline-flex h-9 items-center rounded-md border border-line2 bg-panel px-3.5 text-[13px] font-medium text-fg transition-colors duration-150 hover:bg-ink"
              >
                Compare Side-by-Side
              </Link>
              <Link
                href="/models"
                className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-accent transition-colors duration-150 hover:text-accent2"
              >
                <span>All Models</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="mt-6 overflow-x-auto rounded-lg border border-line bg-panel">
            <table className="w-full min-w-[760px] border-collapse text-left text-[13.5px]">
              <thead>
                <tr className="border-b border-line bg-ink2 text-[12px] font-medium text-mut2">
                  <th className="px-4 py-3">Model</th>
                  <th className="px-4 py-3 text-right">Context</th>
                  <th className="px-4 py-3 text-right">Input / 1M</th>
                  <th className="px-4 py-3 text-right">Output / 1M</th>
                  <th className="px-4 py-3">Capabilities</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {previewModels.map((m) => {
                  const isLaunchOffer = m.slug === "deepseek-v4.1-flash-1214-free";
                  const isDailyFree = !isLaunchOffer && (m.slug === "deepseek-v4.1-flash" || m.slug === "qwen3.8-27b");
                  const dual = formatDualPricing(
                    m.pricing.inputPerMillion,
                    m.pricing.outputPerMillion,
                    m.isFree,
                    usdToInrRate,
                  );
                  const caps = [
                    m.capabilities?.toolCalls ? "Tools" : null,
                    m.capabilities?.reasoning ? "Reasoning" : null,
                    m.capabilities?.vision ? "Vision" : null,
                    m.capabilities?.streaming ? "Stream" : null,
                  ].filter(Boolean);
                  return (
                    <tr key={m.slug} className="transition-colors duration-150 hover:bg-panel2/60">
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link href={`/models/${m.slug}`} className="font-medium text-fg hover:text-accent">
                            {m.name}
                          </Link>
                          {isLaunchOffer && (
                            <span className="rounded border border-accent/35 bg-accent/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-accent">
                              Launch Offer
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[11.5px] text-mut2">{m.slug}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[13px] tabular-nums text-fg">
                        {compactNumber(m.contextWindow || 128000)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[13px] tabular-nums text-fg">
                        {isLaunchOffer ? (
                          <span className="font-semibold text-accent">₹1 / mo</span>
                        ) : isDailyFree ? (
                          <span className="font-medium text-good">Free tier</span>
                        ) : (
                          <span>{dual.inrInput}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[13px] tabular-nums text-fg">
                        {isLaunchOffer ? (
                          <span className="text-good font-medium">Unlimited</span>
                        ) : isDailyFree ? (
                          <span className="text-mut2">1M/day</span>
                        ) : (
                          <span>{dual.inrOutput}</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {caps.slice(0, 3).map((cap) => (
                            <span
                              key={cap}
                              className="rounded border border-line bg-ink2 px-1.5 py-0.5 font-mono text-[11px] text-mut"
                            >
                              {cap}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          {isLaunchOffer && (
                            <Link
                              href="/dashboard/subscriptions?plan=deepseek-launch-1"
                              className="inline-flex items-center rounded bg-accent px-2 py-1 text-[11.5px] font-semibold text-accent-ink transition-colors hover:bg-accent2"
                            >
                              Pay ₹1
                            </Link>
                          )}
                          <Link
                            href={`/chat?model=${encodeURIComponent(m.slug)}`}
                            className="inline-flex items-center gap-1 text-[12.5px] font-medium text-accent hover:text-accent2"
                          >
                            Test <ArrowUpRight className="size-3.5" aria-hidden="true" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* ── SDK Integration ──────────────────────────────────── */}
      <section className="border-b border-line bg-ink">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
          <div className="max-w-2xl">
            <div className="font-mono text-[11px] font-medium uppercase tracking-wider text-accent">
              Developer Integration
            </div>
            <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-fg sm:text-[28px]">
              Drop-in integration with existing SDKs and coding agents
            </h2>
            <p className="mt-2 text-[14.5px] leading-relaxed text-mut">
              Update your base URL and API key to route requests through ProRouter across TypeScript, Python, OpenCode,
              Cline, and Roo Code.
            </p>
          </div>
          <div className="mt-8 grid gap-6 lg:grid-cols-2">
            <CodePanel label="TypeScript — OpenAI SDK" code={nodeSdkExample} />
            <CodePanel label="Python — OpenAI SDK" code={pythonSdkExample} />
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-4 text-[13px]">
            <Link href="/docs" className="inline-flex items-center gap-1.5 font-medium text-accent hover:text-accent2">
              <FileText className="size-4" aria-hidden="true" />
              Read API Documentation
            </Link>
            <Link href="/integrations/opencode" className="inline-flex items-center gap-1.5 font-medium text-mut hover:text-fg">
              <Terminal className="size-4" aria-hidden="true" />
              OpenCode Integration Guide
            </Link>
          </div>
        </div>
      </section>

      {/* ── Infrastructure & Pricing Overview ────────────────── */}
      <section className="border-b border-line bg-ink2">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-14 sm:px-6 lg:grid-cols-3">
          <div className="rounded-lg border border-line bg-panel p-6">
            <h3 className="text-[16px] font-semibold text-fg">Health-aware Routing</h3>
            <p className="mt-2 text-[13.5px] leading-relaxed text-mut">
              Requests resolve to verified upstream provider bindings with configurable fallback chains when an upstream
              returns an error before the first token streams.
            </p>
            <Link href="/providers" className="mt-4 inline-flex items-center gap-1 text-[13px] font-medium text-accent">
              View Providers <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="rounded-lg border border-line bg-panel p-6">
            <h3 className="text-[16px] font-semibold text-fg">Transparent Pricing</h3>
            <p className="mt-2 text-[13.5px] leading-relaxed text-mut">
              Start on the Free Developer plan (₹0, 1M daily tokens across 2 models), pick Text Combo 4 (₹100/mo) or
              Text Combo 10 (₹300/mo), or recharge Pay-As-You-Go from ₹1.
            </p>
            <Link href="/pricing" className="mt-4 inline-flex items-center gap-1 text-[13px] font-medium text-accent">
              View Plans &amp; Calculator <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="rounded-lg border border-line bg-panel p-6">
            <h3 className="text-[16px] font-semibold text-fg">Key Governance &amp; Logs</h3>
            <p className="mt-2 text-[13.5px] leading-relaxed text-mut">
              Create scoped API keys with per-key spending caps, model allowlists, expiration dates, and per-request
              diagnostic logs with token accounting.
            </p>
            <Link href="/dashboard/keys" className="mt-4 inline-flex items-center gap-1 text-[13px] font-medium text-accent">
              Manage API Keys <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {/* ── Verifiable Trust & Policies ──────────────────────── */}
      <section className="border-b border-line bg-ink">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <div className="flex flex-col justify-between gap-6 rounded-lg border border-line bg-panel p-6 md:flex-row md:items-center">
            <div className="max-w-2xl">
              <div className="flex items-center gap-2 text-[15px] font-semibold text-fg">
                <ShieldCheck className="size-4 text-accent" aria-hidden="true" />
                <span>Verifiable Policies &amp; Operational Transparency</span>
              </div>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-mut">
                Review exact billing rules, server-verified Razorpay checkout terms, privacy practices, and live upstream
                status checks directly from our public documentation.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5 text-[13px]">
              <Link href="/status" className="rounded-md border border-line2 px-3 py-1.5 font-medium text-fg hover:bg-ink2">
                Service Status
              </Link>
              <Link href="/security" className="rounded-md border border-line2 px-3 py-1.5 font-medium text-fg hover:bg-ink2">
                Security
              </Link>
              <Link href="/privacy" className="rounded-md border border-line2 px-3 py-1.5 font-medium text-fg hover:bg-ink2">
                Privacy
              </Link>
              <Link href="/refund" className="rounded-md border border-line2 px-3 py-1.5 font-medium text-fg hover:bg-ink2">
                Refund Policy
              </Link>
              <Link href="/terms" className="rounded-md border border-line2 px-3 py-1.5 font-medium text-fg hover:bg-ink2">
                Terms
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── FAQ ──────────────────────────────────────────────── */}
      <section className="bg-ink2">
        <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6">
          <h2 className="text-2xl font-semibold tracking-tight text-fg">Frequently asked questions</h2>
          <div className="mt-6 space-y-2.5">
            {faqs.map((f) => (
              <details
                key={f.q}
                className="group rounded-lg border border-line bg-panel px-5 py-3.5 transition-colors duration-150 open:border-line2"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[14.5px] font-medium text-fg marker:hidden">
                  {f.q}
                  <span className="font-mono text-mut transition-transform duration-150 group-open:rotate-45" aria-hidden="true">
                    +
                  </span>
                </summary>
                <p className="mt-2.5 pr-6 text-[13.5px] leading-relaxed text-mut">{f.a}</p>
              </details>
            ))}
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-line bg-panel p-6">
            <div>
              <h3 className="text-[16px] font-semibold text-fg">Ready to integrate?</h3>
              <p className="mt-1 text-[13.5px] text-mut">
                Create an account to generate an API key and test models in the Playground.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Link
                href="/signup"
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-4 text-[13.5px] font-medium text-accent-ink transition-colors duration-150 hover:bg-accent2"
              >
                <KeyRound className="size-3.5" aria-hidden="true" />
                Get API Key
              </Link>
              <Link
                href="/pricing-calculator"
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line2 px-4 text-[13.5px] font-medium text-fg transition-colors duration-150 hover:bg-ink2"
              >
                <CheckCircle2 className="size-3.5 text-good" aria-hidden="true" />
                Estimate Costs
              </Link>
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
