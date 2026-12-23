"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Check,
  ChevronDown,
  Clock,
  Cpu,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { Badge, Button, Card, Input, Modal, useToast } from "@/components/ui";
import { cx } from "@/lib/api";
import { DEFAULT_USD_TO_INR_RATE } from "@/lib/pricing-engine";
import {
  DEFAULT_PLANS,
  DEFAULT_PLANS_USD,
  type PlanModelDetail,
  type PlansApiResponse,
  type PlanSummary,
} from "@/lib/server-api";

interface RechargeQuoteResponse {
  supported: boolean;
  usdCheckoutSupported?: boolean;
  reason?: string;
  currency: "INR" | "USD";
  baseAmountMinor: number;
  baseFormatted: string;
  discountPaise: number;
  bonusPaise: number;
  taxPercent: number;
  taxPaise: number;
  gatewayFeePercent: number;
  gatewayFeePaise: number;
  totalPayableMinor: number;
  totalPayableFormatted: string;
  walletCreditMinor: number;
  walletCreditFormatted: string;
  walletCreditPaise: number;
  usdToInrRate: number;
  couponCode: string | null;
  supportedPaymentMethods: Array<{ id: string; label: string; supported: boolean }>;
}

const QUICK_AMOUNTS_INR = [1, 5, 10, 20, 50, 100, 200, 500, 1000];
const QUICK_AMOUNTS_USD = [1, 2, 5, 10, 25, 50];

function formatCurrencyMinor(minor: number, currency: "INR" | "USD"): string {
  return `${currency === "USD" ? "$" : "₹"}${(minor / 100).toFixed(2)}`;
}

function convertPaiseToUsdCents(paise: number, usdRate: number): number {
  if (paise <= 0) return 0;
  return Math.max(100, Math.ceil(paise / usdRate));
}

const DEFAULT_COMBO_MODELS: PlanModelDetail[] = [
  { slug: "deepseek-v4.1-flash", name: "DeepSeek V4.1 Flash", status: "active" },
  { slug: "qwen3.8-27b", name: "Qwen3.8-27B", status: "active" },
  { slug: "glm-5.3-flash", name: "GLM-5.3 Flash", status: "active" },
  { slug: "gpt-oss-20b", name: "GPT-OSS 20B", status: "active" },
];

export function PricingContent({ initialPlans }: { initialPlans: PlansApiResponse | null }) {
  const toast = useToast();
  const [currency, setCurrency] = useState<"INR" | "USD">("INR");
  const [plansData, setPlansData] = useState<PlansApiResponse | null>(initialPlans);
  const [signedIn, setSignedIn] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // Custom recharge calculator state (starts at ₹1 in INR or $1 in USD)
  const [customRupeesInput, setCustomRupeesInput] = useState("1");
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState("");
  const [quote, setQuote] = useState<RechargeQuoteResponse | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);

  // Business custom plan inquiry modal state
  const [inquiryOpen, setInquiryOpen] = useState(false);
  const [inquirySubmitting, setInquirySubmitting] = useState(false);
  const [inquiryDone, setInquiryDone] = useState(false);
  const [inqName, setInqName] = useState("");
  const [inqEmail, setInqEmail] = useState("");
  const [inqCompany, setInqCompany] = useState("");
  const [inqBudget, setInqBudget] = useState("₹25,000+ / month");
  const [inqUseCase, setInqUseCase] = useState("");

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

  // Fetch live recharge quote whenever amount, currency, or coupon changes
  useEffect(() => {
    const num = Number(customRupeesInput);
    if (!Number.isFinite(num) || num <= 0) {
      setQuote(null);
      setQuoteError("Enter at least ₹1 (or $1 in USD mode).");
      return;
    }
    const minor = Math.round(num * 100);
    if (minor < 100) {
      setQuote(null);
      setQuoteError(`Minimum custom recharge is ${currency === "USD" ? "$1.00" : "₹1.00"}.`);
      return;
    }

    const ctrl = new AbortController();
    setQuoteLoading(true);
    setQuoteError(null);
    const qs = new URLSearchParams({
      amountPaise: String(minor),
      currency,
      ...(appliedCoupon ? { couponCode: appliedCoupon } : {}),
    });

    fetch(`/api/wallet/recharge/quote?${qs.toString()}`, {
      cache: "no-store",
      signal: ctrl.signal,
    })
      .then(async (r) => {
        const body = await r.json().catch(() => ({}));
        if (!r.ok) {
          throw new Error(body?.error?.message || "Could not calculate recharge quote.");
        }
        return body as RechargeQuoteResponse;
      })
      .then((q) => {
        setQuote(q);
        setQuoteError(
          q.supported === false
            ? q.reason ||
            (currency === "USD" && q.usdCheckoutSupported === false
              ? "USD / International cards pending activation — pay in INR (UPI / Domestic Cards / NetBanking)."
              : "Amount is outside gateway limits.")
            : null,
        );
      })
      .catch((err: unknown) => {
        if ((err as { name?: string })?.name === "AbortError") return;
        setQuote(null);
        setQuoteError(err instanceof Error ? err.message : "Could not calculate recharge quote.");
      })
      .finally(() => setQuoteLoading(false));

    return () => ctrl.abort();
  }, [customRupeesInput, currency, appliedCoupon]);

  const cfg = plansData?.config as (PlansApiResponse["config"] & { usdCheckoutSupported?: boolean }) | undefined;
  const dailyAllowance = cfg?.dailyAllowanceTokens ?? 1_000_000;
  const quotaTimezone = cfg?.dailyQuotaTimezone ?? "Asia/Kolkata";
  const usdRate = quote?.usdToInrRate ?? cfg?.usdToInrRate ?? DEFAULT_USD_TO_INR_RATE;
  const usdCheckoutSupported =
    quote?.usdCheckoutSupported === false || cfg?.usdCheckoutSupported === false
      ? false
      : (quote?.usdCheckoutSupported ?? cfg?.usdCheckoutSupported);
  const isUsdCheckoutBlocked = currency === "USD" && (usdCheckoutSupported === false || quote?.supported === false);

  const freeModels: PlanModelDetail[] =
    cfg?.freeEligibleModelDetails && cfg.freeEligibleModelDetails.length > 0
      ? cfg.freeEligibleModelDetails
      : (cfg?.freeEligibleModels ?? ["deepseek-v4.1-flash", "qwen3.8-27b"]).map((slug) => ({
        slug,
        name: slug,
        status: "active",
      }));

  const comboModels: PlanModelDetail[] =
    cfg?.textCombo4ModelDetails && cfg.textCombo4ModelDetails.length > 0
      ? cfg.textCombo4ModelDetails
      : cfg?.textComboModelDetails && cfg.textComboModelDetails.length > 0
        ? cfg.textComboModelDetails
        : DEFAULT_COMBO_MODELS;

  const fallbackPlans = currency === "USD" ? DEFAULT_PLANS_USD : DEFAULT_PLANS;
  const plans: PlanSummary[] =
    plansData?.items && plansData.items.length > 0
      ? plansData.items.map((p) => {
        if (currency === "USD") {
          const usdCents = p.priceUsdCents ?? convertPaiseToUsdCents(p.pricePaise, usdRate);
          return {
            ...p,
            currency: "USD",
            priceFormatted: p.isCustom ? "Custom" : usdCents === 0 ? "$0" : `$${(usdCents / 100).toFixed(usdCents % 100 === 0 ? 0 : 2)}`,
          };
        }
        return p;
      })
      : fallbackPlans;

  const comboPlan =
    plans.find((p) => p.slug === "text-combo-4") ??
    plans.find((p) => p.slug === "ai-text-combo") ??
    fallbackPlans.find((p) => p.slug === "text-combo-4")!;
  const comboAllowanceRupees = Math.round((comboPlan.monthlyAllowancePaise ?? cfg?.textCombo4AllowancePaise ?? cfg?.textComboAllowancePaise ?? 6000) / 100);
  const freeModelNames = freeModels.map((m) => m.name || m.slug).join(" and ");

  const quickButtons = currency === "USD" ? QUICK_AMOUNTS_USD : QUICK_AMOUNTS_INR;
  const parsedMajor = Number(customRupeesInput);
  const validRechargeMajor = Number.isFinite(parsedMajor) && parsedMajor >= 1;
  const walletDeepLink = `/dashboard/wallet?customAmount=${validRechargeMajor ? parsedMajor : 1}&currency=${currency}${appliedCoupon ? `&coupon=${encodeURIComponent(appliedCoupon)}` : ""
    }`;

  const faqItems = [
    {
      q: "Can I really start pay-as-you-go with just ₹1?",
      a: "Yes. ProRouter supports custom prepaid wallet recharges starting from ₹1 (100 paise) in INR via Razorpay UPI, RuPay, cards, or NetBanking. Your wallet balance never expires and is billed per million tokens consumed.",
    },
    {
      q: `How does the ${comboPlan.priceFormatted} ${comboPlan.name} plan work?`,
      a: `The ${comboPlan.priceFormatted}/month ${comboPlan.name} grants ${comboPlan.freeRpm} RPM and ${comboPlan.concurrency} concurrent streams with a ₹${comboAllowanceRupees} metered monthly usage pool shared across ${comboModels.length} eligible text models (${comboModels.map((m) => m.name).join(", ")}) — including native tool calling.`,
    },
    {
      q: "What happens if my ₹199 combo allowance finishes before the 30-day cycle ends?",
      a: "By default, wallet overage is OFF so you are never charged unexpectedly. Requests stop cleanly with a clear limit message, and you can either opt in to Pay-As-You-Go Wallet Overage in Dashboard -> Subscriptions or recharge your wallet.",
    },
    {
      q: "How do the 1 million free daily tokens work?",
      a: `Every registered user gets ${dailyAllowance.toLocaleString()} free tokens per day shared across ${freeModelNames}. Usage is tracked per user account across all API keys and resets automatically at midnight (${quotaTimezone}).`,
    },
    {
      q: "What is the difference between Prepaid Wallet Credits and Monthly Subscriptions?",
      a: "Prepaid Wallet Credits work across every model in the catalog and never expire. Monthly Subscriptions bundle higher RPM, queue priority, and a separate metered monthly allowance pool on eligible models for a 30-day period.",
    },
    {
      q: "Are there silent price changes or forced auto-renewals?",
      a: "No. Your purchased period stays locked at the exact price, duration, and allowance active at checkout. Auto-renewal and wallet overage remain explicit opt-in toggles inside your subscription settings.",
    },
  ];

  async function submitBusinessInquiry(e: React.FormEvent) {
    e.preventDefault();
    if (!inqName.trim() || !inqEmail.trim() || !inqUseCase.trim()) {
      toast.push("Please fill in your name, work email, and workload details.", "error");
      return;
    }
    setInquirySubmitting(true);
    try {
      const res = await fetch("/api/subscriptions/business-inquiry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: inqName.trim(),
          email: inqEmail.trim(),
          company: inqCompany.trim(),
          expectedMonthlyBudget: inqBudget.trim(),
          useCase: inqUseCase.trim(),
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.error?.message || "Failed to submit inquiry.");
      }
      setInquiryDone(true);
      toast.push("Business inquiry received. Our team will respond via email.", "success");
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Could not send inquiry.", "error");
    } finally {
      setInquirySubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
      {/* 1. Hero Section */}
      <header className="mx-auto max-w-3xl text-center">
        <div className="mb-3 inline-flex items-center rounded-md border border-line bg-panel2 px-3 py-1 font-mono text-[11px] uppercase tracking-[0.12em] text-accent">
          Transparent Token Billing
        </div>
        <h1 className="text-3xl font-semibold tracking-tight text-fg sm:text-5xl">
          Simple, Predictable AI API Pricing
        </h1>
        <p className="mt-4 text-base leading-relaxed text-mut sm:text-lg">
          Start free with {dailyAllowance.toLocaleString()} tokens/day, recharge your wallet from{" "}
          <strong className="font-semibold text-fg">₹1</strong>, or subscribe to{" "}
          <strong className="font-semibold text-fg">{comboPlan.name} ({comboPlan.priceFormatted}/mo)</strong>.
        </p>

        {/* Currency Switcher + Quick Jump CTAs */}
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <div
            className="inline-flex items-center rounded-lg border border-line bg-panel2 p-1"
            role="group"
            aria-label="Billing currency"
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
              Global · $ USD
            </button>
          </div>

          <a
            href="#custom-recharge"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-panel px-4 text-xs font-medium text-fg transition-colors hover:bg-panel2"
          >
            <Wallet className="size-3.5 text-accent" />
            <span>Pay-As-You-Go from {currency === "USD" ? "$1" : "₹1"}</span>
          </a>

          <Link
            href="/pricing-calculator"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-panel px-4 text-xs font-medium text-fg transition-colors hover:bg-panel2"
          >
            Cost Calculator
          </Link>

          <a
            href="#ai-text-combo"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-4 text-xs font-medium text-accent-ink transition-colors hover:bg-accent2"
          >
            <span>Explore {comboPlan.priceFormatted} Combo</span>
            <ArrowRight className="size-3.5" />
          </a>
        </div>

        {isUsdCheckoutBlocked && (
          <div className="mx-auto mt-5 flex max-w-2xl flex-wrap items-center justify-between gap-3 rounded-xl border border-warn/50 bg-warn/10 px-4 py-3 text-left text-xs">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" />
              <span className="text-fg">
                <strong>USD / International cards pending activation</strong> — pay in INR (UPI / Domestic Cards / NetBanking).
              </span>
            </div>
            <Button size="sm" onClick={() => setCurrency("INR")}>
              Switch to INR (₹)
            </Button>
          </div>
        )}
      </header>

      {/* 2. Pay Only for What You Use — Custom Recharge Widget (₹1 Minimum) */}
      <section id="custom-recharge" className="mt-14 scroll-mt-20">
        <div className="rounded-2xl border border-line bg-panel p-6 sm:p-8">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-7 space-y-5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="accent">Pay Only for What You Use</Badge>
                  <span className="font-mono text-xs text-mut2">Minimum top-up: {currency === "USD" ? "$1" : "₹1"}</span>
                </div>
                <h2 className="mt-2.5 text-2xl font-semibold tracking-tight text-fg">
                  Custom Prepaid Wallet Recharge
                </h2>
                <p className="mt-1.5 text-[14px] leading-relaxed text-mut">
                  Start with as little as {currency === "USD" ? "$1" : "₹1"}. Add any amount to your ProRouter wallet and
                  access AI models with transparent, per-token billing and permanent credit rollover.
                </p>
              </div>

              {/* Quick Select Buttons */}
              <div>
                <div className="mb-2 text-xs font-medium text-mut">Quick Select Amount ({currency})</div>
                <div className="flex flex-wrap gap-2">
                  {quickButtons.map((amt) => {
                    const active = Number(customRupeesInput) === amt;
                    return (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setCustomRupeesInput(String(amt))}
                        className={cx(
                          "cursor-pointer rounded-lg border px-3.5 py-2 font-mono text-xs font-semibold transition-colors tabular-nums",
                          active
                            ? "border-accent bg-accent/15 text-accent"
                            : "border-line2 bg-ink2/60 text-fg hover:border-accent/40 hover:text-accent",
                        )}
                      >
                        {currency === "USD" ? `$${amt}` : `₹${amt.toLocaleString("en-IN")}`}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Custom Input & Optional Coupon */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="pricing-custom-amount" className="text-xs font-medium text-mut">
                    Custom Amount ({currency === "USD" ? "USD $" : "INR ₹"})
                  </label>
                  <div className="relative mt-1">
                    <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-sm text-mut2">
                      {currency === "USD" ? "$" : "₹"}
                    </span>
                    <input
                      id="pricing-custom-amount"
                      type="number"
                      min={1}
                      step="1"
                      value={customRupeesInput}
                      onChange={(e) => setCustomRupeesInput(e.target.value)}
                      className="h-10 w-full rounded-lg border border-line2 bg-ink2/60 pl-7 pr-3 font-mono text-sm text-fg focus:border-accent focus:outline-none"
                      placeholder="1"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="pricing-coupon" className="text-xs font-medium text-mut">
                    Promo / Coupon Code (Optional)
                  </label>
                  <div className="mt-1 flex gap-2">
                    <Input
                      id="pricing-coupon"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="e.g. LAUNCH20"
                      className="font-mono text-xs uppercase"
                    />
                    <Button
                      size="sm"
                      variant="secondary"
                      type="button"
                      onClick={() => setAppliedCoupon(couponInput.trim().toUpperCase())}
                    >
                      Apply
                    </Button>
                  </div>
                </div>
              </div>

              {/* Payment Method Badges */}
              <div className="rounded-xl border border-line bg-ink2/40 p-3.5">
                <div className="text-[11px] font-mono uppercase tracking-wider text-mut2">
                  Supported Razorpay Payment Methods
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(quote?.supportedPaymentMethods ??
                    (currency === "INR"
                      ? [
                        { id: "upi", label: "UPI (GPay, PhonePe, Paytm, BHIM)", supported: true },
                        { id: "rupay", label: "RuPay Debit Cards", supported: true },
                        { id: "card", label: "Debit & Credit Cards", supported: true },
                        { id: "netbanking", label: "NetBanking", supported: true },
                      ]
                      : [{ id: "card", label: "International Cards (Visa, Mastercard, Amex)", supported: !isUsdCheckoutBlocked }])
                  ).map((m) => {
                    const supported = m.supported !== false && !(currency === "USD" && usdCheckoutSupported === false);
                    return (
                      <span
                        key={m.id}
                        className={cx(
                          "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11.5px]",
                          supported
                            ? "border-line2 bg-panel text-mut"
                            : "border-warn/40 bg-warn/10 text-warn",
                        )}
                      >
                        {supported ? <Check className="size-3 text-good" /> : <Clock className="size-3 text-warn" />}
                        {m.label}
                        {!supported ? " (pending)" : ""}
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Live Recharge Summary */}
            <div className="lg:col-span-5 rounded-xl border border-line2 bg-ink2/60 p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-line pb-3">
                <span className="font-mono text-xs font-semibold uppercase tracking-wider text-fg">
                  Live Recharge Summary
                </span>
                <Badge tone={quoteError ? "bad" : "good"}>
                  {quoteLoading ? "Calculating..." : quoteError ? "Check Amount" : "Ready"}
                </Badge>
              </div>

              {quoteError ? (
                <div className="rounded-lg border border-bad/30 bg-bad/10 p-3 text-xs text-bad">{quoteError}</div>
              ) : (
                <dl className="space-y-2.5 text-[13px]">
                  <div className="flex justify-between">
                    <dt className="text-mut">Selected Recharge</dt>
                    <dd className="font-mono font-semibold text-fg">
                      {quote?.baseFormatted ?? `${currency === "USD" ? "$" : "₹"}${validRechargeMajor ? parsedMajor : 1}`}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-mut">Tax ({quote?.taxPercent ?? 0}%)</dt>
                    <dd className="font-mono text-fg">
                      {formatCurrencyMinor(quote ? quote.taxPaise : 0, currency)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-mut">Gateway Fee ({quote?.gatewayFeePercent ?? 0}%)</dt>
                    <dd className="font-mono text-fg">
                      {formatCurrencyMinor(quote ? quote.gatewayFeePaise : 0, currency)}
                    </dd>
                  </div>
                  {(quote?.discountPaise ?? 0) > 0 && (
                    <div className="flex justify-between text-good">
                      <dt>Coupon Discount ({quote?.couponCode})</dt>
                      <dd className="font-mono">-{formatCurrencyMinor(quote!.discountPaise, currency)}</dd>
                    </div>
                  )}
                  {(quote?.bonusPaise ?? 0) > 0 && (
                    <div className="flex justify-between text-accent">
                      <dt>Bonus Credits</dt>
                      <dd className="font-mono">+{formatCurrencyMinor(quote!.bonusPaise, currency)}</dd>
                    </div>
                  )}
                  <div className="border-t border-line pt-2.5 flex justify-between text-sm font-semibold">
                    <dt className="text-fg">Payable Amount</dt>
                    <dd className="font-mono text-fg">{quote?.totalPayableFormatted ?? `${currency === "USD" ? "$" : "₹"}${validRechargeMajor ? parsedMajor : 1}`}</dd>
                  </div>
                  <div className="flex justify-between text-sm font-semibold">
                    <dt className="text-accent">Wallet Credit Added</dt>
                    <dd className="font-mono text-good">
                      {quote?.walletCreditFormatted ?? `${currency === "USD" ? "$" : "₹"}${validRechargeMajor ? parsedMajor : 1}`}
                    </dd>
                  </div>
                </dl>
              )}

              {isUsdCheckoutBlocked ? (
                <Button className="w-full" onClick={() => setCurrency("INR")}>
                  <span>Pay in INR (USD pending activation)</span>
                  <ArrowRight className="size-4 ml-1.5" />
                </Button>
              ) : (
                <Link
                  href={signedIn ? walletDeepLink : `/login?next=${encodeURIComponent(walletDeepLink)}`}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-accent px-5 text-sm font-medium text-accent-ink transition-colors hover:bg-accent2"
                >
                  <span>
                    {signedIn
                      ? `Recharge ${quote?.baseFormatted ?? `${currency === "USD" ? "$" : "₹"}${validRechargeMajor ? parsedMajor : 1}`} Now`
                      : "Sign In to Recharge Wallet"}
                  </span>
                  <ArrowRight className="size-4" />
                </Link>
              )}
              <p className="text-[11px] text-center text-mut2">
                Instant Razorpay server-verified credit · Unused balance never expires
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Featured Four-Model Combo Plan (₹199/mo) */}
      <section id="ai-text-combo" className="mt-14 scroll-mt-20">
        <div className="rounded-2xl border border-accent/50 bg-panel p-6 sm:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-2xl space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="accent">Featured Value Plan</Badge>
                <span className="rounded-full border border-good/30 bg-good/10 px-2.5 py-0.5 font-mono text-[11px] text-good">
                  Tool Calling Ready · Paid Grade Providers
                </span>
              </div>
              <h2 className="text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
                {comboPlan.name} — {comboPlan.priceFormatted}/{comboPlan.period}
              </h2>
              <p className="text-[14px] leading-relaxed text-mut">
                Get unified API, Playground, and coding-agent access to {comboModels.length} included text models with a{" "}
                <strong className="text-fg">₹{comboAllowanceRupees} metered monthly usage allowance</strong> per{" "}
                {comboPlan.durationDays ?? 30}-day billing period, {comboPlan.freeRpm} RPM, and {comboPlan.concurrency} concurrent streams.
              </p>

              {/* Combo Model Cards */}
              <div className="grid gap-2.5 pt-2 sm:grid-cols-2">
                {comboModels.map((m) => (
                  <Link
                    key={m.slug}
                    href={`/models/${m.slug}`}
                    className="flex items-center justify-between rounded-xl border border-line bg-panel2 px-3.5 py-2.5 transition-colors hover:border-accent/50"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Cpu className="size-4 shrink-0 text-accent" />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-fg">{m.name}</div>
                        <div className="truncate font-mono text-[11px] text-mut2">{m.slug}</div>
                      </div>
                    </div>
                    <Badge tone="good">Included</Badge>
                  </Link>
                ))}
              </div>
            </div>

            {/* Right CTA & Metering Summary */}
            <div className="w-full lg:w-80 shrink-0 rounded-xl border border-line bg-panel2 p-5 space-y-4">
              <div>
                <div className="font-mono text-[11px] uppercase tracking-wider text-mut2">
                  {comboPlan.durationDays ?? 30}-Day Plan
                </div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="font-mono text-3xl font-semibold text-fg tabular-nums">{comboPlan.priceFormatted}</span>
                  <span className="text-xs text-mut2">/ {comboPlan.durationDays ?? 30} days</span>
                </div>
                <div className="mt-1 text-xs font-medium text-accent">
                  Includes ₹{comboAllowanceRupees} metered model allowance · {comboPlan.freeRpm} RPM · {comboPlan.concurrency} concurrent
                </div>
              </div>

              <ul className="space-y-2 border-t border-line pt-3 text-xs text-mut">
                {comboPlan.features.slice(0, 4).map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="mt-0.5 size-3.5 shrink-0 text-accent" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>

              {isUsdCheckoutBlocked ? (
                <Button className="w-full" onClick={() => setCurrency("INR")}>
                  Pay in INR (USD pending activation)
                </Button>
              ) : (
                <Link
                  href={
                    signedIn
                      ? `/dashboard/subscriptions?plan=${comboPlan.slug}&currency=${currency}`
                      : `/login?next=${encodeURIComponent(`/dashboard/subscriptions?plan=${comboPlan.slug}&currency=${currency}`)}`
                  }
                  className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-accent px-5 text-sm font-medium text-accent-ink transition-colors hover:bg-accent2"
                >
                  Activate {comboPlan.name} ({comboPlan.priceFormatted})
                </Link>
              )}
            </div>
          </div>

          <div className="mt-6 flex items-start gap-2.5 rounded-xl border border-line bg-panel2 px-4 py-3 text-xs leading-relaxed text-mut">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-accent" />
            <p>
              <strong className="font-medium text-fg">Metered Usage &amp; Zero-Surprise Policy:</strong> Requests on
              these {comboModels.length} models deduct transparently at token cost from your ₹{comboAllowanceRupees} monthly allowance first.
              Once exhausted, wallet overage is strictly <strong className="text-fg">opt-in</strong> — your prepaid wallet
              is never touched unless you enable overage in Subscription Preferences.
            </p>
          </div>
        </div>
      </section>

      {/* 4. All Monthly Plans Comparison Grid */}
      <section className="mt-16">
        <div className="mb-8 text-center">
          <h2 className="text-2xl font-semibold tracking-tight text-fg sm:text-3xl">Compare Monthly Plans</h2>
          <p className="mt-2 text-sm text-mut">
            Transparent tiers stored in our pricing ledger — choose Free, Pay-As-You-Go, Combo, or Scale.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {plans.map((p) => {
            const isCombo = p.slug === "ai-text-combo";
            const isCustom = Boolean(p.isCustom || p.slug === "business");
            const isFree = p.slug === "free";

            return (
              <Card
                key={p.slug}
                className={cx(
                  "flex flex-col p-6 transition-colors",
                  isCombo ? "border-accent/60 bg-panel" : "border-line bg-panel hover:border-line2",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold uppercase tracking-wider text-fg">{p.name}</span>
                  {isCombo ? (
                    <Badge tone="accent">Popular Combo</Badge>
                  ) : isFree ? (
                    <Badge tone="good">Free Forever</Badge>
                  ) : isCustom ? (
                    <Badge tone="neutral">Enterprise</Badge>
                  ) : (
                    <Badge tone="neutral">30 Days</Badge>
                  )}
                </div>

                <div className="mt-3 flex items-baseline gap-2">
                  <span className="font-mono text-3xl font-semibold tracking-tight text-fg tabular-nums">
                    {p.priceFormatted}
                  </span>
                  {!isCustom && <span className="text-xs text-mut2">/ {p.period}</span>}
                </div>

                <p className="mt-2 text-[13px] leading-relaxed text-mut">{p.tagline}</p>

                <dl className="mt-4 grid grid-cols-3 gap-2 rounded-lg border border-line bg-panel2 p-2.5 text-center font-mono text-[11px]">
                  <div>
                    <dt className="text-mut2">RPM</dt>
                    <dd className="font-semibold text-fg">{p.freeRpm}</dd>
                  </div>
                  <div>
                    <dt className="text-mut2">Streams</dt>
                    <dd className="font-semibold text-fg">{p.concurrency}</dd>
                  </div>
                  <div>
                    <dt className="text-mut2">Allowance</dt>
                    <dd className="font-semibold text-accent">
                      {isFree
                        ? "1M/day"
                        : (p.monthlyAllowancePaise ?? 0) > 0
                          ? `₹${Math.round((p.monthlyAllowancePaise ?? 0) / 100)}`
                          : isCustom
                            ? "Custom"
                            : "Wallet"}
                    </dd>
                  </div>
                </dl>

                <ul className="mt-4 flex-1 space-y-2 border-t border-line pt-4 text-xs text-mut">
                  {p.features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Check className="mt-0.5 size-3.5 shrink-0 text-accent" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-6">
                  {isFree ? (
                    <Link
                      href={signedIn ? "/dashboard" : "/signup"}
                      className="inline-flex h-10 w-full items-center justify-center rounded-lg border border-line2 bg-panel2 px-4 text-xs font-medium text-fg transition-colors hover:border-accent/50 hover:text-accent"
                    >
                      {signedIn ? "Go to Dashboard" : "Start Free"}
                    </Link>
                  ) : isCustom ? (
                    <Button variant="secondary" className="w-full" onClick={() => { setInquiryDone(false); setInquiryOpen(true); }}>
                      <Building2 className="size-3.5 mr-1.5" />
                      Contact Sales
                    </Button>
                  ) : isUsdCheckoutBlocked ? (
                    <Button variant={isCombo ? "primary" : "secondary"} className="w-full" onClick={() => setCurrency("INR")}>
                      Pay in INR (USD pending)
                    </Button>
                  ) : (
                    <Link
                      href={
                        signedIn
                          ? `/dashboard/subscriptions?plan=${p.slug}&currency=${currency}`
                          : `/login?next=${encodeURIComponent(`/dashboard/subscriptions?plan=${p.slug}&currency=${currency}`)}`
                      }
                      className={cx(
                        "inline-flex h-10 w-full items-center justify-center rounded-lg px-4 text-xs font-medium transition-colors",
                        isCombo
                          ? "bg-accent text-accent-ink hover:bg-accent2"
                          : "border border-line2 bg-panel2 text-fg hover:border-accent/50 hover:text-accent",
                      )}
                    >
                      Select {p.name} ({p.priceFormatted})
                    </Link>
                  )}
                </div>
              </Card>
            );
          })}
        </div>

        {/* Structured Side-by-Side Comparison Table */}
        <div className="mt-8 rounded-xl border border-line bg-panel overflow-hidden">
          <div className="border-b border-line bg-panel2 px-5 py-3.5">
            <h3 className="text-sm font-semibold text-fg">Plan Specifications Summary</h3>
            <p className="text-xs text-mut mt-0.5">Derived directly from the active pricing ledger.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-line bg-panel2/60 font-mono text-[11px] uppercase tracking-wider text-mut2">
                  <th className="py-2.5 px-4">Plan</th>
                  <th className="py-2.5 px-4">Price</th>
                  <th className="py-2.5 px-4">Included Allowance</th>
                  <th className="py-2.5 px-4">Rate Limit</th>
                  <th className="py-2.5 px-4">Concurrency</th>
                  <th className="py-2.5 px-4">Eligible Models</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {plans.map((p) => (
                  <tr key={`tbl-${p.slug}`} className="hover:bg-panel2/50">
                    <td className="py-2.5 px-4 font-semibold text-fg">{p.name}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-fg">
                      {p.priceFormatted}{p.isCustom ? "" : `/${p.period}`}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-mut">
                      {p.slug === "free"
                        ? "1M tokens/day"
                        : (p.monthlyAllowancePaise ?? 0) > 0
                          ? `₹${Math.round((p.monthlyAllowancePaise ?? 0) / 100)}`
                          : p.isCustom
                            ? "Custom"
                            : "Prepaid wallet"}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-fg">{p.freeRpm} RPM</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-fg">{p.concurrency} streams</td>
                    <td className="py-2.5 px-4 font-mono text-mut">
                      {p.eligibleModels?.includes("*")
                        ? "All catalog models"
                        : `${p.eligibleModels?.length ?? 0} designated models`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* 5. Billing Transparency: Wallet vs Subscription */}
      <section className="mt-16 grid gap-4 md:grid-cols-2">
        <Card className="p-6 space-y-2">
          <div className="font-mono text-xs uppercase tracking-wider text-accent">Prepaid Wallet Credits</div>
          <h3 className="text-lg font-semibold text-fg">Pay-As-You-Go Balance (₹1 Minimum)</h3>
          <p className="text-[13.5px] leading-relaxed text-mut">
            Wallet credits are added via custom top-up or preset credit packs and never expire. Every paid API request
            calculates actual input, cached input, output, and reasoning tokens down to integer paise precision.
          </p>
        </Card>

        <Card className="p-6 space-y-2">
          <div className="font-mono text-xs uppercase tracking-wider text-accent">Monthly Plan Allowances</div>
          <h3 className="text-lg font-semibold text-fg">Metered Bucket + Explicit Overage Control</h3>
          <p className="text-[13.5px] leading-relaxed text-mut">
            Plans like <strong className="text-fg">AI Text Combo (₹199)</strong> create a dedicated allowance ledger
            bucket (₹{comboAllowanceRupees}) separate from your prepaid wallet. Your wallet is untouched while allowance
            remains, and overage is opt-in.
          </p>
        </Card>
      </section>

      {/* 6. FAQ Accordion */}
      <section className="mx-auto mt-16 max-w-4xl">
        <div className="mb-6 text-center">
          <h2 className="text-2xl font-semibold tracking-tight text-fg">Frequently Asked Questions</h2>
          <p className="mt-1.5 text-sm text-mut">
            Clear answers on ₹1 wallet recharges, the ₹199 AI Text Combo, daily free tokens, and overage safety.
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
                {isOpen && <div className="px-5 pb-4 text-[13.5px] leading-relaxed text-mut">{item.a}</div>}
              </div>
            );
          })}
        </div>

        {/* Structured Side-by-Side Comparison Table */}
        <div className="mt-8 rounded-xl border border-line bg-panel overflow-hidden">
          <div className="border-b border-line bg-panel2 px-5 py-3.5">
            <h3 className="text-sm font-semibold text-fg">Plan Specifications Summary</h3>
            <p className="text-xs text-mut mt-0.5">Derived directly from the active pricing ledger.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-line bg-panel2/60 font-mono text-[11px] uppercase tracking-wider text-mut2">
                  <th className="py-2.5 px-4">Plan</th>
                  <th className="py-2.5 px-4">Price</th>
                  <th className="py-2.5 px-4">Included Allowance</th>
                  <th className="py-2.5 px-4">Rate Limit</th>
                  <th className="py-2.5 px-4">Concurrency</th>
                  <th className="py-2.5 px-4">Eligible Models</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {plans.map((p) => (
                  <tr key={`tbl-${p.slug}`} className="hover:bg-panel2/50">
                    <td className="py-2.5 px-4 font-semibold text-fg">{p.name}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-fg">
                      {p.priceFormatted}{p.isCustom ? "" : `/${p.period}`}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-mut">
                      {p.slug === "free"
                        ? "1M tokens/day"
                        : (p.monthlyAllowancePaise ?? 0) > 0
                          ? `₹${Math.round((p.monthlyAllowancePaise ?? 0) / 100)}`
                          : p.isCustom
                            ? "Custom"
                            : "Prepaid wallet"}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-fg">{p.freeRpm} RPM</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-fg">{p.concurrency} streams</td>
                    <td className="py-2.5 px-4 font-mono text-mut">
                      {p.eligibleModels?.includes("*")
                        ? "All catalog models"
                        : `${p.eligibleModels?.length ?? 0} designated models`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <p className="mt-10 text-center text-[12.5px] text-mut2">
        All transactions are verified server-side via Razorpay. See our{" "}
        <Link href="/refund" className="text-accent hover:underline">
          refund policy
        </Link>{" "}
        and{" "}
        <Link href="/terms" className="text-accent hover:underline">
          terms of service
        </Link>
        .
      </p>

      {/* Business Custom Plan Inquiry Modal */}
      <Modal open={inquiryOpen} onClose={() => setInquiryOpen(false)} title="Business Custom Plan Inquiry">
        {inquiryDone ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-good/30 bg-good/10 p-4 text-sm text-good">
              Thank you! Your inquiry has been logged for our team. We will contact you at{" "}
              <span className="font-mono font-semibold">{inqEmail}</span>.
            </div>
            <Button className="w-full" onClick={() => setInquiryOpen(false)}>
              Close
            </Button>
          </div>
        ) : (
          <form onSubmit={submitBusinessInquiry} className="space-y-3.5">
            <div>
              <label className="text-xs font-medium text-mut">Full Name</label>
              <Input value={inqName} onChange={(e) => setInqName(e.target.value)} placeholder="Alex Sharma" className="mt-1" required />
            </div>
            <div>
              <label className="text-xs font-medium text-mut">Work Email</label>
              <Input type="email" value={inqEmail} onChange={(e) => setInqEmail(e.target.value)} placeholder="alex@company.com" className="mt-1" required />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-medium text-mut">Company</label>
                <Input value={inqCompany} onChange={(e) => setInqCompany(e.target.value)} placeholder="Acme AI" className="mt-1" />
              </div>
              <div>
                <label className="text-xs font-medium text-mut">Estimated Monthly Spend</label>
                <Input value={inqBudget} onChange={(e) => setInqBudget(e.target.value)} className="mt-1" />
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-mut">Use Case &amp; Required Models / RPM</label>
              <textarea
                rows={3}
                value={inqUseCase}
                onChange={(e) => setInqUseCase(e.target.value)}
                placeholder="Tell us your target throughput, preferred models, and billing requirements..."
                className="mt-1 w-full rounded-lg border border-line2 bg-ink2/60 p-3 text-xs text-fg focus:border-accent focus:outline-none"
                required
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" onClick={() => setInquiryOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={inquirySubmitting}>
                Submit Inquiry
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
