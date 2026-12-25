/**
 * Authoritative ProRouter plan catalog.
 *
 * Single source of truth for plan pricing, model entitlements, rate limits,
 * allowance and fair-use copy. The database seed, API and web app all derive
 * from these definitions; admin settings can still override allowances and
 * model lists at runtime.
 */

export const FREE_DAILY_TOKENS = 1_000_000;
export const FREE_QUOTA_TIMEZONE = "Asia/Kolkata";

/** Two designated free models included in the Free Developer plan. */
export const FREE_PLAN_MODELS = ["deepseek-v4.1-flash", "qwen3.8-27b"] as const;

/** Four verified ProRouter models included in Text Combo 4. */
export const COMBO_4_MODELS = [
  "prorouter/atlas-chat",
  "prorouter/axiom-reasoner",
  "prorouter/forge-coder",
  "prorouter/bolt-flash",
] as const;

/** Ten verified ProRouter models included in Text Combo 10 (superset of Combo 4). */
export const COMBO_10_MODELS = [
  ...COMBO_4_MODELS,
  "prorouter/euclid-math",
  "prorouter/quill-prose",
  "prorouter/beacon-research",
  "prorouter/sentinel-code",
  "prorouter/polyglot",
  "prorouter/sovereign",
] as const;

export const VERIFIED_CATALOG_MODELS = [...COMBO_10_MODELS] as const;

export type VerifiedCatalogModel = (typeof VERIFIED_CATALOG_MODELS)[number];

/** Default metered allowance values (paise). Tunable via admin settings. */
export const TEXT_COMBO_4_PRICE_PAISE = 10_000; // ₹100 / month
export const TEXT_COMBO_10_PRICE_PAISE = 30_000; // ₹300 / month
export const TEXT_COMBO_4_ANNUAL_PRICE_PAISE = 99_900; // ₹999 / year
export const TEXT_COMBO_10_ANNUAL_PRICE_PAISE = 299_900; // ₹2,999 / year
export const TEXT_COMBO_4_ALLOWANCE_PAISE = 6_000; // ₹60 metered allowance / month
export const TEXT_COMBO_10_ALLOWANCE_PAISE = 20_000; // ₹200 metered allowance / month
export const TEXT_COMBO_4_ANNUAL_ALLOWANCE_PAISE = TEXT_COMBO_4_ALLOWANCE_PAISE * 12; // ₹720 / year
export const TEXT_COMBO_10_ANNUAL_ALLOWANCE_PAISE = TEXT_COMBO_10_ALLOWANCE_PAISE * 12; // ₹2,400 / year

export const PLAN_SLUGS = {
  free: "free",
  combo4: "text-combo-4",
  combo10: "text-combo-10",
  combo4Annual: "text-combo-4-annual",
  combo10Annual: "text-combo-10-annual",
  business: "business",
  legacyCombo: "ai-text-combo",
} as const;

/** Public plan catalog (new sales). Legacy plans are grandfathered in the DB. */
export const PUBLIC_PLAN_SLUGS = [
  PLAN_SLUGS.free,
  PLAN_SLUGS.combo4,
  PLAN_SLUGS.combo10,
  PLAN_SLUGS.combo4Annual,
  PLAN_SLUGS.combo10Annual,
  PLAN_SLUGS.business,
] as const;

export const LEGACY_PLAN_SLUGS = ["starter", "ai-text-combo", "developer", "pro", "pro-unlimited"] as const;

export function annualSavingsPaise(monthlyPaise: number, annualPaise: number): {
  savingsPaise: number;
  savingsPercent: number;
} {
  const fullYear = monthlyPaise * 12;
  const savingsPaise = Math.max(0, fullYear - annualPaise);
  const savingsPercent = fullYear > 0 ? Math.round((savingsPaise / fullYear) * 1000) / 10 : 0;
  return { savingsPaise, savingsPercent };
}

export const ANNUAL_SAVINGS = {
  combo4: annualSavingsPaise(TEXT_COMBO_4_PRICE_PAISE, TEXT_COMBO_4_ANNUAL_PRICE_PAISE),
  combo10: annualSavingsPaise(TEXT_COMBO_10_PRICE_PAISE, TEXT_COMBO_10_ANNUAL_PRICE_PAISE),
} as const;

/** Auto routing aliases. Selection is implemented in the routing pipeline. */
export const AUTO_ROUTING_ALIASES = [
  "auto/free",
  "auto/fast",
  "auto/coding",
  "auto/reasoning",
  "auto/low-cost",
  "auto/best",
] as const;

export type AutoRoutingAlias = (typeof AUTO_ROUTING_ALIASES)[number];

export function isAutoRoutingAlias(identifier: string): boolean {
  const clean = identifier.trim().toLowerCase();
  return clean === "auto" || clean === "prorouter/auto" || (AUTO_ROUTING_ALIASES as readonly string[]).includes(clean);
}
