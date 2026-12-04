import type { Metadata } from "next";
import { PublicShell } from "@/components/PublicShell";
import { fetchJson, type PlansApiResponse } from "@/lib/server-api";
import { PricingContent } from "./PricingContent";

export const metadata: Metadata = {
  title: "ProRouter Pricing — Free 1M Daily Tokens, ₹1+ Pay-As-You-Go & ₹199 AI Text Combo",
  description:
    "Start with 1 million free tokens daily, recharge your prepaid AI wallet starting from ₹1, or subscribe to the ₹199/mo ProRouter AI Text Combo across 4 flagship models.",
  keywords: [
    "ProRouter pricing",
    "free AI API",
    "1 million free tokens",
    "₹1 AI wallet recharge",
    "ProRouter AI Text Combo",
    "OpenAI compatible API India",
  ],
  alternates: {
    canonical: "https://www.prorouter.in/pricing",
  },
  openGraph: {
    title: "Flexible Developer Pricing | ProRouter",
    description:
      "1M free daily tokens, pay-as-you-go wallet recharges starting at ₹1, and the ₹199/mo 4-model AI Text Combo.",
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
