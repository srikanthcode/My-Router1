import type { Metadata } from "next";
import { PublicShell } from "@/components/PublicShell";
import { fetchJson, type PlansApiResponse } from "@/lib/server-api";
import { PricingContent } from "./PricingContent";

export const metadata: Metadata = {
  title: "ProRouter Pricing — 1M Free Daily Tokens & ₹100 15-Day Unlimited Pass",
  description:
    "Start building with 1 million free tokens every day across two selected AI models, or unlock unlimited eligible usage for 15 days for ₹100 / $1 with a simple one-time pass.",
  keywords: [
    "ProRouter pricing",
    "free AI API",
    "1 million free tokens",
    "AI model pass",
    "OpenAI compatible API India",
    "₹100 AI API",
  ],
  alternates: {
    canonical: "https://www.prorouter.in/pricing",
  },
  openGraph: {
    title: "Simple, Transparent AI API Pricing | ProRouter",
    description:
      "Start with 1 million free tokens every day, or unlock 15 days of unlimited access to two selected AI models for ₹100 / $1.",
    url: "https://www.prorouter.in/pricing",
    siteName: "ProRouter",
    type: "website",
  },
};

export const dynamic = "force-dynamic";

export default async function PricingPage() {
  const plansData = await fetchJson<PlansApiResponse>("/plans").catch(() => null);

  return (
    <PublicShell>
      <PricingContent initialPlans={plansData} />
    </PublicShell>
  );
}
