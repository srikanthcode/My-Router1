"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertCircle, Building2, Check, Clock, Cpu, RefreshCw, ShieldCheck, XCircle } from "lucide-react";
import { api, ApiError, cx, formatINR } from "@/lib/api";
import { useSession } from "@/components/DashboardShell";
import { Badge, Button, Card, Input, Modal, Skeleton, useToast } from "@/components/ui";
import { DEFAULT_PLANS, DEFAULT_PLANS_USD, type PlansApiResponse, type PlanSummary } from "@/lib/server-api";
import {
  classifyCheckoutApiError,
  classifyRazorpayFailure,
  type ClassifiedPaymentError,
} from "@/lib/payment-errors";
import { DEFAULT_USD_TO_INR_RATE } from "@/lib/pricing-engine";

interface AllowanceSummary {
  id: string;
  planSlug: string;
  budgetPaise: number;
  usedPaise: number;
  reservedPaise: number;
  remainingPaise: number;
  tokensUsed: number;
  eligibleModels: string[];
  status: string;
  periodStart: string;
  periodEnd: string;
}

interface SubscriptionMeResponse {
  subscription: {
    hasSubscription: boolean;
    subscriptionId?: string | null;
    planSlug: string;
    planName: string;
    lifecycleStatus?: string;
    autoRenew?: boolean;
    allowWalletOverage?: boolean;
    lockedPricePaise?: number | null;
    hasMeteredAllowance?: boolean;
    allowance?: AllowanceSummary | null;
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
  allowance?: AllowanceSummary | null;
  dailyFreeQuota: {
    dailyLimit: number;
    tokensConsumed: number;
    tokensReserved: number;
    tokensRemaining: number;
    timezone?: string;
    dayKey: string;
    nextResetAt: string;
    eligibleModels?: string[];
    perModel: Array<{
      modelSlug: string;
      dailyLimit: number;
      tokensConsumed: number;
      tokensRemaining: number;
    }>;
  };
  comboConfig?: {
    allowancePaise: number;
    eligibleModels: string[];
    fairUsePolicy: {
      rpmLimit: number;
      concurrencyLimit: number;
      dailySoftTokenCap: number;
      policySummary: string;
    };
  };
  usdCheckoutSupported?: boolean;
  pendingPayment?: {
    paymentId: string;
    invoice: string;
    planSlug: string | null;
    amountPaise: number;
    amountFormatted: string;
    currency: string;
    gatewayOrderId: string | null;
    gatewayPaymentId: string | null;
    status: string;
    state: "fulfilled" | "confirming" | "failed" | "refunded" | "needs_review";
    needsReview?: boolean;
    reviewReason?: string | null;
    failureReason?: string | null;
    createdAt: string;
  } | null;
}

let razorpayScriptPromise: Promise<boolean> | null = null;

function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  if ((window as any).Razorpay) return Promise.resolve(true);
  if (razorpayScriptPromise) return razorpayScriptPromise;
  razorpayScriptPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existing) {
      if (existing.dataset.rzpState === "loaded") {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        if ((window as any).Razorpay) {
          resolve(true);
          return;
        }
      }
      if (existing.dataset.rzpState === "error") {
        existing.remove();
      } else {
        const timer = setTimeout(() => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const ok = Boolean((window as any).Razorpay);
          if (!ok) razorpayScriptPromise = null;
          resolve(ok);
        }, 6000);
        existing.addEventListener("load", () => {
          clearTimeout(timer);
          existing.dataset.rzpState = "loaded";
          resolve(true);
        }, { once: true });
        existing.addEventListener("error", () => {
          clearTimeout(timer);
          existing.dataset.rzpState = "error";
          razorpayScriptPromise = null;
          resolve(false);
        }, { once: true });
        return;
      }
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.dataset.rzpState = "loading";
    script.onload = () => {
      script.dataset.rzpState = "loaded";
      resolve(true);
    };
    script.onerror = () => {
      script.dataset.rzpState = "error";
      razorpayScriptPromise = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });
  return razorpayScriptPromise;
}

function convertPaiseToUsdCents(paise: number, usdRate: number): number {
  if (paise <= 0) return 0;
  return Math.max(100, Math.ceil(paise / usdRate));
}

function formatUsdCents(cents: number): string {
  if (cents === 0) return "$0";
  return `$${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
}

function formatResetCountdown(nextResetAt?: string): string {
  if (!nextResetAt) return "Midnight IST";
  const ms = Math.max(0, new Date(nextResetAt).getTime() - Date.now());
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return `${h}h ${m}m`;
}

function formatPeriodRemaining(expiresAt?: string | null): string {
  if (!expiresAt) return "";
  const ms = Math.max(0, new Date(expiresAt).getTime() - Date.now());
  const days = Math.floor(ms / 86_400_000);
  const hours = Math.floor((ms % 86_400_000) / 3_600_000);
  return `${days}d ${hours}h left`;
}

function SubscriptionsContent() {
  const toast = useToast();
  const { me, refresh } = useSession();
  const searchParams = useSearchParams();
  const rawRequestedPlan = (searchParams.get("plan") || "").toLowerCase().trim();
  const isLegacyPassBookmark = rawRequestedPlan === "pro-unlimited" || rawRequestedPlan === "ai-text-combo";
  const requestedPlan = isLegacyPassBookmark ? "text-combo-4" : rawRequestedPlan;
  const requestedCurrency = (searchParams.get("currency") || "").toUpperCase().trim();

  const [currency, setCurrency] = useState<"INR" | "USD">(requestedCurrency === "USD" ? "USD" : "INR");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyPlanSlug, setBusyPlanSlug] = useState<string | null>(null);
  const [syncingPaymentId, setSyncingPaymentId] = useState<string | null>(null);
  const [savingPref, setSavingPref] = useState(false);
  const [canceling, setCanceling] = useState(false);
  const [couponCode, setCouponCode] = useState((searchParams.get("coupon") || "").trim().toUpperCase());
  const [subData, setSubData] = useState<SubscriptionMeResponse | null>(null);
  const [plansMeta, setPlansMeta] = useState<PlansApiResponse | null>(null);
  const [checkoutError, setCheckoutError] = useState<ClassifiedPaymentError | null>(null);
  const attemptKeyRef = useRef<{ signature: string; key: string } | null>(null);

  const getAttemptKey = useCallback((signature: string): string => {
    if (attemptKeyRef.current && attemptKeyRef.current.signature === signature) {
      return attemptKeyRef.current.key;
    }
    const key =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? `sub-${crypto.randomUUID()}`
        : `sub-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    attemptKeyRef.current = { signature, key };
    return key;
  }, []);

  const resetAttemptKey = useCallback(() => {
    attemptKeyRef.current = null;
  }, []);

  // Business modal
  const [bizOpen, setBizOpen] = useState(false);
  const [bizSubmitting, setBizSubmitting] = useState(false);
  const [bizEmail, setBizEmail] = useState("");
  const [bizCompany, setBizCompany] = useState("");
  const [bizUseCase, setBizUseCase] = useState("");

  const loadAll = useCallback(async () => {
    setLoadError(null);
    try {
      const [subRes, plansRes] = await Promise.all([
        api<SubscriptionMeResponse>("/subscriptions/me"),
        fetch("/api/plans", { cache: "no-store" })
          .then((r) => (r.ok ? (r.json() as Promise<PlansApiResponse>) : null))
          .catch(() => null),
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
    if (me?.user?.email && !bizEmail) setBizEmail(me.user.email);
  }, [me, bizEmail]);

  useEffect(() => {
    void refresh();
    void loadAll();
    void loadRazorpayScript();
  }, [refresh, loadAll]);

  const sub = subData?.subscription;
  const allowance = subData?.allowance ?? sub?.allowance;
  const quota = subData?.dailyFreeQuota;
  const cfg = plansMeta?.config as (PlansApiResponse["config"] & { usdCheckoutSupported?: boolean }) | undefined;

  const usdRate = cfg?.usdToInrRate ?? DEFAULT_USD_TO_INR_RATE;
  const usdCheckoutSupported = subData?.usdCheckoutSupported ?? cfg?.usdCheckoutSupported;
  const isUsdCheckoutBlocked = currency === "USD" && usdCheckoutSupported === false;
  const blockingSubPayment = Boolean(
    subData?.pendingPayment &&
    subData.pendingPayment.state === "confirming" &&
    (subData.pendingPayment.status === "authorized" || Boolean(subData.pendingPayment.gatewayPaymentId)),
  );
  const dailyLimit = quota?.dailyLimit ?? cfg?.dailyAllowanceTokens ?? 1_000_000;
  const tokensUsed = (quota?.tokensConsumed ?? 0) + (quota?.tokensReserved ?? 0);
  const tokensRemaining = quota?.tokensRemaining ?? Math.max(0, dailyLimit - tokensUsed);
  const usagePct = Math.min(100, Math.round((tokensUsed / Math.max(1, dailyLimit)) * 100));
  const timezone = quota?.timezone ?? cfg?.dailyQuotaTimezone ?? "Asia/Kolkata";

  useEffect(() => {
    resetAttemptKey();
  }, [currency, couponCode, sub?.allowWalletOverage, sub?.autoRenew, resetAttemptKey]);

  const fallbackPlans = currency === "USD" ? DEFAULT_PLANS_USD : DEFAULT_PLANS;
  const planList: PlanSummary[] =
    plansMeta?.items && plansMeta.items.length > 0
      ? plansMeta.items.map((p) => {
        if (currency === "USD") {
          const usdCents = p.priceUsdCents ?? convertPaiseToUsdCents(p.pricePaise, usdRate);
          return {
            ...p,
            currency: "USD",
            priceFormatted: p.isCustom ? "Custom" : formatUsdCents(usdCents),
          };
        }
        return p;
      })
      : fallbackPlans;

  async function syncSubPaymentStatus(paymentId: string) {
    setSyncingPaymentId(paymentId);
    try {
      const res = await api<{
        synced: boolean;
        state?: string;
        status: string;
        failureReason?: string | null;
        reviewReason?: string | null;
      }>(`/subscriptions/payments/${paymentId}/sync`, { method: "POST" });
      if (res.status === "captured" || res.state === "fulfilled" || res.state === "already_fulfilled") {
        setCheckoutError(null);
        resetAttemptKey();
        toast.push(res.synced ? "Plan active! Subscription activated." : "Plan already active for this payment.", "success");
      } else if (res.state === "confirming" || res.status === "created" || res.status === "authorized") {
        toast.push("Confirming payment with Razorpay. Check again in a few moments.", "info");
      } else if (res.state === "needs_review") {
        toast.push(res.reviewReason || "Payment flagged for manual verification.", "error");
      } else {
        toast.push(res.failureReason ? `Payment ${res.status}: ${res.failureReason}` : `Current Razorpay status: ${res.status}`, "info");
      }
      await Promise.all([refresh(), loadAll()]);
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : "Could not check subscription payment status.", "error");
    } finally {
      setSyncingPaymentId(null);
    }
  }

  async function cancelSubPendingPayment(paymentId: string) {
    setSyncingPaymentId(paymentId);
    try {
      const res = await api<{ cancelled?: boolean; status: string }>(`/subscriptions/payments/${paymentId}/cancel`, { method: "POST" });
      if (res.status === "captured") {
        setCheckoutError(null);
        resetAttemptKey();
        toast.push("Plan active! Subscription payment confirmed.", "success");
      } else if (res.cancelled) {
        resetAttemptKey();
        toast.push("Unpaid checkout discarded. You can try again now.", "info");
      } else {
        toast.push("Payment attempt still settling with Razorpay. Check status again in a moment.", "info");
      }
      await Promise.all([refresh(), loadAll()]);
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : "Could not discard pending checkout.", "error");
    } finally {
      setSyncingPaymentId(null);
    }
  }

  async function checkoutPlan(plan: PlanSummary) {
    if (busyPlanSlug) return;
    if (isUsdCheckoutBlocked) {
      const msg = "USD / International cards pending activation — pay in INR (UPI / Domestic Cards / NetBanking).";
      setCheckoutError(classifyCheckoutApiError(msg, "usd_checkout_not_supported"));
      toast.push(msg, "error");
      return;
    }
    setCheckoutError(null);
    if (subData?.pendingPayment && subData.pendingPayment.state === "confirming") {
      const pending = subData.pendingPayment;
      if (pending.status === "authorized" || Boolean(pending.gatewayPaymentId)) {
        toast.push(`Confirming payment ${pending.invoice}. Check payment status first before paying again.`, "info");
        return;
      }
      try {
        const cRes = await api<{ cancelled?: boolean; status: string }>(`/subscriptions/payments/${pending.paymentId}/cancel`, { method: "POST" });
        if (cRes.status === "captured") {
          resetAttemptKey();
          toast.push("Plan active! Your previous payment confirmed.", "success");
          await Promise.all([refresh(), loadAll()]);
          return;
        }
        if (!cRes.cancelled) {
          toast.push(`Confirming payment ${pending.invoice}. Check status again in a moment.`, "info");
          await loadAll();
          return;
        }
        resetAttemptKey();
      } catch {
        /* continue cleanly */
      }
    }
    setBusyPlanSlug(plan.slug);
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let focusHandler: (() => void) | null = null;
    const stopPolling = () => {
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
      if (focusHandler && typeof window !== "undefined") {
        window.removeEventListener("focus", focusHandler);
        document.removeEventListener("visibilitychange", focusHandler);
        focusHandler = null;
      }
    };
    try {
      const loaded = await loadRazorpayScript();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      if (!loaded || !(window as any).Razorpay) {
        const msg = "Could not load Razorpay checkout. Please check your connection.";
        setCheckoutError(classifyCheckoutApiError(msg));
        toast.push(msg, "error");
        setBusyPlanSlug(null);
        return;
      }

      const allowOverage = sub?.allowWalletOverage ?? false;
      const autoRenew = sub?.autoRenew ?? false;
      const normalizedCoupon = couponCode.trim().toUpperCase();
      const attemptSig = `sub:${plan.slug}:${currency}:${normalizedCoupon}:${allowOverage}:${autoRenew}`;
      const idempotencyKey = getAttemptKey(attemptSig);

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
          planSlug: plan.slug,
          currency,
          couponCode: normalizedCoupon || undefined,
          allowWalletOverage: allowOverage,
          autoRenew,
          idempotencyKey,
        },
      });

      if (!orderRes.gatewayOrderId) throw new Error("Could not initialize Razorpay order.");
      const razorpayKey = orderRes.keyId || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
      if (!razorpayKey) {
        const msg = "Payment gateway key is not configured.";
        setCheckoutError(classifyCheckoutApiError(msg));
        toast.push(msg, "error");
        setBusyPlanSlug(null);
        return;
      }

      let settled = false;
      const confirmActivation = async () => {
        if (settled) return;
        settled = true;
        stopPolling();
        resetAttemptKey();
        setCheckoutError(null);
        toast.push(`Plan active! ${plan.name} has been activated.`, "success");
        await Promise.all([refresh(), loadAll()]);
        setBusyPlanSlug(null);
      };

      const subPrefill: Record<string, string> = {};
      if (me?.user?.name?.trim()) subPrefill.name = me.user.name.trim();
      if (me?.user?.email?.trim()) subPrefill.email = me.user.email.trim();

      const options = {
        key: razorpayKey,
        amount: orderRes.amountPaise,
        currency: orderRes.currency || currency,
        name: "ProRouter",
        description: `${plan.name} (${plan.priceFormatted} / ${plan.period})`,
        image: "https://www.prorouter.in/icon.svg",
        order_id: orderRes.gatewayOrderId,
        timeout: 300,
        retry: { enabled: true, max_count: 4 },
        notes: {
          invoice: orderRes.invoice,
          prorouter_payment_id: orderRes.paymentId,
          flow: "subscription",
          plan_slug: plan.slug,
        },
        handler: async function (response: {
          razorpay_payment_id: string;
          razorpay_order_id: string;
          razorpay_signature: string;
        }) {
          stopPolling();
          if (settled) return;
          try {
            let activatedConfirmed = false;
            let stillConfirming = false;
            let lastErr: unknown = null;
            for (let attempt = 0; attempt < 3; attempt++) {
              try {
                const verifyRes = await api<{
                  success: boolean;
                  confirming?: boolean;
                  state?: string;
                  status: string;
                }>("/subscriptions/verify", {
                  method: "POST",
                  body: {
                    paymentId: orderRes.paymentId,
                    razorpayPaymentId: response.razorpay_payment_id,
                    razorpayOrderId: response.razorpay_order_id,
                    razorpaySignature: response.razorpay_signature,
                  },
                });
                if (verifyRes.confirming || verifyRes.state === "confirming") {
                  stillConfirming = true;
                } else if (
                  verifyRes.status === "activated" ||
                  verifyRes.status === "already_activated" ||
                  verifyRes.status === "captured" ||
                  verifyRes.state === "fulfilled" ||
                  verifyRes.state === "already_fulfilled"
                ) {
                  activatedConfirmed = true;
                }
                break;
              } catch (err) {
                lastErr = err;
                if (err instanceof ApiError && err.status >= 400 && err.status < 500 && err.status !== 408 && err.status !== 429) {
                  break;
                }
                await new Promise((r) => setTimeout(r, 900));
              }
            }
            if (!activatedConfirmed && !stillConfirming) {
              const syncRes = await api<{ status: string; state?: string }>(`/subscriptions/payments/${orderRes.paymentId}/sync`, { method: "POST" }).catch(() => null);
              if (syncRes?.status === "captured" || syncRes?.state === "fulfilled" || syncRes?.state === "already_fulfilled") {
                activatedConfirmed = true;
              } else if (syncRes?.state === "confirming") {
                stillConfirming = true;
              }
            }
            if (activatedConfirmed) {
              await confirmActivation();
              return;
            }
            if (stillConfirming || (!lastErr || !(lastErr instanceof ApiError) || lastErr.status >= 500)) {
              toast.push(`Confirming payment (ref: ${orderRes.invoice}). Click Check payment status if delayed.`, "info");
              await Promise.all([refresh(), loadAll()]);
              setBusyPlanSlug(null);
              return;
            }
            throw lastErr;
          } catch (verifyErr) {
            const errMsg =
              verifyErr instanceof ApiError
                ? `${verifyErr.message} Use Check payment status if money was debited.`
                : "Confirming payment timed out. Click Check payment status below to update.";
            setCheckoutError(
              classifyCheckoutApiError(errMsg, verifyErr instanceof ApiError ? verifyErr.code : "timeout"),
            );
            toast.push(errMsg, "error");
            await Promise.all([refresh(), loadAll()]);
            setBusyPlanSlug(null);
          }
        },
        prefill: subPrefill,
        modal: {
          ondismiss: async () => {
            stopPolling();
            if (settled) return;
            let cancelledUnpaid = false;
            try {
              await new Promise((r) => setTimeout(r, 1200));
              const syncRes = await api<{ status: string; state?: string; gatewayPaymentId?: string | null }>(`/subscriptions/payments/${orderRes.paymentId}/sync`, { method: "POST" });
              if (syncRes.status === "captured" || syncRes.state === "fulfilled" || syncRes.state === "already_fulfilled") {
                await confirmActivation();
                return;
              }
              if (syncRes.status === "created" && !syncRes.gatewayPaymentId) {
                await api(`/subscriptions/payments/${orderRes.paymentId}/cancel`, { method: "POST" }).catch(() => { });
                resetAttemptKey();
                cancelledUnpaid = true;
              }
            } catch {
              /* ignore if unpaid cancel */
            }
            if (cancelledUnpaid) {
              setCheckoutError(classifyRazorpayFailure({ reason: "payment_cancelled" }));
            }
            await loadAll();
            setBusyPlanSlug(null);
          },
        },
        theme: { color: "#2458D3" },
      };

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const rzp = new (window as any).Razorpay(options);
      // Keep modal polling alive on single-attempt failure so retry/method switch in the same popup auto-activates
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      rzp.on("payment.failed", async (failRes: any) => {
        const classified = classifyRazorpayFailure(failRes?.error);
        setCheckoutError(classified);
        toast.push(`${classified.message} You can retry with another method in the popup.`, "error");
        await api(`/subscriptions/payments/${orderRes.paymentId}/sync`, { method: "POST" }).catch(() => { });
        await loadAll();
      });
      rzp.open();

      const checkSubSyncNow = () => {
        if (settled) return;
        void api<{ status: string; state?: string }>(`/subscriptions/payments/${orderRes.paymentId}/sync`, { method: "POST" })
          .then((syncRes) => {
            if (
              (syncRes?.status === "captured" ||
                syncRes?.state === "fulfilled" ||
                syncRes?.state === "already_fulfilled") &&
              !settled
            ) {
              void confirmActivation();
            }
          })
          .catch(() => { });
      };

      if (typeof window !== "undefined") {
        focusHandler = () => {
          if (document.visibilityState === "hidden") return;
          checkSubSyncNow();
        };
        window.addEventListener("focus", focusHandler);
        document.addEventListener("visibilitychange", focusHandler);
      }

      let pollCount = 0;
      pollTimer = setInterval(() => {
        pollCount += 1;
        if (pollCount > 100 || settled) {
          stopPolling();
          return;
        }
        checkSubSyncNow();
      }, 3000);
    } catch (err) {
      stopPolling();
      setBusyPlanSlug(null);
      const msg = err instanceof ApiError ? err.message : "Could not start subscription checkout.";
      setCheckoutError(classifyCheckoutApiError(msg, err instanceof ApiError ? err.code : undefined));
      toast.push(msg, "error");
    }
  }

  async function togglePreference(patch: { allowWalletOverage?: boolean; autoRenew?: boolean }) {
    setSavingPref(true);
    try {
      await api("/subscriptions/me/preferences", {
        method: "PATCH",
        body: patch,
      });
      toast.push("Subscription preference updated.", "success");
      await Promise.all([refresh(), loadAll()]);
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : "Could not update preference.", "error");
    } finally {
      setSavingPref(false);
    }
  }

  async function cancelCurrentSubscription() {
    setCanceling(true);
    try {
      await api("/subscriptions/cancel", { method: "POST", body: {} });
      toast.push("Subscription canceled. Your prepaid wallet balance remains preserved.", "success");
      await Promise.all([refresh(), loadAll()]);
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : "Could not cancel subscription.", "error");
    } finally {
      setCanceling(false);
    }
  }

  const allowanceUsedPct = allowance
    ? Math.min(100, Math.round(((allowance.usedPaise + allowance.reservedPaise) / Math.max(1, allowance.budgetPaise)) * 100))
    : 0;

  return (
    <div className="fade-up mx-auto max-w-6xl space-y-6 pb-12">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-fg sm:text-2xl">
            Plans, Text Combos &amp; Monthly Allowances
          </h1>
          <p className="mt-1 text-[13.5px] text-mut">
            Manage your active plan allowance, opt-in wallet overage preferences, or compare Text Combo 4 (₹100/mo) and Text Combo 10 (₹300/mo).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-line bg-panel p-1">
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
      </div>

      {isUsdCheckoutBlocked && (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-warn/50 bg-warn/10 p-4 text-xs" role="status">
          <div className="space-y-0.5">
            <p className="font-semibold text-fg">
              USD / International cards pending activation — pay in INR (UPI / Domestic Cards / NetBanking)
            </p>
            <p className="text-mut">
              International card payments are not yet activated on this Razorpay merchant account. Switch to INR to activate your plan immediately.
            </p>
          </div>
          <Button size="sm" onClick={() => setCurrency("INR")}>
            Switch to INR (₹)
          </Button>
        </Card>
      )}

      {(!sub?.hasSubscription || sub?.planSlug === "free" || requestedPlan === "unlimited-5day-100") && sub?.planSlug !== "unlimited-5day-100" && (
        <Card className="flex flex-wrap items-center justify-between gap-4 border-accent/45 bg-panel p-4 text-xs shadow-sm">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="accent">All-Access Pass</Badge>
              <span className="text-sm font-semibold text-fg">
                {currency === "USD"
                  ? "All ProRouter AI Models — $5 for 5 Days Unlimited"
                  : "All ProRouter AI Models — ₹105 for 5 Days Unlimited"}
              </span>
            </div>
            <p className="max-w-2xl text-mut">
              Unlock unlimited requests &amp; responses across every active model in the ProRouter catalog (DeepSeek V4.1, Claude 5.5, GPT-6.2, Gemini 4, Kimi K3.1, Qwen, GLM, Nemotron, Llama &amp; more) for 5 full days via Razorpay under standard fair-use guardrails (60 RPM, 8 concurrent streams).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {currency === "USD" ? (
              <Button size="sm" onClick={() => setCurrency("INR")}>
                $5 USD (Switch to INR · ₹105 to pay)
              </Button>
            ) : (
              <Button
                size="sm"
                loading={busyPlanSlug === "unlimited-5day-100"}
                disabled={Boolean(busyPlanSlug) || blockingSubPayment}
                onClick={() =>
                  void checkoutPlan({
                    id: "unlimited-5day-100",
                    slug: "unlimited-5day-100",
                    name: "5-Day All-Models Unlimited Pass",
                    tagline: "5-day unlimited access across all active ProRouter models for ₹105.",
                    pricePaise: 10500,
                    currency: "INR",
                    priceFormatted: "₹105",
                    period: "5 days",
                    durationDays: 5,
                    billingMode: "legacy_pass",
                    features: [
                      "5-day unlimited requests & responses across all models",
                      "60 RPM · 8 concurrent streams · Manual renewal",
                    ],
                    freeRpm: 60,
                    freeRph: 2000,
                    freeRpd: 25000,
                    concurrency: 8,
                    queuePriority: 1,
                    sortOrder: 997,
                    eligibleModels: ["*"],
                  })
                }
              >
                Pay ₹105 & Unlock All Models (5 Days)
              </Button>
            )}
          </div>
        </Card>
      )}

      {(!sub?.hasSubscription || sub?.planSlug === "free" || requestedPlan === "deepseek-launch-1") && sub?.planSlug !== "deepseek-launch-1" && (
        <Card className="flex flex-wrap items-center justify-between gap-4 border-accent/40 bg-panel p-4 text-xs shadow-sm">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="accent">Launch Offer</Badge>
              <span className="text-sm font-semibold text-fg">
                {currency === "USD"
                  ? "deepseek-v4.1-flash-1214-free — $1 for this month"
                  : "deepseek-v4.1-flash-1214-free — ₹50 for this month"}
              </span>
            </div>
            <p className="max-w-2xl text-mut">
              Activate 30-day unlimited monthly access to <span className="font-mono text-fg">deepseek-v4.1-flash-1214-free</span>{" "}
              (1M context, tool calling, reasoning, streaming) for a one-time {currency === "USD" ? "$1" : "₹50"} payment under standard fair-use guardrails (60 RPM, 8 concurrent streams).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {currency === "USD" ? (
              <Button size="sm" onClick={() => setCurrency("INR")}>
                $1 USD (Switch to INR · ₹50 to pay)
              </Button>
            ) : (
              <Button
                size="sm"
                loading={busyPlanSlug === "deepseek-launch-1"}
                disabled={Boolean(busyPlanSlug) || blockingSubPayment}
                onClick={() =>
                  void checkoutPlan({
                    id: "deepseek-launch-1",
                    slug: "deepseek-launch-1",
                    name: "deepseek-v4.1-flash-1214-free Launch Pass",
                    tagline: "30-day monthly access to deepseek-v4.1-flash-1214-free for ₹50.",
                    pricePaise: 5000,
                    currency: "INR",
                    priceFormatted: "₹50",
                    period: "30 days",
                    durationDays: 30,
                    billingMode: "legacy_pass",
                    features: [
                      "30-day deepseek-v4.1-flash-1214-free access",
                      "1M context · Tools · Reasoning · Stream",
                    ],
                    freeRpm: 60,
                    freeRph: 1500,
                    freeRpd: 20000,
                    concurrency: 8,
                    queuePriority: 1,
                    sortOrder: 998,
                    eligibleModels: ["deepseek-v4.1-flash-1214-free", "deepseek-v4.1-flash"],
                  })
                }
              >
                Pay ₹50 & Unlock Now
              </Button>
            )}
          </div>
        </Card>
      )}

      {isLegacyPassBookmark && (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-accent/40 bg-accent/5 p-4 text-xs text-fg">
          <div>
            <strong className="font-semibold text-accent">Plan Updated:</strong> Legacy pass plans have been
            superseded by <strong className="font-semibold">Text Combo 4 (₹100/month)</strong> and{" "}
            <strong className="font-semibold">Text Combo 10 (₹300/month)</strong>, plus Pay-As-You-Go wallet recharges starting at ₹1.
          </div>
          <Link href="/dashboard/wallet" className="font-mono font-semibold text-accent hover:underline">
            Recharge from ₹1 →
          </Link>
        </Card>
      )}

      {subData?.pendingPayment && (subData.pendingPayment.state === "confirming" || subData.pendingPayment.state === "needs_review" || subData.pendingPayment.state === "failed") && (
        <Card
          className={cx(
            "flex flex-wrap items-center justify-between gap-3 p-4 text-xs",
            subData.pendingPayment.state === "confirming"
              ? "border-warn/50 bg-warn/10"
              : "border-bad/40 bg-bad/5",
          )}
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={subData.pendingPayment.state === "confirming" ? "neutral" : "bad"}>
                {subData.pendingPayment.state === "confirming"
                  ? "Confirming payment"
                  : subData.pendingPayment.state === "needs_review"
                    ? "Needs review"
                    : "Previous payment failed"}
              </Badge>
              <span className="font-mono font-semibold text-fg">Ref: {subData.pendingPayment.invoice}</span>
              <span className="font-mono text-mut">{subData.pendingPayment.amountFormatted}</span>
            </div>
            <p className="text-mut">
              Purchase ID <span className="font-mono text-fg">{subData.pendingPayment.paymentId}</span>
              {subData.pendingPayment.gatewayOrderId ? ` · Order ${subData.pendingPayment.gatewayOrderId}` : ""}.{" "}
              {subData.pendingPayment.reviewReason ||
                subData.pendingPayment.failureReason ||
                "Confirm status before starting another payment so you are not charged twice."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {subData.pendingPayment.status === "created" && !subData.pendingPayment.gatewayPaymentId && (
              <Button
                size="sm"
                variant="ghost"
                loading={syncingPaymentId === subData.pendingPayment.paymentId}
                onClick={() => void cancelSubPendingPayment(subData.pendingPayment!.paymentId)}
              >
                Discard &amp; retry
              </Button>
            )}
            <Button
              size="sm"
              variant="secondary"
              loading={syncingPaymentId === subData.pendingPayment.paymentId}
              onClick={() => void syncSubPaymentStatus(subData.pendingPayment!.paymentId)}
            >
              <RefreshCw className="size-3.5 mr-1.5" /> Check payment status
            </Button>
          </div>
        </Card>
      )}

      {checkoutError && (
        <Card
          className={cx(
            "flex flex-wrap items-start justify-between gap-3 p-4 text-xs",
            checkoutError.kind === "retryable_cancel"
              ? "border-warn/50 bg-warn/10"
              : "border-bad/40 bg-bad/5",
          )}
          role="alert"
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={checkoutError.kind === "retryable_cancel" ? "neutral" : "bad"}>
                {checkoutError.kind === "provider_decline"
                  ? "Provider decline"
                  : checkoutError.kind === "bank_decline"
                    ? "Bank / UPI decline"
                    : checkoutError.kind === "international_unsupported"
                      ? "Currency / method unavailable"
                      : checkoutError.kind === "timeout"
                        ? "Bank timeout"
                        : checkoutError.kind === "retryable_cancel"
                          ? "Retryable cancel"
                          : "Checkout notice"}
              </Badge>
              <span className="font-semibold text-fg">{checkoutError.title}</span>
            </div>
            <p className="text-mut">{checkoutError.message}</p>
          </div>
          <div className="flex items-center gap-2">
            {checkoutError.kind === "international_unsupported" && currency === "USD" && (
              <Button size="sm" onClick={() => { setCurrency("INR"); setCheckoutError(null); }}>
                Pay in INR
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={() => setCheckoutError(null)}>
              Dismiss
            </Button>
          </div>
        </Card>
      )}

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
          <div className="grid gap-4 md:grid-cols-3">
            <Skeleton className="h-80 w-full" />
            <Skeleton className="h-80 w-full" />
            <Skeleton className="h-80 w-full" />
          </div>
        </div>
      ) : (
        <>
          {/* Current Subscription Status + Metered Monthly Allowance */}
          <Card className="space-y-5 p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-mut2">Active Plan</span>
                  <Badge tone={sub?.hasSubscription ? "good" : "neutral"}>
                    {sub?.hasSubscription ? `Plan active · ${sub.planName}` : "Free Daily Tier"}
                  </Badge>
                  {sub?.lockedPricePaise != null && (
                    <Badge tone="neutral">Locked Rate: {formatINR(sub.lockedPricePaise)}</Badge>
                  )}
                </div>
                <h2 className="text-xl font-semibold text-fg">{sub?.planName || "Free Daily Token Plan"}</h2>
                <p className="text-[13px] text-mut">
                  {sub?.hasSubscription ? (
                    <>
                      {sub.startedAt && `Started ${new Date(sub.startedAt).toLocaleDateString("en-IN")} · `}
                      {sub.expiresAt && `Ends ${new Date(sub.expiresAt).toLocaleDateString("en-IN")} (${formatPeriodRemaining(sub.expiresAt)}) · `}
                      Rate Limit: {sub.freeRpm} RPM · {sub.concurrency} streams
                    </>
                  ) : (
                    <>Rate Limit: {sub?.freeRpm ?? 10} RPM · Daily Free Reset: Midnight ({timezone})</>
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href="/dashboard/wallet"
                  className="inline-flex h-9 items-center justify-center rounded-lg border border-line2 px-3.5 text-xs font-medium text-fg transition-colors hover:border-accent/50 hover:text-accent"
                >
                  Open Wallet
                </Link>
                {sub?.hasSubscription && (
                  <Button size="sm" variant="danger" loading={canceling} onClick={() => void cancelCurrentSubscription()}>
                    <XCircle className="size-3.5 mr-1" /> Cancel Plan
                  </Button>
                )}
              </div>
            </div>

            {/* Metered Allowance Progress Bar for Combo / Developer / Pro */}
            {allowance ? (
              <div className="space-y-3 border-t border-line pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-fg">
                    Monthly Metered Allowance ({formatINR(allowance.usedPaise)} used / {formatINR(allowance.budgetPaise)} total)
                  </span>
                  <span className="font-mono text-accent">
                    {formatINR(allowance.remainingPaise)} remaining · {allowance.tokensUsed.toLocaleString()} tokens
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-line">
                  <div
                    className={cx("h-full transition-all duration-300", allowance.remainingPaise === 0 ? "bg-bad" : "bg-accent")}
                    style={{ width: `${Math.min(100, Math.max(allowanceUsedPct > 0 ? 3 : 0, allowanceUsedPct))}%` }}
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {allowance.eligibleModels.map((slug) => (
                    <span key={slug} className="inline-flex items-center gap-1 rounded border border-line2 bg-ink2/60 px-2 py-0.5 font-mono text-[11px] text-fg">
                      <Cpu className="size-3 text-accent" /> {slug}
                    </span>
                  ))}
                </div>
              </div>
            ) : !sub?.isProUnlimited ? (
              <div className="space-y-3 border-t border-line pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-fg">
                    Daily Free Allowance ({tokensUsed.toLocaleString()} / {dailyLimit.toLocaleString()} tokens)
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-mono text-mut">
                    <Clock className="size-3.5 text-accent" />
                    Resets in {formatResetCountdown(quota?.nextResetAt)} ({timezone})
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-line">
                  <div
                    className={cx("h-full transition-all duration-300", tokensRemaining === 0 ? "bg-bad" : "bg-accent")}
                    style={{ width: `${Math.min(100, Math.max(usagePct > 0 ? 2 : 0, usagePct))}%` }}
                  />
                </div>
              </div>
            ) : null}

            {/* Explicit User Opt-In Preferences for Active Paid Plans */}
            {sub?.hasSubscription && (
              <div className="grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
                <label className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-line bg-ink2/50 p-3.5">
                  <div>
                    <div className="text-xs font-semibold text-fg">Allow Pay-As-You-Go Wallet Overage</div>
                    <p className="mt-0.5 text-[11.5px] text-mut">
                      Off by default. If enabled, requests continue via prepaid wallet balance once your monthly allowance finishes.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    disabled={savingPref}
                    checked={Boolean(sub.allowWalletOverage)}
                    onChange={(e) => void togglePreference({ allowWalletOverage: e.target.checked })}
                    className="mt-1 size-4 accent-accent"
                  />
                </label>

                <label className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-line bg-ink2/50 p-3.5">
                  <div>
                    <div className="text-xs font-semibold text-fg">Renewal Reminder / Auto-Renew Preference</div>
                    <p className="mt-0.5 text-[11.5px] text-mut">
                      Choose whether your plan preference defaults to renewal at cycle end.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    disabled={savingPref}
                    checked={Boolean(sub.autoRenew)}
                    onChange={(e) => void togglePreference({ autoRenew: e.target.checked })}
                    className="mt-1 size-4 accent-accent"
                  />
                </label>
              </div>
            )}

            <div className="flex items-start gap-2.5 rounded-lg border border-line bg-ink2/50 px-3.5 py-2.5 text-xs text-mut">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-accent" />
              <div>
                {sub?.fairUsePolicy?.policySummary ||
                  `Fair-use guardrails apply (${sub?.freeRpm ?? 60} RPM, up to ${sub?.concurrency ?? 8} concurrent streams). Wallet credits never expire on cancellation or downgrade.`}
              </div>
            </div>
          </Card>

          {/* Optional Coupon Bar */}
          <Card className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-mut">
              Have a subscription promo code? Enter it below before clicking <strong className="text-fg">Activate Plan</strong>.
            </div>
            <div className="flex items-center gap-2">
              <Input
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                placeholder="COUPON CODE"
                className="w-44 font-mono text-xs uppercase"
              />
              {couponCode && (
                <Badge tone="accent">Code Ready: {couponCode}</Badge>
              )}
            </div>
          </Card>

          {/* Plan Selection Cards */}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {planList.map((p) => {
              const isCurrent = sub?.planSlug === p.slug;
              const isHighlighted = requestedPlan ? requestedPlan === p.slug : p.slug === "ai-text-combo";
              const isCustom = Boolean(p.isCustom || p.slug === "business");

              return (
                <Card
                  key={p.slug}
                  className={cx(
                    "flex flex-col p-6",
                    isHighlighted ? "border-accent/60 ring-1 ring-accent/30" : "border-line",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold uppercase tracking-wider text-fg">{p.name}</span>
                    {isCurrent ? (
                      <Badge tone="good">Current Plan</Badge>
                    ) : p.slug === "ai-text-combo" ? (
                      <Badge tone="accent">4-Model Combo</Badge>
                    ) : isCustom ? (
                      <Badge tone="neutral">Enterprise</Badge>
                    ) : null}
                  </div>

                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="font-mono text-3xl font-semibold text-fg tabular-nums">{p.priceFormatted}</span>
                    {!isCustom && <span className="text-xs text-mut2">/ {p.period}</span>}
                  </div>

                  <p className="mt-2 text-[13px] text-mut">{p.tagline}</p>

                  <dl className="mt-3 grid grid-cols-3 gap-2 rounded-lg border border-line bg-ink2/50 p-2 text-center font-mono text-[11px]">
                    <div>
                      <dt className="text-mut2">RPM</dt>
                      <dd className="font-semibold text-fg">{p.freeRpm}</dd>
                    </div>
                    <div>
                      <dt className="text-mut2">Streams</dt>
                      <dd className="font-semibold text-fg">{p.concurrency}</dd>
                    </div>
                    <div>
                      <dt className="text-mut2">Pool</dt>
                      <dd className="font-semibold text-accent">
                        {p.slug === "free"
                          ? "1M/day"
                          : (p.monthlyAllowancePaise ?? 0) > 0
                            ? formatINR(p.monthlyAllowancePaise!)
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
                    {p.slug === "free" ? (
                      <Button variant="secondary" className="w-full" disabled>
                        {isCurrent ? "Current Free Plan" : "Default Fallback Tier"}
                      </Button>
                    ) : isCustom ? (
                      <Button variant="secondary" className="w-full" onClick={() => setBizOpen(true)}>
                        <Building2 className="size-3.5 mr-1.5" /> Request Business Quote
                      </Button>
                    ) : (
                      <Button
                        className="w-full"
                        loading={busyPlanSlug === p.slug}
                        disabled={Boolean(busyPlanSlug) || blockingSubPayment || isUsdCheckoutBlocked}
                        onClick={() => void checkoutPlan(p)}
                      >
                        {isUsdCheckoutBlocked
                          ? "USD pending activation — pay in INR"
                          : blockingSubPayment
                            ? "Confirming pending payment..."
                            : isCurrent
                              ? `Renew / Extend ${p.name} (${p.priceFormatted})`
                              : `Activate ${p.name} (${p.priceFormatted})`}
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        </>
      )}

      {/* Business Inquiry Modal */}
      <Modal open={bizOpen} onClose={() => setBizOpen(false)} title="Business Plan Inquiry">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBizSubmitting(true);
            try {
              await api("/subscriptions/business-inquiry", {
                method: "POST",
                body: {
                  name: me?.user?.name || "Dashboard User",
                  email: bizEmail,
                  company: bizCompany,
                  expectedMonthlyBudget: "Custom Enterprise",
                  useCase: bizUseCase,
                },
              });
              toast.push("Business inquiry submitted successfully.", "success");
              setBizOpen(false);
            } catch (err) {
              toast.push(err instanceof ApiError ? err.message : "Could not send inquiry.", "error");
            } finally {
              setBizSubmitting(false);
            }
          }}
          className="space-y-3"
        >
          <div>
            <label className="text-xs text-mut">Work Email</label>
            <Input type="email" value={bizEmail} onChange={(e) => setBizEmail(e.target.value)} className="mt-1" required />
          </div>
          <div>
            <label className="text-xs text-mut">Company Name</label>
            <Input value={bizCompany} onChange={(e) => setBizCompany(e.target.value)} placeholder="Acme Labs" className="mt-1" />
          </div>
          <div>
            <label className="text-xs text-mut">Requirements &amp; Monthly Token Volume</label>
            <textarea
              rows={3}
              value={bizUseCase}
              onChange={(e) => setBizUseCase(e.target.value)}
              placeholder="Required RPM, preferred models, GST invoicing needs..."
              className="mt-1 w-full rounded-lg border border-line2 bg-ink2/60 p-3 text-xs text-fg focus:border-accent focus:outline-none"
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setBizOpen(false)}>Cancel</Button>
            <Button type="submit" loading={bizSubmitting}>Send Inquiry</Button>
          </div>
        </form>
      </Modal>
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
