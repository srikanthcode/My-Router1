/**
 * Centralized, Production-Grade Pricing & Promotional Engine
 * 
 * Initial pricing formula:
 * Customer Selling Price = (Upstream Cost * (1 + Operational Reserve)) / (1 - Target Gross Margin)
 * 
 * Default:
 * - Operational reserve: 10% (1.10)
 * - Target gross margin: 30% (0.30)
 * Example:
 * - Provider input cost: $0.20 -> Customer input price: $0.3143 (~$0.31-0.32)
 * - Provider output cost: $0.80 -> Customer output price: $1.2571 (~$1.26)
 */

export type PricingCategory =
  | "budget"
  | "standard"
  | "advanced"
  | "coding"
  | "reasoning"
  | "premium"
  | "frontier"
  | "multimodal";

export type PricingStatus = "approved" | "pricing_pending" | "disabled" | "draft";

export interface PricingConfigOptions {
  operationalReserve?: number; // e.g. 0.10 (10%)
  targetGrossMargin?: number; // e.g. 0.30 (30%)
  modelMarkup?: number; // additive e.g. 0.05
  providerMarkup?: number; // additive e.g. 0.05
  minSellingPriceUsd?: number; // floor price e.g. 0.05
  maxApprovedMargin?: number; // ceiling margin e.g. 0.85
  manualPriceOverrideUsd?: number | null;
}

export const DEFAULT_OPERATIONAL_RESERVE = 0.10; // 10%
export const DEFAULT_TARGET_GROSS_MARGIN = 0.30; // 30%
export const DEFAULT_MIN_SELLING_PRICE_USD = 0.05; // $0.05 / 1M tokens floor
export const DEFAULT_MAX_APPROVED_MARGIN = 0.85; // 85% ceiling

/**
 * Exchange rate configuration.
 * Market exchange rate reflects true currency conversion.
 * Display policy rate is the single billing/display default used everywhere.
 */
import { DEFAULT_USD_TO_INR_RATE } from "./money.js";

export const DEFAULT_USD_TO_INR_MARKET_RATE = DEFAULT_USD_TO_INR_RATE;
export const DEFAULT_USD_TO_INR_DISPLAY_RATE = DEFAULT_USD_TO_INR_RATE;

export interface TokenPriceCalculation {
  upstreamCostUsdPer1M: number;
  customerPriceUsdPer1M: number;
  customerPriceInrPaisePer1M: number;
  marginPercent: number;
  operationalReservePercent: number;
  isOverride: boolean;
  status: PricingStatus;
}

export interface ModelPricingCalculationResult {
  input: TokenPriceCalculation;
  output: TokenPriceCalculation;
  cachedInput?: TokenPriceCalculation;
  pricingStatus: PricingStatus;
  isCommerciallyAvailable: boolean;
}

/**
 * Calculate single token metric customer price independently (input, output, or cached)
 */
export function calculateTokenPrice(
  upstreamCostUsdPer1M: number | null | undefined,
  options: PricingConfigOptions = {},
  usdToInrRate = DEFAULT_USD_TO_INR_DISPLAY_RATE
): TokenPriceCalculation {
  if (
    upstreamCostUsdPer1M === null ||
    upstreamCostUsdPer1M === undefined ||
    upstreamCostUsdPer1M < 0 ||
    isNaN(upstreamCostUsdPer1M)
  ) {
    return {
      upstreamCostUsdPer1M: 0,
      customerPriceUsdPer1M: 0,
      customerPriceInrPaisePer1M: 0,
      marginPercent: 0,
      operationalReservePercent: (options.operationalReserve ?? DEFAULT_OPERATIONAL_RESERVE) * 100,
      isOverride: false,
      status: "pricing_pending",
    };
  }

  // Handle manual price override
  if (
    options.manualPriceOverrideUsd !== undefined &&
    options.manualPriceOverrideUsd !== null &&
    options.manualPriceOverrideUsd >= 0
  ) {
    const override = options.manualPriceOverrideUsd;
    const margin = override > 0 ? (override - upstreamCostUsdPer1M) / override : 0;
    const inrPaise = Math.ceil(override * usdToInrRate * 100);
    return {
      upstreamCostUsdPer1M: upstreamCostUsdPer1M,
      customerPriceUsdPer1M: Number(override.toFixed(4)),
      customerPriceInrPaisePer1M: inrPaise,
      marginPercent: Number((margin * 100).toFixed(2)),
      operationalReservePercent: (options.operationalReserve ?? DEFAULT_OPERATIONAL_RESERVE) * 100,
      isOverride: true,
      status: "approved",
    };
  }

  // If cost is 0 and no override, pending pricing unless specifically a free canonical model
  if (upstreamCostUsdPer1M === 0) {
    return {
      upstreamCostUsdPer1M: 0,
      customerPriceUsdPer1M: 0,
      customerPriceInrPaisePer1M: 0,
      marginPercent: 0,
      operationalReservePercent: (options.operationalReserve ?? DEFAULT_OPERATIONAL_RESERVE) * 100,
      isOverride: false,
      status: "pricing_pending",
    };
  }

  const opReserve = Math.max(0, options.operationalReserve ?? DEFAULT_OPERATIONAL_RESERVE);
  const targetMargin = Math.min(
    options.maxApprovedMargin ?? DEFAULT_MAX_APPROVED_MARGIN,
    Math.max(0.01, options.targetGrossMargin ?? DEFAULT_TARGET_GROSS_MARGIN)
  );
  const modelMarkup = options.modelMarkup ?? 0;
  const providerMarkup = options.providerMarkup ?? 0;
  const minFloor = options.minSellingPriceUsd ?? DEFAULT_MIN_SELLING_PRICE_USD;

  // Formula: (Upstream Cost * (1 + Operational Reserve + Markups)) / (1 - Target Gross Margin)
  const totalReserveAndMarkup = 1 + opReserve + modelMarkup + providerMarkup;
  const costWithReserve = upstreamCostUsdPer1M * totalReserveAndMarkup;
  const denominator = 1 - targetMargin;
  const rawPrice = costWithReserve / denominator;
  const finalPrice = Math.max(minFloor, rawPrice);

  const realizedMargin = (finalPrice - upstreamCostUsdPer1M) / finalPrice;
  const inrPaise = Math.ceil(finalPrice * usdToInrRate * 100);

  return {
    upstreamCostUsdPer1M: Number(upstreamCostUsdPer1M.toFixed(4)),
    customerPriceUsdPer1M: Number(finalPrice.toFixed(4)),
    customerPriceInrPaisePer1M: inrPaise,
    marginPercent: Number((realizedMargin * 100).toFixed(2)),
    operationalReservePercent: Number((opReserve * 100).toFixed(2)),
    isOverride: false,
    status: "approved",
  };
}

/**
 * Calculate full model pricing for input, output, and optional cached tokens.
 */
export function calculateModelPricing(
  costs: {
    inputUsdPer1M?: number | null;
    outputUsdPer1M?: number | null;
    cachedInputUsdPer1M?: number | null;
  },
  options: PricingConfigOptions = {},
  usdToInrRate = DEFAULT_USD_TO_INR_DISPLAY_RATE
): ModelPricingCalculationResult {
  const input = calculateTokenPrice(costs.inputUsdPer1M, options, usdToInrRate);
  const output = calculateTokenPrice(costs.outputUsdPer1M, options, usdToInrRate);
  const cachedInput = costs.cachedInputUsdPer1M !== undefined && costs.cachedInputUsdPer1M !== null
    ? calculateTokenPrice(costs.cachedInputUsdPer1M, options, usdToInrRate)
    : undefined;

  const isPending = input.status === "pricing_pending" || output.status === "pricing_pending";
  const pricingStatus: PricingStatus = isPending ? "pricing_pending" : "approved";

  return {
    input,
    output,
    cachedInput,
    pricingStatus,
    isCommerciallyAvailable: !isPending,
  };
}

// ── Permanent Daily Free-Token Entitlement Policy ──
/**
 * Daily free-token entitlement (§Phase 5)
 * Registered users receive 1,000,000 free tokens every day, shared exclusively
 * across the 2 eligible models:
 * 1. DeepSeek V4.1 Flash (`deepseek-v4.1-flash`)
 * 2. Qwen 27B model (`qwen3.8-27b` and genuine aliases including `qwen3.2-27b`)
 * 
 * Resets automatically each UTC day.
 * Unused tokens never accumulate or roll over.
 * All other models require paid billing.
 */
export const DAILY_FREE_ALLOWANCE_TOKENS = 1_000_000;
export const DEFAULT_DAILY_FREE_TOKENS = DAILY_FREE_ALLOWANCE_TOKENS;
export const DAILY_QUOTA_TIMEZONE = "Asia/Kolkata";

/** 15-Day Unlimited AI Model Pass defaults (overridable in system_settings / plans). */
export const PRO_UNLIMITED_PRICE_PAISE = 10000; // ₹100.00 INR
export const PRO_UNLIMITED_PRICE_USD_CENTS = 100; // $1.00 USD
export const PRO_UNLIMITED_DURATION_DAYS = 15; // 15-day one-time pass (non-recurring)

export interface ProFairUsePolicy {
  rpmLimit: number;
  concurrencyLimit: number;
  dailySoftTokenCap: number;
  maxContextTokens: number;
  maxOutputTokens: number;
  policySummary: string;
}

export const DEFAULT_PRO_FAIR_USE_POLICY: ProFairUsePolicy = {
  rpmLimit: 60,
  concurrencyLimit: 8,
  dailySoftTokenCap: 25_000_000,
  maxContextTokens: 262_144,
  maxOutputTokens: 32_768,
  policySummary:
    "Unlimited eligible usage on the 2 designated AI models for 15 days under fair-use safeguards: 60 req/min, 8 concurrent streams, upstream rate limits, and automated anti-abuse protection (25M tokens/day soft threshold).",
};

export const DAILY_FREE_ELIGIBLE_MODELS = [
  "deepseek-v4.1-flash",
  "qwen3.8-27b",
] as const;

export type DailyFreeEligibleModel = (typeof DAILY_FREE_ELIGIBLE_MODELS)[number];

export const PROMOTIONAL_CANONICAL_MODELS = DAILY_FREE_ELIGIBLE_MODELS;
export type PromotionalCanonicalModel = DailyFreeEligibleModel;

export const PROMOTIONAL_48H_MODELS = new Set<string>([
  "deepseek-v4.1-flash",
  "deepseek-v4.1-flash-1214-free",
  "deepseek/deepseek-v4.1-flash-1214-free",
  "deepseek-v4.1-flash-1017",
  "qwen3.8-27b",
  "qwen/qwen3.8-27b",
  "qwen3.2-27b",
]);

/**
 * Resolves whether an identifier belongs to one of the 2 eligible daily free models.
 */
export function resolveDailyFreeEligibleId(
  identifier: string,
  configuredModels: readonly string[] = DAILY_FREE_ELIGIBLE_MODELS,
): string | null {
  if (!identifier) return null;
  const clean = identifier.trim().toLowerCase();

  // Check dynamically configured slugs first (when admin sets custom free slugs)
  for (const m of configuredModels) {
    const mc = m.trim().toLowerCase();
    if (!mc) continue;
    if (clean === mc || clean === `prorouter/${mc}` || clean === `uno/${mc}` || clean.endsWith(`/${mc}`)) {
      // Never auto-allow explicitly excluded heavy paid variants unless explicitly configured verbatim
      if (clean === mc || !clean.includes("deepseek-v4-pro")) {
        // Still allow exact canonical matches; apply legacy alias mapping below for defaults
        if (mc !== "deepseek-v4.1-flash" && mc !== "qwen3.8-27b") return mc;
      }
    }
  }

  // Explicit exclusions (never free-eligible unless explicitly configured verbatim)
  if (
    clean.includes("qwen-2.5-coder") ||
    clean.includes("qwen2.5-coder") ||
    clean.includes("deepseek-v4-pro") ||
    clean.includes("deepseek-r1") ||
    clean.includes("deepseek-v3")
  ) {
    return null;
  }

  // DeepSeek V4.1 Flash and genuine aliases
  if (
    (
      clean === "deepseek-v4.1-flash" ||
      clean === "deepseek-v4.1-flash-1214-free" ||
      clean === "deepseek/deepseek-v4.1-flash-1214-free" ||
      clean === "prorouter/deepseek-v4.1-flash-1214-free" ||
      clean === "deepseek-v4.1-flash-1017" ||
      clean === "deepseek-ai/deepseek-v4.1-flash-1017" ||
      clean === "deepseek-ai/deepseek-v4.1-flash" ||
      clean === "prorouter/deepseek-v4.1-flash"
    ) &&
    configuredModels.some((m) => m.trim().toLowerCase() === "deepseek-v4.1-flash")
  ) {
    return "deepseek-v4.1-flash";
  }

  // Qwen 27B model (qwen3.8-27b) and genuine aliases (including qwen3.2-27b)
  if (
    (
      clean === "qwen3.8-27b" ||
      clean === "qwen-3.8-27b" ||
      clean === "qwen/qwen3.8-27b" ||
      clean === "groq/qwen3.8-27b" ||
      clean === "qwen3.2-27b" ||
      clean === "qwen-3.2-27b" ||
      clean === "qwen/qwen3.2-27b"
    ) &&
    configuredModels.some((m) => m.trim().toLowerCase() === "qwen3.8-27b")
  ) {
    return "qwen3.8-27b";
  }

  return null;
}

export function isDailyFreeEligible(identifier: string): boolean {
  return resolveDailyFreeEligibleId(identifier) !== null;
}

export function resolvePromotionalCanonicalId(identifier: string): string | null {
  return resolveDailyFreeEligibleId(identifier);
}

export function isStrictlyPromotionalEligible(identifier: string): boolean {
  return resolveDailyFreeEligibleId(identifier) !== null;
}

/**
 * 7-Day Unlimited Promotional Models (active 2026-12-30T11:53:00Z -> 2027-01-06T11:53:00Z).
 * Models in this set receive unlimited usage (0 cost, no daily/free quota cap) for 7 days.
 */
export const PROMOTIONAL_7DAY_UNLIMITED_START_ISO = "2026-12-30T11:53:00.000Z";
export const PROMOTIONAL_7DAY_UNLIMITED_END_ISO = "2027-01-07T18:29:59.000Z";

export const PROMOTIONAL_7DAY_UNLIMITED_MODELS = new Set<string>([
  "inferdex/deepseek-v4.1-flash-1214-batch:free",
  "inferdex-deepseek-v4.1-flash-1214-batch-free",
  "deepseek-v4.1-flash-1214-batch:free",
  "deepseek-v4.1-flash-1214-batch-free",
  "inferdex/deepseek-v4.1-flash-1214-flex:free",
  "inferdex-deepseek-v4.1-flash-1214-flex-free",
  "deepseek-v4.1-flash-1214-flex:free",
  "deepseek-v4.1-flash-1214-flex-free",
  "inferdex/muse-ember-1.1:free",
  "inferdex-muse-ember-1.1-free",
  "muse-ember-1.1:free",
  "muse-ember-1.1-free",
  "inferdex/muse-ember-1.1",
  "inferdex-muse-ember-1.1",
  "muse-ember-1.1",
]);

export function isActive7DayUnlimitedModel(identifier: string, now = new Date()): boolean {
  if (!identifier) return false;
  const startMs = Date.parse(PROMOTIONAL_7DAY_UNLIMITED_START_ISO);
  const endMs = Date.parse(PROMOTIONAL_7DAY_UNLIMITED_END_ISO);
  const nowMs = now.getTime();
  if (nowMs < startMs || nowMs > endMs) return false;
  const clean = identifier.trim().toLowerCase();
  const stripped = clean.startsWith("prorouter/") ? clean.slice("prorouter/".length) : clean;
  return PROMOTIONAL_7DAY_UNLIMITED_MODELS.has(clean) || PROMOTIONAL_7DAY_UNLIMITED_MODELS.has(stripped);
}

const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

function getTzDateParts(timeZone: string, d = new Date()): { year: number; month: number; day: number; hour: number; minute: number; second: number } {
  const tz = (timeZone || DAILY_QUOTA_TIMEZONE).trim();
  if (tz === "Asia/Kolkata" || tz === "Asia/Calcutta" || tz === "IST") {
    const shifted = new Date(d.getTime() + IST_OFFSET_MS);
    return {
      year: shifted.getUTCFullYear(),
      month: shifted.getUTCMonth() + 1,
      day: shifted.getUTCDate(),
      hour: shifted.getUTCHours(),
      minute: shifted.getUTCMinutes(),
      second: shifted.getUTCSeconds(),
    };
  }
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(d);
    const val = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
    return {
      year: val("year"),
      month: val("month"),
      day: val("day"),
      hour: val("hour") % 24,
      minute: val("minute"),
      second: val("second"),
    };
  } catch {
    const shifted = new Date(d.getTime() + IST_OFFSET_MS);
    return {
      year: shifted.getUTCFullYear(),
      month: shifted.getUTCMonth() + 1,
      day: shifted.getUTCDate(),
      hour: shifted.getUTCHours(),
      minute: shifted.getUTCMinutes(),
      second: shifted.getUTCSeconds(),
    };
  }
}

export function getTodayKeyForTimezone(timeZone = DAILY_QUOTA_TIMEZONE, d = new Date()): string {
  const { year, month, day } = getTzDateParts(timeZone, d);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function getNextResetTimeForTimezone(timeZone = DAILY_QUOTA_TIMEZONE, d = new Date()): Date {
  const tz = (timeZone || DAILY_QUOTA_TIMEZONE).trim();
  if (tz === "UTC") {
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0, 0));
  }
  if (tz === "Asia/Kolkata" || tz === "Asia/Calcutta" || tz === "IST") {
    const shifted = new Date(d.getTime() + IST_OFFSET_MS);
    const nextShiftedMidnight = Date.UTC(
      shifted.getUTCFullYear(),
      shifted.getUTCMonth(),
      shifted.getUTCDate() + 1,
      0,
      0,
      0,
      0,
    );
    return new Date(nextShiftedMidnight - IST_OFFSET_MS);
  }
  // General IANA timezone midnight lookup in 1-minute resolution fallback
  const todayKey = getTodayKeyForTimezone(tz, d);
  let probe = d.getTime() + 60_000;
  for (let i = 0; i < 60 * 30; i++) {
    const candidate = new Date(probe);
    if (getTodayKeyForTimezone(tz, candidate) !== todayKey) {
      return new Date(Math.floor(probe / 60_000) * 60_000);
    }
    probe += 60_000;
  }
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0, 0));
}

export function getStartOfDayForTimezone(timeZone = DAILY_QUOTA_TIMEZONE, d = new Date()): Date {
  const next = getNextResetTimeForTimezone(timeZone, d);
  return new Date(next.getTime() - 24 * 60 * 60 * 1000);
}

export function getTodayIstKey(d = new Date()): string {
  return getTodayKeyForTimezone(DAILY_QUOTA_TIMEZONE, d);
}

export function getNextIstResetTime(d = new Date()): Date {
  return getNextResetTimeForTimezone(DAILY_QUOTA_TIMEZONE, d);
}

export function getTodayUtcKey(d = new Date()): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function getNextUtcResetTime(d = new Date()): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0, 0));
}

export const PROMO_DURATION_MS = 24 * 60 * 60 * 1000;

export interface PromotionStatusResult {
  active: boolean;
  remainingMs: number;
  remainingFormatted: string;
  expiresAt: Date | null;
  eligibleCanonicalModels: readonly string[];
  dailyAllowanceTokens: number;
  tokensConsumedToday: number;
  tokensRemainingToday: number;
}

export function checkPromotionStatus(_activatedAt?: Date | string | null): PromotionStatusResult {
  const now = new Date();
  const nextReset = getNextIstResetTime(now);
  const remainingMs = Math.max(0, nextReset.getTime() - now.getTime());
  const hours = Math.floor(remainingMs / (1000 * 60 * 60));
  const minutes = Math.floor((remainingMs % (1000 * 60 * 60)) / (1000 * 60));

  return {
    active: true,
    remainingMs,
    remainingFormatted: `Resets in ${hours}h ${minutes}m (00:00 IST)`,
    expiresAt: nextReset,
    eligibleCanonicalModels: DAILY_FREE_ELIGIBLE_MODELS,
    dailyAllowanceTokens: DAILY_FREE_ALLOWANCE_TOKENS,
    tokensConsumedToday: 0,
    tokensRemainingToday: DAILY_FREE_ALLOWANCE_TOKENS,
  };
}

// Retain compatibility helper for existing imports
export function isPromotionActive(activatedAt: Date | string | null): PromotionStatusResult {
  return checkPromotionStatus(activatedAt);
}

export function isPromotionalModel(modelId: string): boolean {
  return isStrictlyPromotionalEligible(modelId);
}

// ── Formatters ──
export function formatPricingDisplay(
  inputUsd: number,
  outputUsd: number,
  currency: "USD" | "INR" = "USD",
  usdToInrRate = DEFAULT_USD_TO_INR_DISPLAY_RATE
): string {
  if (currency === "INR") {
    const inrIn = (inputUsd * usdToInrRate).toFixed(2);
    const inrOut = (outputUsd * usdToInrRate).toFixed(2);
    return `₹${inrIn} In | ₹${inrOut} Out`;
  }
  return `$${inputUsd.toFixed(2)} In | $${outputUsd.toFixed(2)} Out`;
}

export function formatCachedPricingDisplay(
  cachedUsd: number,
  currency: "USD" | "INR" = "USD",
  usdToInrRate = DEFAULT_USD_TO_INR_DISPLAY_RATE
): string {
  if (currency === "INR") {
    const inr = (cachedUsd * usdToInrRate).toFixed(2);
    return `₹${inr} Cached`;
  }
  return `$${cachedUsd.toFixed(2)} Cached`;
}
