import { DEFAULT_USD_TO_INR_RATE } from "./pricing-engine";

const API_BASE = (process.env.API_BASE_URL || "http://127.0.0.1:4000")
  .replace(/\/v1\/?$/i, "")
  .replace(/\/+$/, "");

/**
 * Server-side fetch for public pages. Returns null instead of throwing so a
 * cold or unreachable API degrades to fallback data rather than a 500 page.
 */
export async function fetchJson<T>(path: string): Promise<T | null> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(`${API_BASE}${path}`, {
      cache: "no-store",
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export interface ModelSummary {
  id: string;
  slug: string;
  name: string;
  category?: string;
  categoryLabel?: string;
  description: string;
  providerName: string;
  providerSlug: string;
  type: string;
  status: string;
  isFree: boolean;
  pricing: { inputPerMillion: number; outputPerMillion: number; cachedInputPerMillion?: number; currency: string };
  capabilities: {
    modalities: string[];
    streaming: boolean;
    toolCalls: boolean;
    structuredOutputs: boolean;
    reasoning: boolean;
    vision: boolean;
    imageGeneration: boolean;
    audio: boolean;
    jsonMode: boolean;
  };
  contextWindow: number;
  maxOutputTokens: number;
  rank: number;
  popularity: number;
  rating: number;
  latencyMs: number | null;
  available: boolean;
  canonicalModelId?: string;
  pricingStatus?: string;
  customerPricingUsd?: {
    inputPerMillion: number;
    outputPerMillion: number;
    cachedInputPerMillion?: number;
  };
  upstreamCostUsd?: {
    inputPerMillion: number;
    outputPerMillion: number;
    cachedInputPerMillion?: number;
  };
  benchmarks?: Array<{ name: string; score: number; source?: string; evaluationDate?: string }>;
}

export interface PlanSummary {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  pricePaise: number;
  priceFormatted: string;
  priceUsdCents?: number;
  currency: string;
  period: string;
  durationDays?: number;
  monthlyAllowancePaise?: number;
  monthlyAllowanceFormatted?: string | null;
  monthlyTokenLimit?: number | null;
  isCustom?: boolean;
  billingMode?: string;
  version?: number;
  isRecurring?: boolean;
  freeRpm: number;
  freeRph: number;
  freeRpd: number;
  concurrency: number;
  queuePriority: number;
  eligibleModels?: string[];
  eligibleModelDetails?: PlanModelDetail[];
  fairUsePolicy?: Record<string, unknown>;
  features: string[];
  sortOrder: number;
}

export interface ProviderSummary {
  id: string;
  slug: string;
  name: string;
  region: string;
  status: string;
  modelCount: number;
  verifiedCostCount?: number;
  uptimePercent: number | null;
  avgLatencyMs: number | null;
  priority: number;
  supportedCapabilities: string[];
  retentionPolicy: string;
  description: string;
}

export type ProvidersApiResponse = ProviderSummary[] | { providers?: ProviderSummary[]; items?: ProviderSummary[] };

export function unwrapProviders(res: ProvidersApiResponse | null | undefined): ProviderSummary[] {
  const raw = Array.isArray(res)
    ? res
    : Array.isArray(res?.providers)
      ? res.providers
      : Array.isArray(res?.items)
        ? res.items
        : [];
  return raw.map((p, idx) => ({
    id: p.id || `prov-${p.slug || idx}`,
    slug: p.slug,
    name: p.name || p.slug,
    region: p.region || "global",
    status: p.status || "active",
    modelCount: Number(p.modelCount ?? 0),
    verifiedCostCount: p.verifiedCostCount,
    uptimePercent: p.uptimePercent ?? null,
    avgLatencyMs: p.avgLatencyMs ?? null,
    priority: Number(p.priority ?? (idx + 1) * 10),
    supportedCapabilities: Array.isArray(p.supportedCapabilities) ? p.supportedCapabilities : [],
    retentionPolicy: p.retentionPolicy || "zero_retention",
    description: p.description || "",
  }));
}

export interface StatusResponse {
  services: Array<{ name: string; operational: boolean; status: string }>;
  providers: Array<{ slug: string; name: string; status: string; lastChecked: string | null; latencyMs: number | null; message: string | null }>;
  queue: Array<{ modelKey: string; running: number; waiting: number }>;
  incidents: Array<{ id: string; service: string; severity: string; status: string; title: string; body: string | null; startedAt: string; resolvedAt: string | null }>;
}

export function formatPerMillion(paise: number): string {
  return `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export interface DualPricing {
  inrInput: string;
  inrOutput: string;
  usdInput: string;
  usdOutput: string;
  inrPerMillion: string;
  usdPerMillion: string;
  discountBadge: string;
  savingsNote: string;
}

export function formatDualPricing(
  inputPaise: number,
  outputPaise: number,
  isFree?: boolean,
  usdToInrRate = DEFAULT_USD_TO_INR_RATE,
): DualPricing {
  if (isFree || (inputPaise === 0 && outputPaise === 0)) {
    return {
      inrInput: "₹0",
      inrOutput: "₹0",
      usdInput: "$0",
      usdOutput: "$0",
      inrPerMillion: "₹0 (Free tier)",
      usdPerMillion: "$0 (Free tier)",
      discountBadge: "100% Free Tier",
      savingsNote: "No balance deducted",
    };
  }

  const rate = Number.isFinite(usdToInrRate) && usdToInrRate > 0 ? usdToInrRate : DEFAULT_USD_TO_INR_RATE;
  const inrIn = inputPaise / 100;
  const inrOut = outputPaise / 100;
  const usdIn = inrIn / rate;
  const usdOut = inrOut / rate;

  return {
    inrInput: `₹${inrIn.toFixed(2)}`,
    inrOutput: `₹${inrOut.toFixed(2)}`,
    usdInput: `$${usdIn.toFixed(4)}`,
    usdOutput: `$${usdOut.toFixed(4)}`,
    inrPerMillion: `₹${inrIn.toFixed(2)} / ₹${inrOut.toFixed(2)}`,
    usdPerMillion: `$${usdIn.toFixed(4)} / $${usdOut.toFixed(4)}`,
    discountBadge: `₹${rate.toFixed(2)} / $1 INR Billing`,
    savingsNote: "Pay directly in INR via UPI & cards with zero FX card markup",
  };
}


export function compactNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n % 1_000_000 === 0 ? 0 : 1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n % 1_000 === 0 ? 0 : 1)}K`;
  return String(n);
}

// ── Default Built-in Plans ───────────────────────────────────────────────────

export interface PackageSummary {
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

export const DEFAULT_PACKAGES_INR: PackageSummary[] = [
  {
    id: "pkg-starter-100",
    slug: "starter-100",
    name: "Starter Pack",
    pricePaise: 10000,
    priceFormatted: "₹100",
    bonusPaise: 0,
    totalPaise: 10000,
    totalFormatted: "₹100",
    currency: "INR",
  },
  {
    id: "pkg-pro-500",
    slug: "pro-500",
    name: "Pro Pack",
    pricePaise: 50000,
    priceFormatted: "₹500",
    bonusPaise: 5000,
    totalPaise: 55000,
    totalFormatted: "₹550",
    currency: "INR",
  },
  {
    id: "pkg-scale-1000",
    slug: "scale-1000",
    name: "Scale Pack",
    pricePaise: 100000,
    priceFormatted: "₹1,000",
    bonusPaise: 20000,
    totalPaise: 120000,
    totalFormatted: "₹1,200",
    currency: "INR",
  },
  {
    id: "pkg-power-2500",
    slug: "power-2500",
    name: "Power Pack",
    pricePaise: 250000,
    priceFormatted: "₹2,500",
    bonusPaise: 65000,
    totalPaise: 315000,
    totalFormatted: "₹3,150",
    currency: "INR",
  },
];

export const DEFAULT_PACKAGES_USD: PackageSummary[] = [
  {
    id: "pkg-starter-usd-5",
    slug: "starter-usd-5",
    name: "Starter Pack",
    pricePaise: 500,
    priceFormatted: "$5.00",
    bonusPaise: 0,
    totalPaise: 500,
    totalFormatted: "$5.00",
    currency: "USD",
  },
  {
    id: "pkg-pro-usd-10",
    slug: "pro-usd-10",
    name: "Pro Pack",
    pricePaise: 1000,
    priceFormatted: "$10.00",
    bonusPaise: 150,
    totalPaise: 1150,
    totalFormatted: "$11.50",
    currency: "USD",
  },
  {
    id: "pkg-scale-usd-25",
    slug: "scale-usd-25",
    name: "Scale Pack",
    pricePaise: 2500,
    priceFormatted: "$25.00",
    bonusPaise: 500,
    totalPaise: 3000,
    totalFormatted: "$30.00",
    currency: "USD",
  },
  {
    id: "pkg-power-usd-50",
    slug: "power-usd-50",
    name: "Power Pack",
    pricePaise: 5000,
    priceFormatted: "$50.00",
    bonusPaise: 1500,
    totalPaise: 6500,
    totalFormatted: "$65.00",
    currency: "USD",
  },
  {
    id: "pkg-builder-usd",
    slug: "builder-usd",
    name: "Builder",
    pricePaise: 1200,
    priceFormatted: "$12.00",
    bonusPaise: 100,
    totalPaise: 1300,
    totalFormatted: "$13.00",
    currency: "USD",
  },
  {
    id: "pkg-pro-usd",
    slug: "pro-usd",
    name: "Pro Plus",
    pricePaise: 2900,
    priceFormatted: "$29.00",
    bonusPaise: 300,
    totalPaise: 3200,
    totalFormatted: "$32.00",
    currency: "USD",
  },
];

export const DEFAULT_PACKAGES = DEFAULT_PACKAGES_INR;

export interface PlanModelDetail {
  slug: string;
  name: string;
  status: string;
}

export interface PlansConfigSummary {
  dailyAllowanceTokens: number;
  dailyQuotaTimezone: string;
  freeEligibleModels: string[];
  freeEligibleModelDetails: PlanModelDetail[];
  textComboAllowancePaise?: number;
  textComboModels?: string[];
  textComboModelDetails?: PlanModelDetail[];
  textCombo4AllowancePaise?: number;
  textCombo4Models?: string[];
  textCombo4ModelDetails?: PlanModelDetail[];
  textCombo10AllowancePaise?: number;
  textCombo10Models?: string[];
  textCombo10ModelDetails?: PlanModelDetail[];
  usdToInrRate?: number;
  passPricePaise?: number;
  passPriceUsdCents?: number;
  passDurationDays?: number;
  passEligibleModels?: string[];
  passEligibleModelDetails?: PlanModelDetail[];
  fairUsePolicy?: {
    rpmLimit: number;
    concurrencyLimit: number;
    dailySoftTokenCap: number;
    maxContextTokens?: number;
    maxOutputTokens?: number;
    policySummary: string;
  };
}

export interface PlansApiResponse {
  config?: PlansConfigSummary;
  items: PlanSummary[];
}

export const DEFAULT_PLANS_USD: PlanSummary[] = [
  {
    id: "plan-free",
    slug: "free",
    name: "Free Developer",
    tagline: "1,000,000 free tokens every day across 2 designated models. No card required.",
    pricePaise: 0,
    priceFormatted: "$0",
    priceUsdCents: 0,
    currency: "USD",
    period: "month",
    durationDays: 30,
    monthlyAllowancePaise: 0,
    billingMode: "daily_free_tokens",
    freeRpm: 10,
    freeRph: 200,
    freeRpd: 2000,
    concurrency: 2,
    queuePriority: 10,
    eligibleModels: ["deepseek-v4.1-flash", "qwen3.8-27b"],
    features: [
      "1,000,000 free tokens per day across 2 designated free models",
      "Unified OpenAI-compatible API access + API key management",
      "Playground access and usage dashboard",
      "Standard rate limits: 10 RPM, 2 concurrent streams",
    ],
    sortOrder: 10,
  },
  {
    id: "plan-text-combo-4",
    slug: "text-combo-4",
    name: "Text Combo 4",
    tagline: "4 verified text models bundled with metered monthly usage allowance.",
    pricePaise: 10000,
    priceFormatted: "$1.13",
    priceUsdCents: 113,
    currency: "USD",
    period: "month",
    durationDays: 30,
    monthlyAllowancePaise: 6000,
    monthlyAllowanceFormatted: "₹60",
    billingMode: "metered_allowance",
    freeRpm: 20,
    freeRph: 400,
    freeRpd: 4000,
    concurrency: 3,
    queuePriority: 5,
    eligibleModels: ["prorouter/atlas-chat", "prorouter/axiom-reasoner", "prorouter/forge-coder", "prorouter/bolt-flash"],
    features: [
      "4 ProRouter models: Atlas Chat, Axiom Reasoner, Forge Coder, Bolt Flash",
      "₹60 metered monthly allowance included",
      "20 RPM · 3 concurrent streams · manual renewal",
      "Strict allowance protection — optional wallet overage only with opt-in",
    ],
    sortOrder: 20,
  },
  {
    id: "plan-text-combo-10",
    slug: "text-combo-10",
    name: "Text Combo 10",
    tagline: "10 verified text & reasoning models bundled for coding agents and production workloads.",
    pricePaise: 30000,
    priceFormatted: "$3.39",
    priceUsdCents: 339,
    currency: "USD",
    period: "month",
    durationDays: 30,
    monthlyAllowancePaise: 20000,
    monthlyAllowanceFormatted: "₹200",
    billingMode: "metered_allowance",
    freeRpm: 40,
    freeRph: 1200,
    freeRpd: 12000,
    concurrency: 6,
    queuePriority: 3,
    eligibleModels: [
      "prorouter/atlas-chat",
      "prorouter/axiom-reasoner",
      "prorouter/forge-coder",
      "prorouter/bolt-flash",
      "prorouter/euclid-math",
      "prorouter/quill-prose",
      "prorouter/beacon-research",
      "prorouter/sentinel-code",
      "prorouter/polyglot",
      "prorouter/sovereign",
    ],
    features: [
      "All 10 verified text, coding, and reasoning models",
      "₹200 metered monthly allowance included",
      "40 RPM & 6 concurrent streams · No forced auto-renewal",
      "Tool calling, streaming SSE, and advanced usage analytics",
    ],
    sortOrder: 30,
  },
  {
    id: "plan-text-combo-4-annual",
    slug: "text-combo-4-annual",
    name: "Text Combo 4 — Annual",
    tagline: "Full year of Text Combo 4, billed once.",
    pricePaise: 99900,
    priceFormatted: "$11.29",
    priceUsdCents: 1129,
    currency: "USD",
    period: "year",
    durationDays: 365,
    monthlyAllowancePaise: 72000,
    monthlyAllowanceFormatted: "₹720",
    billingMode: "metered_allowance",
    freeRpm: 20,
    freeRph: 400,
    freeRpd: 4000,
    concurrency: 3,
    queuePriority: 5,
    eligibleModels: ["deepseek-v4.1-flash", "qwen3.8-27b", "glm-5.3-flash", "gpt-oss-20b"],
    features: [
      "365-day access to all 4 Text Combo 4 models",
      "₹720 annual metered allowance (12× monthly)",
      "20 RPM · 3 concurrent streams · manual renewal",
    ],
    sortOrder: 40,
  },
  {
    id: "plan-text-combo-10-annual",
    slug: "text-combo-10-annual",
    name: "Text Combo 10 — Annual",
    tagline: "Full year of Text Combo 10, billed once.",
    pricePaise: 299900,
    priceFormatted: "$33.89",
    priceUsdCents: 3389,
    currency: "USD",
    period: "year",
    durationDays: 365,
    monthlyAllowancePaise: 240000,
    monthlyAllowanceFormatted: "₹2,400",
    billingMode: "metered_allowance",
    freeRpm: 40,
    freeRph: 1200,
    freeRpd: 12000,
    concurrency: 6,
    queuePriority: 3,
    eligibleModels: [
      "prorouter/atlas-chat",
      "prorouter/axiom-reasoner",
      "prorouter/forge-coder",
      "prorouter/bolt-flash",
      "prorouter/euclid-math",
      "prorouter/quill-prose",
      "prorouter/beacon-research",
      "prorouter/sentinel-code",
      "prorouter/polyglot",
      "prorouter/sovereign",
    ],
    features: [
      "365-day access to all 10 Text Combo 10 models",
      "₹2,400 annual metered allowance (12× monthly)",
      "40 RPM · 6 concurrent streams · manual renewal",
    ],
    sortOrder: 50,
  },
  {
    id: "plan-business",
    slug: "business",
    name: "Business",
    tagline: "Custom enterprise rate limits, invoicing, and dedicated upstream capacity.",
    pricePaise: 0,
    priceFormatted: "Custom",
    priceUsdCents: 0,
    currency: "USD",
    period: "custom",
    durationDays: 30,
    monthlyAllowancePaise: 0,
    isCustom: true,
    billingMode: "enterprise_custom",
    freeRpm: 600,
    freeRph: 20000,
    freeRpd: 250000,
    concurrency: 50,
    queuePriority: 1,
    eligibleModels: ["*"],
    features: [
      "Custom monthly commit & volume token discounts",
      "Dedicated SLA, custom concurrency & private routing policies",
      "GST invoicing, purchase orders & priority support",
    ],
    sortOrder: 60,
  },
];

export const DEFAULT_PLANS: PlanSummary[] = [
  {
    id: "plan-free",
    slug: "free",
    name: "Free Developer",
    tagline: "1,000,000 free tokens every day across 2 designated models. No card required.",
    pricePaise: 0,
    priceFormatted: "₹0",
    priceUsdCents: 0,
    currency: "INR",
    period: "month",
    durationDays: 30,
    monthlyAllowancePaise: 0,
    billingMode: "daily_free_tokens",
    freeRpm: 10,
    freeRph: 200,
    freeRpd: 2000,
    concurrency: 2,
    queuePriority: 10,
    eligibleModels: ["deepseek-v4.1-flash", "qwen3.8-27b"],
    features: [
      "₹0 — no payment method required",
      "1,000,000 free tokens per day across 2 designated free models",
      "Unified OpenAI-compatible API access + API key management",
      "Standard rate limits: 10 RPM, 2 concurrent streams",
      "Resets daily at 00:00 IST",
    ],
    sortOrder: 10,
  },
  {
    id: "plan-text-combo-4",
    slug: "text-combo-4",
    name: "Text Combo 4",
    tagline: "4 verified text models bundled in one ₹100/month plan.",
    pricePaise: 10000,
    priceFormatted: "₹100",
    priceUsdCents: 113,
    currency: "INR",
    period: "month",
    durationDays: 30,
    monthlyAllowancePaise: 6000,
    monthlyAllowanceFormatted: "₹60",
    billingMode: "metered_allowance",
    freeRpm: 20,
    freeRph: 400,
    freeRpd: 4000,
    concurrency: 3,
    queuePriority: 5,
    eligibleModels: ["prorouter/atlas-chat", "prorouter/axiom-reasoner", "prorouter/forge-coder", "prorouter/bolt-flash"],
    features: [
      "4 ProRouter models: Atlas Chat, Axiom Reasoner, Forge Coder, Bolt Flash",
      "₹60 metered monthly allowance included",
      "20 RPM · 3 concurrent streams · manual renewal",
      "Zero silent overage — wallet used only if you opt in",
    ],
    sortOrder: 20,
  },
  {
    id: "plan-text-combo-10",
    slug: "text-combo-10",
    name: "Text Combo 10",
    tagline: "10 verified text & coding models bundled in one ₹300/month plan.",
    pricePaise: 30000,
    priceFormatted: "₹300",
    priceUsdCents: 339,
    currency: "INR",
    period: "month",
    durationDays: 30,
    monthlyAllowancePaise: 20000,
    monthlyAllowanceFormatted: "₹200",
    billingMode: "metered_allowance",
    freeRpm: 40,
    freeRph: 1200,
    freeRpd: 12000,
    concurrency: 6,
    queuePriority: 3,
    eligibleModels: [
      "prorouter/atlas-chat",
      "prorouter/axiom-reasoner",
      "prorouter/forge-coder",
      "prorouter/bolt-flash",
      "prorouter/euclid-math",
      "prorouter/quill-prose",
      "prorouter/beacon-research",
      "prorouter/sentinel-code",
      "prorouter/polyglot",
      "prorouter/sovereign",
    ],
    features: [
      "All 10 verified text, coding, and reasoning models",
      "₹200 metered monthly allowance included",
      "Native coding-agent tool calls, streaming SSE & JSON mode",
      "40 RPM & 6 concurrent streams · Instant Razorpay activation",
    ],
    sortOrder: 30,
  },
  {
    id: "plan-text-combo-4-annual",
    slug: "text-combo-4-annual",
    name: "Text Combo 4 — Annual",
    tagline: "A full year of Text Combo 4, billed once.",
    pricePaise: 99900,
    priceFormatted: "₹999",
    priceUsdCents: 1129,
    currency: "INR",
    period: "year",
    durationDays: 365,
    monthlyAllowancePaise: 72000,
    monthlyAllowanceFormatted: "₹720",
    billingMode: "metered_allowance",
    freeRpm: 20,
    freeRph: 400,
    freeRpd: 4000,
    concurrency: 3,
    queuePriority: 5,
    eligibleModels: ["deepseek-v4.1-flash", "qwen3.8-27b", "glm-5.3-flash", "gpt-oss-20b"],
    features: [
      "₹999/year · billed once for 365 days",
      "Same 4 verified models and limits as Text Combo 4",
      "₹720 annual metered usage allowance (12× monthly)",
      "Manual renewal — no automatic charge",
    ],
    sortOrder: 40,
  },
  {
    id: "plan-text-combo-10-annual",
    slug: "text-combo-10-annual",
    name: "Text Combo 10 — Annual",
    tagline: "A full year of Text Combo 10, billed once.",
    pricePaise: 299900,
    priceFormatted: "₹2,999",
    priceUsdCents: 3389,
    currency: "INR",
    period: "year",
    durationDays: 365,
    monthlyAllowancePaise: 240000,
    monthlyAllowanceFormatted: "₹2,400",
    billingMode: "metered_allowance",
    freeRpm: 40,
    freeRph: 1200,
    freeRpd: 12000,
    concurrency: 6,
    queuePriority: 3,
    eligibleModels: [
      "prorouter/atlas-chat",
      "prorouter/axiom-reasoner",
      "prorouter/forge-coder",
      "prorouter/bolt-flash",
      "prorouter/euclid-math",
      "prorouter/quill-prose",
      "prorouter/beacon-research",
      "prorouter/sentinel-code",
      "prorouter/polyglot",
      "prorouter/sovereign",
    ],
    features: [
      "₹2,999/year · billed once for 365 days",
      "Same 10 verified models and limits as Text Combo 10",
      "₹2,400 annual metered usage allowance (12× monthly)",
      "Manual renewal — no automatic charge",
    ],
    sortOrder: 50,
  },
  {
    id: "plan-business",
    slug: "business",
    name: "Business",
    tagline: "Custom enterprise routing, dedicated throughput, and custom pricing.",
    pricePaise: 0,
    priceFormatted: "Custom",
    priceUsdCents: 0,
    currency: "INR",
    period: "custom",
    durationDays: 30,
    monthlyAllowancePaise: 0,
    isCustom: true,
    billingMode: "enterprise_custom",
    freeRpm: 600,
    freeRph: 20000,
    freeRpd: 250000,
    concurrency: 50,
    queuePriority: 1,
    eligibleModels: ["*"],
    features: [
      "Custom monthly commitment & negotiated upstream rates",
      "Dedicated SLA, custom RPM/concurrency & private fallbacks",
      "Enterprise GST invoicing & dedicated solutions support",
    ],
    sortOrder: 60,
  },
];

// ── Default Built-in Providers ───────────────────────────────────────────────

export const DEFAULT_PROVIDERS: ProviderSummary[] = [
  { id: "p-prorouter", slug: "prorouter", name: "Pro Router", region: "global", status: "active", modelCount: 6, uptimePercent: 99.99, avgLatencyMs: 350, priority: 1, supportedCapabilities: ["chat", "reasoning", "coding"], retentionPolicy: "zero_retention", description: "Official Pro Router optimized low-latency text models." },
  { id: "p-moonshot", slug: "moonshot", name: "Moonshot", region: "global", status: "active", modelCount: 2, uptimePercent: 99.95, avgLatencyMs: 420, priority: 2, supportedCapabilities: ["chat", "coding", "reasoning", "tool_calls"], retentionPolicy: "zero_retention", description: "Moonshot Kimi agentic coding and ultra-long context reasoning models." },
  { id: "p-anthropic", slug: "anthropic", name: "Anthropic", region: "us", status: "active", modelCount: 4, uptimePercent: 99.98, avgLatencyMs: 510, priority: 3, supportedCapabilities: ["chat", "reasoning", "vision", "coding", "tool_calls"], retentionPolicy: "zero_retention", description: "Anthropic Claude frontier software engineering and synthesis models." },
  { id: "p-deepseek", slug: "deepseek", name: "DeepSeek", region: "global", status: "active", modelCount: 6, uptimePercent: 99.96, avgLatencyMs: 290, priority: 4, supportedCapabilities: ["chat", "reasoning", "coding", "vision"], retentionPolicy: "zero_retention", description: "DeepSeek high-throughput reasoning and code generation models." },
  { id: "p-alibaba", slug: "alibaba", name: "Alibaba", region: "global", status: "active", modelCount: 2, uptimePercent: 99.92, avgLatencyMs: 440, priority: 5, supportedCapabilities: ["chat", "coding", "multilingual", "tool_calls"], retentionPolicy: "zero_retention", description: "Alibaba Qwen frontier open-weight reasoning and code models." },
  { id: "p-openai", slug: "openai", name: "OpenAI", region: "us", status: "active", modelCount: 6, uptimePercent: 99.95, avgLatencyMs: 550, priority: 6, supportedCapabilities: ["chat", "reasoning", "vision", "tool_calls"], retentionPolicy: "zero_retention", description: "OpenAI GPT-4o, o1, and o3 frontier reasoning models." },
  { id: "p-google", slug: "google", name: "Google", region: "us", status: "active", modelCount: 2, uptimePercent: 99.97, avgLatencyMs: 480, priority: 7, supportedCapabilities: ["chat", "vision", "multimodal", "tool_calls"], retentionPolicy: "zero_retention", description: "Google Gemini multimodal reasoning models." },
  { id: "p-mistral", slug: "mistral", name: "Mistral", region: "eu", status: "active", modelCount: 3, uptimePercent: 99.94, avgLatencyMs: 410, priority: 8, supportedCapabilities: ["chat", "coding", "reasoning"], retentionPolicy: "zero_retention", description: "Mistral European frontier open-weight models." },
  { id: "p-xai", slug: "xai", name: "xAI", region: "us", status: "active", modelCount: 1, uptimePercent: 99.91, avgLatencyMs: 530, priority: 9, supportedCapabilities: ["chat", "reasoning", "realtime"], retentionPolicy: "zero_retention", description: "xAI Grok conversational reasoning intelligence." },
  { id: "p-nvidia", slug: "nvidia", name: "NVIDIA", region: "us", status: "active", modelCount: 8, uptimePercent: 99.93, avgLatencyMs: 380, priority: 10, supportedCapabilities: ["chat", "vision", "reasoning"], retentionPolicy: "zero_retention", description: "NVIDIA Nemotron high-capacity and ultra-fast inference models." },
  { id: "p-zhipu", slug: "zhipu", name: "Zhipu AI", region: "global", status: "active", modelCount: 2, uptimePercent: 99.90, avgLatencyMs: 460, priority: 11, supportedCapabilities: ["chat", "reasoning", "coding"], retentionPolicy: "zero_retention", description: "GLM bilingual reasoning and agentic models." },
  { id: "p-mimo", slug: "mimo", name: "MiMo", region: "global", status: "active", modelCount: 2, uptimePercent: 99.90, avgLatencyMs: 390, priority: 12, supportedCapabilities: ["chat", "reasoning"], retentionPolicy: "zero_retention", description: "MiMo high-density reasoning models." },
  { id: "p-minimax", slug: "minimax", name: "MiniMax", region: "global", status: "active", modelCount: 1, uptimePercent: 99.90, avgLatencyMs: 370, priority: 13, supportedCapabilities: ["chat", "fast"], retentionPolicy: "zero_retention", description: "MiniMax low-latency conversational models." },
  { id: "p-meituan", slug: "meituan", name: "Meituan", region: "global", status: "active", modelCount: 1, uptimePercent: 99.89, avgLatencyMs: 580, priority: 14, supportedCapabilities: ["chat", "long_context"], retentionPolicy: "zero_retention", description: "LongCat ultra-long context reasoning models." },
  { id: "p-jev", slug: "jev", name: "Jev", region: "global", status: "active", modelCount: 1, uptimePercent: 99.90, avgLatencyMs: 430, priority: 15, supportedCapabilities: ["chat", "synthesis"], retentionPolicy: "zero_retention", description: "Jev multi-step reasoning variant." },
  { id: "p-poolside", slug: "poolside", name: "Poolside", region: "global", status: "active", modelCount: 2, uptimePercent: 99.94, avgLatencyMs: 310, priority: 16, supportedCapabilities: ["chat", "coding"], retentionPolicy: "zero_retention", description: "Poolside specialized software engineering foundation models." },
  { id: "p-novita", slug: "novita", name: "Novita", region: "global", status: "active", modelCount: 2, uptimePercent: 99.93, avgLatencyMs: 270, priority: 17, supportedCapabilities: ["chat", "multilingual", "reasoning"], retentionPolicy: "zero_retention", description: "Novita high-throughput Ling models for edge and conversational workflows." },
  { id: "p-nabh", slug: "nabh", name: "Nabh Cloud", region: "global", status: "active", modelCount: 1, uptimePercent: 99.96, avgLatencyMs: 310, priority: 19, supportedCapabilities: ["chat", "reasoning", "coding"], retentionPolicy: "zero_retention", description: "Nabh Cloud high-throughput AI gateway." },
  { id: "p-groq", slug: "groq", name: "Groq", region: "us", status: "active", modelCount: 4, uptimePercent: 99.98, avgLatencyMs: 180, priority: 8, supportedCapabilities: ["chat", "fast", "reasoning"], retentionPolicy: "zero_retention", description: "Groq LPU ultra-high throughput inference engine." },
  { id: "p-openrouter", slug: "openrouter", name: "OpenRouter", region: "global", status: "active", modelCount: 4, uptimePercent: 99.95, avgLatencyMs: 380, priority: 9, supportedCapabilities: ["chat", "vision", "reasoning"], retentionPolicy: "zero_retention", description: "OpenRouter aggregated multi-provider gateway." },
  { id: "p-requesty", slug: "requesty", name: "Requesty AI", region: "global", status: "active", modelCount: 6, uptimePercent: 99.95, avgLatencyMs: 320, priority: 18, supportedCapabilities: ["chat", "reasoning", "coding", "vision"], retentionPolicy: "zero_retention", description: "Requesty AI frontier unified routing gateway." },
];

import { MODEL_PROFILES_500 } from "./model-profiles-data";
import { SYBIL_FRONTEND_MODELS } from "./sybil-catalog";
import { HACKCLUB_FRONTEND_MODELS } from "./hackclub-catalog";
import { LLMTR_FRONTEND_MODELS } from "./llmtr-catalog";
import { VLMRUN_FRONTEND_MODELS } from "./vlmrun-catalog";
import { BEATAPI_FRONTEND_MODELS } from "./beatapi-catalog";
import { ROUTEWAY_FRONTEND_MODELS } from "./routeway-catalog";
import { UNRESTRICTABLE_FRONTEND_MODELS } from "./unrestrictable-catalog";
import { FREEAI_FRONTEND_MODELS } from "./freeai-catalog";
import { NOKEEP_FRONTEND_MODELS } from "./nokeep-catalog";

const CURATED_PASS_SLUGS = new Set([
  "deepseek-v4.1-flash-1214-free",
  "deepseek-v4.1-flash",
  "gpt-4.1",
  "gpt-4o",
  "gpt-6-luna",
  "gemini-pro",
  "mistral-large",
  "glm-5.3",
  "leanstral-1-5",
  "gpt-oss-120b",
  "qwen3.8-27b",
  "gpt-oss-20b",
  "glm-5.3-flash",
  "mimo-v2.6-flash",
  "ling-3.1-flash",
  "nemotron-3.5-lightning",
  "nemotron-3.5-super-vl",
  "nemotron-3-nano-omni-30b",
  "minimax-m3.1-flash",
  "kimi-k3",
  "gemma-4-31b-it",
  "kimi-k3.1-pro",
  "glm-5.4",
  "qwen4-max",
  "qwen4-35b-a3b",
  "qwen3.7-plus",
  "qwen3.7-flash",
  "minimax-m4",
  "step-5",
  "gpt-6.2-sol",
  "claude-sonnet-5.5",
  "claude-opus-5.5",
  "gemini-4-carbon",
]);

export const UNLIMITED_PASS_SLUGS: ReadonlySet<string> = new Set([
  ...CURATED_PASS_SLUGS,
  ...SYBIL_FRONTEND_MODELS.map((m) => m.slug.toLowerCase()),
]);
export const UNLIMITED_PASS_MODEL_COUNT = UNLIMITED_PASS_SLUGS.size;

export function isUnlimitedPassEligibleModel(slug: string): boolean {
  const clean = (slug || "").trim().toLowerCase().replace(/^prorouter\//, "");
  return UNLIMITED_PASS_SLUGS.has(clean);
}

const PROROUTER_CUSTOM_MODELS: ModelSummary[] = [
  {
    id: "prorouter/atlas-chat",
    slug: "prorouter/atlas-chat",
    name: "ProRouter Atlas Chat",
    description: "Everyday conversational assistant for Q&A, drafting, summaries, and structured workflows.",
    providerName: "ProRouter",
    providerSlug: "prorouter",
    type: "chat",
    status: "active",
    isFree: false,
    pricing: { inputPerMillion: 800, outputPerMillion: 1600, currency: "INR" },
    capabilities: { modalities: ["text"], streaming: true, toolCalls: true, structuredOutputs: true, reasoning: false, vision: false, imageGeneration: false, audio: false, jsonMode: true },
    contextWindow: 32768,
    maxOutputTokens: 8192,
    rank: 10,
    popularity: 5000,
    rating: 4.5,
    latencyMs: 320,
    available: true,
    category: "text",
  },
  {
    id: "prorouter/axiom-reasoner",
    slug: "prorouter/axiom-reasoner",
    name: "ProRouter Axiom Reasoner",
    description: "Step-by-step analytical reasoning model for logic chains, trade-off analysis, and planning.",
    providerName: "ProRouter",
    providerSlug: "prorouter",
    type: "chat",
    status: "active",
    isFree: false,
    pricing: { inputPerMillion: 1200, outputPerMillion: 2400, currency: "INR" },
    capabilities: { modalities: ["text"], streaming: true, toolCalls: true, structuredOutputs: true, reasoning: true, vision: false, imageGeneration: false, audio: false, jsonMode: true },
    contextWindow: 262144,
    maxOutputTokens: 32768,
    rank: 11,
    popularity: 4000,
    rating: 4.6,
    latencyMs: 450,
    available: true,
    category: "reasoning",
  },
  {
    id: "prorouter/forge-coder",
    slug: "prorouter/forge-coder",
    name: "ProRouter Forge Coder",
    description: "Developer assistant for generating clean snippets, functions, SQL, and boilerplate code.",
    providerName: "ProRouter",
    providerSlug: "prorouter",
    type: "chat",
    status: "active",
    isFree: false,
    pricing: { inputPerMillion: 1000, outputPerMillion: 2000, currency: "INR" },
    capabilities: { modalities: ["text"], streaming: true, toolCalls: true, structuredOutputs: true, reasoning: false, vision: false, imageGeneration: false, audio: false, jsonMode: true },
    contextWindow: 32768,
    maxOutputTokens: 16384,
    rank: 12,
    popularity: 4500,
    rating: 4.4,
    latencyMs: 380,
    available: true,
    category: "coding",
  },
  {
    id: "prorouter/bolt-flash",
    slug: "prorouter/bolt-flash",
    name: "ProRouter Bolt Flash",
    description: "Low-latency lightweight model for quick replies, classification, and instant formatting.",
    providerName: "ProRouter",
    providerSlug: "prorouter",
    type: "chat",
    status: "active",
    isFree: false,
    pricing: { inputPerMillion: 500, outputPerMillion: 1000, currency: "INR" },
    capabilities: { modalities: ["text"], streaming: true, toolCalls: true, structuredOutputs: true, reasoning: false, vision: false, imageGeneration: false, audio: false, jsonMode: true },
    contextWindow: 32768,
    maxOutputTokens: 8192,
    rank: 13,
    popularity: 6000,
    rating: 4.7,
    latencyMs: 200,
    available: true,
    category: "fast",
  },
  {
    id: "prorouter/euclid-math",
    slug: "prorouter/euclid-math",
    name: "ProRouter Euclid Math",
    description: "Structured mathematical problem solver for equations, proofs, algorithms, and quantitative logic.",
    providerName: "ProRouter",
    providerSlug: "prorouter",
    type: "chat",
    status: "active",
    isFree: false,
    pricing: { inputPerMillion: 1200, outputPerMillion: 2400, currency: "INR" },
    capabilities: { modalities: ["text"], streaming: true, toolCalls: true, structuredOutputs: true, reasoning: true, vision: false, imageGeneration: false, audio: false, jsonMode: true },
    contextWindow: 40960,
    maxOutputTokens: 16384,
    rank: 14,
    popularity: 3500,
    rating: 4.3,
    latencyMs: 400,
    available: true,
    category: "reasoning",
  },
  {
    id: "prorouter/quill-prose",
    slug: "prorouter/quill-prose",
    name: "ProRouter Quill Prose",
    description: "Long-context writing assistant for blog posts, emails, UX copy, and structured articles.",
    providerName: "ProRouter",
    providerSlug: "prorouter",
    type: "chat",
    status: "active",
    isFree: false,
    pricing: { inputPerMillion: 900, outputPerMillion: 1800, currency: "INR" },
    capabilities: { modalities: ["text"], streaming: true, toolCalls: false, structuredOutputs: true, reasoning: false, vision: false, imageGeneration: false, audio: false, jsonMode: true },
    contextWindow: 131072,
    maxOutputTokens: 16384,
    rank: 15,
    popularity: 3800,
    rating: 4.2,
    latencyMs: 350,
    available: true,
    category: "text",
  },
  {
    id: "prorouter/beacon-research",
    slug: "prorouter/beacon-research",
    name: "ProRouter Beacon Research",
    description: "Long-document synthesis and structured extraction model for reports and multi-turn research.",
    providerName: "ProRouter",
    providerSlug: "prorouter",
    type: "chat",
    status: "active",
    isFree: false,
    pricing: { inputPerMillion: 1500, outputPerMillion: 3000, currency: "INR" },
    capabilities: { modalities: ["text"], streaming: true, toolCalls: true, structuredOutputs: true, reasoning: true, vision: false, imageGeneration: false, audio: false, jsonMode: true },
    contextWindow: 131072,
    maxOutputTokens: 32768,
    rank: 16,
    popularity: 3200,
    rating: 4.1,
    latencyMs: 500,
    available: true,
    category: "long_context",
  },
  {
    id: "prorouter/sentinel-code",
    slug: "prorouter/sentinel-code",
    name: "ProRouter Sentinel Code",
    description: "Deep code review, stack-trace debugging, and repository-level refactoring assistant.",
    providerName: "ProRouter",
    providerSlug: "prorouter",
    type: "chat",
    status: "active",
    isFree: false,
    pricing: { inputPerMillion: 1400, outputPerMillion: 2800, currency: "INR" },
    capabilities: { modalities: ["text"], streaming: true, toolCalls: true, structuredOutputs: true, reasoning: true, vision: false, imageGeneration: false, audio: false, jsonMode: true },
    contextWindow: 32768,
    maxOutputTokens: 16384,
    rank: 17,
    popularity: 4200,
    rating: 4.5,
    latencyMs: 420,
    available: true,
    category: "coding",
  },
  {
    id: "prorouter/polyglot",
    slug: "prorouter/polyglot",
    name: "ProRouter Polyglot",
    description: "Natural multilingual chat and accurate translation across Tamil, English, Tanglish, and global languages.",
    providerName: "ProRouter",
    providerSlug: "prorouter",
    type: "chat",
    status: "active",
    isFree: false,
    pricing: { inputPerMillion: 1100, outputPerMillion: 2200, currency: "INR" },
    capabilities: { modalities: ["text", "image"], streaming: true, toolCalls: true, structuredOutputs: true, reasoning: false, vision: true, imageGeneration: false, audio: false, jsonMode: true },
    contextWindow: 262144,
    maxOutputTokens: 16384,
    rank: 18,
    popularity: 4800,
    rating: 4.6,
    latencyMs: 480,
    available: true,
    category: "vision",
  },
  {
    id: "prorouter/sovereign",
    slug: "prorouter/sovereign",
    name: "ProRouter Sovereign",
    description: "Flagship multi-capability ProRouter model balancing reasoning, coding, vision, and long context.",
    providerName: "ProRouter",
    providerSlug: "prorouter",
    type: "chat",
    status: "active",
    isFree: false,
    pricing: { inputPerMillion: 1800, outputPerMillion: 3600, currency: "INR" },
    capabilities: { modalities: ["text", "image"], streaming: true, toolCalls: true, structuredOutputs: true, reasoning: true, vision: true, imageGeneration: false, audio: false, jsonMode: true },
    contextWindow: 262144,
    maxOutputTokens: 32768,
    rank: 19,
    popularity: 5200,
    rating: 4.8,
    latencyMs: 520,
    available: true,
    category: "vision",
  },
];

const existingDefaultSlugs = new Set<string>();
export const DEFAULT_MODELS: ModelSummary[] = [];
for (const m of [...PROROUTER_CUSTOM_MODELS, ...MODEL_PROFILES_500, ...SYBIL_FRONTEND_MODELS, ...HACKCLUB_FRONTEND_MODELS, ...LLMTR_FRONTEND_MODELS, ...VLMRUN_FRONTEND_MODELS, ...BEATAPI_FRONTEND_MODELS, ...ROUTEWAY_FRONTEND_MODELS, ...UNRESTRICTABLE_FRONTEND_MODELS, ...FREEAI_FRONTEND_MODELS, ...NOKEEP_FRONTEND_MODELS]) {
  const key = m.slug.toLowerCase();
  if (existingDefaultSlugs.has(key)) continue;
  existingDefaultSlugs.add(key);
  DEFAULT_MODELS.push(m);
}

const VIDEO_MODEL_RX = /(^|[-_/\s])(veo|sora|kling|wan\d|wan-|luma|pika|vidu|hailuo|cogvideo|hunyuan-video|minimax-video|minimax-h3|seedance|runway|grok-imagine-video|video)([-_/\s]|$)/i;
const IMAGE_MODEL_RX = /(^|[-_/\s])(flux|imagen|sdxl|stable-diff|recraft|ideogram|seedream|nano-banana|hidream|cogview|glm-image|hunyuan-image|qwen-image|z-image|lucid-origin|phoenix-1|chroma|proteus|playground-v|image-01|riverflow|grok-imagine-image|gpt-image|dall-e|midjourney|bagel|image-edit|seededit|wai-illustrious|krea-)([-_/\s]|$)/i;
const UNCENSORED_MODEL_RX = /(uncensor|abliterat|heretic|antislop|darkidol|dark-gemistry|chimerax|darksoul|shadowsiren|assguard|unshackled|dolphin|venice-edition|mythalion|fimbulvetr|euryale|rocinante|synthia|kimiko|fimi|novelist|fabled|unfiltered|glistening-gem)/i;

export function isVideoGenModel(m: ModelSummary): boolean {
  const slugName = `${m.name} ${m.slug}`;
  return m.category === "video" || VIDEO_MODEL_RX.test(slugName);
}

export function isImageGenModel(m: ModelSummary): boolean {
  if (isVideoGenModel(m)) return false;
  const slugName = `${m.name} ${m.slug}`;
  return Boolean(m.capabilities?.imageGeneration) || m.category === "image" || IMAGE_MODEL_RX.test(slugName);
}

export function isUncensoredModel(m: ModelSummary): boolean {
  const text = `${m.name} ${m.slug} ${m.description || ""} ${m.canonicalModelId || ""}`;
  return m.category === "uncensored" || UNCENSORED_MODEL_RX.test(text);
}

export function matchesModelCategory(m: ModelSummary, category: string): boolean {
  const cat = (category || "").toLowerCase().trim();
  if (!cat) return true;
  const slugName = `${m.name} ${m.slug}`.toLowerCase();
  const text = `${slugName} ${(m.description || "").toLowerCase()}`;

  switch (cat) {
    case "uncensored":
      return isUncensoredModel(m);
    case "image":
      return isImageGenModel(m);
    case "video":
      return isVideoGenModel(m);
    case "coding":
      return m.category === "coding" || /(code|coder|codestral|devstral|swe|agentic|kimi-k|programming|coding)/i.test(text);
    case "reasoning":
      return Boolean(m.capabilities?.reasoning) || m.category === "reasoning" || /(reason|thinking|deepseek-r1|qwq|\bo1\b|\bo3\b|\bo4\b)/i.test(slugName);
    case "vision":
      return Boolean(m.capabilities?.vision) || m.category === "vision" || /(vision|\bvl\b|omni|multimodal)/i.test(slugName);
    case "fast":
      return m.category === "fast" || /(flash|mini|nano|lite|haiku|turbo|instant|fast|ultraspeed|lightning)/i.test(slugName);
    case "long_context":
    case "long-context":
      return (m.contextWindow ?? 0) >= 500_000;
    case "text":
      return !isImageGenModel(m) && !isVideoGenModel(m);
    case "tools":
    case "agentic":
      return Boolean(m.capabilities?.toolCalls) || slugName.includes("agent") || slugName.includes("tool");
    case "multilingual":
      return /multilingual|indic|polyglot|allam|sarvam/i.test(text);
    case "general":
    case "research":
    case "math_science":
    case "math":
    case "creative":
    case "business":
      return m.category === cat || text.includes(cat.replace("_", " "));
    default:
      return m.category?.toLowerCase() === cat;
  }
}

export function matchesModelCapability(m: ModelSummary, capability: string): boolean {
  const cap = (capability || "").trim();
  if (!cap) return true;
  if (cap === "reasoning") return matchesModelCategory(m, "reasoning");
  if (cap === "vision") return Boolean(m.capabilities?.vision);
  if (cap === "toolCalls") return Boolean(m.capabilities?.toolCalls);
  if (cap === "streaming") return Boolean(m.capabilities?.streaming);
  if (cap === "imageGeneration") return isImageGenModel(m);
  if (cap === "videoGeneration") return isVideoGenModel(m);
  if (cap === "uncensored") return isUncensoredModel(m);
  return true;
}

export function getFilteredDefaultModels(filters: {
  q?: string;
  provider?: string;
  free?: string;
  category?: string;
  sort?: string;
}): ModelSummary[] {
  let list = [...DEFAULT_MODELS];

  if (filters.q) {
    const qLower = filters.q.toLowerCase().trim();
    list = list.filter(
      (m) =>
        m.name.toLowerCase().includes(qLower) ||
        m.slug.toLowerCase().includes(qLower) ||
        m.description.toLowerCase().includes(qLower) ||
        m.providerName.toLowerCase().includes(qLower) ||
        (m.category && m.category.toLowerCase().includes(qLower)) ||
        (m.categoryLabel && m.categoryLabel.toLowerCase().includes(qLower)),
    );
  }

  if (filters.provider) {
    const pLower = filters.provider.toLowerCase().trim();
    list = list.filter(
      (m) => m.providerSlug.toLowerCase() === pLower || m.providerName.toLowerCase().includes(pLower),
    );
  }

  if (filters.free === "true") {
    list = list.filter((m) => m.isFree);
  }

  if (filters.category) {
    list = list.filter((m) => matchesModelCategory(m, filters.category!));
  }

  const sort = filters.sort || "popularity";
  if (sort === "popularity") {
    list.sort((a, b) => b.popularity - a.popularity);
  } else if (sort === "rank") {
    list.sort((a, b) => a.rank - b.rank);
  } else if (sort === "rating") {
    list.sort((a, b) => b.rating - a.rating);
  } else if (sort === "price_asc") {
    list.sort((a, b) => a.pricing.inputPerMillion - b.pricing.inputPerMillion);
  } else if (sort === "price_desc") {
    list.sort((a, b) => b.pricing.inputPerMillion - a.pricing.inputPerMillion);
  }

  return list;
}

export function getDefaultModelDetail(slug: string) {
  const cleanSlug = decodeURIComponent(slug).toLowerCase().trim();
  const model = DEFAULT_MODELS.find(
    (m) =>
      m.slug.toLowerCase() === cleanSlug ||
      m.name.toLowerCase() === cleanSlug ||
      (m.canonicalModelId && m.canonicalModelId.toLowerCase() === cleanSlug),
  );
  if (!model) return null;

  return {
    model,
    limits: { perMinute: 30, perHour: 300, perDay: 3000, concurrency: 5, queuePriority: 10 },
    routes: [
      {
        providerSlug: model.providerSlug,
        providerName: model.providerName,
        providerModelId: model.slug,
        priority: 10,
        status: "active",
        healthy: true,
      },
    ],
  };
}
