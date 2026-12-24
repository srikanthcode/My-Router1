import type { Metadata } from "next";
import { PublicShell } from "@/components/PublicShell";
import { fetchJson, type PlansApiResponse } from "@/lib/server-api";
import { PricingContent } from "./PricingContent";

export const metadata: Metadata = {
  title: "ProRouter Pricing — Free 1M Daily Tokens, ₹1 Launch Offer, ₹1+ UPI & Combo Plans",
  description:
    "Start free with 1M daily tokens, claim 30-day 1M-context deepseek-v4.1-flash-1214-free for ₹1, recharge via UPI from ₹1, or choose Text Combo 4 (₹100/mo) and Text Combo 10 (₹300/mo).",
  keywords: [
    "ProRouter pricing",
    "free AI API",
    "1 million free tokens",
    "₹1 AI wallet recharge UPI",
    "DeepSeek V4.1 Flash 1214 ₹1 offer",
    "Text Combo 4 ₹100",
    "Text Combo 10 ₹300",
    "AI API pricing in INR",
  ],
  alternates: {
    canonical: "https://www.prorouter.in/pricing",
  },
  openGraph: {
    title: "Transparent INR & USD Developer Pricing | ProRouter",
    description:
      "1M free daily tokens, ₹1 deepseek-v4.1-flash-1214-free launch pass, ₹1+ UPI wallet recharge, Text Combo 4 (₹100/mo), and Text Combo 10 (₹300/mo).",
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
