"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, Clock, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui";
import { cx } from "@/lib/api";
import {
  DEFAULT_PACKAGES_INR,
  DEFAULT_PACKAGES_USD,
  type PlanModelDetail,
  type PlansApiResponse,
} from "@/lib/server-api";

export function PricingContent({ initialPlans }: { initialPlans: PlansApiResponse | null }) {
  const [currency, setCurrency] = useState<"INR" | "USD">("INR");
  const [plansData, setPlansData] = useState<PlansApiResponse | null>(initialPlans);
  const [signedIn, setSignedIn] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    fetch("/api/plans", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: PlansApiResponse | null) => {
        if (d?.items?.length) setPlansData(d);
      })
      .catch(() => { });

    fetch("/api/auth/me", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.user) setSignedIn(true);
      })
      .catch(() => { });
  }, []);

  const cfg = plansData?.config;
  const dailyAllowance = cfg?.dailyAllowanceTokens ?? 1_000_000;
  const quotaTimezone = cfg?.dailyQuotaTimezone ?? "Asia/Kolkata";
  const passDurationDays = cfg?.passDurationDays ?? 15;
  const passInrRupees = Math.round((cfg?.passPricePaise ?? 10000) / 100);
  const passUsdDollars = ((cfg?.passPriceUsdCents ?? 100) / 100).toFixed(
    (cfg?.passPriceUsdCents ?? 100) % 100 === 0 ? 0 : 2,
  );
  const passPriceLabel = currency === "USD" ? `$${passUsdDollars}` : `₹${passInrRupees}`;
  const freePriceLabel = currency === "USD" ? "$0" : "₹0";

  const freeModels: PlanModelDetail[] =
    cfg?.freeEligibleModelDetails && cfg.freeEligibleModelDetails.length > 0
      ? cfg.freeEligibleModelDetails
      : (cfg?.freeEligibleModels ?? ["deepseek-v4.1-flash", "qwen3.8-27b"]).map((slug) => ({
        slug,
        name: slug,
        status: "active",
      }));

  const passModels: PlanModelDetail[] =
    cfg?.passEligibleModelDetails && cfg.passEligibleModelDetails.length > 0
      ? cfg.passEligibleModelDetails
      : freeModels;

  const modelNamesText = passModels.map((m) => m.name || m.slug).join(" and ");
  const packages = currency === "USD" ? DEFAULT_PACKAGES_USD.slice(0, 4) : DEFAULT_PACKAGES_INR.slice(0, 4);

  const rpmLimit = cfg?.fairUsePolicy?.rpmLimit ?? 60;
  const concurrencyLimit = cfg?.fairUsePolicy?.concurrencyLimit ?? 8;

  const comparisonRows = [
    { feature: "Price", free: "₹0", pass: `₹${passInrRupees} / $${passUsdDollars}` },
    { feature: "Duration", free: "Ongoing (daily reset)", pass: `${passDurationDays} Days` },
    { feature: "Selected AI Models", free: `${freeModels.length} designated models`, pass: `Same ${passModels.length} designated models` },
    { feature: "Token Allowance", free: `${(dailyAllowance / 1_000_000).toFixed(0)}M Tokens / Day`, pass: "No standard daily token cap" },
    { feature: "Eligible Requests", free: "Within daily token allowance", pass: "Unlimited within fair use" },
    { feature: "Eligible Responses", free: "Within daily token allowance", pass: "Unlimited within fair use" },
    { feature: "OpenAI-Compatible API Key", free: "Included", pass: "Included" },
    { feature: "Streaming & Tool Calling", free: "Included", pass: "Included" },
    { feature: "Chat Playground", free: "Included", pass: "Included" },
    { feature: "Usage Analytics", free: "Included", pass: "Included" },
    { feature: "Billing Type", free: "No payment required", pass: "One-time payment" },
    { feature: "Auto-Renewal", free: "No", pass: "No recurring subscription" },
  ];

  const faqItems = [
    {
      q: "How do the 1 million free daily tokens work?",
      a: `Every registered user receives ${dailyAllowance.toLocaleString()} free tokens per day shared across ${modelNamesText}. Usage is tracked server-side per account across all your API keys, Playground sessions, and devices.`,
    },
    {
      q: "When does the daily free allowance reset?",
      a: `Daily free allowances reset automatically at midnight (${quotaTimezone} / IST). Unused daily tokens do not roll over to the next day, and logging out or generating additional API keys cannot reset the daily quota.`,
    },
    {
      q: "Which AI models are included?",
      a: `Both the Free Daily Plan and the ${passDurationDays}-Day Unlimited Pass currently include two admin-configured AI models: ${modelNamesText}. You can see the active model IDs directly on this page and in your Dashboard.`,
    },
    {
      q: `What does the ₹${passInrRupees} / $${passUsdDollars} ${passDurationDays}-Day Unlimited Pass include?`,
      a: `Pay ₹${passInrRupees} (India) or $${passUsdDollars} (International) once to remove the standard ${dailyAllowance.toLocaleString()} daily token cap for ${passDurationDays} days on the same two eligible AI models, with priority routing, API key access, streaming, and Chat Playground.`,
    },
    {
      q: "Does the 15-Day Pass automatically renew or charge recurring fees?",
      a: "No. It is strictly a one-time payment for 15 days from payment confirmation. There are no recurring subscriptions and no automatic charges.",
    },
    {
      q: "Are all models in the catalog included in the 15-Day Pass?",
      a: `No. Only the two designated AI models (${modelNamesText}) are eligible under the ${passDurationDays}-Day Unlimited Pass. Other frontier models in the catalog are billed transparently per token from your prepaid wallet.`,
    },
    {
      q: "What does unlimited usage mean and what technical limits apply?",
      a: `Your standard 1M daily token cap is removed on the two eligible models. To ensure service reliability and upstream provider compliance, normal fair-use safeguards apply (${rpmLimit} requests/min, ${concurrencyLimit} concurrent streams, upstream rate limits, and automated abuse prevention).`,
    },
    {
      q: "What happens when the 15-Day Pass expires?",
      a: `When your ${passDurationDays}-day window ends, your account automatically returns to the Free Plan (${dailyAllowance.toLocaleString()} free tokens/day) without losing any API keys, logs, or remaining wallet balance.`,
    },
    {
      q: "How do I use other premium models on ProRouter?",
      a: "Add pay-as-you-go wallet credits anytime from your Wallet page in INR or USD. Prepaid wallet credits never expire and cover any model in the catalog.",
    },
    {
      q: "How are payments verified and what if a payment fails?",
      a: "Payments are processed via Razorpay with cryptographic HMAC SHA-256 verification and idempotent activation. Cancelled or failed checkouts never activate duplicate passes or debit your account silently.",
    },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:py-16">
      {/* Section A — Hero */}
      <section className="mx-auto max-w-3xl text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-line bg-panel px-3 py-1 font-mono text-[11px] font-medium uppercase tracking-wider text-mut">
          <span>Pricing</span>
          <span className="text-line2">·</span>
          <span>INR &amp; USD</span>
        </div>
        <h1 className="mt-5 text-3xl font-semibold tracking-tight text-fg sm:text-4xl lg:text-[42px] lg:leading-[1.12]">
          Simple, Transparent AI API Pricing
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-[15px] leading-relaxed text-mut sm:text-base">
          Start building with {(dailyAllowance / 1_000_000).toFixed(0)} million free tokens every day. Need more? Unlock
          unlimited access to two selected AI models for {passDurationDays} days for just ₹{passInrRupees}.
        </p>

        {/* Currency Selector */}
        <div className="mt-7 flex flex-col items-center gap-2">
          <div
            role="group"
            aria-label="Billing currency"
            className="inline-flex items-center rounded-lg border border-line bg-panel p-1"
          >
            <button
              type="button"
              onClick={() => setCurrency("INR")}
              className={cx(
                "cursor-pointer rounded-md px-4 py-1.5 font-mono text-xs font-medium transition-colors",
                currency === "INR" ? "bg-accent text-accent-ink" : "text-mut hover:text-fg",
              )}
            >
              India · ₹ INR
            </button>
            <button
              type="button"
              onClick={() => setCurrency("USD")}
              className={cx(
                "cursor-pointer rounded-md px-4 py-1.5 font-mono text-xs font-medium transition-colors",
                currency === "USD" ? "bg-accent text-accent-ink" : "text-mut hover:text-fg",
              )}
            >
              International · $ USD
            </button>
          </div>
          <span className="text-[12px] text-mut2">
            {currency === "INR"
              ? "UPI, RuPay, NetBanking & Cards via Razorpay"
              : "International Cards (Visa, Mastercard, Amex) via Razorpay"}
          </span>
        </div>
      </section>

      {/* Section B — Two Primary Pricing Cards */}
      <section className="mx-auto mt-10 grid max-w-4xl gap-6 md:grid-cols-2">
        {/* Card 1: FREE */}
        <div className="flex flex-col rounded-2xl border border-line bg-panel p-7">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-mut">
              Free
            </span>
            <Badge tone="neutral">Daily Quota</Badge>
          </div>

          <div className="mt-4 flex items-baseline gap-2">
            <span className="font-mono text-4xl font-semibold tracking-tight text-fg tabular-nums">
              {freePriceLabel}
            </span>
            <span className="text-sm text-mut2">Completely Free</span>
          </div>
          <p className="mt-1.5 font-mono text-xs font-medium text-accent">
            1 Million Tokens / Day
          </p>
          <p className="mt-3 text-[13.5px] leading-relaxed text-mut">
            Get free access to two selected AI models with a daily allowance of 1 million tokens per account.
          </p>

          {/* Dynamic Eligible Model Pills */}
          <div className="mt-4 rounded-xl border border-line bg-ink2/60 p-3">
            <div className="font-mono text-[10px] uppercase tracking-wider text-mut2">
              Included AI Models ({freeModels.length})
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {freeModels.map((m) => (
                <Link
                  key={m.slug}
                  href={`/models/${m.slug}`}
                  className="inline-flex items-center rounded-md border border-line2 bg-panel px-2 py-1 font-mono text-[11px] text-fg transition-colors hover:border-accent/40 hover:text-accent"
                >
                  {m.name}
                </Link>
              ))}
            </div>
          </div>

          <ul className="mt-6 flex-1 space-y-2.5 border-t border-line pt-5 text-[13.5px] text-mut">
            {[
              "1,000,000 free tokens per day",
              "Access to two selected AI models",
              "OpenAI-compatible API access & streaming",
              "Chat Playground & Usage analytics",
              `Automatic daily reset (${quotaTimezone} IST)`,
              "No payment required · No recurring fees",
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <Check className="mt-0.5 size-4 shrink-0 text-accent" strokeWidth={2} />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <Link
            href={signedIn ? "/dashboard/keys" : "/signup"}
            className="mt-7 inline-flex h-11 w-full items-center justify-center rounded-lg border border-line2 bg-panel2 px-5 text-sm font-medium text-fg transition-colors hover:border-accent/50 hover:text-accent"
          >
            Get Started Free
          </Link>
        </div>

        {/* Card 2: 15-DAY UNLIMITED PASS */}
        <div className="flex flex-col rounded-2xl border border-accent/55 bg-panel p-7">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-fg">
              15-Day Unlimited Pass
            </span>
            <Badge tone="accent">Recommended · One-Time</Badge>
          </div>

          <div className="mt-4 flex items-baseline gap-2.5">
            <span className="font-mono text-4xl font-semibold tracking-tight text-fg tabular-nums">
              {passPriceLabel}
            </span>
            <span className="text-xs font-mono text-mut2">
              / {currency === "INR" ? `$${passUsdDollars} Global` : `₹${passInrRupees} India`}
            </span>
          </div>
          <p className="mt-1.5 font-mono text-xs font-medium text-accent">
            {passDurationDays} Days · Two Premium AI Models · Unlimited Usage
          </p>
          <p className="mt-3 text-[13.5px] leading-relaxed text-mut">
            Need more than the daily free allowance? Unlock unlimited eligible usage on the same two AI models for{" "}
            {passDurationDays} days with one simple payment.
          </p>

          {/* Dynamic Eligible Model Pills */}
          <div className="mt-4 rounded-xl border border-line bg-ink2/60 p-3">
            <div className="font-mono text-[10px] uppercase tracking-wider text-mut2">
              Eligible Pass Models ({passModels.length})
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {passModels.map((m) => (
                <Link
                  key={m.slug}
                  href={`/models/${m.slug}`}
                  className="inline-flex items-center rounded-md border border-line2 bg-panel px-2 py-1 font-mono text-[11px] text-fg transition-colors hover:border-accent/40 hover:text-accent"
                >
                  {m.name}
                </Link>
              ))}
            </div>
          </div>

          <ul className="mt-6 flex-1 space-y-2.5 border-t border-line pt-5 text-[13.5px] text-mut">
            {[
              `${passDurationDays}-day access from payment confirmation`,
              "No standard 1,000,000 daily token cap on eligible models",
              "Unlimited eligible requests & responses",
              "API key access, streaming & Chat Playground",
              "Usage analytics & priority request handling",
              "One-time payment — no automatic recurring subscription",
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <Check className="mt-0.5 size-4 shrink-0 text-accent" strokeWidth={2} />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <Link
            href={`/dashboard/subscriptions?plan=pro-unlimited&currency=${currency}`}
            className="mt-7 inline-flex h-11 w-full items-center justify-center rounded-lg bg-accent px-5 text-sm font-medium text-accent-ink transition-colors hover:bg-accent2"
          >
            Unlock {passDurationDays} Days ({passPriceLabel})
          </Link>
        </div>
      </section>

      {/* Transparent Fair-Use & Eligibility Notice */}
      <div className="mx-auto mt-6 flex max-w-4xl items-start gap-3 rounded-xl border border-line bg-panel px-4 py-3 text-[12.5px] leading-relaxed text-mut">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
        <p>
          <strong className="font-medium text-fg">Fair-Use &amp; Model Scope:</strong> The {passDurationDays}-Day
          Unlimited Pass removes the standard 1M daily token allowance specifically for the two selected models shown
          above, subject to fair-use safeguards ({rpmLimit} RPM, {concurrencyLimit} concurrent streams, upstream
          provider rate limits, and automated abuse prevention). All other catalog models use pay-as-you-go wallet
          credits.
        </p>
      </div>

      {/* Section C — Free vs Paid Comparison */}
      <section className="mx-auto mt-16 max-w-4xl">
        <div className="mb-6 text-center">
          <h2 className="text-2xl font-semibold tracking-tight text-fg">Free vs. 15-Day Unlimited Pass</h2>
          <p className="mt-1.5 text-sm text-mut">Side-by-side breakdown of quotas, models, and billing behavior.</p>
        </div>
        <div className="overflow-x-auto rounded-2xl border border-line bg-panel">
          <table className="w-full min-w-[540px] border-collapse text-left text-[13.5px]">
            <thead>
              <tr className="border-b border-line bg-ink2/60">
                <th className="px-5 py-3.5 font-medium text-fg">Feature</th>
                <th className="px-5 py-3.5 font-medium text-fg">Free</th>
                <th className="px-5 py-3.5 font-medium text-accent">15-Day Pass</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {comparisonRows.map((row) => (
                <tr key={row.feature} className="transition-colors hover:bg-white/[0.03]">
                  <td className="px-5 py-3 font-medium text-fg">{row.feature}</td>
                  <td className="px-5 py-3 text-mut">{row.free}</td>
                  <td className="px-5 py-3 text-fg">{row.pass}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section D — How It Works */}
      <section className="mx-auto mt-16 max-w-4xl">
        <div className="mb-6 text-center">
          <h2 className="text-2xl font-semibold tracking-tight text-fg">How It Works</h2>
          <p className="mt-1.5 text-sm text-mut">Start building in under two minutes with an OpenAI-compatible key.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            {
              step: "01",
              title: "Create an account & API key",
              body: "Sign up free and generate an API key from your dashboard to call /v1/chat/completions or use the Playground.",
            },
            {
              step: "02",
              title: "Use 1M free tokens every day",
              body: `Your account gets ${(dailyAllowance / 1_000_000).toFixed(0)} million free tokens every day across ${freeModels.length} selected AI models, resetting at midnight IST.`,
            },
            {
              step: "03",
              title: `Unlock ${passDurationDays} days anytime`,
              body: `Pay ₹${passInrRupees} or $${passUsdDollars} once for ${passDurationDays} days of unlimited eligible usage without daily token caps or auto-renewal.`,
            },
          ].map((item) => (
            <div key={item.step} className="rounded-xl border border-line bg-panel p-5">
              <div className="font-mono text-xs font-semibold text-accent">STEP {item.step}</div>
              <h3 className="mt-2 text-[15px] font-semibold text-fg">{item.title}</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-mut">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Secondary Section — Prepaid Pay-As-You-Go Wallet Packs for All Other Catalog Models */}
      <section className="mx-auto mt-16 max-w-4xl rounded-2xl border border-line bg-panel p-6 sm:p-7">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-mut2">
              <Clock className="size-3.5 text-accent" />
              <span>Pay-As-You-Go Wallet Credits</span>
            </div>
            <h2 className="mt-1 text-lg font-semibold text-fg">Need access to other frontier models?</h2>
            <p className="mt-1 text-[13px] text-mut">
              Add non-expiring wallet credits in {currency} to run any other model in the catalog at transparent per-token
              pricing.
            </p>
          </div>
          <Link
            href={`/dashboard/wallet?currency=${currency}`}
            className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg border border-line2 px-4 text-xs font-medium text-fg transition-colors hover:border-accent/50 hover:text-accent"
          >
            Open Wallet
          </Link>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {packages.map((pkg) => (
            <Link
              key={pkg.slug}
              href={`/dashboard/wallet?package=${pkg.slug}&currency=${currency}`}
              className="flex flex-col justify-between rounded-xl border border-line bg-ink2/50 p-4 transition-colors hover:border-accent/40"
            >
              <div>
                <div className="text-xs font-medium text-mut">{pkg.name}</div>
                <div className="mt-1 font-mono text-xl font-semibold text-fg tabular-nums">{pkg.priceFormatted}</div>
              </div>
              <div className="mt-2 text-[11.5px] text-mut2">
                {pkg.bonusPaise > 0 ? `Includes ${pkg.totalFormatted} total credits` : "100% wallet credit"}
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Section E — FAQ */}
      <section className="mx-auto mt-16 max-w-4xl">
        <div className="mb-6 text-center">
          <h2 className="text-2xl font-semibold tracking-tight text-fg">Frequently Asked Questions</h2>
          <p className="mt-1.5 text-sm text-mut">
            Clear answers on daily quotas, pass rules, model scope, and Razorpay billing.
          </p>
        </div>
        <div className="divide-y divide-line rounded-2xl border border-line bg-panel">
          {faqItems.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left text-[14px] font-medium text-fg transition-colors hover:text-accent"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={cx("size-4 shrink-0 text-mut transition-transform duration-200", isOpen && "rotate-180")}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 text-[13.5px] leading-relaxed text-mut">{item.a}</div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <p className="mt-10 text-center text-[12.5px] text-mut2">
        Prices exclude applicable taxes. See{" "}
        <Link href="/refund" className="text-accent hover:underline">
          refund policy
        </Link>{" "}
        and{" "}
        <Link href="/terms" className="text-accent hover:underline">
          terms of service
        </Link>
        .
      </p>
    </div>
  );
}
