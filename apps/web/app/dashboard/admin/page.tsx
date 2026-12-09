"use client";

import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import {
  Activity,
  AlertCircle,
  Boxes,
  CheckCircle2,
  Download,
  IndianRupee,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { api, ApiError, cx, formatINR } from "@/lib/api";
import { downloadCsv } from "@/lib/csv";
import { Badge, Button, Card, Input, Skeleton, useToast } from "@/components/ui";
import { useSession } from "@/components/DashboardShell";
import { MODEL_PROFILES_500 } from "@/lib/model-profiles-data";
import {
  DEFAULT_TARGET_GROSS_MARGIN,
  DEFAULT_USD_TO_INR_RATE,
} from "@/lib/pricing-engine";

import { getDeterministicAccountNumber, getDeterministicUserId } from "@/components/DashboardShell";

interface AdminUser {
  id: string;
  accountNumber?: string;
  email: string;
  name: string;
  role: string;
  balancePaise?: number;
  plan?: string;
  status: string;
  createdAt: string;
}

interface AdminOverview {
  users: number;
  requests30d: number;
  freeRequests30d?: number;
  revenuePaise: number;
  revenueFormatted?: string;
  creditsConsumedPaise?: number;
  walletBalancePaise?: number;
  astraRedemptions?: number;
  activeAstraUsers?: number;
  totalTokens30d?: number;
  paymentSuccessRate?: number | null;
  topModels?: Array<{ model: string; provider?: string; requests: number; tokens?: number; costPaise?: number }>;
}

interface AdminRequestRow {
  id: string;
  model: string | null;
  provider: string | null;
  status: string;
  costPaise: number;
  tokens: number;
}

export default function AdminPage() {
  const { me } = useSession();
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<"overview" | "models" | "users" | "pricing" | "promotions" | "diagnostics">("overview");
  const [diagRows, setDiagRows] = useState<Array<{
    requestId: string;
    requestedModel: string | null;
    resolvedModel: string | null;
    resolvedProvider: string | null;
    providerModel: string | null;
    status: string;
    httpStatus: number;
    latencyMs: number | null;
    ttftMs: number | null;
    inputTokens: number;
    outputTokens: number;
    cachedTokens: number;
    reasoningTokens: number;
    toolCount: number;
    retryCount: number;
    fairUseFlagged: boolean;
    errorCode: string | null;
    errorMessage: string | null;
    createdAt: string;
  }>>([]);
  const [billingCfg, setBillingCfg] = useState({
    dailyFreeTokensPerModel: 1_000_000,
    dailyFreeEligibleModels: "deepseek-v4.1-flash,qwen3.8-27b",
    dailyQuotaTimezone: "Asia/Kolkata",
    walletMinTopupPaise: 100,
    walletMaxTopupPaise: 10_000_000,
    walletTaxPercent: 0,
    gatewayFeePercent: 0,
    usdToInrRate: DEFAULT_USD_TO_INR_RATE,
    textComboPricePaise: 19900,
    textComboAllowancePaise: 10000,
    textComboEligibleModels: "gpt-oss-20b,ling-3.1-flash,deepseek-v4.1-flash,qwen3.8-27b",
    proUnlimitedPricePaise: 10000,
    proUnlimitedPriceUsdCents: 100,
    proUnlimitedDurationDays: 15,
    proUnlimitedEligibleModels: "deepseek-v4.1-flash,qwen3.8-27b",
    proFairUseRpm: 60,
    proFairUseConcurrency: 8,
    proFairUseDailySoftTokens: 25_000_000,
  });
  const [adminPlans, setAdminPlans] = useState<Array<{
    id: string;
    slug: string;
    name: string;
    pricePaise: number;
    monthlyAllowancePaise: number;
    durationDays: number;
    version: number;
    active: boolean;
    eligibleModels: string[];
  }>>([]);
  const [adminCoupons, setAdminCoupons] = useState<Array<{
    id: string;
    code: string;
    description: string;
    discountType: string;
    discountValue: number;
    minOrderPaise: number;
    appliesTo: string;
    usedCount: number;
    active: boolean;
  }>>([]);
  const [newCouponCode, setNewCouponCode] = useState("");
  const [newCouponType, setNewCouponType] = useState<"percent" | "fixed_paise" | "bonus_paise">("percent");
  const [newCouponVal, setNewCouponVal] = useState(10);
  const [creatingCoupon, setCreatingCoupon] = useState(false);
  const [catalogModels, setCatalogModels] = useState<Array<{
    id: string;
    slug: string;
    name: string;
    status: string;
    providers: Array<{ linkId: string; providerSlug: string; providerName: string; providerModelId: string; priority: number; status: string }>;
  }>>([]);
  const [billingOverview, setBillingOverview] = useState<{
    subscriptions: Array<{ id: string; email: string; planName: string; status: string; lifecycleStatus?: string; startedAt: string; expiresAt: string | null }>;
    payments: Array<{ id: string; email: string; invoice: string; amountPaise: number; status: string; gatewayOrderId: string | null; metadata?: Record<string, unknown>; createdAt: string }>;
    quotas: Array<{ userId: string; email: string; modelSlug: string; dayKey: string; tokensConsumed: number; tokensReserved: number }>;
  }>({ subscriptions: [], payments: [], quotas: [] });
  const [editRouteModelId, setEditRouteModelId] = useState("");
  const [editRoutePublicSlug, setEditRoutePublicSlug] = useState("");
  const [editRouteProviderSlug, setEditRouteProviderSlug] = useState("prorouter-gateway");
  const [editRouteUpstreamId, setEditRouteUpstreamId] = useState("");
  const [savingRoute, setSavingRoute] = useState(false);
  const [savingBillingCfg, setSavingBillingCfg] = useState(false);

  // Admin Overview State
  const [loading, setLoading] = useState(true);
  const [loadErrors, setLoadErrors] = useState<string[]>([]);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [recentRequests, setRecentRequests] = useState<AdminRequestRow[]>([]);
  const [targetMargin, setTargetMargin] = useState(DEFAULT_TARGET_GROSS_MARGIN * 100);
  const [operationalReserve, setOperationalReserve] = useState(10);
  const [usdToInrRate, setUsdToInrRate] = useState(DEFAULT_USD_TO_INR_RATE);
  const [savingPricing, setSavingPricing] = useState(false);
  const [modelSearch, setModelSearch] = useState("");
  const [userSearch, setUserSearch] = useState("");

  const [usersList, setUsersList] = useState<AdminUser[]>([]);
  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null);
  const [creditAdjustmentPaise, setCreditAdjustmentPaise] = useState(10000);
  const [creditReason, setCreditReason] = useState("Admin grant / billing adjustment");
  const [adjustingCredit, setAdjustingCredit] = useState(false);
  const [refundingPaymentId, setRefundingPaymentId] = useState<string | null>(null);

  const isAdmin = me?.user?.role === "admin";

  useEffect(() => {
    let cancelled = false;
    async function loadAdminData() {
      const errors: string[] = [];
      const [ovRes, reqRes, diagRes, cfgRes, billingOvRes, couponsRes, usersRes] = await Promise.allSettled([
        api<AdminOverview>("/admin/overview"),
        api<{ items?: AdminRequestRow[] }>("/admin/requests?limit=100"),
        api<{ items?: typeof diagRows }>("/admin/diagnostics?limit=40"),
        api<{
          dailyFreeTokensPerModel?: number;
          dailyAllowanceTokens?: number;
          dailyFreeEligibleModels?: string[];
          dailyQuotaTimezone?: string;
          walletMinTopupPaise?: number;
          walletMaxTopupPaise?: number;
          walletTaxPercent?: number;
          gatewayFeePercent?: number;
          usdToInrRate?: number;
          textComboPricePaise?: number;
          textComboAllowancePaise?: number;
          textComboEligibleModels?: string[];
          proUnlimitedPricePaise?: number;
          proUnlimitedPriceUsdCents?: number;
          proUnlimitedDurationDays?: number;
          proUnlimitedEligibleModels?: string[];
          proFairUseRpm?: number;
          proFairUseConcurrency?: number;
          proFairUseDailySoftTokens?: number;
          plans?: typeof adminPlans;
          catalogModels?: typeof catalogModels;
        }>("/admin/billing/config"),
        api<typeof billingOverview>("/admin/billing/overview"),
        api<{ items?: typeof adminCoupons }>("/admin/coupons"),
        api<{ items?: AdminUser[]; users?: AdminUser[] }>("/admin/users?limit=100"),
      ]);

      if (cancelled) return;

      if (ovRes.status === "fulfilled" && ovRes.value) {
        setOverview(ovRes.value);
      } else if (ovRes.status === "rejected") {
        errors.push(`Overview: ${ovRes.reason instanceof Error ? ovRes.reason.message : "Failed to load"}`);
      }

      if (reqRes.status === "fulfilled" && Array.isArray(reqRes.value?.items)) {
        setRecentRequests(reqRes.value.items);
      }

      if (diagRes.status === "fulfilled" && Array.isArray(diagRes.value?.items)) {
        setDiagRows(diagRes.value.items);
      } else if (diagRes.status === "rejected") {
        errors.push(`Diagnostics: ${diagRes.reason instanceof Error ? diagRes.reason.message : "Failed to load"}`);
      }

      if (cfgRes.status === "fulfilled" && cfgRes.value) {
        const cfg = cfgRes.value;
        const freeCsv = Array.isArray(cfg.dailyFreeEligibleModels)
          ? cfg.dailyFreeEligibleModels.join(",")
          : "deepseek-v4.1-flash,qwen3.8-27b";
        const passCsv = Array.isArray(cfg.proUnlimitedEligibleModels)
          ? cfg.proUnlimitedEligibleModels.join(",")
          : freeCsv;
        const comboCsv = Array.isArray(cfg.textComboEligibleModels)
          ? cfg.textComboEligibleModels.join(",")
          : "gpt-oss-20b,ling-3.1-flash,deepseek-v4.1-flash,qwen3.8-27b";
        const effectiveRate = cfg.usdToInrRate ?? DEFAULT_USD_TO_INR_RATE;
        setUsdToInrRate(effectiveRate);
        setBillingCfg({
          dailyFreeTokensPerModel: cfg.dailyAllowanceTokens ?? cfg.dailyFreeTokensPerModel ?? 1_000_000,
          dailyFreeEligibleModels: freeCsv,
          dailyQuotaTimezone: cfg.dailyQuotaTimezone ?? "Asia/Kolkata",
          walletMinTopupPaise: cfg.walletMinTopupPaise ?? 100,
          walletMaxTopupPaise: cfg.walletMaxTopupPaise ?? 10_000_000,
          walletTaxPercent: cfg.walletTaxPercent ?? 0,
          gatewayFeePercent: cfg.gatewayFeePercent ?? 0,
          usdToInrRate: effectiveRate,
          textComboPricePaise: cfg.textComboPricePaise ?? 19900,
          textComboAllowancePaise: cfg.textComboAllowancePaise ?? 10000,
          textComboEligibleModels: comboCsv,
          proUnlimitedPricePaise: cfg.proUnlimitedPricePaise ?? 10000,
          proUnlimitedPriceUsdCents: cfg.proUnlimitedPriceUsdCents ?? 100,
          proUnlimitedDurationDays: cfg.proUnlimitedDurationDays ?? 15,
          proUnlimitedEligibleModels: passCsv,
          proFairUseRpm: cfg.proFairUseRpm ?? 60,
          proFairUseConcurrency: cfg.proFairUseConcurrency ?? 8,
          proFairUseDailySoftTokens: cfg.proFairUseDailySoftTokens ?? 25_000_000,
        });
        if (Array.isArray(cfg.plans)) setAdminPlans(cfg.plans);
        if (Array.isArray(cfg.catalogModels)) {
          setCatalogModels(cfg.catalogModels);
          const first = cfg.catalogModels[0];
          if (first) {
            setEditRouteModelId(first.id);
            setEditRoutePublicSlug(first.slug);
            setEditRouteProviderSlug(first.providers[0]?.providerSlug || "prorouter-gateway");
            setEditRouteUpstreamId(first.providers[0]?.providerModelId || first.slug);
          }
        }
      } else if (cfgRes.status === "rejected") {
        errors.push(`Billing config: ${cfgRes.reason instanceof Error ? cfgRes.reason.message : "Failed to load"}`);
      }

      if (billingOvRes.status === "fulfilled" && billingOvRes.value && Array.isArray(billingOvRes.value.subscriptions)) {
        setBillingOverview(billingOvRes.value);
      } else if (billingOvRes.status === "rejected") {
        errors.push(`Billing overview: ${billingOvRes.reason instanceof Error ? billingOvRes.reason.message : "Failed to load"}`);
      }

      if (couponsRes.status === "fulfilled" && Array.isArray(couponsRes.value?.items)) {
        setAdminCoupons(couponsRes.value.items);
      } else if (couponsRes.status === "rejected") {
        errors.push(`Coupons: ${couponsRes.reason instanceof Error ? couponsRes.reason.message : "Failed to load"}`);
      }

      if (usersRes.status === "fulfilled") {
        const rawUsers = Array.isArray(usersRes.value?.items)
          ? usersRes.value.items
          : Array.isArray(usersRes.value?.users)
            ? usersRes.value.users
            : [];
        setUsersList(
          rawUsers.map((u) => ({
            ...u,
            id: u.id || getDeterministicUserId(u.email),
            accountNumber: u.accountNumber || getDeterministicAccountNumber(u.email),
            balancePaise: Number(u.balancePaise ?? 0),
            plan: u.plan || "free",
          })),
        );
      } else {
        errors.push(`Users: ${usersRes.reason instanceof Error ? usersRes.reason.message : "Failed to load"}`);
      }

      setLoadErrors(errors);
      setLoading(false);
    }

    void loadAdminData();
    return () => {
      cancelled = true;
    };
  }, []);

  // Filtered Models
  const filteredModels = useMemo(() => {
    return MODEL_PROFILES_500.filter((m) => {
      const q = modelSearch.toLowerCase();
      return (
        m.name.toLowerCase().includes(q) ||
        m.slug.toLowerCase().includes(q) ||
        (m.providerName || "").toLowerCase().includes(q) ||
        (m.categoryLabel || "").toLowerCase().includes(q)
      );
    });
  }, [modelSearch]);

  // Export 500 Models Pricing CSV
  const exportPricingCsv = () => {
    const headers = [
      "Model ID",
      "Model Name",
      "Provider",
      "Category",
      "Context Window",
      "Input USD / 1M",
      "Output USD / 1M",
      "Input INR / 1M",
      "Output INR / 1M",
      "Estimated Gross Margin %",
      "Status",
    ];
    const rows = MODEL_PROFILES_500.map((m) => {
      const inUsd = (m.pricing?.inputPerMillion || 50) / 100 / usdToInrRate;
      const outUsd = (m.pricing?.outputPerMillion || 200) / 100 / usdToInrRate;
      const inInr = inUsd * usdToInrRate;
      const outInr = outUsd * usdToInrRate;
      return [
        m.slug,
        m.name,
        m.providerName || "ProRouter",
        m.categoryLabel || m.category || "General",
        m.contextWindow || 128000,
        inUsd.toFixed(4),
        outUsd.toFixed(4),
        `₹${inInr.toFixed(2)}`,
        `₹${outInr.toFixed(2)}`,
        `${targetMargin}%`,
        m.status || "active",
      ];
    });

    downloadCsv(`prorouter_model_pricing_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    toast.push("Exported complete 500-model pricing catalog to CSV.", "success");
  };

  const handleAdjustCredit = async (user: AdminUser, isAdd: boolean) => {
    if (!isAdmin) {
      toast.push("Only admins can adjust wallet balances.", "error");
      return;
    }
    const absPaise = Math.round(Math.abs(creditAdjustmentPaise));
    if (!Number.isFinite(absPaise) || absPaise <= 0) {
      toast.push("Adjustment amount must be greater than zero.", "error");
      return;
    }
    const reason = creditReason.trim();
    if (reason.length < 3) {
      toast.push("Audit reason must be at least 3 characters.", "error");
      return;
    }
    const delta = isAdd ? absPaise : -absPaise;
    setAdjustingCredit(true);
    try {
      const res = await api<{ balancePaise: number }>(`/admin/users/${encodeURIComponent(user.id)}/wallet`, {
        method: "POST",
        body: { amountPaise: delta, reason },
      });
      setUsersList((prev) =>
        prev.map((u) => (u.id === user.id ? { ...u, balancePaise: res.balancePaise } : u)),
      );
      toast.push(
        `${isAdd ? "Added" : "Deducted"} ${formatINR(absPaise)} for ${user.email}. New balance: ${formatINR(res.balancePaise)}`,
        "success",
      );
      setSelectedUser(null);
    } catch (e) {
      toast.push(e instanceof ApiError ? e.message : "Failed to adjust wallet balance.", "error");
    } finally {
      setAdjustingCredit(false);
    }
  };

  const computedTopModels = useMemo(() => {
    if (overview?.topModels && overview.topModels.length > 0) {
      return overview.topModels;
    }
    const byModel = new Map<string, { model: string; provider: string; requests: number; tokens: number; costPaise: number }>();
    for (const r of recentRequests) {
      const key = r.model || "unknown";
      const cur = byModel.get(key) ?? { model: key, provider: r.provider || "—", requests: 0, tokens: 0, costPaise: 0 };
      cur.requests += 1;
      cur.tokens += r.tokens || 0;
      cur.costPaise += r.costPaise || 0;
      if (r.provider && cur.provider === "—") cur.provider = r.provider;
      byModel.set(key, cur);
    }
    return Array.from(byModel.values()).sort((a, b) => b.requests - a.requests).slice(0, 10);
  }, [overview?.topModels, recentRequests]);

  const paymentSuccessMetrics = useMemo(() => {
    if (typeof overview?.paymentSuccessRate === "number") {
      return { rate: `${overview.paymentSuccessRate.toFixed(1)}%`, detail: `${billingOverview.payments.length} recent payments` };
    }
    const relevant = billingOverview.payments.filter((p) => p.status === "captured" || p.status === "failed");
    if (relevant.length === 0) return { rate: "—", detail: "No finalized payments yet" };
    const captured = relevant.filter((p) => p.status === "captured").length;
    return { rate: `${((captured / relevant.length) * 100).toFixed(1)}%`, detail: `${captured}/${relevant.length} captured` };
  }, [overview?.paymentSuccessRate, billingOverview.payments]);

  const requestSuccessRate = useMemo(() => {
    if (recentRequests.length === 0) return "—";
    const ok = recentRequests.filter((r) => r.status === "success").length;
    return `${((ok / recentRequests.length) * 100).toFixed(1)}% recent`;
  }, [recentRequests]);

  if (me?.user && me.user.role !== "admin" && me.user.role !== "support") {
    return (
      <Card className="mx-auto max-w-lg p-8 text-center">
        <ShieldAlert className="mx-auto size-8 text-bad" />
        <h2 className="mt-3 text-lg font-semibold text-fg">Administrator Access Required</h2>
        <p className="mt-1.5 text-sm text-mut">Your account does not have permission to view or modify billing configuration.</p>
      </Card>
    );
  }

  return (
    <div className="fade-up space-y-6">
      {/* Admin Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-md bg-accent/10 border border-accent/30 px-2 py-0.5 text-xs font-semibold text-accent">
              <ShieldCheck className="size-3.5" />
              {isAdmin ? "Administrator Control Plane" : "Support Console (Read-Only)"}
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-fg">ProRouter Admin Console</h1>
          <p className="mt-1 text-xs text-mut">
            Live platform telemetry, {MODEL_PROFILES_500.length}-model catalog pricing, 1M daily free quota &amp; 15-day pass controls, and user accounting.
          </p>
        </div>

        {/* Tab Controls */}
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-line bg-panel2/60 p-1">
          <button
            onClick={() => setActiveTab("overview")}
            className={cx(
              "rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-150",
              activeTab === "overview" ? "bg-accent text-accent-ink font-semibold shadow-xs" : "text-mut hover:text-fg"
            )}
          >
            Overview
          </button>
          <button
            onClick={() => setActiveTab("models")}
            className={cx(
              "rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-150",
              activeTab === "models" ? "bg-accent text-accent-ink font-semibold shadow-xs" : "text-mut hover:text-fg"
            )}
          >
            Catalog Models ({MODEL_PROFILES_500.length})
          </button>
          <button
            onClick={() => setActiveTab("users")}
            className={cx(
              "rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-150",
              activeTab === "users" ? "bg-accent text-accent-ink font-semibold shadow-xs" : "text-mut hover:text-fg"
            )}
          >
            Users ({usersList.length})
          </button>
          <button
            onClick={() => setActiveTab("pricing")}
            className={cx(
              "rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-150",
              activeTab === "pricing" ? "bg-accent text-accent-ink font-semibold shadow-xs" : "text-mut hover:text-fg"
            )}
          >
            Pricing Engine
          </button>
          <button
            onClick={() => setActiveTab("promotions")}
            className={cx(
              "rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-150",
              activeTab === "promotions" ? "bg-accent text-accent-ink font-semibold shadow-xs" : "text-mut hover:text-fg"
            )}
          >
            Free Tier &amp; Combo Scope
          </button>
          <button
            onClick={() => setActiveTab("diagnostics")}
            className={cx(
              "rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-150",
              activeTab === "diagnostics" ? "bg-accent text-accent-ink font-semibold shadow-xs" : "text-mut hover:text-fg"
            )}
          >
            Plans, Coupons &amp; Billing
          </button>
        </div>
      </div>

      {loadErrors.length > 0 && (
        <Card className="border-bad/40 bg-bad/10 p-4 text-xs text-bad" role="alert">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <div className="space-y-1">
              <div className="font-semibold">Some admin endpoints failed to load</div>
              <ul className="list-disc pl-4 space-y-0.5">
                {loadErrors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
          </div>
        </Card>
      )}

      {/* ── TAB 1: OVERVIEW & TELEMETRY ── */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          {/* Key KPI Cards */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Card className="p-4">
              <div className="flex items-center justify-between text-xs text-mut">
                <span>Total Registered Users</span>
                <Users className="size-4 text-accent" />
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-fg tabular-nums">
                {loading && !overview ? <Skeleton className="h-7 w-20" /> : (overview?.users ?? 0).toLocaleString("en-IN")}
              </div>
              <div className="mt-1 text-[11px] text-mut2">
                {usersList.length} loaded in directory
              </div>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between text-xs text-mut">
                <span>Total API Requests (30d)</span>
                <Activity className="size-4 text-good" />
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-fg tabular-nums">
                {loading && !overview ? <Skeleton className="h-7 w-20" /> : (overview?.requests30d ?? 0).toLocaleString("en-IN")}
              </div>
              <div className="mt-1 text-[11px] text-mut2">
                {overview ? `${(overview.freeRequests30d ?? 0).toLocaleString("en-IN")} free · ${requestSuccessRate}` : "—"}
              </div>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between text-xs text-mut">
                <span>Captured Revenue</span>
                <IndianRupee className="size-4 text-accent" />
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-fg tabular-nums">
                {loading && !overview ? <Skeleton className="h-7 w-24" /> : formatINR(overview?.revenuePaise ?? 0)}
              </div>
              <div className="mt-1 text-[11px] text-accent font-mono">
                ${(((overview?.revenuePaise ?? 0) / 100) / Math.max(1, usdToInrRate)).toFixed(2)} USD
              </div>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between text-xs text-mut">
                <span>Credits Consumed</span>
                <TrendingUp className="size-4 text-good" />
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-good tabular-nums">
                {loading && !overview ? <Skeleton className="h-7 w-24" /> : formatINR(overview?.creditsConsumedPaise ?? 0)}
              </div>
              <div className="mt-1 text-[11px] text-mut2">
                Wallet liability: {formatINR(overview?.walletBalancePaise ?? 0)}
              </div>
            </Card>
          </div>

          {/* Secondary Telemetry Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-line bg-panel p-3.5">
              <div className="text-[11.5px] text-mut">Total User Wallet Balances</div>
              <div className="mt-1 font-mono text-base font-semibold text-fg tabular-nums">
                {formatINR(overview?.walletBalancePaise ?? 0)}
              </div>
            </div>
            <div className="rounded-xl border border-line bg-panel p-3.5">
              <div className="text-[11.5px] text-mut">Active Promo / Gift Users</div>
              <div className="mt-1 font-mono text-base font-semibold text-accent tabular-nums">
                {(overview?.activeAstraUsers ?? 0).toLocaleString("en-IN")} active ({(overview?.astraRedemptions ?? 0).toLocaleString("en-IN")} redemptions)
              </div>
            </div>
            <div className="rounded-xl border border-line bg-panel p-3.5">
              <div className="text-[11.5px] text-mut">Free Requests (30d)</div>
              <div className="mt-1 font-mono text-base font-semibold text-fg tabular-nums">
                {(overview?.freeRequests30d ?? 0).toLocaleString("en-IN")}
              </div>
            </div>
            <div className="rounded-xl border border-line bg-panel p-3.5">
              <div className="text-[11.5px] text-mut">Payment Capture Rate</div>
              <div className="mt-1 font-mono text-base font-semibold text-good tabular-nums">
                {paymentSuccessMetrics.rate} <span className="text-xs font-normal text-mut2">({paymentSuccessMetrics.detail})</span>
              </div>
            </div>
          </div>

          {/* Top Models by Volume */}
          <Card className="p-5">
            <h2 className="text-sm font-semibold text-fg">Top Serving Models (Live Traffic)</h2>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-line text-[11px] uppercase tracking-wide text-mut2">
                  <tr>
                    <th className="py-2.5 px-3">Model</th>
                    <th className="py-2.5 px-3">Provider</th>
                    <th className="py-2.5 px-3 font-mono">Requests</th>
                    <th className="py-2.5 px-3 font-mono">Tokens</th>
                    <th className="py-2.5 px-3 font-mono">Billed Spend</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60">
                  {computedTopModels.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-mut">
                        No model traffic recorded yet.
                      </td>
                    </tr>
                  ) : computedTopModels.map((row) => (
                    <tr key={row.model} className="hover:bg-white/[0.02]">
                      <td className="py-2.5 px-3 font-mono font-medium text-fg">{row.model}</td>
                      <td className="py-2.5 px-3 text-mut">{row.provider || "—"}</td>
                      <td className="py-2.5 px-3 font-mono text-fg tabular-nums">{row.requests.toLocaleString("en-IN")}</td>
                      <td className="py-2.5 px-3 font-mono text-mut tabular-nums">{(row.tokens ?? 0).toLocaleString("en-IN")}</td>
                      <td className="py-2.5 px-3 font-mono text-accent tabular-nums">{formatINR(row.costPaise ?? 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* ── TAB 2: CURATED MODEL REGISTRY & BUSINESS METRICS ── */}
      {activeTab === "models" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-mut" />
              <input
                type="search"
                placeholder="Search across curated models by name, slug, provider..."
                value={modelSearch}
                onChange={(e) => setModelSearch(e.target.value)}
                className="w-full rounded-lg border border-line bg-panel pl-9 pr-3 py-2 text-xs text-fg placeholder:text-mut2 focus:border-accent focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-2">
              <Button onClick={exportPricingCsv} className="gap-1.5 text-xs">
                <Download className="size-3.5" />
                Export Catalog Pricing CSV
              </Button>
            </div>
          </div>

          <Card className="overflow-hidden">
            <div className="max-h-[600px] overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 z-10 bg-panel border-b border-line text-[11px] uppercase tracking-wide text-mut2">
                  <tr>
                    <th className="py-2.5 px-3">Model Name & Slug</th>
                    <th className="py-2.5 px-3">Provider</th>
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3 font-mono">Context</th>
                    <th className="py-2.5 px-3 font-mono">Input / 1M</th>
                    <th className="py-2.5 px-3 font-mono">Output / 1M</th>
                    <th className="py-2.5 px-3 font-mono">Gross Margin</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60">
                  {filteredModels.slice(0, 100).map((m) => {
                    const inUsd = (m.pricing?.inputPerMillion || 50) / 100 / usdToInrRate;
                    const outUsd = (m.pricing?.outputPerMillion || 200) / 100 / usdToInrRate;
                    const inInr = inUsd * usdToInrRate;
                    const outInr = outUsd * usdToInrRate;

                    return (
                      <tr key={m.slug} className="hover:bg-white/[0.02]">
                        <td className="py-2 px-3">
                          <div className="font-medium text-fg">{m.name}</div>
                          <div className="font-mono text-[10px] text-mut2">{m.slug}</div>
                        </td>
                        <td className="py-2 px-3 text-mut">{m.providerName || "ProRouter"}</td>
                        <td className="py-2 px-3">
                          <span className="rounded bg-white/[0.04] px-1.5 py-0.5 text-[10px] text-mut">
                            {m.categoryLabel || m.category || "General"}
                          </span>
                        </td>
                        <td className="py-2 px-3 font-mono text-mut">
                          {m.contextWindow ? `${Math.round(m.contextWindow / 1000)}k` : "128k"}
                        </td>
                        <td className="py-2 px-3 font-mono text-fg">
                          <div>${inUsd.toFixed(2)}</div>
                          <div className="text-[10px] text-accent">₹{inInr.toFixed(2)}</div>
                        </td>
                        <td className="py-2 px-3 font-mono text-fg">
                          <div>${outUsd.toFixed(2)}</div>
                          <div className="text-[10px] text-accent">₹{outInr.toFixed(2)}</div>
                        </td>
                        <td className="py-2 px-3 font-mono font-medium text-good">{targetMargin}%</td>
                        <td className="py-2 px-3">
                          <Badge tone={m.isFree ? "free" : "good"}>
                            {m.isFree ? "Free Promo" : "Active"}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="border-t border-line p-3 text-center text-xs text-mut">
              Showing top {Math.min(100, filteredModels.length)} of {filteredModels.length} models. Use search or export CSV for full 500-model dataset.
            </div>
          </Card>
        </div>
      )}

      {/* ── TAB 3: USER MANAGEMENT & WALLET GRANTS ── */}
      {activeTab === "users" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-mut" />
              <input
                type="search"
                placeholder="Search users by Account #, User ID, email, or name..."
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                className="w-full rounded-lg border border-line bg-panel pl-9 pr-3 py-2 text-xs text-fg placeholder:text-mut2 focus:border-accent focus:outline-none"
              />
            </div>
          </div>

          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-xs">
                <thead className="border-b border-line text-[11px] uppercase tracking-wide text-mut2">
                  <tr>
                    <th className="py-2.5 px-3">Account &amp; User</th>
                    <th className="py-2.5 px-3 font-mono">Account # / ID</th>
                    <th className="py-2.5 px-3">Role</th>
                    <th className="py-2.5 px-3 font-mono">Wallet Balance</th>
                    <th className="py-2.5 px-3">Plan</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60">
                  {usersList.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-mut">
                        {loading ? "Loading users..." : "No users returned from backend."}
                      </td>
                    </tr>
                  ) : usersList
                    .filter((u) => {
                      const q = userSearch.toLowerCase().trim();
                      if (!q) return true;
                      return (
                        (u.name || "").toLowerCase().includes(q) ||
                        u.email.toLowerCase().includes(q) ||
                        (u.accountNumber || "").toLowerCase().includes(q) ||
                        u.id.toLowerCase().includes(q)
                      );
                    })
                    .map((user) => (
                      <tr key={user.id} className="hover:bg-white/[0.02]">
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-fg">{user.name || "—"}</div>
                          <div className="font-mono text-[10px] text-mut">{user.email}</div>
                        </td>
                        <td className="py-2.5 px-3 font-mono">
                          <div className="font-semibold text-accent">{user.accountNumber || getDeterministicAccountNumber(user.email)}</div>
                          <div className="text-[10px] text-mut2">{user.id}</div>
                        </td>
                        <td className="py-2.5 px-3">
                          <Badge tone={user.role === "admin" ? "accent" : "neutral"}>
                            {user.role}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-accent font-semibold">
                          {formatINR(user.balancePaise ?? 0)}
                        </td>
                        <td className="py-2.5 px-3 text-mut uppercase">{user.plan || "free"}</td>
                        <td className="py-2.5 px-3">
                          <Badge tone={user.status === "active" ? "good" : "bad"}>
                            {user.status}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <Button
                            size="sm"
                            disabled={!isAdmin}
                            title={isAdmin ? "Adjust wallet credits" : "Admin role required"}
                            onClick={() => setSelectedUser(user)}
                            className="text-xs"
                          >
                            Adjust Credits
                          </Button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Credit Adjustment Modal */}
          {selectedUser && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-scrim backdrop-blur-xs p-4">
              <div className="w-full max-w-md rounded-2xl border border-line bg-panel p-6 shadow-2xl space-y-4">
                <div className="flex items-center gap-2 text-accent">
                  <Wallet className="size-5" />
                  <h2 className="text-base font-semibold text-fg">Adjust User Credits &amp; Diagnostics</h2>
                </div>
                <div className="rounded-lg border border-line bg-panel2/60 p-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between text-mut">
                    <span>Account Number:</span>
                    <strong className="font-mono text-accent font-semibold">{selectedUser.accountNumber}</strong>
                  </div>
                  <div className="flex items-center justify-between text-mut">
                    <span>User UUID:</span>
                    <strong className="font-mono text-fg">{selectedUser.id}</strong>
                  </div>
                  <div className="flex items-center justify-between text-mut">
                    <span>Email:</span>
                    <strong className="text-fg">{selectedUser.email}</strong>
                  </div>
                  <div className="flex items-center justify-between text-mut border-t border-line/60 pt-1">
                    <span>Current Balance:</span>
                    <strong className="text-accent font-mono font-semibold">{formatINR(selectedUser.balancePaise ?? 0)}</strong>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="text-xs text-mut">Adjustment Amount (Paise)</label>
                    <input
                      type="number"
                      min={1}
                      value={creditAdjustmentPaise}
                      onChange={(e) => setCreditAdjustmentPaise(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-line bg-panel2 px-3 py-2 text-xs font-mono text-fg focus:border-accent focus:outline-none"
                    />
                    <div className="mt-1 text-[11px] text-accent">
                      Equivalent: {formatINR(creditAdjustmentPaise)} (~${(creditAdjustmentPaise / 100 / Math.max(1, usdToInrRate)).toFixed(2)} USD)
                    </div>
                  </div>

                  <div>
                    <label className="text-xs text-mut">Audit Reason</label>
                    <input
                      type="text"
                      value={creditReason}
                      onChange={(e) => setCreditReason(e.target.value)}
                      placeholder="e.g. Promotional grant, billing correction..."
                      className="mt-1 w-full rounded-lg border border-line bg-panel2 px-3 py-2 text-xs text-fg focus:border-accent focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    disabled={adjustingCredit}
                    onClick={() => setSelectedUser(null)}
                    className="rounded-lg border border-line px-3.5 py-2 text-xs text-mut hover:text-fg disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <Button
                    disabled={adjustingCredit || !isAdmin}
                    onClick={() => void handleAdjustCredit(selectedUser, false)}
                    className="bg-bad text-white text-xs"
                  >
                    {adjustingCredit ? "Saving..." : "Deduct"}
                  </Button>
                  <Button
                    disabled={adjustingCredit || !isAdmin}
                    onClick={() => void handleAdjustCredit(selectedUser, true)}
                    className="bg-good text-white text-xs"
                  >
                    {adjustingCredit ? "Saving..." : "Add Credits"}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── TAB 4: PRICING ENGINE & GROSS MARGIN CONFIG ── */}
      {activeTab === "pricing" && (
        <div className="space-y-6">
          <Card className="p-5 space-y-4">
            <h2 className="text-sm font-semibold text-fg">Centralized Pricing Engine Parameters (§Phase 2)</h2>
            <p className="text-xs text-mut leading-relaxed">
              Configure global price floors, gross margin multipliers, and currency conversion settings. The system recalculates selling prices using the formula:
              <br />
              <code className="mt-1 inline-block rounded bg-panel2 px-2 py-1 font-mono text-accent">
                Customer Selling Price = (Upstream Cost * (1 + Operational Reserve)) / (1 - Target Gross Margin)
              </code>
            </p>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-line bg-panel2/60 p-4 space-y-2">
                <label className="text-xs font-semibold text-fg flex items-center justify-between">
                  <span>Target Gross Margin (%)</span>
                  <span className="font-mono text-accent">{targetMargin}%</span>
                </label>
                <input
                  type="range"
                  min="10"
                  max="80"
                  step="5"
                  value={targetMargin}
                  onChange={(e) => setTargetMargin(Number(e.target.value))}
                  className="w-full accent-accent cursor-pointer"
                />
                <p className="text-[11px] text-mut">Default: 30%. Configurable target margin across catalogue.</p>
              </div>

              <div className="rounded-xl border border-line bg-panel2/60 p-4 space-y-2">
                <label className="text-xs font-semibold text-fg flex items-center justify-between">
                  <span>Operational Reserve (%)</span>
                  <span className="font-mono text-accent">{operationalReserve}%</span>
                </label>
                <input
                  type="range"
                  min="0"
                  max="30"
                  step="5"
                  value={operationalReserve}
                  onChange={(e) => setOperationalReserve(Number(e.target.value))}
                  className="w-full accent-accent cursor-pointer"
                />
                <p className="text-[11px] text-mut">Default: 10% (1.10 multiplier). Buffers network retry and token variance.</p>
              </div>

              <div className="rounded-xl border border-line bg-panel2/60 p-4 space-y-2">
                <label className="text-xs font-semibold text-fg flex items-center justify-between">
                  <span>USD to INR Exchange Policy</span>
                  <span className="font-mono text-accent">₹{usdToInrRate} / $1.00</span>
                </label>
                <input
                  type="number"
                  value={usdToInrRate}
                  onChange={(e) => setUsdToInrRate(Number(e.target.value))}
                  className="w-full rounded-lg border border-line bg-panel px-3 py-1.5 text-xs font-mono text-fg focus:border-accent focus:outline-none"
                />
                <p className="text-[11px] text-mut">Live INR display &amp; settlement conversion rate synced with billing config.</p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <Button
                disabled={savingPricing || !isAdmin}
                onClick={async () => {
                  setSavingPricing(true);
                  try {
                    await Promise.all([
                      api("/admin/pricing/bulk-update", {
                        method: "POST",
                        body: {
                          operationalReserve: operationalReserve / 100,
                          targetGrossMargin: targetMargin / 100,
                          reason: "Admin console global pricing engine update",
                        },
                      }),
                      api("/admin/billing/config", {
                        method: "PUT",
                        body: { usdToInrRate },
                      }),
                    ]);
                    setBillingCfg((p) => ({ ...p, usdToInrRate }));
                    toast.push("Saved pricing engine parameters and USD/INR rate.", "success");
                  } catch (e) {
                    toast.push(e instanceof ApiError ? e.message : "Failed to save pricing engine settings.", "error");
                  } finally {
                    setSavingPricing(false);
                  }
                }}
              >
                {savingPricing ? "Saving..." : "Save Pricing Engine Settings"}
              </Button>
              <Button variant="outline" onClick={exportPricingCsv} className="gap-1.5 text-xs">
                <Download className="size-3.5" /> Export Pricing CSV
              </Button>
            </div>
          </Card>

          {/* Initial Retail Suggested Price Floors */}
          <Card className="p-5">
            <h2 className="text-sm font-semibold text-fg">Suggested Retail Price Tiers (Floor References)</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-line text-[11px] uppercase tracking-wide text-mut2">
                  <tr>
                    <th className="py-2 px-3">Tier Category</th>
                    <th className="py-2 px-3 font-mono">Input USD / 1M</th>
                    <th className="py-2 px-3 font-mono">Output USD / 1M</th>
                    <th className="py-2 px-3 font-mono">Input INR / 1M</th>
                    <th className="py-2 px-3 font-mono">Output INR / 1M</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60">
                  {[
                    { cat: "Budget / Fast", inUsd: 0.25, outUsd: 0.80 },
                    { cat: "Standard", inUsd: 0.60, outUsd: 2.40 },
                    { cat: "Advanced", inUsd: 1.20, outUsd: 4.80 },
                    { cat: "Premium", inUsd: 2.50, outUsd: 10.00 },
                    { cat: "Flagship", inUsd: 5.00, outUsd: 20.00 },
                    { cat: "Coding", inUsd: 1.50, outUsd: 6.00 },
                    { cat: "Reasoning", inUsd: 2.00, outUsd: 8.00 },
                  ].map((tier) => (
                    <tr key={tier.cat} className="hover:bg-white/[0.02]">
                      <td className="py-2 px-3 font-medium text-fg">{tier.cat}</td>
                      <td className="py-2 px-3 font-mono text-mut">${tier.inUsd.toFixed(2)}</td>
                      <td className="py-2 px-3 font-mono text-mut">${tier.outUsd.toFixed(2)}</td>
                      <td className="py-2 px-3 font-mono text-accent">₹{(tier.inUsd * usdToInrRate).toFixed(2)}</td>
                      <td className="py-2 px-3 font-mono text-accent">₹{(tier.outUsd * usdToInrRate).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* ── TAB 5: FREE MODELS & AI TEXT COMBO SCOPE OVERVIEW ── */}
      {activeTab === "promotions" && (
        <div className="space-y-6">
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-accent">
                <Sparkles className="size-5" />
                <h2 className="text-sm font-semibold text-fg">Active Free Allowance &amp; ₹199 AI Text Combo Models</h2>
              </div>
              <Badge tone="good">Live Enforced</Badge>
            </div>

            <p className="text-xs text-mut leading-relaxed">
              The Free Plan provides <strong className="text-fg">{billingCfg.dailyFreeTokensPerModel.toLocaleString()} tokens/day</strong> (resetting in <strong className="text-fg">{billingCfg.dailyQuotaTimezone}</strong>), and the{" "}
              <strong className="text-fg">AI Text Combo (₹{Math.round(billingCfg.textComboPricePaise / 100)}/mo)</strong> bundles a{" "}
              <strong className="text-fg">₹{Math.round(billingCfg.textComboAllowancePaise / 100)} metered allowance</strong> across 4 verified tool-capable models.
            </p>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-line bg-panel p-4">
                <h3 className="text-xs font-semibold text-fg">Daily Free Models</h3>
                <div className="mt-3 space-y-2">
                  {billingCfg.dailyFreeEligibleModels.split(",").map((s) => s.trim()).filter(Boolean).map((slug, idx) => (
                    <div key={slug} className="rounded-lg border border-good/30 bg-good/5 p-3 flex items-center justify-between">
                      <div>
                        <div className="text-xs font-semibold text-fg">Free Model #{idx + 1}</div>
                        <div className="font-mono text-[11px] text-accent">{slug}</div>
                      </div>
                      <Badge tone="free">1M / Day Free</Badge>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-line bg-panel p-4">
                <h3 className="text-xs font-semibold text-fg">AI Text Combo Models ({billingCfg.textComboEligibleModels.split(",").filter(Boolean).length})</h3>
                <div className="mt-3 space-y-2">
                  {billingCfg.textComboEligibleModels.split(",").map((s) => s.trim()).filter(Boolean).map((slug, idx) => (
                    <div key={slug} className="rounded-lg border border-accent/30 bg-accent/5 p-3 flex items-center justify-between">
                      <div>
                        <div className="text-xs font-semibold text-fg">Combo Slot #{idx + 1}</div>
                        <div className="font-mono text-[11px] text-accent">{slug}</div>
                      </div>
                      <Badge tone="accent">Tool-Capable</Badge>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Card>
        </div>
      )}
      {activeTab === "diagnostics" && (
        <div className="space-y-6">
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-fg">Wallet Top-Up Rules, Combo Plan &amp; Free Tier Config</h2>
              <Badge tone="accent">Live Backend Settings</Badge>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="text-xs font-medium text-mut">Free Models (2 CSV slugs)</label>
                <Input
                  value={billingCfg.dailyFreeEligibleModels}
                  onChange={(e) => setBillingCfg((p) => ({ ...p, dailyFreeEligibleModels: e.target.value }))}
                  className="mt-1 font-mono text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-mut">AI Text Combo Models (CSV)</label>
                <Input
                  value={billingCfg.textComboEligibleModels}
                  onChange={(e) => setBillingCfg((p) => ({ ...p, textComboEligibleModels: e.target.value }))}
                  className="mt-1 font-mono text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-mut">Daily Free Allowance (Tokens)</label>
                <Input
                  type="number"
                  value={billingCfg.dailyFreeTokensPerModel}
                  onChange={(e) => setBillingCfg((p) => ({ ...p, dailyFreeTokensPerModel: Number(e.target.value) }))}
                  className="mt-1 font-mono text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-mut">Wallet Min Top-Up (Paise, ₹1 = 100)</label>
                <Input
                  type="number"
                  value={billingCfg.walletMinTopupPaise}
                  onChange={(e) => setBillingCfg((p) => ({ ...p, walletMinTopupPaise: Number(e.target.value) }))}
                  className="mt-1 font-mono text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-mut">Wallet Tax % / Gateway Fee %</label>
                <div className="mt-1 flex gap-2">
                  <Input
                    type="number"
                    step="0.1"
                    value={billingCfg.walletTaxPercent}
                    onChange={(e) => setBillingCfg((p) => ({ ...p, walletTaxPercent: Number(e.target.value) }))}
                    className="font-mono text-xs"
                  />
                  <Input
                    type="number"
                    step="0.1"
                    value={billingCfg.gatewayFeePercent}
                    onChange={(e) => setBillingCfg((p) => ({ ...p, gatewayFeePercent: Number(e.target.value) }))}
                    className="font-mono text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-medium text-mut">USD → INR Policy Rate</label>
                <Input
                  type="number"
                  step="0.5"
                  value={billingCfg.usdToInrRate}
                  onChange={(e) => setBillingCfg((p) => ({ ...p, usdToInrRate: Number(e.target.value) }))}
                  className="mt-1 font-mono text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-mut">AI Text Combo Price (Paise, ₹199 = 19900)</label>
                <Input
                  type="number"
                  value={billingCfg.textComboPricePaise}
                  onChange={(e) => setBillingCfg((p) => ({ ...p, textComboPricePaise: Number(e.target.value) }))}
                  className="mt-1 font-mono text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-mut">AI Text Combo Allowance (Paise, ₹100 = 10000)</label>
                <Input
                  type="number"
                  value={billingCfg.textComboAllowancePaise}
                  onChange={(e) => setBillingCfg((p) => ({ ...p, textComboAllowancePaise: Number(e.target.value) }))}
                  className="mt-1 font-mono text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-mut">Fair-Use RPM / Concurrency</label>
                <div className="mt-1 flex gap-2">
                  <Input
                    type="number"
                    value={billingCfg.proFairUseRpm}
                    onChange={(e) => setBillingCfg((p) => ({ ...p, proFairUseRpm: Number(e.target.value) }))}
                    className="font-mono text-xs"
                  />
                  <Input
                    type="number"
                    value={billingCfg.proFairUseConcurrency}
                    onChange={(e) => setBillingCfg((p) => ({ ...p, proFairUseConcurrency: Number(e.target.value) }))}
                    className="font-mono text-xs"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end">
              <Button
                disabled={savingBillingCfg || !isAdmin}
                onClick={async () => {
                  setSavingBillingCfg(true);
                  try {
                    const freeModels = billingCfg.dailyFreeEligibleModels.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 2);
                    const comboModels = billingCfg.textComboEligibleModels.split(",").map((s) => s.trim()).filter(Boolean);
                    await api("/admin/billing/config", {
                      method: "PUT",
                      body: {
                        dailyFreeEligibleModels: freeModels,
                        dailyAllowanceTokens: billingCfg.dailyFreeTokensPerModel,
                        dailyQuotaTimezone: billingCfg.dailyQuotaTimezone,
                        walletMinTopupPaise: billingCfg.walletMinTopupPaise,
                        walletMaxTopupPaise: billingCfg.walletMaxTopupPaise,
                        walletTaxPercent: billingCfg.walletTaxPercent,
                        gatewayFeePercent: billingCfg.gatewayFeePercent,
                        usdToInrRate: billingCfg.usdToInrRate,
                        textComboPricePaise: billingCfg.textComboPricePaise,
                        textComboAllowancePaise: billingCfg.textComboAllowancePaise,
                        textComboEligibleModels: comboModels,
                        proFairUseRpm: billingCfg.proFairUseRpm,
                        proFairUseConcurrency: billingCfg.proFairUseConcurrency,
                        proFairUseDailySoftTokens: billingCfg.proFairUseDailySoftTokens,
                      },
                    });
                    toast.push("Wallet, quota & AI Text Combo configuration saved.", "success");
                  } catch {
                    toast.push("Failed to save configuration.", "error");
                  } finally {
                    setSavingBillingCfg(false);
                  }
                }}
              >
                {savingBillingCfg ? "Saving..." : "Save Billing Configuration"}
              </Button>
            </div>
          </Card>

          {/* Database-Driven Plan & Version Editor */}
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-fg">Plans &amp; Versioned Pricing Ledger ({adminPlans.length})</h2>
              <Badge tone="neutral">Price changes create immutable versions</Badge>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-line font-mono text-mut2">
                    <th className="py-2 pr-3">Plan</th>
                    <th className="py-2 pr-3">Price (₹)</th>
                    <th className="py-2 pr-3">Allowance (₹)</th>
                    <th className="py-2 pr-3">Version</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line font-mono">
                  {adminPlans.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2 pr-3 text-fg">{p.name} ({p.slug})</td>
                      <td className="py-2 pr-3 text-fg">{formatINR(p.pricePaise)}</td>
                      <td className="py-2 pr-3 text-accent">{formatINR(p.monthlyAllowancePaise)}</td>
                      <td className="py-2 pr-3 text-mut">v{p.version}</td>
                      <td className="py-2 pr-3">
                        <Badge tone={p.active ? "good" : "neutral"}>{p.active ? "active" : "archived"}</Badge>
                      </td>
                      <td className="py-2 text-right space-x-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={!isAdmin}
                          onClick={async () => {
                            const nextActive = !p.active;
                            try {
                              await api(`/admin/plans/${p.id}`, {
                                method: "PATCH",
                                body: { active: nextActive, changeReason: `Toggled active -> ${nextActive}` },
                              });
                              setAdminPlans((prev) => prev.map((x) => (x.id === p.id ? { ...x, active: nextActive } : x)));
                              toast.push(`Plan ${p.slug} marked ${nextActive ? "active" : "inactive"}.`, "success");
                            } catch {
                              toast.push("Failed to update plan.", "error");
                            }
                          }}
                        >
                          {p.active ? "Disable" : "Enable"}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Coupons Manager */}
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-fg">Coupons &amp; Promotional Credits ({adminCoupons.length})</h2>
              <Badge tone="accent">Wallet &amp; Subscriptions</Badge>
            </div>
            <div className="flex flex-wrap gap-2 items-end">
              <div>
                <label className="text-[11px] text-mut">Code</label>
                <Input value={newCouponCode} onChange={(e) => setNewCouponCode(e.target.value.toUpperCase())} placeholder="LAUNCH20" className="mt-1 w-36 font-mono text-xs uppercase" />
              </div>
              <div>
                <label className="text-[11px] text-mut">Type</label>
                <select value={newCouponType} onChange={(e) => setNewCouponType(e.target.value as "percent" | "fixed_paise" | "bonus_paise")} className="mt-1 h-9 rounded-lg border border-line2 bg-panel2 px-2.5 text-xs text-fg">
                  <option value="percent">% Discount</option>
                  <option value="fixed_paise">Fixed Paise Off</option>
                  <option value="bonus_paise">Bonus Paise Credit</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] text-mut">Value ({newCouponType === "percent" ? "%" : "paise"})</label>
                <Input type="number" min={1} value={newCouponVal} onChange={(e) => setNewCouponVal(Number(e.target.value))} className="mt-1 w-28 font-mono text-xs" />
              </div>
              <Button
                size="sm"
                loading={creatingCoupon}
                disabled={!isAdmin}
                onClick={async () => {
                  if (!newCouponCode.trim()) return;
                  setCreatingCoupon(true);
                  try {
                    const res = await api<{ coupon: typeof adminCoupons[0] }>("/admin/coupons", {
                      method: "POST",
                      body: { code: newCouponCode.trim(), discountType: newCouponType, discountValue: newCouponVal },
                    });
                    setAdminCoupons((prev) => [res.coupon, ...prev]);
                    setNewCouponCode("");
                    toast.push(`Coupon ${res.coupon.code} created.`, "success");
                  } catch (e) {
                    toast.push(e instanceof ApiError ? e.message : "Failed to create coupon.", "error");
                  } finally {
                    setCreatingCoupon(false);
                  }
                }}
              >
                Create Coupon
              </Button>
            </div>
            {adminCoupons.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead>
                    <tr className="border-b border-line text-mut2">
                      <th className="py-2 pr-3">Code</th>
                      <th className="py-2 pr-3">Type / Value</th>
                      <th className="py-2 pr-3">Uses</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {adminCoupons.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2 pr-3 text-fg font-semibold">{c.code}</td>
                        <td className="py-2 pr-3 text-accent">{c.discountType} · {c.discountValue}</td>
                        <td className="py-2 pr-3 text-mut">{c.usedCount}</td>
                        <td className="py-2">
                          <Badge tone={c.active ? "good" : "neutral"}>{c.active ? "active" : "disabled"}</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {catalogModels.length > 0 && (
            <Card className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-fg">Upstream Provider Routing &amp; Public Model Identifier</h2>
                <Badge tone="neutral">Admin Routing</Badge>
              </div>
              <div className="grid gap-4 sm:grid-cols-4">
                <div>
                  <label className="text-xs font-medium text-mut">Catalog Model</label>
                  <select
                    value={editRouteModelId}
                    onChange={(e) => {
                      const next = catalogModels.find((m) => m.id === e.target.value);
                      setEditRouteModelId(e.target.value);
                      if (next) {
                        setEditRoutePublicSlug(next.slug);
                        setEditRouteProviderSlug(next.providers[0]?.providerSlug || "prorouter-gateway");
                        setEditRouteUpstreamId(next.providers[0]?.providerModelId || next.slug);
                      }
                    }}
                    className="mt-1 w-full rounded-lg border border-line bg-panel2 px-3 py-2 text-xs text-fg"
                  >
                    {catalogModels.map((m) => (
                      <option key={m.id} value={m.id}>{m.name} ({m.slug})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-mut">Public Model Identifier</label>
                  <Input value={editRoutePublicSlug} onChange={(e) => setEditRoutePublicSlug(e.target.value)} className="mt-1 font-mono text-xs" />
                </div>
                <div>
                  <label className="text-xs font-medium text-mut">Upstream Provider Slug</label>
                  <Input value={editRouteProviderSlug} onChange={(e) => setEditRouteProviderSlug(e.target.value)} className="mt-1 font-mono text-xs" />
                </div>
                <div>
                  <label className="text-xs font-medium text-mut">Upstream Provider Model ID</label>
                  <Input value={editRouteUpstreamId} onChange={(e) => setEditRouteUpstreamId(e.target.value)} className="mt-1 font-mono text-xs" />
                </div>
              </div>
              <div className="flex justify-end">
                <Button
                  size="sm"
                  disabled={savingRoute || !editRouteModelId || !isAdmin}
                  onClick={async () => {
                    setSavingRoute(true);
                    try {
                      await api(`/admin/models/${editRouteModelId}/providers`, {
                        method: "PUT",
                        body: {
                          publicSlug: editRoutePublicSlug,
                          links: [{ providerSlug: editRouteProviderSlug, providerModelId: editRouteUpstreamId, priority: 1, status: "active" }],
                        },
                      });
                      toast.push("Model identifier and upstream provider route updated.", "success");
                    } catch (err) {
                      toast.push(err instanceof ApiError ? err.message : "Failed to update route.", "error");
                    } finally {
                      setSavingRoute(false);
                    }
                  }}
                >
                  {savingRoute ? "Updating..." : "Update Routing Mapping"}
                </Button>
              </div>
            </Card>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-fg">Active &amp; Recent 15-Day Passes</h2>
                <span className="font-mono text-xs text-mut">{billingOverview.subscriptions.length}</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-line font-mono text-mut2">
                      <th className="py-2 pr-3">User</th>
                      <th className="py-2 pr-3">Plan</th>
                      <th className="py-2 pr-3">Expires</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line font-mono">
                    {billingOverview.subscriptions.length === 0 ? (
                      <tr><td colSpan={4} className="py-6 text-center text-mut">No pass subscriptions yet.</td></tr>
                    ) : billingOverview.subscriptions.slice(0, 15).map((s) => (
                      <tr key={s.id}>
                        <td className="py-2 pr-3 text-fg">{s.email}</td>
                        <td className="py-2 pr-3 text-mut">{s.planName}</td>
                        <td className="py-2 pr-3 text-mut">{s.expiresAt ? new Date(s.expiresAt).toLocaleDateString("en-IN") : "-"}</td>
                        <td className="py-2"><Badge tone={s.status === "active" ? "good" : "neutral"}>{s.status}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-fg">Payments &amp; Failures Log</h2>
                <span className="font-mono text-xs text-mut">{billingOverview.payments.length}</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-line font-mono text-mut2">
                      <th className="py-2 pr-3">Invoice</th>
                      <th className="py-2 pr-3">User</th>
                      <th className="py-2 pr-3">Amount</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line font-mono">
                    {billingOverview.payments.length === 0 ? (
                      <tr><td colSpan={4} className="py-6 text-center text-mut">No payments recorded yet.</td></tr>
                    ) : billingOverview.payments.slice(0, 15).map((p) => (
                      <tr key={p.id}>
                        <td className="py-2 pr-3 text-fg">{p.invoice}</td>
                        <td className="py-2 pr-3 text-mut">{p.email}</td>
                        <td className="py-2 pr-3 text-fg tabular-nums">
                          {p.metadata?.currency === "USD" ? `$${(p.amountPaise / 100).toFixed(2)}` : formatINR(p.amountPaise)}
                        </td>
                        <td className="py-2 flex items-center gap-2">
                          <Badge tone={p.status === "captured" ? "good" : p.status === "failed" || p.status === "refunded" ? "bad" : "neutral"}>{p.status}</Badge>
                          {p.status === "captured" && (
                            <button
                              type="button"
                              disabled={!isAdmin || refundingPaymentId === p.id}
                              onClick={async () => {
                                setRefundingPaymentId(p.id);
                                try {
                                  await api(`/admin/payments/${p.id}/refund`, {
                                    method: "POST",
                                    body: { reason: "Admin console refund" },
                                  });
                                  setBillingOverview((prev) => ({
                                    ...prev,
                                    payments: prev.payments.map((x) => (x.id === p.id ? { ...x, status: "refunded" } : x)),
                                  }));
                                  toast.push(`Refund recorded for ${p.invoice}.`, "success");
                                } catch (e) {
                                  toast.push(e instanceof ApiError ? e.message : "Refund failed.", "error");
                                } finally {
                                  setRefundingPaymentId(null);
                                }
                              }}
                              className="cursor-pointer rounded border border-bad/40 px-1.5 py-0.5 text-[10px] text-bad hover:bg-bad/10 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              {refundingPaymentId === p.id ? "Refunding..." : "Refund"}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>

          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-fg">Recent Request Diagnostics</h2>
              <span className="text-xs font-mono text-mut">{diagRows.length} recent traces</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-line text-mut2 font-mono">
                    <th className="py-2 pr-3">Request ID</th>
                    <th className="py-2 pr-3">Model / Provider</th>
                    <th className="py-2 pr-3">Tokens (In/Out/Cache)</th>
                    <th className="py-2 pr-3">Tools / Retries</th>
                    <th className="py-2 pr-3">Latency / TTFT</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line font-mono">
                  {diagRows.length === 0 ? (
                    <tr><td colSpan={6} className="py-6 text-center text-mut">No diagnostic request traces recorded yet.</td></tr>
                  ) : diagRows.map((d) => (
                    <tr key={d.requestId}>
                      <td className="py-2 pr-3 text-fg">{d.requestId.slice(0, 14)}</td>
                      <td className="py-2 pr-3 text-mut">{d.requestedModel || d.resolvedModel} → {d.resolvedProvider || "-"}</td>
                      <td className="py-2 pr-3 text-fg tabular-nums">{d.inputTokens}/{d.outputTokens}/{d.cachedTokens}</td>
                      <td className="py-2 pr-3 text-mut tabular-nums">{d.toolCount}t / {d.retryCount}r {d.fairUseFlagged ? "⚠" : ""}</td>
                      <td className="py-2 pr-3 text-mut tabular-nums">{d.latencyMs ?? "-"}ms / {d.ttftMs ?? "-"}ms</td>
                      <td className="py-2">
                        <Badge tone={d.status === "success" ? "good" : "bad"}>{d.errorCode || d.status}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

