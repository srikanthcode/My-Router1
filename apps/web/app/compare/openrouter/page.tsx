import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { PageHeader, PublicShell } from "@/components/PublicShell";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "ProRouter vs OpenRouter — Unified AI API Gateway Comparison",
  description:
    "Compare ProRouter and OpenRouter across INR UPI billing (₹1 minimum recharge), USD card access, 1M daily free tokens, OpenAI/Anthropic API compatibility, and multi-provider routing.",
  path: "/compare/openrouter",
  keywords: [
    "ProRouter vs OpenRouter",
    "OpenRouter alternative India",
    "UPI AI API gateway",
    "INR AI token billing",
  ],
});

const ROWS = [
  {
    feature: "Primary API Protocol",
    prorouter: "OpenAI (/v1/chat/completions, /v1/responses) & Anthropic (/v1/messages) compatible",
    openrouter: "OpenAI-compatible unified chat completions & responses API",
  },
  {
    feature: "Local Currency & UPI Support",
    prorouter: "Native INR (₹) wallet via Razorpay UPI, RuPay, cards, NetBanking + USD option",
    openrouter: "USD card / crypto billing; international FX fees often apply for INR cards",
  },
  {
    feature: "Minimum Wallet Top-Up",
    prorouter: "Starts from ₹1 INR ($1 USD)",
    openrouter: "Typically $5+ USD minimum recharge",
  },
  {
    feature: "Daily Free Developer Allowance",
    prorouter: "1,000,000 free tokens/day shared across designated free models (DeepSeek V4.1 Flash & Qwen3.8-27B)",
    openrouter: "Rate-limited free model variants with per-minute/daily request caps",
  },
  {
    feature: "Monthly Bundle Plans",
    prorouter: "Fixed-price monthly bundles with explicit metered allowances & opt-in overage",
    openrouter: "Pure pay-as-you-go credit balance",
  },
  {
    feature: "Coding Agent Integrations",
    prorouter: "Cline, Kilo Code, Claude Code, Cursor, OpenCode, Aider",
    openrouter: "Cline, Kilo Code, Cursor, OpenCode, Aider",
  },
];

export default function CompareOpenRouterPage() {
  return (
    <PublicShell>
      <PageHeader
        eyebrow="Gateway Comparison"
        title="ProRouter vs. OpenRouter"
        subtitle="A factual architectural and billing comparison for developers choosing a unified AI API gateway."
        actions={
          <Link
            href="/models"
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-medium text-accent-ink hover:bg-accent2 transition-colors"
          >
            <span>Explore ProRouter Models</span>
            <ArrowRight className="size-3.5" />
          </Link>
        }
      />

      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-6">
        <div className="rounded-xl border border-line bg-panel overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-line bg-panel2 font-mono text-[11px] uppercase tracking-wider text-mut2">
                <th className="py-3.5 px-4 w-56">Dimension</th>
                <th className="py-3.5 px-4 text-accent">ProRouter</th>
                <th className="py-3.5 px-4">OpenRouter</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {ROWS.map((r) => (
                <tr key={r.feature} className="hover:bg-panel2/50">
                  <td className="py-3.5 px-4 font-semibold text-fg align-top">{r.feature}</td>
                  <td className="py-3.5 px-4 text-fg leading-relaxed align-top">{r.prorouter}</td>
                  <td className="py-3.5 px-4 text-mut leading-relaxed align-top">{r.openrouter}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="rounded-xl border border-line bg-panel2 p-5 text-xs text-mut leading-relaxed">
          <strong className="text-fg">Transparency Note:</strong> Feature comparisons reflect publicly documented billing models and ProRouter&apos;s implemented capabilities. Developers who rely on an enormous long-tail marketplace of niche community models may prefer OpenRouter, while teams looking for native INR UPI billing from ₹1, 1M daily free tokens on designated models, and predictable monthly bundles may prefer ProRouter.
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <Link href="/alternatives" className="rounded-lg border border-line bg-panel px-3 py-1.5 font-medium text-fg hover:border-accent/50 hover:text-accent">
            Compare 60+ AI Gateways &amp; Providers →
          </Link>
          <Link href="/free-ai-router" className="rounded-lg border border-accent/40 bg-accent/10 px-3 py-1.5 font-medium text-accent hover:bg-accent/20">
            Free AI Router (1M Tokens/Day) →
          </Link>
          <Link href="/ai-api-india" className="rounded-lg border border-line bg-panel px-3 py-1.5 font-medium text-fg hover:border-accent/50 hover:text-accent">
            INR &amp; UPI AI API India →
          </Link>
        </div>
      </div>
    </PublicShell>
  );
}
