import Link from "next/link";
import type { Metadata } from "next";
import { LegalShell } from "@/components/LegalShell";
import { Badge } from "@/components/ui";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Changelog",
  description: "What's new in ProRouter — routing, billing, promotions and platform changes.",
  path: "/changelog",
});

const releases = [
  {
    version: "0.2.0",
    date: "December 2026",
    tag: "Current",
    tone: "accent" as const,
    items: [
      "Unified OpenAI (/v1/chat/completions, /v1/responses) and Anthropic (/v1/messages) compatible APIs with streaming, thinking blocks, tool calls, and JSON mode.",
      "500+ curated model catalog with smart health-aware provider fallback, per-model route priorities, and real-time TTFT diagnostics.",
      "Daily Free Tier providing 1,000,000 free tokens/day (resetting midnight IST) across DeepSeek V4.1 Flash and Qwen3.8-27B.",
      "AI Text Combo subscription (₹199/mo with ₹100 metered allowance) and prepaid INR/USD wallet starting from ₹1 via Razorpay UPI & cards.",
      "Idempotent Razorpay checkout & signature-verified webhooks with automated reconciliation and immutable ledger entries.",
      "Dashboard with real-time overview, API key management (allowlists, spend caps, rotation), activity log, request inspector, usage analytics, and referrals.",
    ],
  },
  {
    version: "0.1.0",
    date: "October 2026",
    tag: "Initial",
    tone: "neutral" as const,
    items: [
      "Initial launch of the ProRouter API gateway, public model directory, and developer dashboard.",
      "Per-request cost reporting and request IDs across all completions for tracing.",
    ],
  },
];

export default function ChangelogPage() {
  return (
    <LegalShell
      eyebrow="Releases"
      title="Changelog"
      subtitle="Notable changes to the ProRouter platform, newest first."
    >
      <div className="space-y-10">
        {releases.map((r) => (
          <section key={r.version} className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-mono tabular-nums">v{r.version}</h2>
              {r.tag && <Badge tone={r.tone}>{r.tag}</Badge>}
              <span className="whitespace-nowrap font-mono text-[12px] tabular-nums text-mut2">{r.date}</span>
            </div>
            <ul>
              {r.items.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <section className="space-y-3">
        <h2>Stay informed</h2>
        <p>
          Health and incidents are published on the <Link href="/status">status page</Link>. For API details see the{" "}
          <Link href="/docs">documentation</Link>.
        </p>
      </section>
    </LegalShell>
  );
}
