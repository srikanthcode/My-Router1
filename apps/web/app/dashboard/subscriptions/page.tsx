"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Check, ShieldCheck, Sparkles, CreditCard, Clock, Zap } from "lucide-react";
import { Badge, Button, Card, EmptyState, useToast } from "@/components/ui";
import { useSession } from "@/components/DashboardShell";
import { ApiError, api, cx, formatINR } from "@/lib/api";

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") {
      resolve(false);
      return;
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if ((window as any).Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

interface PlanItem {
  slug: string;
  name: string;
  tagline: string;
  pricePaise: number;
  priceFormatted: string;
  currency: string;
  period: string;
  freeRpm: number;
  freeRph: number;
  freeRpd: number;
  concurrency: number;
  queuePriority: number;
  features: string[];
}

const INR_PLANS: PlanItem[] = [
  {
    slug: "free",
    name: "Free",
    tagline: "1,000,000 free tokens/day per eligible model across 2 frontier models.",
    pricePaise: 0,
    priceFormatted: "₹0",
    currency: "INR",
    period: "forever",
    freeRpm: 10,
    freeRph: 200,
    freeRpd: 2000,
    concurrency: 2,
    queuePriority: 10,
    features: [
      "1,000,000 free tokens/day per model (DeepSeek V4.1 Flash & Qwen3.8-27B)",
      "Full native tool calling (Cline, Roo Code, Kilo Code, OpenCode)",
      "Account-wide daily reset at 00:00 UTC across all API keys",
      "Streaming SSE & Anthropic/Responses API compatible",
    ],
  },
  {
    slug: "pro-unlimited",
    name: "Pro Unlimited",
    tagline: "Unlimited token access across eligible models under transparent fair-use guardrails.",
    pricePaise: 10000,
    priceFormatted: "₹100",
    currency: "INR",
    period: "month",
    freeRpm: 60,
    freeRph: 1500,
    freeRpd: 20000,
    concurrency: 8,
    queuePriority: 1,
    features: [
      "₹100/month (~$1.00 USD) — cancel anytime",
      "Unlimited token usage on all configured Pro Unlimited models",
      "60 req/min rate limit & up to 8 concurrent streams",
      "Fair-Use Guardrail: 25M tokens/day high-volume protection",
      "VIP priority queue & full request telemetry",
    ],
  },
  {
    slug: "builder",
    name: "Builder",
    tagline: "For teams wanting prepaid balance rollover and custom throughput.",
    pricePaise: 99900,
    priceFormatted: "₹999",
    currency: "INR",
    period: "month",
    freeRpm: 30,
    freeRph: 500,
    freeRpd: 5000,
    concurrency: 5,
    queuePriority: 20,
    features: [
      "Higher throughput limits (30 req / min)",
      "5,000 requests per day",
      "High-priority queue routing (20)",
      "Multiple API keys & detailed breakdown",
      "Pay-as-you-go balance rollover",
    ],
  },
];

const USD_PLANS: PlanItem[] = [
  {
    slug: "free",
    name: "Free",
    tagline: "1,000,000 free tokens/day per eligible model across 2 frontier models.",
    pricePaise: 0,
    priceFormatted: "$0",
    currency: "USD",
    period: "forever",
    freeRpm: 10,
    freeRph: 200,
    freeRpd: 2000,
    concurrency: 2,
    queuePriority: 10,
    features: [
      "1,000,000 free tokens/day per model (DeepSeek V4.1 Flash & Qwen3.8-27B)",
      "Full native tool calling (Cline, Roo Code, Kilo Code, OpenCode)",
      "Account-wide daily reset at 00:00 UTC across all API keys",
      "Streaming SSE & Anthropic/Responses API compatible",
    ],
  },
  {
    slug: "pro-unlimited",
    name: "Pro Unlimited",
    tagline: "Unlimited token access across eligible models under transparent fair-use guardrails.",
    pricePaise: 100,
    priceFormatted: "$1",
    currency: "USD",
    period: "month",
    freeRpm: 60,
    freeRph: 1500,
    freeRpd: 20000,
    concurrency: 8,
    queuePriority: 1,
    features: [
      "$1.00 USD / month (~₹100 INR) — cancel anytime",
      "Unlimited token usage on all configured Pro Unlimited models",
      "60 req/min rate limit & up to 8 concurrent streams",
      "Fair-Use Guardrail: 25M tokens/day high-volume protection",
      "VIP priority queue & full request telemetry",
    ],
  },
  {
    slug: "builder-usd",
    name: "Builder",
    tagline: "For teams wanting prepaid balance rollover and custom throughput.",
    pricePaise: 1200,
    priceFormatted: "$12",
    currency: "USD",
    period: "month",
    freeRpm: 30,
    freeRph: 500,
    freeRpd: 5000,
    concurrency: 5,
    queuePriority: 20,
    features: [
      "Higher throughput limits (30 req / min)",
      "5,000 requests per day",
      "High-priority queue routing (20)",
      "Multiple API keys & detailed breakdown",
      "Pay-as-you-go balance rollover",
    ],
  },
];

function SubscriptionsContent() {
  const toast = useToast();
  const { me, refresh } = useSession();
  const searchParams = useSearchParams();
  const rawParam = (searchParams.get("plan") || searchParams.get("package") || "").toLowerCase().trim();
  const requestedCurrency = (searchParams.get("currency") || "").toUpperCase().trim();

  const [currency, setCurrency] = useState<"INR" | "USD">("INR");
  const [busy, setBusy] = useState(false);
  const [activeSlug, setActiveSlug] = useState<string | null>(null);
  const [subInfo, setSubInfo] = useState<{
    planSlug: string;
    planName: string;
    isProUnlimited: boolean;
    expiresAt: string | null;
    cancelAtPeriodEnd: boolean;
    fairUsePolicy?: { rpmLimit: number; concurrencyLimit: number; dailySoftTokenCap: number; policySummary: string };
  } | null>(null);
  const [perModelFree, setPerModelFree] = useState<Array<{ modelSlug: string; dailyLimit: number; tokensConsumed: number; tokensRemaining: number }>>([]);

  const loadSubscriptionDetails = async () => {
    try {
      const data = await api<{
        subscription: typeof subInfo;
        dailyFreeQuota?: { perModel?: typeof perModelFree };
      }>("/subscriptions/me");
      if (data?.subscription) setSubInfo(data.subscription);
      if (data?.dailyFreeQuota?.perModel) setPerModelFree(data.dailyFreeQuota.perModel);
    } catch { /* fallback cleanly */ }
  };

  async function cancelActiveSubscription() {
    setBusy(true);
    try {
      await api("/subscriptions/cancel", { method: "POST", body: {} });
      toast.push("Subscription cancellation scheduled for end of billing period.", "success");
      await Promise.all([refresh(), loadSubscriptionDetails()]);
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : "Could not schedule cancellation.", "error");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (requestedCurrency === "USD") {
      setCurrency("USD");
    } else if (requestedCurrency === "INR") {
      setCurrency("INR");
    }
  }, [requestedCurrency]);

  const plans = currency === "USD" ? USD_PLANS : INR_PLANS;
  const currentPlanSlug = me?.plan?.slug || "free";
  const isBuilder = rawParam.includes("builder");
  const isPro = (rawParam.includes("pro") || rawParam.includes("unlimited")) && !rawParam.includes("500");
  const selectedSlug = isBuilder
    ? (currency === "USD" ? "builder-usd" : "builder")
    : isPro
      ? "pro-unlimited"
      : null;

  useEffect(() => {
    void refresh();
    void loadSubscriptionDetails();
    void loadRazorpayScript();
  }, [refresh]);

  async function checkout(p: PlanItem) {
    if (busy || p.pricePaise === 0) return;
    setBusy(true);
    setActiveSlug(p.slug);
    try {
      const loaded = await loadRazorpayScript();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      if (!loaded || !(window as any).Razorpay) {
        toast.push("Could not load Razorpay payment gateway. Please check your connection.", "error");
        setBusy(false);
        setActiveSlug(null);
        return;
      }

      const useSubEndpoint = p.slug === "pro-unlimited" || p.slug === "pro";
      const res = await api<{
        paymentId: string;
        invoice: string;
        amountPaise: number;
        currency: string;
        gatewayOrderId?: string;
        keyId?: string;
      }>(useSubEndpoint ? "/subscriptions/checkout" : "/wallet/checkout", {
        method: "POST",
        body: useSubEndpoint
          ? { planSlug: p.slug, currency: p.currency || currency, idempotencyKey: `sub-${p.slug}-${Date.now()}` }
          : { packageSlug: p.slug, currency: p.currency || currency, idempotencyKey: `sub-${p.slug}-${Date.now()}` },
      });

      if (!res.gatewayOrderId) {
        throw new Error("Could not initialize payment order. Please try again.");
      }

      const razorpayKey = res.keyId || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
      if (!razorpayKey) {
        toast.push("Razorpay Key ID is not configured on this environment.", "error");
        setBusy(false);
        setActiveSlug(null);
        return;
      }

      const options = {
        key: razorpayKey,
        amount: res.amountPaise,
        currency: res.currency || p.currency || currency || "INR",
        name: "ProRouter",
        description: `${p.name} Plan Subscription (${p.priceFormatted}/${p.period})`,
        image: "https://www.prorouter.in/icon.svg",
        order_id: res.gatewayOrderId,
        handler: async function (response: {
          razorpay_payment_id: string;
          razorpay_order_id: string;
          razorpay_signature: string;
        }) {
          try {
            await api(useSubEndpoint ? "/subscriptions/verify" : "/wallet/verify", {
              method: "POST",
              body: {
                paymentId: res.paymentId,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpayOrderId: response.razorpay_order_id,
                razorpaySignature: response.razorpay_signature,
              },
            });
            toast.push(`Payment successful! You have been upgraded to the ${p.name} Plan.`, "success");
            await refresh();
          } catch (verifyErr) {
            toast.push(verifyErr instanceof ApiError ? verifyErr.message : "Payment verification failed. Please contact support.", "error");
          } finally {
            setBusy(false);
            setActiveSlug(null);
          }
        },
        modal: {
          ondismiss: function () {
            setBusy(false);
            setActiveSlug(null);
          },
        },
        theme: { color: "#10b981" },
      };

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const rzp = new (window as any).Razorpay(options);
      rzp.open();
    } catch (err) {
      setBusy(false);
      setActiveSlug(null);
      toast.push(err instanceof Error ? err.message : "Payment could not be started.", "error");
    }
  }

  return (
    <div className="fade-up space-y-6 max-w-7xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl text-fg">
            Subscription Management
          </h1>
          <p className="mt-1 text-[13.5px] text-mut max-w-2xl">
            Subscriptions increase your rate limits (RPM), daily request quotas, concurrency, and queue priority. Model inference is charged separately against your prepaid wallet, except for your daily 1,000,000 free token entitlement.
          </p>
        </div>

        {/* Currency Switcher */}
        <div className="inline-flex items-center gap-0.5 rounded-lg border border-line bg-panel2/80 p-0.5 self-start">
          <button
            type="button"
            onClick={() => setCurrency("INR")}
            className={cx(
              "cursor-pointer rounded-md px-3 py-1 font-mono text-xs font-semibold transition-colors",
              currency === "INR" ? "bg-accent text-accent-ink shadow-xs" : "text-mut hover:text-fg"
            )}
          >
            🇮🇳 INR (₹)
          </button>
          <button
            type="button"
            onClick={() => setCurrency("USD")}
            className={cx(
              "cursor-pointer rounded-md px-3 py-1 font-mono text-xs font-semibold transition-colors",
              currency === "USD" ? "bg-accent text-accent-ink shadow-xs" : "text-mut hover:text-fg"
            )}
          >
            🇺🇸 USD ($)
          </button>
        </div>
      </div>

      {/* Current Active Plan Status */}
      <Card className="p-5 border-accent/30 bg-panel space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium uppercase tracking-wider text-mut2">Active Subscription</span>
              <Badge tone="accent">{subInfo?.cancelAtPeriodEnd ? "Cancelling at period end" : "Active"}</Badge>
            </div>
            <div className="text-2xl font-bold text-fg capitalize">
              {subInfo?.planName || me?.plan?.name || "Free"} Plan
            </div>
            <p className="text-xs text-mut">
              Rate Limit: {me?.plan?.freeRpm || 10} RPM · Queue Priority: {me?.plan?.queuePriority || 10}
              {subInfo?.expiresAt ? ` · Renews/Expires: ${new Date(subInfo.expiresAt).toLocaleDateString("en-IN")}` : ""}
            </p>
          </div>

          <div className="flex items-center gap-3">
            {subInfo?.isProUnlimited && !subInfo?.cancelAtPeriodEnd && (
              <Button variant="secondary" disabled={busy} onClick={() => void cancelActiveSubscription()}>
                Cancel Auto-Renew
              </Button>
            )}
            <Link
              href="/dashboard/wallet"
              className="inline-flex h-9 items-center justify-center rounded-lg border border-line bg-white/[0.04] px-4 text-xs font-medium text-fg hover:bg-white/[0.08] transition"
            >
              Manage Wallet Funds
            </Link>
          </div>
        </div>

        {perModelFree.length > 0 && (
          <div className="border-t border-line pt-3">
            <div className="text-xs font-semibold text-fg mb-2">Daily Free Allowance (1,000,000 Tokens/Day Per Eligible Model · Resets 00:00 UTC)</div>
            <div className="grid gap-3 sm:grid-cols-2">
              {perModelFree.map((m) => (
                <div key={m.modelSlug} className="rounded-lg border border-line bg-panel2/60 p-3 flex items-center justify-between text-xs">
                  <span className="font-mono text-fg">{m.modelSlug}</span>
                  <span className="font-mono text-mut tabular-nums">
                    {m.tokensRemaining.toLocaleString()} / {m.dailyLimit.toLocaleString()} left
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {subInfo?.fairUsePolicy && (
          <div className="rounded-lg border border-line bg-panel2/40 px-3 py-2 text-[11.5px] text-mut">
            <strong className="text-fg">Pro Unlimited Fair-Use Policy:</strong> {subInfo.fairUsePolicy.policySummary}
          </div>
        )}
      </Card>

      {/* Plan Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        {plans.map((p) => {
          const isCurrent = currentPlanSlug === p.slug || (currentPlanSlug === "free" && p.slug.startsWith("free"));
          const isSelected = selectedSlug === p.slug;
          const isFeatured = p.slug === "pro-unlimited";

          return (
            <Card
              key={p.slug}
              className={cx(
                "relative flex flex-col p-6 transition-all duration-200",
                isSelected
                  ? "border-accent ring-2 ring-accent/40 bg-panel2/50"
                  : isCurrent
                    ? "border-good/50 bg-good/[0.02]"
                    : isFeatured
                      ? "border-accent/40"
                      : "border-line"
              )}
            >
              {isSelected && (
                <span className="absolute -top-2.5 left-5">
                  <Badge tone="accent">Selected Plan</Badge>
                </span>
              )}
              {!isSelected && isCurrent && (
                <span className="absolute -top-2.5 left-5">
                  <Badge tone="good">Current Plan</Badge>
                </span>
              )}
              {!isSelected && !isCurrent && isFeatured && (
                <span className="absolute -top-2.5 left-5">
                  <Badge tone="accent">Most Popular</Badge>
                </span>
              )}

              <h3 className="text-lg font-semibold text-fg">{p.name}</h3>
              <p className="mt-1 text-xs text-mut leading-relaxed">{p.tagline}</p>

              <div className="mt-4 flex items-baseline gap-1">
                <span className="font-mono text-3xl font-semibold text-fg">{p.priceFormatted}</span>
                <span className="text-xs text-mut2">/ {p.period}</span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 border-t border-line pt-3 text-[11.5px]">
                <div>
                  <div className="text-mut2">Throughput</div>
                  <div className="font-mono text-fg font-medium">{p.freeRpm} RPM</div>
                </div>
                <div>
                  <div className="text-mut2">Daily Quota</div>
                  <div className="font-mono text-fg font-medium">{p.freeRpd.toLocaleString()} RPD</div>
                </div>
                <div>
                  <div className="text-mut2">Concurrency</div>
                  <div className="font-mono text-fg font-medium">{p.concurrency} streams</div>
                </div>
                <div>
                  <div className="text-mut2">Queue Priority</div>
                  <div className="font-mono text-fg font-medium">{p.queuePriority}</div>
                </div>
              </div>

              <ul className="mt-5 flex-1 space-y-2 border-t border-line pt-4 text-xs">
                {p.features.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="size-3.5 text-accent shrink-0 mt-0.5" strokeWidth={2} />
                    <span className="text-mut">{f}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-6">
                {isCurrent ? (
                  <Button variant="secondary" className="w-full" disabled>
                    Current Active Plan
                  </Button>
                ) : p.pricePaise === 0 ? (
                  <Button variant="secondary" className="w-full" disabled>
                    Included Free
                  </Button>
                ) : (
                  <Button
                    className="w-full"
                    disabled={busy && activeSlug !== p.slug}
                    loading={busy && activeSlug === p.slug}
                    onClick={() => void checkout(p)}
                  >
                    {activeSlug === p.slug ? "Initializing..." : `Choose ${p.name} (${p.priceFormatted})`}
                  </Button>
                )}
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

export default function SubscriptionsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-mut font-mono text-xs">Loading subscriptions...</div>}>
      <SubscriptionsContent />
    </Suspense>
  );
}
