"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertCircle, Check, Clock, RefreshCw, ShieldCheck } from "lucide-react";
import { api, ApiError, cx } from "@/lib/api";
import { useSession } from "@/components/DashboardShell";
import { Badge, Button, Card, Skeleton, useToast } from "@/components/ui";
import type { PlansApiResponse } from "@/lib/server-api";

interface DailyModelUsageItem {
  modelSlug: string;
  dailyLimit: number;
  inputTokens: number;
  outputTokens: number;
  tokensConsumed: number;
  tokensReserved: number;
  tokensRemaining: number;
}

interface SubscriptionMeResponse {
  subscription: {
    hasSubscription: boolean;
    planSlug: string;
    planName: string;
    isProUnlimited: boolean;
    isRecurring?: boolean;
    durationDays?: number;
    status: string;
    startedAt: string | null;
    expiresAt: string | null;
    cancelAtPeriodEnd: boolean;
    freeRpm: number;
    concurrency: number;
    queuePriority: number;
    eligibleModels: string[];
    fairUsePolicy: {
      rpmLimit: number;
      concurrencyLimit: number;
      dailySoftTokenCap: number;
      policySummary: string;
    };
  };
  dailyFreeQuota: {
    dailyLimit: number;
    tokensConsumed: number;
    tokensReserved: number;
    tokensRemaining: number;
    quotaExceeded?: boolean;
    timezone?: string;
    dayKey: string;
    nextResetAt: string;
    eligibleModels?: string[];
    perModel: DailyModelUsageItem[];
  };
  passConfig?: {
    pricePaise: number;
    priceUsdCents: number;
    durationDays: number;
    eligibleModels: string[];
    isRecurring: boolean;
    fairUsePolicy: {
      rpmLimit: number;
      concurrencyLimit: number;
      dailySoftTokenCap: number;
      policySummary: string;
    };
  };
}

function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  if ((window as any).Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existing) {
      existing.addEventListener("load", () => resolve(true));
      existing.addEventListener("error", () => resolve(false));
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

function formatResetCountdown(nextResetAt?: string): string {
  if (!nextResetAt) return "Midnight IST";
  const ms = Math.max(0, new Date(nextResetAt).getTime() - Date.now());
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return `${h}h ${m}m`;
}

function formatPassRemaining(expiresAt?: string | null): string {
  if (!expiresAt) return "";
  const ms = Math.max(0, new Date(expiresAt).getTime() - Date.now());
  const days = Math.floor(ms / 86_400_000);
  const hours = Math.floor((ms % 86_400_000) / 3_600_000);
  return `${days}d ${hours}h remaining`;
}

function SubscriptionsContent() {
  const toast = useToast();
  const { me, refresh } = useSession();
  const searchParams = useSearchParams();
  const requestedCurrency = (searchParams.get("currency") || "").toUpperCase().trim();

  const [currency, setCurrency] = useState<"INR" | "USD">(requestedCurrency === "USD" ? "USD" : "INR");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [subData, setSubData] = useState<SubscriptionMeResponse | null>(null);
  const [plansMeta, setPlansMeta] = useState<PlansApiResponse | null>(null);

  const loadAll = useCallback(async () => {
    setLoadError(null);
    try {
      const [subRes, plansRes] = await Promise.all([
        api<SubscriptionMeResponse>("/subscriptions/me"),
        fetch("/api/plans", { cache: "no-store" }).then((r) => (r.ok ? (r.json() as Promise<PlansApiResponse>) : null)).catch(() => null),
      ]);
      setSubData(subRes);
      if (plansRes) setPlansMeta(plansRes);
    } catch (err) {
      setLoadError(err instanceof ApiError ? err.message : "Could not load plan and quota details.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (requestedCurrency === "USD") setCurrency("USD");
    else if (requestedCurrency === "INR") setCurrency("INR");
  }, [requestedCurrency]);

  useEffect(() => {
    void refresh();
    void loadAll();
    void loadRazorpayScript();
  }, [refresh, loadAll]);

  const sub = subData?.subscription;
  const quota = subData?.dailyFreeQuota;
  const passCfg = subData?.passConfig;
  const cfg = plansMeta?.config;

  const dailyLimit = quota?.dailyLimit ?? cfg?.dailyAllowanceTokens ?? 1_000_000;
  const tokensUsed = (quota?.tokensConsumed ?? 0) + (quota?.tokensReserved ?? 0);
  const tokensRemaining = quota?.tokensRemaining ?? Math.max(0, dailyLimit - tokensUsed);
  const usagePct = Math.min(100, Math.round((tokensUsed / Math.max(1, dailyLimit)) * 100));
  const timezone = quota?.timezone ?? cfg?.dailyQuotaTimezone ?? "Asia/Kolkata";

  const passInrPaise = passCfg?.pricePaise ?? cfg?.passPricePaise ?? 10000;
  const passUsdCents = passCfg?.priceUsdCents ?? cfg?.passPriceUsdCents ?? 100;
  const passDays = passCfg?.durationDays ?? cfg?.passDurationDays ?? 15;

  const passPriceDisplay =
    currency === "USD"
      ? `$${(passUsdCents / 100).toFixed(passUsdCents % 100 === 0 ? 0 : 2)}`
      : `₹${Math.round(passInrPaise / 100)}`;

  const eligiblePassModels = passCfg?.eligibleModels ?? cfg?.passEligibleModels ?? ["deepseek-v4.1-flash", "qwen3.8-27b"];
  const eligibleFreeModels = quota?.eligibleModels ?? cfg?.freeEligibleModels ?? eligiblePassModels;
  const modelNameLookup = new Map<string, string>(
    [...(cfg?.freeEligibleModelDetails ?? []), ...(cfg?.passEligibleModelDetails ?? [])].map((m) => [
      m.slug.toLowerCase(),
      m.name,
    ]),
  );

  async function checkoutPass() {
    if (busy) return;
    setBusy(true);
    try {
      const loaded = await loadRazorpayScript();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      if (!loaded || !(window as any).Razorpay) {
        toast.push("Could not load Razorpay checkout. Please check your connection.", "error");
        setBusy(false);
        return;
      }

      const idempotencyKey = `pass-15d-${currency.toLowerCase()}-${me?.user?.id || "u"}-${Date.now()}`;
      const orderRes = await api<{
        paymentId: string;
        invoice: string;
        amountPaise: number;
        currency: string;
        gatewayOrderId?: string;
        keyId?: string;
      }>("/subscriptions/checkout", {
        method: "POST",
        body: {
          planSlug: "pro-unlimited",
          currency,
          idempotencyKey,
        },
      });

      if (!orderRes.gatewayOrderId) {
        throw new Error("Could not initialize Razorpay order.");
      }

      const razorpayKey = orderRes.keyId || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
      if (!razorpayKey) {
        toast.push("Payment gateway key is not configured on this environment.", "error");
        setBusy(false);
        return;
      }

      const options = {
        key: razorpayKey,
        amount: orderRes.amountPaise,
        currency: orderRes.currency || currency,
        name: "ProRouter",
        description: `${passDays}-Day Unlimited AI Model Pass (One-time ${passPriceDisplay})`,
        image: "https://www.prorouter.in/icon.svg",
        order_id: orderRes.gatewayOrderId,
        handler: async function (response: {
          razorpay_payment_id: string;
          razorpay_order_id: string;
          razorpay_signature: string;
        }) {
          try {
            await api("/subscriptions/verify", {
              method: "POST",
              body: {
                paymentId: orderRes.paymentId,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpayOrderId: response.razorpay_order_id,
                razorpaySignature: response.razorpay_signature,
              },
            });
            toast.push(`15-Day Unlimited Pass activated (${passPriceDisplay})!`, "success");
            await Promise.all([refresh(), loadAll()]);
          } catch (verifyErr) {
            toast.push(
              verifyErr instanceof ApiError
                ? verifyErr.message
                : "Payment verification failed. Contact support with your receipt.",
              "error",
            );
          } finally {
            setBusy(false);
          }
        },
        modal: {
          ondismiss: function () {
            setBusy(false);
          },
        },
        theme: { color: "#22c55e" },
      };

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const rzp = new (window as any).Razorpay(options);
      rzp.open();
    } catch (err) {
      setBusy(false);
      toast.push(err instanceof ApiError ? err.message : "Could not start checkout.", "error");
    }
  }

  return (
    <div className="fade-up mx-auto max-w-5xl space-y-6 pb-12">
      {/* Header + Currency Toggle */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-fg sm:text-2xl">
            Plan &amp; 15-Day Unlimited Pass
          </h1>
          <p className="mt-1 text-[13.5px] text-mut">
            Manage your daily 1M free token allowance or unlock {passDays} days of unlimited usage on two selected AI
            models.
          </p>
        </div>

        <div className="inline-flex items-center rounded-lg border border-line bg-panel p-1 self-start">
          <button
            type="button"
            onClick={() => setCurrency("INR")}
            className={cx(
              "cursor-pointer rounded-md px-3.5 py-1.5 font-mono text-xs font-medium transition-colors",
              currency === "INR" ? "bg-accent text-accent-ink" : "text-mut hover:text-fg",
            )}
          >
            India · ₹ INR
          </button>
          <button
            type="button"
            onClick={() => setCurrency("USD")}
            className={cx(
              "cursor-pointer rounded-md px-3.5 py-1.5 font-mono text-xs font-medium transition-colors",
              currency === "USD" ? "bg-accent text-accent-ink" : "text-mut hover:text-fg",
            )}
          >
            Global · $ USD
          </button>
        </div>
      </div>

      {loadError && (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-bad/40 p-4 text-sm text-bad">
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            <span>{loadError}</span>
          </div>
          <Button size="sm" variant="secondary" onClick={() => void loadAll()}>
            <RefreshCw className="size-3.5" /> Retry
          </Button>
        </Card>
      )}

      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-44 w-full" />
          <div className="grid gap-4 md:grid-cols-2">
            <Skeleton className="h-80 w-full" />
            <Skeleton className="h-80 w-full" />
          </div>
        </div>
      ) : (
        <>
          {/* Current Status Banner */}
          <Card className="space-y-5 p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-mut2">Current Plan</span>
                  {sub?.isProUnlimited ? (
                    <Badge tone="accent">Active · {passDays}-Day Pass</Badge>
                  ) : (
                    <Badge tone="good">Active · Free Daily Tier</Badge>
                  )}
                </div>
                <h2 className="text-xl font-semibold text-fg">
                  {sub?.isProUnlimited ? `${passDays}-Day Unlimited Pass` : "Free Daily Token Plan"}
                </h2>
                <p className="text-[13px] text-mut">
                  {sub?.isProUnlimited ? (
                    <>
                      {sub.startedAt && `Started ${new Date(sub.startedAt).toLocaleDateString("en-IN")} · `}
                      {sub.expiresAt && `Expires ${new Date(sub.expiresAt).toLocaleDateString("en-IN")} (${formatResetCountdown(sub.expiresAt).includes("0h") ? formatPassRemaining(sub.expiresAt) : formatPassRemaining(sub.expiresAt)}) · `}
                      One-time pass (no auto-renewal)
                    </>
                  ) : (
                    <>
                      Rate Limit: {sub?.freeRpm ?? 10} RPM · Daily Reset: Midnight ({timezone})
                    </>
                  )}
                </p>
              </div>

              <Link
                href="/dashboard/wallet"
                className="inline-flex h-9 items-center justify-center rounded-lg border border-line2 px-3.5 text-xs font-medium text-fg transition-colors hover:border-accent/50 hover:text-accent"
              >
                Manage Wallet Balance
              </Link>
            </div>

            {/* Free Daily Token Tracker */}
            {!sub?.isProUnlimited && (
              <div className="space-y-3 border-t border-line pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-fg">
                    Daily Free Allowance ({tokensUsed.toLocaleString()} used / {dailyLimit.toLocaleString()} tokens)
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-mono text-mut">
                    <Clock className="size-3.5 text-accent" />
                    Resets in {formatResetCountdown(quota?.nextResetAt)} ({timezone})
                  </span>
                </div>

                <div className="h-2 w-full overflow-hidden rounded-full bg-line">
                  <div
                    className={cx(
                      "h-full transition-all duration-300",
                      tokensRemaining === 0 ? "bg-bad" : "bg-accent",
                    )}
                    style={{ width: `${Math.min(100, Math.max(usagePct > 0 ? 2 : 0, usagePct))}%` }}
                  />
                </div>

                <div className="grid gap-3 pt-1 sm:grid-cols-3">
                  <div className="rounded-lg border border-line bg-ink2/50 px-3 py-2">
                    <div className="text-[11px] text-mut2">Daily Allowance</div>
                    <div className="font-mono text-sm font-semibold text-fg tabular-nums">
                      {dailyLimit.toLocaleString()}
                    </div>
                  </div>
                  <div className="rounded-lg border border-line bg-ink2/50 px-3 py-2">
                    <div className="text-[11px] text-mut2">Consumed Today</div>
                    <div className="font-mono text-sm font-semibold text-fg tabular-nums">
                      {tokensUsed.toLocaleString()}
                    </div>
                  </div>
                  <div className="rounded-lg border border-line bg-ink2/50 px-3 py-2">
                    <div className="text-[11px] text-mut2">Remaining Today</div>
                    <div
                      className={cx(
                        "font-mono text-sm font-semibold tabular-nums",
                        tokensRemaining === 0 ? "text-bad" : "text-accent",
                      )}
                    >
                      {tokensRemaining.toLocaleString()}
                    </div>
                  </div>
                </div>

                {quota?.perModel && quota.perModel.length > 0 && (
                  <div className="grid gap-2.5 pt-1 sm:grid-cols-2">
                    {quota.perModel.map((m) => (
                      <div
                        key={m.modelSlug}
                        className="flex items-center justify-between rounded-lg border border-line bg-ink2/40 px-3 py-2 text-xs"
                      >
                        <span className="font-mono text-fg">
                          {modelNameLookup.get(m.modelSlug.toLowerCase()) || m.modelSlug}
                        </span>
                        <span className="font-mono text-mut tabular-nums">
                          {m.tokensConsumed.toLocaleString()} tokens used today
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Eligible Models + Fair Use */}
            <div className="flex items-start gap-2.5 rounded-lg border border-line bg-ink2/50 px-3.5 py-2.5 text-xs text-mut">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-accent" />
              <div>
                <strong className="font-medium text-fg">Included Models:</strong>{" "}
                {(sub?.isProUnlimited ? eligiblePassModels : eligibleFreeModels)
                  .map((s) => modelNameLookup.get(s.toLowerCase()) || s)
                  .join(", ")}
                {" · "}
                {sub?.fairUsePolicy?.policySummary ||
                  `Fair-use guardrails apply (${sub?.freeRpm ?? 60} RPM, up to ${sub?.concurrency ?? 8} streams).`}
              </div>
            </div>
          </Card>

          {/* Plan Selection Cards */}
          <div className="grid gap-6 md:grid-cols-2">
            {/* Free Card */}
            <Card className="flex flex-col p-6">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold uppercase tracking-wider text-mut">Free</span>
                {!sub?.isProUnlimited && <Badge tone="good">Current Plan</Badge>}
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="font-mono text-3xl font-semibold text-fg">
                  {currency === "USD" ? "$0" : "₹0"}
                </span>
                <span className="text-xs text-mut2">1 Million Tokens / Day</span>
              </div>
              <p className="mt-2 text-[13px] text-mut">
                Shared 1,000,000 daily free token allowance across the two selected AI models. Resets at midnight (
                {timezone}).
              </p>
              <ul className="mt-5 flex-1 space-y-2 border-t border-line pt-4 text-xs text-mut">
                {[
                  "1,000,000 free tokens per day",
                  `Includes: ${eligibleFreeModels.map((s) => modelNameLookup.get(s.toLowerCase()) || s).join(", ")}`,
                  "OpenAI-compatible API key & streaming",
                  "Playground & usage analytics included",
                  "No payment required",
                ].map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="mt-0.5 size-3.5 shrink-0 text-accent" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-6">
                <Button variant="secondary" className="w-full" disabled>
                  {sub?.isProUnlimited ? "Fallback After Pass Expiry" : "Included Free"}
                </Button>
              </div>
            </Card>

            {/* 15-Day Pass Card */}
            <Card className="flex flex-col border-accent/50 p-6">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold uppercase tracking-wider text-fg">
                  {passDays}-Day Unlimited Pass
                </span>
                <Badge tone="accent">{sub?.isProUnlimited ? "Active" : "One-Time Pass"}</Badge>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="font-mono text-3xl font-semibold text-fg tabular-nums">{passPriceDisplay}</span>
                <span className="text-xs text-mut2">/ {passDays} Days (no auto-renewal)</span>
              </div>
              <p className="mt-2 text-[13px] text-mut">
                Remove the standard 1M daily token allowance for {passDays} days across the same two designated AI
                models under honest fair-use safeguards.
              </p>
              <ul className="mt-5 flex-1 space-y-2 border-t border-line pt-4 text-xs text-mut">
                {[
                  `${passDays} days access from payment confirmation`,
                  `Eligible models: ${eligiblePassModels.map((s) => modelNameLookup.get(s.toLowerCase()) || s).join(", ")}`,
                  "No standard 1M daily token cap on eligible models",
                  "Unlimited eligible requests & responses",
                  "One-time payment — zero recurring charges",
                ].map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="mt-0.5 size-3.5 shrink-0 text-accent" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-6">
                <Button
                  className="w-full"
                  loading={busy}
                  disabled={busy}
                  onClick={() => void checkoutPass()}
                >
                  {sub?.isProUnlimited
                    ? `Extend +${passDays} Days (${passPriceDisplay})`
                    : `Unlock ${passDays} Days (${passPriceDisplay})`}
                </Button>
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

export default function SubscriptionsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center font-mono text-xs text-mut">Loading plan details...</div>}>
      <SubscriptionsContent />
    </Suspense>
  );
}
