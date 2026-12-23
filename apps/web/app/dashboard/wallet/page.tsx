"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
    AlertTriangle,
    ArrowDownToLine,
    ArrowRight,
    ArrowUpFromLine,
    Check,
    CheckCircle2,
    Clock,
    CreditCard,
    Download,
    History,
    Lock,
    Package,
    Printer,
    Receipt,
    RefreshCw,
    ShieldCheck,
    SlidersHorizontal,
    Wallet,
} from "lucide-react";
import { ApiError, api, cx, formatINR, timeAgo } from "@/lib/api";
import { Badge, Button, Card, EmptyState, Input, Modal, Skeleton, useToast } from "@/components/ui";
import { useSession } from "@/components/DashboardShell";
import { useDashboardEvents } from "@/lib/useDashboardEvents";
import {
    classifyCheckoutApiError,
    classifyRazorpayFailure,
    type ClassifiedPaymentError,
} from "@/lib/payment-errors";
import { DEFAULT_PLANS, DEFAULT_PLANS_USD } from "@/lib/server-api";

interface WalletLimits {
    dailySpendLimitPaise: number | null;
    monthlySpendLimitPaise: number | null;
    maxRequestCostPaise: number | null;
    lowBalanceThresholdPaise: number;
    lowBalanceWarning: boolean;
}

interface WalletData {
    balancePaise: number;
    balanceFormatted: string;
    availableBalancePaise?: number;
    reservedBalancePaise?: number;
    totalDepositsPaise?: number;
    totalUsageChargesPaise?: number;
    promotionalCreditsPaise?: number;
    currentMonthUsagePaise?: number;
    todayUsagePaise?: number;
    limits?: WalletLimits;
    currency: string;
    usdCheckoutSupported?: boolean;
    transactions: Array<{
        id: string;
        type: string;
        amountPaise: number;
        amountFormatted: string;
        balanceAfterPaise: number;
        reference: string | null;
        createdAt: string;
    }>;
}

interface PackageItem {
    id: string;
    slug: string;
    name: string;
    pricePaise: number;
    priceFormatted: string;
    bonusPaise: number;
    totalPaise: number;
    totalFormatted: string;
    currency: string;
}

interface Payment {
    id: string;
    invoice: string;
    purchaseType?: string;
    planSlug?: string | null;
    packageSlug?: string | null;
    amountPaise: number;
    baseAmountMinor?: number;
    taxPaise?: number;
    discountPaise?: number;
    currency?: string;
    amountFormatted: string;
    gateway: string;
    gatewayOrderId?: string | null;
    gatewayPaymentId?: string | null;
    status: string;
    state?: "fulfilled" | "confirming" | "failed" | "refunded" | "needs_review";
    needsReview?: boolean;
    reviewReason?: string | null;
    failureReason?: string | null;
    creditedAt?: string | null;
    createdAt: string;
}

interface DailyEntitlement {
    campaign: string;
    eligibleModels: string[];
    active: boolean;
    dailyAllowanceTokens: number;
    tokensConsumedToday: number;
    tokensRemainingToday: number;
    nextResetAt: string;
    remainingFormatted: string;
}

interface PaymentReceipt {
    invoice: string;
    paymentId: string;
    gatewayPaymentId?: string | null;
    orderId?: string | null;
    packageName: string;
    baseAmountFormatted?: string;
    discountFormatted?: string;
    bonusFormatted?: string;
    taxFormatted?: string;
    gatewayFeeFormatted?: string;
    amountFormatted: string;
    creditsFormatted: string;
    currency: string;
    date: string;
    userEmail: string;
}

interface RechargeQuote {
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
    payableMinor: number;
    totalPayableFormatted: string;
    walletCreditMinor: number;
    walletCreditFormatted: string;
    couponCode: string | null;
    supportedMethods?: Array<{ id: string; label: string; supported: boolean }>;
    supportedPaymentMethods?: Array<{ id: string; label: string; supported: boolean }>;
}

const txTone: Record<string, "good" | "bad" | "neutral" | "accent"> = {
    topup: "good",
    refund: "good",
    promotional: "accent",
    gift: "accent",
    usage: "bad",
    adjustment: "neutral",
};

const QUICK_RECHARGE_INR = [1, 5, 10, 20, 50, 100, 200, 500, 1000];
const QUICK_RECHARGE_USD = [1, 2, 5, 10, 25, 50];

function formatCurrencyMinor(minor: number, cur = "INR"): string {
    if (cur.toUpperCase() === "USD") {
        return `$${(minor / 100).toFixed(2)}`;
    }
    return formatINR(minor);
}

function isNonZeroFormattedAmount(formatted?: string | null): boolean {
    if (!formatted) return false;
    return /[1-9]/.test(formatted);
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

const DEFAULT_WALLET_PACKAGES: PackageItem[] = [
    { id: "pkg-starter-100", slug: "starter-100", name: "Starter Pack", pricePaise: 10000, priceFormatted: "₹100", bonusPaise: 0, totalPaise: 10000, totalFormatted: "₹100", currency: "INR" },
    { id: "pkg-pro-500", slug: "pro-500", name: "Pro Pack", pricePaise: 50000, priceFormatted: "₹500", bonusPaise: 5000, totalPaise: 55000, totalFormatted: "₹550", currency: "INR" },
    { id: "pkg-scale-1000", slug: "scale-1000", name: "Scale Pack", pricePaise: 100000, priceFormatted: "₹1,000", bonusPaise: 20000, totalPaise: 120000, totalFormatted: "₹1,200", currency: "INR" },
    { id: "pkg-power-2500", slug: "power-2500", name: "Power Pack", pricePaise: 250000, priceFormatted: "₹2,500", bonusPaise: 65000, totalPaise: 315000, totalFormatted: "₹3,150", currency: "INR" },
];

const DEFAULT_WALLET_PACKAGES_USD: PackageItem[] = [
    { id: "pkg-starter-usd-5", slug: "starter-usd-5", name: "Starter Pack", pricePaise: 500, priceFormatted: "$5.00", bonusPaise: 0, totalPaise: 500, totalFormatted: "$5.00", currency: "USD" },
    { id: "pkg-pro-usd-10", slug: "pro-usd-10", name: "Pro Pack", pricePaise: 1000, priceFormatted: "$10.00", bonusPaise: 150, totalPaise: 1150, totalFormatted: "$11.50", currency: "USD" },
    { id: "pkg-scale-usd-25", slug: "scale-usd-25", name: "Scale Pack", pricePaise: 2500, priceFormatted: "$25.00", bonusPaise: 500, totalPaise: 3000, totalFormatted: "$30.00", currency: "USD" },
    { id: "pkg-power-usd-50", slug: "power-usd-50", name: "Power Pack", pricePaise: 5000, priceFormatted: "$50.00", bonusPaise: 1500, totalPaise: 6500, totalFormatted: "$65.00", currency: "USD" },
];

function downloadReceiptText(r: PaymentReceipt) {
    const lines = [
        "ProRouter Payment Receipt",
        "=========================",
        `Invoice Number   : ${r.invoice}`,
        `Payment ID       : ${r.paymentId}`,
        r.gatewayPaymentId ? `Razorpay Pay ID  : ${r.gatewayPaymentId}` : "",
        r.orderId ? `Razorpay Order   : ${r.orderId}` : "",
        `Account          : ${r.userEmail}`,
        `Item             : ${r.packageName}`,
        `Currency         : ${r.currency}`,
        r.baseAmountFormatted ? `Base Amount      : ${r.baseAmountFormatted}` : "",
        isNonZeroFormattedAmount(r.discountFormatted) ? `Discount         : -${r.discountFormatted}` : "",
        isNonZeroFormattedAmount(r.bonusFormatted) ? `Bonus Credits    : +${r.bonusFormatted}` : "",
        isNonZeroFormattedAmount(r.taxFormatted) ? `Tax              : ${r.taxFormatted}` : "",
        isNonZeroFormattedAmount(r.gatewayFeeFormatted) ? `Gateway Fee      : ${r.gatewayFeeFormatted}` : "",
        `Total Paid       : ${r.amountFormatted}`,
        `Credits Added    : ${r.creditsFormatted}`,
        `Date             : ${r.date}`,
    ].filter(Boolean);
    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${r.invoice || "prorouter-receipt"}.txt`;
    a.click();
    URL.revokeObjectURL(url);
}

function WalletContent() {
    const toast = useToast();
    const { me, refresh } = useSession();
    const searchParams = useSearchParams();
    const rawCustomAmount = searchParams.get("customAmount");
    const rawCoupon = (searchParams.get("coupon") || "").trim().toUpperCase();
    const requestedCurrency = (searchParams.get("currency") || "").toUpperCase().trim();

    const [wallet, setWallet] = useState<WalletData | null>(null);
    const [packages, setPackages] = useState<PackageItem[]>([]);
    const [payments, setPayments] = useState<Payment[]>([]);
    const [dailyQuota, setDailyQuota] = useState<DailyEntitlement | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [checkoutError, setCheckoutError] = useState<ClassifiedPaymentError | null>(null);
    const [busy, setBusy] = useState(false);
    const [currency, setCurrency] = useState<"INR" | "USD">(requestedCurrency === "USD" ? "USD" : "INR");
    const [usdCheckoutSupported, setUsdCheckoutSupported] = useState<boolean>(true);
    type CheckoutState = "IDLE" | "INITIALIZING" | "CHECKOUT_OPEN" | "VERIFYING" | "PAYMENT_CONFIRMED" | "FAILED" | "CANCELLED";
    const [checkoutState, setCheckoutState] = useState<CheckoutState>("IDLE");
    const [activeSlug, setActiveSlug] = useState<string | null>(null);
    const [syncingPaymentId, setSyncingPaymentId] = useState<string | null>(null);
    const [receipt, setReceipt] = useState<PaymentReceipt | null>(null);
    const attemptKeyRef = useRef<{ signature: string; key: string } | null>(null);

    const getAttemptKey = useCallback((signature: string): string => {
        if (attemptKeyRef.current && attemptKeyRef.current.signature === signature) {
            return attemptKeyRef.current.key;
        }
        const key =
            typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
                ? `att-${crypto.randomUUID()}`
                : `att-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
        attemptKeyRef.current = { signature, key };
        return key;
    }, []);

    const resetAttemptKey = useCallback(() => {
        attemptKeyRef.current = null;
    }, []);

    // Custom recharge controls
    const [customAmountInput, setCustomAmountInput] = useState(() => {
        const parsed = Number(rawCustomAmount);
        return Number.isFinite(parsed) && parsed >= 1 ? String(parsed) : "1";
    });
    const [couponInput, setCouponInput] = useState(rawCoupon);
    const [appliedCoupon, setAppliedCoupon] = useState(rawCoupon);
    const [selectedPaymentMethod, setSelectedPaymentMethod] = useState("upi");
    const [quote, setQuote] = useState<RechargeQuote | null>(null);
    const [quoteError, setQuoteError] = useState<string | null>(null);
    const [quoteLoading, setQuoteLoading] = useState(false);

    // Wallet limits form
    const [dailyLimitRupees, setDailyLimitRupees] = useState("");
    const [monthlyLimitRupees, setMonthlyLimitRupees] = useState("");
    const [maxRequestRupees, setMaxRequestRupees] = useState("");
    const [lowAlertRupees, setLowAlertRupees] = useState("10");
    const [savingLimits, setSavingLimits] = useState(false);

    useEffect(() => {
        if (requestedCurrency === "USD") setCurrency("USD");
        else if (requestedCurrency === "INR") setCurrency("INR");
    }, [requestedCurrency]);

    useEffect(() => {
        void loadRazorpayScript();
    }, []);

    useEffect(() => {
        resetAttemptKey();
    }, [customAmountInput, currency, appliedCoupon, selectedPaymentMethod, resetAttemptKey]);

    // Load live recharge quote
    useEffect(() => {
        const parsed = Number(customAmountInput);
        if (!Number.isFinite(parsed) || parsed <= 0) {
            setQuote(null);
            setQuoteError(`Minimum recharge amount is ${currency === "USD" ? "$1.00" : "₹1.00"}.`);
            return;
        }
        const minor = Math.round(parsed * 100);
        if (minor < 100) {
            setQuote(null);
            setQuoteError(`Minimum recharge amount is ${currency === "USD" ? "$1.00" : "₹1.00"}. We do not inflate entered amounts.`);
            return;
        }

        let cancelled = false;
        setQuoteLoading(true);
        setQuoteError(null);
        const qs = new URLSearchParams({
            amountPaise: String(minor),
            currency,
            ...(appliedCoupon ? { couponCode: appliedCoupon } : {}),
        });

        api<RechargeQuote>(`/wallet/recharge/quote?${qs.toString()}`)
            .then((q) => {
                if (!cancelled) {
                    setQuote(q);
                    if (typeof q.usdCheckoutSupported === "boolean") {
                        setUsdCheckoutSupported(q.usdCheckoutSupported);
                    }
                    if (q.supported === false) {
                        setQuoteError(
                            q.reason ||
                            (currency === "USD"
                                ? "USD / International cards pending activation — pay in INR (UPI / Domestic Cards / NetBanking)."
                                : "Amount is outside gateway limits."),
                        );
                    } else {
                        setQuoteError(null);
                    }
                }
            })
            .catch((e) => {
                if (!cancelled) {
                    setQuote(null);
                    setQuoteError(e instanceof ApiError ? e.message : "Invalid recharge parameters.");
                }
            })
            .finally(() => {
                if (!cancelled) setQuoteLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, [customAmountInput, currency, appliedCoupon]);

    const load = useCallback(async () => {
        try {
            const [w, p, pay, dq] = await Promise.all([
                api<WalletData>("/wallet"),
                api<{ items: PackageItem[]; usdCheckoutSupported?: boolean }>("/wallet/packages"),
                api<{ items: Payment[] }>("/payments"),
                api<DailyEntitlement>("/promotions/daily-entitlement").catch(() => null),
            ]);

            if (typeof w?.usdCheckoutSupported === "boolean") {
                setUsdCheckoutSupported(w.usdCheckoutSupported);
            } else if (typeof p?.usdCheckoutSupported === "boolean") {
                setUsdCheckoutSupported(p.usdCheckoutSupported);
            }

            if (w) {
                const seenTx = new Set<string>();
                const dedupedTxs = (w.transactions || []).filter((t) => {
                    if (!t.id || seenTx.has(t.id)) return false;
                    seenTx.add(t.id);
                    return true;
                });
                setWallet({ ...w, transactions: dedupedTxs });
                if (w.limits) {
                    setDailyLimitRupees(w.limits.dailySpendLimitPaise != null ? String(w.limits.dailySpendLimitPaise / 100) : "");
                    setMonthlyLimitRupees(w.limits.monthlySpendLimitPaise != null ? String(w.limits.monthlySpendLimitPaise / 100) : "");
                    setMaxRequestRupees(w.limits.maxRequestCostPaise != null ? String(w.limits.maxRequestCostPaise / 100) : "");
                    setLowAlertRupees(String((w.limits.lowBalanceThresholdPaise ?? 1000) / 100));
                }
            } else {
                setWallet(null);
            }

            const fallbackP = currency === "USD" ? DEFAULT_WALLET_PACKAGES_USD : DEFAULT_WALLET_PACKAGES;
            const currencyItems = Array.isArray(p?.items)
                ? p.items.filter((item) => (item.currency || "INR").toUpperCase() === currency)
                : [];
            const items = currencyItems.length > 0 ? currencyItems : fallbackP;
            setPackages(items);

            if (dq) setDailyQuota(dq);

            const rawPayments = Array.isArray(pay?.items) ? pay.items : [];
            const seenPay = new Set<string>();
            setPayments(
                rawPayments.filter((item) => {
                    if (!item.id || seenPay.has(item.id)) return false;
                    seenPay.add(item.id);
                    return true;
                }),
            );
            setError(null);
        } catch (e) {
            setError(e instanceof ApiError ? e.message : "Could not load your wallet.");
        }
    }, [currency]);

    useDashboardEvents((evt) => {
        if (evt.type === "wallet.balance.updated" || evt.type === "payment.completed" || evt.type === "ledger.entry.created") {
            void load();
            void refresh();
        }
    });

    useEffect(() => {
        void refresh();
        void load();
    }, [load, refresh]);

    async function runRazorpayOrder(params: {
        checkoutBody: Record<string, unknown>;
        label: string;
        expectedDisplayAmount: string;
        expectedCreditDisplay: string;
        keyTag: string;
    }) {
        if (busy) return;
        setBusy(true);
        setCheckoutError(null);
        setActiveSlug(params.keyTag);
        setCheckoutState("INITIALIZING");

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
                const msg = "Could not load Razorpay payment gateway. Please check your connection.";
                toast.push(msg, "error");
                setCheckoutError(classifyCheckoutApiError(msg));
                setBusy(false);
                setActiveSlug(null);
                setCheckoutState("FAILED");
                return;
            }

            const res = await api<{
                paymentId: string;
                invoice: string;
                amountPaise: number;
                currency: string;
                gatewayOrderId?: string;
                keyId?: string;
            }>("/wallet/checkout", {
                method: "POST",
                body: params.checkoutBody,
            });

            if (!res.gatewayOrderId) throw new Error("Could not initialize Razorpay order.");
            const razorpayKey = res.keyId || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
            if (!razorpayKey) {
                const msg = "Razorpay Key ID is not configured on this environment.";
                toast.push(msg, "error");
                setCheckoutError(classifyCheckoutApiError(msg));
                setBusy(false);
                setActiveSlug(null);
                setCheckoutState("FAILED");
                return;
            }

            let settledByPoll = false;
            const handleConfirmedState = async (gatewayPaymentId?: string | null, gatewayOrderId?: string | null) => {
                if (settledByPoll) return;
                settledByPoll = true;
                stopPolling();
                resetAttemptKey();
                setCheckoutError(null);
                setCheckoutState("PAYMENT_CONFIRMED");
                toast.push(`Wallet credited! ${params.expectedCreditDisplay} added to your wallet.`, "success");
                setReceipt({
                    invoice: res.invoice,
                    paymentId: res.paymentId,
                    gatewayPaymentId: gatewayPaymentId ?? null,
                    orderId: gatewayOrderId ?? res.gatewayOrderId ?? null,
                    packageName: params.label,
                    amountFormatted: params.expectedDisplayAmount,
                    creditsFormatted: params.expectedCreditDisplay,
                    currency: res.currency || currency,
                    date: new Date().toLocaleString(),
                    userEmail: me?.user?.email ?? "",
                });
                await Promise.all([load(), refresh()]);
                setBusy(false);
                setActiveSlug(null);
                setTimeout(() => setCheckoutState("IDLE"), 2500);
            };

            const prefillFields: Record<string, string> = {};
            if (me?.user?.name?.trim()) prefillFields.name = me.user.name.trim();
            if (me?.user?.email?.trim()) prefillFields.email = me.user.email.trim();

            const options = {
                key: razorpayKey,
                amount: res.amountPaise,
                currency: res.currency || currency || "INR",
                name: "ProRouter",
                description: `${params.label} — ${params.expectedCreditDisplay}`,
                image: "https://www.prorouter.in/icon.svg",
                order_id: res.gatewayOrderId,
                timeout: 300,
                retry: { enabled: true, max_count: 4 },
                handler: async function (response: {
                    razorpay_payment_id: string;
                    razorpay_order_id: string;
                    razorpay_signature: string;
                }) {
                    stopPolling();
                    if (settledByPoll) return;
                    try {
                        setCheckoutState("VERIFYING");
                        let settledConfirmed = false;
                        let stillConfirming = false;
                        let lastErr: unknown = null;
                        for (let attempt = 0; attempt < 3; attempt++) {
                            try {
                                const verifyRes = await api<{
                                    success: boolean;
                                    confirming?: boolean;
                                    state?: string;
                                    status: string;
                                }>("/wallet/verify", {
                                    method: "POST",
                                    body: {
                                        paymentId: res.paymentId,
                                        razorpayPaymentId: response.razorpay_payment_id,
                                        razorpayOrderId: response.razorpay_order_id,
                                        razorpaySignature: response.razorpay_signature,
                                    },
                                });
                                if (verifyRes.confirming || verifyRes.state === "confirming") {
                                    stillConfirming = true;
                                } else if (
                                    verifyRes.status === "captured" ||
                                    verifyRes.status === "already_credited" ||
                                    verifyRes.state === "fulfilled" ||
                                    verifyRes.state === "already_fulfilled"
                                ) {
                                    settledConfirmed = true;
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

                        if (!settledConfirmed && !stillConfirming) {
                            const syncRes = await api<{ status: string; state?: string }>(`/wallet/payments/${res.paymentId}/sync`, { method: "POST" }).catch(() => null);
                            if (syncRes?.status === "captured" || syncRes?.state === "fulfilled" || syncRes?.state === "already_fulfilled") {
                                settledConfirmed = true;
                            } else if (syncRes?.state === "confirming") {
                                stillConfirming = true;
                            }
                        }

                        if (settledConfirmed) {
                            await handleConfirmedState(response.razorpay_payment_id, response.razorpay_order_id);
                            return;
                        }

                        if (stillConfirming || (!lastErr || !(lastErr instanceof ApiError) || lastErr.status >= 500)) {
                            setCheckoutState("VERIFYING");
                            toast.push(`Confirming payment (ref: ${res.invoice}). Click Check payment status if it takes more than a few seconds.`, "info");
                            await Promise.all([load(), refresh()]);
                            setBusy(false);
                            setActiveSlug(null);
                            return;
                        }

                        throw lastErr;
                    } catch (verifyErr) {
                        setCheckoutState("FAILED");
                        const errMessage =
                            verifyErr instanceof ApiError
                                ? `${verifyErr.message} Use Check payment status below if money was debited.`
                                : "Confirming payment timed out. Click Check payment status below to update.";
                        setCheckoutError(
                            classifyCheckoutApiError(errMessage, verifyErr instanceof ApiError ? verifyErr.code : "timeout"),
                        );
                        toast.push(errMessage, "error");
                        await load();
                        setBusy(false);
                        setActiveSlug(null);
                    }
                },
                prefill: prefillFields,
                notes: {
                    invoice: res.invoice,
                    prorouter_payment_id: res.paymentId,
                    flow: "wallet_recharge",
                    tag: params.keyTag,
                },
                theme: { color: "#2458D3" },
                modal: {
                    ondismiss: async () => {
                        stopPolling();
                        if (settledByPoll) return;
                        setCheckoutState("VERIFYING");
                        let cancelledUnpaid = false;
                        try {
                            await new Promise((r) => setTimeout(r, 1200));
                            const syncRes = await api<{
                                status: string;
                                state?: string;
                                gatewayPaymentId?: string | null;
                                gatewayOrderId?: string | null;
                            }>(`/wallet/payments/${res.paymentId}/sync`, { method: "POST" });
                            if (
                                syncRes.state === "fulfilled" ||
                                syncRes.state === "already_fulfilled" ||
                                syncRes.status === "captured"
                            ) {
                                await handleConfirmedState(
                                    syncRes.gatewayPaymentId ?? null,
                                    syncRes.gatewayOrderId ?? res.gatewayOrderId,
                                );
                                return;
                            }
                            if (syncRes.status === "created" && !syncRes.gatewayPaymentId) {
                                await api(`/wallet/payments/${res.paymentId}/cancel`, { method: "POST" }).catch(() => { });
                                resetAttemptKey();
                                cancelledUnpaid = true;
                            }
                        } catch {
                            /* ignore if unpaid cancel */
                        }
                        if (cancelledUnpaid) {
                            setCheckoutError(classifyRazorpayFailure({ reason: "payment_cancelled" }));
                        }
                        await load();
                        setBusy(false);
                        setActiveSlug(null);
                        setCheckoutState("CANCELLED");
                        setTimeout(() => setCheckoutState("IDLE"), 1000);
                    },
                },
            };

            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const rzp = new (window as any).Razorpay(options);
            // Keep modal polling active on single-attempt failure so user can retry another method in the same popup
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            rzp.on("payment.failed", async (failRes: any) => {
                const classified = classifyRazorpayFailure(failRes?.error);
                setCheckoutError(classified);
                toast.push(`${classified.message} You can retry another method directly inside Checkout.`, "error");
                await api(`/wallet/payments/${res.paymentId}/sync`, { method: "POST" }).catch(() => { });
                await load();
            });
            setCheckoutState("CHECKOUT_OPEN");
            rzp.open();

            const checkSyncNow = () => {
                if (settledByPoll) return;
                void api<{
                    status: string;
                    state?: string;
                    gatewayPaymentId?: string | null;
                    gatewayOrderId?: string | null;
                }>(`/wallet/payments/${res.paymentId}/sync`, { method: "POST" })
                    .then((syncRes) => {
                        if (
                            (syncRes?.state === "fulfilled" ||
                                syncRes?.state === "already_fulfilled" ||
                                syncRes?.status === "captured") &&
                            !settledByPoll
                        ) {
                            void handleConfirmedState(
                                syncRes.gatewayPaymentId ?? null,
                                syncRes.gatewayOrderId ?? res.gatewayOrderId,
                            );
                        }
                    })
                    .catch(() => { });
            };

            if (typeof window !== "undefined") {
                focusHandler = () => {
                    if (document.visibilityState === "hidden") return;
                    checkSyncNow();
                };
                window.addEventListener("focus", focusHandler);
                document.addEventListener("visibilitychange", focusHandler);
            }

            // Background UPI / QR reconciliation poll while modal is open (every 3s for up to 5 mins)
            let pollCount = 0;
            pollTimer = setInterval(() => {
                pollCount += 1;
                if (pollCount > 100 || settledByPoll) {
                    stopPolling();
                    return;
                }
                checkSyncNow();
            }, 3000);
        } catch (e) {
            stopPolling();
            const msg = e instanceof ApiError ? e.message : "Could not start checkout.";
            setCheckoutError(classifyCheckoutApiError(msg, e instanceof ApiError ? e.code : undefined));
            toast.push(msg, "error");
            setBusy(false);
            setActiveSlug(null);
            setCheckoutState("FAILED");
        }
    }

    async function ensureUnblockedWalletCheckout(): Promise<boolean> {
        const activePending = payments.find(
            (p) => (p.status === "created" || p.status === "authorized") && !p.creditedAt && (p.purchaseType ?? "wallet_topup") !== "subscription",
        );
        if (!activePending) return true;
        if (activePending.status === "authorized" || Boolean(activePending.gatewayPaymentId)) {
            toast.push(`Confirming payment ${activePending.invoice}. Click Check payment status first before starting another attempt.`, "info");
            return false;
        }
        try {
            const res = await api<{ cancelled?: boolean; status: string }>(`/wallet/payments/${activePending.id}/cancel`, { method: "POST" });
            if (res.status === "captured") {
                toast.push("Your previous payment was captured and credited!", "success");
                resetAttemptKey();
                await Promise.all([load(), refresh()]);
                return false;
            }
            if (!res.cancelled) {
                toast.push(`Confirming payment ${activePending.invoice}. Check status again in a moment.`, "info");
                await load();
                return false;
            }
            resetAttemptKey();
            await load();
            return true;
        } catch {
            return true;
        }
    }

    async function checkoutCustomAmount() {
        if (currency === "USD" && (!usdCheckoutSupported || quote?.supported === false)) {
            const msg = "USD / International cards pending activation — pay in INR (UPI / Domestic Cards / NetBanking).";
            setCheckoutError(classifyCheckoutApiError(msg, "usd_checkout_not_supported"));
            toast.push(msg, "error");
            return;
        }
        if (!(await ensureUnblockedWalletCheckout())) return;
        if (!quote || quoteError) {
            toast.push(quoteError || "Enter a valid amount (minimum ₹1 / $1).", "error");
            return;
        }
        const signature = `custom:${currency}:${quote.baseAmountMinor}:${appliedCoupon || ""}:${selectedPaymentMethod}`;
        const idempotencyKey = getAttemptKey(signature);
        await runRazorpayOrder({
            checkoutBody: {
                customAmountPaise: quote.baseAmountMinor,
                currency,
                couponCode: appliedCoupon || undefined,
                paymentMethod: selectedPaymentMethod,
                idempotencyKey,
            },
            label: `Custom Wallet Recharge (${quote.baseFormatted})`,
            expectedDisplayAmount: quote.totalPayableFormatted,
            expectedCreditDisplay: quote.walletCreditFormatted,
            keyTag: "custom-recharge",
        });
    }

    async function checkoutPackage(pkg: PackageItem) {
        const pkgCurrency = (pkg.currency || currency).toUpperCase() === "USD" ? "USD" : "INR";
        if (pkgCurrency === "USD" && !usdCheckoutSupported) {
            const msg = "USD / International cards pending activation — pay in INR (UPI / Domestic Cards / NetBanking).";
            setCheckoutError(classifyCheckoutApiError(msg, "usd_checkout_not_supported"));
            toast.push(msg, "error");
            return;
        }
        if (!(await ensureUnblockedWalletCheckout())) return;
        const signature = `pkg:${pkg.slug}:${pkgCurrency}:${appliedCoupon || ""}`;
        const idempotencyKey = getAttemptKey(signature);
        await runRazorpayOrder({
            checkoutBody: {
                packageSlug: pkg.slug,
                currency: pkgCurrency,
                couponCode: appliedCoupon || undefined,
                idempotencyKey,
            },
            label: pkg.name,
            expectedDisplayAmount: pkg.priceFormatted,
            expectedCreditDisplay: pkg.totalFormatted,
            keyTag: pkg.slug,
        });
    }

    async function syncPaymentStatus(paymentId: string) {
        setSyncingPaymentId(paymentId);
        try {
            const res = await api<{
                synced: boolean;
                state?: string;
                status: string;
                failureReason?: string | null;
                reviewReason?: string | null;
            }>(
                `/wallet/payments/${paymentId}/sync`,
                { method: "POST" },
            );
            if (res.status === "captured" || res.state === "fulfilled" || res.state === "already_fulfilled") {
                setCheckoutError(null);
                resetAttemptKey();
                toast.push(res.synced ? "Wallet credited! Balance updated." : "Wallet already credited for this purchase.", "success");
            } else if (res.state === "confirming" || res.status === "authorized" || res.status === "created") {
                toast.push("Confirming payment with Razorpay. Check again in a few moments.", "info");
            } else if (res.state === "needs_review") {
                toast.push(res.reviewReason || "Payment flagged for review.", "error");
            } else {
                toast.push(res.failureReason ? `Payment ${res.status}: ${res.failureReason}` : `Current Razorpay status: ${res.status}`, "info");
            }
            await Promise.all([load(), refresh()]);
        } catch (e) {
            toast.push(e instanceof ApiError ? e.message : "Could not check payment status.", "error");
        } finally {
            setSyncingPaymentId(null);
        }
    }

    async function cancelPendingPayment(paymentId: string) {
        setSyncingPaymentId(paymentId);
        try {
            const res = await api<{ cancelled?: boolean; status: string }>(`/wallet/payments/${paymentId}/cancel`, { method: "POST" });
            if (res.status === "captured") {
                setCheckoutError(null);
                resetAttemptKey();
                toast.push("Payment was captured! Wallet credited.", "success");
            } else if (res.cancelled) {
                resetAttemptKey();
                toast.push("Unpaid checkout discarded. You can start a new payment now.", "info");
            } else {
                toast.push("A payment attempt is still in progress with your bank. Please check status again in a moment.", "info");
            }
            await Promise.all([load(), refresh()]);
        } catch (e) {
            toast.push(e instanceof ApiError ? e.message : "Could not discard pending checkout.", "error");
        } finally {
            setSyncingPaymentId(null);
        }
    }

    async function openStoredReceipt(paymentId: string) {
        try {
            const r = await api<{
                invoiceNumber: string;
                paymentId: string;
                gatewayPaymentId: string | null;
                gatewayOrderId: string | null;
                customerEmail: string;
                item: string;
                currency: string;
                baseAmountFormatted: string;
                discountFormatted: string;
                bonusFormatted?: string;
                taxFormatted: string;
                gatewayFeeFormatted: string;
                totalPaidFormatted: string;
                creditsFormatted?: string;
                walletCreditFormatted?: string;
                issuedAt: string;
            }>(`/wallet/payments/${paymentId}/receipt`);
            const cur = (r.currency || "INR").toUpperCase();
            setReceipt({
                invoice: r.invoiceNumber,
                paymentId: r.paymentId,
                gatewayPaymentId: r.gatewayPaymentId,
                orderId: r.gatewayOrderId,
                packageName: r.item,
                baseAmountFormatted: r.baseAmountFormatted,
                discountFormatted: r.discountFormatted,
                bonusFormatted: r.bonusFormatted,
                taxFormatted: r.taxFormatted,
                gatewayFeeFormatted: r.gatewayFeeFormatted,
                amountFormatted: r.totalPaidFormatted,
                creditsFormatted:
                    r.creditsFormatted ||
                    r.walletCreditFormatted ||
                    (cur === "USD" ? `${r.baseAmountFormatted} (credited in INR)` : r.baseAmountFormatted),
                currency: cur,
                date: new Date(r.issuedAt).toLocaleString(),
                userEmail: r.customerEmail,
            });
        } catch (e) {
            toast.push(e instanceof ApiError ? e.message : "Could not load receipt.", "error");
        }
    }

    async function saveLimits(e: React.FormEvent) {
        e.preventDefault();
        setSavingLimits(true);
        try {
            const toPaiseOrNull = (v: string) => {
                const trimmed = v.trim();
                if (!trimmed) return null;
                const n = Number(trimmed);
                return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
            };
            await api("/wallet/limits", {
                method: "PUT",
                body: {
                    dailySpendLimitPaise: toPaiseOrNull(dailyLimitRupees),
                    monthlySpendLimitPaise: toPaiseOrNull(monthlyLimitRupees),
                    maxRequestCostPaise: toPaiseOrNull(maxRequestRupees),
                    lowBalanceThresholdPaise: Math.max(0, Math.round((Number(lowAlertRupees) || 0) * 100)),
                },
            });
            toast.push("Wallet spend safeguards updated.", "success");
            await load();
        } catch (e) {
            toast.push(e instanceof ApiError ? e.message : "Failed to save wallet limits.", "error");
        } finally {
            setSavingLimits(false);
        }
    }

    if (error) return <div className="rounded-xl border border-bad/30 bg-bad/10 p-4 text-sm text-bad" role="alert">{error}</div>;
    if (!wallet) return <div className="space-y-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-28 w-full" />)}</div>;

    const availablePaise = wallet.availableBalancePaise ?? wallet.balancePaise;
    const reservedPaise = wallet.reservedBalancePaise ?? 0;
    const totalDeposits = wallet.totalDepositsPaise ?? wallet.transactions.filter((t) => t.type === "topup").reduce((a, b) => a + b.amountPaise, 0);
    const totalUsage = wallet.totalUsageChargesPaise ?? wallet.transactions.filter((t) => t.amountPaise < 0).reduce((a, b) => a + Math.abs(b.amountPaise), 0);

    const quotaTotal = dailyQuota?.dailyAllowanceTokens || 1_000_000;
    const quotaRemaining = dailyQuota?.tokensRemainingToday ?? 1_000_000;
    const quotaConsumed = dailyQuota?.tokensConsumedToday ?? 0;
    const quotaPct = Math.min(100, Math.round((quotaConsumed / quotaTotal) * 100));
    const quickAmounts = currency === "USD" ? QUICK_RECHARGE_USD : QUICK_RECHARGE_INR;
    const pendingWalletPayment = payments.find(
        (p) => (p.status === "created" || p.status === "authorized") && !p.creditedAt && (p.purchaseType ?? "wallet_topup") !== "subscription",
    );
    const blockingWalletPayment =
        pendingWalletPayment && (pendingWalletPayment.status === "authorized" || Boolean(pendingWalletPayment.gatewayPaymentId))
            ? pendingWalletPayment
            : null;
    const isUsdCheckoutBlocked = currency === "USD" && (!usdCheckoutSupported || quote?.supported === false);
    const availableMethods =
        quote?.supportedMethods ??
        quote?.supportedPaymentMethods ??
        (currency === "INR"
            ? [
                { id: "upi", label: "UPI (GPay, PhonePe, Paytm)", supported: true },
                { id: "rupay", label: "RuPay Debit Card", supported: true },
                { id: "card", label: "Debit / Credit Card", supported: true },
                { id: "netbanking", label: "NetBanking", supported: true },
            ]
            : [{ id: "card", label: "International Card", supported: !isUsdCheckoutBlocked }]);

    return (
        <div className="fade-up space-y-6 pb-12">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Wallet &amp; Billing</h1>
                    <p className="mt-1 text-[13.5px] text-mut">
                        Pay-as-you-go prepaid INR credits starting from ₹1, spend safeguards, GST receipts, and immutable ledger.
                    </p>
                </div>

                <div className="inline-flex items-center gap-0.5 rounded-lg border border-line bg-panel2/80 p-0.5">
                    <button
                        type="button"
                        onClick={() => setCurrency("INR")}
                        className={cx(
                            "cursor-pointer rounded-md px-3 py-1.5 font-mono text-xs font-semibold transition-colors",
                            currency === "INR" ? "bg-accent text-accent-ink" : "text-mut hover:text-fg",
                        )}
                    >
                        🇮🇳 INR (₹)
                    </button>
                    <button
                        type="button"
                        onClick={() => setCurrency("USD")}
                        className={cx(
                            "cursor-pointer rounded-md px-3 py-1.5 font-mono text-xs font-semibold transition-colors",
                            currency === "USD" ? "bg-accent text-accent-ink" : "text-mut hover:text-fg",
                        )}
                    >
                        🇺🇸 USD ($)
                    </button>
                </div>
            </div>

            {isUsdCheckoutBlocked && (
                <Card className="border-warn/50 bg-warn/10 p-4 flex flex-wrap items-center justify-between gap-3" role="status">
                    <div className="flex items-start gap-2.5 text-xs">
                        <AlertTriangle className="size-4 text-warn shrink-0 mt-0.5" />
                        <div className="space-y-0.5">
                            <p className="font-semibold text-fg">
                                USD / International cards pending activation — pay in INR (UPI / Domestic Cards / NetBanking)
                            </p>
                            <p className="text-mut">
                                International card processing is not yet enabled on this Razorpay merchant account. Switch to INR to pay immediately via UPI, RuPay, domestic cards, or NetBanking.
                            </p>
                        </div>
                    </div>
                    <Button size="sm" onClick={() => setCurrency("INR")}>
                        Switch to INR (₹)
                    </Button>
                </Card>
            )}

            {pendingWalletPayment && (
                <Card className="border-warn/50 bg-warn/10 p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                            <Badge tone="neutral">
                                {blockingWalletPayment ? "Confirming payment" : "Pending checkout session"}
                            </Badge>
                            <span className="font-mono font-semibold text-fg">
                                Ref: {pendingWalletPayment.invoice}
                            </span>
                            <span className="font-mono text-mut">{pendingWalletPayment.amountFormatted}</span>
                        </div>
                        <p className="text-mut">
                            Purchase ID <span className="font-mono text-fg">{pendingWalletPayment.id}</span>
                            {pendingWalletPayment.gatewayOrderId ? ` · Order ${pendingWalletPayment.gatewayOrderId}` : ""}.{" "}
                            {blockingWalletPayment
                                ? "Payment is awaiting final bank confirmation. Check status before paying again."
                                : "No bank attempt recorded yet — click Pay to start fresh or Check status if you completed UPI externally."}
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        {pendingWalletPayment.status === "created" && !pendingWalletPayment.gatewayPaymentId && (
                            <Button
                                size="sm"
                                variant="ghost"
                                loading={syncingPaymentId === pendingWalletPayment.id}
                                onClick={() => void cancelPendingPayment(pendingWalletPayment.id)}
                            >
                                Discard &amp; retry
                            </Button>
                        )}
                        <Button
                            size="sm"
                            variant="secondary"
                            loading={syncingPaymentId === pendingWalletPayment.id}
                            onClick={() => void syncPaymentStatus(pendingWalletPayment.id)}
                        >
                            <RefreshCw className="size-3.5 mr-1.5" /> Check payment status
                        </Button>
                    </div>
                </Card>
            )}

            {checkoutError && (
                <Card
                    className={cx(
                        "p-4 flex flex-wrap items-start justify-between gap-3",
                        checkoutError.kind === "retryable_cancel"
                            ? "border-warn/50 bg-warn/10"
                            : "border-bad/40 bg-bad/10",
                    )}
                    role="alert"
                >
                    <div className="space-y-1 text-xs">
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
                                                    : "Payment notice"}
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

            {wallet.limits?.lowBalanceWarning && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warn/40 bg-warn/10 px-4 py-3 text-xs text-fg">
                    <div className="flex items-center gap-2">
                        <AlertTriangle className="size-4 text-warn shrink-0" />
                        <span>
                            Low wallet balance notice: available balance ({formatINR(availablePaise)}) is below your configured{" "}
                            {formatINR(wallet.limits.lowBalanceThresholdPaise)} alert threshold.
                        </span>
                    </div>
                    <a href="#custom-topup-card" className="font-mono font-semibold text-accent hover:underline">
                        Recharge from ₹1 →
                    </a>
                </div>
            )}

            {/* Primary Financial KPIs */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Card className="p-5">
                    <div className="flex items-center justify-between gap-2">
                        <div className="text-[11px] uppercase tracking-wide text-mut2 font-medium">Available Balance</div>
                        <Wallet className="size-3.5 text-mut2" />
                    </div>
                    <div className="mt-2 font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-good">
                        {formatINR(availablePaise)}
                    </div>
                    <div className="mt-1 text-[12px] text-mut2 flex items-center gap-2">
                        <span>Ledger: {wallet.balanceFormatted}</span>
                        {reservedPaise > 0 && (
                            <span className="inline-flex items-center gap-1 text-warn font-mono">
                                <Lock className="size-3" /> {formatINR(reservedPaise)} reserved
                            </span>
                        )}
                    </div>
                </Card>

                <Card className="p-5 border-accent/30 bg-accent/[0.02]">
                    <div className="flex items-center justify-between gap-2">
                        <div className="text-[11px] uppercase tracking-wide text-accent font-medium">
                            <span>Daily Free Tokens</span>
                        </div>
                        <Clock className="size-3.5 text-mut2" />
                    </div>
                    <div className="mt-2 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-fg">
                        {quotaRemaining.toLocaleString()}
                    </div>
                    <div className="mt-1 text-[11.5px] text-mut flex items-center justify-between">
                        <span>of {quotaTotal.toLocaleString()} free/day</span>
                        <span className="font-mono text-accent text-[11px]">{100 - quotaPct}% left</span>
                    </div>
                    <div className="mt-2 w-full h-1.5 bg-line rounded-full overflow-hidden">
                        <div className="h-full bg-accent transition-all duration-300" style={{ width: `${Math.max(3, 100 - quotaPct)}%` }} />
                    </div>
                </Card>

                <Card className="p-5">
                    <div className="flex items-center justify-between gap-2">
                        <div className="text-[11px] uppercase tracking-wide text-mut2 font-medium">Total Deposits</div>
                        <ArrowDownToLine className="size-3.5 text-mut2" />
                    </div>
                    <div className="mt-2 font-mono text-xl font-semibold tabular-nums text-good">{formatINR(totalDeposits)}</div>
                    <div className="mt-1 text-[12px] text-mut2">
                        Promo credits: {formatINR(wallet.promotionalCreditsPaise ?? 0)}
                    </div>
                </Card>

                <Card className="p-5">
                    <div className="flex items-center justify-between gap-2">
                        <div className="text-[11px] uppercase tracking-wide text-mut2 font-medium">Usage Charges</div>
                        <ArrowUpFromLine className="size-3.5 text-mut2" />
                    </div>
                    <div className="mt-2 font-mono text-xl font-semibold tabular-nums text-bad">{formatINR(totalUsage)}</div>
                    <div className="mt-1 text-[12px] text-mut2">
                        This month: {formatINR(wallet.currentMonthUsagePaise ?? 0)}
                    </div>
                </Card>
            </div>

            {/* Custom Pay-As-You-Go Recharge (₹1 Minimum) */}
            <Card id="custom-topup-card" className="p-5 sm:p-6">
                <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
                    <div className="lg:col-span-7 space-y-4">
                        <div>
                            <div className="flex flex-wrap items-center gap-2">
                                <Badge tone="accent">Pay Only for What You Use</Badge>
                                <span className="font-mono text-[11px] text-mut2">Minimum: {currency === "USD" ? "$1" : "₹1"}</span>
                            </div>
                            <h2 className="mt-2 text-base font-semibold text-fg">Custom Wallet Recharge ({currency})</h2>
                            <p className="mt-1 text-xs text-mut">
                                Start with as little as {currency === "USD" ? "$1" : "₹1"}. Credits add to your balance immediately after
                                server-verified Razorpay confirmation.
                            </p>
                        </div>

                        <div className="flex flex-wrap gap-2">
                            {quickAmounts.map((amt) => (
                                <button
                                    key={amt}
                                    type="button"
                                    onClick={() => setCustomAmountInput(String(amt))}
                                    className={cx(
                                        "cursor-pointer rounded-lg border px-3 py-1.5 font-mono text-xs font-semibold transition-colors",
                                        Number(customAmountInput) === amt
                                            ? "border-accent bg-accent/15 text-accent"
                                            : "border-line2 bg-panel2 text-fg hover:border-accent/40",
                                    )}
                                >
                                    {currency === "USD" ? `$${amt}` : `₹${amt.toLocaleString("en-IN")}`}
                                </button>
                            ))}
                        </div>

                        <div className="grid gap-3 sm:grid-cols-3">
                            <div>
                                <label className="text-xs text-mut">Amount ({currency})</label>
                                <Input
                                    type="number"
                                    min={1}
                                    step="1"
                                    value={customAmountInput}
                                    onChange={(e) => setCustomAmountInput(e.target.value)}
                                    className="mt-1 font-mono"
                                />
                            </div>

                            <div>
                                <label className="text-xs text-mut">Coupon Code</label>
                                <div className="mt-1 flex gap-1.5">
                                    <Input
                                        value={couponInput}
                                        onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                                        placeholder="OPTIONAL"
                                        className="font-mono text-xs uppercase"
                                    />
                                    <Button size="sm" variant="secondary" type="button" onClick={() => setAppliedCoupon(couponInput.trim().toUpperCase())}>
                                        Apply
                                    </Button>
                                </div>
                            </div>

                            <div>
                                <label className="text-xs text-mut">Preferred Method</label>
                                <select
                                    value={selectedPaymentMethod}
                                    onChange={(e) => setSelectedPaymentMethod(e.target.value)}
                                    disabled={isUsdCheckoutBlocked}
                                    className="mt-1 h-9 w-full rounded-lg border border-line2 bg-panel2 px-2.5 text-xs text-fg disabled:opacity-60"
                                >
                                    {availableMethods.map((m) => (
                                        <option key={m.id} value={m.id} disabled={m.supported === false}>
                                            {m.label}{m.supported === false ? " (pending activation)" : ""}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>
                    </div>

                    <div className="lg:col-span-5 rounded-xl border border-line2 bg-panel2/60 p-4 space-y-3">
                        <div className="flex items-center justify-between text-xs font-semibold text-fg">
                            <span>Recharge Breakdown</span>
                            <CreditCard className="size-4 text-accent" />
                        </div>

                        {quoteError ? (
                            <div className="rounded-lg border border-bad/30 bg-bad/10 p-3 text-xs text-bad">{quoteError}</div>
                        ) : (
                            <dl className="space-y-2 text-xs">
                                <div className="flex justify-between">
                                    <dt className="text-mut">Base Recharge</dt>
                                    <dd className="font-mono font-medium text-fg">{quote?.baseFormatted ?? "—"}</dd>
                                </div>
                                <div className="flex justify-between">
                                    <dt className="text-mut">Tax ({quote?.taxPercent ?? 0}%)</dt>
                                    <dd className="font-mono text-fg">
                                        {quote ? formatCurrencyMinor(quote.taxPaise, currency) : formatCurrencyMinor(0, currency)}
                                    </dd>
                                </div>
                                <div className="flex justify-between">
                                    <dt className="text-mut">Gateway Fee ({quote?.gatewayFeePercent ?? 0}%)</dt>
                                    <dd className="font-mono text-fg">
                                        {quote ? formatCurrencyMinor(quote.gatewayFeePaise, currency) : formatCurrencyMinor(0, currency)}
                                    </dd>
                                </div>
                                {(quote?.discountPaise ?? 0) > 0 && (
                                    <div className="flex justify-between text-good">
                                        <dt>Coupon ({quote?.couponCode})</dt>
                                        <dd className="font-mono">-{formatCurrencyMinor(quote!.discountPaise, currency)}</dd>
                                    </div>
                                )}
                                {(quote?.bonusPaise ?? 0) > 0 && (
                                    <div className="flex justify-between text-accent">
                                        <dt>Bonus Credits</dt>
                                        <dd className="font-mono">+{formatCurrencyMinor(quote!.bonusPaise, currency)}</dd>
                                    </div>
                                )}
                                <div className="border-t border-line pt-2 flex justify-between text-sm font-semibold">
                                    <dt className="text-fg">Total Payable</dt>
                                    <dd className="font-mono text-fg">{quote?.totalPayableFormatted ?? "—"}</dd>
                                </div>
                                <div className="flex justify-between text-sm font-semibold">
                                    <dt className="text-accent">Wallet Credit</dt>
                                    <dd className="font-mono text-good">{quote?.walletCreditFormatted ?? "—"}</dd>
                                </div>
                            </dl>
                        )}

                        <Button
                            className="w-full"
                            loading={(busy && activeSlug === "custom-recharge") || quoteLoading}
                            disabled={busy || Boolean(blockingWalletPayment) || isUsdCheckoutBlocked || quoteLoading || Boolean(quoteError) || !quote}
                            onClick={() => void checkoutCustomAmount()}
                        >
                            {isUsdCheckoutBlocked
                                ? "USD pending activation — pay in INR"
                                : blockingWalletPayment
                                    ? "Confirming pending payment..."
                                    : activeSlug === "custom-recharge" && checkoutState === "VERIFYING"
                                        ? "Confirming payment..."
                                        : `Pay ${quote?.totalPayableFormatted ?? "Now"} via Razorpay`}
                        </Button>
                    </div>
                </div>
            </Card>

            {/* Account Spend Limits & Quick Link to Combo Subscriptions */}
            <div className="grid gap-4 lg:grid-cols-12">
                <Card className="lg:col-span-8 p-5 space-y-3">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <SlidersHorizontal className="size-4 text-accent" />
                            <h2 className="text-sm font-semibold text-fg">Spend Safeguards &amp; Low-Balance Alert</h2>
                        </div>
                        <Badge tone="good">Server Enforced</Badge>
                    </div>
                    <p className="text-xs text-mut">
                        Prevent unexpected bills by capping daily spend, monthly spend, or single-request charges before requests execute.
                        Leave blank for no cap.
                    </p>
                    <form onSubmit={saveLimits} className="grid gap-3 sm:grid-cols-4 items-end">
                        <div>
                            <label className="text-[11px] text-mut">Daily Limit (₹)</label>
                            <Input type="number" min={1} value={dailyLimitRupees} onChange={(e) => setDailyLimitRupees(e.target.value)} placeholder="No limit" className="mt-1 font-mono text-xs" />
                        </div>
                        <div>
                            <label className="text-[11px] text-mut">Monthly Limit (₹)</label>
                            <Input type="number" min={1} value={monthlyLimitRupees} onChange={(e) => setMonthlyLimitRupees(e.target.value)} placeholder="No limit" className="mt-1 font-mono text-xs" />
                        </div>
                        <div>
                            <label className="text-[11px] text-mut">Max Request Cost (₹)</label>
                            <Input type="number" min={0.01} step="0.01" value={maxRequestRupees} onChange={(e) => setMaxRequestRupees(e.target.value)} placeholder="No limit" className="mt-1 font-mono text-xs" />
                        </div>
                        <div>
                            <label className="text-[11px] text-mut">Low-Balance Alert (₹)</label>
                            <Input type="number" min={0} value={lowAlertRupees} onChange={(e) => setLowAlertRupees(e.target.value)} className="mt-1 font-mono text-xs" />
                        </div>
                        <div className="sm:col-span-4 flex justify-end">
                            <Button size="sm" type="submit" loading={savingLimits}>
                                Save Safeguards
                            </Button>
                        </div>
                    </form>
                </Card>

                <Card className="lg:col-span-4 p-5 flex flex-col justify-between border-accent/40">
                    <div>
                        <Badge tone="accent">Monthly Bundles</Badge>
                        <h3 className="mt-2 text-base font-semibold text-fg">Text Combo 4 (₹100) &amp; Combo 10 (₹300)</h3>
                        <p className="mt-1 text-xs leading-relaxed text-mut">
                            Choose 4 or 10 verified text models with a dedicated monthly metered allowance and optional
                            wallet overage protection.
                        </p>
                    </div>
                    <Link
                        href="/dashboard/subscriptions"
                        className="mt-4 inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-accent px-4 text-xs font-medium text-accent-ink hover:bg-accent2 transition-colors"
                    >
                        <span>Manage Plans &amp; Combo</span>
                        <ArrowRight className="size-3.5" />
                    </Link>
                </Card>
            </div>

            {/* Quick Credit Packs */}
            <section className="space-y-3">
                <div className="flex items-center justify-between">
                    <div>
                        <h2 className="text-sm font-semibold">Preset Credit Packs ({currency})</h2>
                        <p className="text-xs text-mut">One-click packs with bonus promotional credits at higher volumes.</p>
                    </div>
                    <div className="hidden sm:flex items-center gap-1.5 rounded-full border border-line bg-panel2/60 px-3 py-1 font-mono text-[10.5px] text-mut">
                        <ShieldCheck className="size-3 text-good" />
                        <span>Instant Activation</span>
                    </div>
                </div>

                {packages.length === 0 ? (
                    <EmptyState icon={<Package className="size-6" />} title="No credit packages configured." />
                ) : (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        {packages.map((p) => {
                            const pkgCurrency = (p.currency || currency).toUpperCase() === "USD" ? "USD" : "INR";
                            const pkgBlocked = pkgCurrency === "USD" && !usdCheckoutSupported;
                            return (
                                <Card key={p.slug} className="flex flex-col p-5 border-line hover:border-line2">
                                    <div className="flex items-start justify-between gap-2">
                                        <h3 className="text-[15px] font-semibold">{p.name}</h3>
                                        {p.bonusPaise > 0 && <Badge tone="accent">Bonus</Badge>}
                                    </div>
                                    <div className="mt-2 font-mono text-2xl font-semibold tabular-nums">{p.priceFormatted}</div>
                                    <div className="mt-1 flex-1 text-[12.5px]">
                                        {p.bonusPaise > 0 ? (
                                            <span className="text-good font-medium">
                                                +{formatCurrencyMinor(p.bonusPaise, pkgCurrency)} bonus · {p.totalFormatted} total
                                            </span>
                                        ) : (
                                            <span className="text-mut2">100% wallet credit</span>
                                        )}
                                    </div>
                                    <Button
                                        className="mt-4 w-full"
                                        size="sm"
                                        disabled={(busy && activeSlug !== p.slug) || Boolean(blockingWalletPayment) || pkgBlocked}
                                        loading={busy && activeSlug === p.slug}
                                        onClick={() => void checkoutPackage(p)}
                                    >
                                        {pkgBlocked
                                            ? "Pay in INR (USD pending)"
                                            : blockingWalletPayment
                                                ? "Confirming pending payment"
                                                : `Buy ${p.priceFormatted}`}
                                    </Button>
                                </Card>
                            );
                        })}
                    </div>
                )}
            </section>

            {/* Transaction Ledger */}
            <Card>
                <div className="border-b border-line px-5 py-3.5">
                    <h2 className="text-sm font-semibold">Transaction Ledger</h2>
                    <p className="mt-0.5 text-[12.5px] text-mut">Append-only. Every wallet credit and token debit is immutable.</p>
                </div>
                {wallet.transactions.length === 0 ? (
                    <div className="p-5">
                        <EmptyState icon={<History className="size-6" />} title="No transactions yet." />
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-[13px]">
                            <thead className="text-[11px] uppercase tracking-wide text-mut2">
                                <tr className="border-b border-line">
                                    <th className="px-5 py-2.5 font-medium">When</th>
                                    <th className="px-3 py-2.5 font-medium">Type</th>
                                    <th className="px-3 py-2.5 font-medium">Amount</th>
                                    <th className="px-3 py-2.5 font-medium">Balance after</th>
                                    <th className="px-5 py-2.5 font-medium">Reference</th>
                                </tr>
                            </thead>
                            <tbody>
                                {wallet.transactions.map((t) => (
                                    <tr key={t.id} className="border-b border-line/60 last:border-0 hover:bg-white/[0.03]">
                                        <td className="whitespace-nowrap px-5 py-2.5 text-mut">{timeAgo(t.createdAt)}</td>
                                        <td className="px-3 py-2.5"><Badge tone={txTone[t.type] ?? "neutral"}>{t.type}</Badge></td>
                                        <td className={cx("whitespace-nowrap px-3 py-2.5 font-mono tabular-nums", t.amountPaise >= 0 ? "text-good" : "text-bad")}>
                                            {t.amountPaise >= 0 ? "+" : "−"}{formatINR(Math.abs(t.amountPaise))}
                                        </td>
                                        <td className="whitespace-nowrap px-3 py-2.5 font-mono tabular-nums text-mut">{formatINR(t.balanceAfterPaise)}</td>
                                        <td className="whitespace-nowrap px-5 py-2.5 font-mono text-[12px] text-mut2">{t.reference ?? "—"}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Card>

            {/* Payment History with Downloadable Receipts */}
            <Card>
                <div className="border-b border-line px-5 py-3.5">
                    <h2 className="text-sm font-semibold">Payment History &amp; Receipts</h2>
                    <p className="mt-0.5 text-[12.5px] text-mut">Verified gateway charges with invoice receipts and status tracking.</p>
                </div>
                {payments.length === 0 ? (
                    <div className="p-5">
                        <EmptyState icon={<Receipt className="size-6" />} title="No payments yet" body="Recharge from ₹1 above to generate your first receipt." />
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-[13px]">
                            <thead className="text-[11px] uppercase tracking-wide text-mut2">
                                <tr className="border-b border-line">
                                    <th className="px-5 py-2.5 font-medium">Invoice</th>
                                    <th className="px-3 py-2.5 font-medium">Gateway</th>
                                    <th className="px-3 py-2.5 font-medium">Amount</th>
                                    <th className="px-3 py-2.5 font-medium">Status</th>
                                    <th className="px-3 py-2.5 font-medium">Created</th>
                                    <th className="px-5 py-2.5 font-medium text-right">Receipt</th>
                                </tr>
                            </thead>
                            <tbody>
                                {payments.map((p) => (
                                    <tr key={p.id} className="border-b border-line/60 last:border-0 hover:bg-white/[0.03]">
                                        <td className="whitespace-nowrap px-5 py-2.5 font-mono text-[12px]">{p.invoice}</td>
                                        <td className="px-3 py-2.5 text-mut">{p.gateway}</td>
                                        <td className="whitespace-nowrap px-3 py-2.5 font-mono tabular-nums">{p.amountFormatted}</td>
                                        <td className="px-3 py-2.5">
                                            <div className="flex flex-col items-start gap-0.5">
                                                <Badge tone={p.status === "captured" ? "good" : p.status === "failed" || p.status === "refunded" || p.needsReview ? "bad" : "neutral"}>
                                                    {p.status === "captured"
                                                        ? p.purchaseType === "subscription"
                                                            ? "Plan active"
                                                            : "Wallet credited"
                                                        : p.status === "created" || p.status === "authorized"
                                                            ? "Confirming payment"
                                                            : p.status}
                                                </Badge>
                                                {(p.failureReason || p.reviewReason) && (
                                                    <span
                                                        className="max-w-[260px] truncate text-[11px] text-bad/80"
                                                        title={p.reviewReason || p.failureReason || ""}
                                                    >
                                                        {p.reviewReason || p.failureReason}
                                                    </span>
                                                )}
                                            </div>
                                        </td>
                                        <td className="whitespace-nowrap px-3 py-2.5 text-mut">{timeAgo(p.createdAt)}</td>
                                        <td className="whitespace-nowrap px-5 py-2.5 text-right space-x-1">
                                            {(p.status === "created" || p.status === "authorized" || p.status === "failed" || p.needsReview) && (
                                                <Button
                                                    size="sm"
                                                    variant="secondary"
                                                    loading={syncingPaymentId === p.id}
                                                    onClick={() => void syncPaymentStatus(p.id)}
                                                >
                                                    <RefreshCw className="size-3 mr-1" /> Check payment status
                                                </Button>
                                            )}
                                            <Button size="sm" variant="ghost" onClick={() => void openStoredReceipt(p.id)}>
                                                <Download className="size-3.5 mr-1" /> Receipt
                                            </Button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Card>

            {/* Receipt Modal */}
            <Modal open={!!receipt} onClose={() => setReceipt(null)} title="Payment Receipt">
                {receipt && (
                    <div className="space-y-4">
                        <div className="flex items-center gap-2 rounded-lg border border-good/30 bg-good/10 p-3 text-good text-sm">
                            <CheckCircle2 className="size-5 shrink-0" />
                            <div>
                                <p className="font-semibold">Payment Confirmed &amp; Verified</p>
                                <p className="text-[12px] text-good/80">Server-verified Razorpay transaction recorded in your ledger.</p>
                            </div>
                        </div>

                        <div className="rounded-xl border border-line bg-panel2/60 p-4 font-mono text-xs space-y-2">
                            <div className="flex justify-between border-b border-line/60 pb-2">
                                <span className="text-mut">Invoice #:</span>
                                <span className="font-bold text-fg">{receipt.invoice}</span>
                            </div>
                            <div className="flex justify-between border-b border-line/60 pb-2">
                                <span className="text-mut">Payment ID:</span>
                                <span className="text-fg">{receipt.gatewayPaymentId || receipt.paymentId}</span>
                            </div>
                            {receipt.orderId && (
                                <div className="flex justify-between border-b border-line/60 pb-2">
                                    <span className="text-mut">Order ID:</span>
                                    <span className="text-fg">{receipt.orderId}</span>
                                </div>
                            )}
                            <div className="flex justify-between border-b border-line/60 pb-2">
                                <span className="text-mut">Item:</span>
                                <span className="text-fg">{receipt.packageName}</span>
                            </div>
                            <div className="flex justify-between border-b border-line/60 pb-2">
                                <span className="text-mut">Currency:</span>
                                <span className="text-fg">{receipt.currency}</span>
                            </div>
                            {receipt.baseAmountFormatted && (
                                <div className="flex justify-between border-b border-line/60 pb-2">
                                    <span className="text-mut">Base Amount:</span>
                                    <span className="text-fg">{receipt.baseAmountFormatted}</span>
                                </div>
                            )}
                            {isNonZeroFormattedAmount(receipt.discountFormatted) && (
                                <div className="flex justify-between border-b border-line/60 pb-2 text-good">
                                    <span>Discount:</span>
                                    <span>-{receipt.discountFormatted}</span>
                                </div>
                            )}
                            {isNonZeroFormattedAmount(receipt.taxFormatted) && (
                                <div className="flex justify-between border-b border-line/60 pb-2">
                                    <span className="text-mut">Tax:</span>
                                    <span className="text-fg">{receipt.taxFormatted}</span>
                                </div>
                            )}
                            {isNonZeroFormattedAmount(receipt.gatewayFeeFormatted) && (
                                <div className="flex justify-between border-b border-line/60 pb-2">
                                    <span className="text-mut">Gateway Fee:</span>
                                    <span className="text-fg">{receipt.gatewayFeeFormatted}</span>
                                </div>
                            )}
                            <div className="flex justify-between border-b border-line/60 pb-2">
                                <span className="text-mut">Amount Paid:</span>
                                <span className="font-bold text-fg">{receipt.amountFormatted}</span>
                            </div>
                            <div className="flex justify-between border-b border-line/60 pb-2">
                                <span className="text-mut">Credits / Value:</span>
                                <span className="font-bold text-good">{receipt.creditsFormatted}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-mut">Account:</span>
                                <span className="text-fg">{receipt.userEmail}</span>
                            </div>
                        </div>

                        <div className="flex flex-wrap justify-end gap-2 pt-2">
                            <Button variant="secondary" size="sm" onClick={() => downloadReceiptText(receipt)}>
                                <Download className="size-3.5 mr-1.5" /> Download .txt
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => { if (typeof window !== "undefined") window.print(); }}>
                                <Printer className="size-3.5 mr-1.5" /> Print
                            </Button>
                            <Button size="sm" onClick={() => setReceipt(null)}>
                                Done
                            </Button>
                        </div>
                    </div>
                )}
            </Modal>
        </div>
    );
}

export default function WalletPage() {
    return (
        <Suspense fallback={<div className="p-8 text-center text-mut font-mono text-xs">Loading wallet...</div>}>
            <WalletContent />
        </Suspense>
    );
}
