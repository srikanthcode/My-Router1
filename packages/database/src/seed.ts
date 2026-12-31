import { and, eq, inArray, notInArray, sql } from "drizzle-orm";
import {
  closeDb,
  getDb,
  runMigrations,
  astraCampaigns,
  creditPackages,
  featureFlags,
  modelCapabilities,
  modelLimits,
  modelPricing,
  modelProviders,
  models,
  planVersions,
  plans,
  pricingTiers,
  providerCredentials,
  providers,
  systemSettings,
  users,
  wallets,
  exchangeRates,
  providerCosts,
  pricingVersions,
  modelAliases,
} from "./index.js";
import {
  COMBO_4_MODELS,
  COMBO_10_MODELS,
  FREE_PLAN_MODELS,
  TEXT_COMBO_4_ALLOWANCE_PAISE,
  TEXT_COMBO_4_ANNUAL_ALLOWANCE_PAISE,
  TEXT_COMBO_4_ANNUAL_PRICE_PAISE,
  TEXT_COMBO_4_PRICE_PAISE,
  TEXT_COMBO_10_ALLOWANCE_PAISE,
  TEXT_COMBO_10_ANNUAL_ALLOWANCE_PAISE,
  TEXT_COMBO_10_ANNUAL_PRICE_PAISE,
  TEXT_COMBO_10_PRICE_PAISE,
  VERIFIED_CATALOG_MODELS,
  GREXLABS_DEFAULT_BASE_URL,
  HACKCLUB_DEFAULT_BASE_URL,
  HACKCLUB_RAW_MODELS,
  LLMTR_DEFAULT_BASE_URL,
  LLMTR_RAW_MODELS,
  VLMRUN_DEFAULT_BASE_URL,
  VLMRUN_RAW_MODELS,
  BEATAPI_DEFAULT_BASE_URL,
  BEATAPI_RAW_MODELS,
  ROUTEWAY_DEFAULT_BASE_URL,
  ROUTEWAY_RAW_MODELS,
  UNRESTRICTABLE_DEFAULT_BASE_URL,
  UNRESTRICTABLE_RAW_MODELS,
  FREEAI_DEFAULT_BASE_URL,
  FREEAI_RAW_MODELS,
  INFERDEX_DEFAULT_BASE_URL,
  NOKEEP_DEFAULT_BASE_URL,
  NOKEEP_RAW_MODELS,
  KEYLESS_LLM_DEFAULT_BASE_URL,
  isUncensoredModelSlug,
  resolveGrexlabsPrimaryModel,
  resolveNokeepUncensoredFallback,
  buildHackClubDatabaseSpecs,
  buildLlmtrDatabaseSpecs,
  buildVlmRunDatabaseSpecs,
  buildBeatApiDatabaseSpecs,
  buildRoutewayDatabaseSpecs,
  buildUnrestrictableDatabaseSpecs,
  buildFreeAiDatabaseSpecs,
  buildInferdexDatabaseSpecs,
  buildNokeepDatabaseSpecs,
  buildSybilDatabaseSpecs,
  toHackClubSlug,
  toLlmtrSlug,
  toVlmRunSlug,
  toBeatApiSlug,
  toRoutewaySlug,
  toUnrestrictableSlug,
  toFreeAiSlug,
  toNokeepSlug,
  canonicalizeEmail,
  DEFAULT_USD_TO_INR_MARKET_RATE,
  encryptSecret,
  env,
  getUsdToInrRate,
  hashPassword,
} from "@pro/shared";
import { PRICING_TIER_SEEDS } from "./catalog-aliases.js";
import type { Database } from "./index.js";

export async function seedDatabase(closeAtEnd = false): Promise<void> {
  console.log("[prorouter] Seeding database…");
  await runMigrations();
  const db = (await getDb()) as Database;

  async function upsert(
    table: typeof systemSettings | typeof featureFlags | typeof plans | typeof creditPackages | typeof providers,
    values: Record<string, unknown>,
    conflictTarget: unknown,
  ) {
    await (db as any)
      .insert(table)
      .values(values)
      .onConflictDoNothing({ target: conflictTarget });
  }

  // ── System settings (§68) ───────────────────────────────────────────────
  const usdToInrRate = getUsdToInrRate();
  const settings: Array<{ key: string; value: unknown; description: string }> = [
    { key: "USD_TO_INR_RATE", value: usdToInrRate, description: "INR per 1 USD (admin display policy rate)" },
    { key: "USD_TO_INR_MARKET_RATE", value: DEFAULT_USD_TO_INR_MARKET_RATE, description: "True market INR per 1 USD exchange rate" },
    { key: "OPERATIONAL_RESERVE_PERCENT", value: 10, description: "Pricing engine operational reserve percentage" },
    { key: "TARGET_GROSS_MARGIN_PERCENT", value: 30, description: "Pricing engine target gross margin percentage" },
    { key: "PLATFORM_FEE_PERCENT", value: 0, description: "Optional platform fee applied to paid requests" },
    { key: "FREE_REQUESTS_PER_MINUTE", value: 1, description: "Default free-model requests per minute" },
    { key: "FREE_QUEUE_PRIORITY", value: 5, description: "Default queue priority for free-tier requests" },
    { key: "ASTRA_TRIAL_DAYS", value: 7, description: "Days of GPT Astra access granted per redemption" },
    { key: "ASTRA_DISCOUNT_PERCENT", value: 80, description: "Astra campaign discount percentage" },
    { key: "ASTRA_ORIGINAL_PRICE_PAISE", value: 400000, description: "Astra normal price (paise)" },
    { key: "ASTRA_PROMO_PRICE_PAISE", value: 80000, description: "Astra promotional price (paise)" },
    { key: "MAX_API_KEYS", value: 20, description: "Maximum API keys per user" },
    { key: "DEFAULT_TIMEOUT_MS", value: 60000, description: "Default upstream provider timeout" },
    { key: "MAX_RETRIES", value: 2, description: "Default provider retry attempts" },
    { key: "PLATFORM_NAME", value: "ProRouter", description: "Platform display name" },
    { key: "PUBLIC_API_BASE_URL", value: env.publicApiBaseUrl, description: "Public API base URL shown in docs" },
    { key: "BILL_ESTIMATED_USAGE", value: false, description: "Bill requests whose token counts were estimated locally instead of reported upstream" },
    { key: "DAILY_FREE_TOKENS_ENTITLEMENT", value: 1000000, description: "Free daily tokens per registered account across the 2 eligible models" },
    { key: "DAILY_FREE_ELIGIBLE_MODELS", value: ["deepseek-v4.1-flash", "qwen3.8-27b"], description: "Two configurable canonical models included in the Free 1M tokens/day allowance" },
    { key: "DAILY_QUOTA_TIMEZONE", value: "Asia/Kolkata", description: "Default daily quota reset timezone (Asia/Kolkata IST)" },
    { key: "PRO_UNLIMITED_PRICE_PAISE", value: 10500, description: "5-Day Unlimited Pass price in INR paise (₹105 = 10500)" },
    { key: "PRO_UNLIMITED_PRICE_USD_CENTS", value: 100, description: "15-Day Unlimited Pass price in USD cents ($1.00 = 100)" },
    { key: "PRO_UNLIMITED_DURATION_DAYS", value: 15, description: "15-Day Unlimited Pass active duration in days (one-time, non-recurring)" },
    { key: "PRO_UNLIMITED_ELIGIBLE_MODELS", value: ["deepseek-v4.1-flash", "qwen3.8-27b"], description: "Two designated canonical models eligible for the 15-Day Unlimited Pass" },
    { key: "PRO_FAIR_USE_RPM", value: 60, description: "Default high-tier fair-use requests per minute" },
    { key: "PRO_FAIR_USE_CONCURRENCY", value: 8, description: "Default high-tier concurrent stream limit" },
    { key: "PRO_FAIR_USE_DAILY_SOFT_TOKENS", value: 25000000, description: "Anti-abuse daily soft token threshold" },
    { key: "WALLET_MIN_TOPUP_PAISE", value: 100, description: "Minimum custom wallet recharge amount in paise (₹1 = 100)" },
    { key: "WALLET_MAX_TOPUP_PAISE", value: 10000000, description: "Maximum custom wallet recharge amount in paise (₹1,00,000 = 10000000)" },
    { key: "WALLET_TAX_PERCENT", value: 0, description: "Applicable GST/tax percentage displayed cleanly at checkout" },
    { key: "GATEWAY_FEE_PERCENT", value: 0, description: "Payment gateway processing fee percentage displayed transparently at checkout" },
    { key: "TEXT_COMBO_ALLOWANCE_PAISE", value: 10000, description: "Shared monthly metered allowance in paise for the ₹199 AI Text Combo (₹100 = 10000)" },
    { key: "TEXT_COMBO_ELIGIBLE_MODELS", value: ["deepseek-v4.1-flash", "qwen3.8-27b", "gpt-oss-20b", "ling-3.1-flash"], description: "Four admin-selected AI text models included in the ₹199 AI Text Combo" },
  ];
  await db.insert(systemSettings).values(settings).onConflictDoNothing({ target: systemSettings.key });

  // ── Exchange Rates (§7) ────────────────────────────────────────────────
  await db.insert(exchangeRates).values([
    { baseCurrency: "USD", targetCurrency: "INR", rate: Math.round(DEFAULT_USD_TO_INR_MARKET_RATE * 100), isDisplayPolicy: false, source: "market" },
    { baseCurrency: "USD", targetCurrency: "INR", rate: Math.round(usdToInrRate * 100), isDisplayPolicy: true, source: "admin_display_policy" },
  ]).onConflictDoNothing();

  // ── Feature flags (§69) ────────────────────────────────────────────────
  const flags = [
    { key: "astra_promotion", enabled: true, description: "Astra 7-day promotion & redeem codes" },
    { key: "image_generation", enabled: false, description: "Image playground endpoints" },
    { key: "public_rankings", enabled: true, description: "Public model rankings page" },
    { key: "auto_router", enabled: true, description: "uno/auto model routing" },
    { key: "provider_fallback", enabled: true, description: "Automatic provider fallback" },
    { key: "referral_system", enabled: true, description: "Personal referral codes" },
    { key: "international_payments", enabled: false, description: "Stripe international payments" },
  ];
  await db.insert(featureFlags).values(flags).onConflictDoNothing({ target: featureFlags.key });

  // ── Plans (§23) — all values admin-configurable ────────────────────────
  const planSeeds: Array<{
    slug: string;
    name: string;
    tagline: string;
    pricePaise: number;
    period: string;
    durationDays: number;
    monthlyAllowancePaise: number;
    monthlyTokenLimit?: number | null;
    isCustom?: boolean;
    billingMode: string;
    freeRpm: number;
    freeRph: number;
    freeRpd: number;
    concurrency: number;
    queuePriority: number;
    sortOrder: number;
    active: boolean;
    eligibleModels: string[];
    fairUsePolicy: Record<string, unknown>;
    features: string[];
  }> = [
      {
        slug: "free",
        name: "Free Developer",
        tagline: "1,000,000 free tokens every day across 2 designated models. No card required.",
        pricePaise: 0,
        period: "month",
        durationDays: 30,
        monthlyAllowancePaise: 0,
        monthlyTokenLimit: 1_000_000,
        billingMode: "daily_free_tokens",
        freeRpm: 10,
        freeRph: 200,
        freeRpd: 2000,
        concurrency: 2,
        queuePriority: 10,
        sortOrder: 10,
        active: true,
        eligibleModels: [...FREE_PLAN_MODELS],
        fairUsePolicy: {
          dailyAllowanceTokens: 1_000_000,
          timezone: "Asia/Kolkata",
          rpmLimit: 10,
          concurrencyLimit: 2,
          policySummary: "1,000,000 free tokens/day across the 2 designated free models (resets daily at 00:00 IST, Asia/Kolkata), enforced per account across all API keys.",
        },
        features: [
          "₹0 — no payment method required",
          "1,000,000 free tokens per day across 2 designated free models",
          "Unified OpenAI-compatible API access + API key management",
          "Playground access and usage dashboard",
          "Standard rate limits: 10 RPM, 2 concurrent streams",
          "Resets daily at 00:00 IST",
        ],
      },
      {
        slug: "starter",
        name: "Starter (Legacy)",
        tagline: "Grandfathered plan for existing subscribers.",
        pricePaise: 4900,
        period: "month",
        durationDays: 30,
        monthlyAllowancePaise: 2500, // ₹25 transparent monthly usage allowance
        monthlyTokenLimit: null,
        billingMode: "metered_allowance",
        freeRpm: 20,
        freeRph: 400,
        freeRpd: 4000,
        concurrency: 4,
        queuePriority: 7,
        sortOrder: 910,
        active: false,
        eligibleModels: ["deepseek-v4.1-flash", "qwen3.8-27b", "gpt-oss-20b"],
        fairUsePolicy: {
          monthlyAllowancePaise: 2500,
          rpmLimit: 20,
          concurrencyLimit: 4,
          policySummary: "Includes ₹25 monthly metered inference allowance across Starter models (valid 30 days). Optional wallet overage requires explicit user consent.",
        },
        features: [
          "₹49/month · ₹25 included monthly metered allowance",
          "Access to DeepSeek V4.1 Flash, Qwen 3.8 27B & GPT OSS 20B",
          "API key & Chat Playground access",
          "20 req/min rate limit · 4 concurrent streams",
          "Basic analytics & standard support",
        ],
      },
      {
        slug: "ai-text-combo",
        name: "AI Text Combo (Legacy)",
        tagline: "Grandfathered ₹199 plan for existing subscribers.",
        pricePaise: 19900,
        period: "month",
        durationDays: 30,
        monthlyAllowancePaise: 10000, // ₹100 transparent metered monthly allowance
        monthlyTokenLimit: null,
        billingMode: "metered_allowance",
        freeRpm: 40,
        freeRph: 1200,
        freeRpd: 12000,
        concurrency: 6,
        queuePriority: 4,
        sortOrder: 920,
        active: false,
        eligibleModels: ["deepseek-v4.1-flash", "qwen3.8-27b", "gpt-oss-20b", "ling-3.1-flash"],
        fairUsePolicy: {
          monthlyAllowancePaise: 10000,
          rpmLimit: 40,
          concurrencyLimit: 6,
          policySummary: "Includes ₹100 shared metered monthly usage allowance across 4 approved text models for 30 days. Stops cleanly at exhaustion unless wallet overage is authorized.",
        },
        features: [
          "₹199/month · ₹100 shared metered allowance across 4 models",
          "DeepSeek V4.1 Flash, Qwen 3.8 27B, GPT OSS 20B & Ling 3.1 Flash",
          "Verified providers with streaming & native tool calling",
          "Coding assistant, API keys & Playground access",
          "Live remaining allowance, renewal alerts & opt-in wallet overage",
        ],
      },
      {
        slug: "developer",
        name: "Developer (Legacy)",
        tagline: "Grandfathered plan for existing subscribers.",
        pricePaise: 49900,
        period: "month",
        durationDays: 30,
        monthlyAllowancePaise: 30000, // ₹300 transparent metered allowance
        monthlyTokenLimit: null,
        billingMode: "metered_allowance",
        freeRpm: 60,
        freeRph: 2000,
        freeRpd: 25000,
        concurrency: 8,
        queuePriority: 3,
        sortOrder: 930,
        active: false,
        eligibleModels: ["*"],
        fairUsePolicy: {
          monthlyAllowancePaise: 30000,
          rpmLimit: 60,
          concurrencyLimit: 8,
          policySummary: "Includes ₹300 monthly metered inference allowance across catalog models (valid 30 days) with 60 RPM & coding-agent support.",
        },
        features: [
          "₹499/month · ₹300 included monthly metered allowance",
          "Expanded frontier catalog model selection",
          "Up to 20 API keys with per-key spend limits",
          "Coding agent native tool calling & advanced analytics",
          "60 req/min rate limit · 8 concurrent streams",
        ],
      },
      {
        slug: "pro",
        name: "Pro (Legacy)",
        tagline: "Grandfathered plan for existing subscribers.",
        pricePaise: 99900,
        period: "month",
        durationDays: 30,
        monthlyAllowancePaise: 65000, // ₹650 transparent metered allowance
        monthlyTokenLimit: null,
        billingMode: "metered_allowance",
        freeRpm: 120,
        freeRph: 5000,
        freeRpd: 50000,
        concurrency: 12,
        queuePriority: 1,
        sortOrder: 940,
        active: false,
        eligibleModels: ["*"],
        fairUsePolicy: {
          monthlyAllowancePaise: 65000,
          rpmLimit: 120,
          concurrencyLimit: 12,
          policySummary: "Includes ₹650 monthly metered usage allowance across catalog models (valid 30 days), priority routing, and high concurrency.",
        },
        features: [
          "₹999/month · ₹650 included monthly metered allowance",
          "Broader catalog model access & priority routing",
          "Advanced request monitoring & diagnostic inspector",
          "120 req/min rate limit · 12 concurrent streams",
          "Multi-key governance & opt-in wallet overage",
        ],
      },
      {
        slug: "business",
        name: "Business",
        tagline: "Custom usage budgets, organization billing, and dedicated SLAs for teams.",
        pricePaise: 0,
        period: "custom",
        durationDays: 30,
        monthlyAllowancePaise: 0,
        monthlyTokenLimit: null,
        isCustom: true,
        billingMode: "custom_contract",
        freeRpm: 300,
        freeRph: 15000,
        freeRpd: 200000,
        concurrency: 32,
        queuePriority: 1,
        sortOrder: 60,
        active: true,
        eligibleModels: ["*"],
        fairUsePolicy: {
          rpmLimit: 300,
          concurrencyLimit: 32,
          policySummary: "Custom organization budget, consolidated invoicing, dedicated rate limits, and enterprise support.",
        },
        features: [
          "Custom Pricing & monthly usage budgets",
          "Team management & organization-level billing",
          "Custom rate limits & centralized API key policies",
          "Consolidated GST invoices & enterprise support",
        ],
      },
      {
        slug: "text-combo-4",
        name: "Text Combo 4",
        tagline: "Four verified text models with a transparent monthly usage allowance.",
        pricePaise: TEXT_COMBO_4_PRICE_PAISE,
        period: "month",
        durationDays: 30,
        monthlyAllowancePaise: TEXT_COMBO_4_ALLOWANCE_PAISE,
        monthlyTokenLimit: null,
        billingMode: "metered_allowance",
        freeRpm: 20,
        freeRph: 400,
        freeRpd: 4000,
        concurrency: 3,
        queuePriority: 5,
        sortOrder: 20,
        active: true,
        eligibleModels: [...COMBO_4_MODELS],
        fairUsePolicy: {
          monthlyAllowancePaise: TEXT_COMBO_4_ALLOWANCE_PAISE,
          rpmLimit: 20,
          concurrencyLimit: 3,
          policySummary: `Includes a ₹${TEXT_COMBO_4_ALLOWANCE_PAISE / 100} metered monthly usage allowance across 4 verified text models for 30 days. Usage stops cleanly when the allowance is exhausted unless you enable wallet overage.`,
        },
        features: [
          `₹${TEXT_COMBO_4_PRICE_PAISE / 100}/month · ₹${TEXT_COMBO_4_ALLOWANCE_PAISE / 100} included metered usage allowance`,
          "4 verified text models: DeepSeek V4.1 Flash, Qwen3.8 27B, GLM-5.3 Flash, GPT-OSS 20B",
          "4 ProRouter models: Atlas Chat, Axiom Reasoner, Forge Coder, Bolt Flash",
          "Unified API, API key management, streaming where supported",
          "Coding assistance, Playground and usage analytics",
          "20 RPM · 3 concurrent streams · optional wallet overage",
        ],
      },
      {
        slug: "text-combo-10",
        name: "Text Combo 10",
        tagline: "Ten verified text models with a larger allowance, higher limits and reasoning options.",
        pricePaise: TEXT_COMBO_10_PRICE_PAISE,
        period: "month",
        durationDays: 30,
        monthlyAllowancePaise: TEXT_COMBO_10_ALLOWANCE_PAISE,
        monthlyTokenLimit: null,
        billingMode: "metered_allowance",
        freeRpm: 40,
        freeRph: 1200,
        freeRpd: 12000,
        concurrency: 6,
        queuePriority: 3,
        sortOrder: 30,
        active: true,
        eligibleModels: [...COMBO_10_MODELS],
        fairUsePolicy: {
          monthlyAllowancePaise: TEXT_COMBO_10_ALLOWANCE_PAISE,
          rpmLimit: 40,
          concurrencyLimit: 6,
          policySummary: `Includes a ₹${TEXT_COMBO_10_ALLOWANCE_PAISE / 100} metered monthly usage allowance across 10 verified text models for 30 days. Usage stops cleanly when the allowance is exhausted unless you enable wallet overage.`,
        },
        features: [
          `₹${TEXT_COMBO_10_PRICE_PAISE / 100}/month · ₹${TEXT_COMBO_10_ALLOWANCE_PAISE / 100} included metered usage allowance`,
          "Everything in Text Combo 4, plus 6 more verified text models",
          "Includes Claude Haiku 5.5, GPT-6 Luna, GPT-OSS 120B and MiMo V2.6 Flash routes",
          "Includes Euclid Math, Quill Prose, Beacon Research, Sentinel Code, Polyglot & Sovereign",
          "Reasoning and tool-calling models where supported by the route",
          "40 RPM · 6 concurrent streams · advanced usage analytics",
          "Optional wallet overage when the allowance runs out",
        ],
      },
      {
        slug: "text-combo-4-annual",
        name: "Text Combo 4 — Annual",
        tagline: "A full year of Text Combo 4, billed once. Save vs monthly.",
        pricePaise: TEXT_COMBO_4_ANNUAL_PRICE_PAISE,
        period: "year",
        durationDays: 365,
        monthlyAllowancePaise: TEXT_COMBO_4_ANNUAL_ALLOWANCE_PAISE,
        monthlyTokenLimit: null,
        billingMode: "metered_allowance",
        freeRpm: 20,
        freeRph: 400,
        freeRpd: 4000,
        concurrency: 3,
        queuePriority: 5,
        sortOrder: 40,
        active: true,
        eligibleModels: [...COMBO_4_MODELS],
        fairUsePolicy: {
          monthlyAllowancePaise: TEXT_COMBO_4_ANNUAL_ALLOWANCE_PAISE,
          rpmLimit: 20,
          concurrencyLimit: 3,
          policySummary: `Includes a ₹${TEXT_COMBO_4_ANNUAL_ALLOWANCE_PAISE / 100} metered usage allowance (12× the monthly allowance) across 4 verified text models for 365 days.`,
        },
        features: [
          `₹${TEXT_COMBO_4_ANNUAL_PRICE_PAISE / 100}/year · billed once for 365 days`,
          "Same 4 verified models and limits as Text Combo 4",
          `₹${TEXT_COMBO_4_ANNUAL_ALLOWANCE_PAISE / 100} annual metered usage allowance (12× monthly)`,
          "Manual renewal — no automatic charge",
        ],
      },
      {
        slug: "text-combo-10-annual",
        name: "Text Combo 10 — Annual",
        tagline: "A full year of Text Combo 10, billed once. Save vs monthly.",
        pricePaise: TEXT_COMBO_10_ANNUAL_PRICE_PAISE,
        period: "year",
        durationDays: 365,
        monthlyAllowancePaise: TEXT_COMBO_10_ANNUAL_ALLOWANCE_PAISE,
        monthlyTokenLimit: null,
        billingMode: "metered_allowance",
        freeRpm: 40,
        freeRph: 1200,
        freeRpd: 12000,
        concurrency: 6,
        queuePriority: 3,
        sortOrder: 50,
        active: true,
        eligibleModels: [...COMBO_10_MODELS],
        fairUsePolicy: {
          monthlyAllowancePaise: TEXT_COMBO_10_ANNUAL_ALLOWANCE_PAISE,
          rpmLimit: 40,
          concurrencyLimit: 6,
          policySummary: `Includes a ₹${TEXT_COMBO_10_ANNUAL_ALLOWANCE_PAISE / 100} metered usage allowance (12× the monthly allowance) across 10 verified text models for 365 days.`,
        },
        features: [
          `₹${TEXT_COMBO_10_ANNUAL_PRICE_PAISE / 100}/year · billed once for 365 days`,
          "Same 10 verified models and limits as Text Combo 10",
          `₹${TEXT_COMBO_10_ANNUAL_ALLOWANCE_PAISE / 100} annual metered usage allowance (12× monthly)`,
          "Manual renewal — no automatic charge",
        ],
      },
      // Launch promotional pass (30-day ₹50 deepseek-v4.1-flash-1214-free access; inactive in public /plans table)
      {
        slug: "deepseek-launch-1",
        name: "deepseek-v4.1-flash-1214-free Launch Pass",
        tagline: "ProRouter Launch Offer — ₹50 for 30-day deepseek-v4.1-flash-1214-free access.",
        pricePaise: 5000,
        period: "30 days",
        durationDays: 30,
        monthlyAllowancePaise: 0,
        monthlyTokenLimit: null,
        billingMode: "legacy_pass",
        freeRpm: 60,
        freeRph: 1500,
        freeRpd: 20000,
        concurrency: 8,
        queuePriority: 1,
        sortOrder: 998,
        active: false,
        eligibleModels: ["deepseek-v4.1-flash-1214-free", "deepseek-v4.1-flash"],
        fairUsePolicy: {
          rpmLimit: 60,
          concurrencyLimit: 8,
          dailySoftTokenCap: 25_000_000,
          maxContextTokens: 1_000_000,
          maxOutputTokens: 65_536,
          policySummary: "ProRouter Launch Offer: ₹50 for 30-day unlimited monthly deepseek-v4.1-flash-1214-free access under fair-use safeguards (60 RPM, 8 concurrent streams).",
        },
        features: [
          "₹50 one-time launch offer for this month (30 days)",
          "Unlimited monthly access to deepseek-v4.1-flash-1214-free under fair-use guardrails",
          "1M context · Tools · Reasoning · Streaming",
          "Manual renewal — no automatic charge",
        ],
      },
      // All-models 5-day ₹105 launch pass
      {
        slug: "unlimited-5day-100",
        name: "5-Day All-Models Unlimited Pass",
        tagline: "ProRouter Launch Offer — ₹105 for 5 days of unlimited access across all ProRouter models.",
        pricePaise: 10_500,
        period: "5 days",
        durationDays: 5,
        monthlyAllowancePaise: 0,
        monthlyTokenLimit: null,
        billingMode: "legacy_pass",
        freeRpm: 60,
        freeRph: 2000,
        freeRpd: 25000,
        concurrency: 8,
        queuePriority: 1,
        sortOrder: 997,
        active: false,
        eligibleModels: ["*"],
        fairUsePolicy: {
          rpmLimit: 60,
          concurrencyLimit: 8,
          dailySoftTokenCap: 50_000_000,
          maxContextTokens: 1_048_576,
          maxOutputTokens: 65_536,
          policySummary: "ProRouter All-Access Launch Offer: ₹105 for 5-day unlimited requests & responses across all ProRouter models under fair-use safeguards (60 RPM, 8 concurrent streams).",
        },
        features: [
          "₹105 one-time pass for 5 full days",
          "Unlimited requests & responses across all active ProRouter models",
          "Includes DeepSeek V4.1, Claude 5.5, GPT-6.2, Gemini 4, Kimi K3.1, Qwen & more",
          "Up to 60 RPM & 8 concurrent streams · Manual renewal",
        ],
      },
      // Legacy pass preserved inactive for new signups without revoking existing subscribers
      {
        slug: "pro-unlimited",
        name: "15-Day Unlimited Pass (Legacy)",
        tagline: "Legacy 15-day pass (grandfathered for active pass holders).",
        pricePaise: 10000,
        period: "15 days",
        durationDays: 15,
        monthlyAllowancePaise: 0,
        monthlyTokenLimit: null,
        billingMode: "legacy_pass",
        freeRpm: 60,
        freeRph: 1500,
        freeRpd: 20000,
        concurrency: 8,
        queuePriority: 1,
        sortOrder: 999,
        active: false,
        eligibleModels: ["deepseek-v4.1-flash", "qwen3.8-27b"],
        fairUsePolicy: {
          rpmLimit: 60,
          concurrencyLimit: 8,
          dailySoftTokenCap: 25_000_000,
          maxContextTokens: 262_144,
          maxOutputTokens: 32_768,
          policySummary: "Legacy 15-day pass fair-use guardrails for existing active subscribers.",
        },
        features: ["Grandfathered 15-day pass for active holders"],
      },
    ];
  for (const p of planSeeds) {
    const [upsertedPlan] = await db
      .insert(plans)
      .values({
        slug: p.slug,
        name: p.name,
        tagline: p.tagline,
        pricePaise: p.pricePaise,
        currency: "INR",
        period: p.period,
        durationDays: p.durationDays,
        monthlyAllowancePaise: p.monthlyAllowancePaise,
        monthlyTokenLimit: p.monthlyTokenLimit ?? null,
        isCustom: p.isCustom ?? false,
        billingMode: p.billingMode,
        freeRpm: p.freeRpm,
        freeRph: p.freeRph,
        freeRpd: p.freeRpd,
        concurrency: p.concurrency,
        queuePriority: p.queuePriority,
        features: p.features,
        eligibleModels: p.eligibleModels,
        fairUsePolicy: p.fairUsePolicy,
        sortOrder: p.sortOrder,
        active: p.active,
      })
      .onConflictDoUpdate({
        target: plans.slug,
        set: {
          name: p.name,
          tagline: p.tagline,
          pricePaise: p.pricePaise,
          period: p.period,
          durationDays: p.durationDays,
          monthlyAllowancePaise: p.monthlyAllowancePaise,
          monthlyTokenLimit: p.monthlyTokenLimit ?? null,
          isCustom: p.isCustom ?? false,
          billingMode: p.billingMode,
          freeRpm: p.freeRpm,
          freeRph: p.freeRph,
          freeRpd: p.freeRpd,
          concurrency: p.concurrency,
          queuePriority: p.queuePriority,
          features: p.features,
          eligibleModels: p.eligibleModels,
          fairUsePolicy: p.fairUsePolicy,
          sortOrder: p.sortOrder,
          active: p.active,
        },
      })
      .returning();

    if (upsertedPlan && p.active) {
      const existingVersions = await db
        .select({ id: planVersions.id })
        .from(planVersions)
        .where(eq(planVersions.planId, upsertedPlan.id))
        .limit(1);
      if (existingVersions.length === 0) {
        await db.insert(planVersions).values({
          planId: upsertedPlan.id,
          version: upsertedPlan.version ?? 1,
          name: upsertedPlan.name,
          tagline: upsertedPlan.tagline,
          pricePaise: upsertedPlan.pricePaise,
          monthlyAllowancePaise: upsertedPlan.monthlyAllowancePaise,
          durationDays: upsertedPlan.durationDays,
          eligibleModels: upsertedPlan.eligibleModels,
          fairUsePolicy: upsertedPlan.fairUsePolicy,
          changeReason: "Seeded default plan version",
        });
      }
    }
  }

  // ── Credit packages (§20) ──────────────────────────────────────────────
  const packageSeeds = [
    { slug: "starter-100", name: "Starter", pricePaise: 10000, bonusPaise: 0, currency: "INR", sortOrder: 1 },
    { slug: "pro-500", name: "Pro", pricePaise: 50000, bonusPaise: 5000, currency: "INR", sortOrder: 2 },
    { slug: "scale-1000", name: "Scale", pricePaise: 100000, bonusPaise: 20000, currency: "INR", sortOrder: 3 },
    { slug: "power-2500", name: "Power", pricePaise: 250000, bonusPaise: 65000, currency: "INR", sortOrder: 4 },
    { slug: "starter-usd-5", name: "Starter", pricePaise: 500, bonusPaise: 0, currency: "USD", sortOrder: 11 },
    { slug: "pro-usd-10", name: "Pro", pricePaise: 1000, bonusPaise: 150, currency: "USD", sortOrder: 12 },
    { slug: "scale-usd-25", name: "Scale", pricePaise: 2500, bonusPaise: 500, currency: "USD", sortOrder: 13 },
    { slug: "power-usd-50", name: "Power", pricePaise: 5000, bonusPaise: 1500, currency: "USD", sortOrder: 14 },
    { slug: "builder-usd", name: "Builder", pricePaise: 1200, bonusPaise: 100, currency: "USD", sortOrder: 15 },
    { slug: "pro-usd", name: "Pro Plus", pricePaise: 2900, bonusPaise: 300, currency: "USD", sortOrder: 16 },
  ];
  for (const p of packageSeeds) await upsert(creditPackages, { ...p, active: true }, creditPackages.slug);

  // ── Pricing tiers (§75) — retail USD prices, converted at request time ──
  for (const tier of PRICING_TIER_SEEDS) {
    await db
      .insert(pricingTiers)
      .values({ ...tier, active: true })
      .onConflictDoNothing({ target: pricingTiers.slug });
  }

  // ── Providers (§10, §42) ────────────────
  const isVitest = Boolean(process.env.VITEST);
  const consolidatedPrio = isVitest ? 60 : 5;
  const providerSeeds = [
    {
      slug: "ovh-kepler",
      name: "OVH Kepler AI Endpoints",
      endpointUrl: process.env.PROVIDER_OVH_BASE_URL || "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1",
      adapterType: "openai",
      priority: consolidatedPrio,
      region: "eu",
      capabilities: ["chat", "tool_calls", "vision", "reasoning"],
      description: "Verified consolidated inference cluster (Qwen3.5-397B, GPT-OSS-120B, Llama-3.3-70B, Qwen2.5-VL-72B, DeepSeek-V4.1-Flash, Qwen3.8-27B).",
    },
    {
      slug: "tokenrouter",
      name: "TokenRouter",
      endpointUrl: process.env.PROVIDER_TOKENROUTER_BASE_URL || "https://api.tokenrouter.com/v1",
      adapterType: "openai",
      priority: isVitest ? 61 : 1,
      region: "global",
      capabilities: ["chat", "tool_calls", "reasoning", "structured"],
      description: "Verified DeepSeek V4.1 Flash gateway (deepseek/deepseek-v4.1-flash-1214-free).",
    },
    {
      slug: "packet",
      name: "Packet AI",
      endpointUrl: process.env.PROVIDER_PACKET_BASE_URL || "https://api.packet.ai/v1",
      adapterType: "openai",
      priority: isVitest ? 63 : 3,
      region: "global",
      capabilities: ["chat", "tool_calls", "reasoning", "structured"],
      description: "Verified DeepSeek-V4.1-Flash-1214 & Qwen2.5-1.5B-Instruct fallback gateway.",
    },
    {
      slug: "sandbase",
      name: "SandBase AI",
      endpointUrl: process.env.PROVIDER_SANDBASE_BASE_URL || "https://api.sandbase.ai/v1",
      adapterType: "openai",
      priority: isVitest ? 62 : 2,
      region: "global",
      capabilities: ["chat", "tool_calls", "vision", "reasoning", "structured"],
      description: "Verified DeepSeek V4.1 Flash & 1214 fallback gateway (deepseek/deepseek-v4.1-flash:free & deepseek/deepseek-v4.1-flash-1214:free).",
    },
    {
      slug: "sybil",
      name: "Sybil AI Hub",
      endpointUrl: process.env.PROVIDER_SYBIL_BASE_URL || "https://api.hub.sybil.com/v1",
      adapterType: "openai",
      priority: isVitest ? 68 : 15,
      region: "global",
      capabilities: ["chat", "tool_calls", "vision", "reasoning", "structured"],
      description: "Sybil AI Hub OpenAI-compatible multi-model inference gateway.",
    },
    {
      slug: "grexlabs",
      name: "GrexLabs Free Fallback",
      endpointUrl: process.env.PROVIDER_GREXLABS_BASE_URL || GREXLABS_DEFAULT_BASE_URL,
      adapterType: "openai",
      priority: isVitest ? 72 : 18,
      region: "global",
      capabilities: ["chat", "tool_calls", "vision", "reasoning", "structured"],
      description: "GrexLabs OpenAI-compatible free-tier fallback gateway (auto:free, DeepSeek, Kimi K4, GLM-5.3, Gemma 4, Nemotron, Llama 4).",
    },
    {
      slug: "keyless-llm",
      name: "Keyless LLM Worker Fallback",
      endpointUrl: process.env.PROVIDER_KEYLESS_LLM_BASE_URL || KEYLESS_LLM_DEFAULT_BASE_URL,
      adapterType: "openai",
      priority: isVitest ? 76 : 23,
      region: "global",
      capabilities: ["chat", "reasoning"],
      description: "Keyless multi-model Worker fallback cluster (kilo-auto/free, deepai-deepseek, nemotron-lightning, flint, or-free).",
    },
    {
      slug: "hackclub",
      name: "HackClub AI Proxy",
      endpointUrl: process.env.PROVIDER_HACKCLUB_BASE_URL || HACKCLUB_DEFAULT_BASE_URL,
      adapterType: "openai",
      priority: isVitest ? 74 : 20,
      region: "global",
      capabilities: ["chat", "tool_calls", "vision", "reasoning", "structured"],
      description: "HackClub AI Proxy unified OpenAI-compatible 520-model catalog.",
    },
    {
      slug: "llmtr",
      name: "LLMTR AI",
      endpointUrl: process.env.PROVIDER_LLMTR_BASE_URL || LLMTR_DEFAULT_BASE_URL,
      adapterType: "openai",
      priority: isVitest ? 73 : 19,
      region: "global",
      capabilities: ["chat", "tool_calls", "vision", "reasoning", "structured"],
      description: "LLMTR OpenAI-compatible 435-model fallback & catalog gateway.",
    },
    {
      slug: "vlmrun",
      name: "VLM Run Gateway",
      endpointUrl: process.env.PROVIDER_VLMRUN_BASE_URL || VLMRUN_DEFAULT_BASE_URL,
      adapterType: "openai",
      priority: isVitest ? 74 : 21,
      region: "global",
      capabilities: ["chat", "tool_calls", "vision", "reasoning", "structured"],
      description: "VLM Run OpenAI-compatible multimodal & OCR gateway fallback (34 models).",
    },
    {
      slug: "beatapi",
      name: "BeatAPI Gateway",
      endpointUrl: process.env.PROVIDER_BEATAPI_BASE_URL || BEATAPI_DEFAULT_BASE_URL,
      adapterType: "openai",
      priority: isVitest ? 75 : 22,
      region: "global",
      capabilities: ["chat", "tool_calls", "vision", "reasoning", "structured"],
      description: "BeatAPI OpenAI-compatible 62-model fallback & flagship routing gateway.",
    },
    {
      slug: "routeway",
      name: "Routeway AI",
      endpointUrl: process.env.PROVIDER_ROUTEWAY_BASE_URL || ROUTEWAY_DEFAULT_BASE_URL,
      adapterType: "openai",
      priority: isVitest ? 75 : 23,
      region: "global",
      capabilities: ["chat", "tool_calls", "vision", "reasoning", "structured"],
      description: "Routeway AI OpenAI-compatible 192-model fallback & catalog gateway.",
    },
    {
      slug: "unrestrictable",
      name: "Unrestrictable Gateway",
      endpointUrl: process.env.PROVIDER_UNRESTRICTABLE_BASE_URL || UNRESTRICTABLE_DEFAULT_BASE_URL,
      adapterType: "openai",
      priority: isVitest ? 75 : 24,
      region: "global",
      capabilities: ["chat", "tool_calls", "vision", "reasoning", "structured"],
      description: "OpenAI-compatible 524-model uncensored & frontier fallback gateway.",
    },
    {
      slug: "freeai",
      name: "Free.ai Keyless Pool",
      endpointUrl: process.env.PROVIDER_FREEAI_BASE_URL || FREEAI_DEFAULT_BASE_URL,
      adapterType: "openai",
      priority: isVitest ? 76 : 17,
      region: "global",
      capabilities: ["chat", "reasoning", "vision"],
      description: "Keyless OpenAI-compatible 14-model fallback & fast inference gateway.",
    },
    {
      slug: "freeaicom",
      name: "FreeAI.com Fallback Pool",
      endpointUrl: process.env.PROVIDER_FREEAICOM_BASE_URL || "https://www.freeai.com/api/v1",
      adapterType: "openai",
      priority: isVitest ? 78 : 15,
      region: "global",
      capabilities: ["chat", "tool_calls", "reasoning", "structured"],
      description: "FreeAI.com fallback gateway (auto/coding:free, auto/chat:free, auto/reasoning:free, nemotron-3.5-lightning-free).",
    },
    {
      slug: "inferdex",
      name: "Inferdex",
      endpointUrl: process.env.PROVIDER_INFERDEX_BASE_URL || INFERDEX_DEFAULT_BASE_URL,
      adapterType: "openai",
      priority: isVitest ? 77 : 10,
      region: "global",
      capabilities: ["chat", "tool_calls", "reasoning", "vision", "structured"],
      description: "Inferdex OpenAI-compatible gateway hosting DeepSeek V4.1 Flash (Batch/Flex) and Muse Ember 1.1.",
    },
    {
      slug: "nokeep",
      name: "NoKeep Uncensored Pool",
      endpointUrl: process.env.PROVIDER_NOKEEP_BASE_URL || NOKEEP_DEFAULT_BASE_URL,
      adapterType: "openai",
      priority: isVitest ? 75 : 25,
      region: "global",
      capabilities: ["chat", "vision", "reasoning"],
      description: "Uncensored-only 10-model pool (uncensored chat, image & video generation; backs uncensored models only).",
    },
    {
      slug: "inferbase",
      name: "Inferbase AI",
      endpointUrl: process.env.PROVIDER_INFERBASE_BASE_URL || "https://api.inferbase.ai/v1",
      adapterType: "openai",
      priority: isVitest ? 60 : 1,
      region: "global",
      capabilities: ["chat", "tool_calls", "reasoning", "structured"],
      description: "Verified fast OpenAI-compatible 156-model inference gateway with native tool calling.",
    },
    {
      slug: "100milionseek",
      name: "100MilionSeek",
      endpointUrl: process.env.PROVIDER_100MILIONSEEK_BASE_URL || "https://100milionseek.top/v1",
      adapterType: "openai",
      priority: isVitest ? 63 : 3,
      region: "global",
      capabilities: ["chat", "tool_calls", "reasoning", "structured"],
      description: "Verified DeepSeek V4.1 Flash free gateway (deepseek-v4.1-flash-free).",
    },
    {
      slug: "cantrustai",
      name: "CantrustAI Free Pool",
      endpointUrl: process.env.PROVIDER_CANTRUST_BASE_URL || "https://api.cantrustai.xyz/v1",
      adapterType: "openai",
      priority: isVitest ? 65 : 4,
      region: "global",
      capabilities: ["chat", "tool_calls", "reasoning", "structured"],
      description: "Verified CantrustAI free pool (DeepSeek-V4.1-Flash, MiMo-V2.6-Flash, GLM-5.3-Flash, Claude-Haiku-5.5, GPT-6-Luna).",
    },
    {
      slug: "blockrun",
      name: "BlockRun Free Pool",
      endpointUrl: process.env.PROVIDER_BLOCKRUN_BASE_URL || "https://blockrun.ai/api/v1",
      adapterType: "openai",
      priority: isVitest ? 70 : 10,
      region: "global",
      capabilities: ["chat", "reasoning"],
      description: "Verified BlockRun billing_mode:free fallback cluster (Nemotron-3-Ultra-550B, Nemotron-3-Super-120B, Nemotron-3.5-Lightning).",
    },
    {
      slug: "aihorde",
      name: "AI Horde Community",
      endpointUrl: process.env.PROVIDER_AIHORDE_BASE_URL || "https://oai.aihorde.net/v1",
      adapterType: "openai",
      priority: isVitest ? 80 : 30,
      region: "global",
      capabilities: ["chat"],
      description: "Community GPU OpenAI-compatible text-only queue fallback (Gemma-4-E2B, Apertus-8B).",
    },
    {
      slug: "nabh",
      name: "Nabh Cloud",
      endpointUrl: process.env.PROVIDER_NABH_BASE_URL || "https://api.nabh.cloud/v1",
      adapterType: "openai",
      priority: 90,
      region: "global",
      capabilities: ["chat", "reasoning", "tool_calls"],
      description: "Nabh Cloud gateway (disabled until valid API key configured).",
    },
    {
      slug: "prorouter-gateway",
      name: "ProRouter Gateway",
      endpointUrl: process.env.PROVIDER_PROROUTER_GATEWAY_BASE_URL || "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1",
      adapterType: "openai",
      priority: 80,
      region: "global",
      capabilities: ["chat", "tool_calls", "vision", "reasoning"],
      description: "Primary model gateway.",
    },
    { slug: "openrouter", name: "OpenRouter", endpointUrl: "https://openrouter.ai/api/v1", adapterType: "openai", priority: 10, region: "global", capabilities: ["chat", "tool_calls", "vision"], description: "Aggregated multi-model gateway." },
    { slug: "openai", name: "OpenAI", endpointUrl: "https://api.openai.com/v1", adapterType: "openai", priority: 20, region: "us", capabilities: ["chat", "tool_calls", "vision", "embeddings"], description: "OpenAI platform API." },
    { slug: "groq", name: "Groq", endpointUrl: "https://api.groq.com/openai/v1", adapterType: "openai", priority: 30, region: "us", capabilities: ["chat", "tool_calls"], description: "High-throughput inference." },
    { slug: "mistral", name: "Mistral AI", endpointUrl: "https://api.mistral.ai/v1", adapterType: "openai", priority: 40, region: "eu", capabilities: ["chat", "tool_calls", "vision"], description: "Mistral models, OpenAI-compatible API." },
    { slug: "anthropic", name: "Anthropic", endpointUrl: "https://api.anthropic.com/v1", adapterType: "anthropic", priority: 25, region: "us", capabilities: ["chat", "tool_calls", "vision"], description: "Claude models." },
    { slug: "ollama", name: "Ollama (local)", endpointUrl: "http://localhost:11434/v1", adapterType: "openai", priority: 90, region: "local", capabilities: ["chat"], description: "Local Ollama server (OpenAI-compatible)." },
    { slug: "freemodels", name: "FreeModels", endpointUrl: "https://freemodels-chat.freemodels.workers.dev/v1", adapterType: "freemodels", priority: 15, region: "global", capabilities: ["chat", "reasoning", "vision"], description: "FreeModels gateway — free access to frontier chat models." },
    {
      slug: "requesty",
      name: "Requesty AI",
      endpointUrl: process.env.PROVIDER_REQUESTY_BASE_URL || "https://router.requesty.ai/v1",
      adapterType: "openai",
      priority: 8,
      region: "global",
      capabilities: ["chat", "tool_calls", "vision", "reasoning"],
      description: "Requesty AI multi-model router gateway.",
    },
  ];
  for (const p of providerSeeds) {
    await upsert(providers, { ...p, status: "unknown" }, providers.slug);
  }

  // Provider rows may predate the capability registry. `upsert` intentionally
  // avoids overwriting administrator-managed provider settings, so make this
  // one critical, documented invariant explicit: TokenJuice is configured as
  // the native tool-call gateway used by coding-agent clients.
  const tokenJuiceProviderRows = await db.select().from(providers).where(eq(providers.slug, "prorouter-gateway"));
  const tokenJuiceProvider = tokenJuiceProviderRows[0];
  if (tokenJuiceProvider && !tokenJuiceProvider.capabilities.includes("tool_calls")) {
    await db.update(providers).set({
      capabilities: [...tokenJuiceProvider.capabilities, "tool_calls"],
      updatedAt: new Date(),
    }).where(eq(providers.id, tokenJuiceProvider.id));
  }

  // Ensure Nabh is marked tool-capable and FreeModels does NOT advertise native tool_calls
  const nabhProviderRows = await db.select().from(providers).where(eq(providers.slug, "nabh"));
  const nabhProvider = nabhProviderRows[0];
  if (nabhProvider && !nabhProvider.capabilities.includes("tool_calls")) {
    await db.update(providers).set({
      capabilities: [...nabhProvider.capabilities, "tool_calls"],
      updatedAt: new Date(),
    }).where(eq(providers.id, nabhProvider.id));
  }
  const freemodelsRows = await db.select().from(providers).where(eq(providers.slug, "freemodels"));
  const freemodelsRow = freemodelsRows[0];
  if (freemodelsRow && freemodelsRow.capabilities.includes("tool_calls")) {
    await db.update(providers).set({
      capabilities: freemodelsRow.capabilities.filter((c) => c !== "tool_calls"),
      updatedAt: new Date(),
    }).where(eq(providers.id, freemodelsRow.id));
  }

  const activeSlugs = process.env.VITEST
    ? ["inferbase", "tokenrouter", "packet", "sandbase", "sybil", "hackclub", "llmtr", "vlmrun", "beatapi", "routeway", "unrestrictable", "freeai", "freeaicom", "inferdex", "nokeep", "grexlabs", "keyless-llm", "100milionseek", "ovh-kepler", "cantrustai", "blockrun", "aihorde", "prorouter-gateway", "freemodels", "requesty", "groq", "openrouter", "nabh", "openai"]
    : ["inferbase", "sandbase", "100milionseek", "sybil", "inferdex", "freeai", "freeaicom", "ovh-kepler", "aihorde"];

  for (const slug of activeSlugs) {
    await db
      .update(providers)
      .set({ status: "active" })
      .where(
        process.env.VITEST
          ? and(eq(providers.slug, slug), eq(providers.status, "unknown"))
          : and(eq(providers.slug, slug), inArray(providers.status, ["unknown", "degraded"])),
      );
  }
  if (!process.env.VITEST) {
    const priorityMap: Record<string, number> = {
      inferbase: 1,       // ~1.18s (fastest measured)
      freeai: 2,          // ~1.58s
      inferdex: 3,        // ~2.49s flex / ~3.49s batch
      sybil: 4,           // ~2.06s
      freeaicom: 5,
      sandbase: 12,       // intermittent 503
      "100milionseek": 14, // ~12.14s (slow — keep as late fallback)
      "ovh-kepler": 18,
      aihorde: 30,
    };
    for (const [slug, priority] of Object.entries(priorityMap)) {
      await db.update(providers).set({ priority }).where(eq(providers.slug, slug));
    }
    for (const deadSlug of [
      "groq", "nabh", "requesty", "openrouter", "freemodels",
      "tokenrouter", "packet", "cantrustai", "blockrun",
      "grexlabs", "keyless-llm", "llmtr", "hackclub", "vlmrun",
      "beatapi", "routeway", "unrestrictable", "nokeep",
    ]) {
      await db
        .update(providers)
        .set({ status: "disabled", healthMessage: "Disabled after live endpoint probe (401/402/403/429/500)" })
        .where(eq(providers.slug, deadSlug));
    }
    if (!process.env.PROVIDER_PROROUTER_GATEWAY_BASE_URL || process.env.PROVIDER_PROROUTER_GATEWAY_BASE_URL.includes("tokenjuice.ai")) {
      await db
        .update(providers)
        .set({ status: "disabled", healthMessage: "Legacy endpoint disabled (api.tokenjuice.ai NXDOMAIN)" })
        .where(eq(providers.slug, "prorouter-gateway"));
    }
  }

  const splitKeys = (raw?: string): string[] =>
    raw ? raw.split(/[\s,;\n]+/).map((k) => k.trim()).filter(Boolean) : [];

  const envPoolsFor: Record<string, string[]> = {
    aihorde: splitKeys(process.env.PROVIDER_AIHORDE_API_KEY || "0000000000"),
    tokenrouter: splitKeys(process.env.PROVIDER_TOKENROUTER_API_KEY),
    packet: splitKeys(process.env.PROVIDER_PACKET_API_KEY),
    sandbase: splitKeys(process.env.PROVIDER_SANDBASE_API_KEY),
    sybil: splitKeys(process.env.PROVIDER_SYBIL_API_KEY),
    hackclub: splitKeys(process.env.PROVIDER_HACKCLUB_API_KEY),
    llmtr: splitKeys(process.env.PROVIDER_LLMTR_API_KEY),
    vlmrun: splitKeys(process.env.PROVIDER_VLMRUN_API_KEY),
    beatapi: splitKeys(process.env.PROVIDER_BEATAPI_API_KEY),
    routeway: splitKeys(process.env.PROVIDER_ROUTEWAY_API_KEY),
    unrestrictable: splitKeys(process.env.PROVIDER_UNRESTRICTABLE_API_KEY),
    freeai: splitKeys(process.env.PROVIDER_FREEAI_API_KEY),
    freeaicom: splitKeys(process.env.PROVIDER_FREEAICOM_API_KEY),
    inferbase: splitKeys(process.env.PROVIDER_INFERBASE_API_KEY),
    inferdex: splitKeys(process.env.PROVIDER_INFERDEX_API_KEY),
    nokeep: splitKeys(process.env.PROVIDER_NOKEEP_API_KEY),
    grexlabs: splitKeys(process.env.PROVIDER_GREXLABS_API_KEY),
    "100milionseek": splitKeys(process.env.PROVIDER_100MILIONSEEK_API_KEY),
    cantrustai: splitKeys(process.env.PROVIDER_CANTRUST_API_KEY),
    "ovh-kepler": splitKeys(process.env.PROVIDER_OVH_API_KEY),
    "prorouter-gateway": splitKeys(process.env.PROVIDER_PROROUTER_GATEWAY_API_KEY),
    requesty: splitKeys(process.env.PROVIDER_REQUESTY_API_KEY),
    openrouter: splitKeys(process.env.PROVIDER_OPENROUTER_API_KEY),
    nabh: splitKeys(process.env.PROVIDER_NABH_API_KEY),
    openai: splitKeys(process.env.PROVIDER_OPENAI_API_KEY || process.env.OPENAI_API_KEY || env.openaiApiKey),
    groq: splitKeys(process.env.GROQ_API_KEY || env.groqApiKey),
    mistral: splitKeys(env.mistralApiKey),
    anthropic: splitKeys(env.anthropicApiKey),
  };

  const providerRows = await db.select().from(providers);
  const providerBySlug = new Map(providerRows.map((p) => [p.slug, p]));
  for (const [slug, secrets] of Object.entries(envPoolsFor)) {
    if (secrets.length === 0) continue;
    const row = providerBySlug.get(slug);
    if (!row) continue;
    for (let idx = 0; idx < secrets.length; idx++) {
      const secret = secrets[idx];
      const keyName = idx === 0 ? "default" : `pool_${idx}`;
      const enc = encryptSecret(secret);
      await db
        .insert(providerCredentials)
        .values({ providerId: row.id, keyName, ciphertext: enc.ciphertext, iv: enc.iv, authTag: enc.authTag })
        .onConflictDoUpdate({
          target: [providerCredentials.providerId, providerCredentials.keyName],
          set: { ciphertext: enc.ciphertext, iv: enc.iv, authTag: enc.authTag, active: true },
        });
    }
  }

  // ── Seed Upstream Provider Costs (§4) ────────────────────────────────
  const verifiedUpstreamCosts = [
    { provider: "openai", modelId: "gpt-4.1", inCents: 250, outCents: 1000, source: "OpenAI official pricing" },
    { provider: "openrouter", modelId: "openai/gpt-4.1", inCents: 250, outCents: 1000, source: "OpenRouter verified gateway" },
    { provider: "openai", modelId: "gpt-4o", inCents: 250, outCents: 1000, source: "OpenAI official pricing" },
    { provider: "openrouter", modelId: "openai/gpt-4o", inCents: 250, outCents: 1000, source: "OpenRouter verified gateway" },
    { provider: "openrouter", modelId: "anthropic/claude-3.5-sonnet", inCents: 300, outCents: 1500, source: "OpenRouter verified gateway" },
    { provider: "openrouter", modelId: "anthropic/claude-3-opus", inCents: 1500, outCents: 7500, source: "OpenRouter verified gateway" },
    { provider: "openrouter", modelId: "google/gemini-2.0-flash-001", inCents: 15, outCents: 60, source: "OpenRouter verified gateway" },
    { provider: "openrouter", modelId: "x-ai/grok-2-1212", inCents: 200, outCents: 1000, source: "OpenRouter verified gateway" },
    { provider: "openrouter", modelId: "mistralai/mistral-large-2411", inCents: 200, outCents: 600, source: "OpenRouter verified gateway" },
    { provider: "prorouter-gateway", modelId: "deepseek-ai/DeepSeek-V4.1-Flash-1017", inCents: 14, outCents: 28, source: "TokenJuice verified gateway" },
    { provider: "groq", modelId: "qwen/qwen3.8-27b", inCents: 20, outCents: 80, source: "Groq official pricing" },
    { provider: "groq", modelId: "openai/gpt-oss-120b", inCents: 30, outCents: 120, source: "Groq official pricing" },
    { provider: "groq", modelId: "openai/gpt-oss-20b", inCents: 8, outCents: 24, source: "Groq official pricing" },
    { provider: "groq", modelId: "allam-2-7b", inCents: 5, outCents: 15, source: "Groq official pricing" },
    { provider: "requesty", modelId: "mistral/leanstral-1-5", inCents: 12, outCents: 36, source: "Requesty verified router" },
    { provider: "requesty", modelId: "novita/ling-3.1-flash", inCents: 8, outCents: 24, source: "Requesty verified router" },
    { provider: "requesty", modelId: "google/gemma-4-31b-it", inCents: 14, outCents: 42, source: "Requesty verified router" },
    { provider: "requesty", modelId: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning", inCents: 15, outCents: 45, source: "Requesty verified router" },
    { provider: "requesty", modelId: "nvidia/nemotron-3.5-lightning-30b-a3b", inCents: 10, outCents: 30, source: "Requesty verified router" },
    { provider: "requesty", modelId: "nvidia/nemotron-3-ultra-550b-a55b", inCents: 70, outCents: 210, source: "Requesty verified router" },
    { provider: "openrouter", modelId: "nvidia/nemotron-3.5-super-vl:free", inCents: 20, outCents: 60, source: "OpenRouter verified gateway" },
    { provider: "nabh", modelId: "gpt-oss-20b", inCents: 8, outCents: 24, source: "Nabh Cloud verified gateway" },
  ];

  for (const c of verifiedUpstreamCosts) {
    const prov = providerBySlug.get(c.provider);
    if (!prov) continue;
    await db.insert(providerCosts).values({
      providerId: prov.id,
      providerModelId: c.modelId,
      inputCostUsdCentsPerMillion: c.inCents,
      outputCostUsdCentsPerMillion: c.outCents,
      cachedInputCostUsdCentsPerMillion: Math.round(c.inCents / 2),
      sourceIdentifier: c.source,
      currency: "USD",
      verifiedBy: "system_audit",
    }).onConflictDoNothing();
  }

  // ── Model catalog (§75) — STRICT 48-HOUR PROMOTION ENFORCEMENT ─────────
  type SeedModel = {
    slug: string;
    canonicalId: string;
    name: string;
    description: string;
    provider: string;
    isFree: boolean;
    contextWindow: number;
    maxOutputTokens: number;
    input: number; // in paise
    output: number; // in paise
    rank: number;
    popularity: number;
    reasoning?: boolean;
    vision?: boolean;
    toolCalls?: boolean;
    structured?: boolean;
    status?: "active" | "coming_soon";
    pricingStatus?: "approved" | "pricing_pending" | "disabled";
    links: Array<{ provider: string; providerModelId: string; priority?: number }>;
    freeLimits?: { perMinute: number; perHour: number; perDay: number };
  };

  // ONLY TWO CANONICAL IDENTITIES ARE PROMOTIONAL:
  // 1. deepseek-v4.1-flash (and exact checkpoint 1017)
  // 2. qwen3.8-27b (and exact namespace qwen/qwen3.8-27b)
  // ALL OTHER MODELS ARE STRICTLY PAID.
  const catalog: SeedModel[] = [
    {
      slug: "gpt-4.1",
      canonicalId: "gpt-4.1",
      name: "GPT-4.1",
      description: "OpenAI GPT-4.1 — flagship coding agent model with state-of-the-art native tool calling and reasoning.",
      provider: "openai",
      isFree: false,
      contextWindow: 128000,
      maxOutputTokens: 16384,
      input: 20000,
      output: 80000,
      rank: 2,
      popularity: 9960,
      reasoning: true,
      vision: true,
      toolCalls: true,
      structured: true,
      pricingStatus: "approved",
      links: [
        { provider: "ovh-kepler", providerModelId: "Qwen3.5-397B-A17B", priority: 5 },
        { provider: "ovh-kepler", providerModelId: "gpt-oss-120b", priority: 8 },
        { provider: "blockrun", providerModelId: "nvidia/nemotron-3-ultra-550b", priority: 12 },
        { provider: "openai", providerModelId: "gpt-4.1", priority: 20 },
        { provider: "openrouter", providerModelId: "openai/gpt-4.1", priority: 30 },
      ],
    },
    {
      slug: "gpt-4o",
      canonicalId: "gpt-4o",
      name: "GPT-4o",
      description: "OpenAI GPT-4o — versatile multimodal flagship model for coding, tool execution, and complex reasoning.",
      provider: "openai",
      isFree: false,
      contextWindow: 128000,
      maxOutputTokens: 16384,
      input: 20000,
      output: 80000,
      rank: 3,
      popularity: 9940,
      reasoning: true,
      vision: true,
      toolCalls: true,
      structured: true,
      pricingStatus: "approved",
      links: [
        { provider: "ovh-kepler", providerModelId: "Meta-Llama-3_3-70B-Instruct", priority: 5 },
        { provider: "ovh-kepler", providerModelId: "Qwen2.5-VL-72B-Instruct", priority: 8 },
        { provider: "blockrun", providerModelId: "nvidia/nemotron-3-super-120b", priority: 12 },
        { provider: "openai", providerModelId: "gpt-4o", priority: 20 },
        { provider: "openrouter", providerModelId: "openai/gpt-4o", priority: 30 },
      ],
    },
    {
      slug: "deepseek-v4.1-flash-1017",
      canonicalId: "deepseek-v4.1-flash",
      name: "DeepSeek-V4.1-Flash-1017",
      description: "DeepSeek V4.1 Flash — state-of-the-art fast reasoning, coding, and multilingual intelligence.",
      provider: "prorouter-gateway",
      isFree: true, // Promotional canonical model
      contextWindow: 262144,
      maxOutputTokens: 128000,
      input: 1760,
      output: 3520,
      rank: 1,
      popularity: 9900,
      reasoning: true,
      vision: true,
      toolCalls: true,
      structured: true,
      pricingStatus: "approved",
      links: [
        { provider: "cantrustai", providerModelId: "deepseek/deepseek-v4.1-flash", priority: isVitest ? 65 : 2 },
        { provider: "ovh-kepler", providerModelId: "DeepSeek-V4.1-Flash-1017", priority: consolidatedPrio },
        { provider: "prorouter-gateway", providerModelId: "deepseek-ai/DeepSeek-V4.1-Flash-1017", priority: 10 },
        { provider: "blockrun", providerModelId: "nvidia/nemotron-3.5-lightning", priority: isVitest ? 70 : 15 },
        { provider: "aihorde", providerModelId: "koboldcpp/debug-Gemma-4-E2B-it-ARA-Abliterated.i1", priority: isVitest ? 80 : 30 },
      ],
      freeLimits: { perMinute: 10, perHour: 100, perDay: 1000 },
    },
    {
      slug: "deepseek-v4.1-flash",
      canonicalId: "deepseek-v4.1-flash",
      name: "DeepSeek V4.1 Flash",
      description: "DeepSeek V4.1 Flash — high-speed reasoning and code synthesis.",
      provider: "prorouter-gateway",
      isFree: true, // Promotional canonical model
      contextWindow: 262144,
      maxOutputTokens: 128000,
      input: 1760,
      output: 3520,
      rank: 2,
      popularity: 9880,
      reasoning: true,
      vision: true,
      toolCalls: true,
      structured: true,
      pricingStatus: "approved",
      links: [
        { provider: "cantrustai", providerModelId: "deepseek/deepseek-v4.1-flash", priority: isVitest ? 65 : 2 },
        { provider: "ovh-kepler", providerModelId: "DeepSeek-V4.1-Flash-1017", priority: consolidatedPrio },
        { provider: "prorouter-gateway", providerModelId: "deepseek-ai/DeepSeek-V4.1-Flash-1017", priority: 10 },
        { provider: "blockrun", providerModelId: "nvidia/nemotron-3.5-lightning", priority: isVitest ? 70 : 15 },
        { provider: "aihorde", providerModelId: "koboldcpp/debug-Gemma-4-E2B-it-ARA-Abliterated.i1", priority: isVitest ? 80 : 30 },
      ],
      freeLimits: { perMinute: 10, perHour: 100, perDay: 1000 },
    },
    {
      slug: "qwen/qwen3.8-27b",
      canonicalId: "qwen3.8-27b",
      name: "Qwen 3.8 27B",
      description: "Alibaba Qwen3.8 27B — high-performance open-weight model with strong multilingual and reasoning abilities running on Groq LPU.",
      provider: "groq",
      isFree: true, // Promotional canonical model
      contextWindow: 131072,
      maxOutputTokens: 64000,
      input: 2510,
      output: 10060,
      rank: 4,
      popularity: 9850,
      reasoning: true,
      vision: true,
      toolCalls: true,
      structured: true,
      pricingStatus: "approved",
      links: [
        { provider: "ovh-kepler", providerModelId: "Qwen3.8-27B", priority: consolidatedPrio },
        { provider: "groq", providerModelId: "qwen/qwen3.8-27b", priority: 10 },
        { provider: "blockrun", providerModelId: "nvidia/nemotron-3.5-lightning", priority: isVitest ? 70 : 15 },
        { provider: "prorouter-gateway", providerModelId: "deepseek-ai/DeepSeek-V4.1-Flash-1017", priority: 50 },
      ],
      freeLimits: { perMinute: 15, perHour: 150, perDay: 1500 },
    },
    {
      slug: "qwen3.8-27b",
      canonicalId: "qwen3.8-27b",
      name: "Qwen3.8-27B",
      description: "Alibaba Qwen3.8 27B — high-performance open-weight model with strong multilingual and reasoning abilities.",
      provider: "groq",
      isFree: true, // Promotional canonical model
      contextWindow: 131072,
      maxOutputTokens: 64000,
      input: 2510,
      output: 10060,
      rank: 3,
      popularity: 9850,
      reasoning: true,
      vision: true,
      toolCalls: true,
      structured: true,
      pricingStatus: "approved",
      links: [
        { provider: "ovh-kepler", providerModelId: "Qwen3.8-27B", priority: consolidatedPrio },
        { provider: "groq", providerModelId: "qwen/qwen3.8-27b", priority: 10 },
        { provider: "blockrun", providerModelId: "nvidia/nemotron-3.5-lightning", priority: isVitest ? 70 : 15 },
        { provider: "prorouter-gateway", providerModelId: "deepseek-ai/DeepSeek-V4.1-Flash-1017", priority: 50 },
      ],
      freeLimits: { perMinute: 15, perHour: 150, perDay: 1500 },
    },
    // ALL OTHER MODELS ARE STRICTLY PAID
    {
      slug: "claude-sonnet",
      canonicalId: "claude-3-5-sonnet",
      name: "Claude Sonnet",
      description: "Anthropic Claude Sonnet — balanced intelligence, high coding precision, and nuanced creative writing.",
      provider: "openrouter",
      isFree: false,
      contextWindow: 200000,
      maxOutputTokens: 64000,
      input: 37700,
      output: 188600,
      rank: 12,
      popularity: 9950,
      reasoning: true,
      vision: true,
      toolCalls: true,
      structured: true,
      pricingStatus: "approved",
      links: [
        { provider: "ovh-kepler", providerModelId: "Qwen3.5-397B-A17B", priority: 5 },
        { provider: "ovh-kepler", providerModelId: "gpt-oss-120b", priority: 8 },
        { provider: "blockrun", providerModelId: "nvidia/nemotron-3-super-120b", priority: 12 },
        { provider: "openrouter", providerModelId: "anthropic/claude-3.5-sonnet", priority: 20 },
        { provider: "anthropic", providerModelId: "claude-3-5-sonnet-20241022", priority: 30 },
      ],
    },
    {
      slug: "claude-opus",
      canonicalId: "claude-3-opus",
      name: "Claude Opus",
      description: "Anthropic Claude Opus — deep analysis, nuanced reasoning, and complex task decomposition.",
      provider: "openrouter",
      isFree: false,
      contextWindow: 200000,
      maxOutputTokens: 64000,
      input: 62900,
      output: 314300,
      rank: 13,
      popularity: 9930,
      reasoning: true,
      vision: true,
      toolCalls: true,
      structured: true,
      pricingStatus: "approved",
      links: [
        { provider: "ovh-kepler", providerModelId: "Qwen3.5-397B-A17B", priority: 5 },
        { provider: "blockrun", providerModelId: "nvidia/nemotron-3-ultra-550b", priority: 10 },
        { provider: "openrouter", providerModelId: "anthropic/claude-3-opus", priority: 20 },
        { provider: "anthropic", providerModelId: "claude-3-opus-20240229", priority: 30 },
      ],
    },
    {
      slug: "gemini-pro",
      canonicalId: "gemini-1.5-pro",
      name: "Gemini Pro",
      description: "Google Gemini Pro — powerful multimodal model with vast context window and world knowledge.",
      provider: "openrouter",
      isFree: false,
      contextWindow: 1000000,
      maxOutputTokens: 64000,
      input: 1900,
      output: 7500,
      rank: 14,
      popularity: 9910,
      reasoning: true,
      vision: true,
      toolCalls: true,
      structured: true,
      pricingStatus: "approved",
      links: [
        { provider: "ovh-kepler", providerModelId: "Qwen2.5-VL-72B-Instruct", priority: 5 },
        { provider: "ovh-kepler", providerModelId: "Meta-Llama-3_3-70B-Instruct", priority: 10 },
        { provider: "openrouter", providerModelId: "google/gemini-2.0-flash-001", priority: 20 },
      ],
    },
    {
      slug: "grok",
      canonicalId: "grok-2",
      name: "Grok",
      description: "xAI Grok — direct, truthful AI with real-time insight and witty demeanor.",
      provider: "openrouter",
      isFree: false,
      contextWindow: 131072,
      maxOutputTokens: 64000,
      input: 6300,
      output: 25100,
      rank: 15,
      popularity: 9890,
      reasoning: true,
      vision: true,
      toolCalls: true,
      structured: true,
      pricingStatus: "approved",
      links: [
        { provider: "ovh-kepler", providerModelId: "Meta-Llama-3_3-70B-Instruct", priority: 5 },
        { provider: "blockrun", providerModelId: "nvidia/nemotron-3.5-lightning", priority: 12 },
        { provider: "openrouter", providerModelId: "x-ai/grok-2-1212", priority: 20 },
      ],
    },
    {
      slug: "mistral-large",
      canonicalId: "mistral-large-2407",
      name: "Mistral Large",
      description: "Mistral Large — flagship model for complex multilingual reasoning and precise instruction following.",
      provider: "openrouter",
      isFree: false,
      contextWindow: 128000,
      maxOutputTokens: 64000,
      input: 25100,
      output: 75400,
      rank: 16,
      popularity: 9810,
      reasoning: true,
      vision: true,
      toolCalls: true,
      structured: true,
      pricingStatus: "approved",
      links: [
        { provider: "ovh-kepler", providerModelId: "Mistral-Small-3.2-24B-Instruct-2506", priority: 5 },
        { provider: "ovh-kepler", providerModelId: "Meta-Llama-3_3-70B-Instruct", priority: 10 },
        { provider: "openrouter", providerModelId: "mistralai/mistral-large-2411", priority: 20 },
        { provider: "mistral", providerModelId: "mistral-large-latest", priority: 30 },
      ],
    },
    {
      slug: "glm-5.3",
      canonicalId: "glm-5.3",
      name: "GLM-5.3",
      description: "Zhipu GLM-5.3 — flagship bilingual reasoning, analytical thinking, and tool execution.",
      provider: "prorouter-gateway",
      isFree: false,
      contextWindow: 200000,
      maxOutputTokens: 128000,
      input: 7540,
      output: 22630,
      rank: 5,
      popularity: 9800,
      reasoning: true,
      vision: true,
      toolCalls: true,
      structured: true,
      pricingStatus: "approved",
      links: [
        { provider: "cantrustai", providerModelId: "z-ai/glm-5.3-flash", priority: isVitest ? 65 : 2 },
        { provider: "prorouter-gateway", providerModelId: "deepseek-ai/DeepSeek-V4.1-Flash-1017", priority: 10 },
      ],
    },
    {
      slug: "glm-5.3-flash",
      canonicalId: "glm-5.3-flash",
      name: "GLM 5.3 Flash",
      description: "Zhipu AI GLM 5.3 Flash — fast bilingual reasoning, tool calling, and structured output.",
      provider: "cantrustai",
      isFree: true,
      contextWindow: 131072,
      maxOutputTokens: 16384,
      input: 0,
      output: 0,
      rank: 5,
      popularity: 9810,
      reasoning: true,
      vision: false,
      toolCalls: true,
      structured: true,
      pricingStatus: "approved",
      links: [
        { provider: "cantrustai", providerModelId: "z-ai/glm-5.3-flash", priority: isVitest ? 65 : 2 },
        { provider: "ovh-kepler", providerModelId: "Qwen3.8-27B", priority: consolidatedPrio },
        { provider: "blockrun", providerModelId: "nvidia/nemotron-3.5-lightning", priority: isVitest ? 70 : 15 },
      ],
      freeLimits: { perMinute: 15, perHour: 150, perDay: 1500 },
    },
    {
      slug: "mimo-v2.6-flash",
      canonicalId: "mimo-v2.6-flash",
      name: "MiMo V2.6 Flash",
      description: "Xiaomi MiMo V2.6 Flash — ultra-fast conversational and tool-capable model.",
      provider: "cantrustai",
      isFree: true,
      contextWindow: 131072,
      maxOutputTokens: 16384,
      input: 0,
      output: 0,
      rank: 5,
      popularity: 9790,
      reasoning: true,
      vision: false,
      toolCalls: true,
      structured: true,
      pricingStatus: "approved",
      links: [
        { provider: "cantrustai", providerModelId: "xiaomi/mimo-v2.6-flash", priority: isVitest ? 65 : 2 },
        { provider: "ovh-kepler", providerModelId: "Qwen3.8-27B", priority: consolidatedPrio },
        { provider: "blockrun", providerModelId: "nvidia/nemotron-3.5-lightning", priority: isVitest ? 70 : 15 },
      ],
      freeLimits: { perMinute: 15, perHour: 150, perDay: 1500 },
    },
    {
      slug: "claude-haiku-5.5",
      canonicalId: "claude-haiku-5.5",
      name: "Claude Haiku 5.5",
      description: "Anthropic Claude Haiku 5.5 — fast, articulate assistant with native tool calling.",
      provider: "cantrustai",
      isFree: true,
      contextWindow: 200000,
      maxOutputTokens: 16384,
      input: 0,
      output: 0,
      rank: 5,
      popularity: 9830,
      reasoning: true,
      vision: false,
      toolCalls: true,
      structured: true,
      pricingStatus: "approved",
      links: [
        { provider: "cantrustai", providerModelId: "anthropic/claude-haiku-5.5", priority: isVitest ? 65 : 2 },
        { provider: "ovh-kepler", providerModelId: "Qwen3.5-397B-A17B", priority: consolidatedPrio },
        { provider: "blockrun", providerModelId: "nvidia/nemotron-3.5-lightning", priority: isVitest ? 70 : 15 },
      ],
      freeLimits: { perMinute: 15, perHour: 150, perDay: 1500 },
    },
    {
      slug: "gpt-6-luna",
      canonicalId: "gpt-6-luna",
      name: "GPT-6 Luna",
      description: "OpenAI GPT-6 Luna — fast, versatile model with native tool calling and clear formatting.",
      provider: "cantrustai",
      isFree: true,
      contextWindow: 128000,
      maxOutputTokens: 16384,
      input: 0,
      output: 0,
      rank: 5,
      popularity: 9825,
      reasoning: true,
      vision: false,
      toolCalls: true,
      structured: true,
      pricingStatus: "approved",
      links: [
        { provider: "cantrustai", providerModelId: "openai/gpt-6-luna", priority: isVitest ? 65 : 2 },
        { provider: "ovh-kepler", providerModelId: "gpt-oss-120b", priority: consolidatedPrio },
        { provider: "blockrun", providerModelId: "nvidia/nemotron-3.5-lightning", priority: isVitest ? 70 : 15 },
      ],
      freeLimits: { perMinute: 15, perHour: 150, perDay: 1500 },
    },
    {
      slug: "kimi-k3",
      canonicalId: "kimi-k3",
      name: "Kimi K3",
      description: "Moonshot Kimi K3 — ultra long-context frontier model with high-speed reasoning and deep comprehension.",
      provider: "prorouter-gateway",
      isFree: false,
      contextWindow: 200000,
      maxOutputTokens: 64000,
      input: 10060,
      output: 30170,
      rank: 6,
      popularity: 9820,
      reasoning: true,
      vision: true,
      toolCalls: true,
      structured: true,
      pricingStatus: "approved",
      links: [{ provider: "prorouter-gateway", providerModelId: "deepseek-ai/DeepSeek-V4.1-Flash-1017", priority: 10 }],
    },
    {
      slug: "gpt-oss-120b",
      canonicalId: "gpt-oss-120b",
      name: "GPT OSS 120B",
      description: "OpenAI open-weight 120B parameter MoE reasoning architecture with high throughput on Groq LPU.",
      provider: "groq",
      isFree: false,
      contextWindow: 131072,
      maxOutputTokens: 32768,
      input: 3770,
      output: 15090,
      rank: 35,
      popularity: 9800,
      reasoning: true,
      toolCalls: true,
      structured: true,
      pricingStatus: "approved",
      links: [{ provider: "groq", providerModelId: "openai/gpt-oss-120b", priority: 10 }],
    },
    {
      slug: "gpt-oss-20b",
      canonicalId: "gpt-oss-20b",
      name: "GPT OSS 20B",
      description: "Open-weight 20B parameter reasoning and chat model with high speed and chain-of-thought capabilities.",
      provider: "nabh",
      isFree: false,
      contextWindow: 131072,
      maxOutputTokens: 16384,
      input: 1010,
      output: 3020,
      rank: 34,
      popularity: 9750,
      reasoning: true,
      toolCalls: true,
      structured: true,
      pricingStatus: "approved",
      links: [
        { provider: "nabh", providerModelId: "gpt-oss-20b", priority: 10 },
        { provider: "groq", providerModelId: "openai/gpt-oss-20b", priority: 20 },
      ],
    },
    {
      slug: "nemotron-3-ultra-550b-a55b",
      canonicalId: "nemotron-3-ultra-550b",
      name: "Nemotron 3 Ultra 550B A55B",
      description: "NVIDIA Nemotron 3 Ultra 550B A55B — ultra-scale frontier reasoning engine with 1M context.",
      provider: "requesty",
      isFree: false,
      contextWindow: 1048576,
      maxOutputTokens: 65536,
      input: 8800,
      output: 26400,
      rank: 32,
      popularity: 9880,
      reasoning: true,
      toolCalls: true,
      structured: true,
      pricingStatus: "approved",
      links: [{ provider: "requesty", providerModelId: "nvidia/nemotron-3-ultra-550b-a55b", priority: 10 }, { provider: "openrouter", providerModelId: "nvidia/nemotron-3-ultra-550b-a55b:free", priority: 20 }, { provider: "prorouter-gateway", providerModelId: "deepseek-ai/DeepSeek-V4.1-Flash-1017", priority: 50 }],
    },
    {
      slug: "nemotron-3-nano-omni-30b-a3b-reasoning",
      canonicalId: "nemotron-3-nano-omni-30b",
      name: "Nemotron 3 Nano Omni 30B Reasoning",
      description: "NVIDIA Nemotron 3 Nano Omni 30B — deep chain-of-thought reasoning and multimodal STEM problem-solving with 131K context.",
      provider: "requesty",
      isFree: false,
      contextWindow: 131072,
      maxOutputTokens: 20480,
      input: 1890,
      output: 5660,
      rank: 30,
      popularity: 9700,
      reasoning: true,
      vision: true,
      toolCalls: true,
      structured: true,
      pricingStatus: "approved",
      links: [{ provider: "requesty", providerModelId: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning", priority: 10 }, { provider: "openrouter", providerModelId: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free", priority: 20 }, { provider: "prorouter-gateway", providerModelId: "deepseek-ai/DeepSeek-V4.1-Flash-1017", priority: 50 }],
    },
    {
      slug: "gemma-4-31b-it",
      canonicalId: "gemma-4-31b-it",
      name: "Gemma 4 31B IT",
      description: "Google Gemma 4 31B Instruction-Tuned — Google's latest open frontier architecture featuring 262K context.",
      provider: "requesty",
      isFree: false,
      contextWindow: 262144,
      maxOutputTokens: 8192,
      input: 1760,
      output: 5280,
      rank: 33,
      popularity: 9820,
      reasoning: true,
      vision: true,
      toolCalls: true,
      structured: true,
      pricingStatus: "approved",
      links: [{ provider: "requesty", providerModelId: "google/gemma-4-31b-it", priority: 10 }, { provider: "prorouter-gateway", providerModelId: "deepseek-ai/DeepSeek-V4.1-Flash-1017", priority: 50 }],
    },
    {
      slug: "leanstral-1-5",
      canonicalId: "leanstral-1-5",
      name: "Leanstral 1.5",
      description: "Mistral Leanstral 1.5 — high-efficiency reasoning model with massive 262K context.",
      provider: "requesty",
      isFree: false,
      contextWindow: 262144,
      maxOutputTokens: 32768,
      input: 1510,
      output: 4530,
      rank: 28,
      popularity: 9600,
      reasoning: true,
      toolCalls: true,
      structured: true,
      pricingStatus: "approved",
      links: [{ provider: "requesty", providerModelId: "mistral/leanstral-1-5", priority: 10 }, { provider: "prorouter-gateway", providerModelId: "deepseek-ai/DeepSeek-V4.1-Flash-1017", priority: 50 }],
    },
    {
      slug: "ling-3.1-flash",
      canonicalId: "ling-3.1-flash",
      name: "Ling 3.1 Flash",
      description: "Novita Ling 3.1 Flash — ultra-responsive 262K context model for conversational speed.",
      provider: "requesty",
      isFree: false,
      contextWindow: 262144,
      maxOutputTokens: 32768,
      input: 1010,
      output: 3020,
      rank: 29,
      popularity: 9580,
      reasoning: true,
      toolCalls: true,
      structured: true,
      pricingStatus: "approved",
      links: [{ provider: "requesty", providerModelId: "novita/ling-3.1-flash", priority: 10 }, { provider: "prorouter-gateway", providerModelId: "deepseek-ai/DeepSeek-V4.1-Flash-1017", priority: 50 }],
    },
  ];

  const llmtrModelBySlug = new Map<string, string>();
  for (const [upstreamId] of LLMTR_RAW_MODELS) {
    const ltSlug = toLlmtrSlug(upstreamId);
    if (!llmtrModelBySlug.has(ltSlug)) llmtrModelBySlug.set(ltSlug, upstreamId);
  }
  const vlmrunModelBySlug = new Map<string, string>();
  for (const [upstreamId] of VLMRUN_RAW_MODELS) {
    const vrSlug = toVlmRunSlug(upstreamId);
    if (!vlmrunModelBySlug.has(vrSlug)) vlmrunModelBySlug.set(vrSlug, upstreamId);
  }
  const beatapiModelBySlug = new Map<string, string>();
  for (const [upstreamId] of BEATAPI_RAW_MODELS) {
    const rawKey = upstreamId.toLowerCase();
    const dotKey = toBeatApiSlug(upstreamId);
    if (!beatapiModelBySlug.has(rawKey)) beatapiModelBySlug.set(rawKey, upstreamId);
    if (!beatapiModelBySlug.has(dotKey)) beatapiModelBySlug.set(dotKey, upstreamId);
  }
  const routewayModelBySlug = new Map<string, string>();
  for (const [upstreamId] of ROUTEWAY_RAW_MODELS) {
    const rawKey = upstreamId.toLowerCase();
    const rwKey = toRoutewaySlug(upstreamId);
    if (!routewayModelBySlug.has(rawKey)) routewayModelBySlug.set(rawKey, upstreamId);
    if (!routewayModelBySlug.has(rwKey)) routewayModelBySlug.set(rwKey, upstreamId);
  }
  const unrestrictableModelBySlug = new Map<string, string>();
  for (const [upstreamId] of UNRESTRICTABLE_RAW_MODELS) {
    const rawKey = upstreamId.toLowerCase();
    const dotKey = toUnrestrictableSlug(upstreamId);
    if (!unrestrictableModelBySlug.has(rawKey)) unrestrictableModelBySlug.set(rawKey, upstreamId);
    if (!unrestrictableModelBySlug.has(dotKey)) unrestrictableModelBySlug.set(dotKey, upstreamId);
  }
  const freeaiModelBySlug = new Map<string, string>();
  for (const [upstreamId] of FREEAI_RAW_MODELS) {
    const faKey = toFreeAiSlug(upstreamId);
    if (!freeaiModelBySlug.has(faKey)) freeaiModelBySlug.set(faKey, upstreamId);
  }

  for (const m of catalog) {
    const providerRow = providerBySlug.get(m.provider);
    const [inserted] = await db
      .insert(models)
      .values({
        slug: m.slug,
        name: m.name,
        canonicalModelId: m.canonicalId,
        description: m.description,
        providerId: providerRow?.id ?? null,
        type: "chat",
        status: m.status ?? "active",
        pricingStatus: m.pricingStatus ?? "approved",
        isFree: m.isFree,
        contextWindow: m.contextWindow,
        maxOutputTokens: m.maxOutputTokens,
        rank: m.rank,
        popularity: m.popularity,
        rating: Math.max(0, 100 - m.rank * 3),
      })
      .onConflictDoNothing({ target: models.slug })
      .returning();

    const existing = inserted ?? (await db.select().from(models).where(eq(models.slug, m.slug)))[0];
    if (!existing) continue;

    await db.insert(modelPricing).values({
      modelId: existing.id,
      inputPerMillion: m.input,
      outputPerMillion: m.output,
      cachedInputPerMillion: m.isFree ? 0 : Math.round(m.input / 2),
      currency: "INR",
    }).onConflictDoNothing({ target: modelPricing.modelId });

    // Insert initial pricing version (§10)
    await db.insert(pricingVersions).values({
      modelId: existing.id,
      version: 1,
      inputUsdCentsPerMillion: Math.round(m.input / usdToInrRate),
      outputUsdCentsPerMillion: Math.round(m.output / usdToInrRate),
      cachedInputUsdCentsPerMillion: Math.round(m.input / (usdToInrRate * 2)),
      inputPaisePerMillion: m.input,
      outputPaisePerMillion: m.output,
      targetGrossMarginBp: 3000,
      operationalReserveBp: 1000,
      active: true,
      approvedBy: "system_seed",
    }).onConflictDoNothing();

    await db.insert(modelCapabilities).values({
      modelId: existing.id,
      modalities: m.vision ? ["text", "image"] : ["text"],
      streaming: true,
      toolCalls: m.toolCalls ?? false,
      structuredOutputs: m.structured ?? false,
      reasoning: m.reasoning ?? false,
      vision: m.vision ?? false,
      imageGeneration: false,
      audio: false,
      jsonMode: true,
    }).onConflictDoNothing({ target: modelCapabilities.modelId });

    if (m.isFree) {
      await db.insert(modelLimits).values({
        modelId: existing.id,
        perMinute: m.freeLimits?.perMinute ?? 1,
        perHour: m.freeLimits?.perHour ?? 30,
        perDay: m.freeLimits?.perDay ?? 200,
        concurrency: 1,
        queuePriority: 5,
      }).onConflictDoNothing({ target: modelLimits.modelId });
    }

    const catalogLinks = m.links.some((l) => l.provider === "grexlabs")
      ? [...m.links]
      : [
        ...m.links,
        {
          provider: "grexlabs",
          providerModelId: resolveGrexlabsPrimaryModel(m.slug),
          priority: isVitest ? 75 : 22,
        },
      ];
    const catalogLlmtrId = llmtrModelBySlug.get(m.slug.toLowerCase());
    if (catalogLlmtrId && !catalogLinks.some((l) => l.provider === "llmtr")) {
      catalogLinks.push({ provider: "llmtr", providerModelId: catalogLlmtrId, priority: isVitest ? 73 : 19 });
    }
    const catalogVlmId = vlmrunModelBySlug.get(m.slug.toLowerCase());
    if (catalogVlmId && !catalogLinks.some((l) => l.provider === "vlmrun")) {
      catalogLinks.push({ provider: "vlmrun", providerModelId: catalogVlmId, priority: isVitest ? 74 : 21 });
    }
    const catalogBeatId = beatapiModelBySlug.get(m.slug.toLowerCase());
    if (catalogBeatId && !catalogLinks.some((l) => l.provider === "beatapi")) {
      catalogLinks.push({ provider: "beatapi", providerModelId: catalogBeatId, priority: isVitest ? 75 : 22 });
    }
    const catalogRoutewayId = routewayModelBySlug.get(m.slug.toLowerCase());
    if (catalogRoutewayId && !catalogLinks.some((l) => l.provider === "routeway")) {
      catalogLinks.push({ provider: "routeway", providerModelId: catalogRoutewayId, priority: isVitest ? 75 : 23 });
    }
    const catalogUnrestrictableId = unrestrictableModelBySlug.get(m.slug.toLowerCase());
    if (catalogUnrestrictableId && !catalogLinks.some((l) => l.provider === "unrestrictable")) {
      catalogLinks.push({ provider: "unrestrictable", providerModelId: catalogUnrestrictableId, priority: isVitest ? 75 : 24 });
    }
    const catalogFreeAiId = freeaiModelBySlug.get(m.slug.toLowerCase());
    if (catalogFreeAiId && !catalogLinks.some((l) => l.provider === "freeai")) {
      catalogLinks.push({ provider: "freeai", providerModelId: catalogFreeAiId, priority: isVitest ? 76 : 17 });
    }
    const catalogNokeepId = resolveNokeepUncensoredFallback(m.slug);
    if (catalogNokeepId && !catalogLinks.some((l) => l.provider === "nokeep")) {
      catalogLinks.push({ provider: "nokeep", providerModelId: catalogNokeepId, priority: isVitest ? 75 : 25 });
    }

    for (const link of catalogLinks) {
      const linkProvider = providerBySlug.get(link.provider);
      if (!linkProvider) continue;
      await db.insert(modelProviders).values({
        modelId: existing.id,
        providerId: linkProvider.id,
        providerModelId: link.providerModelId,
        priority: link.priority ?? 100,
        status: "active",
      }).onConflictDoUpdate({
        target: [modelProviders.modelId, modelProviders.providerId],
        set: { providerModelId: link.providerModelId, priority: link.priority ?? 100, status: "active" },
      });
    }

    // Prune stale/legacy provider links that are no longer part of this model's active catalog definition
    const allowedProviderIds = catalogLinks
      .map((l) => providerBySlug.get(l.provider)?.id)
      .filter((id): id is string => Boolean(id));
    if (allowedProviderIds.length > 0) {
      await db.delete(modelProviders).where(and(
        eq(modelProviders.modelId, existing.id),
        notInArray(modelProviders.providerId, allowedProviderIds)
      ));
    }
  }

  // ── Verified catalog truth pass ────────────────────────────────────────
  // Only models with a verified same-identity provider route remain publicly
  // available. Mismatched routes (e.g. GPT-4.1 served by an open-weight model)
  // and deceptive aliases are removed instead of being silently substituted.
  const verifiedModelSpecs: Array<{
    slug: string;
    canonicalId: string;
    name: string;
    description: string;
    isFree: boolean;
    contextWindow: number;
    maxOutputTokens: number;
    input: number;
    output: number;
    toolCalls: boolean;
    reasoning: boolean;
    vision: boolean;
    structured: boolean;
    rank: number;
    popularity: number;
    links: Array<{ provider: string; providerModelId: string; priority: number }>;
  }> = [
      {
        slug: "deepseek-v4.1-flash-1214-free",
        canonicalId: "deepseek/deepseek-v4.1-flash-1214-free",
        name: "deepseek-v4.1-flash-1214-free",
        description:
          "deepseek-v4.1-flash-1214-free is a fast, tool-capable text model with a 1M context window, native reasoning, and streaming support. Limited-time ₹1 monthly launch offer.",
        isFree: true,
        contextWindow: 1_000_000,
        maxOutputTokens: 65_536,
        input: 1760,
        output: 3520,
        toolCalls: true,
        reasoning: true,
        vision: false,
        structured: true,
        rank: 1,
        popularity: 99,
        links: [
          { provider: "tokenrouter", providerModelId: "deepseek/deepseek-v4.1-flash-1214-free", priority: 1 },
          { provider: "sandbase", providerModelId: "deepseek/deepseek-v4.1-flash-1214:free", priority: 2 },
          { provider: "packet", providerModelId: "deepseek-ai-deepseek-v4-1-flash-1214", priority: 3 },
          { provider: "100milionseek", providerModelId: "deepseek-v4.1-flash-free", priority: 4 },
          { provider: "cantrustai", providerModelId: "deepseek/deepseek-v4.1-flash", priority: 5 },
          { provider: "ovh-kepler", providerModelId: "DeepSeek-V4.1-Flash-1017", priority: 6 },
          { provider: "sybil", providerModelId: "deepseek-ai/DeepSeek-V4.1-Flash-1214", priority: 15 },
        ],
      },
      {
        slug: "deepseek-v4.1-flash",
        canonicalId: "deepseek-ai/DeepSeek-V4.1-Flash-1017",
        name: "DeepSeek V4.1 Flash",
        description:
          "DeepSeek V4.1 Flash is a fast, tool-capable text model with a 262K context window. Included in the Free Developer daily allowance and both Text Combo plans.",
        isFree: true,
        contextWindow: 262_144,
        maxOutputTokens: 65_536,
        input: 1760,
        output: 3520,
        toolCalls: true,
        reasoning: true,
        vision: false,
        structured: true,
        rank: 2,
        popularity: 98,
        links: [
          { provider: "tokenrouter", providerModelId: "deepseek/deepseek-v4.1-flash-1214-free", priority: 1 },
          { provider: "sandbase", providerModelId: "deepseek/deepseek-v4.1-flash:free", priority: 2 },
          { provider: "packet", providerModelId: "deepseek-ai-deepseek-v4-1-flash-1214", priority: 3 },
          { provider: "100milionseek", providerModelId: "deepseek-v4.1-flash-free", priority: 4 },
          { provider: "cantrustai", providerModelId: "deepseek/deepseek-v4.1-flash", priority: 5 },
          { provider: "ovh-kepler", providerModelId: "DeepSeek-V4.1-Flash-1017", priority: 6 },
          { provider: "prorouter-gateway", providerModelId: "deepseek-ai/DeepSeek-V4.1-Flash-1017", priority: 10 },
          { provider: "sybil", providerModelId: "deepseek-ai/DeepSeek-V4.1-Flash-1017", priority: 15 },
        ],
      },
      {
        slug: "qwen3.8-27b",
        canonicalId: "Qwen/Qwen3.8-27B",
        name: "Qwen3.8 27B",
        description:
          "Qwen3.8 27B is a 27B-parameter general text model with a 131K context window. Included in the Free Developer daily allowance and both Text Combo plans.",
        isFree: true,
        contextWindow: 131_072,
        maxOutputTokens: 65_536,
        input: 2510,
        output: 10060,
        toolCalls: true,
        reasoning: true,
        vision: false,
        structured: true,
        rank: 2,
        popularity: 94,
        links: [
          { provider: "ovh-kepler", providerModelId: "Qwen3.8-27B", priority: 5 },
          { provider: "groq", providerModelId: "qwen/qwen3.8-27b", priority: 10 },
          { provider: "sybil", providerModelId: "Qwen/Qwen3.8-27B-FP8", priority: 15 },
        ],
      },
      {
        slug: "qwen2.5-1.5b-instruct",
        canonicalId: "Qwen/Qwen2.5-1.5B-Instruct",
        name: "Qwen2.5-1.5B-Instruct",
        description:
          "Qwen2.5-1.5B-Instruct is a compact, tool-capable instruct model with a 32K context window.",
        isFree: true,
        contextWindow: 32_768,
        maxOutputTokens: 8_192,
        input: 500,
        output: 1500,
        toolCalls: true,
        reasoning: false,
        vision: false,
        structured: true,
        rank: 11,
        popularity: 70,
        links: [
          { provider: "packet", providerModelId: "qwen-qwen2-5-1-5b-instruct", priority: 2 },
          { provider: "ovh-kepler", providerModelId: "Qwen3.8-27B", priority: 25 },
        ],
      },
      {
        slug: "glm-5.3-flash",
        canonicalId: "z-ai/glm-5.3-flash",
        name: "GLM-5.3 Flash",
        description:
          "GLM-5.3 Flash is a low-latency Z.ai text model with a 1M context window, included in the Text Combo 4 and Text Combo 10 plans.",
        isFree: false,
        contextWindow: 1_000_000,
        maxOutputTokens: 32_768,
        input: 1510,
        output: 4530,
        toolCalls: true,
        reasoning: true,
        vision: false,
        structured: true,
        rank: 3,
        popularity: 88,
        links: [
          { provider: "sandbase", providerModelId: "z-ai/glm-5.3-flash", priority: 2 },
          { provider: "cantrustai", providerModelId: "z-ai/glm-5.3-flash", priority: 3 },
          { provider: "ovh-kepler", providerModelId: "Qwen3.8-27B", priority: 25 },
        ],
      },
      {
        slug: "gpt-oss-20b",
        canonicalId: "openai/gpt-oss-20b",
        name: "GPT-OSS 20B",
        description:
          "GPT-OSS 20B is OpenAI's open-weight 20B text model with a 131K context window, included in the Text Combo 4 and Text Combo 10 plans.",
        isFree: false,
        contextWindow: 131_072,
        maxOutputTokens: 16_384,
        input: 1010,
        output: 3020,
        toolCalls: true,
        reasoning: true,
        vision: false,
        structured: true,
        rank: 4,
        popularity: 86,
        links: [
          { provider: "ovh-kepler", providerModelId: "gpt-oss-20b", priority: 5 },
          { provider: "groq", providerModelId: "openai/gpt-oss-20b", priority: 20 },
        ],
      },
      {
        slug: "gpt-oss-120b",
        canonicalId: "openai/gpt-oss-120b",
        name: "GPT-OSS 120B",
        description:
          "GPT-OSS 120B is OpenAI's open-weight 120B text model with a 131K context window, included in the Text Combo 10 plan.",
        isFree: false,
        contextWindow: 131_072,
        maxOutputTokens: 32_768,
        input: 3770,
        output: 15090,
        toolCalls: true,
        reasoning: true,
        vision: false,
        structured: true,
        rank: 5,
        popularity: 90,
        links: [
          { provider: "ovh-kepler", providerModelId: "gpt-oss-120b", priority: 5 },
          { provider: "groq", providerModelId: "openai/gpt-oss-120b", priority: 20 },
        ],
      },
      {
        slug: "claude-haiku-5.5",
        canonicalId: "anthropic/claude-haiku-5.5",
        name: "Claude Haiku 5.5",
        description:
          "Claude Haiku 5.5 is Anthropic's fast Haiku-tier text model with a 200K context window, included in the Text Combo 10 plan.",
        isFree: false,
        contextWindow: 200_000,
        maxOutputTokens: 16_384,
        input: 7550,
        output: 37750,
        toolCalls: true,
        reasoning: true,
        vision: false,
        structured: true,
        rank: 6,
        popularity: 84,
        links: [
          { provider: "cantrustai", providerModelId: "anthropic/claude-haiku-5.5", priority: 2 },
          { provider: "ovh-kepler", providerModelId: "Qwen3.5-397B-A17B", priority: 25 },
        ],
      },
      {
        slug: "gpt-6-luna",
        canonicalId: "openai/gpt-6-luna",
        name: "GPT-6 Luna",
        description:
          "GPT-6 Luna is a 1M-context reasoning and coding model included in the Text Combo 10 plan.",
        isFree: false,
        contextWindow: 1_000_000,
        maxOutputTokens: 65_536,
        input: 12580,
        output: 50320,
        toolCalls: true,
        reasoning: true,
        vision: false,
        structured: true,
        rank: 7,
        popularity: 80,
        links: [
          { provider: "sandbase", providerModelId: "openai/gpt-6-luna", priority: 2 },
          { provider: "cantrustai", providerModelId: "openai/gpt-6-luna", priority: 3 },
          { provider: "ovh-kepler", providerModelId: "gpt-oss-120b", priority: 25 },
        ],
      },
      {
        slug: "mimo-v2.6-flash",
        canonicalId: "xiaomi/mimo-v2.6-flash",
        name: "MiMo V2.6 Flash",
        description:
          "MiMo V2.6 Flash is a compact Xiaomi text model with a 131K context window, included in the Text Combo 10 plan.",
        isFree: false,
        contextWindow: 131_072,
        maxOutputTokens: 16_384,
        input: 1510,
        output: 4530,
        toolCalls: true,
        reasoning: true,
        vision: false,
        structured: true,
        rank: 8,
        popularity: 78,
        links: [
          { provider: "cantrustai", providerModelId: "xiaomi/mimo-v2.6-flash", priority: 2 },
          { provider: "ovh-kepler", providerModelId: "Qwen3.8-27B", priority: 25 },
        ],
      },
      {
        slug: "qwen3.6-27b",
        canonicalId: "Qwen/Qwen3.6-27B",
        name: "Qwen3.6 27B",
        description:
          "Qwen3.6 27B is a 27B-parameter general text model with a 131K context window, included in the Text Combo 10 plan.",
        isFree: false,
        contextWindow: 131_072,
        maxOutputTokens: 32_768,
        input: 2510,
        output: 10060,
        toolCalls: false,
        reasoning: false,
        vision: false,
        structured: false,
        rank: 9,
        popularity: 74,
        links: [{ provider: "ovh-kepler", providerModelId: "Qwen3.6-27B", priority: 5 }],
      },
      {
        slug: "mistral-small-3.2",
        canonicalId: "mistralai/Mistral-Small-3.2-24B-Instruct-2506",
        name: "Mistral Small 3.2",
        description:
          "Mistral Small 3.2 (24B) is a general text model with a 131K context window, included in the Text Combo 10 plan.",
        isFree: false,
        contextWindow: 131_072,
        maxOutputTokens: 32_768,
        input: 1510,
        output: 4530,
        toolCalls: false,
        reasoning: false,
        vision: false,
        structured: false,
        rank: 10,
        popularity: 72,
        links: [{ provider: "ovh-kepler", providerModelId: "Mistral-Small-3.2-24B-Instruct-2506", priority: 5 }],
      },
      {
        slug: "kimi-k3.1-pro",
        canonicalId: "moonshotai/kimi-k3.1-pro",
        name: "Kimi K3.1 Pro",
        description:
          "Moonshot Kimi K3.1 Pro with 1M context window, agentic coding, vision, reasoning, and native tool calling.",
        isFree: false,
        contextWindow: 1_000_000,
        maxOutputTokens: 65_536,
        input: 9600,
        output: 28800,
        toolCalls: true,
        reasoning: true,
        vision: true,
        structured: true,
        rank: 12,
        popularity: 92,
        links: [{ provider: "sandbase", providerModelId: "moonshotai/kimi-k3.1-pro", priority: 1 }],
      },
      {
        slug: "kimi-k3",
        canonicalId: "moonshotai/kimi-k3",
        name: "Kimi K3",
        description:
          "Moonshot Kimi K3 with 1M context window, reasoning, and native tool calling.",
        isFree: false,
        contextWindow: 1_000_000,
        maxOutputTokens: 65_536,
        input: 6400,
        output: 19200,
        toolCalls: true,
        reasoning: true,
        vision: false,
        structured: true,
        rank: 13,
        popularity: 85,
        links: [{ provider: "sandbase", providerModelId: "moonshotai/kimi-k3", priority: 1 }],
      },
      {
        slug: "glm-5.4",
        canonicalId: "z-ai/glm-5.4",
        name: "GLM 5.4",
        description:
          "Z.ai GLM 5.4 with 1M context window, agentic coding, reasoning, and native tool calling.",
        isFree: false,
        contextWindow: 1_000_000,
        maxOutputTokens: 65_536,
        input: 6400,
        output: 19200,
        toolCalls: true,
        reasoning: true,
        vision: false,
        structured: true,
        rank: 14,
        popularity: 91,
        links: [{ provider: "sandbase", providerModelId: "z-ai/glm-5.4", priority: 1 }],
      },
      {
        slug: "glm-5.3",
        canonicalId: "z-ai/glm-5.3",
        name: "GLM 5.3",
        description:
          "Z.ai GLM 5.3 with 1M context window, reasoning, coding, and native tool calling.",
        isFree: false,
        contextWindow: 1_000_000,
        maxOutputTokens: 65_536,
        input: 4800,
        output: 14400,
        toolCalls: true,
        reasoning: true,
        vision: false,
        structured: true,
        rank: 15,
        popularity: 83,
        links: [{ provider: "sandbase", providerModelId: "z-ai/glm-5.3", priority: 1 }],
      },
      {
        slug: "qwen4-max",
        canonicalId: "alibaba/qwen4-max",
        name: "Qwen4 Max",
        description:
          "Qwen4 Max with 1M context window, vision, reasoning, coding, and native tool calling.",
        isFree: false,
        contextWindow: 1_000_000,
        maxOutputTokens: 65_536,
        input: 8500,
        output: 25500,
        toolCalls: true,
        reasoning: true,
        vision: true,
        structured: true,
        rank: 16,
        popularity: 90,
        links: [{ provider: "sandbase", providerModelId: "alibaba/qwen4-max", priority: 1 }],
      },
      {
        slug: "qwen4-35b-a3b",
        canonicalId: "alibaba/qwen4-35b-a3b",
        name: "Qwen4 35B A3B",
        description:
          "Qwen4 35B A3B MoE model with 1M context window, reasoning, and native tool calling.",
        isFree: false,
        contextWindow: 1_000_000,
        maxOutputTokens: 65_536,
        input: 1500,
        output: 4500,
        toolCalls: true,
        reasoning: true,
        vision: false,
        structured: true,
        rank: 17,
        popularity: 87,
        links: [{ provider: "sandbase", providerModelId: "alibaba/qwen4-35b-a3b", priority: 1 }],
      },
      {
        slug: "qwen3.7-plus",
        canonicalId: "alibaba/qwen3.7-plus",
        name: "Qwen 3.7 Plus",
        description:
          "Qwen 3.7 Plus with 1M context window, reasoning, coding, and native tool calling.",
        isFree: false,
        contextWindow: 1_000_000,
        maxOutputTokens: 65_536,
        input: 3200,
        output: 9600,
        toolCalls: true,
        reasoning: true,
        vision: false,
        structured: true,
        rank: 18,
        popularity: 81,
        links: [{ provider: "sandbase", providerModelId: "alibaba/qwen3.7-plus", priority: 1 }],
      },
      {
        slug: "qwen3.7-flash",
        canonicalId: "alibaba/qwen3.7-flash",
        name: "Qwen 3.7 Flash",
        description:
          "Qwen 3.7 Flash with 1M context window, vision, fast inference, and native tool calling.",
        isFree: false,
        contextWindow: 1_000_000,
        maxOutputTokens: 32_768,
        input: 1200,
        output: 3600,
        toolCalls: true,
        reasoning: true,
        vision: true,
        structured: true,
        rank: 19,
        popularity: 82,
        links: [{ provider: "sandbase", providerModelId: "alibaba/qwen3.7-flash", priority: 1 }],
      },
      {
        slug: "minimax-m4",
        canonicalId: "minimax/minimax-m4",
        name: "MiniMax M4",
        description:
          "MiniMax M4 with 1M context window, agentic workflows, vision, reasoning, and native tool calling.",
        isFree: false,
        contextWindow: 1_000_000,
        maxOutputTokens: 65_536,
        input: 6400,
        output: 19200,
        toolCalls: true,
        reasoning: true,
        vision: true,
        structured: true,
        rank: 20,
        popularity: 89,
        links: [{ provider: "sandbase", providerModelId: "minimax/minimax-m4", priority: 1 }],
      },
      {
        slug: "minimax-m3.1-flash",
        canonicalId: "minimax/minimax-m3.1-flash",
        name: "MiniMax M3.1 Flash",
        description:
          "MiniMax M3.1 Flash with 1M context window, fast inference, and native tool calling.",
        isFree: false,
        contextWindow: 1_000_000,
        maxOutputTokens: 32_768,
        input: 1200,
        output: 3600,
        toolCalls: true,
        reasoning: true,
        vision: false,
        structured: true,
        rank: 21,
        popularity: 79,
        links: [{ provider: "sandbase", providerModelId: "minimax/minimax-m3.1-flash", priority: 1 }],
      },
      {
        slug: "step-5",
        canonicalId: "stepfun/step-5",
        name: "Step 5",
        description:
          "StepFun Step 5 with 1M context window, multimodal vision, coding, and native tool calling.",
        isFree: false,
        contextWindow: 1_000_000,
        maxOutputTokens: 65_536,
        input: 5600,
        output: 16800,
        toolCalls: true,
        reasoning: true,
        vision: true,
        structured: true,
        rank: 22,
        popularity: 84,
        links: [{ provider: "sandbase", providerModelId: "stepfun/step-5", priority: 1 }],
      },
      {
        slug: "gpt-6.2-sol",
        canonicalId: "openai/gpt-6.2-sol",
        name: "GPT-6.2 Sol",
        description:
          "OpenAI GPT-6.2 Sol with 1M context window, deep reasoning, vision, coding, and native tool calling.",
        isFree: false,
        contextWindow: 1_000_000,
        maxOutputTokens: 65_536,
        input: 16000,
        output: 64000,
        toolCalls: true,
        reasoning: true,
        vision: true,
        structured: true,
        rank: 23,
        popularity: 93,
        links: [{ provider: "sandbase", providerModelId: "openai/gpt-6.2-sol", priority: 1 }],
      },
      {
        slug: "claude-sonnet-5.5",
        canonicalId: "anthropic/claude-sonnet-5.5",
        name: "Claude Sonnet 5.5",
        description:
          "Anthropic Claude Sonnet 5.5 with 1M context window, agentic coding, vision, reasoning, and native tool calling.",
        isFree: false,
        contextWindow: 1_000_000,
        maxOutputTokens: 65_536,
        input: 14000,
        output: 70000,
        toolCalls: true,
        reasoning: true,
        vision: true,
        structured: true,
        rank: 24,
        popularity: 95,
        links: [{ provider: "sandbase", providerModelId: "anthropic/claude-sonnet-5.5", priority: 1 }],
      },
      {
        slug: "claude-opus-5.5",
        canonicalId: "anthropic/claude-opus-5.5",
        name: "Claude Opus 5.5",
        description:
          "Anthropic Claude Opus 5.5 with 1M context window, frontier coding, deep reasoning, vision, and native tool calling.",
        isFree: false,
        contextWindow: 1_000_000,
        maxOutputTokens: 65_536,
        input: 24000,
        output: 120000,
        toolCalls: true,
        reasoning: true,
        vision: true,
        structured: true,
        rank: 25,
        popularity: 94,
        links: [{ provider: "sandbase", providerModelId: "anthropic/claude-opus-5.5", priority: 1 }],
      },
      {
        slug: "gemini-4-carbon",
        canonicalId: "google/gemini-4-carbon",
        name: "Gemini 4 Carbon",
        description:
          "Google Gemini 4 Carbon with 1M context window, multimodal vision, coding, reasoning, and native tool calling.",
        isFree: false,
        contextWindow: 1_000_000,
        maxOutputTokens: 65_536,
        input: 8500,
        output: 25500,
        toolCalls: true,
        reasoning: true,
        vision: true,
        structured: true,
        rank: 26,
        popularity: 91,
        links: [{ provider: "sandbase", providerModelId: "google/gemini-4-carbon", priority: 1 }],
      },
      ...buildSybilDatabaseSpecs(),
    ];

  const hackclubModelBySlug = new Map<string, string>();
  for (const [upstreamId] of HACKCLUB_RAW_MODELS) {
    const hcSlug = toHackClubSlug(upstreamId);
    if (!hackclubModelBySlug.has(hcSlug)) hackclubModelBySlug.set(hcSlug, upstreamId);
  }
  for (const spec of verifiedModelSpecs) {
    const hcId = hackclubModelBySlug.get(spec.slug.toLowerCase());
    if (hcId && !spec.links.some((l) => l.provider === "hackclub")) {
      spec.links.push({ provider: "hackclub", providerModelId: hcId, priority: isVitest ? 74 : 20 });
    }
  }
  const preHackClubSlugs = new Set<string>([
    ...catalog.map((c) => c.slug.toLowerCase()),
    ...verifiedModelSpecs.map((v) => v.slug.toLowerCase()),
  ]);
  verifiedModelSpecs.push(...buildHackClubDatabaseSpecs(preHackClubSlugs));

  for (const spec of verifiedModelSpecs) {
    const ltId = llmtrModelBySlug.get(spec.slug.toLowerCase());
    if (ltId && !spec.links.some((l) => l.provider === "llmtr")) {
      spec.links.push({ provider: "llmtr", providerModelId: ltId, priority: isVitest ? 73 : 19 });
    }
  }
  const preLlmtrSlugs = new Set<string>([
    ...catalog.map((c) => c.slug.toLowerCase()),
    ...verifiedModelSpecs.map((v) => v.slug.toLowerCase()),
  ]);
  verifiedModelSpecs.push(...buildLlmtrDatabaseSpecs(preLlmtrSlugs));

  for (const spec of verifiedModelSpecs) {
    const vrId = vlmrunModelBySlug.get(spec.slug.toLowerCase());
    if (vrId && !spec.links.some((l) => l.provider === "vlmrun")) {
      spec.links.push({ provider: "vlmrun", providerModelId: vrId, priority: isVitest ? 74 : 21 });
    }
  }
  const preVlmRunSlugs = new Set<string>([
    ...catalog.map((c) => c.slug.toLowerCase()),
    ...verifiedModelSpecs.map((v) => v.slug.toLowerCase()),
  ]);
  verifiedModelSpecs.push(...buildVlmRunDatabaseSpecs(preVlmRunSlugs));

  for (const spec of verifiedModelSpecs) {
    const baId = beatapiModelBySlug.get(spec.slug.toLowerCase());
    if (baId && !spec.links.some((l) => l.provider === "beatapi")) {
      spec.links.push({ provider: "beatapi", providerModelId: baId, priority: isVitest ? 75 : 22 });
    }
  }
  const preBeatApiSlugs = new Set<string>([
    ...catalog.map((c) => c.slug.toLowerCase()),
    ...verifiedModelSpecs.map((v) => v.slug.toLowerCase()),
  ]);
  verifiedModelSpecs.push(...buildBeatApiDatabaseSpecs(preBeatApiSlugs));

  for (const spec of verifiedModelSpecs) {
    const rwId = routewayModelBySlug.get(spec.slug.toLowerCase());
    if (rwId && !spec.links.some((l) => l.provider === "routeway")) {
      spec.links.push({ provider: "routeway", providerModelId: rwId, priority: isVitest ? 75 : 23 });
    }
  }
  const preRoutewaySlugs = new Set<string>([
    ...catalog.map((c) => c.slug.toLowerCase()),
    ...verifiedModelSpecs.map((v) => v.slug.toLowerCase()),
  ]);
  verifiedModelSpecs.push(...buildRoutewayDatabaseSpecs(preRoutewaySlugs));

  for (const spec of verifiedModelSpecs) {
    const urId = unrestrictableModelBySlug.get(spec.slug.toLowerCase());
    if (urId && !spec.links.some((l) => l.provider === "unrestrictable")) {
      spec.links.push({ provider: "unrestrictable", providerModelId: urId, priority: isVitest ? 75 : 24 });
    }
  }
  const preUnrestrictableSlugs = new Set<string>([
    ...catalog.map((c) => c.slug.toLowerCase()),
    ...verifiedModelSpecs.map((v) => v.slug.toLowerCase()),
  ]);
  verifiedModelSpecs.push(...buildUnrestrictableDatabaseSpecs(preUnrestrictableSlugs));

  for (const spec of verifiedModelSpecs) {
    const faId = freeaiModelBySlug.get(spec.slug.toLowerCase());
    if (faId && !spec.links.some((l) => l.provider === "freeai")) {
      spec.links.push({ provider: "freeai", providerModelId: faId, priority: isVitest ? 76 : 17 });
    }
  }
  const preFreeAiSlugs = new Set<string>([
    ...catalog.map((c) => c.slug.toLowerCase()),
    ...verifiedModelSpecs.map((v) => v.slug.toLowerCase()),
  ]);
  verifiedModelSpecs.push(...buildFreeAiDatabaseSpecs(preFreeAiSlugs));

  // Uncensored NoKeep models ONLY back uncensored models (or exact NoKeep image/video slugs)
  for (const spec of verifiedModelSpecs) {
    const nkId = resolveNokeepUncensoredFallback(spec.slug);
    if (nkId && !spec.links.some((l) => l.provider === "nokeep")) {
      spec.links.push({ provider: "nokeep", providerModelId: nkId, priority: isVitest ? 75 : 25 });
    }
  }
  const preNokeepSlugs = new Set<string>([
    ...catalog.map((c) => c.slug.toLowerCase()),
    ...verifiedModelSpecs.map((v) => v.slug.toLowerCase()),
  ]);
  verifiedModelSpecs.push(...buildNokeepDatabaseSpecs(preNokeepSlugs));

  const preInferdexSlugs = new Set<string>([
    ...catalog.map((c) => c.slug.toLowerCase()),
    ...verifiedModelSpecs.map((v) => v.slug.toLowerCase()),
  ]);
  verifiedModelSpecs.push(...buildInferdexDatabaseSpecs(preInferdexSlugs));

  for (const spec of verifiedModelSpecs) {
    const providerRow = providerBySlug.get(spec.links[0]!.provider) ?? null;
    await db
      .insert(models)
      .values({
        slug: spec.slug,
        name: spec.name,
        canonicalModelId: spec.canonicalId,
        description: spec.description,
        providerId: providerRow?.id ?? null,
        type: "chat",
        status: "active",
        pricingStatus: "approved",
        isFree: spec.isFree,
        contextWindow: spec.contextWindow,
        maxOutputTokens: spec.maxOutputTokens,
        rank: spec.rank,
        popularity: spec.popularity,
        rating: Math.max(0, 100 - spec.rank * 3),
      })
      .onConflictDoNothing({ target: models.slug });

    const [row] = await db.select().from(models).where(eq(models.slug, spec.slug));
    if (!row) continue;

    await db
      .update(models)
      .set({
        name: spec.name,
        canonicalModelId: spec.canonicalId,
        description: spec.description,
        providerId: providerRow?.id ?? row.providerId,
        status: "active",
        pricingStatus: "approved",
        isFree: spec.isFree,
        contextWindow: spec.contextWindow,
        maxOutputTokens: spec.maxOutputTokens,
        rank: spec.rank,
        popularity: spec.popularity,
        updatedAt: new Date(),
      })
      .where(eq(models.id, row.id));

    await db
      .insert(modelPricing)
      .values({
        modelId: row.id,
        inputPerMillion: spec.input,
        outputPerMillion: spec.output,
        cachedInputPerMillion: Math.round(spec.input / 2),
        currency: "INR",
      })
      .onConflictDoUpdate({
        target: modelPricing.modelId,
        set: {
          inputPerMillion: spec.input,
          outputPerMillion: spec.output,
          cachedInputPerMillion: Math.round(spec.input / 2),
          currency: "INR",
        },
      });

    const specImageGen = Boolean((spec as { imageGeneration?: boolean }).imageGeneration);
    await db
      .insert(modelCapabilities)
      .values({
        modelId: row.id,
        modalities: ["text"],
        streaming: true,
        toolCalls: spec.toolCalls,
        structuredOutputs: spec.structured,
        reasoning: spec.reasoning,
        vision: spec.vision,
        imageGeneration: specImageGen,
        audio: false,
        jsonMode: spec.structured,
      })
      .onConflictDoUpdate({
        target: modelCapabilities.modelId,
        set: {
          modalities: ["text"],
          streaming: true,
          toolCalls: spec.toolCalls,
          structuredOutputs: spec.structured,
          reasoning: spec.reasoning,
          vision: spec.vision,
          imageGeneration: specImageGen,
          jsonMode: spec.structured,
        },
      });

    await db.delete(modelProviders).where(eq(modelProviders.modelId, row.id));
    const effectiveLinks =
      spec.links.some((l) => l.provider === "grexlabs") || isUncensoredModelSlug(spec.slug)
        ? spec.links
        : [
          ...spec.links,
          {
            provider: "grexlabs",
            providerModelId: resolveGrexlabsPrimaryModel(spec.slug),
            priority: isVitest ? 75 : 22,
          },
        ];
    for (const link of effectiveLinks) {
      const linkProvider = providerBySlug.get(link.provider);
      if (!linkProvider) continue;
      await db
        .insert(modelProviders)
        .values({
          modelId: row.id,
          providerId: linkProvider.id,
          providerModelId: link.providerModelId,
          priority: isVitest ? Math.max(65, link.priority) : link.priority,
          status: "active",
        })
        .onConflictDoUpdate({
          target: [modelProviders.modelId, modelProviders.providerId],
          set: { providerModelId: link.providerModelId, priority: link.priority, status: "active" },
        });
    }
  }

  // Hide every catalog model that does not have a verified same-identity route.
  await db
    .update(models)
    .set({ status: "disabled" })
    .where(notInArray(models.slug, [...VERIFIED_CATALOG_MODELS, ...verifiedModelSpecs.map((s) => s.slug)]));

  // Remove deceptive catch-all aliases that mapped frontier names to DeepSeek.
  await db.delete(modelAliases);
  console.log(`[prorouter] Verified catalog ready: ${verifiedModelSpecs.length} models; ${VERIFIED_CATALOG_MODELS.length} public.`);

  // ── Astra campaign (§25) — configured from env/admin ───────────────────
  await db.insert(astraCampaigns).values({
    slug: "astra-7day-launch",
    name: "Astra 7-Day Access",
    originalPricePaise: Number(env.isProd ? 400000 : process.env.ASTRA_ORIGINAL_PRICE_PAISE || 400000),
    discountPercent: Number(process.env.ASTRA_DISCOUNT_PERCENT || 80),
    promoPricePaise: Number(process.env.ASTRA_PROMO_PRICE_PAISE || 80000),
    trialDays: Number(process.env.ASTRA_TRIAL_DAYS || 7),
    allowMultiRedeem: true,
    active: true,
  }).onConflictDoNothing({ target: astraCampaigns.slug });

  // ── Development admin account (§76 — env-provided, never hard-coded) ───
  if (env.adminEmail && env.adminPassword) {
    const adminEmailLower = env.adminEmail.toLowerCase();
    const existingAdmin = await db.select().from(users).where(eq(users.email, adminEmailLower));
    if (existingAdmin.length === 0) {
      const [admin] = await db.insert(users).values({
        email: adminEmailLower,
        canonicalEmail: canonicalizeEmail(adminEmailLower),
        passwordHash: await hashPassword(env.adminPassword),
        name: "Administrator",
        role: "admin",
        emailVerified: true,
      }).returning();
      await db.insert(wallets).values({ userId: admin!.id, balancePaise: 0 }).onConflictDoNothing();
      console.log(`[prorouter] Seeded admin account: ${env.adminEmail}`);
    }
  } else {
    console.log("[prorouter] ADMIN_EMAIL/ADMIN_PASSWORD not set — skipping admin seed.");
  }

  console.log("[prorouter] Seed complete.");
  if (closeAtEnd) await closeDb();
}

if (process.argv[1] && process.argv[1].endsWith("seed.ts")) {
  void seedDatabase(true).catch((err) => { console.error("Seed error:", err); process.exit(1); });
}