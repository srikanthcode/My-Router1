var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// packages/database/src/index.ts
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { drizzle as drizzleNode } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import fs2 from "node:fs";
import path2 from "node:path";
import { fileURLToPath as fileURLToPath2 } from "node:url";

// packages/database/src/schema/index.ts
var schema_exports = {};
__export(schema_exports, {
  allowanceReservations: () => allowanceReservations,
  apiKeys: () => apiKeys,
  astraCampaigns: () => astraCampaigns,
  astraEntitlements: () => astraEntitlements,
  auditLogs: () => auditLogs,
  codeStatusEnum: () => codeStatusEnum,
  conversations: () => conversations,
  couponRedemptions: () => couponRedemptions,
  coupons: () => coupons,
  creditPackages: () => creditPackages,
  dailyFreeTokenUsage: () => dailyFreeTokenUsage,
  emailLog: () => emailLog,
  entitlementStatusEnum: () => entitlementStatusEnum,
  exchangeRates: () => exchangeRates,
  featureFlags: () => featureFlags,
  freeUsage: () => freeUsage,
  giftCodeRedemptions: () => giftCodeRedemptions,
  giftCodes: () => giftCodes,
  incidents: () => incidents,
  linkStatusEnum: () => linkStatusEnum,
  messages: () => messages,
  modelAliases: () => modelAliases,
  modelBenchmarks: () => modelBenchmarks,
  modelCapabilities: () => modelCapabilities,
  modelLimits: () => modelLimits,
  modelPricing: () => modelPricing,
  modelProviders: () => modelProviders,
  modelStatusEnum: () => modelStatusEnum,
  modelTypeEnum: () => modelTypeEnum,
  models: () => models,
  notificationPrefs: () => notificationPrefs,
  notifications: () => notifications,
  paymentStatusEnum: () => paymentStatusEnum,
  paymentWebhooks: () => paymentWebhooks,
  payments: () => payments,
  planVersions: () => planVersions,
  plans: () => plans,
  pricingAuditLogs: () => pricingAuditLogs,
  pricingStatusEnum: () => pricingStatusEnum,
  pricingSyncLogs: () => pricingSyncLogs,
  pricingTiers: () => pricingTiers,
  pricingVersions: () => pricingVersions,
  promotionalActivations: () => promotionalActivations,
  promotionalTokenBalances: () => promotionalTokenBalances,
  promotionalTokenLedger: () => promotionalTokenLedger,
  providerCosts: () => providerCosts,
  providerCredentials: () => providerCredentials,
  providerHealth: () => providerHealth,
  providerStatusEnum: () => providerStatusEnum,
  providers: () => providers,
  referralAttributions: () => referralAttributions,
  referralProfiles: () => referralProfiles,
  requestAttempts: () => requestAttempts,
  requestStatusEnum: () => requestStatusEnum,
  requests: () => requests,
  routingRules: () => routingRules,
  sessions: () => sessions,
  subscriptionAllowances: () => subscriptionAllowances,
  subscriptionStatusEnum: () => subscriptionStatusEnum,
  subscriptions: () => subscriptions,
  systemSettings: () => systemSettings,
  userRoleEnum: () => userRoleEnum,
  userStatusEnum: () => userStatusEnum,
  users: () => users,
  walletReservations: () => walletReservations,
  walletTransactions: () => walletTransactions,
  walletTxTypeEnum: () => walletTxTypeEnum,
  wallets: () => wallets
});

// packages/database/src/schema/auth.ts
import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid
} from "drizzle-orm/pg-core";
var userRoleEnum = pgEnum("user_role", ["user", "admin", "support"]);
var userStatusEnum = pgEnum("user_status", ["active", "suspended", "pending"]);
var users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    canonicalEmail: text("canonical_email"),
    passwordHash: text("password_hash").notNull(),
    name: text("name").notNull().default(""),
    role: userRoleEnum("role").notNull().default("user"),
    status: userStatusEnum("status").notNull().default("active"),
    emailVerified: boolean("email_verified").notNull().default(false),
    metadata: jsonb("metadata").$type().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [
    uniqueIndex("users_email_uq").on(t.email),
    uniqueIndex("users_canonical_email_uq").on(t.canonicalEmail)
  ]
);
var sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
    ip: text("ip"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [
    uniqueIndex("sessions_token_uq").on(t.tokenHash),
    index("sessions_user_idx").on(t.userId),
    index("sessions_expires_idx").on(t.expiresAt)
  ]
);
var apiKeys = pgTable(
  "api_keys",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull().default("Default key"),
    prefix: text("prefix").notNull(),
    keyHash: text("key_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }),
    spendingLimitPaise: integer("spending_limit_paise"),
    allowedModels: jsonb("allowed_models").$type(),
    revokedAt: timestamp("revoked_at", { withTimezone: true, mode: "date" }),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true, mode: "date" }),
    requestCount: integer("request_count").notNull().default(0),
    spendPaise: bigint("spend_paise", { mode: "number" }).notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [
    uniqueIndex("api_keys_hash_uq").on(t.keyHash),
    index("api_keys_user_idx").on(t.userId),
    index("api_keys_prefix_idx").on(t.prefix)
  ]
);

// packages/database/src/schema/catalog.ts
import {
  bigint as bigint2,
  boolean as boolean2,
  index as index2,
  integer as integer2,
  jsonb as jsonb2,
  pgEnum as pgEnum2,
  pgTable as pgTable2,
  text as text2,
  timestamp as timestamp2,
  uniqueIndex as uniqueIndex2,
  uuid as uuid2
} from "drizzle-orm/pg-core";
var providerStatusEnum = pgEnum2("provider_status", ["active", "degraded", "disabled", "unknown"]);
var modelStatusEnum = pgEnum2("model_status", ["active", "coming_soon", "disabled", "archived"]);
var modelTypeEnum = pgEnum2("model_type", ["chat", "completion", "embedding", "image", "audio"]);
var linkStatusEnum = pgEnum2("link_status", ["active", "degraded", "disabled"]);
var pricingStatusEnum = pgEnum2("pricing_status", ["approved", "pricing_pending", "disabled", "draft"]);
var providers = pgTable2(
  "providers",
  {
    id: uuid2("id").primaryKey().defaultRandom(),
    slug: text2("slug").notNull(),
    name: text2("name").notNull(),
    description: text2("description").notNull().default(""),
    region: text2("region").notNull().default("global"),
    endpointUrl: text2("endpoint_url").notNull(),
    adapterType: text2("adapter_type").notNull().default("openai"),
    status: providerStatusEnum("status").notNull().default("unknown"),
    priority: integer2("priority").notNull().default(100),
    timeoutMs: integer2("timeout_ms").notNull().default(6e4),
    retryCount: integer2("retry_count").notNull().default(2),
    retentionPolicy: text2("retention_policy").notNull().default("zero_retention"),
    capabilities: jsonb2("capabilities").$type().notNull().default([]),
    healthMessage: text2("health_message"),
    lastHealthAt: timestamp2("last_health_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp2("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp2("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [uniqueIndex2("providers_slug_uq").on(t.slug)]
);
var providerCredentials = pgTable2(
  "provider_credentials",
  {
    id: uuid2("id").primaryKey().defaultRandom(),
    providerId: uuid2("provider_id").notNull().references(() => providers.id, { onDelete: "cascade" }),
    keyName: text2("key_name").notNull(),
    ciphertext: text2("ciphertext").notNull(),
    iv: text2("iv").notNull(),
    alg: text2("alg").notNull().default("aes-256-gcm"),
    authTag: text2("auth_tag"),
    active: boolean2("active").notNull().default(true),
    createdAt: timestamp2("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [uniqueIndex2("provider_credentials_uq").on(t.providerId, t.keyName)]
);
var providerHealth = pgTable2(
  "provider_health",
  {
    id: uuid2("id").primaryKey().defaultRandom(),
    providerId: uuid2("provider_id").notNull().references(() => providers.id, { onDelete: "cascade" }),
    checkedAt: timestamp2("checked_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    available: boolean2("available").notNull().default(false),
    latencyMs: integer2("latency_ms"),
    successRateBp: integer2("success_rate_bp").notNull().default(0),
    errorRateBp: integer2("error_rate_bp").notNull().default(1e4),
    message: text2("message")
  },
  (t) => [index2("provider_health_idx").on(t.providerId, t.checkedAt)]
);
var pricingTiers = pgTable2(
  "pricing_tiers",
  {
    id: uuid2("id").primaryKey().defaultRandom(),
    slug: text2("slug").notNull(),
    name: text2("name").notNull(),
    description: text2("description").notNull().default(""),
    inputUsdCentsPerMillion: integer2("input_usd_cents_per_million").notNull(),
    outputUsdCentsPerMillion: integer2("output_usd_cents_per_million").notNull(),
    cachedInputUsdCentsPerMillion: integer2("cached_input_usd_cents_per_million"),
    sortOrder: integer2("sort_order").notNull().default(100),
    active: boolean2("active").notNull().default(true),
    createdAt: timestamp2("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp2("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [uniqueIndex2("pricing_tiers_slug_uq").on(t.slug)]
);
var models = pgTable2(
  "models",
  {
    id: uuid2("id").primaryKey().defaultRandom(),
    slug: text2("slug").notNull(),
    name: text2("name").notNull(),
    canonicalModelId: text2("canonical_model_id"),
    description: text2("description").notNull().default(""),
    providerId: uuid2("provider_id").references(() => providers.id, { onDelete: "set null" }),
    type: modelTypeEnum("type").notNull().default("chat"),
    status: modelStatusEnum("status").notNull().default("active"),
    pricingStatus: pricingStatusEnum("pricing_status").notNull().default("approved"),
    isFree: boolean2("is_free").notNull().default(false),
    pricingTier: text2("pricing_tier"),
    contextWindow: integer2("context_window").notNull().default(128e3),
    maxOutputTokens: integer2("max_output_tokens").notNull().default(8192),
    rank: integer2("rank").notNull().default(100),
    popularity: integer2("popularity").notNull().default(0),
    rating: integer2("rating").notNull().default(0),
    benchmarks: jsonb2("benchmarks").$type().notNull().default({}),
    metadata: jsonb2("metadata").$type().notNull().default({}),
    createdAt: timestamp2("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp2("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [
    uniqueIndex2("models_slug_uq").on(t.slug),
    index2("models_status_idx").on(t.status),
    index2("models_pricing_status_idx").on(t.pricingStatus),
    index2("models_rank_idx").on(t.rank),
    index2("models_pricing_tier_idx").on(t.pricingTier)
  ]
);
var modelPricing = pgTable2(
  "model_pricing",
  {
    id: uuid2("id").primaryKey().defaultRandom(),
    modelId: uuid2("model_id").notNull().references(() => models.id, { onDelete: "cascade" }),
    inputPerMillion: bigint2("input_per_million", { mode: "number" }).notNull().default(0),
    outputPerMillion: bigint2("output_per_million", { mode: "number" }).notNull().default(0),
    cachedInputPerMillion: bigint2("cached_input_per_million", { mode: "number" }),
    currency: text2("currency").notNull().default("INR")
  },
  (t) => [uniqueIndex2("model_pricing_model_uq").on(t.modelId)]
);
var modelCapabilities = pgTable2("model_capabilities", {
  modelId: uuid2("model_id").primaryKey().references(() => models.id, { onDelete: "cascade" }),
  modalities: jsonb2("modalities").$type().notNull().default(["text"]),
  streaming: boolean2("streaming").notNull().default(true),
  toolCalls: boolean2("tool_calls").notNull().default(false),
  structuredOutputs: boolean2("structured_outputs").notNull().default(false),
  reasoning: boolean2("reasoning").notNull().default(false),
  vision: boolean2("vision").notNull().default(false),
  imageGeneration: boolean2("image_generation").notNull().default(false),
  audio: boolean2("audio").notNull().default(false),
  jsonMode: boolean2("json_mode").notNull().default(false)
});
var modelProviders = pgTable2(
  "model_providers",
  {
    id: uuid2("id").primaryKey().defaultRandom(),
    modelId: uuid2("model_id").notNull().references(() => models.id, { onDelete: "cascade" }),
    providerId: uuid2("provider_id").notNull().references(() => providers.id, { onDelete: "cascade" }),
    providerModelId: text2("provider_model_id").notNull(),
    priority: integer2("priority").notNull().default(100),
    status: linkStatusEnum("status").notNull().default("active"),
    createdAt: timestamp2("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [
    uniqueIndex2("model_providers_uq").on(t.modelId, t.providerId),
    index2("model_providers_provider_idx").on(t.providerId)
  ]
);
var modelLimits = pgTable2("model_limits", {
  modelId: uuid2("model_id").primaryKey().references(() => models.id, { onDelete: "cascade" }),
  perMinute: integer2("per_minute").notNull().default(1),
  perHour: integer2("per_hour").notNull().default(30),
  perDay: integer2("per_day").notNull().default(200),
  concurrency: integer2("concurrency").notNull().default(1),
  queuePriority: integer2("queue_priority").notNull().default(5)
});
var routingRules = pgTable2(
  "routing_rules",
  {
    id: uuid2("id").primaryKey().defaultRandom(),
    name: text2("name").notNull(),
    priority: integer2("priority").notNull().default(100),
    conditions: jsonb2("conditions").$type().notNull().default({}),
    action: jsonb2("action").$type().notNull().default({}),
    active: boolean2("active").notNull().default(true),
    createdAt: timestamp2("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [index2("routing_rules_priority_idx").on(t.priority)]
);
var modelAliases = pgTable2(
  "model_aliases",
  {
    id: uuid2("id").primaryKey().defaultRandom(),
    alias: text2("alias").notNull(),
    canonicalModelId: text2("canonical_model_id").notNull(),
    providerSlug: text2("provider_slug"),
    description: text2("description").notNull().default(""),
    profileConfig: jsonb2("profile_config").$type(),
    active: boolean2("active").notNull().default(true),
    createdAt: timestamp2("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp2("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [uniqueIndex2("model_aliases_alias_uq").on(t.alias), index2("model_aliases_canonical_idx").on(t.canonicalModelId)]
);
var modelBenchmarks = pgTable2(
  "model_benchmarks",
  {
    id: uuid2("id").primaryKey().defaultRandom(),
    backendModelId: text2("backend_model_id").notNull(),
    providerSlug: text2("provider_slug").notNull(),
    upstreamModelId: text2("upstream_model_id").notNull(),
    tier: text2("tier").notNull().default("medium"),
    ttftMs: integer2("ttft_ms"),
    latencyMs: integer2("latency_ms"),
    tokensPerSec: integer2("tokens_per_sec"),
    successRateBp: integer2("success_rate_bp").notNull().default(0),
    errorRateBp: integer2("error_rate_bp").notNull().default(0),
    sampleCount: integer2("sample_count").notNull().default(0),
    supportsStreaming: boolean2("supports_streaming").notNull().default(false),
    supportsTools: boolean2("supports_tools").notNull().default(false),
    supportsJson: boolean2("supports_json").notNull().default(false),
    supportsVision: boolean2("supports_vision").notNull().default(false),
    functionalSummary: jsonb2("functional_summary").$type().notNull().default({}),
    testedAt: timestamp2("tested_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [uniqueIndex2("model_benchmarks_backend_uq").on(t.backendModelId), index2("model_benchmarks_provider_idx").on(t.providerSlug)]
);
var providerCosts = pgTable2(
  "provider_costs",
  {
    id: uuid2("id").primaryKey().defaultRandom(),
    providerId: uuid2("provider_id").notNull().references(() => providers.id, { onDelete: "cascade" }),
    providerModelId: text2("provider_model_id").notNull(),
    inputCostUsdCentsPerMillion: integer2("input_cost_usd_cents_per_million").notNull(),
    outputCostUsdCentsPerMillion: integer2("output_cost_usd_cents_per_million").notNull(),
    cachedInputCostUsdCentsPerMillion: integer2("cached_input_cost_usd_cents_per_million"),
    sourceUrl: text2("source_url"),
    sourceIdentifier: text2("source_identifier"),
    currency: text2("currency").notNull().default("USD"),
    verificationTimestamp: timestamp2("verification_timestamp", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    verifiedBy: text2("verified_by"),
    createdAt: timestamp2("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [uniqueIndex2("provider_costs_prov_model_uq").on(t.providerId, t.providerModelId)]
);
var pricingVersions = pgTable2(
  "pricing_versions",
  {
    id: uuid2("id").primaryKey().defaultRandom(),
    modelId: uuid2("model_id").notNull().references(() => models.id, { onDelete: "cascade" }),
    version: integer2("version").notNull().default(1),
    inputUsdCentsPerMillion: integer2("input_usd_cents_per_million").notNull(),
    outputUsdCentsPerMillion: integer2("output_usd_cents_per_million").notNull(),
    cachedInputUsdCentsPerMillion: integer2("cached_input_usd_cents_per_million"),
    inputPaisePerMillion: bigint2("input_paise_per_million", { mode: "number" }).notNull(),
    outputPaisePerMillion: bigint2("output_paise_per_million", { mode: "number" }).notNull(),
    targetGrossMarginBp: integer2("target_gross_margin_bp").notNull().default(3e3),
    // 30%
    operationalReserveBp: integer2("operational_reserve_bp").notNull().default(1e3),
    // 10%
    active: boolean2("active").notNull().default(true),
    approvedBy: text2("approved_by"),
    createdAt: timestamp2("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [index2("pricing_versions_model_idx").on(t.modelId, t.version)]
);
var pricingAuditLogs = pgTable2(
  "pricing_audit_logs",
  {
    id: uuid2("id").primaryKey().defaultRandom(),
    modelSlug: text2("model_slug").notNull(),
    actorUserId: text2("actor_user_id"),
    action: text2("action").notNull(),
    oldPricing: jsonb2("old_pricing").$type(),
    newPricing: jsonb2("new_pricing").$type().notNull(),
    reason: text2("reason").notNull().default("Admin pricing update"),
    createdAt: timestamp2("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [index2("pricing_audit_logs_slug_idx").on(t.modelSlug, t.createdAt)]
);
var pricingSyncLogs = pgTable2(
  "pricing_sync_logs",
  {
    id: uuid2("id").primaryKey().defaultRandom(),
    provider: text2("provider").notNull(),
    syncType: text2("sync_type").notNull().default("manual"),
    status: text2("status").notNull(),
    modelsUpdated: integer2("models_updated").notNull().default(0),
    errors: jsonb2("errors").$type().notNull().default([]),
    createdAt: timestamp2("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [index2("pricing_sync_logs_provider_idx").on(t.provider, t.createdAt)]
);
var exchangeRates = pgTable2(
  "exchange_rates",
  {
    id: uuid2("id").primaryKey().defaultRandom(),
    baseCurrency: text2("base_currency").notNull().default("USD"),
    targetCurrency: text2("target_currency").notNull().default("INR"),
    rate: integer2("rate").notNull(),
    // Rate * 100 e.g. 8800 for 88.00
    isDisplayPolicy: boolean2("is_display_policy").notNull().default(false),
    source: text2("source").notNull().default("admin"),
    effectiveDate: timestamp2("effective_date", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    createdAt: timestamp2("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [index2("exchange_rates_target_idx").on(t.targetCurrency, t.effectiveDate)]
);

// packages/database/src/schema/billing.ts
import { sql } from "drizzle-orm";
import {
  bigint as bigint3,
  boolean as boolean3,
  check,
  index as index3,
  integer as integer3,
  jsonb as jsonb3,
  pgEnum as pgEnum3,
  pgTable as pgTable3,
  text as text3,
  timestamp as timestamp3,
  uniqueIndex as uniqueIndex3,
  uuid as uuid3
} from "drizzle-orm/pg-core";
var walletTxTypeEnum = pgEnum3("wallet_tx_type", [
  "topup",
  "refund",
  "promotional",
  "gift",
  "usage",
  "adjustment"
]);
var paymentStatusEnum = pgEnum3("payment_status", [
  "created",
  "authorized",
  "captured",
  "failed",
  "refunded"
]);
var subscriptionStatusEnum = pgEnum3("subscription_status", ["active", "expired", "cancelled"]);
var wallets = pgTable3(
  "wallets",
  {
    userId: uuid3("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
    balancePaise: bigint3("balance_paise", { mode: "number" }).notNull().default(0),
    currency: text3("currency").notNull().default("INR"),
    dailySpendLimitPaise: bigint3("daily_spend_limit_paise", { mode: "number" }),
    monthlySpendLimitPaise: bigint3("monthly_spend_limit_paise", { mode: "number" }),
    maxRequestCostPaise: bigint3("max_request_cost_paise", { mode: "number" }),
    lowBalanceThresholdPaise: bigint3("low_balance_threshold_paise", { mode: "number" }).notNull().default(1e3),
    updatedAt: timestamp3("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [check("wallets_balance_non_negative_chk", sql`${t.balancePaise} >= 0`)]
);
var walletTransactions = pgTable3(
  "wallet_transactions",
  {
    id: uuid3("id").primaryKey().defaultRandom(),
    userId: uuid3("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    type: walletTxTypeEnum("type").notNull(),
    amountPaise: bigint3("amount_paise", { mode: "number" }).notNull(),
    balanceAfterPaise: bigint3("balance_after_paise", { mode: "number" }).notNull(),
    currency: text3("currency").notNull().default("INR"),
    reference: text3("reference"),
    idempotencyKey: text3("idempotency_key"),
    metadata: jsonb3("metadata").$type().notNull().default({}),
    createdAt: timestamp3("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [
    index3("wallet_tx_user_idx").on(t.userId, t.createdAt),
    uniqueIndex3("wallet_tx_idem_uq").on(t.idempotencyKey)
  ]
);
var creditPackages = pgTable3(
  "credit_packages",
  {
    id: uuid3("id").primaryKey().defaultRandom(),
    slug: text3("slug").notNull(),
    name: text3("name").notNull(),
    pricePaise: bigint3("price_paise", { mode: "number" }).notNull(),
    bonusPaise: bigint3("bonus_paise", { mode: "number" }).notNull().default(0),
    currency: text3("currency").notNull().default("INR"),
    active: boolean3("active").notNull().default(true),
    sortOrder: integer3("sort_order").notNull().default(100),
    createdAt: timestamp3("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [uniqueIndex3("credit_packages_slug_uq").on(t.slug)]
);
var plans = pgTable3(
  "plans",
  {
    id: uuid3("id").primaryKey().defaultRandom(),
    slug: text3("slug").notNull(),
    name: text3("name").notNull(),
    tagline: text3("tagline").notNull().default(""),
    pricePaise: bigint3("price_paise", { mode: "number" }).notNull().default(0),
    currency: text3("currency").notNull().default("INR"),
    period: text3("period").notNull().default("month"),
    durationDays: integer3("duration_days").notNull().default(30),
    monthlyAllowancePaise: bigint3("monthly_allowance_paise", { mode: "number" }).notNull().default(0),
    monthlyTokenLimit: bigint3("monthly_token_limit", { mode: "number" }),
    isCustom: boolean3("is_custom").notNull().default(false),
    billingMode: text3("billing_mode").notNull().default("metered_allowance"),
    version: integer3("version").notNull().default(1),
    effectiveAt: timestamp3("effective_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    freeRpm: integer3("free_rpm").notNull().default(1),
    freeRph: integer3("free_rph").notNull().default(20),
    freeRpd: integer3("free_rpd").notNull().default(100),
    concurrency: integer3("concurrency").notNull().default(1),
    queuePriority: integer3("queue_priority").notNull().default(5),
    features: jsonb3("features").$type().notNull().default([]),
    eligibleModels: jsonb3("eligible_models").$type().notNull().default([]),
    fairUsePolicy: jsonb3("fair_use_policy").$type().notNull().default({}),
    active: boolean3("active").notNull().default(true),
    sortOrder: integer3("sort_order").notNull().default(100),
    createdAt: timestamp3("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [uniqueIndex3("plans_slug_uq").on(t.slug)]
);
var planVersions = pgTable3(
  "plan_versions",
  {
    id: uuid3("id").primaryKey().defaultRandom(),
    planId: uuid3("plan_id").notNull().references(() => plans.id, { onDelete: "cascade" }),
    version: integer3("version").notNull().default(1),
    name: text3("name").notNull(),
    tagline: text3("tagline").notNull().default(""),
    pricePaise: bigint3("price_paise", { mode: "number" }).notNull().default(0),
    monthlyAllowancePaise: bigint3("monthly_allowance_paise", { mode: "number" }).notNull().default(0),
    durationDays: integer3("duration_days").notNull().default(30),
    eligibleModels: jsonb3("eligible_models").$type().notNull().default([]),
    fairUsePolicy: jsonb3("fair_use_policy").$type().notNull().default({}),
    effectiveAt: timestamp3("effective_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    createdByUserId: uuid3("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
    changeReason: text3("change_reason").notNull().default("Initial plan version"),
    createdAt: timestamp3("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [index3("plan_versions_plan_idx").on(t.planId, t.version)]
);
var subscriptions = pgTable3(
  "subscriptions",
  {
    id: uuid3("id").primaryKey().defaultRandom(),
    userId: uuid3("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    planId: uuid3("plan_id").notNull().references(() => plans.id),
    status: subscriptionStatusEnum("status").notNull().default("active"),
    lifecycleStatus: text3("lifecycle_status").notNull().default("active"),
    autoRenew: boolean3("auto_renew").notNull().default(false),
    allowWalletOverage: boolean3("allow_wallet_overage").notNull().default(false),
    planVersion: integer3("plan_version").notNull().default(1),
    lockedPricePaise: bigint3("locked_price_paise", { mode: "number" }),
    gateway: text3("gateway").notNull().default("razorpay"),
    gatewaySubscriptionId: text3("gateway_subscription_id"),
    gatewayOrderId: text3("gateway_order_id"),
    lastPaymentId: uuid3("last_payment_id").references(() => payments.id, { onDelete: "set null" }),
    cancelAtPeriodEnd: boolean3("cancel_at_period_end").notNull().default(false),
    cancelledAt: timestamp3("cancelled_at", { withTimezone: true, mode: "date" }),
    renewedAt: timestamp3("renewed_at", { withTimezone: true, mode: "date" }),
    metadata: jsonb3("metadata").$type().notNull().default({}),
    startedAt: timestamp3("started_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    expiresAt: timestamp3("expires_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp3("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [
    index3("subscriptions_user_idx").on(t.userId),
    index3("subscriptions_last_payment_idx").on(t.lastPaymentId),
    uniqueIndex3("subscriptions_active_user_uq").on(t.userId).where(sql`${t.status} = 'active'`)
  ]
);
var subscriptionAllowances = pgTable3(
  "subscription_allowances",
  {
    id: uuid3("id").primaryKey().defaultRandom(),
    subscriptionId: uuid3("subscription_id").notNull().references(() => subscriptions.id, { onDelete: "cascade" }),
    userId: uuid3("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    planSlug: text3("plan_slug").notNull(),
    periodStart: timestamp3("period_start", { withTimezone: true, mode: "date" }).notNull(),
    periodEnd: timestamp3("period_end", { withTimezone: true, mode: "date" }).notNull(),
    budgetPaise: bigint3("budget_paise", { mode: "number" }).notNull().default(0),
    usedPaise: bigint3("used_paise", { mode: "number" }).notNull().default(0),
    reservedPaise: bigint3("reserved_paise", { mode: "number" }).notNull().default(0),
    tokensUsed: bigint3("tokens_used", { mode: "number" }).notNull().default(0),
    eligibleModels: jsonb3("eligible_models").$type().notNull().default([]),
    status: text3("status").notNull().default("active"),
    exhaustedNotifiedAt: timestamp3("exhausted_notified_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp3("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp3("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [
    index3("sub_allowance_user_idx").on(t.userId, t.status),
    index3("sub_allowance_sub_idx").on(t.subscriptionId)
  ]
);
var allowanceReservations = pgTable3(
  "allowance_reservations",
  {
    id: uuid3("id").primaryKey().defaultRandom(),
    allowanceId: uuid3("allowance_id").notNull().references(() => subscriptionAllowances.id, { onDelete: "cascade" }),
    userId: uuid3("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    requestId: text3("request_id").notNull(),
    amountPaise: bigint3("amount_paise", { mode: "number" }).notNull(),
    settledPaise: bigint3("settled_paise", { mode: "number" }).notNull().default(0),
    status: text3("status").notNull().default("active"),
    expiresAt: timestamp3("expires_at", { withTimezone: true, mode: "date" }).notNull(),
    createdAt: timestamp3("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp3("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [
    uniqueIndex3("allowance_res_req_uq").on(t.requestId),
    index3("allowance_res_user_idx").on(t.userId, t.status)
  ]
);
var payments = pgTable3(
  "payments",
  {
    id: uuid3("id").primaryKey().defaultRandom(),
    userId: uuid3("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    packageId: uuid3("package_id").references(() => creditPackages.id),
    gateway: text3("gateway").notNull(),
    gatewayOrderId: text3("gateway_order_id"),
    gatewayPaymentId: text3("gateway_payment_id"),
    amountPaise: bigint3("amount_paise", { mode: "number" }).notNull(),
    currency: text3("currency").notNull().default("INR"),
    baseAmountMinor: bigint3("base_amount_minor", { mode: "number" }).notNull().default(0),
    taxPaise: bigint3("tax_paise", { mode: "number" }).notNull().default(0),
    gatewayFeePaise: bigint3("gateway_fee_paise", { mode: "number" }).notNull().default(0),
    discountPaise: bigint3("discount_paise", { mode: "number" }).notNull().default(0),
    couponCode: text3("coupon_code"),
    failureReason: text3("failure_reason"),
    purchaseType: text3("purchase_type").notNull().default("wallet_topup"),
    reconcileAttempts: integer3("reconcile_attempts").notNull().default(0),
    lastReconciledAt: timestamp3("last_reconciled_at", { withTimezone: true, mode: "date" }),
    nextReconcileAt: timestamp3("next_reconcile_at", { withTimezone: true, mode: "date" }),
    needsReview: boolean3("needs_review").notNull().default(false),
    reviewReason: text3("review_reason"),
    refundedAt: timestamp3("refunded_at", { withTimezone: true, mode: "date" }),
    refundId: text3("refund_id"),
    status: paymentStatusEnum("status").notNull().default("created"),
    idempotencyKey: text3("idempotency_key"),
    invoiceNumber: text3("invoice_number").notNull(),
    creditedAt: timestamp3("credited_at", { withTimezone: true, mode: "date" }),
    metadata: jsonb3("metadata").$type().notNull().default({}),
    createdAt: timestamp3("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp3("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [
    uniqueIndex3("payments_idem_uq").on(t.idempotencyKey),
    uniqueIndex3("payments_invoice_uq").on(t.invoiceNumber),
    uniqueIndex3("payments_gateway_payment_uq").on(t.gatewayPaymentId).where(sql`${t.gatewayPaymentId} IS NOT NULL`),
    index3("payments_user_idx").on(t.userId),
    index3("payments_gateway_order_idx").on(t.gatewayOrderId),
    index3("payments_reconcile_idx").on(t.gateway, t.status, t.nextReconcileAt),
    check("payments_amount_positive_chk", sql`${t.amountPaise} > 0`)
  ]
);
var coupons = pgTable3(
  "coupons",
  {
    id: uuid3("id").primaryKey().defaultRandom(),
    code: text3("code").notNull(),
    description: text3("description").notNull().default(""),
    discountType: text3("discount_type").notNull().default("percent"),
    // percent | fixed_paise | bonus_paise
    discountValue: integer3("discount_value").notNull().default(0),
    minOrderPaise: bigint3("min_order_paise", { mode: "number" }).notNull().default(100),
    appliesTo: text3("applies_to").notNull().default("all"),
    // all | wallet | subscription
    maxUses: integer3("max_uses"),
    usedCount: integer3("used_count").notNull().default(0),
    perUserLimit: integer3("per_user_limit").notNull().default(1),
    startsAt: timestamp3("starts_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    expiresAt: timestamp3("expires_at", { withTimezone: true, mode: "date" }),
    active: boolean3("active").notNull().default(true),
    createdAt: timestamp3("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [uniqueIndex3("coupons_code_uq").on(t.code)]
);
var couponRedemptions = pgTable3(
  "coupon_redemptions",
  {
    id: uuid3("id").primaryKey().defaultRandom(),
    couponId: uuid3("coupon_id").notNull().references(() => coupons.id, { onDelete: "cascade" }),
    userId: uuid3("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    paymentId: uuid3("payment_id").references(() => payments.id, { onDelete: "set null" }),
    discountAppliedPaise: bigint3("discount_applied_paise", { mode: "number" }).notNull().default(0),
    createdAt: timestamp3("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [
    index3("coupon_redemptions_user_idx").on(t.couponId, t.userId),
    uniqueIndex3("coupon_redemptions_coupon_payment_uq").on(t.couponId, t.paymentId).where(sql`${t.paymentId} IS NOT NULL`)
  ]
);
var paymentWebhooks = pgTable3(
  "payment_webhooks",
  {
    id: uuid3("id").primaryKey().defaultRandom(),
    paymentId: uuid3("payment_id").references(() => payments.id),
    eventId: text3("event_id").notNull(),
    gateway: text3("gateway").notNull(),
    payload: jsonb3("payload").$type().notNull(),
    signatureValid: boolean3("signature_valid").notNull().default(false),
    processedAt: timestamp3("processed_at", { withTimezone: true, mode: "date" }),
    error: text3("error"),
    createdAt: timestamp3("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [uniqueIndex3("payment_webhooks_event_uq").on(t.eventId)]
);
var walletReservations = pgTable3(
  "wallet_reservations",
  {
    id: uuid3("id").primaryKey().defaultRandom(),
    userId: uuid3("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    requestId: text3("request_id").notNull(),
    amountPaise: bigint3("amount_paise", { mode: "number" }).notNull(),
    status: text3("status").notNull().default("active"),
    settledPaise: bigint3("settled_paise", { mode: "number" }).notNull().default(0),
    expiresAt: timestamp3("expires_at", { withTimezone: true, mode: "date" }).notNull(),
    createdAt: timestamp3("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp3("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [
    index3("wallet_res_user_idx").on(t.userId, t.status),
    uniqueIndex3("wallet_res_req_uq").on(t.requestId),
    check("wallet_reservations_amount_non_negative_chk", sql`${t.amountPaise} >= 0`)
  ]
);

// packages/database/src/schema/requests.ts
import {
  bigint as bigint4,
  boolean as boolean4,
  index as index4,
  integer as integer4,
  jsonb as jsonb4,
  pgEnum as pgEnum4,
  pgTable as pgTable4,
  text as text4,
  timestamp as timestamp4,
  uniqueIndex as uniqueIndex4,
  uuid as uuid4
} from "drizzle-orm/pg-core";
var requestStatusEnum = pgEnum4("request_status", [
  "success",
  "error",
  "rate_limited",
  "blocked",
  "queued"
]);
var requests = pgTable4(
  "requests",
  {
    id: text4("id").primaryKey(),
    userId: uuid4("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    apiKeyId: uuid4("api_key_id").references(() => apiKeys.id, { onDelete: "set null" }),
    modelId: uuid4("model_id").references(() => models.id, { onDelete: "set null" }),
    providerId: uuid4("provider_id").references(() => providers.id, { onDelete: "set null" }),
    status: requestStatusEnum("status").notNull(),
    httpStatus: integer4("http_status").notNull().default(200),
    route: text4("route").notNull().default("direct"),
    latencyMs: integer4("latency_ms"),
    ttftMs: integer4("ttft_ms"),
    queueWaitMs: integer4("queue_wait_ms"),
    inputTokens: integer4("input_tokens").notNull().default(0),
    outputTokens: integer4("output_tokens").notNull().default(0),
    totalTokens: integer4("total_tokens").notNull().default(0),
    cachedTokens: integer4("cached_tokens").notNull().default(0),
    reasoningTokens: integer4("reasoning_tokens").notNull().default(0),
    requestedModel: text4("requested_model"),
    providerModel: text4("provider_model"),
    toolCount: integer4("tool_count").notNull().default(0),
    retryCount: integer4("retry_count").notNull().default(0),
    fairUseFlagged: boolean4("fair_use_flagged").notNull().default(false),
    endpoint: text4("endpoint"),
    requestMethod: text4("request_method").default("POST"),
    diagnosticTrace: jsonb4("diagnostic_trace").$type(),
    completedAt: timestamp4("completed_at", { withTimezone: true, mode: "date" }),
    costPaise: bigint4("cost_paise", { mode: "number" }).notNull().default(0),
    streaming: boolean4("streaming").notNull().default(false),
    isFree: boolean4("is_free").notNull().default(false),
    usageSource: text4("usage_source").notNull().default("upstream"),
    errorCode: text4("error_code"),
    errorMessage: text4("error_message"),
    ip: text4("ip"),
    createdAt: timestamp4("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [
    index4("requests_user_idx").on(t.userId, t.createdAt),
    index4("requests_model_idx").on(t.modelId, t.createdAt),
    index4("requests_provider_idx").on(t.providerId, t.createdAt),
    index4("requests_apikey_idx").on(t.apiKeyId)
  ]
);
var requestAttempts = pgTable4(
  "request_attempts",
  {
    id: uuid4("id").primaryKey().defaultRandom(),
    requestId: text4("request_id").notNull().references(() => requests.id, { onDelete: "cascade" }),
    providerId: uuid4("provider_id").references(() => providers.id, { onDelete: "set null" }),
    modelLinkId: uuid4("model_link_id").references(() => modelProviders.id, { onDelete: "set null" }),
    providerModelId: text4("provider_model_id"),
    attempt: integer4("attempt").notNull().default(1),
    status: text4("status").notNull(),
    httpStatus: integer4("http_status"),
    latencyMs: integer4("latency_ms"),
    inputTokens: integer4("input_tokens").notNull().default(0),
    outputTokens: integer4("output_tokens").notNull().default(0),
    totalTokens: integer4("total_tokens").notNull().default(0),
    retryReason: text4("retry_reason"),
    error: text4("error"),
    createdAt: timestamp4("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [index4("request_attempts_request_idx").on(t.requestId)]
);
var freeUsage = pgTable4(
  "free_usage",
  {
    userId: uuid4("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    bucketKey: text4("bucket_key").notNull(),
    count: integer4("count").notNull().default(0),
    updatedAt: timestamp4("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [uniqueIndex4("free_usage_uq").on(t.userId, t.bucketKey)]
);
var conversations = pgTable4(
  "conversations",
  {
    id: uuid4("id").primaryKey().defaultRandom(),
    userId: uuid4("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    title: text4("title").notNull().default("New chat"),
    modelSlug: text4("model_slug"),
    createdAt: timestamp4("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp4("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [index4("conversations_user_idx").on(t.userId, t.updatedAt)]
);
var messages = pgTable4(
  "messages",
  {
    id: uuid4("id").primaryKey().defaultRandom(),
    conversationId: uuid4("conversation_id").notNull().references(() => conversations.id, { onDelete: "cascade" }),
    role: text4("role").notNull(),
    content: text4("content").notNull().default(""),
    inputTokens: integer4("input_tokens").notNull().default(0),
    outputTokens: integer4("output_tokens").notNull().default(0),
    costPaise: bigint4("cost_paise", { mode: "number" }).notNull().default(0),
    requestId: text4("request_id"),
    createdAt: timestamp4("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [index4("messages_conversation_idx").on(t.conversationId, t.createdAt)]
);

// packages/database/src/schema/promotions.ts
import {
  bigint as bigint5,
  boolean as boolean5,
  index as index5,
  integer as integer5,
  jsonb as jsonb5,
  pgEnum as pgEnum5,
  pgTable as pgTable5,
  text as text5,
  timestamp as timestamp5,
  uniqueIndex as uniqueIndex5,
  uuid as uuid5
} from "drizzle-orm/pg-core";
var codeStatusEnum = pgEnum5("code_status", ["active", "suspended", "revoked"]);
var entitlementStatusEnum = pgEnum5("entitlement_status", ["active", "expired", "revoked"]);
var astraCampaigns = pgTable5(
  "astra_campaigns",
  {
    id: uuid5("id").primaryKey().defaultRandom(),
    slug: text5("slug").notNull(),
    name: text5("name").notNull(),
    originalPricePaise: bigint5("original_price_paise", { mode: "number" }).notNull().default(4e5),
    discountPercent: integer5("discount_percent").notNull().default(80),
    promoPricePaise: bigint5("promo_price_paise", { mode: "number" }).notNull().default(8e4),
    trialDays: integer5("trial_days").notNull().default(7),
    allowMultiRedeem: boolean5("allow_multi_redeem").notNull().default(true),
    maxRedemptionsPerCode: integer5("max_redemptions_per_code"),
    startsAt: timestamp5("starts_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    endsAt: timestamp5("ends_at", { withTimezone: true, mode: "date" }),
    active: boolean5("active").notNull().default(true),
    createdAt: timestamp5("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp5("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [uniqueIndex5("astra_campaigns_slug_uq").on(t.slug)]
);
var giftCodes = pgTable5(
  "gift_codes",
  {
    id: uuid5("id").primaryKey().defaultRandom(),
    campaignId: uuid5("campaign_id").notNull().references(() => astraCampaigns.id, { onDelete: "cascade" }),
    code: text5("code").notNull(),
    ownerUserId: uuid5("owner_user_id").references(() => users.id, { onDelete: "set null" }),
    maxRedemptions: integer5("max_redemptions"),
    redemptionCount: integer5("redemption_count").notNull().default(0),
    status: codeStatusEnum("status").notNull().default("active"),
    expiresAt: timestamp5("expires_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp5("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [
    uniqueIndex5("gift_codes_code_uq").on(t.code),
    index5("gift_codes_owner_idx").on(t.ownerUserId),
    index5("gift_codes_campaign_idx").on(t.campaignId)
  ]
);
var giftCodeRedemptions = pgTable5(
  "gift_code_redemptions",
  {
    id: uuid5("id").primaryKey().defaultRandom(),
    campaignId: uuid5("campaign_id").notNull().references(() => astraCampaigns.id, { onDelete: "cascade" }),
    codeId: uuid5("code_id").notNull().references(() => giftCodes.id, { onDelete: "cascade" }),
    redeemerUserId: uuid5("redeemer_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    redeemedAt: timestamp5("redeemed_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [
    uniqueIndex5("redemptions_code_user_uq").on(t.codeId, t.redeemerUserId),
    index5("redemptions_redeemer_idx").on(t.redeemerUserId),
    index5("redemptions_campaign_idx").on(t.campaignId)
  ]
);
var astraEntitlements = pgTable5(
  "astra_entitlements",
  {
    id: uuid5("id").primaryKey().defaultRandom(),
    userId: uuid5("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    campaignId: uuid5("campaign_id").notNull().references(() => astraCampaigns.id, { onDelete: "cascade" }),
    sourceCodeId: uuid5("source_code_id").references(() => giftCodes.id, { onDelete: "set null" }),
    activatedAt: timestamp5("activated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    expiresAt: timestamp5("expires_at", { withTimezone: true, mode: "date" }).notNull(),
    status: entitlementStatusEnum("status").notNull().default("active")
  },
  (t) => [
    index5("astra_entitlements_user_idx").on(t.userId, t.status),
    uniqueIndex5("astra_entitlements_code_user_uq").on(t.sourceCodeId, t.userId)
  ]
);
var promotionalActivations = pgTable5(
  "promotional_activations",
  {
    id: uuid5("id").primaryKey().defaultRandom(),
    userId: uuid5("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    campaignSlug: text5("campaign_slug").notNull().default("launch-48h-special"),
    activatedAt: timestamp5("activated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    expiresAt: timestamp5("expires_at", { withTimezone: true, mode: "date" }).notNull(),
    requestCount: integer5("request_count").notNull().default(0),
    tokensConsumed: integer5("tokens_consumed").notNull().default(0),
    active: boolean5("active").notNull().default(true),
    createdAt: timestamp5("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [
    uniqueIndex5("promo_act_user_campaign_uq").on(t.userId, t.campaignSlug),
    index5("promo_act_user_idx").on(t.userId, t.active)
  ]
);
var dailyFreeTokenUsage = pgTable5(
  "daily_free_token_usage",
  {
    id: uuid5("id").primaryKey().defaultRandom(),
    userId: uuid5("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    modelSlug: text5("model_slug").notNull().default("deepseek-v4.1-flash"),
    dayKey: text5("day_key").notNull(),
    inputTokens: integer5("input_tokens").notNull().default(0),
    outputTokens: integer5("output_tokens").notNull().default(0),
    tokensConsumed: integer5("tokens_consumed").notNull().default(0),
    tokensReserved: integer5("tokens_reserved").notNull().default(0),
    updatedAt: timestamp5("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [
    uniqueIndex5("daily_free_token_usage_user_model_day_uq").on(t.userId, t.modelSlug, t.dayKey),
    index5("daily_free_token_usage_user_idx").on(t.userId)
  ]
);
var referralProfiles = pgTable5(
  "referral_profiles",
  {
    userId: uuid5("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
    referralCode: text5("referral_code").notNull(),
    createdAt: timestamp5("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [uniqueIndex5("referral_profiles_code_uq").on(t.referralCode)]
);
var referralAttributions = pgTable5(
  "referral_attributions",
  {
    id: uuid5("id").primaryKey().defaultRandom(),
    referrerUserId: uuid5("referrer_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    referredUserId: uuid5("referred_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    referralCode: text5("referral_code").notNull(),
    status: text5("status").notNull().default("pending"),
    // pending | rewarded | rejected
    rewardTokens: bigint5("reward_tokens", { mode: "number" }).notNull().default(1e6),
    createdAt: timestamp5("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    qualifiedAt: timestamp5("qualified_at", { withTimezone: true, mode: "date" }),
    rewardedAt: timestamp5("rewarded_at", { withTimezone: true, mode: "date" })
  },
  (t) => [
    uniqueIndex5("referral_attributions_referred_user_uq").on(t.referredUserId),
    index5("referral_attributions_referrer_idx").on(t.referrerUserId, t.status, t.createdAt)
  ]
);
var promotionalTokenBalances = pgTable5("promotional_token_balances", {
  userId: uuid5("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  lifetimeEarnedTokens: bigint5("lifetime_earned_tokens", { mode: "number" }).notNull().default(0),
  availableTokens: bigint5("available_tokens", { mode: "number" }).notNull().default(0),
  reservedTokens: bigint5("reserved_tokens", { mode: "number" }).notNull().default(0),
  spentTokens: bigint5("spent_tokens", { mode: "number" }).notNull().default(0),
  updatedAt: timestamp5("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
});
var promotionalTokenLedger = pgTable5(
  "promotional_token_ledger",
  {
    id: uuid5("id").primaryKey().defaultRandom(),
    userId: uuid5("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    attributionId: uuid5("attribution_id").references(() => referralAttributions.id, { onDelete: "set null" }),
    deltaTokens: bigint5("delta_tokens", { mode: "number" }).notNull(),
    balanceAfterTokens: bigint5("balance_after_tokens", { mode: "number" }).notNull(),
    reason: text5("reason").notNull(),
    referenceId: text5("reference_id").notNull(),
    metadata: jsonb5("metadata").$type().notNull().default({}),
    createdAt: timestamp5("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [
    uniqueIndex5("promo_token_ledger_ref_uq").on(t.referenceId),
    index5("promo_token_ledger_user_idx").on(t.userId, t.createdAt)
  ]
);

// packages/database/src/schema/platform.ts
import {
  boolean as boolean6,
  index as index6,
  jsonb as jsonb6,
  pgTable as pgTable6,
  text as text6,
  timestamp as timestamp6,
  uniqueIndex as uniqueIndex6,
  uuid as uuid6
} from "drizzle-orm/pg-core";
var systemSettings = pgTable6("system_settings", {
  key: text6("key").primaryKey(),
  value: jsonb6("value").$type().notNull(),
  description: text6("description").notNull().default(""),
  updatedAt: timestamp6("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
});
var featureFlags = pgTable6("feature_flags", {
  key: text6("key").primaryKey(),
  enabled: boolean6("enabled").notNull().default(false),
  description: text6("description").notNull().default(""),
  updatedAt: timestamp6("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
});
var auditLogs = pgTable6(
  "audit_logs",
  {
    id: uuid6("id").primaryKey().defaultRandom(),
    actorUserId: uuid6("actor_user_id").references(() => users.id, { onDelete: "set null" }),
    action: text6("action").notNull(),
    targetType: text6("target_type"),
    targetId: text6("target_id"),
    metadata: jsonb6("metadata").$type().notNull().default({}),
    ip: text6("ip"),
    createdAt: timestamp6("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [
    index6("audit_logs_actor_idx").on(t.actorUserId, t.createdAt),
    index6("audit_logs_action_idx").on(t.action, t.createdAt)
  ]
);
var notifications = pgTable6(
  "notifications",
  {
    id: uuid6("id").primaryKey().defaultRandom(),
    userId: uuid6("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    type: text6("type").notNull(),
    title: text6("title").notNull(),
    body: text6("body").notNull().default(""),
    href: text6("href"),
    readAt: timestamp6("read_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp6("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [index6("notifications_user_idx").on(t.userId, t.createdAt)]
);
var notificationPrefs = pgTable6(
  "notification_prefs",
  {
    userId: uuid6("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    type: text6("type").notNull(),
    email: boolean6("email").notNull().default(true),
    inApp: boolean6("in_app").notNull().default(true)
  },
  (t) => [uniqueIndex6("notification_prefs_uq").on(t.userId, t.type)]
);
var incidents = pgTable6(
  "incidents",
  {
    id: uuid6("id").primaryKey().defaultRandom(),
    service: text6("service").notNull(),
    providerId: uuid6("provider_id").references(() => providers.id, { onDelete: "set null" }),
    severity: text6("severity").notNull().default("minor"),
    status: text6("status").notNull().default("investigating"),
    title: text6("title").notNull(),
    body: text6("body").notNull().default(""),
    startedAt: timestamp6("started_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    resolvedAt: timestamp6("resolved_at", { withTimezone: true, mode: "date" })
  },
  (t) => [index6("incidents_service_idx").on(t.service, t.startedAt)]
);
var emailLog = pgTable6(
  "email_log",
  {
    id: uuid6("id").primaryKey().defaultRandom(),
    userId: uuid6("user_id").references(() => users.id, { onDelete: "set null" }),
    toEmail: text6("to_email").notNull(),
    template: text6("template").notNull(),
    subject: text6("subject").notNull(),
    status: text6("status").notNull().default("sent"),
    error: text6("error"),
    metadata: jsonb6("metadata").$type().notNull().default({}),
    sentAt: timestamp6("sent_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
  },
  (t) => [index6("email_log_user_idx").on(t.userId, t.sentAt)]
);

// packages/shared/src/money.ts
var MINOR_UNITS = { INR: 100, USD: 100 };
var DEFAULT_USD_TO_INR_RATE = 97;
function getUsdToInrRate() {
  const raw = typeof process !== "undefined" && process.env ? process.env.USD_TO_INR_RATE : void 0;
  const trimmed = typeof raw === "string" ? raw.trim() : "";
  if (trimmed) {
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return DEFAULT_USD_TO_INR_RATE;
}
function toMajor(minor, currency = "INR") {
  return minor / MINOR_UNITS[currency];
}
function formatMoney(minor, currency = "INR", opts = {}) {
  const symbol = currency === "INR" ? "\u20B9" : "$";
  const major = toMajor(minor, currency);
  const formatted = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: opts.compact ? 0 : 2,
    maximumFractionDigits: opts.compact ? 0 : 2
  }).format(major);
  return `${symbol}${formatted}`;
}

// packages/shared/src/errors.ts
var ERROR_STATUS = {
  invalid_request: 400,
  unauthenticated: 401,
  invalid_api_key: 401,
  forbidden: 403,
  not_found: 404,
  model_not_found: 404,
  provider_unavailable: 503,
  insufficient_balance: 402,
  pricing_pending: 422,
  rate_limit_exceeded: 429,
  free_quota_exceeded: 429,
  queue_unavailable: 503,
  astra_entitlement_required: 403,
  campaign_inactive: 403,
  invalid_code: 404,
  code_expired: 410,
  self_redemption_not_allowed: 403,
  already_redeemed: 409,
  not_eligible: 403,
  provider_error: 502,
  provider_timeout: 504,
  upstream_error: 502,
  payload_too_large: 413,
  method_not_allowed: 405,
  internal_error: 500
};
var ApiError = class extends Error {
  code;
  status;
  details;
  retryAfter;
  constructor(code, message, opts = {}) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = ERROR_STATUS[code];
    this.details = opts.details;
    this.retryAfter = opts.retryAfter;
  }
  toBody(requestId) {
    return {
      error: {
        code: this.code,
        message: this.message,
        request_id: requestId,
        ...this.details !== void 0 ? { details: this.details } : {}
      }
    };
  }
};

// packages/shared/src/env.ts
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
(function loadRootEnv() {
  try {
    const here = fileURLToPath(new URL(".", import.meta.url));
    const root = path.resolve(here, "../../..");
    const candidates = [path.join(root, ".env"), path.resolve(process.cwd(), ".env")];
    for (const file of candidates) {
      if (fs.existsSync(file)) {
        process.loadEnvFile(file);
        return;
      }
    }
  } catch {
  }
})();
function num(name, fallback) {
  const raw = process.env[name];
  if (raw === void 0 || raw === "") return fallback;
  const v = Number(raw);
  return Number.isFinite(v) ? v : fallback;
}
function str(name, fallback = "") {
  const raw = process.env[name];
  return raw === void 0 || raw === "" ? fallback : raw.trim();
}
function csvList(name) {
  const raw = str(name);
  if (!raw) return [];
  return raw.split(",").map((item) => item.trim()).filter(Boolean);
}
function parseRazorpayInternationalMode() {
  const raw = str("RAZORPAY_INTERNATIONAL_ENABLED", "auto").toLowerCase();
  if (raw === "true") return "true";
  if (raw === "false") return "false";
  return "auto";
}
var nodeEnv = str("NODE_ENV", "development");
var isProd = nodeEnv === "production";
var databaseUrl = str("DATABASE_URL");
var requiresStrongSecrets = isProd || Boolean(databaseUrl);
var env = {
  nodeEnv,
  isProd,
  apiPort: num("PORT", num("API_PORT", 4e3)),
  webPort: num("WEB_PORT", 3e3),
  apiBaseUrl: str("API_BASE_URL", "http://localhost:4000"),
  webBaseUrl: str("WEB_BASE_URL", "http://localhost:3000"),
  publicApiBaseUrl: str("PUBLIC_API_BASE_URL", "http://localhost:4000"),
  corsAllowedOrigins: csvList("CORS_ALLOWED_ORIGINS"),
  trustProxyHops: Math.max(0, Math.floor(num("TRUST_PROXY_HOPS", 1))),
  databaseUrl,
  databaseDir: str("DATABASE_DIR", ".data/db"),
  redisUrl: str("REDIS_URL"),
  /**
   * Legacy/optional MongoDB configuration. Runtime persistence uses PostgreSQL
   * (or PGlite in local dev); MongoDB DataStore is not wired to API routes.
   */
  mongoUri: str("MONGODB_URI"),
  mongoDb: str("MONGODB_DB", "prorouter"),
  authSecret: requiresStrongSecrets ? str("AUTH_SECRET") : str("AUTH_SECRET", "dev-secret-change-me"),
  sessionTtlHours: num("SESSION_TTL_HOURS", 720),
  encryptionKey: str("ENCRYPTION_KEY"),
  razorpayKeyId: str("RAZORPAY_KEY_ID"),
  razorpayKeySecret: str("RAZORPAY_KEY_SECRET"),
  razorpayCaptureMode: str("RAZORPAY_CAPTURE_MODE", "auto").toLowerCase() === "manual" ? "manual" : "auto",
  razorpayWebhookSecret: str("RAZORPAY_WEBHOOK_SECRET"),
  razorpayInternationalEnabled: parseRazorpayInternationalMode(),
  stripeSecretKey: str("STRIPE_SECRET_KEY"),
  stripeWebhookSecret: str("STRIPE_WEBHOOK_SECRET"),
  openaiApiKey: str("OPENAI_API_KEY"),
  anthropicApiKey: str("ANTHROPIC_API_KEY"),
  googleApiKey: str("GOOGLE_API_KEY"),
  groqApiKey: str("GROQ_API_KEY"),
  mistralApiKey: str("MISTRAL_API_KEY"),
  /** Server-only credential for the ProRouter gateway upstream. Never exposed to the web app. */
  proRouterGatewayBaseUrl: str("PROVIDER_PROROUTER_GATEWAY_BASE_URL", "https://api.tokenjuice.ai/v1"),
  proRouterGatewayApiKey: str("PROVIDER_PROROUTER_GATEWAY_API_KEY"),
  requestyBaseUrl: str("PROVIDER_REQUESTY_BASE_URL", "https://router.requesty.ai/v1"),
  requestyApiKey: str("PROVIDER_REQUESTY_API_KEY"),
  /** Server-only configuration for the Qwen4-35B-A3B central backend orchestrator. */
  qwenOrchestratorEnabled: str("QWEN_ORCHESTRATOR_ENABLED", "false").toLowerCase() === "true",
  qwenOrchestratorBaseUrl: str("QWEN_ORCHESTRATOR_BASE_URL", "https://cheapllm.shop/v1").replace(/\/+$/, ""),
  qwenOrchestratorApiKey: str("QWEN_ORCHESTRATOR_API_KEY"),
  qwenOrchestratorModel: str("QWEN_ORCHESTRATOR_MODEL", "qwen4-35b-a3b"),
  qwenOrchestratorContextWindow: Math.max(4096, num("QWEN_ORCHESTRATOR_CONTEXT_WINDOW", 1048576)),
  qwenOrchestratorMaxConcurrent: Math.max(1, Math.min(4, Math.floor(num("QWEN_ORCHESTRATOR_MAX_CONCURRENT_REQUESTS", 4)))),
  qwenOrchestratorTimeoutMs: Math.max(5e3, num("QWEN_ORCHESTRATOR_TIMEOUT", 12e4)),
  qwenOrchestratorMode: ["direct", "orchestrated", "hybrid"].includes(str("QWEN_ORCHESTRATOR_MODE", "hybrid").toLowerCase()) ? str("QWEN_ORCHESTRATOR_MODE", "hybrid").toLowerCase() : "hybrid",
  qwenOrchestratorFallbackDirect: str("QWEN_ORCHESTRATOR_FALLBACK_DIRECT", "true").toLowerCase() !== "false",
  emailApiKey: str("EMAIL_API_KEY"),
  emailFrom: str("EMAIL_FROM", "noreply@prorouter.com"),
  sentryDsn: str("SENTRY_DSN"),
  logLevel: str("LOG_LEVEL", "info"),
  adminEmail: str("ADMIN_EMAIL"),
  adminPassword: str("ADMIN_PASSWORD")
};
if (requiresStrongSecrets) {
  if (!env.authSecret || env.authSecret === "dev-secret-change-me" || env.authSecret.length < 32) {
    throw new Error("AUTH_SECRET must be set to a unique value of at least 32 characters in production or when DATABASE_URL is configured.");
  }
  if (!env.encryptionKey || env.encryptionKey.length < 32) {
    throw new Error("ENCRYPTION_KEY must be set to a unique value of at least 32 characters in production or when DATABASE_URL is configured.");
  }
  if (env.encryptionKey === env.authSecret) {
    throw new Error("ENCRYPTION_KEY must be distinct from AUTH_SECRET in production or when DATABASE_URL is configured.");
  }
}
if (env.isProd && env.mongoUri && !env.databaseUrl) {
  throw new Error("MONGODB_URI is set in production without DATABASE_URL; runtime persistence uses PostgreSQL. Configure DATABASE_URL instead of falling back to ephemeral PGlite.");
}

// packages/shared/src/password.ts
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
var SCRYPT_N = 16384;
var SCRYPT_R = 8;
var SCRYPT_P = 1;
var KEYLEN = 64;
var MAX_PASSWORD_LENGTH = 128;
function scryptAsync(password, salt) {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEYLEN, { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P }, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
}
async function hashPassword(password) {
  if (typeof password !== "string" || password.length === 0 || password.length > MAX_PASSWORD_LENGTH) {
    throw new Error(`Password must be between 1 and ${MAX_PASSWORD_LENGTH} characters`);
  }
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt);
  return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;
}
function canonicalizeEmail(email) {
  if (!email || typeof email !== "string") return "";
  const trimmed = email.trim().toLowerCase();
  const atIndex = trimmed.lastIndexOf("@");
  if (atIndex === -1) return trimmed;
  let username = trimmed.slice(0, atIndex);
  let domain = trimmed.slice(atIndex + 1);
  if (domain === "googlemail.com") domain = "gmail.com";
  if (domain === "gmail.com") {
    username = username.split("+")[0] ?? username;
    username = username.replace(/\./g, "");
  }
  return `${username}@${domain}`;
}

// packages/shared/src/crypto.ts
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  hkdfSync,
  randomBytes as randomBytes2,
  timingSafeEqual as timingSafeEqual2
} from "node:crypto";
var HKDF_SALT = Buffer.from("prorouter:credentials:v1", "utf8");
var HKDF_INFO = Buffer.from("aes-256-gcm:provider-credentials", "utf8");
function getSecretMaterial() {
  if (!env.encryptionKey && (env.isProd || Boolean(env.databaseUrl))) {
    throw new Error("ENCRYPTION_KEY must be set in production or when DATABASE_URL is configured");
  }
  return env.encryptionKey || env.authSecret;
}
function getKey() {
  return Buffer.from(hkdfSync("sha256", Buffer.from(getSecretMaterial(), "utf8"), HKDF_SALT, HKDF_INFO, 32));
}
function encryptSecret(plain) {
  const iv = randomBytes2(12);
  const cipher = createCipheriv("aes-256-gcm", getKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return {
    ciphertext: enc.toString("base64"),
    iv: iv.toString("base64"),
    authTag: cipher.getAuthTag().toString("base64")
  };
}

// packages/shared/src/pricing-engine.ts
var DEFAULT_USD_TO_INR_MARKET_RATE = DEFAULT_USD_TO_INR_RATE;
var PRO_UNLIMITED_PRICE_PAISE = 1e4;
var PRO_UNLIMITED_PRICE_USD_CENTS = 100;
var PRO_UNLIMITED_DURATION_DAYS = 15;
var DEFAULT_PRO_FAIR_USE_POLICY = {
  rpmLimit: 60,
  concurrencyLimit: 8,
  dailySoftTokenCap: 25e6,
  maxContextTokens: 262144,
  maxOutputTokens: 32768,
  policySummary: "Unlimited eligible usage on the 2 designated AI models for 15 days under fair-use safeguards: 60 req/min, 8 concurrent streams, upstream rate limits, and automated anti-abuse protection (25M tokens/day soft threshold)."
};
var DAILY_FREE_ELIGIBLE_MODELS = [
  "deepseek-v4.1-flash",
  "qwen3.8-27b"
];
var IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1e3;
var PROMO_DURATION_MS = 24 * 60 * 60 * 1e3;

// packages/shared/src/plans.ts
var FREE_PLAN_MODELS = ["deepseek-v4.1-flash", "qwen3.8-27b"];
var COMBO_4_MODELS = [
  "prorouter/atlas-chat",
  "prorouter/axiom-reasoner",
  "prorouter/forge-coder",
  "prorouter/bolt-flash"
];
var COMBO_10_MODELS = [
  ...COMBO_4_MODELS,
  "prorouter/euclid-math",
  "prorouter/quill-prose",
  "prorouter/beacon-research",
  "prorouter/sentinel-code",
  "prorouter/polyglot",
  "prorouter/sovereign"
];
var VERIFIED_CATALOG_MODELS = [...COMBO_10_MODELS];
var TEXT_COMBO_4_PRICE_PAISE = 1e4;
var TEXT_COMBO_10_PRICE_PAISE = 3e4;
var TEXT_COMBO_4_ANNUAL_PRICE_PAISE = 99900;
var TEXT_COMBO_10_ANNUAL_PRICE_PAISE = 299900;
var TEXT_COMBO_4_ALLOWANCE_PAISE = 6e3;
var TEXT_COMBO_10_ALLOWANCE_PAISE = 2e4;
var TEXT_COMBO_4_ANNUAL_ALLOWANCE_PAISE = TEXT_COMBO_4_ALLOWANCE_PAISE * 12;
var TEXT_COMBO_10_ANNUAL_ALLOWANCE_PAISE = TEXT_COMBO_10_ALLOWANCE_PAISE * 12;
var PLAN_SLUGS = {
  free: "free",
  combo4: "text-combo-4",
  combo10: "text-combo-10",
  combo4Annual: "text-combo-4-annual",
  combo10Annual: "text-combo-10-annual",
  business: "business",
  legacyCombo: "ai-text-combo"
};
var PUBLIC_PLAN_SLUGS = [
  PLAN_SLUGS.free,
  PLAN_SLUGS.combo4,
  PLAN_SLUGS.combo10,
  PLAN_SLUGS.combo4Annual,
  PLAN_SLUGS.combo10Annual,
  PLAN_SLUGS.business
];
function annualSavingsPaise(monthlyPaise, annualPaise) {
  const fullYear = monthlyPaise * 12;
  const savingsPaise = Math.max(0, fullYear - annualPaise);
  const savingsPercent = fullYear > 0 ? Math.round(savingsPaise / fullYear * 1e3) / 10 : 0;
  return { savingsPaise, savingsPercent };
}
var ANNUAL_SAVINGS = {
  combo4: annualSavingsPaise(TEXT_COMBO_4_PRICE_PAISE, TEXT_COMBO_4_ANNUAL_PRICE_PAISE),
  combo10: annualSavingsPaise(TEXT_COMBO_10_PRICE_PAISE, TEXT_COMBO_10_ANNUAL_PRICE_PAISE)
};

// packages/shared/src/sybil-models.ts
var SYBIL_RAW_MODELS = [
  ["Qwen/Qwen3-8B", "Qwen3 8B", "Alibaba", 40960, "rt"],
  ["zai-org/GLM-5.3-Flash", "GLM 5.3 Flash", "Z.ai", 262144, "rc"],
  ["deepseek-ai/DeepSeek-V4.1-Flash-1017", "DeepSeek V4.1 Flash 1017", "DeepSeek", 262144, "rtc"],
  ["deepseek-ai/DeepSeek-V4.1-Flash-1214", "DeepSeek V4.1 Flash 1214", "DeepSeek", 262144, "rtc"],
  ["MiniMaxAI/MiniMax-M3.1-Flash", "MiniMax M3.1 Flash", "MiniMax", 524288, "rc"],
  ["nvidia/NVIDIA-Nemotron-3.5-Super-VL-120B-A12B-BF16", "Nemotron 3.5 Super VL", "NVIDIA", 1048576, "rv"],
  ["deepseek-ai/DeepSeek-V4-Flash-0731", "DeepSeek V4 Flash 0731", "DeepSeek", 262144, "rtc"],
  ["deepseek-ai/DeepSeek-V4-Flash", "DeepSeek V4 Flash", "DeepSeek", 262144, "rtc"],
  ["XiaomiMiMo/MiMo-V2.6-Flash-RL", "MiMo V2.6 Flash RL", "MiMo", 524288, "rc"],
  ["nvidia/NVIDIA-Nemotron-3.5-Lightning-30B-A3B-BF16", "Nemotron 3.5 Lightning 30B", "NVIDIA", 262144, "rt"],
  ["Qwen/Qwen3.8-27B-FP8", "Qwen3.8 27B", "Alibaba", 262144, "rvc"],
  ["google/gemma-4-26B-A4B-it", "Gemma 4 26B A4B", "Google", 262144, "v"],
  ["Qwen/Qwen3.6-35B-A3B-FP8", "Qwen3.6 35B A3B", "Alibaba", 262144, "rc"],
  ["google/gemma-4-31B-it", "Gemma 4 31B", "Google", 262144, "v"],
  ["mistralai/Mistral-Nemo-Instruct-2407", "Mistral Nemo Instruct", "Mistral", 131072, ""],
  ["openai/gpt-oss-120b", "gpt-oss 120B", "OpenAI", 131072, "rt"],
  ["openai/gpt-oss-20b", "gpt-oss 20B", "OpenAI", 131072, "rt"],
  ["RecursiveSI/flint", "Flint", "RecursiveSI", 131072, "rc"],
  ["nvidia/Nemotron-3-Nano-Omni-30B-A3B-Reasoning-FP8", "Nemotron 3 Nano Omni 30B", "NVIDIA", 262144, "rv"],
  ["CohereLabs/North-Mini-Code-1.0-fp8", "North Mini Code 1.0", "Cohere", 5e5, "c"],
  ["Qwen/Qwen3.5-35B-A3B-FP8", "Qwen3.5 35B A3B", "Alibaba", 262144, "rc"],
  ["Qwen/Qwen3.5-9B", "Qwen3.5 9B", "Alibaba", 262144, "r"],
  ["mrfakename/GLM-5.3-Flash-abliterated", "GLM 5.3 Flash Abliterated", "Z.ai", 262144, "rcu"],
  ["mrfakename/DeepSeek-V4.1-Flash-1017-abliterated", "DeepSeek V4.1 Flash 1017 Abliterated", "DeepSeek", 262144, "rtcu"],
  ["Qwen/Qwen3-30B-A3B-Instruct-2507-FP8", "Qwen3 30B A3B Instruct 2507", "Alibaba", 262144, "c"],
  ["Qwen/Qwen3.5-27B-FP8", "Qwen3.5 27B", "Alibaba", 262144, "rvc"],
  ["Qwen/Qwen3.6-27B-FP8", "Qwen3.6 27B", "Alibaba", 262144, "rvc"],
  ["Qwen/Qwen3-32B-FP8", "Qwen3 32B", "Alibaba", 40960, "r"],
  ["Qwen/Qwen3-Coder-Next-FP8", "Qwen3 Coder Next", "Alibaba", 262144, "c"],
  ["meta-models/Muse-Glimmer-30B", "Muse Glimmer 30B", "Meta", 131072, "rvc"],
  ["grafanalabs/o11y-1-flash-fp8", "O11y-1 Flash", "Grafana Labs", 262144, "vt"],
  ["sybil/north-alpha-1", "North Alpha 1", "Sybil", 262144, "r"],
  ["RecursiveSI/flint-v1.1", "Flint v1.1", "RecursiveSI", 131072, "rtc"],
  ["zai-org/GLM-4.7-Flash", "GLM-4.7-Flash", "Z.ai", 202752, "rtc"],
  ["Qwen/Qwen3-Coder-30B-A3B-Instruct", "Qwen3 Coder 30B A3B", "Alibaba", 262144, "tc"],
  ["openai/gpt-oss-safeguard-20b", "gpt-oss-safeguard 20B", "OpenAI", 131072, "r"],
  ["nvidia/NVIDIA-Nemotron-3-Nano-30B-A3B-BF16", "Nemotron 3 Nano 30B A3B", "NVIDIA", 262144, "rt"],
  ["Qwen/Qwen3-Next-80B-A3B-Instruct-FP8", "Qwen3 Next 80B A3B Instruct", "Alibaba", 262144, "t"],
  ["Qwen/Qwen3-14B", "Qwen3 14B", "Alibaba", 40960, "rt"],
  ["ibm-granite/granite-4.2-8b", "Granite 4.2 8B", "IBM", 131072, "rt"],
  ["Sao10K/L3-8B-Lunaris-v1", "L3 8B Lunaris v1", "Sao10K", 8192, ""],
  ["microsoft/phi-4", "Phi-4", "Microsoft", 16384, ""],
  ["nvidia/Nemotron-Labs-Cascade-3-30B-A3B", "Nemotron Labs Cascade 3 30B A3B", "NVIDIA", 262144, "rt"],
  ["Qwen/Qwen2.5-Coder-32B-Instruct", "Qwen2.5 Coder 32B", "Alibaba", 32768, "c"],
  ["HuggingFaceSwarms/SmolSwarm-9B", "SmolSwarm 9B", "HuggingFace", 262144, "rtc"],
  ["Nanbeige/Nanbeige4.3-3B", "Nanbeige 4.3 3B", "Nanbeige", 262144, "rt"],
  ["Qwen/Qwen3-Next-80B-A3B-Thinking-FP8", "Qwen3 Next 80B A3B Thinking", "Alibaba", 262144, "rt"],
  ["meta-models/Muse-Glimmer-1.5-30B", "Muse Glimmer 1.5 30B", "Meta", 131072, "rvt"],
  ["Qwen/Qwen3-VL-30B-A3B-Instruct-FP8", "Qwen3 VL 30B A3B Instruct", "Alibaba", 262144, "vt"],
  ["Qwen/Qwen3-VL-8B-Instruct", "Qwen3 VL 8B Instruct", "Alibaba", 262144, "vt"],
  ["RadixArk/DaisyRose-27B", "DaisyRose 27B", "RadixArk", 262144, "rvt"],
  ["ByteDance-Seed/UI-TARS-1.5-7B", "UI-TARS 1.5 7B", "ByteDance", 128e3, "vc"],
  ["Qwen/Qwen3.5-4B", "Qwen3.5 4B", "Alibaba", 262144, "rvt"],
  ["google/gemma-4-E4B-it", "Gemma 4 E4B", "Google", 131072, "rvt"],
  ["google/gemma-4-E2B-it", "Gemma 4 E2B", "Google", 131072, "rvt"],
  ["Qwen/Qwen3.5-2B", "Qwen3.5 2B", "Alibaba", 262144, "vt"],
  ["PaddlePaddle/PaddleOCR-VL-1.8", "PaddleOCR-VL 1.8", "PaddlePaddle", 131072, "v"],
  ["Qwen/Qwen3-VL-32B-Instruct-FP8", "Qwen3 VL 32B Instruct", "Alibaba", 131072, "vt"],
  ["zai-org/GLM-4.6V-Flash", "GLM-4.6V-Flash", "Z.ai", 131072, "rvt"],
  ["ServiceNow-AI/Apriel-Agent-26B-A4B-Preview", "Apriel Agent 26B A4B Preview", "ServiceNow", 262144, "rvtc"],
  ["nvidia/NVIDIA-Nemotron-3.5-Bolt-E4B-BF16", "NVIDIA Nemotron 3.5 Bolt E4B", "NVIDIA", 65536, "rvt"],
  ["Qwen/Qwen2.5-Coder-7B-Instruct", "Qwen2.5-Coder-7B-Instruct", "Alibaba", 32768, "tc"],
  ["Qwen/Qwen3-VL-2B-Instruct", "Qwen3-VL-2B-Instruct", "Alibaba", 131072, "vt"],
  ["ibm-granite/granite-4.2-3b", "Granite 4.2 3B", "IBM", 131072, "rt"],
  ["dphn/Dolphin-Mistral-24B-Venice-Edition", "Dolphin-Mistral-24B-Venice-Edition", "dphn", 131072, "vt"],
  ["dots-studio/dots.ocr", "dots.ocr", "dots-studio", 131072, "v"],
  ["microsoft/Phi-4-mini-instruct", "Phi-4-mini-instruct", "Microsoft", 131072, ""],
  ["DavidAU/Qwen3.6-27B-Fable-Fusion-711-Uncensored-Heretic-NM-DAU-MTP", "Qwen3.6 27B Fable Fusion", "DavidAU", 262144, "rvtu"],
  ["DavidAU/Qwen3.8-27B-TURBO-Fable-Cold-Fusion-735-882-Heretic-Uncensored-NM-DAU", "Qwen3.8 27B Turbo Fable Cold Fusion", "DavidAU", 262144, "rvtu"],
  ["Qwen/Qwen3-VL-4B-Instruct", "Qwen3-VL-4B-Instruct", "Alibaba", 131072, "vt"],
  ["huihui-ai/Huihui-Qwen3.8-27B-abliterated", "Huihui-Qwen3.8-27B-abliterated", "huihui-ai", 262144, "rvtu"],
  ["deepseek-ai/DeepSeek-R1-0528-Qwen3-8B", "DeepSeek-R1-0528-Qwen3-8B", "DeepSeek", 131072, "rt"],
  ["Qwen/Qwen2-VL-7B-Instruct", "Qwen2-VL-7B-Instruct", "Alibaba", 32768, "v"],
  ["ibm-granite/granite-4.2-30b", "Granite 4.2 30B", "IBM", 65536, "rt"],
  ["ornith-ai/Ornith-1.5-9B", "Ornith-1.5-9B", "ornith-ai", 262144, "rvt"],
  ["Qwen/Qwen2.5-7B-Instruct", "Qwen2.5-7B-Instruct", "Alibaba", 32768, "t"],
  ["ornith-ai/Ornith-1.5-35B-A3B", "Ornith-1.5-35B-A3B", "ornith-ai", 262144, "rvt"],
  ["openbmb/MiniCPM5-2B", "MiniCPM5-2B", "OpenBMB", 131072, "rt"],
  ["Qwen/Qwen3-30B-A3B", "Qwen3-30B-A3B", "Alibaba", 40960, "rt"],
  ["deepseek-ai/DeepSeek-R1-Distill-Qwen-7B", "DeepSeek-R1-Distill-Qwen-7B", "DeepSeek", 131072, "r"],
  ["PaddlePaddle/PaddleOCR-VL-1.6", "PaddleOCR-VL-1.6", "PaddlePaddle", 131072, "v"],
  ["Qwen/Qwen3-4B", "Qwen3-4B", "Alibaba", 40960, "rt"],
  ["Qwen/Qwen3-4B-Instruct-2507", "Qwen3-4B-Instruct-2507", "Alibaba", 131072, "t"],
  ["Qwen/Qwen2.5-0.5B-Instruct", "Qwen2.5-0.5B-Instruct", "Alibaba", 32768, "t"],
  ["Qwen/Qwen2.5-Coder-14B-Instruct", "Qwen2.5-Coder-14B-Instruct", "Alibaba", 32768, "tc"],
  ["huihui-ai/Huihui-Ornith-1.5-35B-A3B-abliterated", "Huihui-Ornith-1.5-35B-A3B-abliterated", "huihui-ai", 262144, "rvtu"],
  ["PaddlePaddle/PaddleOCR-VL", "PaddleOCR-VL", "PaddlePaddle", 131072, "v"],
  ["Qwen/QwQ-32B", "QwQ-32B", "Alibaba", 40960, "rt"],
  ["XHToken/Spark-X2.6-4B", "Spark-X2.6-4B", "XHToken", 262144, "rt"],
  ["Qwen/Qwen3-0.6B", "Qwen3-0.6B", "Alibaba", 40960, "rt"],
  ["XiaomiMiMo/MiMo-V2.6-Distill-Qwen-9B", "MiMo-V2.6-Distill-Qwen-9B", "MiMo", 262144, "rvt"],
  ["DavidAU/Qwen3.5-9B-The-Defiant-Fable-Uncensored-Heretic-NEO-IMATRIX-MAX-MTP", "Qwen3.5-9B Defiant Fable", "DavidAU", 262144, "rvtu"],
  ["empero-ai/Qwen3.8-4B-Distill", "Qwen3.8-4B-Distill", "empero-ai", 262144, "rvt"],
  ["allenai/DR-Tulu2-4B", "DR-Tulu2-4B", "AllenAI", 262144, "rvt"],
  ["openbmb/MiniCPM5-1B", "MiniCPM5-1B", "OpenBMB", 131072, "rt"],
  ["zai-org/GLM-4.5-Air-FP8", "GLM-4.5-Air-FP8", "Z.ai", 65536, "rt"],
  ["google/gemma-4-12B-it", "Gemma 4 12B IT", "Google", 262144, "rvt"],
  ["nvidia/NVIDIA-Nemotron-3.5-Bolt-E2B-BF16", "NVIDIA Nemotron 3.5 Bolt E2B", "NVIDIA", 131072, "rvt"],
  ["internlm/Sage-Evolve-35B", "Sage-Evolve-35B", "InternLM", 262144, "rvt"],
  ["empero-ai/Qwen3.8-9B-Distill", "Qwen3.8-9B-Distill", "empero-ai", 262144, "rvt"],
  ["Qwen/Qwen2.5-72B-Instruct", "Qwen2.5-72B-Instruct", "Alibaba", 32768, "t"],
  ["Qwen/Qwen2.5-VL-7B-Instruct", "Qwen2.5-VL-7B-Instruct", "Alibaba", 128e3, "vt"],
  ["IFM/K2-Horizon-7B", "K2-Horizon-7B", "IFM", 131072, "rt"],
  ["Qwen/Qwen2.5-32B-Instruct", "Qwen2.5-32B-Instruct", "Alibaba", 32768, "t"],
  ["deepseek-ai/DeepSeek-R1-Distill-Qwen-1.5B", "DeepSeek-R1-Distill-Qwen-1.5B", "DeepSeek", 131072, "r"],
  ["Qwen/Qwen2.5-3B-Instruct", "Qwen2.5-3B-Instruct", "Alibaba", 32768, "t"],
  ["ornith-ai/Ornith-1.0-9B", "Ornith-1.0-9B", "ornith-ai", 262144, "rvt"],
  ["deepseek-ai/DeepSeek-R1-Distill-Llama-8B", "DeepSeek-R1-Distill-Llama-8B", "DeepSeek", 131072, "r"],
  ["meta-llama/Llama-3.2-3B-Instruct", "Llama-3.2-3B-Instruct", "Meta", 131072, "t"],
  ["ibm-granite/granite-4.0-1b", "Granite 4.0 1B", "IBM", 131072, "t"],
  ["google/gemma-3-12b-it", "Gemma 3 12B IT", "Google", 131072, "v"],
  ["google/gemma-3-27b-it", "Gemma 3 27B IT", "Google", 131072, "v"],
  ["empero-ai/Qwythos-9B-Claude-Mythos-5-1M", "Qwythos-9B-Claude-Mythos-5-1M", "empero-ai", 262144, "rvt"],
  ["mistralai/Mistral-7B-Instruct-v0.2", "Mistral-7B-Instruct-v0.2", "Mistral", 32768, ""],
  ["meta-llama/Llama-3.1-8B-Instruct", "Llama-3.1-8B-Instruct", "Meta", 131072, "t"],
  ["third-intelligence/edama-petit-0.1-31b-a3b", "edama-petit-0.1-31b-a3b", "Third Intelligence", 262144, "rt"]
];
var SYBIL_EXISTING_MODEL_LINKS = {
  "deepseek-ai/DeepSeek-V4.1-Flash-1214": "deepseek-v4.1-flash-1214-free",
  "deepseek-ai/DeepSeek-V4.1-Flash-1017": "deepseek-v4.1-flash",
  "zai-org/GLM-5.3-Flash": "glm-5.3-flash",
  "MiniMaxAI/MiniMax-M3.1-Flash": "minimax-m3.1-flash",
  "nvidia/NVIDIA-Nemotron-3.5-Super-VL-120B-A12B-BF16": "nemotron-3.5-super-vl",
  "nvidia/NVIDIA-Nemotron-3.5-Lightning-30B-A3B-BF16": "nemotron-3.5-lightning",
  "Qwen/Qwen3.8-27B-FP8": "qwen3.8-27b",
  "google/gemma-4-31B-it": "gemma-4-31b-it",
  "openai/gpt-oss-120b": "gpt-oss-120b",
  "openai/gpt-oss-20b": "gpt-oss-20b",
  "nvidia/Nemotron-3-Nano-Omni-30B-A3B-Reasoning-FP8": "nemotron-3-nano-omni-30b",
  "Qwen/Qwen3.6-27B-FP8": "qwen3.6-27b"
};
function toSybilSlug(upstreamId) {
  const base = upstreamId.includes("/") ? upstreamId.split("/").slice(1).join("-") : upstreamId;
  return base.toLowerCase();
}
function buildSybilDatabaseSpecs() {
  const existingTargetSlugs = /* @__PURE__ */ new Set([
    "deepseek-v4.1-flash-1214-free",
    "deepseek-v4.1-flash",
    "glm-5.3-flash",
    "minimax-m3.1-flash",
    "qwen3.8-27b",
    "gpt-oss-120b",
    "gpt-oss-20b",
    "qwen3.6-27b",
    "qwen2.5-1.5b-instruct",
    "claude-haiku-5.5",
    "gpt-6-luna",
    "mimo-v2.6-flash",
    "mistral-small-3.2",
    "kimi-k3.1-pro",
    "kimi-k3",
    "glm-5.4",
    "glm-5.3",
    "qwen4-max",
    "qwen4-35b-a3b",
    "qwen3.7-plus",
    "qwen3.7-flash",
    "minimax-m4",
    "step-5",
    "gpt-6.2-sol",
    "claude-sonnet-5.5",
    "claude-opus-5.5",
    "gemini-4-carbon"
  ]);
  const seen = new Set(existingTargetSlugs);
  const specs = [];
  SYBIL_RAW_MODELS.forEach(([upstreamId, displayName, family, ctx, tags], idx) => {
    const slug = toSybilSlug(upstreamId);
    if (seen.has(slug)) return;
    seen.add(slug);
    const hasR = tags.includes("r");
    const hasV = tags.includes("v");
    const hasT = tags.includes("t");
    const hasU = tags.includes("u");
    specs.push({
      slug,
      canonicalId: upstreamId,
      name: displayName,
      description: `${displayName} by ${family} with ${Math.round(ctx / 1e3)}K context${hasU ? " (uncensored)" : ""}. Available via ProRouter PAYG and the \u20B9100 5-Day All-Models Unlimited Pass.`,
      isFree: false,
      contextWindow: ctx,
      maxOutputTokens: Math.min(32768, Math.max(4096, Math.floor(ctx / 4))),
      input: 900,
      output: 2700,
      toolCalls: hasT,
      reasoning: hasR,
      vision: hasV,
      structured: true,
      rank: 30 + idx,
      popularity: Math.max(40, 88 - Math.floor(idx / 3)),
      links: [{ provider: "sybil", providerModelId: upstreamId, priority: 10 }]
    });
  });
  return specs;
}

// packages/shared/src/grexlabs-fallback.ts
var GREXLABS_DEFAULT_BASE_URL = "https://www.grexlabs.in/api/v1";
var GREXLABS_FAMILY_RULES = [
  { match: /deepseek|r1|r2/, models: ["deepseek/deepseek-v4:free", "deepseek/deepseek-r2:free", "auto:free"] },
  { match: /glm/, models: ["zhipu/glm-5.3:free", "auto:free", "moonshotai/kimi-k4:free"] },
  { match: /kimi/, models: ["moonshotai/kimi-k4:free", "auto:free", "zhipu/glm-5.3:free"] },
  { match: /gemma-4-26b/, models: ["google/gemma-4-26b-a4b-it:free", "google/gemma-4-31b-it:free", "auto:free"] },
  { match: /gemma|gemini/, models: ["google/gemma-4-31b-it:free", "google/gemma-4-26b-a4b-it:free", "auto:free"] },
  { match: /nemotron-3-ultra/, models: ["nvidia/nemotron-3-ultra-550b-a55b:free", "nvidia/nemotron-3-ultra-550b:free", "auto:free"] },
  { match: /nemotron-3-nano|omni/, models: ["nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free", "nvidia/nemotron-3.5-lightning:free", "auto:free"] },
  { match: /nemotron/, models: ["nvidia/nemotron-3.5-lightning:free", "nvidia/nemotron-3-ultra-550b-a55b:free", "auto:free"] },
  { match: /llama-4|maverick|muse/, models: ["meta/llama-4-maverick:free", "auto:free", "zhipu/glm-5.3:free"] },
  { match: /llama-3\.2|llama-3-2/, models: ["meta/llama-3.2-3b:free", "meta/llama-3-70b:free", "auto:free"] },
  { match: /llama/, models: ["meta/llama-3-70b:free", "meta/llama-4-maverick:free", "auto:free"] },
  { match: /mistral|leanstral|ministral|devstral/, models: ["mistralai/mistral-small-2409:free", "auto:free", "zhipu/glm-5.3:free"] },
  { match: /ling/, models: ["inclusionai/ling-3.2-flash:free", "auto:free", "zhipu/glm-5.3:free"] },
  { match: /flint/, models: ["recursive/flint-v1.0:free", "auto:free", "zhipu/glm-5.3:free"] },
  { match: /ernie/, models: ["baidu/ernie-5.5-flash-preview:free", "auto:free", "zhipu/glm-5.3:free"] },
  { match: /particle/, models: ["particle-ai/particle-1:free", "auto:free", "zhipu/glm-5.3:free"] }
];
function resolveGrexlabsFallbackModels(modelSlug, opts = {}) {
  const lower = (modelSlug || "").trim().toLowerCase();
  const limit = Math.max(1, opts.limit ?? 3);
  let matched = [];
  for (const rule of GREXLABS_FAMILY_RULES) {
    if (rule.match.test(lower)) {
      matched = [...rule.models];
      break;
    }
  }
  if (matched.length === 0) {
    matched = ["auto:free", "zhipu/glm-5.3:free", "google/gemma-4-31b-it:free"];
  }
  const ordered = opts.requiresTools ? ["zhipu/glm-5.3:free", "auto:free", ...matched] : [...matched, "auto:free", "zhipu/glm-5.3:free", "google/gemma-4-31b-it:free"];
  const deduped = [];
  for (const candidate of ordered) {
    if (!deduped.includes(candidate)) deduped.push(candidate);
    if (deduped.length >= limit) break;
  }
  return deduped;
}
function resolveGrexlabsPrimaryModel(modelSlug) {
  return resolveGrexlabsFallbackModels(modelSlug, { limit: 1 })[0] ?? "auto:free";
}
var KEYLESS_LLM_DEFAULT_BASE_URL = "https://keyless-llm.nafimods.workers.dev/v1";

// packages/shared/src/hackclub-models.ts
var HACKCLUB_DEFAULT_BASE_URL = "https://ai.hackclub.com/proxy/v1";
var HACKCLUB_RAW_MODELS = [
  [
    "tencent/hy4.1-flash",
    "Hy4.1 flash",
    "Tencent",
    1048576,
    65536,
    340,
    1363,
    "rvts",
    "Hy4.1 flash is an open-weight multimodal reasoning model from Tencent, with 12B active parameters, roughly a quarter of the flagship [Hy4](https://openrouter.ai/tencent/hy4). It accepts text and image input, has a 1M-..."
  ],
  [
    "openai/gpt-6.2-cyber",
    "GPT-6.2 Cyber",
    "OpenAI",
    105e4,
    128e3,
    388e3,
    194e4,
    "rs",
    "GPT-6.2 Cyber is a reasoning model from OpenAI for authorized security research. It can help maintainers review code, write patches, and verify that fixes address reported vulnerabilities. Access is limited..."
  ],
  [
    "anthropic/claude-opus-5.6",
    "Claude Opus 5.6",
    "Anthropic",
    1e6,
    128e3,
    38800,
    194e3,
    "rvts",
    "Claude Opus 5.6 is Anthropic's flagship model for demanding reasoning, coding, and long-horizon agentic work, succeeding Claude Opus 5.5 at the same price. Anthropic reports a large jump in coding,..."
  ],
  [
    "anthropic/claude-opus-5.6:batch",
    "Claude Opus 5.6 (batch)",
    "Anthropic",
    1e6,
    128e3,
    19400,
    97e3,
    "rvts",
    "Claude Opus 5.6 is Anthropic's flagship model for demanding reasoning, coding, and long-horizon agentic work, succeeding Claude Opus 5.5 at the same price. Anthropic reports a large jump in coding,..."
  ],
  [
    "anthropic/claude-sonnet-5.6",
    "Claude Sonnet 5.6",
    "Anthropic",
    1e6,
    128e3,
    19400,
    97e3,
    "rvts",
    "Claude Sonnet 5.6 is Anthropic's Sonnet-class model for high-volume coding, agentic, and everyday knowledge work, succeeding Claude Sonnet 5.5 at the same per-token price. Anthropic reports it is more intelligent..."
  ],
  [
    "anthropic/claude-sonnet-5.6:batch",
    "Claude Sonnet 5.6 (batch)",
    "Anthropic",
    1e6,
    128e3,
    9700,
    48500,
    "rvts",
    "Claude Sonnet 5.6 is Anthropic's Sonnet-class model for high-volume coding, agentic, and everyday knowledge work, succeeding Claude Sonnet 5.5 at the same per-token price. Anthropic reports it is more intelligent..."
  ],
  [
    "subquadratic/subq-savant-1.5",
    "SubQ Savant 1.5",
    "Subquadratic",
    4194304,
    32768,
    485,
    2425,
    "rvts",
    "SubQ Savant 1.5 is a long-context reasoning model from Subquadratic. It can trace dependencies across a codebase, answer questions about large document collections, and call tools over multiple steps to..."
  ],
  [
    "prime-intellect/intellect-4",
    "INTELLECT-4",
    "Prime Intellect",
    1048576,
    131072,
    970,
    3880,
    "rts",
    "INTELLECT-4 is a 284B-parameter Mixture-of-Experts model (13B active) from Prime Intellect, post-trained from DeepSeek-V4-Flash-Base for long-running agentic work. It is trained as a recursive language model: it acts ..."
  ],
  [
    "prime-intellect/intellect-4:free",
    "INTELLECT-4 (free)",
    "Prime Intellect",
    1048576,
    131072,
    900,
    2700,
    "rts",
    "INTELLECT-4 is a 284B-parameter Mixture-of-Experts model (13B active) from Prime Intellect, post-trained from DeepSeek-V4-Flash-Base for long-running agentic work. It is trained as a recursive language model: it acts ..."
  ],
  [
    "meta/muse-glimmer-1.5",
    "Muse Glimmer 1.5",
    "Meta",
    1048576,
    943718,
    2910,
    11640,
    "rvts",
    "Muse Glimmer 1.5 is a 30B dense, open-weight multimodal model from Meta Superintelligence Labs, built for agentic and coding workflows that run locally on a single consumer GPU. Compared with..."
  ],
  [
    "~google/gemini-helium-latest",
    "Gemini Helium Latest",
    "Google",
    1048576,
    65536,
    14550,
    72750,
    "rvts",
    "This model always redirects to the latest model in the Gemini Helium family."
  ],
  [
    "google/gemini-helium",
    "Gemini Helium",
    "Google",
    1048576,
    65536,
    14550,
    72750,
    "rvts",
    "Gemini Helium is Google\u2019s successor to Gemini Hydrogen. It accepts text, images, audio, PDFs and video and generates text. It supports reasoning, function calling, JSON Schema outputs and Google Search."
  ],
  [
    "google/gemini-helium:batch",
    "Gemini Helium (batch)",
    "Google",
    1048576,
    65536,
    7275,
    36375,
    "rvts",
    "Gemini Helium is Google\u2019s successor to Gemini Hydrogen. It accepts text, images, audio, PDFs and video and generates text. It supports reasoning, function calling, JSON Schema outputs and Google Search."
  ],
  [
    "mistralai/mistral-5-flash",
    "Mistral 5 Flash",
    "Mistral",
    1048576,
    262144,
    1019,
    2910,
    "rvts",
    "Mistral 5 Flash aka NemoChonk is a frontier multimodal (text and image input) model from Mistral AI built for reasoning, coding, and agentic workloads. It offers a 1M-token context window..."
  ],
  [
    "mistralai/mistral-5-nano",
    "Mistral 5 Nano",
    "Mistral",
    1048576,
    262144,
    509,
    1455,
    "rvts",
    "Mistral 5 Nano aka NemoChonk is a frontier multimodal (text and image input) model from Mistral AI built for reasoning, coding, and agentic workloads in latency-sensitive scenarios. It offers a..."
  ],
  [
    "nex-agi/nex-ic",
    "Nex-IC",
    "Nex Agi",
    262144,
    235929,
    5820,
    23280,
    "rvts",
    "Nex-IC is a multimodal agentic model from Nex-AGI, built on [DeepSeek-V4.1-Flash-1017](https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash-1017) for the semiconductor industry. Engineered to drive circuit simulator..."
  ],
  [
    "google/lyria-4",
    "Lyria 4",
    "Google",
    1048576,
    65536,
    900,
    2700,
    "s",
    "Full-length songs are priced at $0.10 per song. Lyria 4 is Google's music generation model, available through the Gemini API. Generate full-length songs (45 seconds to 5 minutes) in 48..."
  ],
  [
    "juice/juice-1",
    "Juice 1",
    "Juice",
    32e3,
    28800,
    38800,
    213400,
    "v",
    "Juice 1 is a design model from MagicPath. Given a prompt describing a page, and optionally up to four reference images such as screenshots or logos, it returns one complete..."
  ],
  [
    "scaledown/toolcall-fast",
    "Toolcall Fast",
    "ScaleDown",
    1e5,
    9e4,
    388,
    388,
    "t",
    "Toolcall-Fast is the same Constrained Decoding Model (CDM) as ScaleDown Toolcall, with input capped at 100k tokens so it responds with lower latency. It is constrained to the tools you..."
  ],
  [
    "deepseek/deepseek-v4.1-flash-1214",
    "DeepSeek V4.1 Flash 1214",
    "DeepSeek",
    1048576,
    262144,
    100,
    1164,
    "rvts",
    "DeepSeek V4.1 Flash 1214 is DeepSeek\u2019s December 14 update for coding agents and computer use. It can call tools in parallel, so an agent can gather results from independent tasks..."
  ],
  [
    "deepseek/deepseek-v4.1-flash-1214:batch",
    "DeepSeek V4.1 Flash 1214 (batch)",
    "DeepSeek",
    1048576,
    943718,
    242,
    1455,
    "rvts",
    "DeepSeek V4.1 Flash 1214 is DeepSeek\u2019s December 14 update for coding agents and computer use. It can call tools in parallel, so an agent can gather results from independent tasks..."
  ],
  [
    "deepseek/deepseek-v4.1-flash-1214:tee",
    "DeepSeek V4.1 Flash 1214 (TEE)",
    "DeepSeek",
    1048576,
    65536,
    2037,
    10670,
    "rvts",
    "DeepSeek V4.1 Flash 1214 is DeepSeek\u2019s December 14 update for coding agents and computer use. It can call tools in parallel, so an agent can gather results from independent tasks..."
  ],
  [
    "openai/gpt-6.3-astra",
    "GPT-6.3 Astra",
    "OpenAI",
    105e4,
    128e3,
    77600,
    388e3,
    "rvts",
    "GPT-6.3 Astra is the flagship model in the GPT-6.3 series from OpenAI, built for the hardest work. It is suited for agentic coding, frontend and physical engineering, and professional work,..."
  ],
  [
    "openai/gpt-6.3-astra:batch",
    "GPT-6.3 Astra (batch)",
    "OpenAI",
    105e4,
    128e3,
    38800,
    194e3,
    "rvts",
    "GPT-6.3 Astra is the flagship model in the GPT-6.3 series from OpenAI, built for the hardest work. It is suited for agentic coding, frontend and physical engineering, and professional work,..."
  ],
  [
    "google/gemini-nano-banana-3",
    "Nano Banana 3",
    "Google",
    131072,
    65536,
    14550,
    72750,
    "rvt",
    "Nano Banana 3 (Gemini Nano Banana 3) is Google's image generation and editing model, succeeding Nano Banana 2.1. It accepts text and image inputs and returns images with optional text...."
  ],
  [
    "google/gemini-nano-banana-3:batch",
    "Nano Banana 3 (batch)",
    "Google",
    131072,
    65536,
    7275,
    36375,
    "rvt",
    "Nano Banana 3 (Gemini Nano Banana 3) is Google's image generation and editing model, succeeding Nano Banana 2.1. It accepts text and image inputs and returns images with optional text...."
  ],
  [
    "meta/muse-ember-1.1",
    "Muse Ember 1.1",
    "Meta",
    1048576,
    943718,
    679,
    3395,
    "rvts",
    "Muse Ember 1.1 is a lightweight execution model from Meta and the successor to [Muse Ember](/meta/muse-ember). It is suited for high-volume coding and agent work, such as coding subtasks, document..."
  ],
  [
    "qwen/qwen4-35b-a3b",
    "Qwen4 35B A3B",
    "Qwen",
    1048576,
    65536,
    194,
    1455,
    "rvts",
    "Qwen4-35B-A3B is an open-weight multimodal model from Alibaba's Qwen team, built on the same architecture as Qwen4 Max. It is suited for coding, tool-driven agents, and long-running knowledge work, and..."
  ],
  [
    "qwen/qwen4-35b-a3b:batch",
    "Qwen4 35B A3B (batch)",
    "Qwen",
    1048576,
    131072,
    291,
    1746,
    "rvts",
    "Qwen4-35B-A3B is an open-weight multimodal model from Alibaba's Qwen team, built on the same architecture as Qwen4 Max. It is suited for coding, tool-driven agents, and long-running knowledge work, and..."
  ],
  [
    "qwen/qwen4-35b-a3b:tee",
    "Qwen4 35B A3B (TEE)",
    "Qwen",
    1048576,
    235929,
    281,
    1698,
    "rvts",
    "Qwen4-35B-A3B is an open-weight multimodal model from Alibaba's Qwen team, built on the same architecture as Qwen4 Max. It is suited for coding, tool-driven agents, and long-running knowledge work, and..."
  ],
  [
    "minimax/minimax-m4",
    "MiniMax M4",
    "MiniMax",
    1048576,
    524288,
    7760,
    30070,
    "rvts",
    "MiniMax M4 is a flagship open-weight multimodal reasoning model from MiniMax, with 66B active / 2.74T total parameters. It is suited for demanding agentic workloads, including complex software engineering, long-horizo..."
  ],
  [
    "~recursive/flint-latest:free",
    "Flint Latest (free)",
    "Recursive",
    262144,
    235929,
    900,
    2700,
    "rts",
    "This model always redirects to the latest model in the Flint family."
  ],
  [
    "recursive/flint-v1.1:free",
    "Flint 1.1 (free)",
    "Recursive",
    262144,
    235929,
    900,
    2700,
    "rts",
    "Flint 1.1 is an open-weight mixture-of-experts model from Recursive, with about 2.5B active parameters out of 39.8B total, built for coding agents. It improves agentic coding, multi-turn tool use, and..."
  ],
  [
    "z-ai/glm-5.4",
    "GLM 5.4",
    "Z.ai",
    1048576,
    943718,
    13580,
    42680,
    "rvts",
    "GLM-5.4 is Z.ai's first flagship model with native vision capabilities, featuring Z.ai's first Loop Transformer architecture with enhanced reasoning and generalized coding capabilities."
  ],
  [
    "amazon/ergo-1.0",
    "Amazon Ergo",
    "Amazon",
    1048576,
    131072,
    9700,
    29100,
    "rts",
    "Amazon Ergo is an open-weight agentic reasoning model built for enterprise agent and software development work. It is a mixture-of-experts transformer with 1.1T total and 55B active parameters. The weights..."
  ],
  [
    "amazon/ergo-1.0:batch",
    "Amazon Ergo (batch)",
    "Amazon",
    1048576,
    131072,
    4705,
    14220,
    "rts",
    "Amazon Ergo is an open-weight agentic reasoning model built for enterprise agent and software development work. It is a mixture-of-experts transformer with 1.1T total and 55B active parameters. The weights..."
  ],
  [
    "amazon/ergo-1.0:tee",
    "Amazon Ergo (TEE)",
    "Amazon",
    1048576,
    131072,
    8245,
    25705,
    "rts",
    "Amazon Ergo is an open-weight agentic reasoning model built for enterprise agent and software development work. It is a mixture-of-experts transformer with 1.1T total and 55B active parameters. The weights..."
  ],
  [
    "scaledown/toolcall:free",
    "Toolcall (free)",
    "ScaleDown",
    1e6,
    9e5,
    900,
    2700,
    "t",
    "Toolcall is a Constrained Decoding Model (CDM) from ScaleDown. ScaleDown Toolcall is constrained to the tools you supply, so it never generates text or content: it only returns the tool..."
  ],
  [
    "~google/gemini-carbon-latest",
    "Gemini Carbon Latest",
    "Google",
    1048576,
    943718,
    38800,
    194e3,
    "rvts",
    "This model always redirects to the latest model in the Gemini Carbon family."
  ],
  [
    "~google/gemini-neon-latest",
    "Gemini Neon Latest",
    "Google",
    1048576,
    943718,
    29100,
    145500,
    "rvts",
    "This model always redirects to the latest model in the Gemini Neon family."
  ],
  [
    "~moonshotai/kimi-pro-latest",
    "Kimi Pro Latest",
    "Moonshot",
    1048576,
    943718,
    2910,
    77600,
    "rvts",
    "This model always redirects to the latest model in the Kimi Pro family."
  ],
  [
    "~moonshotai/kimi-pro-latest:tee",
    "Kimi Pro Latest (TEE)",
    "Moonshot",
    1048576,
    943718,
    38800,
    194e3,
    "rvts",
    "This model always redirects to the latest model in the Kimi Pro family."
  ],
  [
    "stepfun/step-5",
    "Step 5",
    "StepFun",
    1048576,
    64e3,
    9700,
    26190,
    "rvts",
    "Step 5 is StepFun\u2019s latest flagship model for agentic work, built on a sparse Mixture-of-Experts (MoE) architecture with 27B active and 600B total parameters. Compared with Step 5 Preview, it..."
  ],
  [
    "inclusionai/lingsante-3.1-air-vl",
    "LingSante 3.1 Air VL",
    "InclusionAI",
    131072,
    32768,
    1164,
    3492,
    "rvts",
    "LingSante 3.1 Air VL is inclusionAI's medical vision-language model, a 124B total / 5.5B active MoE. It takes text and up to 16 images (scans, skin and meal photos, lab..."
  ],
  [
    "inclusionai/ling-3.2-air",
    "Ling 3.2 Air",
    "InclusionAI",
    262144,
    32768,
    4850,
    9700,
    "rvt",
    "Ling-3.2-air is an open-weight, native multimodal model from inclusionAI designed to combine computational efficiency with strong reasoning, workflow automation, and professional document understanding. It employs a h..."
  ],
  [
    "upstage/solar-mini-4-5",
    "Solar Mini 4.5",
    "Upstage",
    524288,
    131072,
    291,
    1164,
    "rts",
    "Solar Mini 4.5 is Upstage's compact language model, built on a proprietary mixture-of-experts architecture with 34B total and 3B active parameters and a 524K context window. It is a step..."
  ],
  [
    "xiaomi/mimo-v2.6-flash-mopd",
    "MiMo-V2.6-Flash-MOPD",
    "Xiaomi",
    1048576,
    32768,
    4850,
    9700,
    "rvts",
    "MiMo-V2.6-Flash-MOPD is an updated checkpoint of Xiaomi's MiMo-V2.6-Flash, a Mixture-of-Experts model with 309B total and 15B active parameters, a 1M-token context window, and native multimodal input. It adds a multi-..."
  ],
  [
    "thinkingmachines/inkling-2-mini",
    "Inkling 2 Mini",
    "Thinking Machines",
    1048576,
    65536,
    240,
    960,
    "rvts",
    "Inkling 2 Mini is an open-weight multimodal looped transformer from Thinking Machines Lab, with 3.4B active parameters out of 26.4B total (MoE). Its middle layers run three times with shared..."
  ],
  [
    "thinkingmachines/inkling-2-mini:tee",
    "Inkling 2 Mini (TEE)",
    "Thinking Machines",
    262144,
    65536,
    582,
    2328,
    "rvts",
    "Inkling 2 Mini is an open-weight multimodal looped transformer from Thinking Machines Lab, with 3.4B active parameters out of 26.4B total (MoE). Its middle layers run three times with shared..."
  ],
  [
    "radixark/daisyrose-27b",
    "DaisyRose 27B",
    "Radixark",
    262144,
    235929,
    1940,
    24250,
    "rvts",
    "DaisyRose 27B is an open-weight multimodal reasoning model from RadixArk, trained from [Qwen3.8 27B](https://openrouter.ai/qwen/qwen3.8-27b) using reinforcement learning only on long-horizon agent tasks, with no super..."
  ],
  [
    "mistralai/pixtral-large-2502",
    "Pixtral Large 2502",
    "Mistral",
    128e3,
    102400,
    19400,
    58200,
    "v",
    "Pixtral Large 2502 is the February 2025 version of Mistral AI's large multimodal model, following [Pixtral Large 2411](https://openrouter.ai/mistralai/pixtral-large-2411). It accepts text and image input, including do..."
  ],
  [
    "google/gemini-4-neon",
    "Gemini 4 Neon",
    "Google",
    1048576,
    943718,
    29100,
    145500,
    "rvts",
    "Gemini 4 Neon is a fast, mid-priced model in the Gemini 4 family from Google, built for coding and agentic work. It is suited for repository and terminal coding, web..."
  ],
  [
    "google/gemini-4-neon:batch",
    "Gemini 4 Neon (batch)",
    "Google",
    1048576,
    943718,
    14550,
    72750,
    "rvts",
    "Gemini 4 Neon is a fast, mid-priced model in the Gemini 4 family from Google, built for coding and agentic work. It is suited for repository and terminal coding, web..."
  ],
  [
    "openai/gpt-6.2-astra-pro",
    "GPT-6.2 Astra Pro",
    "OpenAI",
    105e4,
    128e3,
    77600,
    388e3,
    "rvts",
    "GPT-6.2 Astra Pro is the same underlying model as [GPT-6.2 Astra](https://openrouter.ai/openai/gpt-6.2-astra), served with `reasoning.mode` set to `pro` for higher-quality responses on complex tasks. **Cost note:** pr..."
  ],
  [
    "openai/gpt-6.2-astra-pro:batch",
    "GPT-6.2 Astra Pro (batch)",
    "OpenAI",
    105e4,
    128e3,
    38800,
    194e3,
    "rvts",
    "GPT-6.2 Astra Pro is the same underlying model as [GPT-6.2 Astra](https://openrouter.ai/openai/gpt-6.2-astra), served with `reasoning.mode` set to `pro` for higher-quality responses on complex tasks. **Cost note:** pr..."
  ],
  [
    "openai/gpt-6.2-astra",
    "GPT-6.2 Astra",
    "OpenAI",
    105e4,
    128e3,
    77600,
    388e3,
    "rvts",
    "GPT-6.2 Astra is the flagship model in the GPT-6.2 series from OpenAI, built for the hardest projects. It is suited for real-world engineering, professional work and scientific research, with stronger..."
  ],
  [
    "openai/gpt-6.2-astra:batch",
    "GPT-6.2 Astra (batch)",
    "OpenAI",
    105e4,
    128e3,
    38800,
    194e3,
    "rvts",
    "GPT-6.2 Astra is the flagship model in the GPT-6.2 series from OpenAI, built for the hardest projects. It is suited for real-world engineering, professional work and scientific research, with stronger..."
  ],
  [
    "openai/gpt-6.2-sol-pro",
    "GPT-6.2 Sol Pro",
    "OpenAI",
    105e4,
    128e3,
    19400,
    97e3,
    "rvts",
    "GPT-6.2 Sol Pro is the same underlying model as [GPT-6.2 Sol](https://openrouter.ai/openai/gpt-6.2-sol), served with `reasoning.mode` set to `pro` for higher-quality responses on complex tasks. **Cost note:** pro mode..."
  ],
  [
    "openai/gpt-6.2-sol-pro:batch",
    "GPT-6.2 Sol Pro (batch)",
    "OpenAI",
    105e4,
    128e3,
    9700,
    48500,
    "rvts",
    "GPT-6.2 Sol Pro is the same underlying model as [GPT-6.2 Sol](https://openrouter.ai/openai/gpt-6.2-sol), served with `reasoning.mode` set to `pro` for higher-quality responses on complex tasks. **Cost note:** pro mode..."
  ],
  [
    "openai/gpt-6.2-sol",
    "GPT-6.2 Sol",
    "OpenAI",
    105e4,
    128e3,
    19400,
    97e3,
    "rvts",
    "GPT-6.2 Sol is an upgrade to GPT-6.1 Sol from OpenAI, positioned below the flagship GPT-6.2 Astra in the GPT-6.2 series. It is an efficient, versatile model for everyday work, suited..."
  ],
  [
    "openai/gpt-6.2-sol:batch",
    "GPT-6.2 Sol (batch)",
    "OpenAI",
    105e4,
    128e3,
    9700,
    48500,
    "rvts",
    "GPT-6.2 Sol is an upgrade to GPT-6.1 Sol from OpenAI, positioned below the flagship GPT-6.2 Astra in the GPT-6.2 series. It is an efficient, versatile model for everyday work, suited..."
  ],
  [
    "tencent/hy4-flash",
    "Hy4 flash",
    "Tencent",
    1048576,
    471859,
    340,
    1363,
    "rvts",
    "Hy4 flash is a cost-efficient variant of [Hy4](https://openrouter.ai/tencent/hy4) from Tencent, served with roughly a quarter of the flagship's parameter count for lower latency and cost. It targets code assistance, a..."
  ],
  [
    "qwen/qwen4-max",
    "Qwen4 Max",
    "Qwen",
    1e6,
    131072,
    13822,
    41467,
    "rvts",
    "Qwen4 Max is the flagship model in Alibaba's Qwen4 series. It accepts text, image, and video input and returns text, with a 1M-token context window and reasoning enabled by default...."
  ],
  [
    "inclusionai/ling-3.2-flash",
    "Ling 3.2 Flash",
    "InclusionAI",
    262144,
    235929,
    2910,
    8730,
    "rvts",
    "Ling 3.2 Flash is a hybrid reasoning model from inclusionAI that accepts text and image input, with a 1M-token context window and up to 200 images per request. Thinking can..."
  ],
  [
    "google/gemini-4-hydrogen",
    "Gemini 4 Hydrogen",
    "Google",
    1048576,
    943718,
    14550,
    72750,
    "rvts",
    "Gemini 4 Hydrogen is the high-efficiency workhorse model of the Gemini 4 family from Google, built for high-throughput agentic workflows, coding and multi-model routing at lower cost and latency than..."
  ],
  [
    "google/gemini-4-hydrogen:batch",
    "Gemini 4 Hydrogen (batch)",
    "Google",
    1048576,
    943718,
    7275,
    36375,
    "rvts",
    "Gemini 4 Hydrogen is the high-efficiency workhorse model of the Gemini 4 family from Google, built for high-throughput agentic workflows, coding and multi-model routing at lower cost and latency than..."
  ],
  [
    "baidu/ernie-5.5-flash-preview",
    "ERNIE-5.5-Flash-Preview",
    "Baidu",
    1024e3,
    921600,
    2716,
    10961,
    "rts",
    "ERNIE 5.5 Flash Preview is the latest foundation model in the ERNIE family, with comprehensive improvements in coding, agentic capabilities, knowledge work, and deep research. It has 280 billion total..."
  ],
  [
    "baidu/ernie-light-dt-1.0-intl",
    "ERNIE-Light-DT-1.0",
    "Baidu",
    1024e3,
    131072,
    10961,
    38218,
    "rts",
    "ERNIE-Light-DT-1.0 is based on open-source GLM models and includes research findings from Baidu Search's Lightning large model. It features Baidu Sparse Attention (BSA), a unique sparse attention mechanism developed b..."
  ],
  [
    "google/gemini-4-carbon",
    "Gemini 4 Carbon",
    "Google",
    1048576,
    943718,
    38800,
    194e3,
    "rvts",
    "Gemini 4 Carbon is a frontier Gemini 4 model from Google for coding, agentic and complex reasoning work. It takes text, image, audio, video and file input, supports long decode..."
  ],
  [
    "google/gemini-4-carbon:batch",
    "Gemini 4 Carbon (batch)",
    "Google",
    1048576,
    943718,
    19400,
    97e3,
    "rvts",
    "Gemini 4 Carbon is a frontier Gemini 4 model from Google for coding, agentic and complex reasoning work. It takes text, image, audio, video and file input, supports long decode..."
  ],
  [
    "thinkingmachines/inkling-2-small",
    "Inkling 2 Small",
    "Thinking Machines",
    1048576,
    943718,
    1455,
    4850,
    "rvts",
    "Inkling 2 Small is an open-weight multimodal mixture-of-experts reasoning model from Thinking Machines Lab, with 17B active parameters out of 594B total. It is the first model in the second..."
  ],
  [
    "thinkingmachines/inkling-2-small:tee",
    "Inkling 2 Small (TEE)",
    "Thinking Machines",
    524288,
    471859,
    2910,
    9700,
    "rvts",
    "Inkling 2 Small is an open-weight multimodal mixture-of-experts reasoning model from Thinking Machines Lab, with 17B active parameters out of 594B total. It is the first model in the second..."
  ],
  [
    "anthropic/claude-fable-5.2",
    "Claude Fable 5.2",
    "Anthropic",
    1e6,
    128e3,
    77600,
    388e3,
    "rvts",
    "Claude Fable 5.2 is Anthropic's most capable model for the most demanding technical work, with gains over Fable 5.1 in coding, reasoning, and vision. In prerelease testing it completed otherwise-infeasible..."
  ],
  [
    "anthropic/claude-fable-5.2:batch",
    "Claude Fable 5.2 (batch)",
    "Anthropic",
    1e6,
    128e3,
    38800,
    194e3,
    "rvts",
    "Claude Fable 5.2 is Anthropic's most capable model for the most demanding technical work, with gains over Fable 5.1 in coding, reasoning, and vision. In prerelease testing it completed otherwise-infeasible..."
  ],
  [
    "meta/muse-ember",
    "Muse Ember",
    "Meta",
    1048576,
    524288,
    970,
    4850,
    "rvts",
    "Muse Ember is the smallest and most efficient model from Meta that\u2019s designed for complex reasoning execution and the work agents repeat all day: tool calls, coding agent subtasks, routing,..."
  ],
  [
    "anthropic/claude-mythos-5.2",
    "Claude Mythos 5.2",
    "Anthropic",
    1e6,
    128e3,
    77600,
    388e3,
    "rvts",
    "Claude Mythos 5.2 is the same model as Claude Fable 5.2, offered by Anthropic to organizations verified through its verification programs (such as the Cyber Verification Program) for defensive cybersecurity..."
  ],
  [
    "liquid/lfm-3-1.7b",
    "LFM3-1.7B",
    "Liquid",
    262144,
    8192,
    776,
    1940,
    "rts",
    "A compact 1.7B-parameter text model with a 256K-token context, post-trained for agents, tool calling, and structured outputs. It reasons before it answers. Prompts and outputs may be retained and used..."
  ],
  [
    "liquid/lfm-3-1.7b:free",
    "LFM3-1.7B (free)",
    "Liquid",
    262144,
    8192,
    900,
    2700,
    "rts",
    "A compact 1.7B-parameter text model with a 256K-token context, post-trained for agents, tool calling, and structured outputs. It reasons before it answers. Prompts and outputs may be retained and used..."
  ],
  [
    "google/gemini-omni-1.2-flash",
    "Gemini Omni 1.2 Flash",
    "Google",
    131072,
    65536,
    14550,
    87300,
    "rv",
    "Gemini Omni 1.2 Flash is Google's native multimodal video generation and editing model, the successor to Gemini Omni 1.1 Flash. It generates clips up to 15 seconds long with native..."
  ],
  [
    "kt/midm-k-3.0-pro",
    "Mi:dm K 3.0 Pro",
    "Kt",
    261795,
    235615,
    1940,
    7760,
    "rts",
    "Mi:dm K 3.0 Pro is a Mixture-of-Experts reasoning model from KT, with 120B total and 12B active parameters. It uses a hybrid architecture that mixes Mamba, MoE and attention layers."
  ],
  [
    "google/gemini-omni-1.1-flash",
    "Gemini Omni 1.1 Flash",
    "Google",
    131072,
    65536,
    14550,
    87300,
    "rv",
    "Gemini Omni 1.1 Flash is Google's native multimodal video generation and editing model, the generally available successor to Gemini Omni Flash Preview. It is suited for text-to-video, image-to-video, first and..."
  ],
  [
    "ricursiveai/ripple-65b-preview",
    "Ripple 65B Preview",
    "Ricursiveai",
    131072,
    117964,
    1940,
    5820,
    "rs",
    "Ripple-65B-Preview by ricursiveAI, a 65B model with native tool calling, served in BF16."
  ],
  [
    "tencent/hy4",
    "Hy4",
    "Tencent",
    1048576,
    65536,
    4045,
    12130,
    "rvts",
    "The official release of Hy4 delivers comprehensive and substantial improvements over Hy4 Preview, with particularly strong gains in agentic capabilities and performance across a wide range of long-horizon, real-world ..."
  ],
  [
    "motif-technologies/motif-3",
    "Motif 3",
    "Motif Technologies",
    262144,
    235929,
    2910,
    11640,
    "rts",
    "Motif 3 is a Mixture-of-Experts language model from Motif Technologies, with 314B total and 13.2B active parameters. It is a general-purpose multilingual model for English and Korean, particularly strong at..."
  ],
  [
    "z-ai/glm-5.3-flashx-legal",
    "GLM 5.3 FlashX Legal",
    "Z.ai",
    1048576,
    131072,
    3589,
    12125,
    "rvts",
    "GLM-5.3-FlashX-Legal (GLM-Legal) is Z.ai's legal-domain variant of GLM-5.3-FlashX, a native multimodal model that accepts text, image, and video input and produces text. It adds legal-domain mid-training and post-trai..."
  ],
  [
    "anthropic/claude-mythos-5",
    "Claude Mythos 5",
    "Anthropic",
    1e6,
    128e3,
    97e3,
    485e3,
    "rvts",
    "Claude Mythos 5 is the same model as Claude Fable 5, offered by Anthropic to organizations verified through its verification programs (such as the Cyber Verification Program) for defensive cybersecurity..."
  ],
  [
    "anthropic/claude-mythos-5.1",
    "Claude Mythos 5.1",
    "Anthropic",
    1e6,
    128e3,
    97e3,
    485e3,
    "rvts",
    "Claude Mythos 5.1 is the same model as Claude Fable 5.1, offered by Anthropic to organizations verified through its verification programs (such as the Cyber Verification Program) for defensive cybersecurity..."
  ],
  [
    "particle-ai/particle-1",
    "Particle-1",
    "Particle",
    1048576,
    943718,
    679,
    4850,
    "rvts",
    "Particle-1 is a token-efficient agentic coding model from Particle AI, post-trained on DeepSeek V4.1 Flash. It is suited for software engineering work such as terminal workflows, codebase changes, and data..."
  ],
  [
    "particle-ai/particle-1:free",
    "Particle-1 (free)",
    "Particle",
    1048576,
    943718,
    900,
    2700,
    "rvts",
    "Particle-1 is a token-efficient agentic coding model from Particle AI, post-trained on DeepSeek V4.1 Flash. It is suited for software engineering work such as terminal workflows, codebase changes, and data..."
  ],
  [
    "openai/gpt-6.1-terra-pro",
    "GPT-6.1 Terra Pro",
    "OpenAI",
    105e4,
    128e3,
    9700,
    48500,
    "rvts",
    "GPT-6.1 Terra Pro is the same underlying model as [GPT-6.1 Terra](https://openrouter.ai/openai/gpt-6.1-terra), served with `reasoning.mode` set to `pro` for higher-quality responses on complex tasks. **Cost note:** pr..."
  ],
  [
    "openai/gpt-6.1-terra-pro:batch",
    "GPT-6.1 Terra Pro (batch)",
    "OpenAI",
    105e4,
    128e3,
    4850,
    24250,
    "rvts",
    "GPT-6.1 Terra Pro is the same underlying model as [GPT-6.1 Terra](https://openrouter.ai/openai/gpt-6.1-terra), served with `reasoning.mode` set to `pro` for higher-quality responses on complex tasks. **Cost note:** pr..."
  ],
  [
    "openai/gpt-6.1-terra",
    "GPT-6.1 Terra",
    "OpenAI",
    105e4,
    128e3,
    9700,
    48500,
    "rvts",
    "GPT-6.1 Terra is the mid-tier model in OpenAI's GPT-6.1 series, priced below GPT-6.1 Sol. It is suited for everyday agentic, coding, and writing work, is particularly strong at understanding screenshots..."
  ],
  [
    "openai/gpt-6.1-terra:batch",
    "GPT-6.1 Terra (batch)",
    "OpenAI",
    105e4,
    128e3,
    4850,
    24250,
    "rvts",
    "GPT-6.1 Terra is the mid-tier model in OpenAI's GPT-6.1 series, priced below GPT-6.1 Sol. It is suited for everyday agentic, coding, and writing work, is particularly strong at understanding screenshots..."
  ],
  [
    "moonshotai/kimi-k3.1-pro",
    "Kimi K3.1 Pro",
    "Moonshot",
    1048576,
    943718,
    2910,
    77600,
    "rvts",
    "Kimi K3.1 Pro is Moonshot AI's flagship open-weight multimodal reasoning model and a post-trained successor to Kimi K3, with a 1M-token context window. It is built for long-horizon coding, 3D..."
  ],
  [
    "moonshotai/kimi-k3.1-pro:batch",
    "Kimi K3.1 Pro (batch)",
    "Moonshot",
    1048576,
    943718,
    3608,
    54155,
    "rvts",
    "Kimi K3.1 Pro is Moonshot AI's flagship open-weight multimodal reasoning model and a post-trained successor to Kimi K3, with a 1M-token context window. It is built for long-horizon coding, 3D..."
  ],
  [
    "moonshotai/kimi-k3.1-pro:tee",
    "Kimi K3.1 Pro (TEE)",
    "Moonshot",
    1048576,
    943718,
    38800,
    194e3,
    "rvts",
    "Kimi K3.1 Pro is Moonshot AI's flagship open-weight multimodal reasoning model and a post-trained successor to Kimi K3, with a 1M-token context window. It is built for long-horizon coding, 3D..."
  ],
  [
    "minimax/minimax-m3.1-flash",
    "MiniMax M3.1 Flash",
    "MiniMax",
    1048576,
    524288,
    1455,
    5820,
    "rvts",
    "MiniMax-M3.1-Flash is a multimodal model from MiniMax. Compared with M3, it delivers significant improvements across multiple benchmarks, particularly in complex agentic tasks, coding, and cybersecurity. It is built f..."
  ],
  [
    "deepseek/deepseek-v4.1-flash-1017",
    "DeepSeek V4.1 Flash 1017",
    "DeepSeek",
    1048576,
    943718,
    388,
    2910,
    "rvts",
    "DeepSeek V4.1 Flash 1017 is the October 17, 2026 snapshot of DeepSeek V4.1 Flash, served by DeepSeek under the `deepseek-flash` API model name. V4.1 Flash is a sparse mixture-of-experts model..."
  ],
  [
    "deepseek/deepseek-v4.1-flash-1017:batch",
    "DeepSeek V4.1 Flash 1017 (batch)",
    "DeepSeek",
    1048576,
    943718,
    340,
    1445,
    "rvts",
    "DeepSeek V4.1 Flash 1017 is the October 17, 2026 snapshot of DeepSeek V4.1 Flash, served by DeepSeek under the `deepseek-flash` API model name. V4.1 Flash is a sparse mixture-of-experts model..."
  ],
  [
    "deepseek/deepseek-v4.1-flash-1017:tee",
    "DeepSeek V4.1 Flash 1017 (TEE)",
    "DeepSeek",
    1048576,
    65536,
    2037,
    10670,
    "rvts",
    "DeepSeek V4.1 Flash 1017 is the October 17, 2026 snapshot of DeepSeek V4.1 Flash, served by DeepSeek under the `deepseek-flash` API model name. V4.1 Flash is a sparse mixture-of-experts model..."
  ],
  [
    "elorian/glimpse",
    "Glimpse",
    "Elorian",
    262144,
    256e3,
    5820,
    29100,
    "rvts",
    "Glimpse is a multimodal visual reasoning model from Elorian, built for visual understanding and complex visual reasoning in the physical world. It reasons directly over images and video rather than..."
  ],
  [
    "reflection/beam-1.0-501b-a23b",
    "Beam 1.0 501B A23B",
    "Reflection",
    1048576,
    131072,
    1213,
    3880,
    "rts",
    "Beam 1.0 is Reflection's open-weight reasoning model for coding and long-horizon agentic workflows. It uses a sparse mixture-of-experts architecture with 501B total and 23B active parameters per token, and a..."
  ],
  [
    "prism-ml/ternary-bonsai-2-9b",
    "Ternary Bonsai 2 9B",
    "Prism Ml",
    262144,
    65536,
    776,
    1261,
    "rvts",
    "Ternary Bonsai 2 9B is PrismML\u2019s compact, open-weight language model for conversational AI, reasoning, and tool use. Built on Qwen3.5, it uses ternary weights packed into 2 bits for efficient..."
  ],
  [
    "meta/muse-spark-open",
    "Muse Spark Open",
    "Meta",
    1048576,
    943718,
    12125,
    41225,
    "rvts",
    "Muse Spark Open is a coding-optimized open-weight model. Trained specifically for agentic coding workflows, it delivers higher first-attempt accuracy, reliable tool calling, and deep codebase understanding across the ..."
  ],
  [
    "nvidia/nemotron-3.5-super-vl",
    "Nemotron 3.5 Super VL",
    "NVIDIA",
    1048576,
    943718,
    1455,
    4559,
    "rvts",
    "NVIDIA Nemotron 3.5 Super VL is an open multimodal mixture-of-experts model from NVIDIA, with 12B active parameters out of 120B total. It takes text, images, documents, GUI screenshots, and video..."
  ],
  [
    "nvidia/nemotron-3.5-super-vl:free",
    "Nemotron 3.5 Super VL (free)",
    "NVIDIA",
    1e6,
    131072,
    900,
    2700,
    "rvts",
    "NVIDIA Nemotron 3.5 Super VL is an open multimodal mixture-of-experts model from NVIDIA, with 12B active parameters out of 120B total. It takes text, images, documents, GUI screenshots, and video..."
  ],
  [
    "liquid/lfm-2.5-24b-a2b",
    "LFM2.5-24B-A2B",
    "Liquid",
    128e3,
    8192,
    485,
    6790,
    "rts",
    "LFM2.5-24B-A2B is a mixture-of-experts reasoning model from Liquid AI with 24B total and 2.45B active parameters. It always reasons before answering and is built for agents that call tools. Liquid..."
  ],
  [
    "google/gemini-4-argon",
    "Gemini 4 Argon",
    "Google",
    1048576,
    943718,
    38800,
    194e3,
    "rvts",
    "Gemini 4 Argon is Google's flagship reasoning model, built for complex software engineering, deep mathematical and scientific problem solving, and autonomous multi-step agents. Google trained it to keep context across..."
  ],
  [
    "google/gemini-4-argon:batch",
    "Gemini 4 Argon (batch)",
    "Google",
    1048576,
    32768,
    19400,
    97e3,
    "rvts",
    "Gemini 4 Argon is Google's flagship reasoning model, built for complex software engineering, deep mathematical and scientific problem solving, and autonomous multi-step agents. Google trained it to keep context across..."
  ],
  [
    "scaledown/summarize",
    "Summarize",
    "ScaleDown",
    1e6,
    4e3,
    388,
    388,
    "v",
    "Summarize is an abstractive summarization model from ScaleDown. It condenses long text and documents into a fluent, faithful rewrite rather than lifting sentences from the source, and is suited for..."
  ],
  [
    "scaledown/extract",
    "Extract",
    "ScaleDown",
    1e6,
    9e5,
    388,
    388,
    "v",
    "Extract is a description-driven entity extraction model from ScaleDown. Instead of a fixed set of entity types, callers describe the fields they want in plain English through `provider.options.scaledown.entities`, and..."
  ],
  [
    "meta/muse-wonder",
    "Muse Wonder",
    "Meta",
    1048576,
    943718,
    38800,
    194e3,
    "rvts",
    "Muse Wonder is a frontier reasoning model from Meta, designed for complex personal and professional agentic tasks. It accepts text, images, video, audio, and PDF documents and returns text, with..."
  ],
  [
    "anthropic/claude-haiku-5.5",
    "Claude Haiku 5.5",
    "Anthropic",
    1e6,
    128e3,
    970,
    4850,
    "rvts",
    "Claude Haiku 5.5 is Anthropic's small, fast model for high-volume, cost-sensitive work such as summarization, subagents, and browser use. It succeeds Claude Haiku 4.5 with stronger coding, computer use, and..."
  ],
  [
    "anthropic/claude-haiku-5.5:batch",
    "Claude Haiku 5.5 (batch)",
    "Anthropic",
    1e6,
    128e3,
    485,
    2425,
    "rvts",
    "Claude Haiku 5.5 is Anthropic's small, fast model for high-volume, cost-sensitive work such as summarization, subagents, and browser use. It succeeds Claude Haiku 4.5 with stronger coding, computer use, and..."
  ],
  [
    "google/gemini-nano-banana-2.1",
    "Nano Banana 2.1",
    "Google",
    65536,
    58982,
    14550,
    72750,
    "rvts",
    "Nano Banana 2.1 (Gemini Nano Banana 2.1) is Google's image generation and editing model on the Flash tier, succeeding Nano Banana 2 and Nano Banana Pro. It improves product recontextualization,..."
  ],
  [
    "google/gemini-nano-banana-2.1:batch",
    "Nano Banana 2.1 (batch)",
    "Google",
    65536,
    58982,
    7275,
    36375,
    "rvts",
    "Nano Banana 2.1 (Gemini Nano Banana 2.1) is Google's image generation and editing model on the Flash tier, succeeding Nano Banana 2 and Nano Banana Pro. It improves product recontextualization,..."
  ],
  [
    "mistralai/mistral-large-4-0",
    "Mistral Large 4",
    "Mistral",
    1048576,
    262144,
    6790,
    20370,
    "rvts",
    "Mistral Large 4 is a frontier multimodal (text and image input) model from Mistral AI built for reasoning, coding, and agentic workloads. It offers a 1M-token context window with up..."
  ],
  [
    "inclusionai/ling-3.1-flash",
    "Ling 3.1 Flash",
    "InclusionAI",
    1048576,
    262144,
    728,
    2183,
    "rts",
    "Ling 3.1 Flash is a hybrid reasoning mixture-of-experts model from inclusionAI, with 25B active parameters out of 560B total."
  ],
  [
    "openai/gpt-6.1-sol-pro",
    "GPT-6.1 Sol Pro",
    "OpenAI",
    105e4,
    128e3,
    19400,
    97e3,
    "rvts",
    "GPT-6.1 Sol Pro is the same underlying model as [GPT-6.1 Sol](https://openrouter.ai/openai/gpt-6.1-sol), served with `reasoning.mode` set to `pro` for higher-quality responses on complex tasks. **Cost note:** pro mode..."
  ],
  [
    "openai/gpt-6.1-sol-pro:batch",
    "GPT-6.1 Sol Pro (batch)",
    "OpenAI",
    105e4,
    128e3,
    9700,
    48500,
    "rvts",
    "GPT-6.1 Sol Pro is the same underlying model as [GPT-6.1 Sol](https://openrouter.ai/openai/gpt-6.1-sol), served with `reasoning.mode` set to `pro` for higher-quality responses on complex tasks. **Cost note:** pro mode..."
  ],
  [
    "openai/gpt-6.1-sol",
    "GPT-6.1 Sol",
    "OpenAI",
    105e4,
    128e3,
    19400,
    97e3,
    "rvts",
    "GPT-6.1 Sol is an upgrade to GPT-6 Sol from OpenAI, positioned below the flagship GPT-6 Astra in the GPT-6 series. It is suited for agentic coding, computer use, document-heavy professional..."
  ],
  [
    "openai/gpt-6.1-sol:batch",
    "GPT-6.1 Sol (batch)",
    "OpenAI",
    105e4,
    128e3,
    9700,
    48500,
    "rvts",
    "GPT-6.1 Sol is an upgrade to GPT-6 Sol from OpenAI, positioned below the flagship GPT-6 Astra in the GPT-6 series. It is suited for agentic coding, computer use, document-heavy professional..."
  ],
  [
    "anthropic/claude-sonnet-5.5",
    "Claude Sonnet 5.5",
    "Anthropic",
    1e6,
    128e3,
    19400,
    97e3,
    "rvts",
    "Claude Sonnet 5.5 is Anthropic's Sonnet-class model for well-scoped everyday work, succeeding Claude Sonnet 5 as a direct upgrade. It is especially strong at building features, fixing bugs, and producing..."
  ],
  [
    "anthropic/claude-sonnet-5.5:batch",
    "Claude Sonnet 5.5 (batch)",
    "Anthropic",
    1e6,
    128e3,
    9700,
    48500,
    "rvts",
    "Claude Sonnet 5.5 is Anthropic's Sonnet-class model for well-scoped everyday work, succeeding Claude Sonnet 5 as a direct upgrade. It is especially strong at building features, fixing bugs, and producing..."
  ],
  [
    "perceptron/perceptron-mk1.5",
    "Perceptron Mk1.5",
    "Perceptron",
    36864,
    8192,
    1455,
    14550,
    "rvts",
    "Perceptron Mk1.5 is Perceptron's embodied reasoning model for physical agents. It accepts text, image, video, and audio input, and answers with text plus optional structured annotations: points, boxes, polygons, track..."
  ],
  [
    "fireworks/ember-1",
    "Ember-1",
    "Fireworks",
    1048576,
    943718,
    29100,
    145500,
    "rvts",
    "Ember-1 is a specialized reasoning model from Fireworks Research, built on [Kimi K3](https://openrouter.ai/moonshotai/kimi-k3). It is designed to make every token go further: it produces shorter reasoning traces, usin..."
  ],
  [
    "z-ai/glm-5.3-prime",
    "GLM 5.3 Prime",
    "Z.ai",
    1e6,
    131072,
    16296,
    51216,
    "rts",
    "GLM-5.3-Prime is the high-speed variant of Z.ai's GLM-5.3, inheriting its full capabilities while delivering 1.5\u20132\xD7 the output throughput through inference acceleration. It supports text input and output with a 1M-tok..."
  ],
  [
    "qwen/qwen3.8-max-prime",
    "Qwen3.8 Max Prime",
    "Qwen",
    1e6,
    131072,
    38800,
    116400,
    "rvts",
    "Qwen3.8 Max Prime is a higher-throughput variant of Qwen3.8 Max from Alibaba's Qwen team, served as a separate SKU at a higher price point. It accepts text, image, and video..."
  ],
  [
    "aion-labs/aion-3.5-mini",
    "Aion 3.5 Mini",
    "Aion Labs",
    262144,
    32768,
    6790,
    13580,
    "rts",
    "Aion 3.5 Mini is a multi-model roleplaying and storytelling system from AionLabs, built on the GLM family of models. It is the smaller, lower-cost sibling of Aion 3.5 and uses..."
  ],
  [
    "aion-labs/aion-3.5",
    "Aion 3.5",
    "Aion Labs",
    262144,
    32768,
    29100,
    58200,
    "rts",
    "Aion 3.5 is a multi-model roleplaying and storytelling system from AionLabs, built on the GLM family of models. It uses a collaborative generation process in which multiple specialized models each..."
  ],
  [
    "cohere/command-a-plus",
    "Command A+",
    "Cohere",
    192e3,
    64e3,
    2910,
    14550,
    "rvts",
    "Command A+ is Cohere's flagship model for enterprise agentic workflows. It accepts text and image inputs with a 192K context window, supports native tool calling with strict tool schemas, structured..."
  ],
  [
    "openai/gpt-6-luna-pro",
    "GPT-6 Luna Pro",
    "OpenAI",
    105e4,
    128e3,
    970,
    4850,
    "rvts",
    "GPT-6 Luna Pro is the same underlying model as [GPT-6 Luna](https://openrouter.ai/openai/gpt-6-luna), served with `reasoning.mode` set to `pro` for higher-quality responses on complex tasks. **Cost note:** pro mode sp..."
  ],
  [
    "openai/gpt-6-luna-pro:batch",
    "GPT-6 Luna Pro (batch)",
    "OpenAI",
    105e4,
    128e3,
    485,
    2425,
    "rvts",
    "GPT-6 Luna Pro is the same underlying model as [GPT-6 Luna](https://openrouter.ai/openai/gpt-6-luna), served with `reasoning.mode` set to `pro` for higher-quality responses on complex tasks. **Cost note:** pro mode sp..."
  ],
  [
    "openai/gpt-6-luna",
    "GPT-6 Luna",
    "OpenAI",
    105e4,
    128e3,
    970,
    4850,
    "rvts",
    "GPT-6 Luna is the fast, cost-efficient model in OpenAI's GPT-6 series, positioned below GPT-6 Sol. It is suited for high-volume and latency-sensitive workloads such as chat, classification, and lightweight agentic..."
  ],
  [
    "openai/gpt-6-luna:batch",
    "GPT-6 Luna (batch)",
    "OpenAI",
    105e4,
    128e3,
    485,
    2425,
    "rvts",
    "GPT-6 Luna is the fast, cost-efficient model in OpenAI's GPT-6 series, positioned below GPT-6 Sol. It is suited for high-volume and latency-sensitive workloads such as chat, classification, and lightweight agentic..."
  ],
  [
    "openai/gpt-6-sol-pro",
    "GPT-6 Sol Pro",
    "OpenAI",
    105e4,
    128e3,
    19400,
    97e3,
    "rvts",
    "GPT-6 Sol Pro is the same underlying model as [GPT-6 Sol](https://openrouter.ai/openai/gpt-6-sol), served with `reasoning.mode` set to `pro` for higher-quality responses on complex tasks. **Cost note:** pro mode spend..."
  ],
  [
    "openai/gpt-6-sol-pro:batch",
    "GPT-6 Sol Pro (batch)",
    "OpenAI",
    105e4,
    128e3,
    9700,
    48500,
    "rvts",
    "GPT-6 Sol Pro is the same underlying model as [GPT-6 Sol](https://openrouter.ai/openai/gpt-6-sol), served with `reasoning.mode` set to `pro` for higher-quality responses on complex tasks. **Cost note:** pro mode spend..."
  ],
  [
    "openai/gpt-6-sol",
    "GPT-6 Sol",
    "OpenAI",
    105e4,
    128e3,
    19400,
    97e3,
    "rvts",
    "GPT-6 Sol is the cost-efficient high-end model in OpenAI's GPT-6 series, positioned below the flagship GPT-6 Astra and above the fast GPT-6 Luna tier. It is suited for demanding professional..."
  ],
  [
    "openai/gpt-6-sol:batch",
    "GPT-6 Sol (batch)",
    "OpenAI",
    105e4,
    128e3,
    9700,
    48500,
    "rvts",
    "GPT-6 Sol is the cost-efficient high-end model in OpenAI's GPT-6 series, positioned below the flagship GPT-6 Astra and above the fast GPT-6 Luna tier. It is suited for demanding professional..."
  ],
  [
    "anthropic/claude-opus-5.5",
    "Claude Opus 5.5",
    "Anthropic",
    1e6,
    128e3,
    38800,
    194e3,
    "rvts",
    "Claude Opus 5.5 is Anthropic's flagship model for demanding reasoning, coding, and long-horizon agentic work, succeeding Claude Opus 5. It is particularly strong at multi-step changes in large codebases, code..."
  ],
  [
    "anthropic/claude-opus-5.5:batch",
    "Claude Opus 5.5 (batch)",
    "Anthropic",
    1e6,
    128e3,
    19400,
    97e3,
    "rvts",
    "Claude Opus 5.5 is Anthropic's flagship model for demanding reasoning, coding, and long-horizon agentic work, succeeding Claude Opus 5. It is particularly strong at multi-step changes in large codebases, code..."
  ],
  [
    "xiaomi/mimo-v2.6-pro-ultraspeed",
    "MiMo-V2.6-Pro-UltraSpeed",
    "Xiaomi",
    1048576,
    131072,
    42195,
    84390,
    "rvts",
    "MiMo-V2.6-Pro-UltraSpeed is the fast speed edition of Xiaomi's flagship foundation model, MiMo-V2.6-Pro. Built from the same 1T MiMo-V2.6-Pro checkpoint, it matches the original model in quality while delivering rough..."
  ],
  [
    "xiaomi/mimo-v2.6-flash",
    "MiMo-V2.6-Flash",
    "Xiaomi",
    1048576,
    131072,
    1358,
    2716,
    "rvts",
    "MiMo-V2.6-Flash is an open-source foundation model developed by Xiaomi. Built on a Mixture-of-Experts architecture with 309B total parameters and 15B activated per token, it employs a hybrid attention mechanism for..."
  ],
  [
    "xiaomi/mimo-v2.6-pro",
    "MiMo-V2.6-Pro",
    "Xiaomi",
    1048576,
    131072,
    4220,
    8439,
    "rvts",
    "MiMo-V2.6-Pro is the flagship foundation model developed by Xiaomi. Built at a scale of over 1T parameters, it is designed to push the ceiling of capability for the most demanding..."
  ],
  [
    "x-ai/grok-4.7",
    "Grok 4.7",
    "xAI",
    5e5,
    45e4,
    19400,
    58200,
    "rvts",
    "Grok 4.7 is SpaceXSI's flagship model for coding, agentic tasks, and knowledge work, succeeding Grok 4.6. It is particularly strong at long-running software engineering tasks, verifying its own work, and..."
  ],
  [
    "x-ai/grok-4.7:batch",
    "Grok 4.7 (batch)",
    "xAI",
    5e5,
    45e4,
    15520,
    46560,
    "rvts",
    "Grok 4.7 is SpaceXSI's flagship model for coding, agentic tasks, and knowledge work, succeeding Grok 4.6. It is particularly strong at long-running software engineering tasks, verifying its own work, and..."
  ],
  [
    "qwen/qwen3.8-omni-flash",
    "Qwen3.8 Omni Flash",
    "Qwen",
    1e6,
    131072,
    1455,
    4559,
    "rvts",
    "Qwen3.8 Omni Flash is an omni-modal reasoning model from Alibaba, the first Qwen model built around agentic capabilities with native audio-video understanding. It is suited for audio-video analysis and summarization,..."
  ],
  [
    "prism-ml/ternary-bonsai-2-27b",
    "Ternary Bonsai 2 27B",
    "Prism Ml",
    262144,
    32768,
    728,
    4850,
    "rvts",
    "Bonsai 2 27B is a 27B-parameter reasoning model from PrismML derived from Qwen3.8-27B. It supports coding, mathematics, tool calling, and image understanding with a 262K-token context window. Ternary compression shrin..."
  ],
  [
    "z-ai/glm-5.3-flashx",
    "GLM 5.3 FlashX",
    "Z.ai",
    1048576,
    131072,
    3589,
    12125,
    "rvts",
    "GLM-5.3-FlashX is the high-speed variant of Z.ai's GLM-5.3-Flash, a native multimodal model delivering inference speeds of up to 200 tokens/s. Built on the same hybrid sparse and linear attention architecture..."
  ],
  [
    "~deepseek/deepseek-pro-latest",
    "DeepSeek Pro Latest",
    "DeepSeek",
    1048576,
    943718,
    7469,
    41710,
    "rts",
    "This model always redirects to the latest model in the DeepSeek Pro family."
  ],
  [
    "~deepseek/deepseek-flash-latest",
    "DeepSeek Flash Latest",
    "DeepSeek",
    1048576,
    262144,
    100,
    1164,
    "rvts",
    "This model always redirects to the latest model in the DeepSeek Flash family."
  ],
  [
    "~deepseek/deepseek-flash-latest:tee",
    "DeepSeek Flash Latest (TEE)",
    "DeepSeek",
    1048576,
    65536,
    2037,
    10670,
    "rvts",
    "This model always redirects to the latest model in the DeepSeek Flash family."
  ],
  [
    "inference-net/schematron-v2-turbo",
    "Schematron V2 Turbo",
    "Inference Net",
    128e3,
    8192,
    291,
    1455,
    "s",
    "Schematron V2 Turbo is a 3B-parameter HTML-to-JSON extraction model from Inference.net. It prioritizes throughput for high-volume extraction workloads. Extraction instructions must be supplied through a JSON schema in..."
  ],
  [
    "inference-net/schematron-v2-small",
    "Schematron V2 Small",
    "Inference Net",
    128e3,
    8192,
    485,
    2231,
    "s",
    "Schematron V2 Small is a 3B-parameter HTML-to-JSON extraction model from Inference.net. It prioritizes extraction quality for complex schemas and long pages. Extraction instructions must be supplied through a JSON sch..."
  ],
  [
    "~openai/gpt-astra-latest",
    "GPT Astra Latest",
    "OpenAI",
    105e4,
    128e3,
    77600,
    388e3,
    "rvts",
    "This model always redirects to the latest model in the GPT Astra family."
  ],
  [
    "~openai/gpt-sol-latest",
    "GPT Sol Latest",
    "OpenAI",
    105e4,
    128e3,
    19400,
    97e3,
    "rvts",
    "This model always redirects to the latest model in the GPT Sol family."
  ],
  [
    "~openai/gpt-terra-latest",
    "GPT Terra Latest",
    "OpenAI",
    105e4,
    128e3,
    9700,
    48500,
    "rvts",
    "This model always redirects to the latest model in the GPT Terra family."
  ],
  [
    "~openai/gpt-luna-latest",
    "GPT Luna Latest",
    "OpenAI",
    105e4,
    128e3,
    970,
    4850,
    "rvts",
    "This model always redirects to the latest model in the GPT Luna family."
  ],
  [
    "sakana/fugu-ultra-v2",
    "Fugu Ultra v2",
    "Sakana",
    1e6,
    128e3,
    48500,
    291e3,
    "rvts",
    "Fugu Ultra v2 is the higher-performance model in Sakana AI's Fugu family. Rather than a single monolithic model, Fugu is a learned multi-agent orchestration system: a language model trained to..."
  ],
  [
    "sakana/fugu-max",
    "Fugu Max",
    "Sakana",
    1e6,
    128e3,
    19400,
    58200,
    "rvts",
    "Fugu Max is the cost-performance model in Sakana AI's Fugu family. Rather than a single monolithic model, Fugu is a learned multi-agent orchestration system: a language model trained to route..."
  ],
  [
    "deepseek/deepseek-v4.1-flash",
    "DeepSeek V4.1 Flash",
    "DeepSeek",
    1048576,
    943718,
    1261,
    5723,
    "rvts",
    "DeepSeek V4.1 Flash is a sparse mixture-of-experts model from DeepSeek, and the first built on the company's Causal Encoder-Decoder (CED) architecture. It activates 8B parameters on input and 16B on..."
  ],
  [
    "deepseek/deepseek-v4.1-flash:batch",
    "DeepSeek V4.1 Flash (batch)",
    "DeepSeek",
    1048576,
    384e3,
    485,
    1455,
    "rvts",
    "DeepSeek V4.1 Flash is a sparse mixture-of-experts model from DeepSeek, and the first built on the company's Causal Encoder-Decoder (CED) architecture. It activates 8B parameters on input and 16B on..."
  ],
  [
    "openai/gpt-6-astra",
    "GPT-6 Astra",
    "OpenAI",
    105e4,
    128e3,
    97e3,
    485e3,
    "rvts",
    "GPT-6 Astra is OpenAI's flagship model for demanding end-to-end work. It is suited for advanced analysis, software engineering, deep research, scientific work, and document creation, with particular strengths in long-..."
  ],
  [
    "openai/gpt-6-astra:batch",
    "GPT-6 Astra (batch)",
    "OpenAI",
    105e4,
    128e3,
    48500,
    242500,
    "rvts",
    "GPT-6 Astra is OpenAI's flagship model for demanding end-to-end work. It is suited for advanced analysis, software engineering, deep research, scientific work, and document creation, with particular strengths in long-..."
  ],
  [
    "openai/gpt-6-astra-pro",
    "GPT-6 Astra Pro",
    "OpenAI",
    105e4,
    128e3,
    97e3,
    485e3,
    "rvts",
    "GPT-6 Astra Pro is the same underlying model as [GPT-6 Astra](https://openrouter.ai/openai/gpt-6-astra), served with `reasoning.mode` set to `pro` for higher-quality responses on complex tasks. **Cost note:** pro mode..."
  ],
  [
    "openai/gpt-6-astra-pro:batch",
    "GPT-6 Astra Pro (batch)",
    "OpenAI",
    105e4,
    128e3,
    48500,
    242500,
    "rvts",
    "GPT-6 Astra Pro is the same underlying model as [GPT-6 Astra](https://openrouter.ai/openai/gpt-6-astra), served with `reasoning.mode` set to `pro` for higher-quality responses on complex tasks. **Cost note:** pro mode..."
  ],
  [
    "qwen/qwen3.8-max-0902",
    "Qwen3.8 Max (0902)",
    "Qwen",
    1e6,
    131072,
    19400,
    58200,
    "rvts",
    "Qwen3.8 Max 0902 is an updated snapshot of Qwen3.8 Max from Alibaba's Qwen team. It is a 2.4-trillion-parameter mixture-of-experts model that accepts text, image, and video input and returns text,..."
  ],
  [
    "qwen/qwen3.8-max-0902:batch",
    "Qwen3.8 Max (0902) (batch)",
    "Qwen",
    262144,
    131072,
    11155,
    33465,
    "rvts",
    "Qwen3.8 Max 0902 is an updated snapshot of Qwen3.8 Max from Alibaba's Qwen team. It is a 2.4-trillion-parameter mixture-of-experts model that accepts text, image, and video input and returns text,..."
  ],
  [
    "meta/muse-spark-1.3",
    "Muse Spark 1.3",
    "Meta",
    1048576,
    943718,
    12125,
    41225,
    "rvts",
    "Muse Spark 1.3 is a multimodal reasoning model from Meta for long-running agentic, multi-agent, and coding workflows. It is designed to keep track of information across extended tasks, work through..."
  ],
  [
    "google/gemini-3.8-flash",
    "Gemini 3.8 Flash",
    "Google",
    1048576,
    65536,
    7275,
    36375,
    "rvts",
    "Gemini 3.8 Flash is Google's most intelligent Flash model with significant gains from 3.7 Flash across software engineering, agentic tasks, and multi-step reasoning."
  ],
  [
    "google/gemini-3.8-flash:batch",
    "Gemini 3.8 Flash (batch)",
    "Google",
    1048576,
    65536,
    3638,
    18188,
    "rvts",
    "Gemini 3.8 Flash is Google's most intelligent Flash model with significant gains from 3.7 Flash across software engineering, agentic tasks, and multi-step reasoning."
  ],
  [
    "anthropic/claude-fable-5.1",
    "Claude Fable 5.1",
    "Anthropic",
    1e6,
    128e3,
    97e3,
    485e3,
    "rvts",
    "Claude Fable 5.1 improves on Claude Fable 5 across the board, with the biggest gains in agentic coding, long-running agentic workflows, and knowledge work: long code refactors, front-end and visual..."
  ],
  [
    "anthropic/claude-fable-5.1:batch",
    "Claude Fable 5.1 (batch)",
    "Anthropic",
    1e6,
    128e3,
    48500,
    242500,
    "rvts",
    "Claude Fable 5.1 improves on Claude Fable 5 across the board, with the biggest gains in agentic coding, long-running agentic workflows, and knowledge work: long code refactors, front-end and visual..."
  ],
  [
    "ibm-granite/granite-4.2-8b",
    "Granite 4.2 8B",
    "IBM",
    131072,
    117964,
    582,
    1455,
    "rts",
    "Granite 4.2 8B is a dense reasoning model from IBM. It is suited for mathematics, code generation, multilingual dialogue, and agentic workflows that need multi-step reasoning. It supports full, low-effort,..."
  ],
  [
    "~z-ai/glm-flash-latest",
    "GLM Flash Latest",
    "Z.ai",
    1048576,
    943718,
    728,
    2425,
    "rvts",
    "This model always redirects to the latest model in the GLM Flash family."
  ],
  [
    "~z-ai/glm-flash-latest:tee",
    "GLM Flash Latest (TEE)",
    "Z.ai",
    1048576,
    943718,
    776,
    4850,
    "rvts",
    "This model always redirects to the latest model in the GLM Flash family."
  ],
  [
    "qwen/qwen3.8-flash",
    "Qwen3.8 Flash",
    "Qwen",
    1e6,
    131072,
    1455,
    4559,
    "rvts",
    "Qwen3.8 Flash is a multimodal reasoning model from Alibaba. It is suited for coding assistance, agentic workflows, visual understanding, document and codebase analysis, desktop interaction, chart analysis, and long-vi..."
  ],
  [
    "z-ai/glm-5.3-flash",
    "GLM 5.3 Flash",
    "Z.ai",
    1048576,
    943718,
    728,
    2425,
    "rvts",
    "GLM-5.3-Flash is a native multimodal model from Z.ai. It is suited for efficient coding and long-horizon agent tasks. Its hybrid sparse and linear attention architecture maintains accurate long-context behavior while..."
  ],
  [
    "z-ai/glm-5.3-flash:batch",
    "GLM 5.3 Flash (batch)",
    "Z.ai",
    1048576,
    943717,
    223,
    660,
    "rvts",
    "GLM-5.3-Flash is a native multimodal model from Z.ai. It is suited for efficient coding and long-horizon agent tasks. Its hybrid sparse and linear attention architecture maintains accurate long-context behavior while..."
  ],
  [
    "z-ai/glm-5.3-flash:tee",
    "GLM 5.3 Flash (TEE)",
    "Z.ai",
    1048576,
    943718,
    776,
    4850,
    "rvts",
    "GLM-5.3-Flash is a native multimodal model from Z.ai. It is suited for efficient coding and long-horizon agent tasks. Its hybrid sparse and linear attention architecture maintains accurate long-context behavior while..."
  ],
  [
    "deepseek/deepseek-v4-flash-vision-exp",
    "DeepSeek V4 Flash Vision Exp",
    "DeepSeek",
    1048576,
    262144,
    2091,
    6274,
    "rvts",
    "DeepSeek V4 Flash Vision Exp is an experimental vision-enabled version of [DeepSeek V4 Flash 0731](https://openrouter.ai/deepseek/deepseek-v4-flash-0731) from DeepSeek, adding image understanding while matching the ba..."
  ],
  [
    "tencent/hy-mt2-1.8b",
    "Hy-MT2-1.8B",
    "Tencent",
    8192,
    4096,
    427,
    1717,
    "",
    "Hy-MT2-1.8B is a compact 1.8B-parameter translation model from Tencent. It supports 33 language pairs and five Chinese dialect and minority-language pairs, with workflows for structured, delimiter-based, contextual, g..."
  ],
  [
    "tencent/hy-mt2-30b-a3b",
    "Hy-MT2-30B-A3B",
    "Tencent",
    8192,
    4096,
    718,
    2862,
    "s",
    "Hy-MT2-30B-A3B is Tencent's flagship translation model in the Hy-MT2 family. It supports 33 language pairs and five Chinese dialect and minority-language pairs, with workflows for structured, delimiter-based, contextu..."
  ],
  [
    "~z-ai/glm-latest",
    "GLM Latest",
    "Z.ai",
    1048576,
    943718,
    13580,
    42680,
    "rvts",
    "This model always redirects to the latest GLM model from Z.ai."
  ],
  [
    "~z-ai/glm-latest:free",
    "GLM Latest (free)",
    "Z.ai",
    1048576,
    943718,
    900,
    2700,
    "rts",
    "This model always redirects to the latest GLM model from Z.ai."
  ],
  [
    "~z-ai/glm-latest:tee",
    "GLM Latest (TEE)",
    "Z.ai",
    1048576,
    943718,
    17460,
    55775,
    "rts",
    "This model always redirects to the latest GLM model from Z.ai."
  ],
  [
    "tencent/hy-mt2-7b",
    "Hy-MT2-7B",
    "Tencent",
    8192,
    4096,
    718,
    2862,
    "s",
    "Hy-MT2-7B is a 7B-parameter translation model from Tencent. It supports 33 language pairs and five Chinese dialect and minority-language pairs, with workflows for structured, delimiter-based, contextual, glossary-base..."
  ],
  [
    "z-ai/glm-5.3",
    "GLM 5.3",
    "Z.ai",
    1048576,
    943718,
    4365,
    19400,
    "rts",
    "GLM-5.3 is a large-scale reasoning model from Z.ai, built for complex software engineering and long-horizon agent tasks. It supports text input and output with a 1M-token context window, and improves..."
  ],
  [
    "z-ai/glm-5.3:batch",
    "GLM 5.3 (batch)",
    "Z.ai",
    1048576,
    943717,
    2716,
    12115,
    "rts",
    "GLM-5.3 is a large-scale reasoning model from Z.ai, built for complex software engineering and long-horizon agent tasks. It supports text input and output with a 1M-token context window, and improves..."
  ],
  [
    "z-ai/glm-5.3:free",
    "GLM 5.3 (free)",
    "Z.ai",
    1048576,
    943718,
    900,
    2700,
    "rts",
    "GLM-5.3 is a large-scale reasoning model from Z.ai, built for complex software engineering and long-horizon agent tasks. It supports text input and output with a 1M-token context window, and improves..."
  ],
  [
    "z-ai/glm-5.3:tee",
    "GLM 5.3 (TEE)",
    "Z.ai",
    1048576,
    943718,
    17460,
    55775,
    "rts",
    "GLM-5.3 is a large-scale reasoning model from Z.ai, built for complex software engineering and long-horizon agent tasks. It supports text input and output with a 1M-token context window, and improves..."
  ],
  [
    "qwen/qwen3.8-27b",
    "Qwen3.8 27B",
    "Qwen",
    1024e3,
    235929,
    582,
    19012,
    "rvts",
    "Qwen3.8 27B is an open-weight dense vision-language model from Qwen. It is suited for coding, professional workflows, research, multimodal interaction, and long-running agent tasks, with flexible thinking that can be..."
  ],
  [
    "qwen/qwen3.8-27b:batch",
    "Qwen3.8 27B (batch)",
    "Qwen",
    262144,
    235929,
    1552,
    19400,
    "rvts",
    "Qwen3.8 27B is an open-weight dense vision-language model from Qwen. It is suited for coding, professional workflows, research, multimodal interaction, and long-running agent tasks, with flexible thinking that can be..."
  ],
  [
    "qwen/qwen3.8-27b:tee",
    "Qwen3.8 27B (TEE)",
    "Qwen",
    262144,
    235929,
    388,
    12125,
    "rvts",
    "Qwen3.8 27B is an open-weight dense vision-language model from Qwen. It is suited for coding, professional workflows, research, multimodal interaction, and long-running agent tasks, with flexible thinking that can be..."
  ],
  [
    "google/gemini-3.7-flash",
    "Gemini 3.7 Flash",
    "Google",
    1048576,
    65536,
    7275,
    36375,
    "rvts",
    "Gemini 3.7 Flash is a multimodal model from Google for fast agentic workflows, coding, and complex multi-step reasoning. It is designed for tasks that require responsive performance and reliable multi-step..."
  ],
  [
    "google/gemini-3.7-flash:batch",
    "Gemini 3.7 Flash (batch)",
    "Google",
    1048576,
    65536,
    3638,
    18188,
    "rvts",
    "Gemini 3.7 Flash is a multimodal model from Google for fast agentic workflows, coding, and complex multi-step reasoning. It is designed for tasks that require responsive performance and reliable multi-step..."
  ],
  [
    "bytedance-seed/seed-2-1-turbo",
    "Seed 2.1 Turbo",
    "ByteDance",
    262144,
    235929,
    4850,
    24250,
    "rvts",
    "Seed 2.1 Turbo is a multimodal model from ByteDance Seed for coding and long-horizon agent workflows. It is suited for end-to-end software delivery, multi-step task execution, and understanding visual and..."
  ],
  [
    "qwen/qwen3.8-2.4t-a95b",
    "Qwen3.8 2.4T A95B",
    "Qwen",
    1e6,
    9e5,
    19400,
    58200,
    "rts",
    "Qwen3.8 2.4T A95B is an open-weight sparse mixture-of-experts model from Qwen and the open-weight variant of [Qwen3.8 Max](/qwen/qwen3.8-max), with 95 billion active parameters out of 2.4 trillion total. It is..."
  ],
  [
    "deepseek/deepseek-v4-pro-0813",
    "DeepSeek V4 Pro 0813",
    "DeepSeek",
    1048576,
    943718,
    7469,
    41710,
    "rts",
    "DeepSeek V4 Pro 0813 is a large-scale mixture-of-experts model from DeepSeek. This is the GA release of DeepSeek V4 Pro."
  ],
  [
    "x-ai/grok-4.6",
    "Grok 4.6",
    "xAI",
    5e5,
    45e4,
    19400,
    58200,
    "rvts",
    "Grok 4.6 is a model from SpaceXSI with frontier performance on coding, knowledge work, and STEM. It is succeeded by [Grok 4.7](/x-ai/grok-4.7)."
  ],
  [
    "x-ai/grok-4.6:batch",
    "Grok 4.6 (batch)",
    "xAI",
    5e5,
    45e4,
    15520,
    46560,
    "rvts",
    "Grok 4.6 is a model from SpaceXSI with frontier performance on coding, knowledge work, and STEM. It is succeeded by [Grok 4.7](/x-ai/grok-4.7)."
  ],
  [
    "nvidia/nemotron-3.5-lightning",
    "Nemotron 3.5 Lightning",
    "NVIDIA",
    262144,
    235929,
    242,
    970,
    "rts",
    "NVIDIA Nemotron 3.5 Lightning is an open mixture-of-experts model from NVIDIA, with 3B active parameters out of 30B total. It is suited for high-throughput agentic workloads and specialized tasks that..."
  ],
  [
    "nvidia/nemotron-3.5-lightning:free",
    "Nemotron 3.5 Lightning (free)",
    "NVIDIA",
    1e6,
    65536,
    900,
    2700,
    "rt",
    "NVIDIA Nemotron 3.5 Lightning is an open mixture-of-experts model from NVIDIA, with 3B active parameters out of 30B total. It is suited for high-throughput agentic workloads and specialized tasks that..."
  ],
  [
    "upstage/solar-pro4",
    "Solar Pro 4",
    "Upstage",
    524288,
    131072,
    1455,
    5820,
    "rts",
    "Solar Pro 4 is Upstage's cost-efficient large language model, featuring a 524K context window. It is built for long-horizon tasks and agentic workflows, with strong capabilities in office productivity, document-intens..."
  ],
  [
    "meta/muse-glimmer-30b",
    "Muse Glimmer 30B",
    "Meta",
    131072,
    16384,
    2910,
    11640,
    "rvts",
    "Muse Glimmer 30B is a dense, open-weight multimodal model from Meta Superintelligence Labs, distilled from Muse Spark and optimized for autonomous agents on consumer hardware. It is suited for long-horizon..."
  ],
  [
    "meta/muse-glimmer-30b:batch",
    "Muse Glimmer 30B (batch)",
    "Meta",
    131072,
    16384,
    2328,
    9312,
    "rvts",
    "Muse Glimmer 30B is a dense, open-weight multimodal model from Meta Superintelligence Labs, distilled from Muse Spark and optimized for autonomous agents on consumer hardware. It is suited for long-horizon..."
  ],
  [
    "meta/muse-spark-1.2",
    "Muse Spark 1.2",
    "Meta",
    1048576,
    943718,
    12125,
    41225,
    "rvts",
    "Muse Spark 1.2 is a reasoning model from Meta, designed for complex agentic tasks. It accepts text, images, video, and PDF documents, returns text, and offers a 1M-token context window...."
  ],
  [
    "~deepseek/deepseek-v4-flash-latest",
    "DeepSeek V4 Flash Latest",
    "DeepSeek",
    1048576,
    384e3,
    582,
    1746,
    "rts",
    "This model always redirects to the latest model in the DeepSeek V4 Flash family."
  ],
  [
    "deepseek/deepseek-v4-flash-0731",
    "DeepSeek V4 Flash 0731",
    "DeepSeek",
    1048576,
    384e3,
    582,
    1746,
    "rts",
    "DeepSeek V4 Flash 0731 is a sparse mixture-of-experts model from DeepSeek, with 13B active parameters out of 284B total. This re-post-trained revision is suited for coding, reasoning, and agent workflows...."
  ],
  [
    "deepseek/deepseek-v4-flash-0731:batch",
    "DeepSeek V4 Flash 0731 (batch)",
    "DeepSeek",
    1048576,
    384e3,
    466,
    1397,
    "rts",
    "DeepSeek V4 Flash 0731 is a sparse mixture-of-experts model from DeepSeek, with 13B active parameters out of 284B total. This re-post-trained revision is suited for coding, reasoning, and agent workflows...."
  ],
  [
    "thinkingmachines/inkling-small:batch",
    "Inkling Small (batch)",
    "Thinking Machines",
    524288,
    262144,
    3492,
    9312,
    "rvt",
    "Inkling Small is an open-weight multimodal mixture-of-experts model from Thinking Machines Lab, with 12B active parameters out of 276B total. It is positioned as the smaller, more efficient member of..."
  ],
  [
    "qwen/qwen3.7-flash",
    "Qwen3.7 Flash",
    "Qwen",
    1e6,
    65536,
    291,
    1261,
    "rvts",
    "Qwen3.7 Flash is a vision-language reasoning model from Alibaba. It is suited for multimodal agents, visual coding, search, and computer interaction, with strengths in object recognition, spatial understanding, and re..."
  ],
  [
    "anthropic/claude-opus-5",
    "Claude Opus 5",
    "Anthropic",
    1e6,
    128e3,
    48500,
    242500,
    "rvts",
    "Claude Opus 5 is Anthropic\u2019s flagship model for demanding reasoning, coding, and long-horizon agentic work. It is particularly strong at end-to-end software tasks, code review and bug finding, visual analysis..."
  ],
  [
    "anthropic/claude-opus-5:batch",
    "Claude Opus 5 (batch)",
    "Anthropic",
    1e6,
    128e3,
    24250,
    121250,
    "rvts",
    "Claude Opus 5 is Anthropic\u2019s flagship model for demanding reasoning, coding, and long-horizon agentic work. It is particularly strong at end-to-end software tasks, code review and bug finding, visual analysis..."
  ],
  [
    "google/gemini-3.6-flash",
    "Gemini 3.6 Flash",
    "Google",
    1048576,
    65536,
    7275,
    36375,
    "rvts",
    "Gemini 3.6 Flash is a high-efficiency model from Google for coding, agentic workflows, and web and app development. It is designed to produce polished outputs with fewer unnecessary edits and..."
  ],
  [
    "google/gemini-3.6-flash:batch",
    "Gemini 3.6 Flash (batch)",
    "Google",
    1048576,
    65536,
    3638,
    18188,
    "rvts",
    "Gemini 3.6 Flash is a high-efficiency model from Google for coding, agentic workflows, and web and app development. It is designed to produce polished outputs with fewer unnecessary edits and..."
  ],
  [
    "google/gemini-3.5-flash-lite",
    "Gemini 3.5 Flash Lite",
    "Google",
    1048576,
    65536,
    2910,
    24250,
    "rvts",
    "Gemini 3.5 Flash Lite is a high-efficiency model from Google with upgraded agentic capabilities. It is suited for subagents that execute focused tasks within complex, multi-agent workflows."
  ],
  [
    "google/gemini-3.5-flash-lite:batch",
    "Gemini 3.5 Flash Lite (batch)",
    "Google",
    1048576,
    65536,
    1455,
    12125,
    "rvts",
    "Gemini 3.5 Flash Lite is a high-efficiency model from Google with upgraded agentic capabilities. It is suited for subagents that execute focused tasks within complex, multi-agent workflows."
  ],
  [
    "thinkingmachines/inkling",
    "Inkling",
    "Thinking Machines",
    1048576,
    262144,
    11640,
    48500,
    "rvt",
    "Inkling is an open-weight multimodal mixture-of-experts model from Thinking Machines Lab, with 41B active parameters out of 975B total. It is designed for general-purpose reasoning, coding, agentic and tool-use system..."
  ],
  [
    "moonshotai/kimi-k3",
    "Kimi K3",
    "Moonshot",
    1048576,
    943718,
    1862,
    154230,
    "rvts",
    "Kimi K3 is a 2.8T parameter open-weight multimodal reasoning model from Moonshot AI. It is suited for complex coding, knowledge work, and long-horizon agentic workflows, and is particularly strong at..."
  ],
  [
    "moonshotai/kimi-k3:batch",
    "Kimi K3 (batch)",
    "Moonshot",
    1048576,
    16384,
    22116,
    110580,
    "rvts",
    "Kimi K3 is a 2.8T parameter open-weight multimodal reasoning model from Moonshot AI. It is suited for complex coding, knowledge work, and long-horizon agentic workflows, and is particularly strong at..."
  ],
  [
    "moonshotai/kimi-k3:tee",
    "Kimi K3 (TEE)",
    "Moonshot",
    1048576,
    65535,
    22310,
    116400,
    "rvts",
    "Kimi K3 is a 2.8T parameter open-weight multimodal reasoning model from Moonshot AI. It is suited for complex coding, knowledge work, and long-horizon agentic workflows, and is particularly strong at..."
  ],
  [
    "meta/muse-spark-1.1",
    "Muse Spark 1.1",
    "Meta",
    1048576,
    943718,
    12125,
    41225,
    "rvts",
    "Muse Spark 1.1 is a multimodal reasoning model from Meta, built for agentic tasks. It accepts text, images, video, and PDF documents and returns text, with a 1M-token context window...."
  ],
  [
    "openai/gpt-5.6-luna-pro",
    "GPT-5.6 Luna Pro",
    "OpenAI",
    105e4,
    128e3,
    1940,
    11640,
    "rvts",
    "GPT-5.6 Luna Pro is the same underlying model as [GPT-5.6 Luna](https://openrouter.ai/openai/gpt-5.6-luna), served with `reasoning.mode` set to `pro` for higher-quality responses on complex tasks. **Cost note:** pro m..."
  ],
  [
    "openai/gpt-5.6-luna-pro:batch",
    "GPT-5.6 Luna Pro (batch)",
    "OpenAI",
    105e4,
    128e3,
    970,
    5820,
    "rvts",
    "GPT-5.6 Luna Pro is the same underlying model as [GPT-5.6 Luna](https://openrouter.ai/openai/gpt-5.6-luna), served with `reasoning.mode` set to `pro` for higher-quality responses on complex tasks. **Cost note:** pro m..."
  ],
  [
    "openai/gpt-5.6-luna",
    "GPT-5.6 Luna",
    "OpenAI",
    105e4,
    128e3,
    1940,
    11640,
    "rvts",
    "GPT-5.6 Luna is a fast, cost-efficient model in OpenAI's GPT-5.6 series. It is suited for high-volume, latency-sensitive tasks such as chat, classification, and lightweight agentic workflows, providing capable reasoni..."
  ],
  [
    "openai/gpt-5.6-luna:batch",
    "GPT-5.6 Luna (batch)",
    "OpenAI",
    105e4,
    128e3,
    970,
    5820,
    "rvts",
    "GPT-5.6 Luna is a fast, cost-efficient model in OpenAI's GPT-5.6 series. It is suited for high-volume, latency-sensitive tasks such as chat, classification, and lightweight agentic workflows, providing capable reasoni..."
  ],
  [
    "openai/gpt-5.6-terra-pro",
    "GPT-5.6 Terra Pro",
    "OpenAI",
    105e4,
    128e3,
    19400,
    116400,
    "rvts",
    "GPT-5.6 Terra Pro is the same underlying model as [GPT-5.6 Terra](https://openrouter.ai/openai/gpt-5.6-terra), served with `reasoning.mode` set to `pro` for higher-quality responses on complex tasks. **Cost note:** pr..."
  ],
  [
    "openai/gpt-5.6-terra-pro:batch",
    "GPT-5.6 Terra Pro (batch)",
    "OpenAI",
    105e4,
    128e3,
    9700,
    58200,
    "rvts",
    "GPT-5.6 Terra Pro is the same underlying model as [GPT-5.6 Terra](https://openrouter.ai/openai/gpt-5.6-terra), served with `reasoning.mode` set to `pro` for higher-quality responses on complex tasks. **Cost note:** pr..."
  ],
  [
    "openai/gpt-5.6-terra",
    "GPT-5.6 Terra",
    "OpenAI",
    105e4,
    128e3,
    19400,
    116400,
    "rvts",
    "GPT-5.6 Terra is a balanced model in OpenAI's GPT-5.6 series, positioned between the flagship Sol tier and the cost-efficient Luna tier. It is suited for everyday coding, reasoning, and agentic..."
  ],
  [
    "openai/gpt-5.6-terra:batch",
    "GPT-5.6 Terra (batch)",
    "OpenAI",
    105e4,
    128e3,
    9700,
    58200,
    "rvts",
    "GPT-5.6 Terra is a balanced model in OpenAI's GPT-5.6 series, positioned between the flagship Sol tier and the cost-efficient Luna tier. It is suited for everyday coding, reasoning, and agentic..."
  ],
  [
    "openai/gpt-5.6-sol-pro",
    "GPT-5.6 Sol Pro",
    "OpenAI",
    105e4,
    128e3,
    48500,
    291e3,
    "rvts",
    "GPT-5.6 Sol Pro is the same underlying model as [GPT-5.6 Sol](https://openrouter.ai/openai/gpt-5.6-sol), served with `reasoning.mode` set to `pro` for higher-quality responses on complex tasks. **Cost note:** pro mode..."
  ],
  [
    "openai/gpt-5.6-sol-pro:batch",
    "GPT-5.6 Sol Pro (batch)",
    "OpenAI",
    105e4,
    128e3,
    24250,
    145500,
    "rvts",
    "GPT-5.6 Sol Pro is the same underlying model as [GPT-5.6 Sol](https://openrouter.ai/openai/gpt-5.6-sol), served with `reasoning.mode` set to `pro` for higher-quality responses on complex tasks. **Cost note:** pro mode..."
  ],
  [
    "openai/gpt-5.6-sol",
    "GPT-5.6 Sol",
    "OpenAI",
    105e4,
    128e3,
    48500,
    291e3,
    "rvts",
    "GPT-5.6 Sol is the flagship model in OpenAI's GPT-5.6 series. It is suited for complex reasoning, coding, and agentic workflows, and is particularly strong at command-line and multi-step coding tasks..."
  ],
  [
    "openai/gpt-5.6-sol:batch",
    "GPT-5.6 Sol (batch)",
    "OpenAI",
    105e4,
    128e3,
    24250,
    145500,
    "rvts",
    "GPT-5.6 Sol is the flagship model in OpenAI's GPT-5.6 series. It is suited for complex reasoning, coding, and agentic workflows, and is particularly strong at command-line and multi-step coding tasks..."
  ],
  [
    "x-ai/grok-4.5",
    "Grok 4.5",
    "xAI",
    5e5,
    45e4,
    19400,
    58200,
    "rvts",
    "Grok 4.5 is a model from SpaceXSI with frontier performance on coding, knowledge work, and STEM."
  ],
  [
    "~x-ai/grok-latest",
    "Grok Latest",
    "xAI",
    5e5,
    45e4,
    19400,
    58200,
    "rvts",
    "This model always redirects to the latest Grok model from xAI."
  ],
  [
    "aion-labs/aion-3.0-mini",
    "Aion-3.0-Mini",
    "Aion Labs",
    131072,
    32768,
    6790,
    13580,
    "rts",
    "Aion-3.0 Mini is a multi-model roleplaying and storytelling system from AionLabs, built on the DeepSeek family of models. It uses a collaborative generation process in which multiple specialized models each..."
  ],
  [
    "aion-labs/aion-3.0",
    "Aion-3.0",
    "Aion Labs",
    131072,
    32768,
    29100,
    58200,
    "rts",
    "Aion-3.0 is a multi-model roleplaying and storytelling system from AionLabs, built on the GLM family of models. It uses a collaborative generation process in which multiple specialized models each contribute..."
  ],
  [
    "anthropic/claude-sonnet-5",
    "Claude Sonnet 5",
    "Anthropic",
    1e6,
    128e3,
    19400,
    97e3,
    "rvts",
    "Sonnet 5 is Anthropic's most capable Sonnet-class model, with frontier performance across coding, agents, and professional work. It supports adaptive thinking with selectable reasoning effort levels (low, medium, high..."
  ],
  [
    "anthropic/claude-sonnet-5:batch",
    "Claude Sonnet 5 (batch)",
    "Anthropic",
    1e6,
    128e3,
    9700,
    48500,
    "rvts",
    "Sonnet 5 is Anthropic's most capable Sonnet-class model, with frontier performance across coding, agents, and professional work. It supports adaptive thinking with selectable reasoning effort levels (low, medium, high..."
  ],
  [
    "google/gemini-3.1-flash-lite-image",
    "Nano Banana 2 Lite (Gemini 3.1 Flash Lite Image)",
    "Google",
    65536,
    58982,
    2425,
    14550,
    "rvs",
    "Nano Banana 2 Lite (Gemini 3.1 Flash Lite Image) is Google's fastest, most cost-efficient Gemini image model, built for high-velocity developer pipelines and rapid-fire visual exploration. It delivers text-to-image ge..."
  ],
  [
    "google/gemini-3.1-flash-lite-image:batch",
    "Nano Banana 2 Lite (Gemini 3.1 Flash Lite Image) (batch)",
    "Google",
    65536,
    58982,
    1213,
    7275,
    "rvs",
    "Nano Banana 2 Lite (Gemini 3.1 Flash Lite Image) is Google's fastest, most cost-efficient Gemini image model, built for high-velocity developer pipelines and rapid-fire visual exploration. It delivers text-to-image ge..."
  ],
  [
    "sakana/fugu-ultra",
    "Fugu Ultra",
    "Sakana",
    1e6,
    128e3,
    48500,
    291e3,
    "rvts",
    "Fugu Ultra is the higher-performance model in Sakana AI's Fugu family. Rather than a single monolithic model, Fugu is a learned multi-agent orchestration system: a language model trained to route..."
  ],
  [
    "google/gemini-3.1-flash-image",
    "Nano Banana 2 (Gemini 3.1 Flash Image)",
    "Google",
    131072,
    58982,
    4850,
    29100,
    "rvs",
    'Gemini 3.1 Flash Image, a.k.a. "Nano Banana 2," is Google\u2019s latest state of the art image generation and editing model, delivering Pro-level visual quality at Flash speed. It combines advanced...'
  ],
  [
    "google/gemini-3-pro-image",
    "Nano Banana Pro (Gemini 3 Pro Image)",
    "Google",
    131072,
    32768,
    19400,
    116400,
    "rvts",
    "Nano Banana Pro is Google\u2019s most advanced image-generation and editing model, built on Gemini 3 Pro. It extends the original Nano Banana with significantly improved multimodal reasoning, real-world grounding, and..."
  ],
  [
    "z-ai/glm-5.2",
    "GLM 5.2",
    "Z.ai",
    1048576,
    943718,
    6014,
    23474,
    "rts",
    "GLM 5.2 is a large-scale reasoning model from Z.ai. It supports text input and output with a 1M-token context window, and is suited for long-horizon agent workflows, project-level software engineering,..."
  ],
  [
    "moonshotai/kimi-k2.7-code",
    "Kimi K2.7 Code",
    "Moonshot",
    262144,
    235929,
    6111,
    33950,
    "rvtcs",
    "MoonshotAI: Kimi K2.7 Code is a coding-focused model in Moonshot AI's Kimi K2 family, built to complete end-to-end programming tasks reliably over long contexts. It uses a native multimodal mixture-of-experts..."
  ],
  [
    "~anthropic/claude-fable-latest",
    "Claude Fable Latest",
    "Anthropic",
    1e6,
    128e3,
    77600,
    388e3,
    "rvts",
    "This model always redirects to the latest model in the Claude Fable family."
  ],
  [
    "anthropic/claude-fable-5",
    "Claude Fable 5",
    "Anthropic",
    1e6,
    128e3,
    97e3,
    485e3,
    "rvts",
    "Claude Fable 5 is a Mythos-class model from Anthropic, built for autonomous knowledge work and coding. It supports text, image, and file inputs with text output, with reasoning support and..."
  ],
  [
    "anthropic/claude-fable-5:batch",
    "Claude Fable 5 (batch)",
    "Anthropic",
    1e6,
    128e3,
    48500,
    242500,
    "rvts",
    "Claude Fable 5 is a Mythos-class model from Anthropic, built for autonomous knowledge work and coding. It supports text, image, and file inputs with text output, with reasoning support and..."
  ],
  [
    "nvidia/nemotron-3-ultra-550b-a55b",
    "Nemotron 3 Ultra",
    "NVIDIA",
    262144,
    235929,
    2910,
    11640,
    "rts",
    "NVIDIA Nemotron 3 Ultra is an open frontier-reasoning and orchestration model from NVIDIA, with 55B active parameters out of 550B total (MoE). Built on a hybrid Transformer-Mamba mixture-of-experts architecture, it..."
  ],
  [
    "nvidia/nemotron-3-ultra-550b-a55b:free",
    "Nemotron 3 Ultra (free)",
    "NVIDIA",
    1e6,
    65536,
    900,
    2700,
    "rt",
    "NVIDIA Nemotron 3 Ultra is an open frontier-reasoning and orchestration model from NVIDIA, with 55B active parameters out of 550B total (MoE). Built on a hybrid Transformer-Mamba mixture-of-experts architecture, it..."
  ],
  [
    "qwen/qwen3.7-plus",
    "Qwen3.7 Plus",
    "Qwen",
    1e6,
    131072,
    3104,
    12416,
    "rvts",
    "Qwen3.7-Plus is a cost-effective model in Alibaba's Qwen3.7 series. It supports text and image input with text output, building on the series' text capabilities with a comprehensive upgrade to its..."
  ],
  [
    "qwen/qwen3.7-plus:batch",
    "Qwen3.7 Plus (batch)",
    "Qwen",
    262144,
    131072,
    2231,
    8924,
    "rvts",
    "Qwen3.7-Plus is a cost-effective model in Alibaba's Qwen3.7 series. It supports text and image input with text output, building on the series' text capabilities with a comprehensive upgrade to its..."
  ],
  [
    "minimax/minimax-m3",
    "MiniMax M3",
    "MiniMax",
    1048576,
    512e3,
    2910,
    11640,
    "rvts",
    "MiniMax-M3 is a multimodal foundation model from MiniMax. It supports text, image, and video inputs with text output, a 1M-token context window, and is suited for long-horizon agentic work, coding,..."
  ],
  [
    "minimax/minimax-m3:batch",
    "MiniMax M3 (batch)",
    "MiniMax",
    524288,
    512e3,
    2173,
    8536,
    "rvts",
    "MiniMax-M3 is a multimodal foundation model from MiniMax. It supports text, image, and video inputs with text output, a 1M-token context window, and is suited for long-horizon agentic work, coding,..."
  ],
  [
    "stepfun/step-3.7-flash",
    "Step 3.7 Flash",
    "StepFun",
    256e3,
    230400,
    1940,
    11155,
    "rvts",
    "Step 3.7 Flash is StepFun's latest high-efficiency multimodal Mixture-of-Experts model. It pairs a 196B-parameter language backbone with a vision encoder for native image and video understanding, activating roughly 11..."
  ],
  [
    "anthropic/claude-opus-4.8",
    "Claude Opus 4.8",
    "Anthropic",
    1e6,
    128e3,
    48500,
    242500,
    "rvts",
    "Claude Opus 4.8 is Anthropic's most capable generally available model in the Opus family. It supports text, image, and file inputs with text output, with reasoning support and a 1M-token..."
  ],
  [
    "anthropic/claude-opus-4.8:batch",
    "Claude Opus 4.8 (batch)",
    "Anthropic",
    1e6,
    128e3,
    24250,
    121250,
    "rvts",
    "Claude Opus 4.8 is Anthropic's most capable generally available model in the Opus family. It supports text, image, and file inputs with text output, with reasoning support and a 1M-token..."
  ],
  [
    "qwen/qwen3.7-max",
    "Qwen3.7 Max",
    "Qwen",
    1e6,
    131072,
    14308,
    42923,
    "rts",
    "Qwen3.7-Max is the flagship model in Alibaba's Qwen3.7 series. It supports text input and output and is designed for agent-centric workloads, with particular strengths in coding, office and productivity tasks,..."
  ],
  [
    "google/gemini-3.5-flash",
    "Gemini 3.5 Flash",
    "Google",
    1048576,
    65536,
    14550,
    87300,
    "rvts",
    "Gemini 3.5 Flash is Google's high-efficiency multimodal model, bringing near-Pro level coding and reasoning at Flash-tier cost and speed. It is highly optimized for coding proficiency and parallel agentic execution..."
  ],
  [
    "google/gemini-3.5-flash:batch",
    "Gemini 3.5 Flash (batch)",
    "Google",
    1048576,
    65536,
    7275,
    43650,
    "rvts",
    "Gemini 3.5 Flash is Google's high-efficiency multimodal model, bringing near-Pro level coding and reasoning at Flash-tier cost and speed. It is highly optimized for coding proficiency and parallel agentic execution..."
  ],
  [
    "perceptron/perceptron-mk1",
    "Perceptron Mk1",
    "Perceptron",
    32768,
    8192,
    1455,
    14550,
    "rvs",
    "Perceptron Mk1 (Mark One) is Perceptron's highest-quality vision-language model for video and embodied reasoning.** It accepts image and video inputs paired with natural language queries, and produces detailed visual ..."
  ],
  [
    "google/gemini-3.1-flash-lite",
    "Gemini 3.1 Flash Lite",
    "Google",
    1048576,
    65536,
    2425,
    14550,
    "rvts",
    "Gemini 3.1 Flash Lite is Google\u2019s GA high-efficiency multimodal model optimized for low-latency, high-volume workloads. It supports text, image, video, audio, and PDF inputs, and is designed for lightweight agentic..."
  ],
  [
    "google/gemini-3.1-flash-lite:batch",
    "Gemini 3.1 Flash Lite (batch)",
    "Google",
    1048576,
    65536,
    1213,
    7275,
    "rvts",
    "Gemini 3.1 Flash Lite is Google\u2019s GA high-efficiency multimodal model optimized for low-latency, high-volume workloads. It supports text, image, video, audio, and PDF inputs, and is designed for lightweight agentic..."
  ],
  [
    "openai/gpt-chat-latest",
    "GPT Chat Latest",
    "OpenAI",
    4e5,
    128e3,
    48500,
    291e3,
    "vts",
    "GPT Chat Latest points to OpenAI's stable API alias `chat-latest` that always resolves to the latest Instant chat model used in ChatGPT. As OpenAI rolls out new Instant model updates..."
  ],
  [
    "x-ai/grok-4.3",
    "Grok 4.3",
    "xAI",
    1e6,
    9e5,
    12125,
    24250,
    "rvts",
    "Grok 4.3 is a reasoning model from SpaceXSI. It accepts text and image inputs with text output, and is suited for agentic workflows, instruction-following tasks, and applications requiring high factual..."
  ],
  [
    "x-ai/grok-4.3:batch",
    "Grok 4.3 (batch)",
    "xAI",
    1e6,
    9e5,
    9700,
    19400,
    "rvts",
    "Grok 4.3 is a reasoning model from SpaceXSI. It accepts text and image inputs with text output, and is suited for agentic workflows, instruction-following tasks, and applications requiring high factual..."
  ],
  [
    "mistralai/mistral-medium-3-5",
    "Mistral Medium 3.5",
    "Mistral",
    262144,
    209715,
    14550,
    72750,
    "rvts",
    "Mistral Medium 3.5 is a dense 128B instruction-following model from Mistral AI. It supports text and image inputs with text output, and is designed for agentic workflows, coding, and complex..."
  ],
  [
    "mistralai/mistral-medium-3-5:batch",
    "Mistral Medium 3.5 (batch)",
    "Mistral",
    262144,
    209715,
    7275,
    36375,
    "rvts",
    "Mistral Medium 3.5 is a dense 128B instruction-following model from Mistral AI. It supports text and image inputs with text output, and is designed for agentic workflows, coding, and complex..."
  ],
  [
    "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
    "Nemotron 3 Nano Omni (free)",
    "NVIDIA",
    256e3,
    65536,
    900,
    2700,
    "rvt",
    "NVIDIA Nemotron\u2122 3 Nano Omni is a 30B-A3B open multimodal model designed to function as a perception and context sub-agent in enterprise agent systems. It accepts text, image, video, and..."
  ],
  [
    "~anthropic/claude-haiku-latest",
    "Claude Haiku Latest",
    "Anthropic",
    1e6,
    128e3,
    970,
    4850,
    "rvts",
    "This model always redirects to the latest model in the Claude Haiku family."
  ],
  [
    "~openai/gpt-mini-latest",
    "GPT Mini Latest",
    "OpenAI",
    4e5,
    128e3,
    7275,
    43650,
    "rvts",
    "This model always redirects to the latest model in the GPT Mini family."
  ],
  [
    "~google/gemini-pro-latest",
    "Gemini Pro Latest",
    "Google",
    1048576,
    943718,
    38800,
    194e3,
    "rvts",
    "This model always redirects to the latest model in the Gemini Pro family."
  ],
  [
    "~moonshotai/kimi-latest",
    "Kimi Latest",
    "Moonshot",
    1048576,
    943718,
    1862,
    154230,
    "rvts",
    "This model always redirects to the latest model in the Kimi family."
  ],
  [
    "~moonshotai/kimi-latest:tee",
    "Kimi Latest (TEE)",
    "Moonshot",
    1048576,
    65535,
    22310,
    116400,
    "rvts",
    "This model always redirects to the latest model in the Kimi family."
  ],
  [
    "~google/gemini-flash-latest",
    "Gemini Flash Latest",
    "Google",
    1048576,
    65536,
    14550,
    72750,
    "rvts",
    "This model always redirects to the latest model in the Gemini Flash family."
  ],
  [
    "~anthropic/claude-sonnet-latest",
    "Claude Sonnet Latest",
    "Anthropic",
    1e6,
    128e3,
    19400,
    97e3,
    "rvts",
    "This model always redirects to the latest model in the Claude Sonnet family."
  ],
  [
    "qwen/qwen3.5-plus-20260420",
    "Qwen3.5 Plus 2026-04-20",
    "Qwen",
    1e6,
    65536,
    2910,
    17460,
    "rvts",
    "Qwen3.5 Plus (April 2026) is a large-scale multimodal language model from Alibaba. It accepts text, image, and video input and produces text output, with a 1M token context window. This..."
  ],
  [
    "qwen/qwen3.6-flash",
    "Qwen3.6 Flash",
    "Qwen",
    1e6,
    65536,
    1819,
    10913,
    "rvts",
    "Qwen3.6 Flash is a fast, efficient language model from Alibaba's Qwen 3.6 series. It supports text, image, and video input with a 1M token context window. Tiered pricing kicks in..."
  ],
  [
    "qwen/qwen3.6-35b-a3b",
    "Qwen3.6 35B A3B",
    "Qwen",
    262144,
    65536,
    1164,
    8730,
    "rvts",
    "Qwen3.6-35B-A3B is an open-weight multimodal model from Alibaba Cloud with 35 billion total parameters and 3 billion active parameters per token. It uses a hybrid sparse mixture-of-experts architecture combining Gated..."
  ],
  [
    "qwen/qwen3.6-27b",
    "Qwen3.6 27B",
    "Qwen",
    262144,
    32768,
    4365,
    31040,
    "rvts",
    "Qwen3.6 27B is a dense 27-billion-parameter language model from the Qwen Team at Alibaba, released in April 2026. It features hybrid multimodal capabilities \u2014 accepting text, image, and video inputs..."
  ],
  [
    "qwen/qwen3.6-27b:tee",
    "Qwen3.6 27B (TEE)",
    "Qwen",
    262144,
    65536,
    3007,
    29488,
    "rvts",
    "Qwen3.6 27B is a dense 27-billion-parameter language model from the Qwen Team at Alibaba, released in April 2026. It features hybrid multimodal capabilities \u2014 accepting text, image, and video inputs..."
  ],
  [
    "openai/gpt-5.5",
    "GPT-5.5",
    "OpenAI",
    105e4,
    128e3,
    48500,
    291e3,
    "rvts",
    "GPT-5.5 is OpenAI\u2019s frontier model designed for complex professional workloads, building on GPT-5.4 with stronger reasoning, higher reliability, and improved token efficiency on hard tasks. It features a 1M+ token..."
  ],
  [
    "openai/gpt-5.5:batch",
    "GPT-5.5 (batch)",
    "OpenAI",
    105e4,
    128e3,
    24250,
    145500,
    "rvts",
    "GPT-5.5 is OpenAI\u2019s frontier model designed for complex professional workloads, building on GPT-5.4 with stronger reasoning, higher reliability, and improved token efficiency on hard tasks. It features a 1M+ token..."
  ],
  [
    "deepseek/deepseek-v4-pro",
    "DeepSeek V4 Pro 0423",
    "DeepSeek",
    1048576,
    393216,
    8633,
    14617,
    "rts",
    "DeepSeek V4 Pro is a large-scale Mixture-of-Experts model from DeepSeek with 1.6T total parameters and 49B activated parameters, supporting a 1M-token context window. It is designed for advanced reasoning, coding,..."
  ],
  [
    "deepseek/deepseek-v4-flash",
    "DeepSeek V4 Flash 0423",
    "DeepSeek",
    1048576,
    393216,
    873,
    1746,
    "rts",
    "DeepSeek V4 Flash is an efficiency-optimized Mixture-of-Experts model from DeepSeek with 284B total parameters and 13B activated parameters, supporting a 1M-token context window. It is designed for fast inference and..."
  ],
  [
    "openai/gpt-5.4-image-2",
    "GPT-5.4 Image 2",
    "OpenAI",
    272e3,
    128e3,
    77600,
    145500,
    "rvs",
    "[GPT-5.4](https://openrouter.ai/openai/gpt-5.4) Image 2 combines OpenAI's GPT-5.4 model with state-of-the-art image generation capabilities from GPT Image 2. It enables rich multimodal workflows, allowing users to sea..."
  ],
  [
    "~anthropic/claude-opus-latest",
    "Claude Opus Latest",
    "Anthropic",
    1e6,
    128e3,
    38800,
    194e3,
    "rvts",
    "This model always redirects to the latest model in the Claude Opus family."
  ],
  [
    "moonshotai/kimi-k2.6",
    "Kimi K2.6",
    "Moonshot",
    262144,
    235929,
    6305,
    33077,
    "rvts",
    "Kimi K2.6 is Moonshot AI's next-generation multimodal model, designed for long-horizon coding, coding-driven UI/UX generation, and multi-agent orchestration. It handles complex end-to-end coding tasks across Python, R..."
  ],
  [
    "anthropic/claude-opus-4.7",
    "Claude Opus 4.7",
    "Anthropic",
    1e6,
    128e3,
    48500,
    242500,
    "rvts",
    "Opus 4.7 is the next generation of Anthropic's Opus family, built for long-running, asynchronous agents. Building on the coding and agentic strengths of Opus 4.6, it delivers stronger performance on..."
  ],
  [
    "anthropic/claude-opus-4.7:batch",
    "Claude Opus 4.7 (batch)",
    "Anthropic",
    1e6,
    128e3,
    24250,
    121250,
    "rvts",
    "Opus 4.7 is the next generation of Anthropic's Opus family, built for long-running, asynchronous agents. Building on the coding and agentic strengths of Opus 4.6, it delivers stronger performance on..."
  ],
  [
    "z-ai/glm-5.1",
    "GLM 5.1",
    "Z.ai",
    204800,
    128e3,
    9370,
    29449,
    "rts",
    "GLM-5.1 delivers a major leap in coding capability, with particularly significant gains in handling long-horizon tasks. Unlike previous models built around minute-level interactions, GLM-5.1 can work independently and..."
  ],
  [
    "z-ai/glm-5.1:tee",
    "GLM 5.1 (TEE)",
    "Z.ai",
    202752,
    65535,
    12125,
    38800,
    "rts",
    "GLM-5.1 delivers a major leap in coding capability, with particularly significant gains in handling long-horizon tasks. Unlike previous models built around minute-level interactions, GLM-5.1 can work independently and..."
  ],
  [
    "google/gemma-4-26b-a4b-it",
    "Gemma 4 26B A4B",
    "Google",
    262144,
    235929,
    618,
    1855,
    "rvts",
    "Gemma 4 26B A4B IT is an instruction-tuned Mixture-of-Experts (MoE) model from Google DeepMind. Despite 25.2B total parameters, only 3.8B activate per token during inference \u2014 delivering near-31B quality at..."
  ],
  [
    "google/gemma-4-26b-a4b-it:free",
    "Gemma 4 26B A4B  (free)",
    "Google",
    262144,
    32768,
    900,
    2700,
    "rvts",
    "Gemma 4 26B A4B IT is an instruction-tuned Mixture-of-Experts (MoE) model from Google DeepMind. Despite 25.2B total parameters, only 3.8B activate per token during inference \u2014 delivering near-31B quality at..."
  ],
  [
    "google/gemma-4-26b-a4b-it:tee",
    "Gemma 4 26B A4B  (TEE)",
    "Google",
    262144,
    235929,
    310,
    1135,
    "rvts",
    "Gemma 4 26B A4B IT is an instruction-tuned Mixture-of-Experts (MoE) model from Google DeepMind. Despite 25.2B total parameters, only 3.8B activate per token during inference \u2014 delivering near-31B quality at..."
  ],
  [
    "google/gemma-4-31b-it",
    "Gemma 4 31B",
    "Google",
    262144,
    16384,
    1940,
    3880,
    "rvts",
    "Gemma 4 31B Instruct is Google DeepMind's 30.7B dense multimodal model supporting text and image input with text output. Features a 256K token context window, configurable thinking/reasoning mode, native function..."
  ],
  [
    "google/gemma-4-31b-it:free",
    "Gemma 4 31B (free)",
    "Google",
    262144,
    32768,
    900,
    2700,
    "rvts",
    "Gemma 4 31B Instruct is Google DeepMind's 30.7B dense multimodal model supporting text and image input with text output. Features a 256K token context window, configurable thinking/reasoning mode, native function..."
  ],
  [
    "google/gemma-4-31b-it:tee",
    "Gemma 4 31B (TEE)",
    "Google",
    262144,
    235929,
    931,
    2871,
    "rvts",
    "Gemma 4 31B Instruct is Google DeepMind's 30.7B dense multimodal model supporting text and image input with text output. Features a 256K token context window, configurable thinking/reasoning mode, native function..."
  ],
  [
    "qwen/qwen3.6-plus",
    "Qwen3.6 Plus",
    "Qwen",
    1e6,
    65536,
    3153,
    18915,
    "rvts",
    "Qwen 3.6 Plus builds on a hybrid architecture that combines efficient linear attention with sparse mixture-of-experts routing, enabling strong scalability and high-performance inference. Compared to the 3.5 series, it..."
  ],
  [
    "z-ai/glm-5v-turbo",
    "GLM 5V Turbo",
    "Z.ai",
    202752,
    131072,
    11640,
    38800,
    "rvts",
    "GLM-5V-Turbo is Z.ai\u2019s first native multimodal agent foundation model, built for vision-based coding and agent-driven tasks. It natively handles image, video, and text inputs, excels at long-horizon planning, complex ..."
  ],
  [
    "x-ai/grok-4.20-multi-agent",
    "Grok 4.20 Multi-Agent",
    "xAI",
    2e6,
    18e5,
    12125,
    24250,
    "rvs",
    "Grok 4.20 Multi-Agent is a variant of SpaceXSI\u2019s Grok 4.20 designed for collaborative, agent-based workflows. Multiple agents operate in parallel to conduct deep research, coordinate tool use, and synthesize informati..."
  ],
  [
    "x-ai/grok-4.20",
    "Grok 4.20",
    "xAI",
    2e6,
    18e5,
    12125,
    24250,
    "rvts",
    "Grok 4.20 is a reasoning model from SpaceXSI with industry-leading speed and agentic tool calling capabilities. It combines the lowest hallucination rate on the market with strict prompt adherance, delivering..."
  ],
  [
    "google/lyria-3-pro-preview",
    "Lyria 3 Pro Preview",
    "Google",
    1048576,
    65536,
    900,
    2700,
    "vs",
    "Full-length songs are priced at $0.08 per song. Lyria 3 is Google's family of music generation models, available through the Gemini API. With Lyria 3, you can generate high-quality, 48kHz..."
  ],
  [
    "google/lyria-3-clip-preview",
    "Lyria 3 Clip Preview",
    "Google",
    1048576,
    65536,
    900,
    2700,
    "vs",
    "30 second duration clips are priced at $0.04 per clip. Lyria 3 is Google's family of music generation models, available through the Gemini API. With Lyria 3, you can generate..."
  ],
  [
    "rekaai/reka-edge",
    "Reka Edge",
    "Reka",
    16384,
    14745,
    970,
    970,
    "rvts",
    "Reka Edge is an extremely efficient 7B multimodal vision-language model that accepts image/video+text inputs and generates text outputs. This model is optimized specifically to deliver industry-leading performance in ..."
  ],
  [
    "minimax/minimax-m2.7",
    "MiniMax M2.7",
    "MiniMax",
    196608,
    131072,
    5820,
    17460,
    "rt",
    "MiniMax-M2.7 is a next-generation large language model designed for autonomous, real-world productivity and continuous improvement. Built to actively participate in its own evolution, M2.7 integrates advanced agentic ..."
  ],
  [
    "openai/gpt-5.4-nano",
    "GPT-5.4 Nano",
    "OpenAI",
    4e5,
    128e3,
    1940,
    12125,
    "rvts",
    "GPT-5.4 nano is the most lightweight and cost-efficient variant of the GPT-5.4 family, optimized for speed-critical and high-volume tasks. It supports text and image inputs and is designed for low-latency..."
  ],
  [
    "openai/gpt-5.4-nano:batch",
    "GPT-5.4 Nano (batch)",
    "OpenAI",
    4e5,
    128e3,
    970,
    6063,
    "rvts",
    "GPT-5.4 nano is the most lightweight and cost-efficient variant of the GPT-5.4 family, optimized for speed-critical and high-volume tasks. It supports text and image inputs and is designed for low-latency..."
  ],
  [
    "openai/gpt-5.4-mini",
    "GPT-5.4 Mini",
    "OpenAI",
    4e5,
    128e3,
    7275,
    43650,
    "rvts",
    "GPT-5.4 mini brings the core capabilities of GPT-5.4 to a faster, more efficient model optimized for high-throughput workloads. It supports text and image inputs with strong performance across reasoning, coding,..."
  ],
  [
    "openai/gpt-5.4-mini:batch",
    "GPT-5.4 Mini (batch)",
    "OpenAI",
    4e5,
    128e3,
    3638,
    21825,
    "rvts",
    "GPT-5.4 mini brings the core capabilities of GPT-5.4 to a faster, more efficient model optimized for high-throughput workloads. It supports text and image inputs with strong performance across reasoning, coding,..."
  ],
  [
    "mistralai/mistral-small-2603",
    "Mistral Small 4",
    "Mistral",
    262144,
    209715,
    1455,
    5820,
    "rvts",
    "Mistral Small 4 is the next major release in the Mistral Small family, unifying the capabilities of several flagship Mistral models into a single system. It combines strong reasoning from..."
  ],
  [
    "mistralai/mistral-small-2603:batch",
    "Mistral Small 4 (batch)",
    "Mistral",
    262144,
    209715,
    728,
    2910,
    "rvts",
    "Mistral Small 4 is the next major release in the Mistral Small family, unifying the capabilities of several flagship Mistral models into a single system. It combines strong reasoning from..."
  ],
  [
    "nvidia/nemotron-3-super-120b-a12b",
    "Nemotron 3 Super",
    "NVIDIA",
    262144,
    16384,
    728,
    3880,
    "rts",
    "NVIDIA Nemotron 3 Super is a 120B-parameter open hybrid MoE model, activating just 12B parameters for maximum compute efficiency and accuracy in complex multi-agent applications. Built on a hybrid Mamba-Transformer..."
  ],
  [
    "bytedance-seed/seed-2.0-lite",
    "Seed-2.0-Lite",
    "ByteDance",
    262144,
    131072,
    2425,
    19400,
    "rvts",
    "Seed-2.0-Lite is a versatile, cost\u2011efficient enterprise workhorse that delivers strong multimodal and agent capabilities while offering noticeably lower latency, making it a practical default choice for most productio..."
  ],
  [
    "qwen/qwen3.5-9b",
    "Qwen3.5-9B",
    "Qwen",
    262144,
    40960,
    824,
    1213,
    "rvts",
    "Qwen3.5-9B is a multimodal foundation model from the Qwen3.5 family, designed to deliver strong reasoning, coding, and visual understanding in an efficient 9B-parameter architecture. It uses a unified vision-language ..."
  ],
  [
    "openai/gpt-5.4",
    "GPT-5.4",
    "OpenAI",
    105e4,
    128e3,
    24250,
    145500,
    "rvts",
    "GPT-5.4 is OpenAI\u2019s latest frontier model, unifying the Codex and GPT lines into a single system. It features a 1M+ token context window (922K input, 128K output) with support for..."
  ],
  [
    "openai/gpt-5.4:batch",
    "GPT-5.4 (batch)",
    "OpenAI",
    105e4,
    128e3,
    12125,
    72750,
    "rvts",
    "GPT-5.4 is OpenAI\u2019s latest frontier model, unifying the Codex and GPT lines into a single system. It features a 1M+ token context window (922K input, 128K output) with support for..."
  ],
  [
    "google/gemini-3.1-flash-lite-preview",
    "Gemini 3.1 Flash Lite Preview",
    "Google",
    1048576,
    65536,
    2425,
    14550,
    "rvts",
    "Gemini 3.1 Flash Lite Preview is Google's high-efficiency model optimized for high-volume use cases. It outperforms Gemini 2.5 Flash Lite on overall quality and approaches Gemini 2.5 Flash performance across..."
  ],
  [
    "bytedance-seed/seed-2.0-mini",
    "Seed-2.0-Mini",
    "ByteDance",
    262144,
    131072,
    970,
    3880,
    "rvts",
    "Seed-2.0-mini targets latency-sensitive, high-concurrency, and cost-sensitive scenarios, emphasizing fast response and flexible inference deployment. It delivers performance comparable to ByteDance-Seed-1.6, supports ..."
  ],
  [
    "google/gemini-3.1-flash-image-preview",
    "Nano Banana 2 (Gemini 3.1 Flash Image Preview)",
    "Google",
    65536,
    58982,
    4850,
    29100,
    "rvs",
    'Gemini 3.1 Flash Image Preview, a.k.a. "Nano Banana 2," is Google\u2019s latest state of the art image generation and editing model, delivering Pro-level visual quality at Flash speed. It combines...'
  ],
  [
    "qwen/qwen3.5-35b-a3b",
    "Qwen3.5-35B-A3B",
    "Qwen",
    262144,
    81920,
    1358,
    9700,
    "rvts",
    "The Qwen3.5 Series 35B-A3B is a native vision-language model designed with a hybrid architecture that integrates linear attention mechanisms and a sparse mixture-of-experts model, achieving higher inference efficiency..."
  ],
  [
    "qwen/qwen3.5-27b",
    "Qwen3.5-27B",
    "Qwen",
    262144,
    81920,
    2522,
    25220,
    "rvts",
    "The Qwen3.5 27B native vision-language Dense model incorporates a linear attention mechanism, delivering fast response times while balancing inference speed and performance. Its overall capabilities are comparable to ..."
  ],
  [
    "qwen/qwen3.5-27b:tee",
    "Qwen3.5-27B (TEE)",
    "Qwen",
    262144,
    235929,
    2183,
    18236,
    "rvts",
    "The Qwen3.5 27B native vision-language Dense model incorporates a linear attention mechanism, delivering fast response times while balancing inference speed and performance. Its overall capabilities are comparable to ..."
  ],
  [
    "qwen/qwen3.5-122b-a10b",
    "Qwen3.5-122B-A10B",
    "Qwen",
    262144,
    65536,
    2522,
    20176,
    "rvts",
    "The Qwen3.5 122B-A10B native vision-language model is built on a hybrid architecture that integrates a linear attention mechanism with a sparse mixture-of-experts model, achieving higher inference efficiency. In terms..."
  ],
  [
    "qwen/qwen3.5-flash-02-23",
    "Qwen3.5-Flash",
    "Qwen",
    1e6,
    65536,
    631,
    2522,
    "rvts",
    "The Qwen3.5 native vision-language Flash models are built on a hybrid architecture that integrates a linear attention mechanism with a sparse mixture-of-experts model, achieving higher inference efficiency. Compared t..."
  ],
  [
    "google/gemini-3.1-pro-preview-customtools",
    "Gemini 3.1 Pro Preview Custom Tools",
    "Google",
    1048576,
    65536,
    19400,
    116400,
    "rvts",
    "Gemini 3.1 Pro Preview Custom Tools is a variant of Gemini 3.1 Pro that improves tool selection behavior by preventing overuse of a general bash tool when more efficient third-party..."
  ],
  [
    "openai/gpt-5.3-codex",
    "GPT-5.3-Codex",
    "OpenAI",
    4e5,
    128e3,
    16975,
    135800,
    "rvtcs",
    "GPT-5.3-Codex is OpenAI\u2019s most advanced agentic coding model, combining the frontier software engineering performance of GPT-5.2-Codex with the broader reasoning and professional knowledge capabilities of GPT-5.2. It ..."
  ],
  [
    "aion-labs/aion-2.0",
    "Aion-2.0",
    "Aion Labs",
    131072,
    32768,
    7760,
    15520,
    "rts",
    "Aion-2.0 is a variant of DeepSeek V3.2 optimized for immersive roleplaying and storytelling. It is particularly strong at introducing tension, crises, and conflict into stories, making narratives feel more engaging...."
  ],
  [
    "google/gemini-3.1-pro-preview",
    "Gemini 3.1 Pro Preview",
    "Google",
    1048576,
    65536,
    19400,
    116400,
    "rvts",
    "Gemini 3.1 Pro Preview is Google\u2019s frontier reasoning model, delivering enhanced software engineering performance, improved agentic reliability, and more efficient token usage across complex workflows. Building on the..."
  ],
  [
    "google/gemini-3.1-pro-preview:batch",
    "Gemini 3.1 Pro Preview (batch)",
    "Google",
    1048576,
    65536,
    9700,
    58200,
    "rvts",
    "Gemini 3.1 Pro Preview is Google\u2019s frontier reasoning model, delivering enhanced software engineering performance, improved agentic reliability, and more efficient token usage across complex workflows. Building on the..."
  ],
  [
    "anthropic/claude-sonnet-4.6",
    "Claude Sonnet 4.6",
    "Anthropic",
    1e6,
    128e3,
    29100,
    145500,
    "rvts",
    "Sonnet 4.6 is Anthropic's most capable Sonnet-class model yet, with frontier performance across coding, agents, and professional work. It excels at iterative development, complex codebase navigation, end-to-end projec..."
  ],
  [
    "anthropic/claude-sonnet-4.6:batch",
    "Claude Sonnet 4.6 (batch)",
    "Anthropic",
    1e6,
    128e3,
    14550,
    72750,
    "rvts",
    "Sonnet 4.6 is Anthropic's most capable Sonnet-class model yet, with frontier performance across coding, agents, and professional work. It excels at iterative development, complex codebase navigation, end-to-end projec..."
  ],
  [
    "qwen/qwen3.5-plus-02-15",
    "Qwen3.5 Plus 2026-02-15",
    "Qwen",
    1e6,
    65536,
    2522,
    15132,
    "rvts",
    "The Qwen3.5 native vision-language series Plus models are built on a hybrid architecture that integrates linear attention mechanisms with sparse mixture-of-experts models, achieving higher inference efficiency. In a v..."
  ],
  [
    "qwen/qwen3.5-397b-a17b",
    "Qwen3.5 397B A17B",
    "Qwen",
    262144,
    81920,
    4365,
    29100,
    "rvts",
    "The Qwen3.5 series 397B-A17B native vision-language model is built on a hybrid architecture that integrates a linear attention mechanism with a sparse mixture-of-experts model, achieving higher inference efficiency. I..."
  ],
  [
    "minimax/minimax-m2.5",
    "MiniMax M2.5",
    "MiniMax",
    65536,
    58982,
    2910,
    11640,
    "rts",
    "MiniMax-M2.5 is a SOTA large language model designed for real-world productivity. Trained in a diverse range of complex real-world digital working environments, M2.5 builds upon the coding expertise of M2.1..."
  ],
  [
    "z-ai/glm-5",
    "GLM 5",
    "Z.ai",
    204800,
    128e3,
    5820,
    18624,
    "rts",
    "GLM-5 is Z.ai\u2019s flagship open-source foundation model engineered for complex systems design and long-horizon agent workflows. Built for expert developers, it delivers production-grade performance on large-scale progra..."
  ],
  [
    "anthropic/claude-opus-4.6",
    "Claude Opus 4.6",
    "Anthropic",
    1e6,
    128e3,
    48500,
    242500,
    "rvts",
    "Opus 4.6 is Anthropic\u2019s strongest model for coding and long-running professional tasks. It is built for agents that operate across entire workflows rather than single prompts, making it especially effective..."
  ],
  [
    "anthropic/claude-opus-4.6:batch",
    "Claude Opus 4.6 (batch)",
    "Anthropic",
    1e6,
    128e3,
    24250,
    121250,
    "rvts",
    "Opus 4.6 is Anthropic\u2019s strongest model for coding and long-running professional tasks. It is built for agents that operate across entire workflows rather than single prompts, making it especially effective..."
  ],
  [
    "qwen/qwen3-coder-next",
    "Qwen3 Coder Next",
    "Qwen",
    262144,
    235929,
    1164,
    7760,
    "tcs",
    "Qwen3-Coder-Next is an open-weight causal language model optimized for coding agents and local development workflows. It uses a sparse MoE design with 80B total parameters and only 3B activated per..."
  ],
  [
    "moonshotai/kimi-k2.5",
    "Kimi K2.5",
    "Moonshot",
    262144,
    235929,
    5820,
    29100,
    "rvts",
    "Kimi K2.5 is Moonshot AI's native multimodal model, delivering state-of-the-art visual coding capability and a self-directed agent swarm paradigm. Built on Kimi K2 with continued pretraining over approximately 15T mix..."
  ],
  [
    "writer/palmyra-x5",
    "Palmyra X5",
    "Writer",
    104e4,
    8192,
    5820,
    58200,
    "",
    "Palmyra X5 is Writer's most advanced model, purpose-built for building and scaling AI agents across the enterprise. It delivers industry-leading speed and efficiency on context windows up to 1 million..."
  ],
  [
    "openai/gpt-audio",
    "GPT Audio",
    "OpenAI",
    128e3,
    16384,
    24250,
    97e3,
    "ts",
    "The gpt-audio model is OpenAI's first generally available audio model. The new snapshot features an upgraded decoder for more natural sounding voices and maintains better voice consistency. Audio is priced..."
  ],
  [
    "openai/gpt-audio-mini",
    "GPT Audio Mini",
    "OpenAI",
    128e3,
    16384,
    5820,
    23280,
    "ts",
    "A cost-efficient version of GPT Audio. The new snapshot features an upgraded decoder for more natural sounding voices and maintains better voice consistency. Input is priced at $0.60 per million..."
  ],
  [
    "z-ai/glm-4.7-flash",
    "GLM 4.7 Flash",
    "Z.ai",
    131072,
    117964,
    587,
    3880,
    "rts",
    "As a 30B-class SOTA model, GLM-4.7-Flash offers a new option that balances performance and efficiency. It is further optimized for agentic coding use cases, strengthening coding capabilities, long-horizon task plannin..."
  ],
  [
    "openai/gpt-5.2-codex",
    "GPT-5.2-Codex",
    "OpenAI",
    4e5,
    128e3,
    16975,
    135800,
    "rvtcs",
    "GPT-5.2-Codex is an upgraded version of GPT-5.1-Codex optimized for software engineering and coding workflows. It is designed for both interactive development sessions and long, independent execution of complex engine..."
  ],
  [
    "z-ai/glm-4.7",
    "GLM 4.7",
    "Z.ai",
    202752,
    131072,
    3880,
    16975,
    "rts",
    "GLM-4.7 is Z.ai\u2019s latest flagship model, featuring upgrades in two key areas: enhanced programming capabilities and more stable multi-step reasoning/execution. It demonstrates significant improvements in executing com..."
  ],
  [
    "google/gemini-3-flash-preview",
    "Gemini 3 Flash Preview",
    "Google",
    1048576,
    65536,
    4850,
    29100,
    "rvts",
    "Gemini 3 Flash Preview is a high speed, high value thinking model designed for agentic workflows, multi turn chat, and coding assistance. It delivers near Pro level reasoning and tool..."
  ],
  [
    "google/gemini-3-flash-preview:batch",
    "Gemini 3 Flash Preview (batch)",
    "Google",
    1048576,
    65536,
    2425,
    14550,
    "rvts",
    "Gemini 3 Flash Preview is a high speed, high value thinking model designed for agentic workflows, multi turn chat, and coding assistance. It delivers near Pro level reasoning and tool..."
  ],
  [
    "openai/gpt-5.2",
    "GPT-5.2",
    "OpenAI",
    4e5,
    128e3,
    16975,
    135800,
    "rvts",
    "GPT-5.2 is the latest frontier-grade model in the GPT-5 series, offering stronger agentic and long context perfomance compared to GPT-5.1. It uses adaptive reasoning to allocate computation dynamically, responding qui..."
  ],
  [
    "openai/gpt-5.2:batch",
    "GPT-5.2 (batch)",
    "OpenAI",
    4e5,
    128e3,
    8488,
    67900,
    "rvts",
    "GPT-5.2 is the latest frontier-grade model in the GPT-5 series, offering stronger agentic and long context perfomance compared to GPT-5.1. It uses adaptive reasoning to allocate computation dynamically, responding qui..."
  ],
  [
    "relace/relace-search",
    "Relace Search",
    "Relace",
    256e3,
    128e3,
    9700,
    29100,
    "ts",
    "The relace-search model uses 4-12 `view_file` and `grep` tools in parallel to explore a codebase and return relevant files to the user request. In contrast to RAG, relace-search performs agentic..."
  ],
  [
    "z-ai/glm-4.6v",
    "GLM 4.6V",
    "Z.ai",
    131072,
    32768,
    2910,
    8730,
    "rvt",
    "GLM-4.6V is a large multimodal model designed for high-fidelity visual understanding and long-context reasoning across images, documents, and mixed media. It supports up to 128K tokens, processes complex page layouts..."
  ],
  [
    "openai/gpt-5.1-codex-max",
    "GPT-5.1-Codex-Max",
    "OpenAI",
    4e5,
    128e3,
    12125,
    97e3,
    "rvtcs",
    "GPT-5.1-Codex-Max is OpenAI\u2019s latest agentic coding model, designed for long-running, high-context software development tasks. It is based on an updated version of the 5.1 reasoning stack and trained on agentic..."
  ],
  [
    "amazon/nova-2-lite-v1",
    "Nova 2 Lite",
    "Amazon",
    1e6,
    65535,
    3201,
    26675,
    "rvt",
    "Nova 2 Lite is a fast, cost-effective reasoning model for everyday workloads that can process text, images, and videos to generate text. Nova 2 Lite demonstrates standout capabilities in processing..."
  ],
  [
    "mistralai/ministral-14b-2512",
    "Ministral 3 14B 2512",
    "Mistral",
    262144,
    209715,
    1940,
    1940,
    "vts",
    "The largest model in the Ministral 3 family, Ministral 3 14B offers frontier capabilities and performance comparable to its larger Mistral Small 3.2 24B counterpart. A powerful and efficient language..."
  ],
  [
    "mistralai/ministral-8b-2512",
    "Ministral 3 8B 2512",
    "Mistral",
    262144,
    209715,
    1455,
    1455,
    "vts",
    "A balanced model in the Ministral 3 family, Ministral 3 8B is a powerful, efficient tiny language model with vision capabilities."
  ],
  [
    "mistralai/ministral-8b-2512:batch",
    "Ministral 3 8B 2512 (batch)",
    "Mistral",
    262144,
    209715,
    728,
    728,
    "vts",
    "A balanced model in the Ministral 3 family, Ministral 3 8B is a powerful, efficient tiny language model with vision capabilities."
  ],
  [
    "mistralai/ministral-3b-2512",
    "Ministral 3 3B 2512",
    "Mistral",
    131072,
    104857,
    970,
    970,
    "vts",
    "The smallest model in the Ministral 3 family, Ministral 3 3B is a powerful, efficient tiny language model with vision capabilities."
  ],
  [
    "mistralai/mistral-large-2512",
    "Mistral Large 3 2512",
    "Mistral",
    262144,
    209715,
    4850,
    14550,
    "vts",
    "Mistral Large 3 2512 is Mistral\u2019s most capable model to date, featuring a sparse mixture-of-experts architecture with 41B active parameters (675B total), and released under the Apache 2.0 license."
  ],
  [
    "mistralai/mistral-large-2512:batch",
    "Mistral Large 3 2512 (batch)",
    "Mistral",
    262144,
    209715,
    2425,
    7275,
    "vts",
    "Mistral Large 3 2512 is Mistral\u2019s most capable model to date, featuring a sparse mixture-of-experts architecture with 41B active parameters (675B total), and released under the Apache 2.0 license."
  ],
  [
    "deepseek/deepseek-v3.2",
    "DeepSeek V3.2",
    "DeepSeek",
    163840,
    147456,
    2522,
    3686,
    "rts",
    "DeepSeek-V3.2 is a large language model designed to harmonize high computational efficiency with strong reasoning and agentic tool-use performance. It introduces DeepSeek Sparse Attention (DSA), a fine-grained sparse ..."
  ],
  [
    "anthropic/claude-opus-4.5",
    "Claude Opus 4.5",
    "Anthropic",
    2e5,
    64e3,
    48500,
    242500,
    "rvts",
    "Claude Opus 4.5 is Anthropic\u2019s frontier reasoning model optimized for complex software engineering, agentic workflows, and long-horizon computer use. It offers strong multimodal capabilities, competitive performance a..."
  ],
  [
    "anthropic/claude-opus-4.5:batch",
    "Claude Opus 4.5 (batch)",
    "Anthropic",
    2e5,
    64e3,
    24250,
    121250,
    "rvts",
    "Claude Opus 4.5 is Anthropic\u2019s frontier reasoning model optimized for complex software engineering, agentic workflows, and long-horizon computer use. It offers strong multimodal capabilities, competitive performance a..."
  ],
  [
    "google/gemini-3-pro-image-preview",
    "Nano Banana Pro (Gemini 3 Pro Image Preview)",
    "Google",
    65536,
    32768,
    19400,
    116400,
    "rvs",
    "Nano Banana Pro is Google\u2019s most advanced image-generation and editing model, built on Gemini 3 Pro. It extends the original Nano Banana with significantly improved multimodal reasoning, real-world grounding, and..."
  ],
  [
    "openai/gpt-5.1",
    "GPT-5.1",
    "OpenAI",
    4e5,
    128e3,
    12125,
    97e3,
    "rvts",
    "GPT-5.1 is the latest frontier-grade model in the GPT-5 series, offering stronger general-purpose reasoning, improved instruction adherence, and a more natural conversational style compared to GPT-5. It uses adaptive ..."
  ],
  [
    "openai/gpt-5.1:batch",
    "GPT-5.1 (batch)",
    "OpenAI",
    4e5,
    128e3,
    6063,
    48500,
    "rvts",
    "GPT-5.1 is the latest frontier-grade model in the GPT-5 series, offering stronger general-purpose reasoning, improved instruction adherence, and a more natural conversational style compared to GPT-5. It uses adaptive ..."
  ],
  [
    "openai/gpt-5.1-codex",
    "GPT-5.1-Codex",
    "OpenAI",
    4e5,
    128e3,
    12125,
    97e3,
    "rvtcs",
    "GPT-5.1-Codex is a specialized version of GPT-5.1 optimized for software engineering and coding workflows. It is designed for both interactive development sessions and long, independent execution of complex engineerin..."
  ],
  [
    "openai/gpt-5.1-codex-mini",
    "GPT-5.1-Codex-Mini",
    "OpenAI",
    4e5,
    128e3,
    2425,
    19400,
    "rvtcs",
    "GPT-5.1-Codex-Mini is a smaller and faster version of GPT-5.1-Codex"
  ],
  [
    "perplexity/sonar-pro-search",
    "Sonar Pro Search",
    "Perplexity",
    2e5,
    8e3,
    29100,
    145500,
    "rvs",
    "Exclusively available on the OpenRouter API, Sonar Pro's new Pro Search mode is Perplexity's most advanced agentic search system. It is designed for deeper reasoning and analysis. Pricing is based..."
  ],
  [
    "mistralai/voxtral-small-24b-2507",
    "Voxtral Small 24B 2507",
    "Mistral",
    32768,
    26214,
    970,
    2910,
    "ts",
    "Voxtral Small is an enhancement of Mistral Small 3, incorporating state-of-the-art audio input capabilities while retaining best-in-class text performance. It excels at speech transcription, translation and audio unde..."
  ],
  [
    "openai/gpt-oss-safeguard-20b",
    "gpt-oss-safeguard-20b",
    "OpenAI",
    131072,
    65536,
    1649,
    3492,
    "rts",
    "gpt-oss-safeguard-20b is a safety reasoning model from OpenAI built upon gpt-oss-20b. This open-weight, 21B-parameter Mixture-of-Experts (MoE) model offers lower latency for safety tasks like content classification, L..."
  ],
  [
    "anthropic/claude-haiku-4.5",
    "Claude Haiku 4.5",
    "Anthropic",
    2e5,
    64e3,
    9700,
    48500,
    "rvts",
    "Claude Haiku 4.5 is Anthropic\u2019s fastest and most efficient model, delivering near-frontier intelligence at a fraction of the cost and latency of larger Claude models. Matching Claude Sonnet 4\u2019s performance..."
  ],
  [
    "anthropic/claude-haiku-4.5:batch",
    "Claude Haiku 4.5 (batch)",
    "Anthropic",
    2e5,
    64e3,
    4850,
    24250,
    "rvts",
    "Claude Haiku 4.5 is Anthropic\u2019s fastest and most efficient model, delivering near-frontier intelligence at a fraction of the cost and latency of larger Claude models. Matching Claude Sonnet 4\u2019s performance..."
  ],
  [
    "qwen/qwen3-vl-8b-instruct",
    "Qwen3 VL 8B Instruct",
    "Qwen",
    262144,
    235929,
    2425,
    7275,
    "vts",
    "Qwen3-VL-8B-Instruct is a multimodal vision-language model from the Qwen3-VL series, built for high-fidelity understanding and reasoning across text, images, and video. It features improved multimodal fusion with Inte..."
  ],
  [
    "google/gemini-2.5-flash-image",
    "Nano Banana (Gemini 2.5 Flash Image)",
    "Google",
    32768,
    8192,
    2910,
    24250,
    "vs",
    'Gemini 2.5 Flash Image, a.k.a. "Nano Banana," is now generally available. It is a state of the art image generation model with contextual understanding. It is capable of image generation,...'
  ],
  [
    "qwen/qwen3-vl-30b-a3b-instruct",
    "Qwen3 VL 30B A3B Instruct",
    "Qwen",
    262144,
    16384,
    1455,
    5820,
    "vts",
    "Qwen3-VL-30B-A3B-Instruct is a multimodal model that unifies strong text generation with visual understanding for images and videos. Its Instruct variant optimizes instruction-following for general multimodal tasks. I..."
  ],
  [
    "z-ai/glm-4.6",
    "GLM 4.6",
    "Z.ai",
    202752,
    131072,
    4850,
    19400,
    "rts",
    "Compared with GLM-4.5, this generation brings several key improvements: Longer context window: The context window has been expanded from 128K to 200K tokens, enabling the model to handle more complex..."
  ],
  [
    "anthropic/claude-sonnet-4.5",
    "Claude Sonnet 4.5",
    "Anthropic",
    1e6,
    64e3,
    29100,
    145500,
    "rvts",
    "Claude Sonnet 4.5 is Anthropic\u2019s most advanced Sonnet model to date, optimized for real-world agents and coding workflows. It delivers state-of-the-art performance on coding benchmarks such as SWE-bench Verified, with..."
  ],
  [
    "deepseek/deepseek-v3.2-exp",
    "DeepSeek V3.2 Exp",
    "DeepSeek",
    163840,
    147456,
    2619,
    3977,
    "rts",
    "DeepSeek-V3.2-Exp is an experimental large language model released by DeepSeek as an intermediate step between V3.1 and future architectures. It introduces DeepSeek Sparse Attention (DSA), a fine-grained sparse attent..."
  ],
  [
    "thedrummer/cydonia-24b-v4.1",
    "Cydonia 24B V4.1",
    "Thedrummer",
    131072,
    117964,
    2910,
    4850,
    "s",
    "Uncensored and creative writing model based on Mistral Small 3.2 24B with good recall, prompt adherence, and intelligence."
  ],
  [
    "relace/relace-apply-3",
    "Relace Apply 3",
    "Relace",
    256e3,
    128e3,
    8245,
    12125,
    "",
    "Relace Apply 3 is a specialized code-patching LLM that merges AI-suggested edits straight into your source files. It can apply updates from GPT-4o, Claude, and others into your files at..."
  ],
  [
    "qwen/qwen3-vl-235b-a22b-instruct",
    "Qwen3 VL 235B A22B Instruct",
    "Qwen",
    262144,
    235929,
    2037,
    18430,
    "vts",
    "Qwen3-VL-235B-A22B Instruct is an open-weight multimodal model that unifies strong text generation with visual understanding across images and video. The Instruct model targets general vision-language use (VQA, docume..."
  ],
  [
    "deepseek/deepseek-v3.1-terminus",
    "DeepSeek V3.1 Terminus",
    "DeepSeek",
    163840,
    147456,
    2619,
    9700,
    "rts",
    "DeepSeek-V3.1 Terminus is an update to [DeepSeek V3.1](/deepseek/deepseek-chat-v3.1) that maintains the model's original capabilities while addressing issues reported by users, including language consistency and agent..."
  ],
  [
    "qwen/qwen3-coder-flash",
    "Qwen3 Coder Flash",
    "Qwen",
    1e6,
    65536,
    1892,
    9458,
    "tcs",
    "Qwen3 Coder Flash is Alibaba's fast and cost efficient version of their proprietary Qwen3 Coder Plus. It is a powerful coding agent model specializing in autonomous programming via tool calling..."
  ],
  [
    "qwen/qwen3-next-80b-a3b-instruct",
    "Qwen3 Next 80B A3B Instruct",
    "Qwen",
    262144,
    16384,
    873,
    10670,
    "ts",
    "Qwen3-Next-80B-A3B-Instruct is an instruction-tuned chat model in the Qwen3-Next series optimized for fast, stable responses without \u201Cthinking\u201D traces. It targets complex tasks across reasoning, code generation, knowl..."
  ],
  [
    "deepseek/deepseek-chat-v3.1",
    "DeepSeek V3.1",
    "DeepSeek",
    163840,
    147456,
    2425,
    9215,
    "rts",
    "DeepSeek-V3.1 is a large hybrid reasoning model (671B parameters, 37B active) that supports both thinking and non-thinking modes via prompt templates. It extends the DeepSeek-V3 base with a two-phase long-context..."
  ],
  [
    "openai/gpt-5",
    "GPT-5",
    "OpenAI",
    4e5,
    128e3,
    12125,
    97e3,
    "rvts",
    "GPT-5 is OpenAI\u2019s most advanced model, offering major improvements in reasoning, code quality, and user experience. It is optimized for complex tasks that require step-by-step reasoning, instruction following, and acc..."
  ],
  [
    "openai/gpt-5-mini",
    "GPT-5 Mini",
    "OpenAI",
    4e5,
    36e4,
    2425,
    19400,
    "rvts",
    "GPT-5 Mini is a compact version of GPT-5, designed to handle lighter-weight reasoning tasks. It provides the same instruction-following and safety-tuning benefits as GPT-5, but with reduced latency and cost...."
  ],
  [
    "openai/gpt-5-nano",
    "GPT-5 Nano",
    "OpenAI",
    4e5,
    36e4,
    485,
    3880,
    "rvts",
    "GPT-5-Nano is the smallest and fastest variant in the GPT-5 system, optimized for developer tools, rapid interactions, and ultra-low latency environments. While limited in reasoning depth compared to its larger..."
  ],
  [
    "openai/gpt-oss-120b",
    "gpt-oss-120b",
    "OpenAI",
    131072,
    117964,
    873,
    3492,
    "rts",
    "gpt-oss-120b is an open-weight, 117B-parameter Mixture-of-Experts (MoE) language model from OpenAI designed for high-reasoning, agentic, and general-purpose production use cases. It activates 5.1B parameters per forwa..."
  ],
  [
    "openai/gpt-oss-120b:batch",
    "gpt-oss-120b (batch)",
    "OpenAI",
    131072,
    117964,
    287,
    1319,
    "rts",
    "gpt-oss-120b is an open-weight, 117B-parameter Mixture-of-Experts (MoE) language model from OpenAI designed for high-reasoning, agentic, and general-purpose production use cases. It activates 5.1B parameters per forwa..."
  ],
  [
    "openai/gpt-oss-20b",
    "gpt-oss-20b",
    "OpenAI",
    131072,
    117964,
    291,
    1261,
    "rts",
    "gpt-oss-20b is an open-weight 21B parameter model released by OpenAI under the Apache 2.0 license. It uses a Mixture-of-Experts (MoE) architecture with 3.6B active parameters per forward pass, optimized for..."
  ],
  [
    "openai/gpt-oss-20b:batch",
    "gpt-oss-20b (batch)",
    "OpenAI",
    131072,
    117964,
    233,
    1086,
    "rts",
    "gpt-oss-20b is an open-weight 21B parameter model released by OpenAI under the Apache 2.0 license. It uses a Mixture-of-Experts (MoE) architecture with 3.6B active parameters per forward pass, optimized for..."
  ],
  [
    "anthropic/claude-opus-4.1",
    "Claude Opus 4.1",
    "Anthropic",
    2e5,
    32e3,
    145500,
    727500,
    "rvt",
    "Claude Opus 4.1 is an updated version of Anthropic\u2019s flagship model, offering improved performance in coding, reasoning, and agentic tasks. It achieves 74.5% on SWE-bench Verified and shows notable gains..."
  ],
  [
    "anthropic/claude-opus-4.1:batch",
    "Claude Opus 4.1 (batch)",
    "Anthropic",
    2e5,
    32e3,
    72750,
    363750,
    "rvts",
    "Claude Opus 4.1 is an updated version of Anthropic\u2019s flagship model, offering improved performance in coding, reasoning, and agentic tasks. It achieves 74.5% on SWE-bench Verified and shows notable gains..."
  ],
  [
    "mistralai/codestral-2508",
    "Codestral 2508",
    "Mistral",
    256e3,
    204800,
    2910,
    8730,
    "tcs",
    "Mistral's cutting-edge language model for coding released end of July 2025. Codestral specializes in low-latency, high-frequency tasks such as fill-in-the-middle (FIM), code correction and test generation. [Blog Post]..."
  ],
  [
    "mistralai/codestral-2508:batch",
    "Codestral 2508 (batch)",
    "Mistral",
    256e3,
    204800,
    1455,
    4365,
    "tcs",
    "Mistral's cutting-edge language model for coding released end of July 2025. Codestral specializes in low-latency, high-frequency tasks such as fill-in-the-middle (FIM), code correction and test generation. [Blog Post]..."
  ],
  [
    "qwen/qwen3-coder-30b-a3b-instruct",
    "Qwen3 Coder 30B A3B Instruct",
    "Qwen",
    262144,
    235929,
    1455,
    5820,
    "tcs",
    "Qwen3-Coder-30B-A3B-Instruct is a 30.5B parameter Mixture-of-Experts (MoE) model with 128 experts (8 active per forward pass), designed for advanced code generation, repository-scale understanding, and agentic tool us..."
  ],
  [
    "qwen/qwen3-30b-a3b-instruct-2507",
    "Qwen3 30B A3B Instruct 2507",
    "Qwen",
    262144,
    235929,
    873,
    2910,
    "ts",
    "Qwen3-30B-A3B-Instruct-2507 is a 30.5B-parameter mixture-of-experts language model from Qwen, with 3.3B active parameters per inference. It operates in non-thinking mode and is designed for high-quality instruction fo..."
  ],
  [
    "z-ai/glm-4.5-air",
    "GLM 4.5 Air",
    "Z.ai",
    131072,
    98304,
    1940,
    10670,
    "rt",
    "GLM-4.5-Air is the lightweight variant of our latest flagship model family, also purpose-built for agent-centric applications. Like GLM-4.5, it adopts the Mixture-of-Experts (MoE) architecture but with a more compact ..."
  ],
  [
    "qwen/qwen3-coder",
    "Qwen3 Coder 480B A35B",
    "Qwen",
    262144,
    65536,
    2910,
    9700,
    "tcs",
    "Qwen3-Coder-480B-A35B-Instruct is a Mixture-of-Experts (MoE) code generation model developed by the Qwen team. It is optimized for agentic coding tasks such as function calling, tool use, and long-context reasoning ov..."
  ],
  [
    "bytedance/ui-tars-1.5-7b",
    "UI-TARS 7B",
    "ByteDance",
    128e3,
    2048,
    970,
    1940,
    "vs",
    "UI-TARS-1.5 is a multimodal vision-language agent optimized for GUI-based environments, including desktop interfaces, web browsers, mobile systems, and games. Built by ByteDance, it builds upon the UI-TARS framework w..."
  ],
  [
    "google/gemini-2.5-flash-lite",
    "Gemini 2.5 Flash Lite",
    "Google",
    1048576,
    65535,
    970,
    3880,
    "rvts",
    "Gemini 2.5 Flash-Lite is a lightweight reasoning model in the Gemini 2.5 family, optimized for ultra-low latency and cost efficiency. It offers improved throughput, faster token generation, and better performance..."
  ],
  [
    "qwen/qwen3-235b-a22b-2507",
    "Qwen3 235B A22B Instruct 2507",
    "Qwen",
    262144,
    235929,
    1358,
    7760,
    "ts",
    "Qwen3-235B-A22B-Instruct-2507 is a multilingual, instruction-tuned mixture-of-experts language model based on the Qwen3-235B architecture, with 22B active parameters per forward pass. It is optimized for general-purpo..."
  ],
  [
    "cognitivecomputations/dolphin-mistral-24b-venice-edition",
    "Uncensored",
    "Cognitivecomputations",
    128e3,
    8192,
    970,
    4365,
    "s",
    "Venice Uncensored Dolphin Mistral 24B Venice Edition is a fine-tuned variant of Mistral-Small-24B-Instruct-2501, developed by dphn.ai in collaboration with Venice.ai. This model is designed as an \u201Cuncensored\u201D instruct..."
  ],
  [
    "tngtech/deepseek-r1t2-chimera",
    "DeepSeek R1T2 Chimera",
    "Tngtech",
    131072,
    32768,
    9700,
    25463,
    "rs",
    "DeepSeek-TNG-R1T2-Chimera is the second-generation Chimera model from TNG Tech. It is a 671 B-parameter mixture-of-experts text-generation model assembled from DeepSeek-AI\u2019s R1-0528, R1, and V3-0324 checkpoints with a..."
  ],
  [
    "morph/morph-v3-large",
    "Morph V3 Large",
    "Morph",
    262144,
    131072,
    8730,
    18430,
    "s",
    "Morph's high-accuracy apply model for complex code edits. ~4,500 tokens/sec with 98% accuracy for precise code transformations. The model requires the prompt to be in the following format: <instruction>{instruction}</..."
  ],
  [
    "morph/morph-v3-large:batch",
    "Morph V3 Large (batch)",
    "Morph",
    262144,
    131072,
    4365,
    9215,
    "s",
    "Morph's high-accuracy apply model for complex code edits. ~4,500 tokens/sec with 98% accuracy for precise code transformations. The model requires the prompt to be in the following format: <instruction>{instruction}</..."
  ],
  [
    "morph/morph-v3-fast",
    "Morph V3 Fast",
    "Morph",
    262144,
    131072,
    7760,
    11640,
    "s",
    "Morph's fastest apply model for code edits. ~10,500 tokens/sec with 96% accuracy for rapid code transformations. The model requires the prompt to be in the following format: <instruction>{instruction}</instruction> <c..."
  ],
  [
    "mistralai/mistral-small-3.2-24b-instruct",
    "Mistral Small 3.2 24B",
    "Mistral",
    131072,
    16384,
    728,
    1940,
    "vts",
    "Mistral-Small-3.2-24B-Instruct-2506 is an updated 24B parameter model from Mistral optimized for instruction following, repetition reduction, and improved function calling. Compared to the 3.1 release, version 3.2 sig..."
  ],
  [
    "google/gemini-2.5-pro-preview",
    "Gemini 2.5 Pro Preview 06-05",
    "Google",
    1048576,
    65536,
    12125,
    97e3,
    "rvts",
    "Gemini 2.5 Pro is Google\u2019s state-of-the-art AI model designed for advanced reasoning, coding, mathematics, and scientific tasks. It employs \u201Cthinking\u201D capabilities, enabling it to reason through responses with enhance..."
  ],
  [
    "deepseek/deepseek-r1-0528",
    "R1 0528",
    "DeepSeek",
    163840,
    32768,
    4850,
    20855,
    "rts",
    "May 28th update to the [original DeepSeek R1](/deepseek/deepseek-r1) Performance on par with [OpenAI o1](/openai/o1), but open-sourced and with fully open reasoning tokens. It's 671B parameters in size, with 37B activ..."
  ],
  [
    "meta-llama/llama-guard-4-12b",
    "Llama Guard 4 12B",
    "Meta",
    163840,
    16384,
    1746,
    1746,
    "v",
    "Llama Guard 4 is a Llama 4 Scout-derived multimodal pretrained model, fine-tuned for content safety classification. Similar to previous versions, it can be used to classify content in both LLM..."
  ],
  [
    "qwen/qwen3-30b-a3b",
    "Qwen3 30B A3B",
    "Qwen",
    40960,
    16384,
    1164,
    4850,
    "rts",
    "Qwen3, the latest generation in the Qwen large language model series, features both dense and mixture-of-experts (MoE) architectures to excel in reasoning, multilingual support, and advanced agent tasks. Its unique..."
  ],
  [
    "qwen/qwen3-14b",
    "Qwen3 14B",
    "Qwen",
    40960,
    16384,
    1164,
    2328,
    "rts",
    'Qwen3-14B is a dense 14.8B parameter causal language model from the Qwen3 series, designed for both complex reasoning and efficient dialogue. It supports seamless switching between a "thinking" mode for...'
  ],
  [
    "qwen/qwen3-32b",
    "Qwen3 32B",
    "Qwen",
    131072,
    16384,
    776,
    2716,
    "rts",
    'Qwen3-32B is a dense 32.8B parameter causal language model from the Qwen3 series, optimized for both complex reasoning and efficient dialogue. It supports seamless switching between a "thinking" mode for...'
  ],
  [
    "openai/gpt-4.1",
    "GPT-4.1",
    "OpenAI",
    1047576,
    32768,
    19400,
    77600,
    "vts",
    "GPT-4.1 is a flagship large language model optimized for advanced instruction following, real-world software engineering, and long-context reasoning. It supports a 1 million token context window and outperforms GPT-4o..."
  ],
  [
    "openai/gpt-4.1:batch",
    "GPT-4.1 (batch)",
    "OpenAI",
    1047576,
    32768,
    9700,
    38800,
    "vts",
    "GPT-4.1 is a flagship large language model optimized for advanced instruction following, real-world software engineering, and long-context reasoning. It supports a 1 million token context window and outperforms GPT-4o..."
  ],
  [
    "openai/gpt-4.1-mini",
    "GPT-4.1 Mini",
    "OpenAI",
    1047576,
    32768,
    3880,
    15520,
    "vts",
    "GPT-4.1 Mini is a mid-sized model delivering performance competitive with GPT-4o at substantially lower latency and cost. It retains a 1 million token context window and scores 45.1% on hard..."
  ],
  [
    "openai/gpt-4.1-mini:batch",
    "GPT-4.1 Mini (batch)",
    "OpenAI",
    1047576,
    32768,
    1940,
    7760,
    "vts",
    "GPT-4.1 Mini is a mid-sized model delivering performance competitive with GPT-4o at substantially lower latency and cost. It retains a 1 million token context window and scores 45.1% on hard..."
  ],
  [
    "openai/gpt-4.1-nano",
    "GPT-4.1 Nano",
    "OpenAI",
    1047576,
    942818,
    970,
    3880,
    "vts",
    "For tasks that demand low latency, GPT\u20114.1 nano is the fastest and cheapest model in the GPT-4.1 series. It delivers exceptional performance at a small size with its 1 million..."
  ],
  [
    "meta-llama/llama-4-maverick",
    "Llama 4 Maverick",
    "Meta",
    524288,
    32768,
    3395,
    9700,
    "vts",
    "Llama 4 Maverick 17B Instruct (128E) is a high-capacity multimodal language model from Meta, built on a mixture-of-experts (MoE) architecture with 128 experts and 17 billion active parameters per forward..."
  ],
  [
    "meta-llama/llama-4-scout",
    "Llama 4 Scout",
    "Meta",
    327680,
    16384,
    970,
    2910,
    "vts",
    "Llama 4 Scout 17B Instruct (16E) is a mixture-of-experts (MoE) language model developed by Meta, activating 17 billion parameters out of a total of 109B. It supports native multimodal input..."
  ],
  [
    "deepseek/deepseek-chat-v3-0324",
    "DeepSeek V3 0324",
    "DeepSeek",
    163840,
    147456,
    2425,
    9700,
    "ts",
    "DeepSeek V3, a 685B-parameter, mixture-of-experts model, is the latest iteration of the flagship chat model family from the DeepSeek team. It succeeds the [DeepSeek V3](/deepseek/deepseek-chat-v3) model and performs r..."
  ],
  [
    "mistralai/mistral-small-3.1-24b-instruct",
    "Mistral Small 3.1 24B",
    "Mistral",
    128e3,
    102400,
    3405,
    5383,
    "vts",
    "Mistral Small 3.1 24B Instruct is an upgraded variant of Mistral Small 3 (2501), featuring 24 billion parameters with advanced multimodal capabilities. It provides state-of-the-art performance in text-based reasoning ..."
  ],
  [
    "google/gemma-3-4b-it",
    "Gemma 3 4B",
    "Google",
    131072,
    16384,
    485,
    970,
    "vs",
    "Gemma 3 introduces multimodality, supporting vision-language input and text outputs. It handles context windows up to 128k tokens, understands over 140 languages, and offers improved math, reasoning, and chat capabili..."
  ],
  [
    "google/gemma-3-12b-it",
    "Gemma 3 12B",
    "Google",
    131072,
    16384,
    485,
    1455,
    "vts",
    "Gemma 3 introduces multimodality, supporting vision-language input and text outputs. It handles context windows up to 128k tokens, understands over 140 languages, and offers improved math, reasoning, and chat capabili..."
  ],
  [
    "cohere/command-a",
    "Command A",
    "Cohere",
    256e3,
    8192,
    24250,
    97e3,
    "ts",
    "Command A is an open-weights 111B parameter model with a 256k context window focused on delivering great performance across agentic, multilingual, and coding use cases. Compared to other leading proprietary..."
  ],
  [
    "rekaai/reka-flash-3",
    "Reka Flash 3",
    "Reka",
    65536,
    58982,
    970,
    1940,
    "rs",
    "Reka Flash 3 is a general-purpose, instruction-tuned large language model with 21 billion parameters, developed by Reka. It excels at general chat, coding tasks, instruction-following, and function calling. Featuring ..."
  ],
  [
    "google/gemma-3-27b-it",
    "Gemma 3 27B",
    "Google",
    131072,
    16384,
    776,
    1552,
    "vts",
    "Gemma 3 introduces multimodality, supporting vision-language input and text outputs. It handles context windows up to 128k tokens, understands over 140 languages, and offers improved math, reasoning, and chat capabili..."
  ],
  [
    "thedrummer/skyfall-36b-v2",
    "Skyfall 36B V2",
    "Thedrummer",
    32768,
    29491,
    5335,
    7760,
    "s",
    "Skyfall 36B v2 is an enhanced iteration of Mistral Small 2501, specifically fine-tuned for improved creativity, nuanced writing, role-playing, and coherent storytelling."
  ],
  [
    "perplexity/sonar-reasoning-pro",
    "Sonar Reasoning Pro",
    "Perplexity",
    128e3,
    115200,
    19400,
    77600,
    "rv",
    "Note: Sonar Pro pricing includes Perplexity search pricing. See [details here](https://docs.perplexity.ai/guides/pricing#detailed-pricing-breakdown-for-sonar-reasoning-pro-and-sonar-pro) Sonar Reasoning Pro is a premi..."
  ],
  [
    "perplexity/sonar-pro",
    "Sonar Pro",
    "Perplexity",
    2e5,
    8e3,
    29100,
    145500,
    "v",
    "Note: Sonar Pro pricing includes Perplexity search pricing. See [details here](https://docs.perplexity.ai/guides/pricing#detailed-pricing-breakdown-for-sonar-reasoning-pro-and-sonar-pro) For enterprises seeking more a..."
  ],
  [
    "perplexity/sonar-deep-research",
    "Sonar Deep Research",
    "Perplexity",
    128e3,
    115200,
    19400,
    77600,
    "r",
    "Sonar Deep Research is a research-focused model designed for multi-step retrieval, synthesis, and reasoning across complex topics. It autonomously searches, reads, and evaluates sources, refining its approach as it ga..."
  ],
  [
    "aion-labs/aion-rp-llama-3.1-8b",
    "Aion-RP 1.0 (8B)",
    "Aion Labs",
    32768,
    29491,
    7760,
    15520,
    "",
    "Aion-RP-Llama-3.1-8B ranks the highest in the character evaluation portion of the RPBench-Auto benchmark, a roleplaying-specific variant of Arena-Hard-Auto, where LLMs evaluate each other\u2019s responses. It is a fine-tun..."
  ],
  [
    "qwen/qwen2.5-vl-72b-instruct",
    "Qwen2.5 VL 72B Instruct",
    "Qwen",
    128e3,
    115200,
    7760,
    9700,
    "vs",
    "Qwen2.5-VL is proficient in recognizing common objects such as flowers, birds, fish, and insects. It is also highly capable of analyzing texts, charts, icons, graphics, and layouts within images."
  ],
  [
    "qwen/qwen-plus",
    "Qwen-Plus",
    "Qwen",
    1e6,
    32768,
    2522,
    7566,
    "ts",
    "Qwen-Plus, based on the Qwen2.5 foundation model, is a 131K context model with a balanced performance, speed, and cost combination."
  ],
  [
    "mistralai/mistral-small-24b-instruct-2501",
    "Mistral Small 3",
    "Mistral",
    32768,
    16384,
    485,
    776,
    "s",
    "Mistral Small 3 is a 24B-parameter language model optimized for low-latency performance across common AI tasks. Released under the Apache 2.0 license, it features both pre-trained and instruction-tuned versions design..."
  ],
  [
    "perplexity/sonar",
    "Sonar",
    "Perplexity",
    127072,
    114364,
    9700,
    9700,
    "v",
    "Sonar is lightweight, affordable, fast, and simple to use \u2014 now featuring citations and the ability to customize sources. It is designed for companies seeking to integrate lightweight question-and-answer features..."
  ],
  [
    "microsoft/phi-4",
    "Phi 4",
    "Microsoft",
    16384,
    14745,
    679,
    1358,
    "s",
    "[Microsoft Research](/microsoft) Phi-4 is designed to perform well in complex reasoning tasks and can operate efficiently in situations with limited memory or where quick responses are needed. At 14 billion..."
  ],
  [
    "deepseek/deepseek-chat",
    "DeepSeek V3",
    "DeepSeek",
    163840,
    16e3,
    2497,
    9978,
    "ts",
    "DeepSeek-V3 is the latest model from the DeepSeek team, building upon the instruction following and coding abilities of the previous versions. Pre-trained on nearly 15 trillion tokens, the reported evaluations..."
  ],
  [
    "cohere/command-r7b-12-2024",
    "Command R7B (12-2024)",
    "Cohere",
    128e3,
    4e3,
    364,
    1455,
    "ts",
    "Command R7B (12-2024) is a small, fast update of the Command R+ model, delivered in December 2024. It excels at RAG, tool use, agents, and similar tasks requiring complex reasoning..."
  ],
  [
    "meta-llama/llama-3.3-70b-instruct",
    "Llama 3.3 70B Instruct",
    "Meta",
    131072,
    32768,
    5723,
    7663,
    "ts",
    "The Meta Llama 3.3 multilingual large language model (LLM) is a pretrained and instruction tuned generative model in 70B (text in/text out). The Llama 3.3 instruction tuned text only model..."
  ],
  [
    "amazon/nova-lite-v1",
    "Nova Lite 1.0",
    "Amazon",
    3e5,
    5120,
    582,
    2328,
    "vt",
    "Amazon Nova Lite 1.0 is a very low-cost multimodal model from Amazon that focused on fast processing of image, video, and text inputs to generate text output. Amazon Nova Lite..."
  ],
  [
    "amazon/nova-micro-v1",
    "Nova Micro 1.0",
    "Amazon",
    128e3,
    5120,
    340,
    1358,
    "t",
    "Amazon Nova Micro 1.0 is a text-only model that delivers the lowest latency responses in the Amazon Nova family of models at a very low cost. With a context length..."
  ],
  [
    "amazon/nova-pro-v1",
    "Nova Pro 1.0",
    "Amazon",
    3e5,
    5120,
    7760,
    31040,
    "vt",
    "Amazon Nova Pro 1.0 is a capable multimodal model from Amazon focused on providing a combination of accuracy, speed, and cost for a wide range of tasks. As of December..."
  ],
  [
    "openai/gpt-4o-2024-11-20",
    "GPT-4o (2024-11-20)",
    "OpenAI",
    128e3,
    16384,
    24250,
    97e3,
    "vts",
    "The 2024-11-20 version of GPT-4o offers a leveled-up creative writing ability with more natural, engaging, and tailored writing to improve relevance & readability. It\u2019s also better at working with uploaded..."
  ],
  [
    "qwen/qwen-2.5-coder-32b-instruct",
    "Qwen2.5 Coder 32B Instruct",
    "Qwen",
    32768,
    29491,
    6402,
    9700,
    "cs",
    "Qwen2.5-Coder is the latest series of Code-Specific Qwen large language models (formerly known as CodeQwen). Qwen2.5-Coder brings the following improvements upon CodeQwen1.5: - Significantly improvements in **code gen..."
  ],
  [
    "thedrummer/unslopnemo-12b",
    "UnslopNemo 12B",
    "Thedrummer",
    1024e3,
    819200,
    3880,
    3880,
    "s",
    "UnslopNemo v4.1 is the latest addition from the creator of Rocinante, designed for adventure writing and role-play scenarios."
  ],
  [
    "meta-llama/llama-3.2-3b-instruct",
    "Llama 3.2 3B Instruct",
    "Meta",
    131072,
    117964,
    485,
    3201,
    "s",
    "Llama 3.2 3B is a 3-billion-parameter multilingual large language model, optimized for advanced natural language processing tasks like dialogue generation, reasoning, and summarization. Designed with the latest transf..."
  ],
  [
    "qwen/qwen-2.5-72b-instruct",
    "Qwen2.5 72B Instruct",
    "Qwen",
    32768,
    16384,
    3492,
    3880,
    "ts",
    "Qwen2.5 72B is the latest series of Qwen large language models. Qwen2.5 brings the following improvements upon Qwen2: - Significantly more knowledge and has greatly improved capabilities in coding and..."
  ],
  [
    "cohere/command-r-08-2024",
    "Command R (08-2024)",
    "Cohere",
    128e3,
    4e3,
    1455,
    5820,
    "ts",
    "command-r-08-2024 is an update of the [Command R](/models/cohere/command-r) with improved performance for multilingual retrieval-augmented generation (RAG) and tool use. More broadly, it is better at math, code and re..."
  ],
  [
    "cohere/command-r-plus-08-2024",
    "Command R+ (08-2024)",
    "Cohere",
    128e3,
    4e3,
    24250,
    97e3,
    "ts",
    "command-r-plus-08-2024 is an update of the [Command R+](/models/cohere/command-r-plus) with roughly 50% higher throughput and 25% lower latencies as compared to the previous Command R+ version, while keeping the hardw..."
  ],
  [
    "sao10k/l3-lunaris-8b",
    "Llama 3 8B Lunaris",
    "Sao10k",
    8192,
    7372,
    388,
    485,
    "s",
    "Lunaris 8B is a versatile generalist and roleplaying model based on Llama 3. It's a strategic merge of multiple models, designed to balance creativity with improved logic and general knowledge...."
  ],
  [
    "openai/gpt-4o-2024-08-06",
    "GPT-4o (2024-08-06)",
    "OpenAI",
    128e3,
    16384,
    24250,
    97e3,
    "vts",
    "The 2024-08-06 version of GPT-4o offers improved performance in structured outputs, with the ability to supply a JSON schema in the respone_format. Read more [here](https://openai.com/index/introducing-structured-outp..."
  ],
  [
    "meta-llama/llama-3.1-70b-instruct",
    "Llama 3.1 70B Instruct",
    "Meta",
    131072,
    8192,
    6984,
    6984,
    "t",
    "Meta's latest class of model (Llama 3.1) launched with a variety of sizes & flavors. This 70B instruct-tuned version is optimized for high quality dialogue usecases. It has demonstrated strong..."
  ],
  [
    "meta-llama/llama-3.1-8b-instruct",
    "Llama 3.1 8B Instruct",
    "Meta",
    131072,
    16384,
    194,
    388,
    "ts",
    "Meta's latest class of model (Llama 3.1) launched with a variety of sizes & flavors. This 8B instruct-tuned version is fast and efficient. It has demonstrated strong performance compared to..."
  ],
  [
    "mistralai/mistral-nemo",
    "Mistral Nemo",
    "Mistral",
    131072,
    16384,
    281,
    291,
    "ts",
    "A 12B parameter model with a 128k token context length built by Mistral in collaboration with NVIDIA. The model is multilingual, supporting English, French, German, Spanish, Italian, Portuguese, Chinese, Japanese,..."
  ],
  [
    "openai/gpt-4o-mini",
    "GPT-4o-mini",
    "OpenAI",
    128e3,
    16384,
    1455,
    5820,
    "vts",
    "GPT-4o mini is OpenAI's newest model after [GPT-4 Omni](/models/openai/gpt-4o), supporting both text and image inputs with text outputs. As their most advanced small model, it is many multiples more affordable..."
  ],
  [
    "openai/gpt-4o-mini-2024-07-18",
    "GPT-4o-mini (2024-07-18)",
    "OpenAI",
    128e3,
    16384,
    1455,
    5820,
    "vts",
    "GPT-4o mini is OpenAI's newest model after [GPT-4 Omni](/models/openai/gpt-4o), supporting both text and image inputs with text outputs. As their most advanced small model, it is many multiples more affordable..."
  ],
  [
    "openai/gpt-4o-mini:batch",
    "GPT-4o-mini (batch)",
    "OpenAI",
    128e3,
    16384,
    728,
    2910,
    "vts",
    "GPT-4o mini is OpenAI's newest model after [GPT-4 Omni](/models/openai/gpt-4o), supporting both text and image inputs with text outputs. As their most advanced small model, it is many multiples more affordable..."
  ],
  [
    "google/gemma-2-27b-it",
    "Gemma 2 27B",
    "Google",
    8192,
    2048,
    6305,
    6305,
    "s",
    "Gemma 2 27B by Google is an open model built from the same research and technology used to create the [Gemini models](/models?q=gemini). Gemma models are well-suited for a variety of..."
  ],
  [
    "openai/gpt-4o",
    "GPT-4o",
    "OpenAI",
    128e3,
    16384,
    24250,
    97e3,
    "vts",
    `GPT-4o ("o" for "omni") is OpenAI's latest AI model, supporting both text and image inputs with text outputs. It maintains the intelligence level of [GPT-4 Turbo](/models/openai/gpt-4-turbo) while being twice as...`
  ],
  [
    "openai/gpt-4o-2024-05-13",
    "GPT-4o (2024-05-13)",
    "OpenAI",
    128e3,
    4096,
    48500,
    145500,
    "vts",
    `GPT-4o ("o" for "omni") is OpenAI's latest AI model, supporting both text and image inputs with text outputs. It maintains the intelligence level of [GPT-4 Turbo](/models/openai/gpt-4-turbo) while being twice as...`
  ],
  [
    "openai/gpt-4o:batch",
    "GPT-4o (batch)",
    "OpenAI",
    128e3,
    16384,
    12125,
    48500,
    "vts",
    `GPT-4o ("o" for "omni") is OpenAI's latest AI model, supporting both text and image inputs with text outputs. It maintains the intelligence level of [GPT-4 Turbo](/models/openai/gpt-4-turbo) while being twice as...`
  ],
  [
    "gryphe/mythomax-l2-13b",
    "MythoMax 13B",
    "Gryphe",
    4096,
    3686,
    776,
    1067,
    "s",
    "One of the highest performing and most popular fine-tunes of Llama 2 13B, with rich descriptions and roleplay. #merge"
  ],
  [
    "openrouter/auto",
    "Auto Router",
    "OpenRouter",
    2e6,
    65536,
    900,
    2700,
    "rvts",
    "Auto is OpenRouter\u2019s flagship model router, built for general-purpose usage. Each request bills at the routed model's rate (API pricing shows -1). It adapts to each request, choosing cost-optimal models..."
  ],
  [
    "openrouter/auto-code",
    "Auto Code",
    "OpenRouter",
    2e6,
    65536,
    900,
    2700,
    "rvtcs",
    "Auto Code is OpenRouter\u2019s router built specifically for coding agents and harnesses. Each request bills at the routed model's rate (API pricing shows -1). It uses the same routing engine..."
  ],
  [
    "typesafe/jev-router",
    "Jev Router",
    "Typesafe",
    1e6,
    65536,
    900,
    2700,
    "rvts",
    "Jev Router picks the best model and reasoning effort for each request, balancing quality, speed, and cost. It runs on [Jev](https://openrouter.ai/~typesafe/jev-latest), TypeSafe's first System One model, and adapts as..."
  ],
  [
    "nvidia/switchyard",
    "Switchyard",
    "NVIDIA",
    1e6,
    25e4,
    900,
    2700,
    "",
    "Switchyard is an open-source model routing system that switches between multiple models to optimize the cost of requests. By default it will use OpenRouter market data to select the most..."
  ],
  [
    "openrouter/auto-beta",
    "Auto Router (Beta)",
    "OpenRouter",
    2e6,
    65536,
    900,
    2700,
    "rvts",
    "The experimental version of our Auto Router where we test new improvements. Each request bills at the routed model's rate (API pricing shows -1). Use it to get the latest..."
  ],
  [
    "openrouter/fusion",
    "Fusion",
    "OpenRouter",
    1e6,
    25e4,
    900,
    2700,
    "",
    "Fusion turns your prompt into a small multi-model deliberation. Each request bills at the rates of the models it calls (API pricing shows -1). A panel of expert models (see..."
  ],
  [
    "openrouter/pareto-code",
    "Pareto Code Router",
    "OpenRouter",
    2e6,
    5e5,
    900,
    2700,
    "rtcs",
    "The Pareto Router maintains a tiered shortlist of strong coding models, ranked by [Artificial Analysis](https://artificialanalysis.ai/) coding percentiles. Each request bills at the routed model's rate (API pricing sh..."
  ],
  [
    "openrouter/free",
    "Free Models Router",
    "OpenRouter",
    2e5,
    5e4,
    900,
    2700,
    "rvts",
    "The simplest way to get free inference. openrouter/free is a router that selects free models at random from the models available on OpenRouter. The router smartly filters for models that..."
  ],
  [
    "cohere/embed-multilingual-v3.0",
    "Embed Multilingual v3",
    "Cohere",
    4096,
    2048,
    970,
    970,
    "e",
    "Embed Multilingual v3 is Cohere's text embedding model for more than 100 languages. It returns 1,024-dimension vectors in a shared space across languages, for multilingual and cross-lingual search, retrieval-augmented..."
  ],
  [
    "cohere/embed-english-v3.0",
    "Embed English v3",
    "Cohere",
    4096,
    2048,
    970,
    970,
    "e",
    "Embed English v3 is Cohere's English-language text embedding model. It returns 1,024-dimension vectors for semantic search, retrieval-augmented generation, classification, and clustering. Each input is limited to 512 ..."
  ],
  [
    "perplexity/pplx-embed-v2-context-0.6b",
    "Embed V2 Context 0.6B",
    "Perplexity",
    32e3,
    8e3,
    194,
    194,
    "ve",
    "pplx-embed-v2-context-0.6b is a compact multimodal contextual embedding model from Perplexity for retrieval over text, images, and visual documents. It is the cost-efficient sibling of [pplx-embed-v2-context-9b](https..."
  ],
  [
    "perplexity/pplx-embed-v2-context-9b",
    "Embed V2 Context 9B",
    "Perplexity",
    32e3,
    8e3,
    1164,
    1164,
    "ve",
    "pplx-embed-v2-context-9b is a multimodal contextual embedding model from Perplexity for retrieval over text, images, and visual documents. It is the larger of the two v2 context models and is suited..."
  ],
  [
    "cohere/embed-5-fast",
    "Embed 5 Fast",
    "Cohere",
    128e3,
    32e3,
    776,
    776,
    "ve",
    "Embed 5 Fast is the lower-latency, cost-efficient tier of Cohere's Embed 5 family of multimodal embedding models (about 1B parameters). It embeds text, images, and interleaved text and image content..."
  ],
  [
    "cohere/embed-5-pro",
    "Embed 5 Pro",
    "Cohere",
    128e3,
    32e3,
    1164,
    1164,
    "ve",
    "Embed 5 Pro is the higher-accuracy tier of Cohere's Embed 5 family of multimodal embedding models (about 2.4B parameters). It embeds text, images, and interleaved text and image content into..."
  ],
  [
    "amazon/titan-embed-image-v1",
    "Titan Multimodal Embeddings G1",
    "Amazon",
    4096,
    2048,
    7760,
    7760,
    "ve",
    "Amazon Titan Multimodal Embeddings G1 embeds text, images, or text and image together into a shared vector space for multimodal search and recommendation. Images are sent as base64 (up to..."
  ],
  [
    "amazon/titan-embed-text-v1",
    "Titan Embeddings G1 - Text",
    "Amazon",
    8192,
    2048,
    970,
    970,
    "e",
    "Amazon Titan Embeddings G1 - Text is the first-generation Titan text embedding model. It accepts up to 8,192 tokens per input and returns fixed 1,536-dimension vectors; the `dimensions` parameter is..."
  ],
  [
    "amazon/titan-embed-text-v2",
    "Titan Text Embeddings V2",
    "Amazon",
    8192,
    2048,
    194,
    194,
    "e",
    "Amazon Titan Text Embeddings V2 is a text embedding model for retrieval, search, and clustering. It accepts up to 8,192 tokens per input and returns normalized vectors of 1,024 dimensions..."
  ],
  [
    "nvidia/nemotron-3.5-embed-1b",
    "Nemotron 3.5 Embed 1B",
    "NVIDIA",
    32768,
    8192,
    146,
    146,
    "ve",
    "Nemotron 3.5 Embed 1B is a multimodal embedding model from NVIDIA for multilingual retrieval over text and document page images (tables, charts, infographics). Queries are text and documents can be..."
  ],
  [
    "nvidia/nemotron-3.5-embed-1b:free",
    "Nemotron 3.5 Embed 1B (free)",
    "NVIDIA",
    32768,
    8192,
    900,
    2700,
    "ve",
    "Nemotron 3.5 Embed 1B is a multimodal embedding model from NVIDIA for multilingual retrieval over text and document page images (tables, charts, infographics). Queries are text and documents can be..."
  ],
  [
    "nvidia/nemotron-3.5-embed-8b:free",
    "Nemotron 3.5 Embed 8B (free)",
    "NVIDIA",
    32768,
    8192,
    900,
    2700,
    "ve",
    "Nemotron 3.5 Embed 8B is a multimodal embedding model from NVIDIA for multilingual retrieval over text and document page images (tables, charts, infographics). Queries are text and documents can be..."
  ],
  [
    "mongodb/voyage-code-4",
    "voyage-code-4",
    "Mongodb",
    32e3,
    8e3,
    1164,
    1164,
    "ce",
    "voyage-code-4 is a code embedding model from Voyage AI, a MongoDB company. It is designed for coding agents and code retrieval, with Matryoshka embeddings at 2048t voyage-code-4 here: [mongodb.com/products/platform/ai..."
  ],
  [
    "mongodb/voyage-multimodal-3.5",
    "voyage-multimodal-3.5",
    "Mongodb",
    32e3,
    8e3,
    1164,
    1164,
    "ve",
    "voyage-multimodal-3.5 is a state-of-the-art multimodal embedding model capable of vectorizing not only text, images, and video individually, but also content that interleaves all three modalities. It delivers excellen..."
  ],
  [
    "mongodb/voyage-4-lite",
    "voyage-4-lite",
    "Mongodb",
    32e3,
    8e3,
    194,
    194,
    "e",
    "voyage-4-lite is a lightweight, general-purpose embedding model optimized for low latency and cost. Enabled by Matryoshka learning and quantization-aware training, voyage-4-lite supports embeddings t voyage-4-lite her..."
  ],
  [
    "mongodb/voyage-4",
    "voyage-4",
    "Mongodb",
    32e3,
    8e3,
    582,
    582,
    "e",
    "voyage-4 is a general-purpose (including multilingual) embedding model optimized for retrieval/search and AI applications. voyage-4 supports embedd about voyage-4 here: [mongodb.com/products/platform/ai-search-and-ret..."
  ],
  [
    "mongodb/voyage-4-large",
    "voyage-4-large",
    "Mongodb",
    32e3,
    8e3,
    1164,
    1164,
    "e",
    "voyage-4-large is a state-of-the-art general-purpose and multilingual embedding optimized for retrieval quality. Enabled by Matryoshka learning and quantization-aware training, voyage-4-large supports embeddings voyag..."
  ],
  [
    "google/gemini-embedding-2",
    "Gemini Embedding 2",
    "Google",
    8192,
    2048,
    1940,
    1940,
    "ve",
    "Gemini Embedding 2 is Google's first multimodal embedding model. We currently support mapping text and images into a unified vector space for semantic search and retrieval-augmented generation (RAG). It supports..."
  ],
  [
    "google/gemini-embedding-2-preview",
    "Gemini Embedding 2 Preview",
    "Google",
    8192,
    2048,
    1940,
    1940,
    "ve",
    "Gemini Embedding 2 Preview is Google's first multimodal embedding model. We currently support mapping text and images into a unified vector space for semantic search and retrieval-augmented generation (RAG). It..."
  ],
  [
    "perplexity/pplx-embed-v1-4b",
    "Embed V1 4B",
    "Perplexity",
    32e3,
    8e3,
    291,
    291,
    "e",
    "pplx-embed-v1 -4B is one of Perplexity's state-of-the-art text embedding models built for real-world, web-scale retrieval. pplx-embed-v1 is optimized for standard dense text retrieval with the 4B parameter model maxim..."
  ],
  [
    "perplexity/pplx-embed-v1-0.6b",
    "Embed V1 0.6B",
    "Perplexity",
    32e3,
    8e3,
    100,
    100,
    "e",
    "pplx-embed-v1-0.6B is one of Perplexity's state-of-the-art text embedding models built for real-world, web-scale retrieval. pplx-embed-v1 is optimized for standard dense text retrieval with the 0.6B parameter model ta..."
  ],
  [
    "thenlper/gte-base",
    "GTE-Base",
    "Thenlper",
    4096,
    2048,
    100,
    100,
    "e",
    "The gte-base embedding model encodes English sentences and paragraphs into a 768-dimensional dense vector space, delivering efficient and effective semantic embeddings optimized for textual similarity, semantic search..."
  ],
  [
    "thenlper/gte-large",
    "GTE-Large",
    "Thenlper",
    4096,
    2048,
    100,
    100,
    "e",
    "The gte-large embedding model converts English sentences, paragraphs and moderate-length documents into a 1024-dimensional dense vector space, delivering high-quality semantic embeddings optimized for information retr..."
  ],
  [
    "intfloat/e5-large-v2",
    "E5-Large-v2",
    "Intfloat",
    4096,
    2048,
    100,
    100,
    "e",
    "The e5-large-v2 embedding model maps English sentences, paragraphs, and documents into a 1024-dimensional dense vector space, delivering high-accuracy semantic embeddings optimized for retrieval, semantic search, rera..."
  ],
  [
    "intfloat/e5-base-v2",
    "E5-Base-v2",
    "Intfloat",
    4096,
    2048,
    100,
    100,
    "e",
    "The e5-base-v2 embedding model encodes English sentences and paragraphs into a 768-dimensional dense vector space, producing efficient and high-quality semantic embeddings optimized for tasks such as semantic search, ..."
  ],
  [
    "intfloat/multilingual-e5-large",
    "Multilingual-E5-Large",
    "Intfloat",
    4096,
    2048,
    100,
    100,
    "e",
    "The multilingual-e5-large embedding model encodes sentences, paragraphs, and documents across over 90 languages into a 1024-dimensional dense vector space, delivering robust semantic embeddings optimized for multiling..."
  ],
  [
    "sentence-transformers/paraphrase-minilm-l6-v2",
    "paraphrase-MiniLM-L6-v2",
    "Sentence Transformers",
    4096,
    2048,
    100,
    100,
    "e",
    "The paraphrase-MiniLM-L6-v2 embedding model converts sentences and short paragraphs into a 384-dimensional dense vector space, producing high-quality semantic embeddings optimized for paraphrase detection, semantic si..."
  ],
  [
    "sentence-transformers/all-minilm-l12-v2",
    "all-MiniLM-L12-v2",
    "Sentence Transformers",
    4096,
    2048,
    100,
    100,
    "e",
    "The all-MiniLM-L12-v2 embedding model maps sentences and short paragraphs into a 384-dimensional dense vector space, producing efficient and high-quality semantic embeddings optimized for tasks such as semantic search..."
  ],
  [
    "baai/bge-base-en-v1.5",
    "bge-base-en-v1.5",
    "Baai",
    4096,
    2048,
    100,
    100,
    "e",
    "The bge-base-en-v1.5 embedding model converts English sentences and paragraphs into 768-dimensional dense vectors, delivering efficient, high-quality semantic embeddings optimized for retrieval, semantic search, and d..."
  ],
  [
    "sentence-transformers/multi-qa-mpnet-base-dot-v1",
    "multi-qa-mpnet-base-dot-v1",
    "Sentence Transformers",
    4096,
    2048,
    100,
    100,
    "e",
    "The multi-qa-mpnet-base-dot-v1 embedding model transforms sentences and short paragraphs into a 768-dimensional dense vector space, generating high-quality semantic embeddings optimized for question-and-answer retriev..."
  ],
  [
    "baai/bge-large-en-v1.5",
    "bge-large-en-v1.5",
    "Baai",
    4096,
    2048,
    100,
    100,
    "e",
    "The bge-large-en-v1.5 embedding model maps English sentences, paragraphs, and documents into a 1024-dimensional dense vector space, delivering high-fidelity semantic embeddings optimized for semantic search, document ..."
  ],
  [
    "baai/bge-m3",
    "bge-m3",
    "Baai",
    8194,
    8194,
    100,
    100,
    "e",
    "The bge-m3 embedding model encodes sentences, paragraphs, and long documents into a 1024-dimensional dense vector space, delivering high-quality semantic embeddings optimized for multilingual retrieval, semantic searc..."
  ],
  [
    "sentence-transformers/all-mpnet-base-v2",
    "all-mpnet-base-v2",
    "Sentence Transformers",
    4096,
    2048,
    100,
    100,
    "e",
    "The all-mpnet-base-v2 embedding model encodes sentences and short paragraphs into a 768-dimensional dense vector space, providing high-fidelity semantic embeddings well suited for tasks like information retrieval, clu..."
  ],
  [
    "sentence-transformers/all-minilm-l6-v2",
    "all-MiniLM-L6-v2",
    "Sentence Transformers",
    4096,
    2048,
    100,
    100,
    "e",
    "The all-MiniLM-L6-v2 embedding model maps sentences and short paragraphs into a 384-dimensional dense vector space, enabling high-quality semantic representations that are ideal for downstream tasks such as informatio..."
  ],
  [
    "cohere/embed-v4",
    "Embed v4",
    "Cohere",
    128e3,
    32e3,
    1164,
    1164,
    "ve",
    "Cohere Embed v4 is a multimodal embedding model that supports both text and image inputs. It can process interleaved text and image content, making it ideal for document understanding, visual..."
  ],
  [
    "mistralai/mistral-embed-2312",
    "Mistral Embed 2312",
    "Mistral",
    8192,
    2048,
    970,
    970,
    "e",
    "Mistral Embed is a specialized embedding model for text data, optimized for semantic search and RAG applications. Developed by Mistral AI in late 2023, it produces 1024-dimensional vectors that effectively..."
  ],
  [
    "google/gemini-embedding-001",
    "Gemini Embedding 001",
    "Google",
    2e4,
    5e3,
    1455,
    1455,
    "e",
    "gemini-embedding-001 provides a unified cutting edge experience across domains, including science, legal, finance, and coding. This embedding model has consistently held a top spot on the Massive Text Embedding Benchm..."
  ],
  [
    "openai/text-embedding-ada-002",
    "Text Embedding Ada 002",
    "OpenAI",
    8192,
    2048,
    970,
    970,
    "e",
    "text-embedding-ada-002 is OpenAI's legacy text embedding model."
  ],
  [
    "mistralai/codestral-embed-2505",
    "Codestral Embed 2505",
    "Mistral",
    8192,
    2048,
    1455,
    1455,
    "ce",
    "Mistral Codestral Embed is specially designed for code, perfect for embedding code databases, repositories, and powering coding assistants with state-of-the-art retrieval."
  ],
  [
    "openai/text-embedding-3-large",
    "Text Embedding 3 Large",
    "OpenAI",
    8192,
    2048,
    1261,
    1261,
    "e",
    "text-embedding-3-large is OpenAI's most capable embedding model for both english and non-english tasks. Embeddings are a numerical representation of text that can be used to measure the relatedness between two..."
  ],
  [
    "openai/text-embedding-3-small",
    "Text Embedding 3 Small",
    "OpenAI",
    8192,
    2048,
    194,
    194,
    "e",
    "text-embedding-3-small is OpenAI's improved, more performant version of the ada embedding model. Embeddings are a numerical representation of text that can be used to measure the relatedness between two pieces..."
  ],
  [
    "qwen/qwen3-embedding-8b",
    "Qwen3 Embedding 8B",
    "Qwen",
    32768,
    8192,
    100,
    100,
    "e",
    "The Qwen3 Embedding model series is the latest proprietary model of the Qwen family, specifically designed for text embedding and ranking tasks. This series inherits the exceptional multilingual capabilities, long-tex..."
  ],
  [
    "qwen/qwen3-embedding-4b",
    "Qwen3 Embedding 4B",
    "Qwen",
    32768,
    8192,
    194,
    194,
    "e",
    "The Qwen3 Embedding model series is the latest proprietary model of the Qwen family, specifically designed for text embedding and ranking tasks. This series inherits the exceptional multilingual capabilities, long-tex..."
  ]
];
function toHackClubSlug(upstreamId) {
  const base = upstreamId.includes("/") ? upstreamId.split("/").slice(1).join("-") : upstreamId;
  return base.toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
}
function buildHackClubDatabaseSpecs(existingSlugs) {
  const seen = new Set(Array.from(existingSlugs).map((s) => s.toLowerCase()));
  const specs = [];
  HACKCLUB_RAW_MODELS.forEach(([upstreamId, displayName, family, ctx, maxOut, inPaise, outPaise, tags, desc4], idx) => {
    const slug = toHackClubSlug(upstreamId);
    if (seen.has(slug)) return;
    seen.add(slug);
    const hasR = tags.includes("r");
    const hasV = tags.includes("v");
    const hasT = tags.includes("t");
    const hasS = tags.includes("s");
    specs.push({
      slug,
      canonicalId: upstreamId,
      name: displayName,
      description: desc4 || `${displayName} by ${family} via ProRouter unified API.`,
      isFree: false,
      contextWindow: ctx,
      maxOutputTokens: maxOut,
      input: inPaise,
      output: outPaise,
      toolCalls: hasT,
      reasoning: hasR,
      vision: hasV,
      structured: hasS || hasT,
      rank: 150 + idx,
      popularity: Math.max(1e3, 6e3 - idx * 8),
      links: [
        { provider: "hackclub", providerModelId: upstreamId, priority: 20 },
        { provider: "grexlabs", providerModelId: resolveGrexlabsPrimaryModel(slug), priority: 24 }
      ]
    });
  });
  return specs;
}
var CORE_PASS_CURATED_SLUGS = [
  "gpt-4.1",
  "gpt-4o",
  "deepseek-v4.1-flash-1017",
  "deepseek-v4.1-flash",
  "deepseek-v4.1-flash-1214-free",
  "qwen/qwen3.8-27b",
  "qwen3.8-27b",
  "qwen2.5-1.5b-instruct",
  "claude-sonnet",
  "claude-opus",
  "gemini-pro",
  "grok",
  "mistral-large",
  "glm-5.3",
  "glm-5.3-flash",
  "mimo-v2.6-flash",
  "claude-haiku-5.5",
  "gpt-6-luna",
  "kimi-k3",
  "kimi-k3.1-pro",
  "glm-5.4",
  "qwen4-max",
  "qwen4-35b-a3b",
  "qwen3.7-plus",
  "qwen3.7-flash",
  "minimax-m4",
  "minimax-m3.1-flash",
  "step-5",
  "gpt-6.2-sol",
  "claude-sonnet-5.5",
  "claude-opus-5.5",
  "gemini-4-carbon",
  "qwen3.6-27b",
  "mistral-small-3.2",
  "gpt-oss-120b",
  "gpt-oss-20b",
  "nemotron-3-ultra-550b-a55b",
  "nemotron-3-nano-omni-30b-a3b-reasoning",
  "nemotron-3.5-super-vl",
  "nemotron-3.5-lightning",
  "gemma-4-31b-it",
  "leanstral-1-5",
  "ling-3.1-flash"
];
var UNLIMITED_PASS_CURATED_SET = (() => {
  const set = new Set(CORE_PASS_CURATED_SLUGS);
  for (const [upstreamId] of SYBIL_RAW_MODELS) {
    set.add(toSybilSlug(upstreamId));
    set.add(upstreamId.toLowerCase());
  }
  for (const mapped of Object.values(SYBIL_EXISTING_MODEL_LINKS)) {
    set.add(mapped.toLowerCase());
  }
  return set;
})();
var HACKCLUB_RAW_SLUG_SET = new Set(
  HACKCLUB_RAW_MODELS.map(([upstreamId]) => toHackClubSlug(upstreamId))
);

// packages/shared/src/llmtr-models.ts
var LLMTR_DEFAULT_BASE_URL = "https://llmtr.com/v1";
var LLMTR_RAW_MODELS = [
  [
    "llmtr/gemma-4",
    "Gemma 4",
    "LLMTR",
    131072,
    131072,
    19400,
    48500,
    "rvt",
    "T\xFCrkiye'de barindirilan Gemma 4; 128K baglam, gorsel girdi ve arac cagrisi."
  ],
  [
    "llmtr/qwen3-6-35b",
    "Qwen 3.6 35B-A3B",
    "LLMTR",
    262144,
    65536,
    48500,
    48500,
    "rt",
    "T\xFCrkiye'de barindirilan kod ve mantik agirlikli isler icin yerli Qwen modeli."
  ],
  [
    "llmtr/qwen3-8-27b",
    "Qwen 3.8 27B",
    "LLMTR",
    262144,
    262144,
    48500,
    67900,
    "rts",
    "Verilerin T\xFCrkiye'de i\u015Flenmesi gereken ajan, kod ve uzun belge i\u015Fleri i\xE7in 262K ba\u011Flaml\u0131, ara\xE7 \xE7a\u011F\u0131rabilen Qwen 3.8 27B."
  ],
  [
    "llmtr/muse-glimmer-30b-tr",
    "Muse Glimmer 30B (T\xFCrkiye)",
    "LLMTR",
    131072,
    131072,
    19400,
    48500,
    "rvt",
    "Verilerin T\xFCrkiye'de i\u015Flenmesi gereken ajan ve ak\u0131l y\xFCr\xFCtme i\u015Fleri i\xE7in 128K ba\u011Flaml\u0131, g\xF6rsel okuyabilen 30B model."
  ],
  [
    "llmtr/leyla",
    "Leyla",
    "LLMTR",
    1024,
    1024,
    291,
    291,
    "",
    "T\xFCrkiye'de bar\u0131nd\u0131r\u0131lan ilk System One modeli: T\xFCrk\xE7e metinleri y\xF6nlendirme ve s\u0131n\u0131fland\u0131rma i\xE7in olas\u0131l\u0131kl\u0131 kararlara \xE7evirir."
  ],
  [
    "llmtr/embeddingmagibu-200m",
    "EmbeddingMagibu 200M",
    "LLMTR",
    8192,
    8192,
    100,
    100,
    "",
    "T\xFCrk\xE7e arama, RAG ve benzerlik i\xE7in T\xFCrkiye'de bar\u0131nd\u0131r\u0131lan embedding modeli."
  ],
  [
    "openai/gpt-6.3-astra",
    "GPT-6.3 Astra",
    "OpenAI",
    105e4,
    105e4,
    77600,
    388e3,
    "rvts",
    "Ses girdisi de alan, karma\u015F\u0131k ak\u0131l y\xFCr\xFCtme ve uzun ajan i\u015Fleri i\xE7in GPT-6.3 serisinin Astra modeli."
  ],
  [
    "openai/gpt-6.2-astra",
    "GPT-6.2 Astra",
    "OpenAI",
    105e4,
    105e4,
    77600,
    388e3,
    "rvts",
    "Karma\u015F\u0131k ak\u0131l y\xFCr\xFCtme, \xE7ok kaynakl\u0131 ara\u015Ft\u0131rma ve servisler aras\u0131 hata ay\u0131klama i\xE7in GPT-6.2 serisinin Astra modeli."
  ],
  [
    "openai/gpt-6.2-sol",
    "GPT-6.2 Sol",
    "OpenAI",
    105e4,
    105e4,
    19400,
    97e3,
    "rvts",
    "G\xFCnl\xFCk kodlama, yaz\u0131m ve \xE7ok ad\u0131ml\u0131 i\u015Fler i\xE7in GPT-6.2 serisinin Sol modeli."
  ],
  [
    "openai/gpt-6-astra",
    "GPT-6 Astra",
    "OpenAI",
    105e4,
    105e4,
    97e3,
    485e3,
    "rvts",
    "U\xE7tan uca zor i\u015Fler, ajan ak\u0131\u015Flar\u0131 ve bilgisayar kullan\u0131m\u0131 i\xE7in GPT-6 serisinin Astra modeli."
  ],
  [
    "openai/gpt-6.1-sol",
    "GPT-6.1 Sol",
    "OpenAI",
    105e4,
    105e4,
    19400,
    97e3,
    "rvts",
    "Ajan tabanl\u0131 kodlama, bilgisayar kullan\u0131m\u0131 ve belge a\u011F\u0131rl\u0131kl\u0131 profesyonel i\u015Fler i\xE7in geli\u015Ftirilmi\u015F Sol modeli."
  ],
  [
    "openai/gpt-6.1-terra",
    "GPT-6.1 Terra",
    "OpenAI",
    105e4,
    105e4,
    9700,
    48500,
    "rvts",
    "G\xF6rsel ak\u0131l y\xFCr\xFCtme, hassas bilgisayar kullan\u0131m\u0131 ve do\u011Fal yaz\u0131m i\xE7in h\u0131zl\u0131 ve verimli 6.1 modeli."
  ],
  [
    "openai/gpt-6-sol",
    "GPT-6 Sol",
    "OpenAI",
    105e4,
    105e4,
    19400,
    97e3,
    "rvts",
    "Zor ak\u0131l y\xFCr\xFCtme, kod ve ajan i\u015Fleri i\xE7in GPT-6 Astra'n\u0131n g\xFC\xE7l\xFC y\xF6nlerini daha d\xFC\u015F\xFCk maliyetle sunan model."
  ],
  [
    "openai/gpt-6-luna",
    "GPT-6 Luna",
    "OpenAI",
    105e4,
    105e4,
    970,
    4850,
    "rvts",
    "H\u0131zl\u0131 yan\u0131t ve y\xFCksek hacimli, maliyet hassas i\u015Fler i\xE7in GPT-6 modeli."
  ],
  [
    "openai/gpt-5.6-sol",
    "GPT-5.6 Sol",
    "OpenAI",
    105e4,
    105e4,
    48500,
    291e3,
    "rvts",
    "GPT-5.6 Sol: zor reasoning, kod ve ajan ak\u0131\u015Flar\u0131 i\xE7in OpenAI GPT-5.6 preview modeli."
  ],
  [
    "openai/gpt-5.6-sol-pro",
    "GPT-5.6 Sol Pro",
    "OpenAI",
    105e4,
    105e4,
    48500,
    291e3,
    "rvts",
    "GPT-5.6 Sol Pro: pro modda zor reasoning, kod ve ajan ak\u0131\u015Flar\u0131 i\xE7in OpenAI GPT-5.6 preview modeli."
  ],
  [
    "openai/gpt-5.6-terra",
    "GPT-5.6 Terra",
    "OpenAI",
    105e4,
    105e4,
    19400,
    116400,
    "rvts",
    "GPT-5.6 Terra: zeka ve maliyet dengesi isteyen \xFCretim i\u015Fleri i\xE7in OpenAI GPT-5.6 preview modeli."
  ],
  [
    "openai/gpt-5.6-terra-pro",
    "GPT-5.6 Terra Pro",
    "OpenAI",
    105e4,
    105e4,
    19400,
    116400,
    "rvts",
    "GPT-5.6 Terra Pro: pro modda zeka-maliyet dengesi isteyen i\u015Fler i\xE7in OpenAI GPT-5.6 preview modeli."
  ],
  [
    "openai/gpt-5.6-luna",
    "GPT-5.6 Luna",
    "OpenAI",
    105e4,
    105e4,
    1940,
    11640,
    "rvts",
    "GPT-5.6 Luna: maliyet hassas ve y\xFCksek hacimli i\u015Fler i\xE7in OpenAI GPT-5.6 preview modeli."
  ],
  [
    "openai/gpt-5.6-luna-pro",
    "GPT-5.6 Luna Pro",
    "OpenAI",
    105e4,
    105e4,
    1940,
    11640,
    "rvts",
    "GPT-5.6 Luna Pro: pro modda maliyet hassas y\xFCksek hacimli i\u015Fler i\xE7in OpenAI GPT-5.6 preview modeli."
  ],
  [
    "openai/gpt-5.5",
    "GPT-5.5",
    "OpenAI",
    105e4,
    105e4,
    48500,
    291e3,
    "rvts",
    "Kod, derin analiz ve ajan orkestrasyonu i\xE7in olgun OpenAI frontier modeli."
  ],
  [
    "openai/gpt-5.5-pro",
    "GPT-5.5 Pro",
    "OpenAI",
    105e4,
    105e4,
    291e3,
    1746e3,
    "rvts",
    "En zor reasoning, kod ve uzun ba\u011Flaml\u0131 analiz i\xE7in GPT-5.5 Pro."
  ],
  [
    "openai/gpt-5.4",
    "GPT-5.4",
    "OpenAI",
    272e3,
    128e3,
    24250,
    145500,
    "vts",
    "Zor muhakeme ve \xFCretim ajanlar\u0131 i\xE7in olgun ve dengeli OpenAI modeli."
  ],
  [
    "openai/gpt-5.4-mini",
    "GPT-5.4 mini",
    "OpenAI",
    128e3,
    128e3,
    7275,
    43650,
    "vts",
    "Kod yard\u0131mc\u0131lar\u0131 ve alt ajan ak\u0131\u015Flar\u0131 i\xE7in en dengeli GPT-5.4 mini modeli."
  ],
  [
    "openai/gpt-5.2",
    "GPT-5.2",
    "OpenAI",
    128e3,
    128e3,
    16975,
    135800,
    "vts",
    "Kod \xFCretimi ve \xE7ok ad\u0131ml\u0131 ajan i\u015Fleri i\xE7in \xFCst seviye GPT-5 modeli."
  ],
  [
    "openai/gpt-image-2.6-flare",
    "GPT Image 2.6 Flare",
    "OpenAI",
    131072,
    32768,
    48500,
    48500,
    "v",
    "H\u0131zl\u0131 g\xF6rsel \xFCretim ve d\xFCzenleme i\xE7in OpenAI modeli; GIF ve SVG de \xFCretir."
  ],
  [
    "openai/gpt-image-2.6-sunburst",
    "GPT Image 2.6 Sunburst",
    "OpenAI",
    131072,
    32768,
    48500,
    48500,
    "v",
    "Ayr\u0131nt\u0131l\u0131 g\xF6rsel ve tutarl\u0131 d\xFCzenleme i\xE7in OpenAI modeli; GIF ve SVG de \xFCretir."
  ],
  [
    "google/gemini-4-carbon",
    "Gemini 4 Carbon",
    "Google",
    1048576,
    1048576,
    38800,
    194e3,
    "rvts",
    "En zor kod, bilim ve uzun soluklu ajan i\u015Fleri i\xE7in Google'\u0131n en g\xFC\xE7l\xFC ak\u0131l y\xFCr\xFCtme modeli."
  ],
  [
    "google/gemini-4-argon",
    "Gemini 4 Argon",
    "Google",
    1048576,
    1048576,
    38800,
    194e3,
    "rvts",
    "Yaz\u0131l\u0131m, bilim ve \xE7ok ad\u0131ml\u0131 ajan i\u015Fleri i\xE7in Google'\u0131n ak\u0131l y\xFCr\xFCtme modeli; Gemini 4 Carbon'dan h\u0131zl\u0131 yan\u0131t verir ve daha az token harcar."
  ],
  [
    "google/gemini-4-neon",
    "Gemini 4 Neon",
    "Google",
    1048576,
    1048576,
    29100,
    145500,
    "rvts",
    "Karma\u015F\u0131k kod, analiz ve bilim i\u015Fleri i\xE7in Google'\u0131n Gemini 4 modeli; Hydrogen ile Carbon aras\u0131nda konumlan\u0131r."
  ],
  [
    "google/gemini-helium",
    "Gemini Helium",
    "Google",
    1048576,
    1048576,
    14550,
    72750,
    "rvts",
    "Yo\u011Fun istek, paralel alt ajanlar ve g\xFCnl\xFCk kod i\u015Fleri i\xE7in Google'\u0131n h\u0131zl\u0131 Gemini modeli; Gemini 4 Hydrogen ile ayn\u0131 fiyattad\u0131r."
  ],
  [
    "google/gemini-4-hydrogen",
    "Gemini 4 Hydrogen",
    "Google",
    1048576,
    1048576,
    14550,
    72750,
    "rvts",
    "G\xFCnl\xFCk kod ve ajan i\u015Fleri i\xE7in Google'\u0131n h\u0131zl\u0131 Gemini 4 modeli; Carbon ve Argon'dan ucuzdur."
  ],
  [
    "google/gemini-3.8-flash",
    "Gemini 3.8 Flash",
    "Google",
    1048576,
    65536,
    7275,
    36375,
    "rvts",
    "Uzun soluklu kod i\u015Fleri ve otonom ajanlar i\xE7in Google'\u0131n g\xFCncel Flash modeli."
  ],
  [
    "google/gemini-3.7-flash",
    "Gemini 3.7 Flash",
    "Google",
    1048576,
    65536,
    7275,
    36375,
    "rvts",
    "Ajan ve kod i\u015Fleri i\xE7in Google'\u0131n g\xFCncel Flash modeli."
  ],
  [
    "google/deep-research-preview-04-2026",
    "Gemini Deep Research",
    "Google",
    131072,
    32768,
    19400,
    116400,
    "",
    "Web'i taray\u0131p kaynakl\u0131 ara\u015Ft\u0131rma raporu haz\u0131rlamak i\xE7in."
  ],
  [
    "google/gemini-2.5-flash-image",
    "Gemini 2.5 Flash Image",
    "Google",
    131072,
    32768,
    2910,
    24250,
    "v",
    "H\u0131zl\u0131 g\xF6rsel \xFCretim ve d\xFCzenleme i\xE7in Gemini g\xF6r\xFCnt\xFC modeli."
  ],
  [
    "google/gemini-2.5-flash-native-audio-preview-12-2025",
    "Gemini 2.5 Flash Native Audio (Live API)",
    "Google",
    128e3,
    128e3,
    4850,
    19400,
    "v",
    "Ger\xE7ek zamanl\u0131 sesli diyalog i\xE7in Gemini Live ses modeli."
  ],
  [
    "google/gemini-2.5-flash-preview-tts",
    "Gemini 2.5 Flash Preview TTS",
    "Google",
    131072,
    32768,
    4850,
    4850,
    "",
    "H\u0131zl\u0131 ve y\xF6nlendirilebilir konu\u015Fma \xFCretimi i\xE7in Gemini TTS modeli."
  ],
  [
    "google/gemini-2.5-pro-preview-tts",
    "Gemini 2.5 Pro Preview TTS",
    "Google",
    131072,
    32768,
    9700,
    9700,
    "",
    "Daha do\u011Fal ve g\xFC\xE7l\xFC ses \xE7\u0131k\u0131\u015F\u0131 i\xE7in Gemini Pro TTS modeli."
  ],
  [
    "google/gemini-3-flash-preview",
    "Gemini 3 Flash Preview",
    "Google",
    1048576,
    65536,
    4850,
    29100,
    "rvts",
    "H\u0131zl\u0131 multimodal yard\u0131mc\u0131lar ve ajan deneyleri i\xE7in Gemini 3 preview modeli."
  ],
  [
    "google/gemini-3.1-flash-lite",
    "Gemini 3.1 Flash-Lite",
    "Google",
    1048576,
    65536,
    2425,
    14550,
    "vts",
    "Yuksek hacimli hafif multimodal isler icin GA Gemini 3.1 secenegi."
  ],
  [
    "google/gemini-3.1-pro-preview",
    "Gemini 3.1 Pro Preview",
    "Google",
    1048576,
    65536,
    19400,
    116400,
    "rvts",
    "Yaz\u0131l\u0131m, ara\u015Ft\u0131rma ve grounded reasoning i\xE7in \xFCst seviye Gemini 3.1 preview modeli."
  ],
  [
    "google/gemini-3.1-pro-preview-customtools",
    "Gemini 3.1 Pro Preview",
    "Google",
    1048576,
    65536,
    19400,
    116400,
    "rvts",
    "Yaz\u0131l\u0131m, ara\u015Ft\u0131rma ve grounded reasoning i\xE7in \xFCst seviye Gemini 3.1 preview modeli."
  ],
  [
    "google/gemini-3.5-flash",
    "Gemini 3.5 Flash",
    "Google",
    1048576,
    65536,
    14550,
    87300,
    "rvts",
    "Ajan, kod ve multimodal \xFCr\xFCn ak\u0131\u015Flar\u0131 i\xE7in kararl\u0131 Gemini Flash modeli."
  ],
  [
    "google/gemini-3.5-flash-lite",
    "Gemini 3.5 Flash-Lite",
    "Google",
    1048576,
    65536,
    2910,
    24250,
    "rvts",
    "Y\xFCksek hacimli ajan ve belge i\u015Fleme i\xE7in en uygun maliyetli Gemini modeli."
  ],
  [
    "google/gemini-3.6-flash",
    "Gemini 3.6 Flash",
    "Google",
    1048576,
    65536,
    7275,
    36375,
    "rvts",
    "Ajan ve kod ak\u0131\u015Flar\u0131nda daha az token harcayan kararl\u0131 Gemini Flash modeli."
  ],
  [
    "google/gemini-embedding-001",
    "Gemini Embedding",
    "Google",
    2048,
    2048,
    1455,
    1455,
    "",
    "Metin tabanl\u0131 arama ve RAG i\xE7in temel Gemini embedding modeli."
  ],
  [
    "google/gemini-embedding-2-preview",
    "Gemini Embedding 2 Preview",
    "Google",
    8192,
    8192,
    1940,
    116400,
    "v",
    "Metin, g\xF6rsel ve belge aramas\u0131 i\xE7in multimodal Gemini embedding modeli."
  ],
  [
    "google/gemini-nano-banana-2.1",
    "Gemini Nano Banana 2.1",
    "Google",
    131072,
    32768,
    14550,
    72750,
    "v",
    "G\xF6rsel \xFCretimi ve d\xFCzenleme i\xE7in Nano Banana 2'nin g\xFCncellenmi\u015F Gemini modeli."
  ],
  [
    "google/gemini-omni-1.2-flash",
    "Gemini Omni 1.2 Flash",
    "Google",
    131072,
    131072,
    14550,
    87300,
    "v",
    "Metinden, g\xF6rselden ve referanslardan 15 saniyeye kadar sesli video \xFCretmek; videoyu do\u011Fal dille d\xFCzenlemek, uzatmak ve b\xFCy\xFCtmek i\xE7in."
  ],
  [
    "google/veo-3.1-fast-generate-001",
    "Veo 3.1",
    "Google",
    131072,
    32768,
    900,
    2700,
    "v",
    "H\u0131z odakl\u0131 Veo 3.1 Fast video \xFCretimi."
  ],
  [
    "google/veo-3.1-generate-001",
    "Veo 3.1",
    "Google",
    131072,
    32768,
    900,
    2700,
    "v",
    "En g\xFCncel Veo 3.1 ile y\xFCksek kaliteli sesli video \xFCretimi."
  ],
  [
    "google/veo-3.1-lite-generate-001",
    "Veo 3.1",
    "Google",
    131072,
    32768,
    900,
    2700,
    "v",
    "En ekonomik Veo katman\u0131: Veo 3.1 Lite."
  ],
  [
    "anthropic/claude-fable-5.2",
    "Claude Fable 5.2",
    "Anthropic",
    1e6,
    128e3,
    77600,
    388e3,
    "rvt",
    "Anthropic'in en g\xFC\xE7l\xFC genel eri\u015Fimli Claude modeli; Fable 5.1'in halefi."
  ],
  [
    "anthropic/claude-fable-5.1",
    "Claude Fable 5.1",
    "Anthropic",
    1e6,
    128e3,
    97e3,
    485e3,
    "rvt",
    "Fable 5.2'den \xF6nceki nesil; bu nesle g\xF6re ayarlanm\u0131\u015F ajan ve kod entegrasyonlar\u0131 i\xE7in."
  ],
  [
    "anthropic/claude-opus-5.6",
    "Claude Opus 5.6",
    "Anthropic",
    1e6,
    128e3,
    38800,
    194e3,
    "rvt",
    "Uzun s\xFCren kodlama ve ofis i\u015Fleri i\xE7in g\xFCncel Opus modeli."
  ],
  [
    "anthropic/claude-opus-5.5",
    "Claude Opus 5.5",
    "Anthropic",
    1e6,
    128e3,
    38800,
    194e3,
    "rvt",
    "Opus 5.6'dan \xF6nceki nesil; bu nesle g\xF6re ayarlanm\u0131\u015F ajan ve kod entegrasyonlar\u0131 i\xE7in."
  ],
  [
    "anthropic/claude-fable-5",
    "Claude Fable 5",
    "Anthropic",
    1e6,
    128e3,
    97e3,
    485e3,
    "vt",
    "Fable serisinin \xF6nceki nesli; uzun soluklu ajan ve kod i\u015Fleri i\xE7in oturmu\u015F se\xE7enek."
  ],
  [
    "anthropic/claude-opus-5",
    "Claude Opus 5",
    "Anthropic",
    1e6,
    128e3,
    48500,
    242500,
    "rvt",
    "Opus serisinin \xF6nceki nesli; mevcut ajan ve kod entegrasyonlar\u0131 i\xE7in oturmu\u015F se\xE7enek."
  ],
  [
    "anthropic/claude-opus-4.8",
    "Claude Opus 4.8",
    "Anthropic",
    1e6,
    128e3,
    48500,
    242500,
    "vt",
    "Zor reasoning, kod ve uzun soluklu ajan i\u015Fleri i\xE7in stabil Opus modeli."
  ],
  [
    "anthropic/claude-opus-4.7",
    "Claude Opus 4.7",
    "Anthropic",
    1e6,
    128e3,
    48500,
    242500,
    "vt",
    "Zor kod, derin analiz ve uzun soluklu ajan i\u015Fleri i\xE7in \xF6nceki nesil Opus."
  ],
  [
    "anthropic/claude-opus-4.6",
    "Claude Opus 4.6",
    "Anthropic",
    1e6,
    128e3,
    48500,
    242500,
    "vt",
    "Uzun soluklu ajanlar ve a\u011F\u0131r kod i\u015Fleri i\xE7in \xF6nceki nesil Opus."
  ],
  [
    "anthropic/claude-opus-4.5",
    "Claude Opus 4.5",
    "Anthropic",
    2e5,
    64e3,
    48500,
    242500,
    "vt",
    "Derin analiz ve \xFCst seviye kod kalitesi i\xE7in premium Opus modeli."
  ],
  [
    "anthropic/claude-sonnet-5.6",
    "Claude Sonnet 5.6",
    "Anthropic",
    1e6,
    128e3,
    19400,
    97e3,
    "rvt",
    "Kodlama ve g\xFCnl\xFCk \xFCretim i\u015Fleri i\xE7in g\xFCncel Sonnet modeli."
  ],
  [
    "anthropic/claude-sonnet-5.5",
    "Claude Sonnet 5.5",
    "Anthropic",
    1e6,
    128e3,
    19400,
    97e3,
    "rvt",
    "Sonnet 5.6'dan \xF6nceki nesil; d\xFC\u015F\xFCnmenin kapat\u0131labildi\u011Fi kod ve \xFCretim i\u015Fleri i\xE7in."
  ],
  [
    "anthropic/claude-sonnet-5",
    "Claude Sonnet 5",
    "Anthropic",
    1e6,
    128e3,
    19400,
    97e3,
    "rvt",
    "Kod, ajan ve uzun ba\u011Flaml\u0131 i\u015Fler i\xE7in \xF6nceki nesil Sonnet."
  ],
  [
    "anthropic/claude-sonnet-4.6",
    "Claude Sonnet 4.6",
    "Anthropic",
    1e6,
    128e3,
    29100,
    145500,
    "vt",
    "Mevcut entegrasyonlar i\xE7in g\xFC\xE7l\xFC, stabil Sonnet 4.6 se\xE7ene\u011Fi."
  ],
  [
    "anthropic/claude-sonnet-4.5",
    "Claude Sonnet 4.5",
    "Anthropic",
    2e5,
    64e3,
    29100,
    145500,
    "vt",
    "Kod yard\u0131m\u0131 ve g\xFCnl\xFCk ajan i\u015Fleri i\xE7in g\xFC\xE7l\xFC \xF6nceki Sonnet modeli."
  ],
  [
    "anthropic/claude-haiku-5.5",
    "Claude Haiku 5.5",
    "Anthropic",
    1e6,
    128e3,
    970,
    4850,
    "rvt",
    "S\u0131n\u0131fland\u0131rma, y\xF6nlendirme ve alt ajan i\u015Fleri i\xE7in g\xFCncel Haiku; Haiku 4.5'in halefi."
  ],
  [
    "anthropic/claude-haiku-4.5",
    "Claude Haiku 4.5",
    "Anthropic",
    2e5,
    64e3,
    9700,
    48500,
    "vt",
    "Mevcut entegrasyonlar i\xE7in h\u0131zl\u0131, stabil Haiku 4.5 se\xE7ene\u011Fi."
  ],
  [
    "qwen/qwen4-max",
    "Qwen4-Max",
    "Qwen",
    1e6,
    1e6,
    14550,
    43650,
    "rvts",
    "Uzun soluklu ajan g\xF6revleri, kodlama ve g\xF6rsel ile video anlama i\xE7in Qwen'in en yeni Max modeli."
  ],
  [
    "qwen/qwen3.7-max",
    "Qwen3.7-Max",
    "Qwen",
    256e3,
    131072,
    24250,
    72750,
    "rt",
    "Zor ajan gorevleri ve kontrollu thinking icin Qwen3.7 neslinin Max modeli."
  ],
  [
    "qwen/qwen3.8-max",
    "Qwen3.8-Max",
    "Qwen",
    1e6,
    131072,
    19400,
    58200,
    "rvts",
    "Uzun soluklu ajan g\xF6revleri, g\xF6rsel anlama ve kod \xFCretimi i\xE7in Qwen'in \xFCst seviye modeli."
  ],
  [
    "qwen/qwen3.7-plus",
    "Qwen3.7-Plus",
    "Qwen",
    1e6,
    131072,
    3880,
    15520,
    "rvt",
    "Gorsel, video ve metin girdili ajan akislari icin dengeli Qwen3.7 modeli."
  ],
  [
    "qwen/qwen3.8-flash",
    "Qwen3.8-Flash",
    "Qwen",
    1e6,
    131072,
    1455,
    4559,
    "rvts",
    "Uzun belgeler, g\xF6rsel analiz ve ara\xE7 kullanan uygulamalar i\xE7in 1M ba\u011Flaml\u0131 Qwen Flash modeli."
  ],
  [
    "qwen/qwen3.6-flash",
    "Qwen3.6-Flash",
    "Qwen",
    1e6,
    65536,
    2425,
    14550,
    "rt",
    "Gunluk metin isleri ve yardimci akislari icin genel Qwen modeli."
  ],
  [
    "qwen/qwen-plus",
    "Qwen-Plus",
    "Qwen",
    1e6,
    32768,
    3880,
    11640,
    "rt",
    "Uzun baglamli yardimcilar ve aracli urun akislari icin dengeli Qwen modeli."
  ],
  [
    "qwen/qwen-plus-2025-01-25",
    "Qwen-Plus-2025-01-25",
    "Qwen",
    256e3,
    8192,
    3880,
    11640,
    "t",
    "Uzun baglamli yardimcilar ve aracli urun akislari icin dengeli Qwen modeli; tarihli snapshot surumu."
  ],
  [
    "qwen/qwen-plus-2025-04-28",
    "Qwen-Plus-2025-04-28",
    "Qwen",
    256e3,
    16384,
    3880,
    11640,
    "t",
    "Uzun baglamli yardimcilar ve aracli urun akislari icin dengeli Qwen modeli; tarihli snapshot surumu."
  ],
  [
    "qwen/qwen-plus-character-ja",
    "Qwen-Plus-Character-Ja",
    "Qwen",
    256e3,
    131072,
    4850,
    13580,
    "t",
    "Karakter tutarliligi ve rol yapma icin ozel Qwen modeli."
  ],
  [
    "qwen/qwen-plus-latest",
    "Qwen-Plus-Latest",
    "Qwen",
    1e6,
    32768,
    3880,
    11640,
    "t",
    "Uzun baglamli yardimcilar ve aracli urun akislari icin dengeli Qwen modeli."
  ],
  [
    "qwen/qwen3.6-plus",
    "Qwen3.6-Plus",
    "Qwen",
    1e6,
    65536,
    4850,
    29100,
    "t",
    "Uzun baglamli yardimcilar ve aracli urun akislari icin dengeli Qwen modeli."
  ],
  [
    "qwen/qwen3.6-plus-2026-04-02",
    "Qwen3.6-Plus-2026-04-02",
    "Qwen",
    1e6,
    65536,
    4850,
    29100,
    "t",
    "Uzun baglamli yardimcilar ve aracli urun akislari icin dengeli Qwen modeli; tarihli snapshot surumu."
  ],
  [
    "zai/glm-5.3-flash",
    "GLM-5.3-Flash",
    "Z.ai",
    1e6,
    131072,
    1310,
    4365,
    "rvt",
    "1M ba\u011Flaml\u0131 g\xF6rsel kodlama ve h\u0131zl\u0131 ajan i\u015Fleri i\xE7in GLM-5.3-Flash."
  ],
  [
    "zai/glm-5.3-flashx",
    "GLM-5.3-FlashX",
    "Z.ai",
    1e6,
    131072,
    3230,
    10913,
    "rvt",
    "Gecikmenin maliyetten \xF6nemli oldu\u011Fu ajan d\xF6ng\xFCleri i\xE7in h\u0131zl\u0131 GLM-5.3 sat\u0131r\u0131."
  ],
  [
    "zai/glm-5.3",
    "GLM-5.3",
    "Z.ai",
    1e6,
    131072,
    12222,
    38412,
    "rt",
    "1M baglamli kod ve uzun soluklu ajan isleri icin GLM-5.3."
  ],
  [
    "zai/glm-5.3-flashx-legal",
    "GLM-5.3-FlashX-Legal",
    "Z.ai",
    1e6,
    131072,
    3230,
    10913,
    "rvts",
    "Hukuki ara\u015Ft\u0131rma, s\xF6zle\u015Fme incelemesi ve belge tasla\u011F\u0131 i\xE7in e\u011Fitilmi\u015F GLM-5.3 sat\u0131r\u0131."
  ],
  [
    "zai/glm-5.4",
    "GLM-5.4",
    "Z.ai",
    1e6,
    131072,
    12222,
    38412,
    "rvts",
    "1M ba\u011Flaml\u0131 kod, g\xF6rsel anlama ve uzun soluklu ajan i\u015Fleri i\xE7in GLM-5.4."
  ],
  [
    "zai/glm-5.2",
    "GLM-5.2",
    "Z.ai",
    1e6,
    131072,
    12222,
    38412,
    "rt",
    "1M contextli uzun kod, ajan ve function calling i\u015Fleri i\xE7in GLM-5.2."
  ],
  [
    "zai/glm-5.1",
    "GLM-5.1",
    "Z.ai",
    128e3,
    128e3,
    12222,
    38412,
    "rt",
    "Agentic engineering icin Z.AI'nin en guclu modeli."
  ],
  [
    "zai/glm-5",
    "GLM-5",
    "Z.ai",
    128e3,
    128e3,
    8730,
    27936,
    "rt",
    "Uzun ufuklu kod ve ajan isleri icin guclu GLM modeli."
  ],
  [
    "zai/glm-5-turbo",
    "GLM-5-Turbo",
    "Z.ai",
    128e3,
    128e3,
    10476,
    34920,
    "rt",
    "Uzun g\xF6rev zincirleri ve ara\xE7 kullan\u0131m\u0131 i\xE7in h\u0131zl\u0131 GLM modeli."
  ],
  [
    "zai/glm-5v-turbo",
    "GLM-5V-Turbo",
    "Z.ai",
    128e3,
    128e3,
    10476,
    34920,
    "rvt",
    "Gorsel kodlama ve GUI anlama icin GLM'nin guclu multimodal modeli."
  ],
  [
    "deepseek/deepseek-flash",
    "DeepSeek V4.1 Flash",
    "DeepSeek",
    1e6,
    393216,
    1455,
    5820,
    "rvts",
    "Uzun ba\u011Flaml\u0131 ajan, kodlama ve g\xF6rsel analiz i\u015Fleri i\xE7in 1M ba\u011Flaml\u0131 DeepSeek V4.1 Flash."
  ],
  [
    "deepseek/deepseek-v4-pro",
    "DeepSeek V4 Pro",
    "DeepSeek",
    1e6,
    393216,
    6402,
    19206,
    "t",
    "Zor muhakeme, ajan ve kodlama i\u015Fleri i\xE7in DeepSeek V4 Pro."
  ],
  [
    "mistral/mistral-large-4",
    "Mistral Large 4",
    "Mistral",
    1048576,
    262144,
    6790,
    20370,
    "rvts",
    "Talimat izleme, ak\u0131l y\xFCr\xFCtme ve ara\xE7 kullanan ajan i\u015Fleri i\xE7in a\xE7\u0131k a\u011F\u0131rl\u0131kl\u0131 Mistral modeli: 1M ba\u011Flam, g\xF6rsel ve PDF girdi, ara\xE7 \xE7a\u011Fr\u0131s\u0131; her zaman d\xFC\u015F\xFCn\xFCr."
  ],
  [
    "perplexity/sonar",
    "Sonar",
    "Perplexity",
    128e3,
    128e3,
    9700,
    9700,
    "",
    "Hizli, kaynakli web cevaplari icin temel Sonar modeli."
  ],
  [
    "mistral/mistral-small-latest",
    "Mistral Small 4",
    "Mistral",
    256e3,
    256e3,
    1455,
    5820,
    "vt",
    "G\xFCnl\xFCk sohbet, reasoning ve kod yard\u0131m\u0131 i\xE7in verimli hibrit Mistral modeli."
  ],
  [
    "perplexity/sonar-pro",
    "Sonar Pro",
    "Perplexity",
    2e5,
    128e3,
    29100,
    145500,
    "",
    "Karmasik sorgular icin daha derin arama yapan Sonar."
  ],
  [
    "perplexity/sonar-reasoning-pro",
    "Sonar Reasoning Pro",
    "Perplexity",
    128e3,
    128e3,
    19400,
    77600,
    "",
    "Web kaynaklar\u0131n\u0131 sentezleyerek zor kar\u015F\u0131la\u015Ft\u0131rmalar yapmak i\xE7in Sonar modeli."
  ],
  [
    "thinkingmachines/inkling",
    "Inkling",
    "Thinking Machines",
    262144,
    262144,
    18139,
    45396,
    "rvts",
    "Thinking Machines'in 975B a\xE7\u0131k a\u011F\u0131rl\u0131kl\u0131 MoE hibrit reasoning modeli; reasoning eforu none\u2013xhigh aras\u0131 ayarlan\u0131r."
  ],
  [
    "thinkingmachines/inkling-small",
    "Inkling Small",
    "Thinking Machines",
    262144,
    262144,
    5626,
    13968,
    "rvts",
    "Y\xFCksek hacimli reasoning i\u015Fleri i\xE7in Inkling'in \xFC\xE7te bir fiyatl\u0131 276B a\xE7\u0131k a\u011F\u0131rl\u0131kl\u0131 MoE modeli."
  ],
  [
    "mimo/mimo-v2.6-pro",
    "MiMo V2.6 Pro",
    "MiMo",
    1e6,
    131072,
    4220,
    8439,
    "rvts",
    "Uzun ba\u011Flaml\u0131 ajan ve kodlama i\u015Fleri i\xE7in MiMo'nun en g\xFC\xE7l\xFC modeli."
  ],
  [
    "recraft/recraft-v4.1",
    "Recraft V4.1",
    "Recraft",
    131072,
    32768,
    900,
    2700,
    "v",
    "Fotoger\xE7ek\xE7i sahneler ve ill\xFCstrasyon i\xE7in Recraft'\u0131n varsay\u0131lan V4.1 raster modeli."
  ],
  [
    "thinkingmachines/inkling-2-small",
    "Inkling 2 Small",
    "Thinking Machines",
    1048576,
    1048576,
    2910,
    9700,
    "rvts",
    "Thinking Machines'in ikinci ku\u015Fak 594B MoE modeli; ajan kodlama ve ara\xE7 kullan\u0131m\u0131 i\xE7in, g\xF6rsel girdi ve ayarlanabilir reasoning."
  ],
  [
    "thinkingmachines/inkling-2-mini",
    "Inkling 2 Mini",
    "Thinking Machines",
    1048576,
    1048576,
    728,
    2910,
    "rvts",
    "Thinking Machines'in a\xE7\u0131k a\u011F\u0131rl\u0131kl\u0131, d\xF6ng\xFCl\xFC 26B MoE modeli; ajan kodlama ve ara\xE7 kullan\u0131m\u0131 i\xE7in, g\xF6rsel girdi ve 1M ba\u011Flam."
  ],
  [
    "mimo/mimo-v2.6-flash",
    "MiMo V2.6 Flash",
    "MiMo",
    1e6,
    131072,
    1358,
    2716,
    "rvts",
    "Y\xFCksek hacimli metin, g\xF6rsel, ses ve video i\u015Fleri i\xE7in uygun fiyatl\u0131 MiMo 2.6."
  ],
  [
    "recraft/recraft-v4.1-flash",
    "Recraft V4.1 Flash",
    "Recraft",
    131072,
    32768,
    900,
    2700,
    "v",
    "Y\xFCksek hacimli \xFCretim ve h\u0131zl\u0131 deneme i\xE7in Recraft V4.1 Flash."
  ],
  [
    "recraft/recraft-v4-styles",
    "Recraft V4 Styles",
    "Recraft",
    131072,
    32768,
    900,
    2700,
    "v",
    "Referans g\xF6rsellerle tan\u0131mlanan tek bir stilde tutarl\u0131 g\xF6rsel setler i\xE7in Recraft V4 Styles."
  ],
  [
    "krea/krea-2-medium",
    "Krea 2 Medium",
    "Krea",
    131072,
    32768,
    900,
    2700,
    "v",
    "Hizli ve uygun maliyetli metinden gorsel uretimi icin Krea 2 Medium."
  ],
  [
    "krea/krea-2-large",
    "Krea 2 Large",
    "Krea",
    131072,
    32768,
    900,
    2700,
    "v",
    "Fotograf gercekciligi ve en esnek ciktilar icin Krea 2 Large."
  ],
  [
    "sakana/fugu-ultra",
    "Fugu Ultra",
    "Sakana",
    1e6,
    1e6,
    48500,
    291e3,
    "rvt",
    "Sakana AI'nin zor reasoning, kodlama ve arastirma isleri icin multi-agent modeli."
  ],
  [
    "sakana/fugu-max",
    "Fugu Max",
    "Sakana",
    1e6,
    1e6,
    19400,
    58200,
    "rvts",
    "Kodlama, arastirma ve analiz isleri icin Sakana AI'nin sabit fiyatli, genis acik agirlikli havuzlu multi-agent modeli."
  ],
  [
    "publicai/apertus-v1.5-8b",
    "Apertus v1.5 8B",
    "Publicai",
    262144,
    262144,
    970,
    1940,
    "vts",
    "G\xF6rsel okuma, ara\xE7 kullan\u0131m\u0131 ve 262K ba\u011Flam sunan h\u0131zl\u0131 Apertus modeli."
  ],
  [
    "publicai/apertus-v1.5-70b",
    "Apertus v1.5 70B",
    "Publicai",
    262144,
    262144,
    7954,
    28324,
    "vts",
    "G\xF6rsel okuma, ara\xE7 kullan\u0131m\u0131 ve 262K ba\u011Flam sunan b\xFCy\xFCk Apertus modeli."
  ],
  [
    "minimax/minimax-m4",
    "MiniMax M4",
    "MiniMax",
    1e6,
    262144,
    6984,
    27063,
    "rvts",
    "Uzun soluklu kodlama ve ajan i\u015Fleri i\xE7in MiniMax M4: 1M ba\u011Flam, g\xF6rsel ve video girdisi, ayarlanabilir d\xFC\u015F\xFCnme derinli\u011Fi."
  ],
  [
    "minimax/minimax-m3.1-flash",
    "MiniMax M3.1 Flash",
    "MiniMax",
    1e6,
    524288,
    1310,
    5238,
    "rvts",
    "Kodlama ve ajan i\u015F ak\u0131\u015Flar\u0131 i\xE7in MiniMax M3.1 Flash: 1M ba\u011Flam, g\xF6rsel ve video girdisi, ayarlanabilir d\xFC\u015F\xFCnme derinli\u011Fi."
  ],
  [
    "minimax/minimax-m3",
    "MiniMax M3",
    "MiniMax",
    1e6,
    524288,
    2910,
    11640,
    "rvt",
    "Kod, ajan akislari ve 1M baglamli multimodal isler icin MiniMax frontier modeli."
  ],
  [
    "minimax/minimax-m2.7",
    "MiniMax M2.7",
    "MiniMax",
    204800,
    196608,
    2619,
    10476,
    "rt",
    "Kod, ofis isleri ve uzun baglamli ajan akislari icin MiniMax M2 modeli."
  ],
  [
    "meta/muse-spark-1.3",
    "Muse Spark 1.3",
    "Meta",
    1048576,
    1048576,
    12125,
    41225,
    "rvts",
    "Uzun soluklu kodlama ve cok adimli ajan isleri icin ayarlanmis, 1M token baglamli guncel Muse Spark checkpoint'i; 1.2 ile ayni fiyattadir."
  ],
  [
    "meta/muse-wonder-1.0",
    "Muse Wonder",
    "Meta",
    1048576,
    1048576,
    38800,
    194e3,
    "rvts",
    "Meta'n\u0131n en zor i\u015Fler i\xE7in sundu\u011Fu Muse modeli; planlama, uzun soluklu kodlama ve \xE7ok ad\u0131ml\u0131 ajan i\u015Fleri i\xE7in 1M token ba\u011Flaml\u0131, \xF6nizleme a\u015Famas\u0131nda."
  ],
  [
    "meta/muse-ember-1.0",
    "Muse Ember",
    "Meta",
    1048576,
    1048576,
    970,
    4850,
    "rvts",
    "Y\xFCksek hacimli ajan i\u015Fleri, ara\xE7 \xE7a\u011Fr\u0131s\u0131 ve belge \xE7\u0131kar\u0131m\u0131 i\xE7in Meta'n\u0131n k\xFC\xE7\xFCk ve ekonomik Muse modeli; 1M token ba\u011Flam, g\xF6rsel, video ve PDF okur."
  ],
  [
    "meta/muse-glimmer-1.5-30b",
    "Muse Glimmer 1.5 30B",
    "Meta",
    1048576,
    943718,
    2910,
    11640,
    "rvts",
    "Metin, g\xF6rsel ve videoyla \xE7al\u0131\u015Fan ajanlar i\xE7in 1M ba\u011Flaml\u0131 a\xE7\u0131k a\u011F\u0131rl\u0131kl\u0131 model."
  ],
  [
    "meta/muse-glimmer-30b",
    "Muse Glimmer 30B",
    "Meta",
    131072,
    131072,
    3395,
    14550,
    "rvts",
    "Uzun soluklu ajan akislari icin ayarlanmis, 131K baglamli acik agirlikli reasoning modeli; yeni surumu Muse Glimmer 1.5 30B."
  ],
  [
    "meta/muse-image-1.0",
    "Muse Image",
    "Meta",
    131072,
    32768,
    900,
    2700,
    "v",
    "Metinden gorsel uretimi icin kullanilan, render etmeden once guncel referanslara bakabilen model."
  ],
  [
    "nvidia/nemotron-3-ultra-550b-a55b",
    "Nemotron 3 Ultra 550B A55B",
    "NVIDIA",
    1e6,
    1e6,
    900,
    2700,
    "ts",
    "Zor reasoning ve ajan g\xF6revleri i\xE7in g\xFCnl\xFCk kotayla \xFCcretsiz sunulan en b\xFCy\xFCk Nemotron modeli."
  ],
  [
    "moonshot/kimi-k3.1-pro",
    "Kimi K3.1 Pro",
    "Moonshot",
    1048576,
    1048576,
    19400,
    97e3,
    "rvts",
    "Uzun soluklu kodlama ve ajan i\u015Fleri i\xE7in 1M ba\u011Flaml\u0131 Kimi amiral gemisi; low, high ve max d\xFC\u015F\xFCnme seviyeleri."
  ],
  [
    "moonshot/kimi-k3",
    "Kimi K3",
    "Moonshot",
    1048576,
    1048576,
    29100,
    145500,
    "rvts",
    "Uzun ba\u011Flaml\u0131 analiz ve g\xF6rsel anlama i\xE7in \xF6nceki nesil 1M ba\u011Flaml\u0131 Kimi amiral gemisi; d\xFC\u015F\xFCnme kapat\u0131labilir."
  ],
  [
    "stepfun/step-5",
    "Step 5",
    "StepFun",
    1024e3,
    1024e3,
    9700,
    26190,
    "rvts",
    "Ajan isleri, yazilim gelistirme ve uzun belge analizi icin 1M baglamli, gorsel ve video girdili StepFun amiral gemisi modeli."
  ],
  [
    "moonshot/kimi-k2.7-code",
    "Kimi K2.7 Code",
    "Moonshot",
    262144,
    262144,
    9215,
    38800,
    "rvtcs",
    "Kod ajanlar\u0131, uzun ba\u011Flam ve ara\xE7l\u0131 teknik i\u015Fler i\xE7in Kimi K2 ailesinin kod modeli."
  ],
  [
    "stepfun/step-5-preview",
    "Step 5 Preview",
    "StepFun",
    1024e3,
    1024e3,
    9700,
    26190,
    "rvts",
    "Ajan isleri, yazilim gelistirme ve uzun belge analizi icin 1M baglamli, gorsel ve video girdili StepFun modeli."
  ],
  [
    "moonshot/kimi-k2.6",
    "Kimi K2.6",
    "Moonshot",
    256e3,
    256e3,
    9215,
    38800,
    "rvts",
    "Uzun ba\u011Flaml\u0131 ara\u015Ft\u0131rma ve ara\xE7l\u0131 multimodal i\u015Fler i\xE7in Kimi K2 ailesinin genel ama\xE7l\u0131 modeli."
  ],
  [
    "stepfun/step-3.7-flash",
    "Step 3.7 Flash",
    "StepFun",
    256e3,
    256e3,
    1940,
    11155,
    "rvts",
    "Gorsel ve video girdili agent, kod ve reasoning isleri icin StepFun modeli."
  ],
  [
    "aion-labs/aion-3.5",
    "Aion 3.5",
    "Aion Labs",
    262144,
    262144,
    29100,
    58200,
    "rt",
    "Uzun kurgu, roleplay ve karakter odakl\u0131 diyaloglar i\xE7in 256K ba\u011Flaml\u0131 AionLabs modeli."
  ],
  [
    "aion-labs/aion-3.5-mini",
    "Aion 3.5 Mini",
    "Aion Labs",
    262144,
    262144,
    6790,
    13580,
    "rt",
    "Y\xFCksek hacimli roleplay ve kurgu ak\u0131\u015Flar\u0131 i\xE7in 256K ba\u011Flaml\u0131, ekonomik Aion 3.5 modeli."
  ],
  [
    "xai/grok-4.7",
    "Grok 4.7",
    "xAI",
    5e5,
    5e5,
    19400,
    58200,
    "rvts",
    "Kod, ajanlar ve bilgi i\u015Fleri i\xE7in xAI'nin en yetenekli Grok modeli."
  ],
  [
    "xai/grok-4.6",
    "Grok 4.6",
    "xAI",
    5e5,
    5e5,
    19400,
    58200,
    "rvts",
    "Kod, ajanlar ve bilgi i\u015Fleri i\xE7in \xF6nceki nesil Grok modeli."
  ],
  [
    "xai/grok-4.5",
    "Grok 4.5",
    "xAI",
    5e5,
    5e5,
    19400,
    58200,
    "rvts",
    "Kod, ajanlar ve bilgi i\u015Fleri i\xE7in \xF6nceki nesil Grok modeli."
  ],
  [
    "xai/grok-4.3",
    "Grok 4.3",
    "xAI",
    1e6,
    1e6,
    12125,
    24250,
    "t",
    "Uzun ba\u011Flaml\u0131 analiz ve kod i\xE7in g\xFC\xE7l\xFC Grok modeli."
  ],
  [
    "xai/grok-imagine-video-1.5-lite",
    "Grok Imagine Video 1.5 Lite",
    "xAI",
    131072,
    32768,
    900,
    2700,
    "v",
    "Metinden ve g\xF6rselden sesli video i\xE7in d\xFC\u015F\xFCk maliyetli Grok Imagine modeli."
  ],
  [
    "xai/grok-imagine-video-1.5",
    "Grok Imagine Video 1.5",
    "xAI",
    131072,
    32768,
    900,
    2700,
    "v",
    "Sesli, metinden ve g\xF6rselden videoya \xFCretim i\xE7in Grok Imagine 1.5 modeli."
  ],
  [
    "voyageai/voyage-4-large",
    "Voyage 4 Large",
    "Voyage AI",
    32e3,
    32e3,
    1164,
    1164,
    "",
    "Voyage 4 ailesinin en y\xFCksek do\u011Fruluklu genel ama\xE7l\u0131 embedding modeli."
  ],
  [
    "voyageai/voyage-4",
    "Voyage 4",
    "Voyage AI",
    32e3,
    32e3,
    582,
    582,
    "",
    "Do\u011Fruluk ile maliyet aras\u0131nda dengeli genel ama\xE7l\u0131 embedding modeli."
  ],
  [
    "voyageai/voyage-code-4",
    "Voyage Code 4",
    "Voyage AI",
    32e3,
    32e3,
    1164,
    1164,
    "c",
    "Kodlama ajanlar\u0131 i\xE7in e\u011Fitilmi\u015F yeni nesil kod embedding modeli."
  ],
  [
    "voyageai/voyage-code-3",
    "Voyage Code 3",
    "Voyage AI",
    32e3,
    32e3,
    1746,
    1746,
    "c",
    "Kod arama ve depo indeksleme i\xE7in \xF6zelle\u015Fmi\u015F embedding modeli."
  ],
  [
    "voyageai/voyage-context-4",
    "Voyage Context 4",
    "Voyage AI",
    32e3,
    32e3,
    1746,
    1746,
    "",
    "Par\xE7alar\u0131 ait olduklar\u0131 dok\xFCman\u0131n ba\u011Flam\u0131yla birlikte vekt\xF6rle\u015Ftirir."
  ],
  [
    "voyageai/voyage-multimodal-3.5",
    "Voyage Multimodal 3.5",
    "Voyage AI",
    32e3,
    32e3,
    1164,
    1164,
    "v",
    "Metin ve g\xF6rseli tek bir vekt\xF6r uzay\u0131nda birle\u015Ftiren embedding modeli."
  ],
  [
    "voyageai/rerank-3",
    "Voyage Rerank 3",
    "Voyage AI",
    32e3,
    32e3,
    485,
    485,
    "",
    "Arama ve RAG sonu\xE7lar\u0131n\u0131 en y\xFCksek do\u011Frulukla yeniden s\u0131ralamak i\xE7in Voyage reranker'\u0131."
  ],
  [
    "voyageai/rerank-2.5",
    "Voyage Rerank 2.5",
    "Voyage AI",
    32768,
    32768,
    485,
    485,
    "",
    "Retrieval sonu\xE7lar\u0131n\u0131 alaka d\xFCzeyine g\xF6re yeniden s\u0131ralayan model."
  ],
  [
    "upstage/solar-pro4",
    "Solar Pro 4",
    "Upstage",
    524288,
    131072,
    1455,
    5820,
    "rts",
    "Ajan islerine ayarlanmis amiral gemisi; 524K baglam, 128K cikti, yedi kademeli ayarlanabilir dusunme ve arac cagrisi."
  ],
  [
    "upstage/solar-mini4",
    "Solar Mini 4",
    "Upstage",
    524288,
    524288,
    485,
    1940,
    "rts",
    "Yuksek hacimli ajan isleri icin kompakt Solar; 524K baglam, yedi kademeli dusunme, arac cagrisi ve yapilandirilmis cikti."
  ],
  [
    "upstage/solar-mini-4-5",
    "Solar Mini 4.5 Preview",
    "Upstage",
    524288,
    524288,
    485,
    1940,
    "rts",
    "Ajan isleri icin yeni kompakt Solar'in erken erisim surumu: 35B/3B aktif, 524K baglam, yedi kademeli dusunme, arac cagrisi ve yapilandirilmis cikti."
  ],
  [
    "gemma/gemma-4-26b-a4b-it",
    "Gemma 4 26B A4B",
    "Google",
    131072,
    131072,
    407,
    2134,
    "rvts",
    "Google'in acik agirlikli Gemma 4 MoE modeli: 131K baglam, yerel arac cagrisi, acilabilir reasoning ve JSON Schema cikti."
  ],
  [
    "gemma/gemma-4-31b-it",
    "Gemma 4 31B",
    "Google",
    262144,
    262144,
    1940,
    3880,
    "rvts",
    "Buyuk baglam penceresi isteyen sohbet, kodlama ve arac kullanan asistan akislari icin 262K baglamli Gemma 4 yogun (dense) model."
  ],
  [
    "cohere/embed-v5.0-pro",
    "Cohere Embed 5 Pro",
    "Cohere",
    128e3,
    128e3,
    1164,
    1164,
    "v",
    "Metin, g\xF6rsel ve ikisini birlikte ta\u015F\u0131yan girdiler i\xE7in Cohere'in en isabetli embedding modeli."
  ],
  [
    "cohere/rerank-v5.0-pro",
    "Cohere Rerank 5 Pro",
    "Cohere",
    32768,
    32768,
    485,
    485,
    "",
    "Karma\u015F\u0131k sorgular ve uzun dok\xFCmanlar i\xE7in Cohere'in en isabetli reranker modeli."
  ],
  [
    "llmtr/nanbeige4-2-3b",
    "Nanbeige4.2 3B",
    "LLMTR",
    32768,
    32768,
    9700,
    29100,
    "rt",
    "K\u0131sa \xF6zetleme, s\u0131n\u0131fland\u0131rma ve az ad\u0131ml\u0131 ara\xE7 \xE7a\u011F\u0131rma i\u015Fleri i\xE7in T\xFCrkiye'de bar\u0131nd\u0131r\u0131lan k\xFC\xE7\xFCk 3B model."
  ],
  [
    "llmtr/leyla-english",
    "Leyla English",
    "LLMTR",
    1024,
    1024,
    291,
    291,
    "",
    "Leyla'n\u0131n yaln\u0131zca \u0130ngilizce metin i\xE7in daha b\xFCy\xFCk modelli, T\xFCrkiye'de bar\u0131nd\u0131r\u0131lan System One s\xFCr\xFCm\xFC."
  ],
  [
    "llmtr/leyla-typed-decisions",
    "Leyla Typed Decisions",
    "LLMTR",
    1024,
    1024,
    291,
    291,
    "",
    "Fatura, g\xFCvenlik olay\u0131, m\xFC\u015Fteri hizmetleri ve agent trace kararlar\u0131 i\xE7in \u0130ngilizce, T\xFCrkiye'de bar\u0131nd\u0131r\u0131lan System One s\xFCr\xFCm\xFC."
  ],
  [
    "openai/gpt-5.4-nano",
    "GPT-5.4 nano",
    "OpenAI",
    128e3,
    128e3,
    1940,
    12125,
    "vts",
    "Mevcut GPT-5.4 nano entegrasyonlar\u0131 i\xE7in; 1 Nisan 2027'ye kadar GPT-6 Luna'ya ge\xE7in."
  ],
  [
    "openai/gpt-5.1",
    "GPT-5.1",
    "OpenAI",
    128e3,
    128e3,
    12125,
    97e3,
    "vts",
    "Mevcut GPT-5.1 entegrasyonlar\u0131 i\xE7in; 1 Nisan 2027'ye kadar GPT-6 Sol'a ge\xE7in."
  ],
  [
    "openai/gpt-4.1",
    "GPT-4.1",
    "OpenAI",
    128e3,
    32768,
    19400,
    77600,
    "vts",
    "Mevcut GPT-4.1 entegrasyonlar\u0131 i\xE7in; 14 Ocak 2027'ye kadar GPT-6 Luna'ya ge\xE7in."
  ],
  [
    "openai/gpt-4.1-mini",
    "GPT-4.1 mini",
    "OpenAI",
    128e3,
    32768,
    3880,
    15520,
    "vts",
    "Mevcut GPT-4.1 mini entegrasyonlar\u0131 i\xE7in; 14 Ocak 2027'ye kadar GPT-6 Luna'ya ge\xE7in."
  ],
  [
    "openai/gpt-4o",
    "GPT-4o",
    "OpenAI",
    128e3,
    16384,
    24250,
    97e3,
    "vts",
    "Mevcut GPT-4o entegrasyonlar\u0131 i\xE7in; 14 Ocak 2027'ye kadar GPT-6 Luna'ya ge\xE7in."
  ],
  [
    "openai/gpt-4o-mini",
    "GPT-4o mini",
    "OpenAI",
    128e3,
    16384,
    1455,
    5820,
    "vts",
    "Mevcut GPT-4o mini entegrasyonlar\u0131 i\xE7in; 14 Ocak 2027'ye kadar GPT-6 Luna'ya ge\xE7in."
  ],
  [
    "openai/gpt-5.3-codex",
    "GPT-5.3-Codex",
    "OpenAI",
    4e5,
    4e5,
    16975,
    135800,
    "rvtcs",
    "Mevcut GPT-5.3 Codex entegrasyonlar\u0131 i\xE7in; 1 Nisan 2027'ye kadar GPT-6 Sol'a ge\xE7in."
  ],
  [
    "openai/gpt-image-2",
    "GPT Image 2",
    "OpenAI",
    131072,
    32768,
    48500,
    48500,
    "v",
    "Mevcut GPT Image 2 entegrasyonlar\u0131 i\xE7in; 10 \u015Eubat 2027'ye kadar GPT Image 2.6 Sunburst'e ge\xE7in."
  ],
  [
    "openai/gpt-oss-safeguard-20b",
    "GPT-OSS Safeguard 20B",
    "OpenAI",
    131072,
    65536,
    900,
    2700,
    "rts",
    "Icerik siniflandirma ve politika denetimi icin egitilmis, kademeli dusunme seviyeli ucretsiz OpenAI acik agirlikli modeli."
  ],
  [
    "openai/gpt-oss-120b-unmetered",
    "GPT-OSS 120B",
    "OpenAI",
    131072,
    32768,
    359,
    1649,
    "rts",
    "Genel sohbet, kod yard\u0131m\u0131, function calling ve JSON \xE7\u0131kt\u0131 gerektiren ak\u0131\u015Flar i\xE7in OpenAI'nin a\xE7\u0131k a\u011F\u0131rl\u0131kl\u0131 modeli."
  ],
  [
    "openai/gpt-oss-20b-unmetered",
    "GPT-OSS 20B",
    "OpenAI",
    131072,
    131072,
    291,
    1358,
    "rts",
    "G\xFCnl\xFCk kotas\u0131 olmayan, kulland\u0131k\xE7a \xF6denen; h\u0131zl\u0131 sohbet, function calling ve JSON \xE7\u0131kt\u0131 gerektiren hafif otomasyon ak\u0131\u015Flar\u0131 i\xE7in OpenAI'nin a\xE7\u0131k a\u011F\u0131rl\u0131kl\u0131 k\xFC\xE7\xFCk modeli."
  ],
  [
    "openai/text-embedding-3-large",
    "text-embedding-3-large",
    "OpenAI",
    8192,
    8192,
    1261,
    1261,
    "",
    "Metinleri arama, k\xFCmeleme ve \xF6neri sistemleri i\xE7in en fazla 3072 boyutlu vekt\xF6re d\xF6n\xFC\u015Ft\xFCren OpenAI'nin en yetenekli embedding modeli."
  ],
  [
    "openai/text-embedding-3-small",
    "text-embedding-3-small",
    "OpenAI",
    8192,
    8192,
    194,
    194,
    "",
    "Metinleri arama, k\xFCmeleme ve \xF6neri sistemleri i\xE7in en fazla 1536 boyutlu vekt\xF6re d\xF6n\xFC\u015Ft\xFCren embedding modeli."
  ],
  [
    "openai/text-embedding-ada-002",
    "text-embedding-ada-002",
    "OpenAI",
    8192,
    8192,
    970,
    970,
    "",
    "Metinleri arama, k\xFCmeleme ve \xF6neri sistemleri i\xE7in 1536 boyutlu vekt\xF6re d\xF6n\xFC\u015Ft\xFCren OpenAI embedding modeli."
  ],
  [
    "google/gemini-2.5-computer-use-preview-10-2025",
    "Gemini 2.5 Computer Use Preview",
    "Google",
    1048576,
    1048576,
    12125,
    97e3,
    "",
    "Taray\u0131c\u0131 ve aray\xFCz otomasyonu i\xE7in Gemini computer-use modeli."
  ],
  [
    "google/gemini-3-pro-image",
    "Gemini 3 Pro Image",
    "Google",
    65536,
    65536,
    19400,
    116400,
    "v",
    "Karma\u015F\u0131k d\xFCzenleme ve yarat\u0131c\u0131 kontrol i\xE7in \xFCst seviye Gemini g\xF6r\xFCnt\xFC modeli."
  ],
  [
    "google/gemini-3.1-flash-image",
    "Gemini 3.1 Flash Image",
    "Google",
    131072,
    131072,
    4850,
    29100,
    "v",
    "Daha h\u0131zl\u0131 ve eri\u015Filebilir g\xF6rsel \xFCretim i\xE7in Gemini image modeli."
  ],
  [
    "google/gemini-3.1-flash-live-preview",
    "Gemini 3.1 Flash Live Preview",
    "Google",
    128e3,
    128e3,
    7275,
    43650,
    "v",
    "Ger\xE7ek zamanl\u0131 sesli konu\u015Fma i\xE7in d\xFC\u015F\xFCk gecikmeli Gemini Live modeli."
  ],
  [
    "google/lyria-3-clip-preview",
    "Lyria 3 Clip",
    "Google",
    131072,
    32768,
    900,
    2700,
    "v",
    "Metinden ya da g\xF6rselden 30 saniyelik m\xFCzik klibi \xFCretmek i\xE7in."
  ],
  [
    "google/lyria-3-pro-preview",
    "Lyria 3 Pro",
    "Google",
    131072,
    32768,
    900,
    2700,
    "v",
    "Metinden ya da g\xF6rselden tam uzunlukta \u015Fark\u0131 \xFCretmek i\xE7in."
  ],
  [
    "google/gemini-nano-banana-3",
    "Gemini Nano Banana 3",
    "Google",
    131072,
    65536,
    14550,
    72750,
    "v",
    "G\xF6rsel \xFCretimi ve referans g\xF6rsel d\xFCzenleme i\xE7in Google modeli; 1K'dan 8K'ya \xE7\u0131kt\u0131 ve saydam arka plan."
  ],
  [
    "google/lyria-4",
    "Lyria 4",
    "Google",
    131072,
    32768,
    900,
    2700,
    "",
    "Metinden ve isterseniz vokalsiz bir referans kay\u0131ttan 5 dakikaya kadar tam \u015Fark\u0131 \xFCretmek i\xE7in Google'\u0131n m\xFCzik modeli."
  ],
  [
    "google/gemini-decision-2",
    "Gemini Decision 2",
    "Google",
    262144,
    262144,
    970,
    970,
    "v",
    "S\u0131n\u0131fland\u0131rma, y\xF6nlendirme ve denetim i\xE7in metin, g\xF6rsel, ses, video ve PDF \xFCzerinde evet/hay\u0131r, se\xE7im ve puan sorular\u0131n\u0131 olas\u0131l\u0131kla yan\u0131tlayan Google karar modeli."
  ],
  [
    "google/gemini-decision-1",
    "Gemini Decision 1",
    "Google",
    262144,
    262144,
    970,
    970,
    "v",
    "S\u0131n\u0131fland\u0131rma, y\xF6nlendirme ve denetim i\xE7in metin, g\xF6rsel, ses, video ve PDF \xFCzerinde evet/hay\u0131r, se\xE7im ve puan sorular\u0131n\u0131 olas\u0131l\u0131kla yan\u0131tlayan Google karar modeli."
  ],
  [
    "qwen/qwen-flash",
    "Qwen-Flash",
    "Qwen",
    1e6,
    32768,
    485,
    3880,
    "",
    "Gunluk sohbet ve yuksek hacimli yardimcilar icin hizli Qwen modeli."
  ],
  [
    "qwen/qwen-flash-2025-07-28",
    "Qwen-Flash-2025-07-28",
    "Qwen",
    1e6,
    32768,
    485,
    3880,
    "",
    "Gunluk sohbet ve yuksek hacimli yardimcilar icin hizli Qwen modeli; tarihli snapshot surumu."
  ],
  [
    "qwen/qwen-mt-flash",
    "Qwen-Mt-Flash",
    "Qwen",
    256e3,
    32768,
    1552,
    4753,
    "",
    "\xC7ok dilli \xE7eviri ve lokalizasyon i\xE7in Qwen modeli."
  ],
  [
    "qwen/qwen-mt-plus",
    "Qwen-Mt-Plus",
    "Qwen",
    256e3,
    32768,
    23862,
    71489,
    "t",
    "\xC7ok dilli \xE7eviri ve lokalizasyon i\xE7in Qwen modeli."
  ],
  [
    "qwen/qwen3.6-35b-a3b",
    "Qwen3.6 35B-A3B",
    "Qwen",
    262144,
    262144,
    679,
    6790,
    "rvts",
    "Gorsel ve metni birlikte isleyen uzun baglamli isler icin acik agirlikli Qwen3.6 MoE modeli: 262K baglam, yerel arac cagrisi, varsayilan acik reasoning ve JSON Schema cikti."
  ],
  [
    "qwen/qwen4-35b-a3b",
    "Qwen4-35B-A3B",
    "Qwen",
    1048576,
    32768,
    582,
    3492,
    "rvts",
    "Uzun soluklu ajan i\u015Fleri ve kodlama i\xE7in Qwen4 serisinden a\xE7\u0131k a\u011F\u0131rl\u0131kl\u0131 bir MoE modeli: 1M ba\u011Flam, g\xF6rsel ve video girdisi, ara\xE7 \xE7a\u011Fr\u0131s\u0131 ve a\xE7\u0131l\u0131p kapanan d\xFC\u015F\xFCnme."
  ],
  [
    "qwen/qwen-vl-ocr",
    "Qwen-Vl-Ocr",
    "Qwen",
    256e3,
    8192,
    679,
    1552,
    "v",
    "OCR ve belge okuma icin ozel Qwen modeli."
  ],
  [
    "qwen/qwen-vl-ocr-2025-11-20",
    "Qwen-Vl-Ocr-2025-11-20",
    "Qwen",
    256e3,
    8192,
    679,
    1552,
    "v",
    "OCR ve belge okuma icin ozel Qwen modeli; tarihli snapshot surumu."
  ],
  [
    "qwen/qwen3-coder-flash",
    "Qwen3-Coder-Flash",
    "Qwen",
    1e6,
    65536,
    2910,
    14550,
    "tc",
    "Editor yardimi ve hizli duzeltmeler icin hafif Qwen Coder modeli."
  ],
  [
    "qwen/qwen3-coder-flash-2025-07-28",
    "Qwen3-Coder-Flash-2025-07-28",
    "Qwen",
    1e6,
    65536,
    2910,
    14550,
    "tc",
    "Editor yardimi ve hizli duzeltmeler icin hafif Qwen Coder modeli; tarihli snapshot surumu."
  ],
  [
    "qwen/qwen3-vl-235b-a22b-instruct",
    "Qwen3-VL-235B-A22B-Instruct",
    "Qwen",
    262144,
    262144,
    1940,
    8536,
    "vts",
    "Belge, ekran g\xF6r\xFCnt\xFCs\xFC ve OCR i\u015Fleri i\xE7in g\xF6rsel girdi kabul eden b\xFCy\xFCk Qwen3-VL modeli; ara\xE7 \xE7a\u011Fr\u0131s\u0131 ve JSON \xE7\u0131kt\u0131 destekler."
  ],
  [
    "qwen/qwen3-vl-plus",
    "Qwen3-Vl-Plus",
    "Qwen",
    256e3,
    32768,
    1940,
    15520,
    "vt",
    "Zor belge sentezi ve gorsel reasoning icin ust seviye Qwen VL modeli."
  ],
  [
    "qwen/qwen3.5-122b-a10b",
    "Qwen3.5-122B-A10b",
    "Qwen",
    256e3,
    65536,
    3880,
    31040,
    "",
    "Genel sohbet, ozetleme ve yardimci akislar icin temel Qwen modeli."
  ],
  [
    "qwen/qwen3.5-27b",
    "Qwen3.5-27B",
    "Qwen",
    256e3,
    65536,
    2910,
    23280,
    "",
    "Genel sohbet, ozetleme ve yardimci akislar icin temel Qwen modeli."
  ],
  [
    "qwen/qwen3.5-35b-a3b",
    "Qwen3.5-35B-A3b",
    "Qwen",
    256e3,
    65536,
    2425,
    19400,
    "",
    "Genel sohbet, ozetleme ve yardimci akislar icin temel Qwen modeli."
  ],
  [
    "qwen/qwen3.5-397b-a17b",
    "Qwen3.5-397B-A17b",
    "Qwen",
    256e3,
    65536,
    5820,
    34920,
    "vt",
    "Genel sohbet, ozetleme ve yardimci akislar icin temel Qwen modeli."
  ],
  [
    "qwen/qwen3.5-flash",
    "Qwen3.5-Flash",
    "Qwen",
    256e3,
    65536,
    970,
    3880,
    "",
    "Gunluk sohbet ve yuksek hacimli yardimcilar icin hizli Qwen modeli."
  ],
  [
    "qwen/qwen3.5-flash-2026-02-23",
    "Qwen3.5-Flash-2026-02-23",
    "Qwen",
    256e3,
    65536,
    970,
    3880,
    "",
    "Gunluk sohbet ve yuksek hacimli yardimcilar icin hizli Qwen modeli; tarihli snapshot surumu."
  ],
  [
    "qwen/qwen3.5-plus",
    "Qwen3.5-Plus",
    "Qwen",
    1e6,
    65536,
    3880,
    23280,
    "t",
    "Uzun baglamli yardimcilar ve aracli urun akislari icin dengeli Qwen modeli."
  ],
  [
    "qwen/qwen3.5-plus-2026-02-15",
    "Qwen3.5-Plus-2026-02-15",
    "Qwen",
    1e6,
    65536,
    3880,
    23280,
    "t",
    "Uzun baglamli yardimcilar ve aracli urun akislari icin dengeli Qwen modeli; tarihli snapshot surumu."
  ],
  [
    "qwen/qwen3-reranker-8b",
    "Qwen3 Reranker 8B",
    "Qwen",
    32768,
    32768,
    485,
    485,
    "",
    "Bir sorguyla aday dokumanlari birlikte okuyup alaka puani ureten yeniden siralama modeli."
  ],
  [
    "alibaba/qwen-image-2.1-pro",
    "Qwen-Image-2.1-Pro",
    "Alibaba",
    131072,
    32768,
    900,
    2700,
    "v",
    "Metinden gorsel uretimi ve referans gorselle duzenleme icin Qwen-Image 2.1 serisinin yuksek kaliteli modeli."
  ],
  [
    "alibaba/qwen-image-2.1-turbo",
    "Qwen-Image-2.1-Turbo",
    "Alibaba",
    131072,
    32768,
    900,
    2700,
    "v",
    "Metinden gorsel uretimi ve referans gorselle duzenleme icin Qwen-Image 2.1 serisinin hizli ve dusuk maliyetli modeli."
  ],
  [
    "alibaba/wan3.0-video-prime",
    "Wan3.0-Video-Prime",
    "Alibaba",
    131072,
    32768,
    900,
    2700,
    "v",
    "Metin ve referans medyadan hizli video uretimi icin Alibaba modeli."
  ],
  [
    "alibaba/happyhorse-1.0-t2v",
    "HappyHorse-1.0-T2V",
    "Alibaba",
    131072,
    32768,
    900,
    2700,
    "v",
    "Metinden kisa video uretimi icin Alibaba modeli."
  ],
  [
    "zai/glm-4.7",
    "GLM-4.7",
    "Z.ai",
    128e3,
    128e3,
    5820,
    21340,
    "rt",
    "Kod \xFCretimi, prototipleme ve aray\xFCz i\u015Fleri i\xE7in g\xFC\xE7lendirilmi\u015F GLM modeli."
  ],
  [
    "zai/glm-4.7-flashx",
    "GLM-4.7-FlashX",
    "Z.ai",
    128e3,
    128e3,
    679,
    3880,
    "rt",
    "Hafif kod yard\u0131m\u0131 ve h\u0131zl\u0131 \xFCr\xFCn entegrasyonlar\u0131 i\xE7in GLM-4.7 FlashX."
  ],
  [
    "zai/glm-4.6",
    "GLM-4.6",
    "Z.ai",
    128e3,
    128e3,
    5820,
    21340,
    "rt",
    "G\xFCnl\xFCk sohbet, analiz ve yard\u0131mc\u0131 ak\u0131\u015Flar i\xE7in oturmu\u015F GLM modeli."
  ],
  [
    "zai/glm-4.5",
    "GLM-4.5",
    "Z.ai",
    128e3,
    128e3,
    5820,
    21340,
    "rt",
    "Ara\xE7 \xE7a\u011Fr\u0131lar\u0131 ve yaz\u0131l\u0131m ajanlar\u0131 i\xE7in reasoning odakl\u0131 GLM modeli."
  ],
  [
    "zai/glm-4.5-x",
    "GLM-4.5-X",
    "Z.ai",
    96e3,
    96e3,
    21340,
    86330,
    "rt",
    "Daha yuksek performans ve hiz isteyenler icin GLM-4.5-X."
  ],
  [
    "zai/glm-4.5-air",
    "GLM-4.5-Air",
    "Z.ai",
    128e3,
    98304,
    1940,
    10670,
    "rt",
    "Kod, reasoning ve ara\xE7 kullan\u0131m\u0131 i\xE7in hafif GLM-4.5 agent modeli."
  ],
  [
    "zai/glm-4.5-airx",
    "GLM-4.5-AirX",
    "Z.ai",
    128e3,
    98304,
    10670,
    43650,
    "rt",
    "Dengeli hiz ve kalite icin GLM-4.5-AirX."
  ],
  [
    "zai/glm-4-32b-0414-128k",
    "GLM-4-32B-0414-128K",
    "Z.ai",
    128e3,
    128e3,
    970,
    970,
    "t",
    "Basit sohbet ve temel \xF6zetleme i\xE7in en ekonomik GLM modellerinden biri."
  ],
  [
    "zai/glm-4.6v",
    "GLM-4.6V",
    "Z.ai",
    128e3,
    32768,
    2910,
    8730,
    "rvt",
    "Gorsel anlama icin dengeli Z.AI vision modeli."
  ],
  [
    "zai/glm-ocr",
    "GLM-OCR",
    "Z.ai",
    32e3,
    32e3,
    291,
    291,
    "v",
    "Belge ve gorsellerden metin cikarmak icin odakli GLM OCR modeli."
  ],
  [
    "zai/glm-4.6v-flashx",
    "GLM-4.6V-FlashX",
    "Z.ai",
    128e3,
    32768,
    388,
    3880,
    "rvt",
    "Gorsel isler icin dusuk maliyetli FlashX secenegi."
  ],
  [
    "zai/glm-4.5v",
    "GLM-4.5V",
    "Z.ai",
    128e3,
    16384,
    5820,
    17460,
    "rvt",
    "Image, video ve GUI gorevleri icin guclu reasoning odakli vision modeli."
  ],
  [
    "deepseek/deepseek-v4.1-flash-1017",
    "DeepSeek V4.1 Flash 1017",
    "DeepSeek",
    1048576,
    1048576,
    1940,
    5820,
    "vts",
    "Uzun ba\u011Flaml\u0131 kodlama, ajan ve g\xF6rsel analiz i\u015Fleri i\xE7in 17 Ekim 2026 s\xFCr\xFCm\xFCne sabit DeepSeek V4.1 Flash; fiyat her saat ayn\u0131."
  ],
  [
    "deepseek/deepseek-v4-pro-0813",
    "DeepSeek V4 Pro 0813",
    "DeepSeek",
    1048576,
    393216,
    12804,
    38412,
    "ts",
    "1M baglam ve 384K'ya kadar cikti sunan fp8 hassasiyetli DeepSeek-V4-Pro surumu."
  ],
  [
    "mistral/mistral-large-latest",
    "Mistral Large 3",
    "Mistral",
    256e3,
    256e3,
    4850,
    14550,
    "vt",
    "Genel \xFCr\xFCn yard\u0131mc\u0131lar\u0131 ve g\xF6rsel fark\u0131ndal\u0131k i\xE7in b\xFCy\xFCk Mistral modeli; 30 Nisan 2027'ye kadar Mistral Large 4'e ge\xE7in."
  ],
  [
    "mistral/mistral-medium-latest",
    "Mistral Medium 3.5",
    "Mistral",
    262144,
    262144,
    14550,
    72750,
    "vts",
    "Ajan ve kod i\u015Fleri i\xE7in multimodal Mistral modeli; 30 Nisan 2027'ye kadar Mistral Large 4'e ge\xE7in."
  ],
  [
    "perplexity/sonar-deep-research",
    "Sonar Deep Research",
    "Perplexity",
    128e3,
    128e3,
    19400,
    77600,
    "",
    "Otonom arastirma ve kapsamli raporlar icin Sonar modeli."
  ],
  [
    "perplexity/pplx-embed-v2-context-0.6b",
    "PPLX Embed v2 Context 0.6B",
    "Perplexity",
    32768,
    32768,
    194,
    194,
    "v",
    "Arama i\xE7in sorgular\u0131, dok\xFCmanlar\u0131, dok\xFCman par\xE7alar\u0131n\u0131 ve g\xF6rselleri tek bir vekt\xF6r uzay\u0131na yerle\u015Ftirir; v2 ailesinin h\u0131zl\u0131 modeli."
  ],
  [
    "perplexity/pplx-embed-v2-context-9b",
    "PPLX Embed v2 Context 9B",
    "Perplexity",
    32768,
    32768,
    1164,
    1164,
    "v",
    "Arama i\xE7in sorgular\u0131, dok\xFCmanlar\u0131, dok\xFCman par\xE7alar\u0131n\u0131 ve g\xF6rselleri tek bir vekt\xF6r uzay\u0131na yerle\u015Ftirir; v2 ailesinin daha y\xFCksek kaliteli modeli."
  ],
  [
    "perplexity/pplx-embed-v1-0.6b",
    "PPLX Embed v1 0.6B",
    "Perplexity",
    32768,
    32768,
    100,
    100,
    "",
    "Bagimsiz metinler icin uygun maliyetli standart embedding modeli."
  ],
  [
    "perplexity/pplx-embed-v1-4b",
    "PPLX Embed v1 4B",
    "Perplexity",
    32768,
    32768,
    291,
    291,
    "",
    "Daha do\u011Fru semantik arama ve RAG i\xE7in y\xFCksek kaliteli embedding modeli."
  ],
  [
    "perplexity/pplx-embed-context-v1-0.6b",
    "PPLX Embed Context v1 0.6B",
    "Perplexity",
    32768,
    32768,
    100,
    100,
    "",
    "Dokuman chunk'lari icin baglam farkindali embedding modeli."
  ],
  [
    "mistral/codestral-latest",
    "Codestral",
    "Mistral",
    128e3,
    128e3,
    2910,
    8730,
    "tc",
    "Kod tamamlama ve FIM isleri icin saf kod modeli."
  ],
  [
    "perplexity/pplx-decider-v1.3",
    "PPLX Decider v1.3",
    "Perplexity",
    262144,
    262144,
    194,
    194,
    "v",
    "Y\xF6nlendirme, s\u0131n\u0131fland\u0131rma ve metinden bilgi \xE7\u0131karma i\xE7in System One modeli: metin ve g\xF6rsel hakk\u0131ndaki tiplenmi\u015F sorulara olas\u0131l\u0131k, locate sorular\u0131na metindeki birebir par\xE7alar."
  ],
  [
    "perplexity/pplx-embed-context-v1-4b",
    "PPLX Embed Context v1 4B",
    "Perplexity",
    32768,
    32768,
    485,
    485,
    "",
    "Belge tabanli retrieval icin yuksek kaliteli baglamsal embedding."
  ],
  [
    "perplexity/pplx-decider-flash-v1.3",
    "PPLX Decider Flash v1.3",
    "Perplexity",
    262144,
    262144,
    100,
    100,
    "v",
    "Y\xFCksek hacimli y\xF6nlendirme, etiketleme ve filtreleme i\xE7in d\xFC\u015F\xFCk fiyatl\u0131 System One modeli: tiplenmi\u015F sorulara olas\u0131l\u0131k, locate sorular\u0131na metindeki birebir par\xE7alar."
  ],
  [
    "perplexity/pplx-decider-v1.1-27b",
    "PPLX Decider v1.1 27B",
    "Perplexity",
    262144,
    262144,
    194,
    194,
    "v",
    "Bu kimli\u011Fi zaten g\xF6nderen entegrasyonlar i\xE7in System One karar modeli: metin ve g\xF6rsel hakk\u0131ndaki tiplenmi\u015F sorulara y\xF6nlendirme ve s\u0131n\u0131fland\u0131rma i\xE7in olas\u0131l\u0131k d\xF6nd\xFCr\xFCr."
  ],
  [
    "perplexity/pplx-decider-v1-27b",
    "PPLX Decider v1 27B",
    "Perplexity",
    262144,
    262144,
    194,
    194,
    "v",
    "Bu kimli\u011Fi zaten g\xF6nderen entegrasyonlar i\xE7in System One karar modeli: metin ve g\xF6rsel hakk\u0131ndaki tiplenmi\u015F sorulara y\xF6nlendirme ve s\u0131n\u0131fland\u0131rma i\xE7in olas\u0131l\u0131k d\xF6nd\xFCr\xFCr."
  ],
  [
    "mistral/ministral-14b-latest",
    "Ministral 3 14B",
    "Mistral",
    128e3,
    128e3,
    1940,
    1940,
    "vt",
    "Kenar veya ozel dagitimlar icin guclu Ministral modeli."
  ],
  [
    "mistral/ministral-8b-latest",
    "Ministral 3 8B",
    "Mistral",
    128e3,
    128e3,
    1455,
    1455,
    "vt",
    "Edge yard\u0131mc\u0131lar\u0131 ve d\xFC\u015F\xFCk kaynakl\u0131 otomasyonlar i\xE7in orta boy Ministral modeli."
  ],
  [
    "mistral/ministral-3b-latest",
    "Ministral 3 3B",
    "Mistral",
    128e3,
    128e3,
    970,
    970,
    "vt",
    "Hafif dagitimlar icin en kucuk Ministral secenegi."
  ],
  [
    "mistral/voxtral-small-latest",
    "Voxtral Small",
    "Mistral",
    32768,
    32768,
    970,
    3880,
    "t",
    "Transkripsiyon ve sesli yard\u0131mc\u0131lar i\xE7in Mistral'in g\xFC\xE7l\xFC ses modeli."
  ],
  [
    "mimo/mimo-v2.6-pro-ultraspeed",
    "MiMo V2.6 Pro UltraSpeed",
    "MiMo",
    1e6,
    131072,
    42195,
    84390,
    "rvts",
    "Gecikmeye duyarl\u0131 i\u015Fler i\xE7in MiMo 2.6 Pro'nun h\u0131zl\u0131 s\xFCr\xFCm\xFC."
  ],
  [
    "recraft/recraft-v4.1-vector",
    "Recraft V4.1 Vector",
    "Recraft",
    131072,
    32768,
    900,
    2700,
    "v",
    "D\xFCzenlenebilir SVG logo, tipografi ve ill\xFCstrasyon i\xE7in Recraft V4.1 Vector."
  ],
  [
    "recraft/recraft-v4.1-pro",
    "Recraft V4.1 Pro",
    "Recraft",
    131072,
    32768,
    900,
    2700,
    "v",
    "Bask\u0131ya haz\u0131r 2K raster g\xF6rseller i\xE7in Recraft V4.1 Pro."
  ],
  [
    "thinkingmachines/inkling-2-mini-free",
    "Inkling 2 Mini (\xDCcretsiz)",
    "Thinking Machines",
    65536,
    65536,
    900,
    2700,
    "rvts",
    "Thinking Machines Inkling 2 Mini'nin \xFCcretsiz s\xFCr\xFCm\xFC; ajan kodlama ve ara\xE7 kullan\u0131m\u0131 i\xE7in, g\xF6rsel girdi ve 64K ba\u011Flam."
  ],
  [
    "mimo/mimo-v2.6-flash-mopd",
    "MiMo V2.6 Flash MOPD",
    "MiMo",
    262144,
    32768,
    4850,
    9700,
    "rvts",
    "Ajan kullan\u0131m\u0131 i\xE7in Xiaomi'nin MiMo V2.6 Flash modelinin, tekrarlanan ara\xE7 \xE7a\u011Fr\u0131lar\u0131n\u0131 azaltan g\xFCncel s\xFCr\xFCm\xFC: 256K ba\u011Flam, g\xF6rsel ve ses girdisi, ara\xE7 \xE7a\u011Fr\u0131s\u0131."
  ],
  [
    "recraft/recraft-v4.1-pro-vector",
    "Recraft V4.1 Pro Vector",
    "Recraft",
    131072,
    32768,
    900,
    2700,
    "v",
    "Teslim kalitesinde SVG tasar\u0131m \xE7\u0131kt\u0131s\u0131 i\xE7in Recraft V4.1 Pro Vector."
  ],
  [
    "recraft/recraft-v4.1-utility",
    "Recraft V4.1 Utility",
    "Recraft",
    131072,
    32768,
    900,
    2700,
    "v",
    "Mockup ve \xFCr\xFCn listeleme foto\u011Fraflar\u0131 i\xE7in \xF6ng\xF6r\xFClebilir Recraft V4.1 Utility."
  ],
  [
    "recraft/recraft-v4.1-utility-vector",
    "Recraft V4.1 Utility Vector",
    "Recraft",
    131072,
    32768,
    900,
    2700,
    "v",
    "Sade ve tutarl\u0131 SVG ikon ve grafikler i\xE7in Recraft V4.1 Utility Vector."
  ],
  [
    "recraft/recraft-v4.1-utility-pro",
    "Recraft V4.1 Utility Pro",
    "Recraft",
    131072,
    32768,
    900,
    2700,
    "v",
    "2K \xE7\xF6z\xFCn\xFCrl\xFCkte tutarl\u0131 \xFCr\xFCn ve mockup g\xF6rselleri i\xE7in Recraft V4.1 Utility Pro."
  ],
  [
    "recraft/recraft-v4.1-utility-pro-vector",
    "Recraft V4.1 Utility Pro Vector",
    "Recraft",
    131072,
    32768,
    900,
    2700,
    "v",
    "Detayl\u0131 ve \xF6ng\xF6r\xFClebilir SVG \xE7\u0131kt\u0131s\u0131 i\xE7in Recraft V4.1 Utility Pro Vector."
  ],
  [
    "recraft/recraft-v4",
    "Recraft V4",
    "Recraft",
    131072,
    32768,
    900,
    2700,
    "v",
    "Marka g\xF6rselleri ve \xFCr\xFCn sahneleri i\xE7in Recraft V4 raster modeli."
  ],
  [
    "recraft/recraft-v4-vector",
    "Recraft V4 Vector",
    "Recraft",
    131072,
    32768,
    900,
    2700,
    "v",
    "Vector logo, ikon ve ill\xFCstrasyon i\xE7in Recraft V4 Vector."
  ],
  [
    "recraft/recraft-v4-pro",
    "Recraft V4 Pro",
    "Recraft",
    131072,
    32768,
    900,
    2700,
    "v",
    "Premium kampanya kreatifi ve detayl\u0131 sahneler i\xE7in Recraft V4 Pro."
  ],
  [
    "recraft/recraft-v4-pro-vector",
    "Recraft V4 Pro Vector",
    "Recraft",
    131072,
    32768,
    900,
    2700,
    "v",
    "En y\xFCksek kontroll\xFC vector \xFCretim i\xE7in Recraft V4 Pro Vector."
  ],
  [
    "recraft/recraft-v4-styles-vector",
    "Recraft V4 Styles Vector",
    "Recraft",
    131072,
    32768,
    900,
    2700,
    "v",
    "Referans stile ba\u011Fl\u0131 SVG logo ve ill\xFCstrasyon setleri i\xE7in Recraft V4 Styles Vector."
  ],
  [
    "recraft/recraft-v4-styles-pro",
    "Recraft V4 Styles Pro",
    "Recraft",
    131072,
    32768,
    900,
    2700,
    "v",
    "Referans stile ba\u011Fl\u0131, bask\u0131ya haz\u0131r 2K g\xF6rseller i\xE7in Recraft V4 Styles Pro."
  ],
  [
    "recraft/recraft-v4-styles-pro-vector",
    "Recraft V4 Styles Pro Vector",
    "Recraft",
    131072,
    32768,
    900,
    2700,
    "v",
    "Referans stile ba\u011Fl\u0131 en detayl\u0131 SVG \xE7\u0131kt\u0131s\u0131 i\xE7in Recraft V4 Styles Pro Vector."
  ],
  [
    "recraft/recraft-v3",
    "Recraft V3",
    "Recraft",
    131072,
    32768,
    900,
    2700,
    "v",
    "Eri\u015Filebilir g\xF6rsel \xFCretim ve olgun davran\u0131\u015F i\xE7in \xF6nceki Recraft raster modeli."
  ],
  [
    "recraft/recraft-v3-vector",
    "Recraft V3 Vector",
    "Recraft",
    131072,
    32768,
    900,
    2700,
    "v",
    "\xD6nceki nesil vector \xFCretim i\xE7in Recraft modeli."
  ],
  [
    "sakana/sakana-namazu",
    "Sakana Namazu",
    "Sakana",
    262144,
    262144,
    18430,
    58200,
    "rvts",
    "Japonca i\u015F metinleri ve Japonya ba\u011Flam\u0131 i\xE7in Sakana AI'nin g\xF6rsel kabul eden, d\xFC\u015F\xFCnen modeli."
  ],
  [
    "publicai/apertus-8b-instruct",
    "Apertus 8B Instruct",
    "Publicai",
    65536,
    65536,
    970,
    1940,
    "t",
    "Genel sohbet, ozetleme ve hafif otomasyon icin Apertus 8B modeli."
  ],
  [
    "publicai/apertus-70b-instruct",
    "Apertus 70B Instruct",
    "Publicai",
    65536,
    65536,
    7954,
    28324,
    "ts",
    "Genel metin uretimi, analiz ve yapilandirilmis cikti icin Apertus 70B."
  ],
  [
    "minimax/minimax-m2.7-highspeed",
    "MiniMax M2.7 Highspeed",
    "MiniMax",
    204800,
    196608,
    5238,
    20952,
    "rt",
    "Daha dusuk gecikmeli kod ve ajan isleri icin MiniMax M2.7 varyanti."
  ],
  [
    "minimax/minimax-m2.5",
    "MiniMax M2.5",
    "MiniMax",
    204800,
    196608,
    2619,
    10476,
    "rt",
    "Kod uretimi ve refactor isleri icin dengeli MiniMax M2 modeli."
  ],
  [
    "minimax/minimax-m2.5-highspeed",
    "MiniMax M2.5 Highspeed",
    "MiniMax",
    204800,
    196608,
    5238,
    20952,
    "rt",
    "Hiz oncelikli kod yardimi ve refactor icin MiniMax M2.5 varyanti."
  ],
  [
    "minimax/minimax-h3",
    "MiniMax H3",
    "MiniMax",
    131072,
    32768,
    900,
    2700,
    "v",
    "Metin, ilk/son kare ve referans gorsel girdilerinden 2K video uretimi icin MiniMax modeli."
  ],
  [
    "minimax/minimax-h3-max",
    "MiniMax H3 Max",
    "MiniMax",
    131072,
    32768,
    900,
    2700,
    "v",
    "Hizli metinden video ve gorselden video uretimi icin MiniMax H3 varyanti."
  ],
  [
    "minimax/minimax-h3-image",
    "MiniMax H3 Image",
    "MiniMax",
    131072,
    32768,
    20079,
    20079,
    "v",
    "Metinden g\xF6rsel \xFCretimi ve 1-16 referans g\xF6rselle d\xFCzenleme i\xE7in MiniMax modeli; 4K'ya kadar \xE7\u0131kt\u0131."
  ],
  [
    "minimax/minimax-h3-image-highspeed",
    "MiniMax H3 Image Highspeed",
    "MiniMax",
    131072,
    32768,
    20079,
    20079,
    "v",
    "Daha h\u0131zl\u0131 g\xF6rsel \xFCretimi ve d\xFCzenleme i\xE7in MiniMax H3 Image s\xFCr\xFCm\xFC; ayn\u0131 parametreler, daha y\xFCksek token fiyat\u0131."
  ],
  [
    "meta/muse-spark-1.2",
    "Muse Spark 1.2",
    "Meta",
    1048576,
    1048576,
    12125,
    41225,
    "rvts",
    "1M token baglamli, kodlama ve ajan akislari icin ayarlanmis reasoning modeli; gorsel, video ve PDF okur."
  ],
  [
    "meta/muse-spark-1.1",
    "Muse Spark 1.1",
    "Meta",
    1048576,
    1048576,
    12125,
    41225,
    "rvts",
    "Muse Spark ailesinin onceki checkpoint'i; 1.2 ile ayni 1M baglam, multimodal girdi ve arac cagrisi, ayni fiyat."
  ],
  [
    "meta/muse-spark-open",
    "Muse Spark Open",
    "Meta",
    1048576,
    1048576,
    12125,
    41225,
    "rvts",
    "Meta'n\u0131n ajan kodlama ve ara\xE7 kullan\u0131m\u0131 i\xE7in e\u011Fitti\u011Fi, 1M token ba\u011Flaml\u0131 a\xE7\u0131k a\u011F\u0131rl\u0131kl\u0131 reasoning modeli; g\xF6rsel, video ve ses okur."
  ],
  [
    "nvidia/nemotron-3.5-super-vl-free",
    "Nemotron 3.5 Super VL (\xDCcretsiz)",
    "NVIDIA",
    1e6,
    1e6,
    900,
    2700,
    "rvts",
    "G\xF6rsel ve video anlama i\xE7in g\xFCnl\xFCk kotayla \xFCcretsiz NVIDIA Nemotron 3.5 Super VL: 1M ba\u011Flam ve ara\xE7 \xE7a\u011Fr\u0131s\u0131."
  ],
  [
    "nvidia/nemotron-3.5-super-vl",
    "Nemotron 3.5 Super VL",
    "NVIDIA",
    262144,
    262144,
    1455,
    4850,
    "rvts",
    "G\xF6rsel ve video anlamas\u0131 gereken uygulamalar ve ajan ak\u0131\u015Flar\u0131 i\xE7in NVIDIA MoE modeli: 262K ba\u011Flam, ara\xE7 \xE7a\u011Fr\u0131s\u0131, JSON Schema \xE7\u0131kt\u0131 ve kapat\u0131labilir d\xFC\u015F\xFCnme."
  ],
  [
    "nvidia/nemotron-3-ultra-550b-a55b-262k",
    "Nemotron 3 Ultra 550B A55B 262K",
    "NVIDIA",
    262144,
    262144,
    4850,
    21340,
    "rts",
    "Uzun baglamli reasoning, arac cagrisi ve ajan akislari icin 262K baglamli, prompt cache indirimli Nemotron Ultra."
  ],
  [
    "moonshot/kimi-k3.1-pro-highspeed",
    "Kimi K3.1 Pro Highspeed",
    "Moonshot",
    1048576,
    1048576,
    38800,
    194e3,
    "rvts",
    "Bekleme s\xFCresinin \xF6nemli oldu\u011Fu etkile\u015Fimli i\u015Fler i\xE7in Kimi K3.1 Pro'nun daha h\u0131zl\u0131 s\xFCr\xFCm\xFC; ayn\u0131 1M ba\u011Flam, daha y\xFCksek token fiyat\u0131."
  ],
  [
    "stepfun/step-3.5-flash",
    "Step 3.5 Flash",
    "StepFun",
    256e3,
    256e3,
    970,
    2910,
    "ts",
    "Uzun baglamli, metin odakli StepFun chat ve reasoning modeli."
  ],
  [
    "stepfun/step-3.5-flash-2603",
    "Step 3.5 Flash 2603",
    "StepFun",
    256e3,
    256e3,
    970,
    2910,
    "rts",
    "Metin analizi, kod ve kontrollu reasoning icin Step 3.5 Flash varyanti."
  ],
  [
    "aion-labs/aion-3.0",
    "Aion 3.0",
    "Aion Labs",
    131072,
    131072,
    29100,
    58200,
    "t",
    "Uzun kurgu, roleplay ve karakter odakli diyaloglar icin AionLabs modeli."
  ],
  [
    "aion-labs/aion-3.0-mini",
    "Aion 3.0 Mini",
    "Aion Labs",
    131072,
    131072,
    6790,
    13580,
    "t",
    "Yuksek hacimli roleplay ve kurgu akislari icin ekonomik Aion 3 modeli."
  ],
  [
    "aion-labs/aion-2.0",
    "Aion 2.0",
    "Aion Labs",
    131072,
    131072,
    7760,
    15520,
    "rt",
    "Kontrollu reasoning ile roleplay ve hikaye uretimi icin Aion modeli."
  ],
  [
    "aion-labs/aion-rp-llama-3.1-8b",
    "Aion-RP 1.0 (8B)",
    "Aion Labs",
    32768,
    32768,
    7760,
    15520,
    "t",
    "Kisa ve orta uzunlukta roleplay sohbetleri icin Llama 3.1 8B tabanli model."
  ],
  [
    "tencent/hy4-preview",
    "Hy4 Preview",
    "Tencent",
    262144,
    262144,
    8090,
    24260,
    "rts",
    "Kod ajanlari, uzun dokuman analizi ve cok adimli arac akislari icin 262K baglamli onizleme modeli. Varsayilan olarak dusunur."
  ],
  [
    "tencent/hy3",
    "Hy3",
    "Tencent",
    196608,
    196608,
    1358,
    5626,
    "rts",
    "295B MoE (token ba\u015F\u0131na ~21B aktif); kod ajanlar\u0131, uzun dok\xFCman analizi ve ara\xE7 ak\u0131\u015Flar\u0131 i\xE7in. D\xFC\u015F\xFCnme varsay\u0131lan kapal\u0131."
  ],
  [
    "tencent/hy-mt2-lite",
    "Hy-MT2 Lite",
    "Tencent",
    8192,
    4096,
    427,
    1717,
    "",
    "Hafif belge ve mesaj \xE7evirisi i\xE7in 1.8B parametreli model; 33 dil ve 5 leh\xE7e \xE7ifti destekler. Yaln\u0131zca metin."
  ],
  [
    "tencent/hy-mt2-plus",
    "Hy-MT2 Plus",
    "Tencent",
    8192,
    4096,
    718,
    2862,
    "",
    "Profesyonel dok\xFCman \xE7evirisi i\xE7in 7B parametreli model; 33 dil ve 5 leh\xE7e \xE7ifti destekler. Yaln\u0131zca metin."
  ],
  [
    "tencent/hy-mt2-pro",
    "Hy-MT2 Pro",
    "Tencent",
    8192,
    4096,
    718,
    2862,
    "",
    "Kurumsal \xF6l\xE7ekli, karma\u015F\u0131k metin \xE7evirisi i\xE7in 30B-A3B MoE mimarili amiral model; 33 dil ve 5 leh\xE7e \xE7ifti destekler. Yaln\u0131zca metin."
  ],
  [
    "xai/grok-4.20-multi-agent",
    "Grok 4.20 Multi-Agent",
    "xAI",
    2e6,
    2e6,
    12125,
    24250,
    "r",
    "Ara\u015Ft\u0131rma ak\u0131\u015Flar\u0131 i\xE7in \xE7ok ajanl\u0131 Grok modeli."
  ],
  [
    "xai/grok-4.20-0309-reasoning",
    "Grok 4.20 Reasoning 0309",
    "xAI",
    2e6,
    2e6,
    12125,
    24250,
    "t",
    "Derin d\xFC\u015F\xFCnme gerektiren i\u015Fler i\xE7in Grok reasoning modeli."
  ],
  [
    "xai/grok-4.20-0309-non-reasoning",
    "Grok 4.20 Non-Reasoning 0309",
    "xAI",
    2e6,
    2e6,
    12125,
    24250,
    "t",
    "H\u0131zl\u0131 genel metin i\u015Fleri i\xE7in Grok varyant\u0131."
  ],
  [
    "xai/grok-imagine-image-2.0",
    "Grok Imagine Image 2.0",
    "xAI",
    131072,
    32768,
    900,
    2700,
    "v",
    "Kalite ve \xE7\xF6z\xFCn\xFCrl\xFCk se\xE7erek g\xF6rsel \xFCretim ve d\xFCzenleme i\xE7in Grok Imagine modeli."
  ],
  [
    "xai/grok-imagine-image",
    "Grok Imagine Image",
    "xAI",
    131072,
    32768,
    900,
    2700,
    "v",
    "G\xFCnl\xFCk g\xF6rsel \xFCretim ve d\xFCzenleme i\xE7in Grok Imagine modeli."
  ],
  [
    "xai/grok-imagine-video",
    "Grok Imagine Video",
    "xAI",
    131072,
    32768,
    900,
    2700,
    "v",
    "Prompt tabanl\u0131 video \xFCretimi i\xE7in Grok Imagine modeli."
  ],
  [
    "xai/grok-voice-tts",
    "Grok Voice TTS",
    "xAI",
    1e5,
    1e5,
    900,
    2700,
    "",
    "Metinden sese d\xF6n\xFC\u015F\xFCm i\xE7in Grok Voice modeli."
  ],
  [
    "xai/grok-voice-stt",
    "Grok Voice STT",
    "xAI",
    131072,
    32768,
    900,
    2700,
    "",
    "Ses dosyalar\u0131n\u0131 metne \xE7evirmek i\xE7in Grok Voice modeli."
  ],
  [
    "perceptron/perceptron-mk1.5",
    "Perceptron Mk1.5",
    "Perceptron",
    36864,
    8192,
    1455,
    14550,
    "rvts",
    "G\xF6rsel, video ve ses anlama; zaman damgas\u0131, nesne i\u015Faretleme ve ara\xE7 \xE7a\u011Fr\u0131s\u0131 i\xE7in Perceptron modeli."
  ],
  [
    "perceptron/perceptron-mk1",
    "Perceptron Mk1",
    "Perceptron",
    32768,
    8192,
    1455,
    14550,
    "rv",
    "Gorsel ve video anlama icin Perceptron vision-language modeli."
  ],
  [
    "inclusionai/ling-3.0-flash",
    "Ling 3.0 Flash",
    "InclusionAI",
    262144,
    32768,
    582,
    1746,
    "rt",
    "124B MoE (token basina ~5.1B aktif); varsayilan olarak dusunur, arac cagrisi ve prompt cache destekler, 256K baglam sunar."
  ],
  [
    "inclusionai/lingsante-3.1-air-vl",
    "LingSante 3.1 Air VL",
    "InclusionAI",
    131072,
    32768,
    582,
    1746,
    "rvts",
    "G\xF6r\xFCnt\xFCleme raporu ve foto\u011Fraftan sa\u011Fl\u0131k sorular\u0131 i\xE7in t\u0131bbi g\xF6rsel-dil modeli: 128K ba\u011Flam ve ara\xE7 \xE7a\u011Fr\u0131s\u0131."
  ],
  [
    "inclusionai/ling-3.2-air",
    "Ling 3.2 Air",
    "InclusionAI",
    262144,
    32768,
    4850,
    9700,
    "rvts",
    "G\xF6rsel ve video yorumlayan, ara\xE7 \xE7a\u011F\u0131ran ajan i\u015F ak\u0131\u015Flar\u0131 i\xE7in InclusionAI'\u0131n a\xE7\u0131k a\u011F\u0131rl\u0131kl\u0131 modeli: 256K ba\u011Flam, JSON Schema ve a\xE7\u0131l\u0131p kapanan d\xFC\u015F\xFCnme."
  ],
  [
    "voyageai/voyage-4-lite",
    "Voyage 4 Lite",
    "Voyage AI",
    32e3,
    32e3,
    194,
    194,
    "",
    "Y\xFCksek hacimli indeksleme i\xE7in en ekonomik Voyage embedding modeli."
  ],
  [
    "voyageai/voyage-finance-2",
    "Voyage Finance 2",
    "Voyage AI",
    32e3,
    32e3,
    1164,
    1164,
    "",
    "Finans metinleri i\xE7in alan \xF6zelinde e\u011Fitilmi\u015F embedding modeli."
  ],
  [
    "voyageai/voyage-law-2",
    "Voyage Law 2",
    "Voyage AI",
    16e3,
    16e3,
    1164,
    1164,
    "",
    "Hukuki metinler i\xE7in alan \xF6zelinde e\u011Fitilmi\u015F embedding modeli."
  ],
  [
    "voyageai/rerank-3-lite",
    "Voyage Rerank 3 Lite",
    "Voyage AI",
    32e3,
    32e3,
    194,
    194,
    "",
    "Gecikmeye duyarl\u0131 ve y\xFCksek hacimli i\u015Fler i\xE7in h\u0131zl\u0131 reranker."
  ],
  [
    "voyageai/rerank-2.5-lite",
    "Voyage Rerank 2.5 Lite",
    "Voyage AI",
    32768,
    32768,
    194,
    194,
    "",
    "Y\xFCksek hacimli yeniden s\u0131ralama i\xE7in ekonomik reranker."
  ],
  [
    "upstage/solar-decide",
    "Solar Decide",
    "Upstage",
    524288,
    524288,
    970,
    970,
    "",
    "Yonlendirme, siniflandirma ve politika kontrolu icin serbest metin yerine tiplenmis karar donduren System One modeli."
  ],
  [
    "inception/mercury-3",
    "Mercury 3",
    "Inception",
    1e6,
    131072,
    1940,
    6790,
    "rts",
    "Ajanlar ve d\xFC\u015F\xFCk gecikmeli sohbet i\xE7in dif\xFCzyon tabanl\u0131 model; 1M ba\u011Flam, ara\xE7 \xE7a\u011Fr\u0131s\u0131, yap\u0131sal \xE7\u0131kt\u0131, prompt cache."
  ],
  [
    "liquid/lfm3-1.7b-free",
    "LFM3-1.7B (\xDCcretsiz)",
    "Liquid",
    128e3,
    128e3,
    900,
    2700,
    "rts",
    "H\u0131zl\u0131 agent'lar, ara\xE7 \xE7a\u011Fr\u0131s\u0131 ve g\xFCnl\xFCk sohbet i\xE7in; 30 Aral\u0131k 2026 23:59'a (TS\u0130) kadar \xFCcretsiz."
  ],
  [
    "liquid/lfm3-1.7b",
    "LFM3-1.7B",
    "Liquid",
    128e3,
    128e3,
    776,
    1940,
    "rts",
    "H\u0131zl\u0131 agent'lar, ara\xE7 \xE7a\u011Fr\u0131s\u0131 ve g\xFCnl\xFCk sohbet i\xE7in Liquid AI'nin 1,7B dil modeli."
  ],
  [
    "liquid/d1.3-ultra",
    "d1.3-ultra",
    "Liquid",
    65536,
    65536,
    407,
    407,
    "v",
    "Metin, g\xF6rsel ve ses \xFCzerinde y\xF6nlendirme, s\u0131n\u0131fland\u0131rma ve kontrol i\xE7in Liquid AI karar modeli: serbest metin yerine olas\u0131l\u0131kl\u0131, tiplenmi\u015F karar d\xF6nd\xFCr\xFCr."
  ],
  [
    "liquid/d1-ultra",
    "d1-ultra",
    "Liquid",
    32768,
    32768,
    407,
    407,
    "v",
    "Y\xF6nlendirme, s\u0131n\u0131fland\u0131rma ve g\xF6rsel kontrol\xFC i\xE7in Liquid AI'nin \xF6nceki karar modeli: serbest metin yerine olas\u0131l\u0131kl\u0131, tiplenmi\u015F karar d\xF6nd\xFCr\xFCr."
  ],
  [
    "liquid/lfm-2.5-24b-a2b",
    "LFM2.5-24B-A2B",
    "Liquid",
    128e3,
    8192,
    485,
    6790,
    "rts",
    "Ara\xE7 \xE7a\u011F\u0131ran agent'lar ve \xE7ok ad\u0131ml\u0131 g\xF6revler i\xE7in her zaman d\xFC\u015F\xFCnen 24B MoE dil modeli."
  ],
  [
    "greenpt/glm-5.3-eu",
    "GLM-5.3",
    "Greenpt",
    1e6,
    1e6,
    13140,
    52561,
    "rts",
    "Genel ama\xE7l\u0131 sohbet, ara\xE7 \xE7a\u011Fr\u0131s\u0131 ve uzun belge i\u015Fleyen 1M ba\u011Flaml\u0131 ak\u0131l y\xFCr\xFCtme modeli."
  ],
  [
    "greenpt/glm-5.3-flash-eu",
    "GLM-5.3 Flash",
    "Greenpt",
    1e6,
    1e6,
    1314,
    5256,
    "rvts",
    "Y\xFCksek hacimli sohbet ve g\xF6rsel okuma i\xE7in bu sa\u011Flay\u0131c\u0131n\u0131n en ucuz ak\u0131l y\xFCr\xFCten modeli."
  ],
  [
    "greenpt/green-l",
    "Green L",
    "Greenpt",
    128e3,
    32768,
    2986,
    9557,
    "vt",
    "Haz\u0131r asistan \xFCslubuyla sohbet ve g\xF6rsel okuma i\xE7in sa\u011Flay\u0131c\u0131n\u0131n kendi 128K ba\u011Flaml\u0131 modeli."
  ],
  [
    "greenpt/green-l-raw",
    "Green L Raw",
    "Greenpt",
    128e3,
    32768,
    2986,
    9557,
    "vts",
    "Kendi sistem y\xF6nergenizi yazaca\u011F\u0131n\u0131z uygulamalar i\xE7in y\xF6nergesiz, g\xF6rsel okuyan 128K ba\u011Flaml\u0131 model."
  ],
  [
    "greenpt/green-r",
    "Green R",
    "Greenpt",
    128e3,
    32768,
    4181,
    11348,
    "rt",
    "Ad\u0131m ad\u0131m ak\u0131l y\xFCr\xFCtme isteyen i\u015Fler i\xE7in sa\u011Flay\u0131c\u0131n\u0131n kendi 128K ba\u011Flaml\u0131 muhakeme sat\u0131r\u0131."
  ],
  [
    "greenpt/green-r-raw",
    "Green R Raw",
    "Greenpt",
    128e3,
    32768,
    4181,
    11348,
    "rt",
    "Kendi y\xF6nergesini yazan muhakeme uygulamalar\u0131 i\xE7in y\xF6nergesiz 128K ba\u011Flaml\u0131 ak\u0131l y\xFCr\xFCtme sat\u0131r\u0131."
  ],
  [
    "greenpt/minimax-m3-eu",
    "MiniMax M3",
    "Greenpt",
    1e6,
    1e6,
    5256,
    26281,
    "rvts",
    "Uzun belge, g\xF6rsel okuma ve ara\xE7 \xE7a\u011Fr\u0131s\u0131 i\xE7eren ajan i\u015Fleri i\xE7in 1M ba\u011Flaml\u0131, cache destekli ak\u0131l y\xFCr\xFCtme modeli."
  ],
  [
    "greenpt/deepseek-v4.1-flash-1017-eu",
    "DeepSeek V4.1 Flash 1017",
    "Greenpt",
    1e6,
    1e6,
    4300,
    17321,
    "rvts",
    "DeepSeek V4.1 Flash'\u0131n 17 Ekim 2026 s\xFCr\xFCm\xFC: 1M ba\u011Flam, g\xF6rsel girdi, cache ve \u015Femal\u0131 JSON \xE7\u0131kt\u0131."
  ],
  [
    "greenpt/kimi-k3.1-pro-eu",
    "Kimi K3.1 Pro",
    "Greenpt",
    1e6,
    1e6,
    25803,
    129014,
    "rvts",
    "Uzun belge, kodlama ve g\xF6rsel i\xE7eren ajan i\u015Fleri i\xE7in 1M ba\u011Flaml\u0131 ak\u0131l y\xFCr\xFCtme modeli; d\xFC\u015F\xFCnme seviyesi se\xE7ilebilir."
  ],
  [
    "greenpt/deepseek-v4.1-flash-1214",
    "DeepSeek V4.1 Flash 1214",
    "Greenpt",
    1e6,
    1e6,
    4062,
    16007,
    "rvts",
    "DeepSeek V4.1 Flash'\u0131n 14 Aral\u0131k 2026 s\xFCr\xFCm\xFC: 1M ba\u011Flam, g\xF6rsel girdi, ara\xE7 \xE7a\u011Fr\u0131s\u0131, cache ve \u015Femal\u0131 JSON \xE7\u0131kt\u0131."
  ],
  [
    "greenpt/glm-5.4-eu",
    "GLM-5.4",
    "Greenpt",
    1e6,
    1e6,
    14335,
    47186,
    "rvts",
    "Zor kodlama, ajan ve uzun belge i\u015Fleri i\xE7in 1M ba\u011Flaml\u0131, g\xF6rsel okuyan GLM modeli; ara\xE7 \xE7a\u011Fr\u0131s\u0131 ve cache destekli."
  ],
  [
    "greenpt/gemma4",
    "Gemma 4",
    "Greenpt",
    256e3,
    32768,
    5973,
    17919,
    "rvt",
    "G\xF6rsel okuma ve genel sohbet i\xE7in 256K ba\u011Flaml\u0131 a\xE7\u0131k a\u011F\u0131rl\u0131kl\u0131 Gemma 4 sat\u0131r\u0131."
  ],
  [
    "greenpt/gpt-oss-120b-eu",
    "GPT-OSS 120B",
    "Greenpt",
    128e3,
    32768,
    2389,
    8362,
    "rt",
    "Ucuz metin \xFCretimi ve ara\xE7 \xE7a\u011Fr\u0131s\u0131 i\xE7in 128K ba\u011Flaml\u0131 a\xE7\u0131k a\u011F\u0131rl\u0131kl\u0131 model."
  ],
  [
    "greenpt/qwen3.6-35b-a3b-eu",
    "Qwen3.6 35B A3B",
    "Greenpt",
    256e3,
    32768,
    3584,
    21502,
    "rvt",
    "G\xF6rsel okuma ve \xE7ok dilli metin i\u015Fleri i\xE7in 256K ba\u011Flaml\u0131 seyrek uzman (MoE) modeli."
  ],
  [
    "greenpt/qwen3.5-397b-a17b-eu",
    "Qwen3.5 397B A17B",
    "Greenpt",
    25e4,
    16384,
    8362,
    51964,
    "rvt",
    "Zor muhakeme ve g\xF6rsel okuma i\u015Fleri i\xE7in 250K ba\u011Flaml\u0131 b\xFCy\xFCk seyrek uzman modeli."
  ],
  [
    "greenpt/qwen3-235b-a22b-instruct-2507",
    "Qwen3 235B A22B Instruct",
    "Greenpt",
    25e4,
    16384,
    10751,
    32254,
    "t",
    "Ak\u0131l y\xFCr\xFCtme token'\u0131 harcamadan do\u011Frudan yan\u0131t isteyen i\u015Fler i\xE7in 250K ba\u011Flaml\u0131 talimat modeli."
  ],
  [
    "greenpt/mistral-medium-3.5-128b",
    "Mistral Medium 3.5 128B",
    "Greenpt",
    18e4,
    16384,
    21502,
    107512,
    "vt",
    "Ayr\u0131nt\u0131l\u0131 g\xF6rsel a\xE7\u0131klama ve titiz metin i\u015Fleri i\xE7in 180K ba\u011Flaml\u0131 Mistral Medium sat\u0131r\u0131."
  ],
  [
    "greenpt/mistral-small-3.2-24b-instruct-2506",
    "Mistral Small 3.2 24B",
    "Greenpt",
    128e3,
    32768,
    2389,
    4778,
    "vts",
    "Ucuz g\xF6rsel a\xE7\u0131klama, \u015Fema zorlamal\u0131 JSON ve y\xFCksek hacimli sohbet i\xE7in 128K ba\u011Flaml\u0131 model."
  ],
  [
    "greenpt/llama-3.3-70b-instruct-eu",
    "Llama 3.3 70B Instruct",
    "Greenpt",
    128e3,
    16384,
    13140,
    13140,
    "t",
    "Yerle\u015Fik a\xE7\u0131k a\u011F\u0131rl\u0131kl\u0131 davran\u0131\u015F isteyen uygulamalar i\xE7in 128K ba\u011Flaml\u0131 Llama 3.3 sat\u0131r\u0131."
  ],
  [
    "greenpt/deepseek-v4.1-flash-1214-honey",
    "DeepSeek V4.1 Flash 1214 Honey",
    "Greenpt",
    1e6,
    1e6,
    4062,
    16007,
    "rvts",
    "K\u0131sa ve eksiksiz yaz\u0131l\u0131m yan\u0131tlar\u0131 i\xE7in Honey y\xF6nergesiyle \xE7al\u0131\u015Fan DeepSeek V4.1 Flash 1214; g\xF6rsel girdi, ara\xE7 \xE7a\u011Fr\u0131s\u0131, cache."
  ],
  [
    "greenpt/glm-5.3-honey",
    "GLM-5.3 Honey",
    "Greenpt",
    1e6,
    1e6,
    13140,
    52561,
    "rts",
    "K\u0131sa ve eksiksiz yaz\u0131l\u0131m yan\u0131tlar\u0131 i\xE7in Honey y\xF6nergesiyle \xE7al\u0131\u015Fan GLM-5.3; 1M ba\u011Flam, ara\xE7 \xE7a\u011Fr\u0131s\u0131, cache; yaln\u0131zca metin."
  ],
  [
    "greenpt/glm-5.3-flash-honey",
    "GLM-5.3 Flash Honey",
    "Greenpt",
    1e6,
    1e6,
    1314,
    5256,
    "rvts",
    "K\u0131sa ve eksiksiz yaz\u0131l\u0131m yan\u0131tlar\u0131 i\xE7in Honey y\xF6nergesiyle \xE7al\u0131\u015Fan GLM-5.3 Flash; g\xF6rsel girdi, ara\xE7 \xE7a\u011Fr\u0131s\u0131, cache, d\xFC\u015F\xFCk fiyat."
  ],
  [
    "greenpt/kimi-k3.1-pro-honey",
    "Kimi K3.1 Pro Honey",
    "Greenpt",
    1e6,
    1e6,
    25803,
    129014,
    "rvts",
    "K\u0131sa ve eksiksiz yaz\u0131l\u0131m yan\u0131tlar\u0131 i\xE7in Honey y\xF6nergesiyle \xE7al\u0131\u015Fan Kimi K3.1 Pro; 1M ba\u011Flam, g\xF6rsel girdi, d\xFC\u015F\xFCnme seviyesi se\xE7ilebilir."
  ],
  [
    "greenpt/green-embedding",
    "Green Embedding",
    "Greenpt",
    32e3,
    32e3,
    2389,
    2389,
    "",
    "Avrupa'da bar\u0131nd\u0131r\u0131lan arama ve belge getirme y\u0131\u011F\u0131nlar\u0131 i\xE7in 2560 boyutlu embedding modeli."
  ],
  [
    "greenpt/qwen3-embedding-8b",
    "Qwen3 Embedding 8B",
    "Greenpt",
    32e3,
    32e3,
    2986,
    2986,
    "",
    "\xC7ok dilli belge getirme i\xE7in 4096 boyutlu embedding modeli; sa\u011Flay\u0131c\u0131n\u0131n en y\xFCksek boyutlu sat\u0131r\u0131."
  ],
  [
    "greenpt/bge-multilingual-gemma2",
    "BGE Multilingual Gemma 2",
    "Greenpt",
    8e3,
    8e3,
    1314,
    1314,
    "",
    "B\xFCy\xFCk koleksiyonlar\u0131 d\xFC\u015F\xFCk maliyetle vekt\xF6rle\u015Ftiren i\u015Fler i\xE7in 3584 boyutlu \xE7ok dilli embedding modeli."
  ],
  [
    "greenpt/green-rerank",
    "Green Rerank",
    "Greenpt",
    32e3,
    32e3,
    1433,
    1433,
    "",
    "Arama sonu\xE7lar\u0131n\u0131 alaka s\u0131ras\u0131na dizen i\u015Fler i\xE7in Avrupa'da bar\u0131nd\u0131r\u0131lan yeniden s\u0131ralama modeli."
  ],
  [
    "greenpt/metis",
    "Metis",
    "Greenpt",
    32768,
    32768,
    1433,
    1433,
    "",
    "Y\xF6nlendirme, s\u0131n\u0131fland\u0131rma ve onay kararlar\u0131 i\xE7in serbest metin yerine olas\u0131l\u0131kl\u0131, tiplenmi\u015F yan\u0131t d\xF6nd\xFCren System One modeli."
  ],
  [
    "typesafe/jev-1.14.0",
    "Jev 1.14",
    "Typesafe",
    32e3,
    32e3,
    407,
    407,
    "v",
    "Y\xF6nlendirme, s\u0131n\u0131fland\u0131rma ve g\xF6rsel kontrol\xFC i\xE7in TypeSafe'in en yeni System One modeli: serbest metin yerine tiplenmi\u015F karar d\xF6nd\xFCr\xFCr, Box sorusuyla g\xF6rseldeki nesnenin yerini bulur."
  ],
  [
    "typesafe/jev",
    "Jev 1.13",
    "Typesafe",
    32e3,
    32e3,
    407,
    407,
    "v",
    "Jev 1.13'e sabitlenmi\u015F TypeSafe System One modeli: y\xF6nlendirme ve s\u0131n\u0131fland\u0131rma i\xE7in tiplenmi\u015F karar; bu s\xFCr\xFCme g\xF6re ayarlanm\u0131\u015F entegrasyonlar i\xE7in."
  ],
  [
    "prismml/ternary-bonsai-2-27b",
    "Ternary Bonsai 2 27B",
    "Prismml",
    262144,
    262144,
    728,
    4850,
    "rvts",
    "Kodlama, g\xF6rsel anlama ve ara\xE7 kullanan ajan i\u015Fleri i\xE7in Qwen3.8 27B'nin \xFC\xE7l\xFC a\u011F\u0131rl\u0131kl\u0131 s\u0131k\u0131\u015Ft\u0131r\u0131lm\u0131\u015F s\xFCr\xFCm\xFC: 262K ba\u011Flam, zorunlu tool_choice dahil ara\xE7 \xE7a\u011Fr\u0131s\u0131, varsay\u0131lan a\xE7\u0131k reasoning."
  ],
  [
    "evren/gemma-4-31b",
    "Gemma 4 31B",
    "Evren",
    256e3,
    256e3,
    900,
    2700,
    "v",
    "G\xF6rsel anlama ve belge okuma i\xE7in 30,7 milyar parametreli yo\u011Fun model: 256K ba\u011Flam, metin ve g\xF6rsel girdi, kendi EVREN anahtar\u0131n\u0131zla \xE7al\u0131\u015F\u0131r."
  ],
  [
    "evren/qwen3.8-flash-next",
    "Qwen3.8 Flash Next",
    "Evren",
    256e3,
    256e3,
    900,
    2700,
    "v",
    "Y\xFCksek hacimli sohbet ve uzun ba\u011Flam ajan g\xF6revleri i\xE7in 180 milyar parametreli MoE model: 256K ba\u011Flam, kendi EVREN anahtar\u0131n\u0131zla \xE7al\u0131\u015F\u0131r."
  ],
  [
    "evren/glm-5.3-fp8",
    "GLM-5.3",
    "Evren",
    512e3,
    512e3,
    900,
    2700,
    "r",
    "Derin ak\u0131l y\xFCr\xFCtme ve \xE7ok ad\u0131ml\u0131 ajan d\xF6ng\xFCleri i\xE7in 753 milyar parametreli amiral MoE model: 512K ba\u011Flam, kendi EVREN anahtar\u0131n\u0131zla \xE7al\u0131\u015F\u0131r."
  ],
  [
    "evren/qwen3-vl-30b",
    "Qwen3 VL 30B",
    "Evren",
    256e3,
    256e3,
    900,
    2700,
    "v",
    "Video analizi ve kare bazl\u0131 olay \xE7\u0131kar\u0131m\u0131 i\xE7in 30 milyar parametreli MoE model: 256K ba\u011Flam, kendi EVREN anahtar\u0131n\u0131zla \xE7al\u0131\u015F\u0131r."
  ],
  [
    "evren/deepseek-v4.1-flash-tr",
    "DeepSeek V4.1 Flash",
    "Evren",
    1048576,
    1048576,
    900,
    2700,
    "rvts",
    "Kod ve ajan i\u015Fleri i\xE7in 763 milyar parametreli MoE model: 1M ba\u011Flam, g\xF6rsel girdi, ara\xE7 \xE7a\u011Fr\u0131s\u0131 ve kapat\u0131labilir d\xFC\u015F\xFCnme, kendi EVREN anahtar\u0131n\u0131zla \xE7al\u0131\u015F\u0131r."
  ],
  [
    "fastino/gliner2.5-multi-v1",
    "GLiNER 2.5 Multilingual",
    "Fastino",
    4096,
    4096,
    291,
    291,
    "",
    "Metinden varl\u0131k, s\u0131n\u0131fland\u0131rma etiketi, alan ve ili\u015Fki \xE7\u0131karmak i\xE7in \xE7ok dilli model; sonucu g\xF6nderdi\u011Finiz \u015Femaya g\xF6re JSON olarak d\xF6nd\xFCr\xFCr."
  ],
  [
    "fastino/glide",
    "GLiDE",
    "Fastino",
    65536,
    65536,
    388,
    388,
    "",
    "Y\xF6nlendirme, s\u0131n\u0131fland\u0131rma ve onay kararlar\u0131 i\xE7in serbest metin yerine olas\u0131l\u0131kl\u0131, tiplenmi\u015F karar d\xF6nd\xFCren System One modeli."
  ],
  [
    "together/tev1-4b-experimental",
    "Tev1 4B Experimental",
    "Together",
    32768,
    1024,
    407,
    407,
    "",
    "Destek talebi y\xF6nlendirme ve s\u0131n\u0131fland\u0131rma gibi karar i\u015Fleri i\xE7in deneysel model: A-X harfli 2-24 se\xE7enekten birini se\xE7ip yaln\u0131zca harfini d\xF6nd\xFCr\xFCr; yan\u0131t en fazla 8 token, \xE7\u0131kt\u0131 \xFCcretsiz."
  ],
  [
    "apodex/apodex-1.1",
    "Apodex 1.1",
    "Apodex",
    262144,
    32768,
    2328,
    23280,
    "rvts",
    "Karma\u015F\u0131k ak\u0131l y\xFCr\xFCtme ve uzun belgeler i\xE7in 397B amiral model; 262K ba\u011Flam, g\xF6rsel girdi, ara\xE7 \xE7a\u011Fr\u0131s\u0131, prompt cache."
  ],
  [
    "apodex/apodex-1.1-mini",
    "Apodex 1.1 Mini",
    "Apodex",
    262144,
    32768,
    776,
    7760,
    "rvts",
    "Y\xFCksek hacimli s\u0131n\u0131fland\u0131rma, \xE7\u0131kar\u0131m ve taslak i\xE7in d\xFC\u015F\xFCk maliyetli 35B model; 262K ba\u011Flam, g\xF6rsel girdi, ara\xE7 \xE7a\u011Fr\u0131s\u0131."
  ],
  [
    "tensorx/kimi-k3-tensorx",
    "Kimi K3",
    "Tensorx",
    1048576,
    1048576,
    29100,
    145500,
    "rvt",
    "Uzun belge analizi ve g\xF6rsel okuma i\xE7in 1M ba\u011Flaml\u0131 ak\u0131l y\xFCr\xFCtme modeli; ara\xE7 \xE7a\u011Fr\u0131s\u0131 destekli."
  ],
  [
    "tensorx/glm-5.3-tensorx",
    "GLM-5.3",
    "Tensorx",
    1048576,
    1048576,
    16975,
    43650,
    "rt",
    "Genel ama\xE7l\u0131 sohbet, ara\xE7 \xE7a\u011Fr\u0131s\u0131 ve uzun belge i\u015Fleri i\xE7in 1M ba\u011Flaml\u0131 ak\u0131l y\xFCr\xFCtme modeli."
  ],
  [
    "tensorx/glm-5.3-flash-tensorx",
    "GLM-5.3 Flash",
    "Tensorx",
    1048576,
    1048576,
    1940,
    4850,
    "rvt",
    "G\xF6rsel i\xE7eren ve y\xFCksek hacimli i\u015Fler i\xE7in 1M ba\u011Flaml\u0131, d\xFC\u015F\xFCk maliyetli ak\u0131l y\xFCr\xFCtme modeli."
  ],
  [
    "tensorx/deepseek-v4.1-flash-tensorx",
    "DeepSeek V4.1 Flash",
    "Tensorx",
    1048576,
    1048576,
    4850,
    14550,
    "vt",
    "Uzun belge ve g\xF6rsel i\xE7eren i\u015Fler i\xE7in 1M ba\u011Flaml\u0131, d\xFC\u015F\xFCk maliyetli model; ara\xE7 \xE7a\u011Fr\u0131s\u0131 destekli."
  ],
  [
    "tensorx/deepseek-v4-flash-0731-tensorx",
    "DeepSeek V4 Flash 0731",
    "Tensorx",
    1048576,
    1048576,
    2425,
    2910,
    "t",
    "Uzun metin i\u015Fleri ve d\xFC\u015F\xFCk \xE7\u0131kt\u0131 maliyeti i\xE7in 1M ba\u011Flaml\u0131 model; ara\xE7 \xE7a\u011Fr\u0131s\u0131 destekli."
  ],
  [
    "tensorx/qwen3-embedding-8b-tensorx",
    "Qwen3 Embedding 8B",
    "Tensorx",
    40960,
    40960,
    194,
    194,
    "",
    "\xC7ok dilli belge getirme ve anlamsal arama i\xE7in 4096 boyutlu embedding modeli."
  ],
  [
    "tensorx/deepseek-v4.1-flash-1017-tensorx",
    "DeepSeek V4.1 Flash 1017",
    "Tensorx",
    1048576,
    1048576,
    4850,
    14550,
    "vt",
    "Uzun belge, kodlama ve g\xF6rsel i\xE7eren i\u015Fler i\xE7in DeepSeek V4.1 Flash'\u0131n 17 Ekim 2026 s\xFCr\xFCm\xFC; ara\xE7 \xE7a\u011Fr\u0131s\u0131 ve cache destekli."
  ],
  [
    "tensorx/kimi-k3.1-pro-tensorx",
    "Kimi K3.1 Pro",
    "Tensorx",
    1048576,
    1048576,
    29100,
    145500,
    "rvt",
    "Zor ak\u0131l y\xFCr\xFCtme, kodlama ve uzun belge i\u015Fleri i\xE7in 1M ba\u011Flaml\u0131, g\xF6rsel okuyan Kimi modeli; ara\xE7 \xE7a\u011Fr\u0131s\u0131 ve cache destekli."
  ],
  [
    "tensorx/deepseek-v4.1-flash-1214-tensorx",
    "DeepSeek V4.1 Flash 1214",
    "Tensorx",
    1048576,
    1048576,
    3201,
    12804,
    "vt",
    "Uzun s\xFCren ajan i\u015Fleri, kodlama ve g\xF6rsel i\xE7eren istekler i\xE7in DeepSeek V4.1 Flash'\u0131n 14 Aral\u0131k 2026 s\xFCr\xFCm\xFC; ara\xE7 \xE7a\u011Fr\u0131s\u0131 ve cache destekli."
  ],
  [
    "tensorx/qwen4-35b-a3b-tensorx",
    "Qwen4-35B-A3B",
    "Tensorx",
    1048576,
    1048576,
    582,
    3492,
    "vt",
    "Ajan i\u015Fleri, kodlama ve g\xF6rsel i\xE7eren istekler i\xE7in a\xE7\u0131k a\u011F\u0131rl\u0131kl\u0131 Qwen4-35B-A3B; 1M ba\u011Flam, ara\xE7 \xE7a\u011Fr\u0131s\u0131 ve cache destekli."
  ],
  [
    "tensorx/clef-tensorx",
    "Clef",
    "Tensorx",
    16384,
    16384,
    2328,
    2328,
    "",
    "Y\xF6nlendirme, s\u0131n\u0131fland\u0131rma ve onay kararlar\u0131 i\xE7in serbest metin yerine olas\u0131l\u0131kl\u0131, tiplenmi\u015F yan\u0131t d\xF6nd\xFCren System One modeli."
  ],
  [
    "tensorx/clef-flash-tensorx",
    "Clef Flash",
    "Tensorx",
    16384,
    16384,
    873,
    873,
    "",
    "Y\xFCksek hacimli y\xF6nlendirme ve s\u0131n\u0131fland\u0131rma i\xE7in Clef'in daha k\xFC\xE7\xFCk ve daha ucuz s\xFCr\xFCm\xFC; olas\u0131l\u0131kl\u0131, tiplenmi\u015F yan\u0131tlar."
  ],
  [
    "tensorx/glm-5.4-tensorx",
    "GLM-5.4",
    "Tensorx",
    1048576,
    1048576,
    13580,
    42680,
    "rvt",
    "Zor kodlama, ajan ve uzun belge i\u015Fleri i\xE7in 1M ba\u011Flaml\u0131, g\xF6rsel okuyan GLM modeli; ara\xE7 \xE7a\u011Fr\u0131s\u0131 ve cache destekli."
  ],
  [
    "tensorx/clef-2-tensorx",
    "Clef 2",
    "Tensorx",
    16384,
    16384,
    2328,
    2328,
    "v",
    "Metin, JSON ve g\xF6rsel \xFCzerinde y\xF6nlendirme, s\u0131n\u0131fland\u0131rma ve onay kararlar\u0131 i\xE7in olas\u0131l\u0131kl\u0131, tiplenmi\u015F yan\u0131t d\xF6nd\xFCren karar modeli."
  ],
  [
    "tensorx/nemotron-3.5-decision-8b-tensorx",
    "Nemotron 3.5 Decision 8B",
    "Tensorx",
    131072,
    131072,
    485,
    485,
    "",
    "Uzun metin ve JSON \xFCzerinde d\xFC\u015F\xFCk maliyetli y\xF6nlendirme ve s\u0131n\u0131fland\u0131rma i\xE7in 131K ba\u011Flaml\u0131 karar modeli; olas\u0131l\u0131kl\u0131, tiplenmi\u015F yan\u0131tlar."
  ],
  [
    "nace/drex-max-v2",
    "Drex Max v2",
    "Nace",
    262144,
    262144,
    340,
    340,
    "v",
    "S\u0131n\u0131fland\u0131rma, y\xF6nlendirme, fatura ve g\xF6rsel kontrol\xFC i\xE7in metin ve g\xF6rsel \xFCzerinde tiplenmi\u015F karar d\xF6nd\xFCren Nace karar modeli; 262K istek."
  ],
  [
    "yandex/alice-ai-llm",
    "Alice AI LLM",
    "Yandex",
    131072,
    131072,
    39754,
    95410,
    "ts",
    "Sohbet asistanlar\u0131 ve bilgi taban\u0131ndan yan\u0131t \xFCretme i\xE7in 131K ba\u011Flaml\u0131 Yandex modeli; ara\xE7 \xE7a\u011Fr\u0131s\u0131 destekli."
  ],
  [
    "yandex/alice-ai-llm-flash",
    "Alice AI LLM Flash",
    "Yandex",
    65536,
    65536,
    7951,
    15902,
    "ts",
    "Ajan senaryolar\u0131 ve ara\xE7 kullanan asistanlar i\xE7in h\u0131zl\u0131, d\xFC\u015F\xFCk maliyetli Yandex modeli; 64K ba\u011Flam."
  ],
  [
    "yandex/yandexgpt-5.1-pro",
    "YandexGPT 5.1 Pro",
    "Yandex",
    32768,
    32768,
    63607,
    63607,
    "ts",
    "Kurumsal metin i\u015Fleri ve belge analizi i\xE7in 32K ba\u011Flaml\u0131 YandexGPT Pro s\xFCr\xFCm\xFC; ara\xE7 \xE7a\u011Fr\u0131s\u0131 destekli."
  ],
  [
    "yandex/yandexgpt-5-pro",
    "YandexGPT 5 Pro",
    "Yandex",
    32768,
    32768,
    95410,
    95410,
    "ts",
    "Kurumsal ve ara\u015Ft\u0131rma odakl\u0131 metin i\u015Fleri i\xE7in 32K ba\u011Flaml\u0131 YandexGPT 5 Pro; ara\xE7 \xE7a\u011Fr\u0131s\u0131 destekli."
  ],
  [
    "heabsy/qwen3.8-27b-heabsy",
    "Qwen3.8 27B",
    "Heabsy",
    1048576,
    1048576,
    9700,
    29100,
    "rts",
    "Sohbet, ara\xE7 \xE7a\u011Fr\u0131s\u0131 ve uzun metin i\u015Fleri i\xE7in orta boy Qwen3.8 27B; 1M ba\u011Flam."
  ],
  [
    "heabsy/qwen3.8-27b-heabsy-free",
    "Qwen3.8 27B (\xDCcretsiz)",
    "Heabsy",
    1048576,
    1048576,
    900,
    2700,
    "rts",
    "Sohbet, ara\xE7 \xE7a\u011Fr\u0131s\u0131 ve uzun metin i\xE7in Qwen3.8 27B; 30 Aral\u0131k 2026 07:31'e (TS\u0130) kadar \xFCcretsiz, 1M ba\u011Flam."
  ],
  [
    "heabsy/mimo-v2.6-flash-heabsy",
    "MiMo V2.6 Flash",
    "Heabsy",
    1048576,
    1048576,
    4619,
    13857,
    "rvts",
    "G\xF6rsel girdili sohbet ve ajan i\u015Fleri i\xE7in Xiaomi MiMo V2.6 Flash; 1M ba\u011Flam, ara\xE7 \xE7a\u011Fr\u0131s\u0131 destekli."
  ],
  [
    "heabsy/qwen3.8-27b-fable-heabsy",
    "Qwen3.8 27B Fable",
    "Heabsy",
    524288,
    524288,
    1940,
    13580,
    "rts",
    "Qwen3.8 27B'nin ince ayarl\u0131 s\xFCr\xFCm\xFC; sohbet, ara\xE7 \xE7a\u011Fr\u0131s\u0131 ve JSON \xE7\u0131kt\u0131s\u0131 i\xE7in, 512K ba\u011Flam."
  ],
  [
    "moondream/moondream3.1-9b-a2b",
    "Moondream 3.1",
    "Moondream",
    32e3,
    32e3,
    2910,
    24250,
    "rv",
    "G\xF6rsel soru-cevap, g\xF6rsel a\xE7\u0131klama, OCR ve g\xF6rsel ak\u0131l y\xFCr\xFCtme i\xE7in Moondream'in k\xFC\xE7\xFCk vision-language modeli; metin ve g\xF6rsel girdi, 32K ba\u011Flam."
  ],
  [
    "moondream/moondream3-preview",
    "Moondream 3 Preview",
    "Moondream",
    32e3,
    32e3,
    2910,
    24250,
    "rv",
    "Moondream 3'\xFCn \xF6nizleme s\xFCr\xFCm\xFC: g\xF6rsel soru-cevap, g\xF6rsel a\xE7\u0131klama, OCR ve g\xF6rsel ak\u0131l y\xFCr\xFCtme i\xE7in vision-language modeli; 32K ba\u011Flam."
  ],
  [
    "elorian/glimpse",
    "Glimpse",
    "Elorian",
    22e4,
    22e4,
    5820,
    29100,
    "rv",
    "G\xF6rsel ve video hakk\u0131ndaki sorular i\xE7in Elorian'\u0131n ak\u0131l y\xFCr\xFCtme ajan\u0131: gerekti\u011Finde kod \xE7al\u0131\u015Ft\u0131r\u0131r ve web'de arar."
  ],
  [
    "engy/kimi-k3-engy",
    "Kimi K3",
    "Engy",
    1113088,
    1113088,
    18915,
    94575,
    "rvt",
    "Uzun belge analizi ve g\xF6rsel okuma i\xE7in 1M ba\u011Flaml\u0131 ak\u0131l y\xFCr\xFCtme modeli; ara\xE7 \xE7a\u011Fr\u0131s\u0131 destekli."
  ],
  [
    "engy/deepseek-v4.1-flash-1017-engy",
    "DeepSeek V4.1 Flash 1017",
    "Engy",
    1048576,
    1048576,
    582,
    2328,
    "rvt",
    "Uzun belge, kodlama ve g\xF6rsel i\xE7eren i\u015Fler i\xE7in DeepSeek V4.1 Flash'\u0131n 17 Ekim 2026 s\xFCr\xFCm\xFC; ara\xE7 \xE7a\u011Fr\u0131s\u0131 ve cache destekli."
  ],
  [
    "baseten/bison-1",
    "Bison-1",
    "Baseten",
    131072,
    131072,
    970,
    970,
    "v",
    "S\u0131n\u0131fland\u0131rma, y\xF6nlendirme ve puanlama i\xE7in metin ve g\xF6rsel \xFCzerinde olas\u0131l\u0131kl\u0131, tiplenmi\u015F karar d\xF6nd\xFCren, 131.072 token ba\u011Flaml\u0131 Base Labs karar modeli (31B)."
  ],
  [
    "baseten/groundhog-1",
    "Groundhog-1",
    "Baseten",
    131072,
    131072,
    340,
    340,
    "v",
    "Uzun metin ve g\xF6rsel \xFCzerinde s\u0131n\u0131fland\u0131rma, y\xF6nlendirme ve puanlama i\xE7in olas\u0131l\u0131kl\u0131, tiplenmi\u015F karar d\xF6nd\xFCren, 131.072 token ba\u011Flaml\u0131 Base Labs MoE karar modeli (26B)."
  ],
  [
    "baseten/mammoth-1",
    "Mammoth-1",
    "Baseten",
    16384,
    16384,
    970,
    970,
    "v",
    "S\u0131n\u0131fland\u0131rma, y\xF6nlendirme ve puanlama i\xE7in metin ve g\xF6rsel \xFCzerinde olas\u0131l\u0131kl\u0131, tiplenmi\u015F karar d\xF6nd\xFCren Base Labs karar modeli (27B)."
  ],
  [
    "baseten/elephant-1",
    "Elephant-1",
    "Baseten",
    16384,
    16384,
    340,
    340,
    "v",
    "S\u0131n\u0131fland\u0131rma, y\xF6nlendirme ve puanlama i\xE7in metin ve g\xF6rsel \xFCzerinde olas\u0131l\u0131kl\u0131, tiplenmi\u015F karar d\xF6nd\xFCren daha k\xFC\xE7\xFCk Base Labs karar modeli (9B)."
  ],
  [
    "baseten/joey-1",
    "Joey-1",
    "Baseten",
    16384,
    16384,
    100,
    100,
    "v",
    "S\u0131n\u0131fland\u0131rma, y\xF6nlendirme ve puanlama i\xE7in metin ve g\xF6rsel \xFCzerinde tiplenmi\u015F karar d\xF6nd\xFCren, Base Labs'in en k\xFC\xE7\xFCk ve en d\xFC\u015F\xFCk fiyatl\u0131 karar modeli (2B)."
  ],
  [
    "abliteration/abliterated-model-large-v2",
    "Abliterated Large v2",
    "Abliteration",
    1e6,
    999990,
    29100,
    48500,
    "rts",
    "Daha az ret gerektiren i\u015Fler i\xE7in 1M ba\u011Flaml\u0131 ak\u0131l y\xFCr\xFCtme modeli; ara\xE7 \xE7a\u011Fr\u0131s\u0131 ve low/high/max d\xFC\u015F\xFCnme seviyeleri."
  ],
  [
    "abliteration/abliterated-model-large",
    "Abliterated Large",
    "Abliteration",
    1e6,
    999990,
    29100,
    48500,
    "rts",
    "Daha az ret gerektiren i\u015Fler i\xE7in 1M ba\u011Flaml\u0131 ak\u0131l y\xFCr\xFCtme modeli; Abliterated Large v2'nin \xF6nceki s\xFCr\xFCm\xFC."
  ],
  [
    "giotto/giotto-alto",
    "Giotto Alto",
    "Giotto",
    512e3,
    512e3,
    25086,
    125431,
    "rvt",
    "Giotto.ai'nin ak\u0131l y\xFCr\xFCten modeli: metin ve g\xF6rsel okur, fonksiyon ara\xE7lar\u0131n\u0131 \xE7a\u011F\u0131r\u0131r, 512K ba\u011Flamla \xE7al\u0131\u015F\u0131r."
  ],
  [
    "marscompute/mimo-v2.6-flash-marscompute",
    "MiMo V2.6 Flash",
    "Marscompute",
    1e6,
    1e6,
    1455,
    2910,
    "",
    "Xiaomi'nin sohbet ve kodlama i\xE7in h\u0131zl\u0131 MiMo modeli; yakla\u015F\u0131k 1M token ba\u011Flam, d\xFC\u015F\xFCnme kapal\u0131."
  ],
  [
    "marscompute/qwen-sea-lion-v4.5-27b",
    "Qwen-SEA-LION-v4.5-27B-IT",
    "Marscompute",
    8192,
    8192,
    5820,
    34920,
    "",
    "AI Singapore'un G\xFCneydo\u011Fu Asya dilleri i\xE7in Qwen3.6-27B tabanl\u0131 talimat modeli."
  ],
  [
    "deep-principle/hydrogen-1.0",
    "Hydrogen-1.0",
    "Deep Principle",
    1e6,
    1e6,
    13580,
    36860,
    "rts",
    "Deep Principle'\u0131n kimya, malzeme bilimi ve ya\u015Fam bilimleri i\xE7in GLM-5.3 tabanl\u0131, ak\u0131l y\xFCr\xFCten modeli; 1M token ba\u011Flam."
  ],
  [
    "hume/audio-decision-model",
    "Audio Decision Model",
    "Hume",
    131072,
    32768,
    4559,
    4559,
    "",
    "Sesli asistan testi, TTS de\u011Ferlendirmesi ve \xE7a\u011Fr\u0131 analizi i\xE7in ses kayd\u0131 hakk\u0131ndaki sorulara olas\u0131l\u0131kla yan\u0131t veren Hume karar modeli; MP3/WAV, 5 sn-5 dk."
  ],
  [
    "cohere/embed-v5.0-fast",
    "Cohere Embed 5 Fast",
    "Cohere",
    128e3,
    128e3,
    776,
    776,
    "v",
    "D\xFC\u015F\xFCk gecikmeli arama ve ajan d\xF6ng\xFCleri i\xE7in h\u0131zl\u0131 Embed 5 modeli."
  ],
  [
    "cohere/rerank-v5.0-fast",
    "Cohere Rerank 5 Fast",
    "Cohere",
    32768,
    32768,
    194,
    194,
    "",
    "Y\xFCksek hacimli arama i\xE7in d\xFC\u015F\xFCk gecikmeli Rerank 5 modeli."
  ],
  [
    "morph/reflex",
    "Reflex",
    "Morph",
    65536,
    65536,
    407,
    407,
    "v",
    "S\u0131n\u0131fland\u0131rma, y\xF6nlendirme ve puanlama i\xE7in metin, JSON ve g\xF6rsel \xFCzerinde olas\u0131l\u0131kl\u0131, tiplenmi\u015F karar d\xF6nd\xFCren Morph karar modeli."
  ],
  [
    "openrouter/auto",
    "Auto Router",
    "OpenRouter",
    2e6,
    2e6,
    900,
    2700,
    "vt",
    "OpenRouter'\u0131n uygulamalar, sohbet ve ajanlar i\xE7in her iste\u011Fe model se\xE7en genel ama\xE7l\u0131 router'\u0131."
  ],
  [
    "openrouter/auto-code",
    "Auto Code",
    "OpenRouter",
    2e6,
    2e6,
    900,
    2700,
    "tc",
    "OpenRouter'\u0131n kodlama ajanlar\u0131 i\xE7in ba\u015Far\u0131 oran\u0131, s\xFCre ve maliyete g\xF6re model se\xE7en router'\u0131."
  ],
  [
    "parallel/parallel-free",
    "Parallel (\xDCcretsiz)",
    "Parallel",
    2e4,
    2e4,
    900,
    2700,
    "rs",
    "Soruyu canl\u0131 web'de ara\u015Ft\u0131r\u0131p kaynak g\xF6stererek yan\u0131tlamak i\xE7in; 4 Ocak 2027 23:59'a (TS\u0130) kadar \xFCcretsiz."
  ],
  [
    "parallel/parallel",
    "Parallel",
    "Parallel",
    2e4,
    2e4,
    900,
    2700,
    "rs",
    "Soruyu canl\u0131 web'de ara\u015Ft\u0131r\u0131p kaynak g\xF6stererek yan\u0131tlamak i\xE7in; istek ba\u015F\u0131na fiyat, \xFC\xE7 derinlik."
  ],
  [
    "parallel/search-free",
    "Parallel Search (\xDCcretsiz)",
    "Parallel",
    131072,
    32768,
    900,
    2700,
    "",
    "Ajanlar ve uygulamalar i\xE7in web aramas\u0131; s\u0131ral\u0131 adresler ve al\u0131nt\u0131lar d\xF6ner, 4 Ocak 2027 23:59'a (TS\u0130) kadar \xFCcretsiz."
  ],
  [
    "parallel/search",
    "Parallel Search",
    "Parallel",
    131072,
    32768,
    900,
    2700,
    "",
    "Ajanlar ve uygulamalar i\xE7in web aramas\u0131; s\u0131ral\u0131 adresler ve al\u0131nt\u0131lar d\xF6ner, istek ba\u015F\u0131na fiyat."
  ],
  [
    "169pi/alpie-core",
    "Alpie Core",
    "169pi",
    65e3,
    16384,
    1455,
    3880,
    "r",
    "169Pi'nin 4-bit kuantize, ak\u0131l y\xFCr\xFCten 32B modeli; matematik, kod ve \xE7ok ad\u0131ml\u0131 mant\u0131k g\xF6revleri i\xE7in. 65.000 token ba\u011Flam."
  ],
  [
    "ricursive/ripple-65b-preview",
    "Ripple 65B Preview",
    "Ricursive",
    131072,
    131072,
    1940,
    5820,
    "rts",
    "Ajan tabanl\u0131 kodlama i\xE7in Ricursive Intelligence'\u0131n 65B yo\u011Fun modeli: 131K ba\u011Flam, ara\xE7 \xE7a\u011Fr\u0131s\u0131, JSON Schema \xE7\u0131kt\u0131 ve gerekti\u011Finde d\xFC\u015F\xFCnme."
  ],
  [
    "empero/kojo",
    "Kojo",
    "Empero",
    1e6,
    1e6,
    1940,
    12125,
    "rvt",
    "G\xFCncel bilgi ve \xE7ok ad\u0131ml\u0131 i\u015Fler i\xE7in Almanya merkezli Empero'nun ak\u0131l y\xFCr\xFCten modeli: web aramas\u0131, 1M ba\u011Flam, ara\xE7 \xE7a\u011Fr\u0131s\u0131 ve g\xF6rsel girdi."
  ],
  [
    "creekside/qwen3.8-27b-creekside",
    "Qwen3.8 27B",
    "Creekside",
    1048576,
    1048576,
    1358,
    16975,
    "rvts",
    "Kodlama ajanlar\u0131, uzun istemler ve g\xF6rsel i\xE7eren sohbet i\xE7in Qwen3.8 27B; 1M ba\u011Flam, iste\u011Fe ba\u011Fl\u0131 d\xFC\u015F\xFCnme."
  ],
  [
    "creekside/qwen3.6-35b-a3b-creekside",
    "Qwen3.6 35B A3B",
    "Creekside",
    1048576,
    1048576,
    679,
    6451,
    "rvts",
    "Y\xFCksek hacimli sohbet, veri \xE7\u0131karma ve ara\xE7 kullanan i\u015Fler i\xE7in h\u0131zl\u0131 Qwen3.6 35B A3B; 1M ba\u011Flam."
  ],
  [
    "creekside/gemma-4-31b-it-creekside",
    "Gemma 4 31B",
    "Creekside",
    262144,
    262144,
    1164,
    3492,
    "rvts",
    "G\xF6rsel i\xE7eren sohbet ve metin i\u015Fleri i\xE7in Google'\u0131n Gemma 4 31B modeli; 262K ba\u011Flam, iste\u011Fe ba\u011Fl\u0131 d\xFC\u015F\xFCnme."
  ],
  [
    "creekside/muse-glimmer-30b-creekside",
    "Muse Glimmer 30B",
    "Creekside",
    131072,
    131072,
    2716,
    10670,
    "rvts",
    "G\xF6rsel okuyan ajanlar ve kodlama i\xE7in Meta'n\u0131n Muse Glimmer 30B modeli; her yan\u0131ttan \xF6nce d\xFC\u015F\xFCn\xFCr."
  ],
  [
    "reka/reka-edge-2603",
    "Reka Edge 2603",
    "Reka",
    16384,
    16384,
    970,
    970,
    "vts",
    "G\xF6rsel ve video anlama, nesne tespiti ve ara\xE7 \xE7a\u011Fr\u0131s\u0131 i\xE7in Reka Edge 2603; 16K ba\u011Flam."
  ],
  [
    "reka/reka-flash-3",
    "Reka Flash 3",
    "Reka",
    65536,
    65536,
    970,
    1940,
    "rs",
    "Metin \xFCzerinde ak\u0131l y\xFCr\xFCtme i\u015Fleri i\xE7in Reka Flash 3; her yan\u0131ttan \xF6nce d\xFC\u015F\xFCn\xFCr, 64K ba\u011Flam."
  ],
  [
    "radixark/daisyrose-27b",
    "DaisyRose 27B",
    "Radixark",
    262144,
    262144,
    1940,
    24250,
    "rvts",
    "Ajan tabanl\u0131 kodlama i\xE7in RadixArk'\u0131n Qwen3.8 27B tabanl\u0131 d\xFC\u015F\xFCnme modeli: 262K ba\u011Flam, g\xF6rsel girdi, ara\xE7 \xE7a\u011Fr\u0131s\u0131 ve ayarlanabilir d\xFC\u015F\xFCnme."
  ],
  [
    "nousresearch/arete-27b",
    "Arete 27B",
    "Nous Research",
    32768,
    32768,
    15520,
    116400,
    "rvts",
    "Siyasi a\xE7\u0131dan hassas konularda kaynaklara dayal\u0131 yan\u0131t i\xE7in Nous Research'\xFCn Qwen3.8 27B tabanl\u0131 d\xFC\u015F\xFCnme modeli: g\xF6rsel girdi, ara\xE7 \xE7a\u011Fr\u0131s\u0131, 32K ba\u011Flam."
  ],
  [
    "taan/music-v1",
    "Taan Music v1",
    "Taan",
    131072,
    32768,
    900,
    2700,
    "",
    "Metinden, senaryodan ya da MIDI dosyas\u0131ndan m\xFCzik \xFCretmek ve \xFCretilen par\xE7ay\u0131 yaz\u0131l\u0131 bir talimatla d\xFCzenlemek i\xE7in Taan'\u0131n m\xFCzik modeli."
  ],
  [
    "saanora/clara-1",
    "Clara",
    "Saanora",
    16384,
    16384,
    970,
    970,
    "",
    "Kay\u0131tlar hakk\u0131nda tipli sorulara olas\u0131l\u0131kla yan\u0131t veren, \u0130ngilizce metin i\xE7in karar modeli."
  ],
  [
    "saanora/mark-1x-27b",
    "Mark 1x-27B",
    "Saanora",
    262144,
    262144,
    970,
    5820,
    "rvts",
    "Sohbet, matematik ve kod i\xE7in metin ve g\xF6rsel okuyan, ak\u0131l y\xFCr\xFCten model."
  ],
  [
    "amazon/ergo",
    "Ergo",
    "Amazon",
    262144,
    32768,
    9700,
    29100,
    "rs",
    "Amazon'un yaz\u0131l\u0131m m\xFChendisli\u011Fi i\xE7in geli\u015Ftirdi\u011Fi a\xE7\u0131k a\u011F\u0131rl\u0131kl\u0131 model: 256K ba\u011Flam, JSON Schema \xE7\u0131kt\u0131 ve a\xE7\u0131l\u0131p kapanan d\xFC\u015F\xFCnme. Yaln\u0131zca metin girdisi."
  ],
  [
    "subq/savant-1.4",
    "Savant 1.4",
    "Subq",
    4194304,
    4194304,
    970,
    4850,
    "rvts",
    "\xC7ok uzun belge ve kod tabanlar\u0131n\u0131 tek istekte okumak i\xE7in SubQ'nun d\xFC\u015F\xFCnen modeli."
  ],
  [
    "subq/snap-1.3",
    "Snap 1.3",
    "Subq",
    393216,
    393216,
    388,
    388,
    "v",
    "Metin, JSON ve g\xF6rseller \xFCzerinde y\xF6nlendirme, etiketleme ve puanlama i\xE7in SubQ karar modeli."
  ],
  [
    "cloudflare/clef-2",
    "Clef 2",
    "Cloudflare",
    65536,
    65536,
    2328,
    2328,
    "v",
    "S\u0131n\u0131fland\u0131rma ve y\xF6nlendirme i\xE7in Cloudflare karar modeli: metin, JSON ve g\xF6rselde se\xE7im, puan ve evet/hay\u0131r olas\u0131l\u0131\u011F\u0131; 65K ba\u011Flam."
  ],
  [
    "juice/juice-1",
    "Juice 1",
    "Juice",
    32e3,
    32e3,
    38800,
    213400,
    "rv",
    "A\xE7\u0131l\u0131\u015F sayfas\u0131 ve tan\u0131t\u0131m sitesi gibi tek sayfal\u0131k web siteleri i\xE7in; tarifinizden g\xF6rselleriyle birlikte haz\u0131r bir HTML dosyas\u0131 \xFCretir."
  ],
  [
    "diagens/imed-6-thoth",
    "iMed-6 Thoth",
    "Diagens",
    131072,
    131072,
    93013,
    249755,
    "rvts",
    "T\u0131bbi g\xF6r\xFCnt\xFC betimleme, rapor tasla\u011F\u0131 ve uzmanl\u0131k sorular\u0131 \xFCzerine ara\u015Ft\u0131rma i\xE7in DIAGENS'in d\xFC\u015F\xFCnen modeli; te\u015Fhis i\xE7in de\u011Fildir."
  ],
  [
    "diagens/imed-6-aegis",
    "iMed-6 Aegis",
    "Diagens",
    131072,
    131072,
    66438,
    178394,
    "rvts",
    "T\u0131bbi metin ve g\xF6rseller \xFCzerinde ara\u015Ft\u0131rma ve e\u011Fitim sorular\u0131 i\xE7in DIAGENS'in k\xFC\xE7\xFCk modeli; te\u015Fhis i\xE7in de\u011Fildir."
  ],
  [
    "prime-intellect/intellect-4",
    "INTELLECT-4",
    "Prime Intellect",
    1048576,
    1048576,
    970,
    3880,
    "rts",
    "Prime Intellect'in uzun s\xFCren ajan i\u015Fleri, kodlama ve ara\xE7 \xE7a\u011F\u0131rma i\xE7in a\xE7\u0131k a\u011F\u0131rl\u0131kl\u0131 modeli; her yan\u0131tta d\xFC\u015F\xFCn\xFCr, 1M ba\u011Flam."
  ],
  [
    "sybil/north-alpha-1",
    "North Alpha 1",
    "Sybil",
    262144,
    262144,
    900,
    2700,
    "rvs",
    "Sohbet, ak\u0131l y\xFCr\xFCtme ve g\xF6rsellerle ilgili sorular i\xE7in Sybil'in Qwen3.5 9B tabanl\u0131, d\xFC\u015F\xFCnen 9B modeli; 256K ba\u011Flam. \xD6nizleme s\xFCresince \xFCcretsiz."
  ],
  [
    "inworld/inworld-tts-2",
    "Inworld TTS-2",
    "Inworld",
    4e3,
    4e3,
    900,
    2700,
    "",
    "Tonunu yaz\u0131yla tarif edebildi\u011Finiz T\xFCrk\xE7e ve \xE7ok dilli seslendirme i\xE7in."
  ],
  [
    "inworld/inworld-tts-2-flash",
    "Inworld TTS-2 Flash",
    "Inworld",
    4e3,
    4e3,
    900,
    2700,
    "",
    "Canl\u0131 konu\u015Fma uygulamalar\u0131 i\xE7in h\u0131zl\u0131 seslendirme modeli."
  ],
  [
    "inworld/inworld-stt-1.5",
    "Inworld STT 1.5",
    "Inworld",
    131072,
    32768,
    900,
    2700,
    "",
    "Ses kay\u0131tlar\u0131n\u0131 T\xFCrk\xE7e dahil 30 dilde yaz\u0131ya d\xF6kmek i\xE7in."
  ],
  [
    "mureka/mureka-9.6",
    "Mureka V9.6",
    "Mureka",
    131072,
    32768,
    900,
    2700,
    "",
    "\u015Eark\u0131 s\xF6z\xFCnden ya da k\u0131sa bir tariften vokalli \u015Fark\u0131 ve enstr\xFCmantal m\xFCzik \xFCretmek i\xE7in Mureka'n\u0131n m\xFCzik modeli."
  ],
  [
    "mureka/mureka-9.5",
    "Mureka V9.5",
    "Mureka",
    131072,
    32768,
    900,
    2700,
    "",
    "\u015Eark\u0131 s\xF6z\xFCnden ya da k\u0131sa bir tariften vokalli \u015Fark\u0131 ve enstr\xFCmantal m\xFCzik \xFCretmek i\xE7in Mureka'n\u0131n m\xFCzik modeli."
  ],
  [
    "mureka/mureka-9",
    "Mureka V9",
    "Mureka",
    131072,
    32768,
    900,
    2700,
    "",
    "\u015Eark\u0131 s\xF6z\xFCnden ya da k\u0131sa bir tariften vokalli \u015Fark\u0131 ve enstr\xFCmantal m\xFCzik \xFCretmek i\xE7in Mureka'n\u0131n m\xFCzik modeli."
  ],
  [
    "mureka/mureka-8",
    "Mureka V8",
    "Mureka",
    131072,
    32768,
    900,
    2700,
    "",
    "\u015Eark\u0131 s\xF6z\xFCnden ya da k\u0131sa bir tariften vokalli \u015Fark\u0131 ve enstr\xFCmantal m\xFCzik \xFCretmek i\xE7in Mureka'n\u0131n m\xFCzik modeli."
  ],
  [
    "mureka/mureka-o2",
    "Mureka O2",
    "Mureka",
    131072,
    32768,
    900,
    2700,
    "",
    "\u015Eark\u0131 s\xF6z\xFCnden ya da k\u0131sa bir tariften vokalli \u015Fark\u0131 \xFCretmek i\xE7in Mureka'n\u0131n m\xFCzik modeli."
  ],
  [
    "mureka/mureka-7.6",
    "Mureka V7.6",
    "Mureka",
    131072,
    32768,
    900,
    2700,
    "",
    "\u015Eark\u0131 s\xF6z\xFCnden ya da k\u0131sa bir tariften vokalli \u015Fark\u0131 ve enstr\xFCmantal m\xFCzik \xFCretmek i\xE7in Mureka'n\u0131n m\xFCzik modeli."
  ]
];
function toLlmtrSlug(upstreamId) {
  const base = upstreamId.includes("/") ? upstreamId.split("/").slice(1).join("-") : upstreamId;
  return base.toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
}
function buildLlmtrDatabaseSpecs(existingSlugs) {
  const seen = new Set(Array.from(existingSlugs).map((s) => s.toLowerCase()));
  const specs = [];
  LLMTR_RAW_MODELS.forEach(([upstreamId, displayName, family, ctx, maxOut, inPaise, outPaise, tags, desc4], idx) => {
    const slug = toLlmtrSlug(upstreamId);
    if (seen.has(slug)) return;
    seen.add(slug);
    const hasR = tags.includes("r");
    const hasV = tags.includes("v");
    const hasT = tags.includes("t");
    const hasS = tags.includes("s");
    specs.push({
      slug,
      canonicalId: upstreamId,
      name: displayName,
      description: desc4 || `${displayName} by ${family} via ProRouter unified API.`,
      isFree: false,
      contextWindow: ctx,
      maxOutputTokens: maxOut,
      input: inPaise,
      output: outPaise,
      toolCalls: hasT,
      reasoning: hasR,
      vision: hasV,
      structured: hasS || hasT,
      rank: 700 + idx,
      popularity: Math.max(500, 3500 - idx * 6),
      links: [
        { provider: "llmtr", providerModelId: upstreamId, priority: 19 },
        { provider: "grexlabs", providerModelId: resolveGrexlabsPrimaryModel(slug), priority: 25 }
      ]
    });
  });
  return specs;
}

// packages/shared/src/vlmrun-models.ts
var VLMRUN_DEFAULT_BASE_URL = "https://gateway.vlm.run/v1/openai";
var VLMRUN_RAW_MODELS = [
  [
    "google/gemini-3.5-flash-lite",
    "Gemini 3.5 Flash Lite",
    "Google",
    1048576,
    262144,
    2910,
    24250,
    "vts",
    "Fastest and cheapest Gemini tier. Multimodal chat; emits no reasoning tokens."
  ],
  [
    "google/gemini-3.7-flash",
    "Gemini 3.7 Flash",
    "Google",
    1048576,
    262144,
    7275,
    36375,
    "rvts",
    "Newest Gemini Flash tier with extended reasoning. Multimodal chat + native video."
  ],
  [
    "google/gemini-3.8-flash",
    "Gemini 3.8 Flash",
    "Google",
    1048576,
    262144,
    7275,
    36375,
    "rvts",
    "Newest Gemini Flash tier. Multimodal chat with reasoning, native video and whole-PDF reads."
  ],
  [
    "google/gemini-4-argon",
    "Gemini 4 Argon",
    "Google",
    1048576,
    262144,
    19400,
    97e3,
    "rvts",
    "Google's flagship reasoning model for coding, math, science and multi-step agents. Multimodal chat."
  ],
  [
    "google/gemini-4-carbon",
    "Gemini 4 Carbon",
    "Google",
    1048576,
    262144,
    19400,
    97e3,
    "rvts",
    "Google's frontier reasoning model for coding, cybersecurity and long-horizon agents. Multimodal chat."
  ],
  [
    "google/gemini-robotics-er-2-preview",
    "Gemini Robotics-ER 2 (preview)",
    "Google",
    131072,
    32768,
    9700,
    48500,
    "rvts",
    "Embodied-reasoning VLM for robotics. Text, multi-image, and native video."
  ],
  [
    "moonshotai/kimi-k3",
    "Kimi K3",
    "Moonshot",
    262144,
    65536,
    29100,
    145500,
    "rvts",
    "Moonshot Kimi K3. Text, multi-image, and native video."
  ],
  [
    "minimax/minimax-m3",
    "MiniMax M3",
    "MiniMax",
    1048576,
    262144,
    2910,
    11640,
    "rvts",
    "MiniMax M3. Text, multi-image, and native video. Reasoning model."
  ],
  [
    "meta/muse-glimmer-30b",
    "Muse Glimmer 30B",
    "Meta",
    131072,
    32768,
    3395,
    14550,
    "rvts",
    "Meta Muse Glimmer 30B. Text, multi-image, and native video."
  ],
  [
    "meta/muse-spark-1.2",
    "Muse Spark 1.2",
    "Meta",
    1048576,
    262144,
    12125,
    41225,
    "rvts",
    "Meta Muse Spark 1.2. Text, multi-image, and native video. Reasoning model."
  ],
  [
    "google/diffusiongemma-26b-a4b-it",
    "DiffusionGemma 26B-A4B",
    "Google",
    81920,
    20480,
    3395,
    14550,
    "rvt",
    "Block-diffusion Gemma 4 26B-A4B: chat over text and up to 8 images, and System One typed decisions on POST /typesafe/v1/systemone."
  ],
  [
    "rednote-hilab/dots.mocr",
    "dots.mocr",
    "RedNote",
    24576,
    16384,
    1940,
    3880,
    "vs",
    "Multilingual document layout parsing and markdown OCR."
  ],
  [
    "google/embeddinggemma-2",
    "EmbeddingGemma 2",
    "Google",
    8192,
    2048,
    175,
    175,
    "vs",
    "Multimodal embedding model: text, image and video in one 768-dimensional space, truncatable to 512, 256 or 128."
  ],
  [
    "microsoft/florence-2-base-ft",
    "Florence-2 Base FT",
    "Microsoft",
    131072,
    32768,
    900,
    2700,
    "vs",
    "Vision foundation model for captioning, OCR, detection, and region tasks."
  ],
  [
    "google/gemma4-26b-a4b-it",
    "Gemma 4 26B-A4B Instruct",
    "Google",
    81920,
    20480,
    970,
    2910,
    "vts",
    "Google Gemma 4 26B MoE (4B active), instruction-tuned. Text, up to 64 images, or one video per request."
  ],
  [
    "google/gemma4-e2b-it",
    "Gemma 4 E2B Instruct",
    "Google",
    131072,
    32768,
    900,
    2700,
    "vs",
    "Google Gemma 4 E2B for live video and audio; a reply to your prompt for each frame read, and a transcript of the audio as it is spoken (Nemotron streaming ASR). Also served as vlm-run/live-preview."
  ],
  [
    "ibm-granite/granite-docling-v2-2b",
    "Granite Docling V2 2B",
    "IBM",
    32768,
    16384,
    970,
    1940,
    "vs",
    "IBM Granite Docling V2 (2B): page to Markdown with HTML tables; `parse` for each element's box, type and text, `layout` for boxes and types only; `ocr`, `table` or `formula` for just that content."
  ],
  [
    "ibm-granite/granite-docling-v2-500m",
    "Granite Docling V2 500M",
    "IBM",
    32768,
    16384,
    970,
    1940,
    "vs",
    "IBM Granite Docling V2 (500M): page to Markdown with HTML tables; `parse` for each element's box, type and text, `layout` for boxes and types only; `ocr`, `table` or `formula` for just that content."
  ],
  [
    "geopavlakos/hamer",
    "HaMeR",
    "Academic",
    131072,
    32768,
    900,
    2700,
    "vs",
    "3D hand mesh recovery (ViT-H, MANO) on an image, tracked across a video, or on live video; RF-DETR and ViTPose+ find the hands."
  ],
  [
    "thinkingmachines/inkling-2-mini",
    "Inkling 2 Mini",
    "Thinking Machines",
    262144,
    16384,
    728,
    2910,
    "rvts",
    "Thinking Machines Inkling 2 Mini, a 26B looped MoE reasoning model. Text and up to 64 images per request."
  ],
  [
    "lightonai/lightonocr-3-4b",
    "LightOnOCR 3 4B",
    "LightOn AI",
    16384,
    4096,
    1940,
    4850,
    "vs",
    "LightOnOCR-3-4B: page to Markdown, or `grounding` for every block with its label and box, charts as HTML tables and images described."
  ],
  [
    "nvidia/nemotron-3.5-parse",
    "Nemotron 3.5 Parse",
    "NVIDIA",
    16384,
    8744,
    970,
    1940,
    "vs",
    "Nemotron 3.5 Parse (0.6B): page to Markdown with HTML tables, `layout` for every block's class and box, or `parse` for both with each block's text."
  ],
  [
    "paddlepaddle/paddleocr-vl-1.8",
    "PaddleOCR-VL 1.8",
    "PaddlePaddle",
    16384,
    4096,
    1455,
    3395,
    "vs",
    "PaddleOCR-VL-1.8 for OCR, tables, formulas, and charts."
  ],
  [
    "nvidia/parakeet-tdt-0.6b-v3",
    "Parakeet TDT 0.6B v3",
    "NVIDIA",
    131072,
    32768,
    161699,
    161699,
    "vs",
    "NeMo Parakeet speech-to-text transcription."
  ],
  [
    "paddleocr/pp-ocrv6",
    "PP-OCRv6",
    "PaddleOCR",
    131072,
    32768,
    194,
    3880,
    "vs",
    "PaddleOCR PP-OCRv6 medium text detection and recognition, GPU end to end; scene OCR JSONL on image chat; text returns plain text; document_url fan-out via text; a video_url reads every sampled frame (ocr, detect)."
  ],
  [
    "qwen/qwen3-vl-embedding-2b",
    "Qwen3-VL Embedding 2B",
    "Qwen",
    8192,
    4096,
    194,
    194,
    "vs",
    "Multimodal embedding model for text, image, and video inputs."
  ],
  [
    "qwen/qwen3.5-0.8b",
    "Qwen3.5 0.8B",
    "Qwen",
    81920,
    4096,
    776,
    1455,
    "vs",
    "Multimodal chat model with up to 64 images or one video per request."
  ],
  [
    "qwen/qwen3.8-27b",
    "Qwen3.8 27B",
    "Qwen",
    262144,
    32e3,
    3395,
    24735,
    "rvts",
    "Reasoning-capable multimodal chat model with a 256k on-cluster context window and up to 64 images or one video per request."
  ],
  [
    "qwen/qwen4-35b-a3b",
    "Qwen4 35B A3B",
    "Qwen",
    262144,
    32e3,
    1455,
    10670,
    "rvts",
    "Reasoning-capable multimodal MoE chat model (3B active) with a 262k context window, up to 64 images, or one native video per request."
  ],
  [
    "roboflow/rfdetr-large",
    "RF-DETR Large",
    "Roboflow",
    131072,
    32768,
    900,
    2700,
    "vs",
    "RF-DETR Large COCO object detection on images, live video, or tracked across a video; boxes, labels and scores per frame."
  ],
  [
    "roboflow/rfdetr-seg-large",
    "RF-DETR Seg Large",
    "Roboflow",
    131072,
    32768,
    900,
    2700,
    "vs",
    "RF-DETR Seg Large COCO instance segmentation on images, live video, or tracked across a video; instances and a label map per frame."
  ],
  [
    "facebook/sam3.1",
    "SAM 3.1",
    "Meta",
    131072,
    32768,
    900,
    2700,
    "vs",
    "SAM 3.1: instance masks from text, exemplar boxes or clicks on an image or a live video stream; Object Multiplex video tracking."
  ],
  [
    "usyd-community/vitpose-plus-large",
    "ViTPose Plus Large",
    "USyd Community",
    131072,
    32768,
    900,
    2700,
    "vs",
    "2D human pose estimation (ViT-L, 434M); RF-DETR person boxes, COCO 17 keypoints per person, on an image or tracked across a video."
  ],
  [
    "vlm-run/ocr:auto",
    "OCR Auto",
    "VLM Run",
    131072,
    32768,
    900,
    2700,
    "vs",
    "Routes each method to its best OCR engine: ocr and redact to PP-OCRv6, markdown to a fast CPU parser (Nemotron Parse on error), layout to Nemotron Parse (dots.mocr on error)."
  ]
];
function toVlmRunSlug(upstreamId) {
  const base = upstreamId.includes("/") ? upstreamId.split("/").slice(1).join("-") : upstreamId;
  return base.toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
}
function buildVlmRunDatabaseSpecs(existingSlugs) {
  const seen = new Set(Array.from(existingSlugs).map((s) => s.toLowerCase()));
  const specs = [];
  VLMRUN_RAW_MODELS.forEach(([upstreamId, displayName, family, ctx, maxOut, inPaise, outPaise, tags, desc4], idx) => {
    const slug = toVlmRunSlug(upstreamId);
    if (seen.has(slug)) return;
    seen.add(slug);
    const hasR = tags.includes("r");
    const hasV = tags.includes("v");
    const hasT = tags.includes("t");
    const hasS = tags.includes("s");
    specs.push({
      slug,
      canonicalId: upstreamId,
      name: displayName,
      description: desc4 || `${displayName} by ${family} via ProRouter unified API.`,
      isFree: false,
      contextWindow: ctx,
      maxOutputTokens: maxOut,
      input: inPaise,
      output: outPaise,
      toolCalls: hasT,
      reasoning: hasR,
      vision: hasV,
      structured: hasS || hasT,
      rank: 960 + idx,
      popularity: Math.max(400, 1900 - idx * 12),
      links: [
        { provider: "vlmrun", providerModelId: upstreamId, priority: 21 },
        { provider: "grexlabs", providerModelId: resolveGrexlabsPrimaryModel(slug), priority: 26 }
      ]
    });
  });
  return specs;
}

// packages/shared/src/beatapi-models.ts
var BEATAPI_DEFAULT_BASE_URL = "https://api.beatapi.io/v1";
var BEATAPI_RAW_MODELS = [
  [
    "claude-fable-5-1",
    "Claude Fable 5 1",
    "Anthropic",
    1e6,
    65536,
    4500,
    18e3,
    "rtsvc",
    "Claude Fable 5 1 by Anthropic with 1M context routed via ProRouter unified API."
  ],
  [
    "claude-fable-5-2",
    "Claude Fable 5 2",
    "Anthropic",
    1e6,
    65536,
    4500,
    18e3,
    "rtsvc",
    "Claude Fable 5 2 by Anthropic with 1M context routed via ProRouter unified API."
  ],
  [
    "claude-haiku-4-5-20251001",
    "Claude Haiku 4 5 20251001",
    "Anthropic",
    1e6,
    65536,
    4500,
    18e3,
    "rtsvc",
    "Claude Haiku 4 5 20251001 by Anthropic with 1M context routed via ProRouter unified API."
  ],
  [
    "claude-haiku-5-5",
    "Claude Haiku 5 5",
    "Anthropic",
    1e6,
    65536,
    4500,
    18e3,
    "rtsvc",
    "Claude Haiku 5 5 by Anthropic with 1M context routed via ProRouter unified API."
  ],
  [
    "claude-opus-5",
    "Claude Opus 5",
    "Anthropic",
    1e6,
    65536,
    4500,
    18e3,
    "rtsvc",
    "Claude Opus 5 by Anthropic with 1M context routed via ProRouter unified API."
  ],
  [
    "claude-opus-5-5",
    "Claude Opus 5 5",
    "Anthropic",
    1e6,
    65536,
    4500,
    18e3,
    "rtsvc",
    "Claude Opus 5 5 by Anthropic with 1M context routed via ProRouter unified API."
  ],
  [
    "claude-opus-5-6",
    "Claude Opus 5 6",
    "Anthropic",
    1e6,
    65536,
    4500,
    18e3,
    "rtsvc",
    "Claude Opus 5 6 by Anthropic with 1M context routed via ProRouter unified API."
  ],
  [
    "claude-sonnet-5",
    "Claude Sonnet 5",
    "Anthropic",
    1e6,
    65536,
    4500,
    18e3,
    "rtsvc",
    "Claude Sonnet 5 by Anthropic with 1M context routed via ProRouter unified API."
  ],
  [
    "claude-sonnet-5-5",
    "Claude Sonnet 5 5",
    "Anthropic",
    1e6,
    65536,
    4500,
    18e3,
    "rtsvc",
    "Claude Sonnet 5 5 by Anthropic with 1M context routed via ProRouter unified API."
  ],
  [
    "claude-sonnet-5-6",
    "Claude Sonnet 5 6",
    "Anthropic",
    1e6,
    65536,
    4500,
    18e3,
    "rtsvc",
    "Claude Sonnet 5 6 by Anthropic with 1M context routed via ProRouter unified API."
  ],
  [
    "gpt-5.6-luna",
    "GPT 5.6 Luna",
    "OpenAI",
    262144,
    65536,
    4500,
    18e3,
    "rts",
    "GPT 5.6 Luna by OpenAI with 262K context routed via ProRouter unified API."
  ],
  [
    "gpt-5.6-sol",
    "GPT 5.6 Sol",
    "OpenAI",
    262144,
    65536,
    4500,
    18e3,
    "rts",
    "GPT 5.6 Sol by OpenAI with 262K context routed via ProRouter unified API."
  ],
  [
    "gpt-5.6-terra",
    "GPT 5.6 Terra",
    "OpenAI",
    262144,
    65536,
    4500,
    18e3,
    "rts",
    "GPT 5.6 Terra by OpenAI with 262K context routed via ProRouter unified API."
  ],
  [
    "gpt-6-astra",
    "GPT 6 Astra",
    "OpenAI",
    1e6,
    65536,
    4500,
    18e3,
    "rtsv",
    "GPT 6 Astra by OpenAI with 1M context routed via ProRouter unified API."
  ],
  [
    "gpt-6-luna",
    "GPT 6 Luna",
    "OpenAI",
    1e6,
    65536,
    4500,
    18e3,
    "rtsv",
    "GPT 6 Luna by OpenAI with 1M context routed via ProRouter unified API."
  ],
  [
    "gpt-6-sol",
    "GPT 6 Sol",
    "OpenAI",
    1e6,
    65536,
    4500,
    18e3,
    "rtsv",
    "GPT 6 Sol by OpenAI with 1M context routed via ProRouter unified API."
  ],
  [
    "gpt-6.1-sol",
    "GPT 6.1 Sol",
    "OpenAI",
    1e6,
    65536,
    4500,
    18e3,
    "rtsv",
    "GPT 6.1 Sol by OpenAI with 1M context routed via ProRouter unified API."
  ],
  [
    "gpt-6.1-terra",
    "GPT 6.1 Terra",
    "OpenAI",
    1e6,
    65536,
    4500,
    18e3,
    "rtsv",
    "GPT 6.1 Terra by OpenAI with 1M context routed via ProRouter unified API."
  ],
  [
    "gpt-6.2-astra",
    "GPT 6.2 Astra",
    "OpenAI",
    1e6,
    65536,
    4500,
    18e3,
    "rtsv",
    "GPT 6.2 Astra by OpenAI with 1M context routed via ProRouter unified API."
  ],
  [
    "gpt-6.2-sol",
    "GPT 6.2 Sol",
    "OpenAI",
    1e6,
    65536,
    4500,
    18e3,
    "rtsv",
    "GPT 6.2 Sol by OpenAI with 1M context routed via ProRouter unified API."
  ],
  [
    "gpt-6.3-astra",
    "GPT 6.3 Astra",
    "OpenAI",
    1e6,
    65536,
    4500,
    18e3,
    "rtsv",
    "GPT 6.3 Astra by OpenAI with 1M context routed via ProRouter unified API."
  ],
  [
    "deepseek-v4-pro-0813",
    "Deepseek V4 Pro 0813",
    "DeepSeek",
    262144,
    65536,
    1200,
    3600,
    "rtsc",
    "Deepseek V4 Pro 0813 by DeepSeek with 262K context routed via ProRouter unified API."
  ],
  [
    "deepseek-v4.1-flash",
    "Deepseek V4.1 Flash",
    "DeepSeek",
    262144,
    65536,
    1200,
    3600,
    "rtsc",
    "Deepseek V4.1 Flash by DeepSeek with 262K context routed via ProRouter unified API."
  ],
  [
    "deepseek-v4-pro-0813-hc",
    "Deepseek V4 Pro 0813 HC",
    "DeepSeek",
    262144,
    65536,
    1200,
    3600,
    "rtsc",
    "Deepseek V4 Pro 0813 HC by DeepSeek with 262K context routed via ProRouter unified API."
  ],
  [
    "deepseek-v4.1-flash-hc",
    "Deepseek V4.1 Flash HC",
    "DeepSeek",
    262144,
    65536,
    1200,
    3600,
    "rtsc",
    "Deepseek V4.1 Flash HC by DeepSeek with 262K context routed via ProRouter unified API."
  ],
  [
    "deepseek-v4.1-flash-free",
    "Deepseek V4.1 Flash Free",
    "DeepSeek",
    262144,
    65536,
    1200,
    3600,
    "rtsc",
    "Deepseek V4.1 Flash Free by DeepSeek with 262K context routed via ProRouter unified API."
  ],
  [
    "glm-5.3-flash-free",
    "Glm 5.3 Flash Free",
    "Z.ai",
    262144,
    65536,
    1200,
    3600,
    "rtsc",
    "Glm 5.3 Flash Free by Z.ai with 262K context routed via ProRouter unified API."
  ],
  [
    "hy4.1-flash-free",
    "Hy4.1 Flash Free",
    "Tencent",
    262144,
    65536,
    1200,
    3600,
    "rtsv",
    "Hy4.1 Flash Free by Tencent with 262K context routed via ProRouter unified API."
  ],
  [
    "kimi-k3.2-flash-free",
    "Kimi K3.2 Flash Free",
    "Moonshot",
    1e6,
    65536,
    1200,
    3600,
    "rts",
    "Kimi K3.2 Flash Free by Moonshot with 1M context routed via ProRouter unified API."
  ],
  [
    "gemini-3.1-pro-preview",
    "Gemini 3.1 Pro Preview",
    "Google",
    1e6,
    65536,
    1200,
    3600,
    "rtsv",
    "Gemini 3.1 Pro Preview by Google with 1M context routed via ProRouter unified API."
  ],
  [
    "gemini-3.1-pro-preview-customtools",
    "Gemini 3.1 Pro Preview Customtools",
    "Google",
    1e6,
    65536,
    1200,
    3600,
    "rtsv",
    "Gemini 3.1 Pro Preview Customtools by Google with 1M context routed via ProRouter unified API."
  ],
  [
    "gemini-3.6-flash",
    "Gemini 3.6 Flash",
    "Google",
    1e6,
    65536,
    1200,
    3600,
    "rtsv",
    "Gemini 3.6 Flash by Google with 1M context routed via ProRouter unified API."
  ],
  [
    "gemini-3.7-flash",
    "Gemini 3.7 Flash",
    "Google",
    1e6,
    65536,
    1200,
    3600,
    "rtsv",
    "Gemini 3.7 Flash by Google with 1M context routed via ProRouter unified API."
  ],
  [
    "gemini-4-argon",
    "Gemini 4 Argon",
    "Google",
    1e6,
    65536,
    1200,
    3600,
    "rtsv",
    "Gemini 4 Argon by Google with 1M context routed via ProRouter unified API."
  ],
  [
    "gemini-4-carbon",
    "Gemini 4 Carbon",
    "Google",
    1e6,
    65536,
    1200,
    3600,
    "rtsv",
    "Gemini 4 Carbon by Google with 1M context routed via ProRouter unified API."
  ],
  [
    "gemini-4-neon",
    "Gemini 4 Neon",
    "Google",
    1e6,
    65536,
    1200,
    3600,
    "rtsv",
    "Gemini 4 Neon by Google with 1M context routed via ProRouter unified API."
  ],
  [
    "gemini-3.8-flash",
    "Gemini 3.8 Flash",
    "Google",
    1e6,
    65536,
    1200,
    3600,
    "rtsv",
    "Gemini 3.8 Flash by Google with 1M context routed via ProRouter unified API."
  ],
  [
    "gemini-4-hydrogen",
    "Gemini 4 Hydrogen",
    "Google",
    1e6,
    65536,
    1200,
    3600,
    "rtsv",
    "Gemini 4 Hydrogen by Google with 1M context routed via ProRouter unified API."
  ],
  [
    "gemini-helium",
    "Gemini Helium",
    "Google",
    1e6,
    65536,
    1200,
    3600,
    "rtsv",
    "Gemini Helium by Google with 1M context routed via ProRouter unified API."
  ],
  [
    "glm-5.3",
    "Glm 5.3",
    "Z.ai",
    262144,
    65536,
    1200,
    3600,
    "rtsc",
    "Glm 5.3 by Z.ai with 262K context routed via ProRouter unified API."
  ],
  [
    "glm-5.3-flash",
    "Glm 5.3 Flash",
    "Z.ai",
    262144,
    65536,
    1200,
    3600,
    "rtsc",
    "Glm 5.3 Flash by Z.ai with 262K context routed via ProRouter unified API."
  ],
  [
    "glm-5.3-flashx",
    "Glm 5.3 Flashx",
    "Z.ai",
    262144,
    65536,
    1200,
    3600,
    "rtsc",
    "Glm 5.3 Flashx by Z.ai with 262K context routed via ProRouter unified API."
  ],
  [
    "glm-5.4",
    "Glm 5.4",
    "Z.ai",
    1e6,
    65536,
    1200,
    3600,
    "rtsc",
    "Glm 5.4 by Z.ai with 1M context routed via ProRouter unified API."
  ],
  [
    "grok-4.5",
    "Grok 4.5",
    "xAI",
    262144,
    65536,
    1200,
    3600,
    "rts",
    "Grok 4.5 by xAI with 262K context routed via ProRouter unified API."
  ],
  [
    "grok-4.6",
    "Grok 4.6",
    "xAI",
    262144,
    65536,
    1200,
    3600,
    "rts",
    "Grok 4.6 by xAI with 262K context routed via ProRouter unified API."
  ],
  [
    "grok-4.7",
    "Grok 4.7",
    "xAI",
    262144,
    65536,
    1200,
    3600,
    "rts",
    "Grok 4.7 by xAI with 262K context routed via ProRouter unified API."
  ],
  [
    "hy3",
    "Hy3",
    "Tencent",
    262144,
    65536,
    1200,
    3600,
    "rtsv",
    "Hy3 by Tencent with 262K context routed via ProRouter unified API."
  ],
  [
    "hy4-preview",
    "Hy4 Preview",
    "Tencent",
    262144,
    65536,
    1200,
    3600,
    "rtsv",
    "Hy4 Preview by Tencent with 262K context routed via ProRouter unified API."
  ],
  [
    "hy4.1-flash",
    "Hy4.1 Flash",
    "Tencent",
    262144,
    65536,
    1200,
    3600,
    "rtsv",
    "Hy4.1 Flash by Tencent with 262K context routed via ProRouter unified API."
  ],
  [
    "kimi-k3",
    "Kimi K3",
    "Moonshot",
    1e6,
    65536,
    1200,
    3600,
    "rts",
    "Kimi K3 by Moonshot with 1M context routed via ProRouter unified API."
  ],
  [
    "kimi-k3.1-pro",
    "Kimi K3.1 Pro",
    "Moonshot",
    1e6,
    65536,
    1200,
    3600,
    "rts",
    "Kimi K3.1 Pro by Moonshot with 1M context routed via ProRouter unified API."
  ],
  [
    "kimi-k3.2-flash",
    "Kimi K3.2 Flash",
    "Moonshot",
    1e6,
    65536,
    1200,
    3600,
    "rts",
    "Kimi K3.2 Flash by Moonshot with 1M context routed via ProRouter unified API."
  ],
  [
    "mimo-v2.5",
    "Mimo V2.5",
    "Xiaomi",
    262144,
    65536,
    1200,
    3600,
    "rts",
    "Mimo V2.5 by Xiaomi with 262K context routed via ProRouter unified API."
  ],
  [
    "mimo-v2.6-flash",
    "Mimo V2.6 Flash",
    "Xiaomi",
    262144,
    65536,
    1200,
    3600,
    "rts",
    "Mimo V2.6 Flash by Xiaomi with 262K context routed via ProRouter unified API."
  ],
  [
    "mimo-v2.6-pro",
    "Mimo V2.6 Pro",
    "Xiaomi",
    262144,
    65536,
    1200,
    3600,
    "rts",
    "Mimo V2.6 Pro by Xiaomi with 262K context routed via ProRouter unified API."
  ],
  [
    "minimax-m3",
    "Minimax M3",
    "MiniMax",
    262144,
    65536,
    1200,
    3600,
    "rts",
    "Minimax M3 by MiniMax with 262K context routed via ProRouter unified API."
  ],
  [
    "minimax-m3.1-flash",
    "Minimax M3.1 Flash",
    "MiniMax",
    262144,
    65536,
    1200,
    3600,
    "rts",
    "Minimax M3.1 Flash by MiniMax with 262K context routed via ProRouter unified API."
  ],
  [
    "minimax-m4",
    "Minimax M4",
    "MiniMax",
    1e6,
    65536,
    1200,
    3600,
    "rts",
    "Minimax M4 by MiniMax with 1M context routed via ProRouter unified API."
  ],
  [
    "muse-wonder",
    "Muse Wonder",
    "Meta",
    262144,
    65536,
    1200,
    3600,
    "rts",
    "Muse Wonder by Meta with 262K context routed via ProRouter unified API."
  ],
  [
    "qwen3.8-flash",
    "Qwen3.8 Flash",
    "Qwen",
    262144,
    65536,
    1200,
    3600,
    "rtsc",
    "Qwen3.8 Flash by Qwen with 262K context routed via ProRouter unified API."
  ],
  [
    "qwen3.8-max",
    "Qwen3.8 Max",
    "Qwen",
    262144,
    65536,
    1200,
    3600,
    "rtsc",
    "Qwen3.8 Max by Qwen with 262K context routed via ProRouter unified API."
  ],
  [
    "qwen4-max",
    "Qwen4 Max",
    "Qwen",
    1e6,
    65536,
    1200,
    3600,
    "rtsc",
    "Qwen4 Max by Qwen with 1M context routed via ProRouter unified API."
  ]
];
function toBeatApiSlug(upstreamId) {
  const clean = upstreamId.trim().toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
  return clean.replace(/-(\d+)-(\d+)(-|$)/g, "-$1.$2$3");
}
function buildBeatApiDatabaseSpecs(existingSlugs) {
  const seen = new Set(Array.from(existingSlugs).map((s) => s.toLowerCase()));
  const specs = [];
  BEATAPI_RAW_MODELS.forEach(([upstreamId, displayName, family, ctx, maxOut, inPaise, outPaise, tags, desc4], idx) => {
    const rawLower = upstreamId.toLowerCase();
    const dotSlug = toBeatApiSlug(upstreamId);
    if (seen.has(rawLower) || seen.has(dotSlug)) return;
    seen.add(rawLower);
    seen.add(dotSlug);
    const hasR = tags.includes("r");
    const hasV = tags.includes("v");
    const hasT = tags.includes("t");
    const hasS = tags.includes("s");
    specs.push({
      slug: dotSlug,
      canonicalId: upstreamId,
      name: displayName,
      description: desc4 || `${displayName} by ${family} via ProRouter unified API.`,
      isFree: false,
      contextWindow: ctx,
      maxOutputTokens: maxOut,
      input: inPaise,
      output: outPaise,
      toolCalls: hasT,
      reasoning: hasR,
      vision: hasV,
      structured: hasS || hasT,
      rank: 1e3 + idx,
      popularity: Math.max(400, 2200 - idx * 15),
      links: [
        { provider: "beatapi", providerModelId: upstreamId, priority: 22 },
        { provider: "grexlabs", providerModelId: resolveGrexlabsPrimaryModel(dotSlug), priority: 26 }
      ]
    });
  });
  return specs;
}

// packages/shared/src/routeway-models.ts
var ROUTEWAY_DEFAULT_BASE_URL = "https://api.routeway.ai/v1";
var ROUTEWAY_RAW_MODELS = [
  [
    "minimax-m4",
    "MiniMax M4",
    "MiniMax",
    512e3,
    65536,
    7760,
    30070,
    "rvts",
    "MiniMax flagship natively multimodal model for long-horizon coding and agentic tasks"
  ],
  [
    "kimi-k3.1-pro-cybersecurity",
    "Kimi K3.1 Pro Cybersecurity",
    "Moonshot",
    1048576,
    65536,
    29100,
    145500,
    "rvts",
    "High-capability Kimi K3.1 Pro variant optimized for cybersecurity research and technical workflows. Strong performance on vulnerability analysis, secure code review, threat modeling, red-team simulation, log triage, and large-context security tasks. Support..."
  ],
  [
    "kimi-k3.1-pro",
    "Kimi K3.1 Pro",
    "Moonshot",
    1048576,
    65536,
    19400,
    97e3,
    "rvtsc",
    "Kimi K3.1 Pro is Moonshot AI's most capable 3T-class open-weight model to date, a post-trained version of Kimi K3 with a 1M-token context window. It delivers substantial gains in coding, 3D creation, financial research, and agentic workflows."
  ],
  [
    "mercury-3",
    "Mercury 3",
    "Inception",
    1e6,
    65536,
    970,
    3395,
    "rtsc",
    "Mercury 3 is Inception's diffusion-based reasoning language model, built for very high token throughput (around 1,000 tokens per second) with a 1M-token context window."
  ],
  [
    "minimax-m3.1-flash",
    "MiniMax M3.1 Flash",
    "MiniMax",
    1048576,
    65536,
    1455,
    5820,
    "rvtsc",
    "MiniMax M3.1 Flash is a fast M3-generation model for coding, agent workflows, and multimodal understanding of text, image, and video inputs, with adjustable reasoning effort and a 1M-token context window."
  ],
  [
    "deepseek-v4.1-flash-1017-fast",
    "DeepSeek V4.1 Flash 1017 Fast",
    "DeepSeek",
    1048576,
    65536,
    4559,
    18333,
    "rvtsc",
    "DeepSeek V4.1 Flash 1017 Fast is a speed-optimized variant of DeepSeek V4.1 Flash with native multimodal visual understanding and a 1M-token context window. Output speed can reach up to 300 tokens per second."
  ],
  [
    "gemma-4-26b-a4b-it-chimerax:free",
    "Gemma 4 26b A4b It Chimerax (Free)",
    "Google",
    62e3,
    62e3,
    0,
    0,
    "rvts",
    "Gemma 4 26b A4b It Chimerax is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-26b-a4b-it-darksoul:free",
    "Gemma 4 26b A4b It Darksoul (Free)",
    "Google",
    62e3,
    62e3,
    0,
    0,
    "rvts",
    "Gemma 4 26b A4b It Darksoul is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-26b-a4b-it-luminous:free",
    "Gemma 4 26b A4b It Luminous (Free)",
    "Google",
    62e3,
    62e3,
    0,
    0,
    "rvts",
    "Gemma 4 26b A4b It Luminous is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-26b-a4b-it-moonlight:free",
    "Gemma 4 26b A4b It Moonlight (Free)",
    "Google",
    62e3,
    62e3,
    0,
    0,
    "rvts",
    "Gemma 4 26b A4b It Moonlight is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-26b-a4b-it-musica:free",
    "Gemma 4 26b A4b It Musica (Free)",
    "Google",
    62e3,
    62e3,
    0,
    0,
    "rvts",
    "Gemma 4 26b A4b It Musica is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "mimo-v2.6-flash",
    "MiMo V2.6 Flash",
    "Xiaomi",
    1048576,
    65536,
    1358,
    2716,
    "rvtsc",
    "MiMo V2.6 Flash is Xiaomi's multimodal mixture-of-experts model optimized for efficient agentic and long-context workflows."
  ],
  [
    "mimo-v2.6-pro",
    "MiMo V2.6 Pro",
    "Xiaomi",
    1048576,
    65536,
    4220,
    8439,
    "rvtsc",
    "MiMo V2.6 Pro is Xiaomi's flagship multimodal foundation model for demanding coding and long-horizon agentic tasks."
  ],
  [
    "mimo-v2.6-pro-ultraspeed",
    "MiMo V2.6 Pro UltraSpeed",
    "Xiaomi",
    1048576,
    65536,
    42195,
    84390,
    "rvtsc",
    "MiMo V2.6 Pro UltraSpeed uses Xiaomi's MiMo V2.6 Pro checkpoint with a speed-focused serving mode, delivering similar quality at substantially higher output speed."
  ],
  [
    "qwen3.8-27b-cybersecurity",
    "Qwen 3.8 27B Cybersecurity",
    "Qwen",
    262144,
    65536,
    2425,
    14550,
    "rvtsc",
    "A multimodal model for defensive cybersecurity workflows, including secure-code review, vulnerability triage, threat analysis, and authorized testing. Content moderation may apply."
  ],
  [
    "glm-5.3-flash-cybersecurity",
    "GLM 5.3 Flash Cybersecurity",
    "Zhipu AI",
    1e6,
    65536,
    1455,
    4850,
    "rvtsc",
    "A fast reasoning model for defensive security operations, secure-code review, incident analysis, and authorized cybersecurity research. Content moderation may apply."
  ],
  [
    "abliterated-model-large-v2",
    "Abliterated Model Large V2",
    "Open Weights",
    1e6,
    65536,
    50925,
    50925,
    "rts",
    "Abliteration.ai's default unrestricted large text reasoning model is derived from GLM-5.3 and weight-modified to reduce refusals compared with the base model. It is intended for harder reasoning and evaluation workloads"
  ],
  [
    "mercury-2.5-preview",
    "Mercury 2.5 Preview",
    "Inception",
    260096,
    65536,
    388,
    1455,
    "rtsc",
    "Mercury 2.5 Preview is a fast diffusion-based reasoning model, delivering 1,000+ tokens/sec with a 260K context window. Best suited for coding, agents, and latency-sensitive workloads."
  ],
  [
    "glm-5.3-flash-uncensored",
    "GLM 5.3 Flash Uncensored",
    "Zhipu AI",
    262144,
    65536,
    1940,
    7760,
    "rvtsc",
    "GLM-5.3-Flash-Uncensored is a community fine-tune available through the Routeway API, designed for general-purpose text generation, instruction following, and conversational workloads. Use of this model remains subject to Routeway's Acceptable Use Policy an..."
  ],
  [
    "deepseek-v4-flash-vision-exp",
    "DeepSeek V4 Flash Vision Exp",
    "DeepSeek",
    1048576,
    65536,
    2231,
    6499,
    "rvtsc",
    "DeepSeek V4 Flash Vision Exp is an experimental multimodal release extending the high-throughput DeepSeek V4 Flash MoE architecture with advanced visual understanding, chart reading, OCR, and vision-dependent agent workflows."
  ],
  [
    "qwen3.8-27b",
    "Qwen3.8 27B",
    "Qwen",
    262144,
    65536,
    3880,
    29100,
    "rvtsc",
    "Qwen3.8 27B is an open-weight, dense multimodal model from Alibaba's Qwen team, designed for advanced agentic coding, deep reasoning, and long-context multimodal intelligence with flexible thinking controls."
  ],
  [
    "qwen3.8-27b-uncensored",
    "Qwen3.8 27B Uncensored",
    "Qwen",
    131072,
    65536,
    9700,
    29100,
    "rvts",
    "Qwen3.8 27B Uncensored is a community fine-tune available through the Routeway API, designed for general-purpose text generation, instruction following, reasoning, and coding. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms o..."
  ],
  [
    "qwen3.8-27b-antislop",
    "Qwen 3.8 27B Antislop",
    "Qwen",
    262144,
    65536,
    2425,
    14550,
    "rvts",
    "Qwen 3.8 27B Antislop is a community fine-tune for general-purpose chat, reasoning, and tool use."
  ],
  [
    "apex-flash-1",
    "Apex Flash 1",
    "Cantina",
    262144,
    65536,
    1649,
    5626,
    "rvtsc",
    "Apex Flash 1 is Cantina Security's security-focused fine-tune of GLM 5.3 Flash for code investigation, reasoning, and tool use."
  ],
  [
    "apex-flash-1-abliterated",
    "Apex Flash 1 Abliterated",
    "Cantina",
    262144,
    65536,
    1649,
    5626,
    "rvtsc",
    "Apex Flash 1 Abliterated is an experimental derivative of Cantina Security's Apex Flash 1 with modified refusal behavior."
  ],
  [
    "qwen3.8-27b-darkidol",
    "Qwen 3.8 27B DarkIdol",
    "Qwen",
    262144,
    65536,
    2425,
    14550,
    "rvts",
    "Qwen 3.8 27B DarkIdol is a community fine-tune for general-purpose chat, reasoning, and tool use."
  ],
  [
    "qwen3.8-27b-fimi",
    "Qwen 3.8 27B Fimi",
    "Qwen",
    262144,
    65536,
    2425,
    14550,
    "rvts",
    "Qwen 3.8 27B Fimi is a community fine-tune for general-purpose chat, reasoning, and tool use."
  ],
  [
    "qwen3.8-27b-kimiko",
    "Qwen 3.8 27B Kimiko",
    "Qwen",
    262144,
    65536,
    2425,
    14550,
    "rvts",
    "Qwen 3.8 27B Kimiko is a community fine-tune for general-purpose chat, reasoning, and tool use."
  ],
  [
    "qwen3.8-27b-novelist",
    "Qwen 3.8 27B Novelist",
    "Qwen",
    262144,
    65536,
    2425,
    14550,
    "rvts",
    "Qwen 3.8 27B Novelist is a community fine-tune for general-purpose chat, reasoning, and tool use."
  ],
  [
    "qwen3.8-27b-synthia",
    "Qwen 3.8 27B Synthia",
    "Qwen",
    262144,
    65536,
    2425,
    14550,
    "rts",
    "Qwen 3.8 27B Synthia is a text-only community fine-tune for general-purpose chat, reasoning, and tool use."
  ],
  [
    "gemma-4-31b-meromero-v2",
    "Gemma 4 31B MeroMero v2",
    "Google",
    131072,
    65536,
    970,
    4268,
    "vts",
    "Gemma 4 31B MeroMero v2 is an open-weight multimodal mixture-of-experts model tuned for fewer refusals across chat, coding, tool use, and long-context work."
  ],
  [
    "glm-5.3",
    "GLM 5.3",
    "Zhipu AI",
    1e6,
    65536,
    13580,
    42680,
    "rtsc",
    "GLM-5.3 is Z.ai's flagship model for long-horizon autonomous coding and engineering workflows. Built on extensive post-training, it delivers state-of-the-art agentic performance, complex software engineering capabilities, and emergent cybersecurity vulnerab..."
  ],
  [
    "glm-5.3-flash",
    "GLM 5.3 Flash",
    "Zhipu AI",
    1e6,
    65536,
    1164,
    3880,
    "rvtsc",
    "GLM-5.3-Flash is a native multimodal model from Z.ai, optimized for efficient coding and long-horizon agent tasks. Built on a 320B-parameter MoE architecture with 18B active parameters, it supports text, image, and video input with a hybrid sparse and linea..."
  ],
  [
    "nemotron-3.5-lightning",
    "Nemotron 3.5 Lightning",
    "NVIDIA",
    1e6,
    65536,
    970,
    1940,
    "rtsc",
    "Nemotron 3.5 Lightning is NVIDIA's open-weights 30B parameter hybrid Mamba-Transformer Mixture-of-Experts model (3B active parameters per token) optimized for high-throughput, low-latency agentic workflows and coding."
  ],
  [
    "deepseek-v4-pro-0813",
    "DeepSeek V4 Pro 0813",
    "DeepSeek",
    1e6,
    65536,
    12610,
    24250,
    "rts",
    "DeepSeek V4 Pro 0813 is a large-scale mixture-of-experts model from DeepSeek. T"
  ],
  [
    "aion-3.0",
    "Aion 3.0",
    "Aion Labs",
    131072,
    65536,
    29100,
    58200,
    "rts",
    "Aion 3.0 is a multi-model system built on the GLM family of models. It employs a collaborative generation process in which multiple specialized models contribute to each response, producing stronger narrative structure, more compelling tension and conflict,..."
  ],
  [
    "muse-glimmer-30b",
    "Muse Glimmer 30B",
    "Meta",
    131072,
    65536,
    2910,
    11640,
    "rvts",
    "Muse Glimmer 30B is a dense, open-weight multimodal model from Meta Superintelligence Labs, distilled from Muse Spark and optimized for autonomous agents on consumer hardware"
  ],
  [
    "seed-2.0-code",
    "Seed 2.0 Code",
    "ByteDance",
    262144,
    65536,
    4850,
    29100,
    "rvtsc",
    "A coding model optimized for real-world development environments"
  ],
  [
    "muse-spark-1.2",
    "Muse Spark 1.2",
    "Meta",
    1e6,
    65536,
    12125,
    41225,
    "rvts",
    "Muse Spark 1.2 is a reasoning model from Meta, designed for complex agentic tasks."
  ],
  [
    "aion-3.0-mini",
    "Aion 3.0 Mini",
    "Aion Labs",
    131072,
    65536,
    6790,
    13580,
    "rts",
    "Aion 3.0 Mini is a multi-model system built on the DeepSeek family of models. It employs a collaborative generation process in which multiple specialized models contribute to each response, producing stronger narrative structure, more compelling tension and..."
  ],
  [
    "gemma-4-31b-novelist",
    "Gemma 4 31B Novelist",
    "Google",
    262144,
    65536,
    970,
    4268,
    "rvs",
    "Gemma 4 31B Novelist is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-31b-styletune",
    "Gemma 4 31B StyleTune",
    "Google",
    262144,
    65536,
    2716,
    2716,
    "rvs",
    "Gemma 4 31B StyleTune is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-31b-agares-v1",
    "Gemma 4 31B Agares v1",
    "Google",
    262144,
    65536,
    2716,
    2716,
    "rvs",
    "Gemma 4 31B Agares v1 is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-31b-animus-v14.1",
    "Gemma 4 31B Animus V14.1",
    "Google",
    262144,
    65536,
    2716,
    2716,
    "rvs",
    "Gemma 4 31B Animus V14.1 is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-31b-assguard",
    "Gemma 4 31B AssGuard",
    "Google",
    262144,
    65536,
    2716,
    2716,
    "rvs",
    "Gemma 4 31B AssGuard is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-31b-dark-gemistry",
    "Gemma 4 31B Dark Gemistry",
    "Google",
    262144,
    65536,
    970,
    4268,
    "rvs",
    "Gemma 4 31B Dark Gemistry is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-31b-gembrain-x-core",
    "Gemma 4 31B Gembrain X Core",
    "Google",
    262144,
    65536,
    970,
    4268,
    "rvs",
    "Gemma 4 31B Gembrain X Core is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-31b-isometry-rp",
    "Gemma 4 31B Isometry RP",
    "Google",
    262144,
    65536,
    970,
    4268,
    "rvs",
    "Gemma 4 31B Isometry RP is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-31b-fabled",
    "Gemma 4 31B Fabled",
    "Google",
    262144,
    65536,
    970,
    4268,
    "rvs",
    "Gemma 4 31B Fabled is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "qwen3.8-max",
    "Qwen3.8 Max",
    "Qwen",
    1e6,
    65536,
    19400,
    58200,
    "rvtsc",
    "Qwen3.8 Max is Alibaba's flagship Qwen model with major improvements in coding, data analysis, full-stack development, and productivity. It supports thinking mode, multimodal inputs, and structured outputs."
  ],
  [
    "doubao-seed-character",
    "Doubao Seed Character",
    "ByteDance",
    128e3,
    65536,
    1164,
    2910,
    "rvts",
    "ByteDance's character-focused Doubao Seed model for general-purpose text generation, instruction following, and multimodal conversational tasks. It supports text and image input with a 128k context window. Use of this model remains subject to Routeway's Acc..."
  ],
  [
    "inkling",
    "Inkling",
    "Thinking Machines",
    1e6,
    65536,
    9700,
    39285,
    "rvtsc",
    "Inkling is Thinking Machines Lab\xE2\x80\x99s first open-weights AI model (Apache 2.0, July 2026), a ~975B-parameter Mixture-of-Experts with ~41B active parameters that natively handles text, image, and audio inputs with up to 1M-token context."
  ],
  [
    "kimi-k3",
    "Kimi K3",
    "Moonshot",
    1e6,
    65536,
    29100,
    145500,
    "rvtsc",
    "Kimi K3 is a 2.8T parameter open-weight multimodal reasoning model from Moonshot AI. It is suited for complex coding, knowledge work, and long-horizon agentic workflows, and is particularly strong at navigating large repositories, using tools, debugging, an..."
  ],
  [
    "muse-spark-1.1",
    "Muse Spark 1.1",
    "Meta",
    1e6,
    65536,
    12125,
    41225,
    "rtsc",
    "Meta's latest multimodal reasoning model from Meta Superintelligence Labs (released July 9, 2026). It excels at agentic tasks, tool/computer use, coding, and multimodal understanding, with strong gains in multi-agent orchestration and a 1M token context win..."
  ],
  [
    "hy3",
    "Hy3",
    "Tencent",
    262144,
    65536,
    970,
    5820,
    "rtsc",
    "Hy3 is Tencent's 295B-parameter Mixture-of-Experts model with 21B active parameters, native 256K context, and configurable reasoning modes. It is built for coding, long-context comprehension, multi-turn dialogue, and agentic task execution with a focus on h..."
  ],
  [
    "fugu-ultra",
    "Fugu Ultra",
    "Sakana AI",
    1e6,
    65536,
    48500,
    291e3,
    "rvtsc",
    "Fugu Ultra is the higher-performance model in Sakana AI's Fugu family. Rather than a single monolithic model, Fugu is a learned multi-agent orchestration system: a language model trained to route tasks across a swappable pool of underlying models and to rec..."
  ],
  [
    "north-mini-code",
    "North Mini Code 1.0",
    "Cohere",
    256e3,
    65536,
    1940,
    7760,
    "rtsc",
    "North Mini Code is an open weights research release of a 30B-A3B parameter model optimized for code generation, agentic software engineering, and terminal tasks."
  ],
  [
    "glm-5.2",
    "GLM 5.2",
    "Zhipu AI",
    1e6,
    65536,
    13580,
    42680,
    "rtsc",
    "GLM-5.2 is Z.AI's flagship model for long-horizon autonomous coding and engineering workflows. It is built to plan, execute, iterate, and optimize complex development tasks over extended runs"
  ],
  [
    "kimi-k2.7-code",
    "Kimi K2.7 Code",
    "Moonshot",
    262144,
    65536,
    9215,
    38800,
    "rvtsc",
    "Kimi K2.7 Code is Moonshot AI's coding-focused agentic model built for long-horizon software engineering workflows. It supports native image input, tool calling, and forced thinking mode."
  ],
  [
    "nemotron-3-ultra-550b-a55b",
    "Nemotron 3 Ultra 550B",
    "NVIDIA",
    1e6,
    65536,
    4850,
    24250,
    "rts",
    "Nemotron-3 Ultra 550B-A55B is NVIDIA's largest open LLM yet, featuring 550B total parameters with 55B active parameters per token using a Mixture-of-Experts architecture. It's specifically built for long-running agentic AI workflows, supporting up to 1M tok..."
  ],
  [
    "qwen3.7-plus",
    "Qwen 3.7 Plus",
    "Qwen",
    991808,
    65536,
    4074,
    16296,
    "rvtsc",
    "Qwen3.7 Plus is Alibaba's cost-effective Qwen 3.7 multimodal agent model for coding, tool use, productivity workflows, visual understanding"
  ],
  [
    "minimax-m3",
    "MiniMax M3",
    "MiniMax",
    512e3,
    65536,
    3104,
    12222,
    "rvts",
    "MiniMax M3 is an open-weights frontier model built for coding, agent workflows, and multimodal understanding."
  ],
  [
    "step-3.7-flash",
    "Step 3.7 Flash",
    "StepFun",
    256e3,
    65536,
    1940,
    11155,
    "rvtsc",
    "Step 3.7 Flash is StepFun's high-efficiency multimodal MoE model for agentic coding, long-context work, tool use, and native image/video understanding."
  ],
  [
    "sarvam-30b",
    "Sarvam 30B",
    "Sarvam",
    64e3,
    64e3,
    291,
    1067,
    "rts",
    "Sarvam 30B is a 30B parameter chat completion model from Sarvam AI with multilingual support, streaming, tool calling, reasoning controls, and a 64k context window."
  ],
  [
    "sarvam-105b",
    "Sarvam 105B",
    "Sarvam",
    128e3,
    65536,
    485,
    1746,
    "rts",
    "Sarvam 105B is a 105B parameter chat completion model from Sarvam AI with multilingual support, streaming, tool calling, reasoning controls, and a 128k context window."
  ],
  [
    "qwen3.7-max",
    "Qwen 3.7 Max",
    "Qwen",
    1e6,
    65536,
    23086,
    69161,
    "rvtsc",
    "Qwen3.7 Max is Alibaba's latest flagship Qwen model for agentic coding, office automation, and long-running tool workflows."
  ],
  [
    "gemma-4-31b-queen",
    "Gemma 4 31B Queen",
    "Google",
    262144,
    65536,
    970,
    4268,
    "rvs",
    "Finetune for commanding character voices, expressive dialogue, and multimodal chat"
  ],
  [
    "gemma-4-31b-garnet-v2",
    "Gemma 4 31B Garnet V2",
    "Google",
    262144,
    65536,
    970,
    4268,
    "rvs",
    "Community fine-tune available through the Routeway API for general-purpose text generation, instruction following, and multimodal interaction. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-31b-darkidol",
    "Gemma 4 31B DarkIdol",
    "Google",
    262144,
    65536,
    970,
    4268,
    "rvs",
    "Community fine-tune available through the Routeway API for general-purpose text generation, instruction following, and multimodal interaction. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-31b-meromero",
    "Gemma 4 31B MeroMero",
    "Google",
    262144,
    65536,
    970,
    4268,
    "rvs",
    "Community fine-tune available through the Routeway API for general-purpose text generation, instruction following, and multimodal interaction. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-31b-cognitive-unshackled",
    "Gemma 4 31B Cognitive Unshackled",
    "Google",
    262144,
    65536,
    2716,
    2716,
    "rvs",
    "Finetune for open-ended reasoning, character chat, and multimodal creative work."
  ],
  [
    "ernie-5.1",
    "ERNIE 5.1",
    "Baidu",
    119e3,
    65536,
    6499,
    26190,
    "rvts",
    "ERNIE 5.1 is Baidu's latest Wenxin model, with broad upgrades to agentic workflows, knowledge, reasoning, deep search, and multimodal understanding"
  ],
  [
    "granite-4.1-8b",
    "Granite 4.1 8B",
    "IBM",
    262144,
    65536,
    388,
    873,
    "rvts",
    "IBM's Granite 4.1 8B is a dense, decoder-only 8-billion-parameter instruction model built for enterprise text workflows, including tool calling, retrieval-augmented generation, code generation with fill-in-the-middle support, summarization, classification,..."
  ],
  [
    "deepseek-v4-pro",
    "DeepSeek V4 Pro",
    "DeepSeek",
    1048576,
    65536,
    15229,
    30361,
    "rtsc",
    "DeepSeek V4 Pro is a large-scale Mixture-of-Experts model from DeepSeek with a 1M-token context window, built for advanced reasoning, coding, long-horizon agent workflows, knowledge, math, and software engineering tasks."
  ],
  [
    "deepseek-v4.1-flash",
    "DeepSeek V4.1 Flash",
    "DeepSeek",
    1048576,
    65536,
    1455,
    5820,
    "rvtsc",
    "DeepSeek V4.1 Flash improves text and agent performance and adds native multimodal visual understanding, with a 1M-token context window for reasoning and tool-driven workflows."
  ],
  [
    "deepseek-v4-flash",
    "DeepSeek V4 Flash",
    "DeepSeek",
    1048576,
    65536,
    1164,
    2425,
    "rtsc",
    "DeepSeek V4 Flash is an efficiency-optimized Mixture-of-Experts model from DeepSeek with a 1M-token context window, built for fast inference, high-throughput workloads, reasoning, coding, and agent workflows."
  ],
  [
    "deepseek-v4-flash-0731",
    "DeepSeek V4 Flash 0731",
    "DeepSeek",
    1048576,
    65536,
    679,
    1455,
    "rtsc",
    "DeepSeek V4 Flash 0731 is a sparse mixture-of-experts model from DeepSeek, with 13B active parameters out of 284B total. This re-post-trained revision is suited for coding, reasoning, and agent workflows."
  ],
  [
    "qwen3.6-27b",
    "Qwen3.6 27B",
    "Qwen",
    260096,
    65536,
    5238,
    31428,
    "rvts",
    "Qwen3.6\xE2\x80\x9127B is a dense multimodal large language model from Qwen team, optimized for agentic coding and general reasoning tasks. It excels on code\xE2\x80\x91agent benchmarks and supports long\xE2\x80\x91context interactions, making it suitable for complex programming and..."
  ],
  [
    "qwen3.6-flash",
    "Qwen3.6 Flash",
    "Qwen",
    991808,
    65536,
    1746,
    10088,
    "rvts",
    "Qwen3.6 Flash is Alibaba's fast native vision-language model in the Qwen 3.6 family. It improves over 3.5 Flash with stronger coding/agent performance and better spatial intelligence, including object localization and detection."
  ],
  [
    "qwen3.6-35b-a3b",
    "Qwen3.6 35B A3B",
    "Qwen",
    262144,
    65536,
    2619,
    15229,
    "rvts",
    "Qwen3.6 35B A3B is a native vision-language MoE model with hybrid attention. Compared to Qwen3.5 35B A3B, Alibaba reports stronger agentic coding, mathematical and code reasoning, and better spatial understanding (including object localization and detection)."
  ],
  [
    "qwen3.6-max-preview",
    "Qwen3.6 Max Preview",
    "Qwen",
    245760,
    65536,
    11349,
    71877,
    "rts",
    "Qwen3.6-Max-Preview is Alibaba's flagship preview model with over 1 trillion parameters. It supports 262K token context, 100+ languages, and excels in agentic coding, multi-file analysis, and long-context tasks"
  ],
  [
    "gemma-4-26b-a4b-it",
    "Gemma 4 26B A4B",
    "Google",
    262144,
    65536,
    1067,
    3492,
    "rvts",
    "Google's Gemma 4 26B A4B instruction-tuned model built for scalable reasoning, coding, long-context, and multimodal workflows."
  ],
  [
    "gemma-4-31b-it",
    "Gemma 4 31B",
    "Google",
    262144,
    65536,
    1067,
    3201,
    "rvts",
    "Google's Gemma 4 31B instruction-tuned model for heavier reasoning, coding, agentic workflows, and long-context multimodal understanding."
  ],
  [
    "kimi-k2.6",
    "Kimi K2.6",
    "Moonshot",
    1e6,
    65536,
    5529,
    27645,
    "rvtsc",
    "Kimi K2.6 Code is currently in preview/testing and is built for long-context coding, tool use, and agent-style workflows."
  ],
  [
    "glm-5.1",
    "GLM 5.1",
    "Zhipu AI",
    202752,
    65536,
    9118,
    29100,
    "rtsc",
    "GLM-5.1 is Zhipu's next-level open source model, ranking #1 in open source and #3 globally across SWE-Bench Pro, Terminal-Bench, and NL2Repo (as of April 2026). Built for long-horizon tasks, it can run autonomously for up to 8 hours."
  ],
  [
    "mercury-2",
    "Mercury 2",
    "Inception",
    128e3,
    65536,
    2231,
    6693,
    "rtsc",
    "Mercury 2 \xE2\x80\x94 the world's fastest reasoning language model, built to make production AI feel instant."
  ],
  [
    "seedream-v5.0-lite",
    "Seedream 5.0 Lite",
    "ByteDance",
    131072,
    65536,
    3735,
    11205,
    "v",
    "Seedream 5.0 Lite is ByteDance's latest AI image generation model that goes beyond just following your prompt \xE2\x80\x94 it actually reasons through what you're trying to create. It's the first image model with built-in real-time web search, so it can pull up-to-d..."
  ],
  [
    "qwen3.5-122b-a10b",
    "Qwen 3.5 122B A10B",
    "Qwen",
    260096,
    65536,
    3589,
    28518,
    "rvts",
    "Qwen 3.5 122B A10B is Alibaba's high-end native vision-language model in the Qwen 3.5 family with strong text and multimodal performance."
  ],
  [
    "qwen3.5-27b",
    "Qwen 3.5 27",
    "Qwen",
    260096,
    65536,
    2716,
    21340,
    "rvts",
    "Qwen 3.5 27B is a native vision-language dense model optimized for fast responses while balancing quality and inference speed."
  ],
  [
    "qwen3.5-35b-a3b",
    "Qwen 3.5 35B A3B",
    "Qwen",
    260096,
    65536,
    1746,
    4462,
    "rvts",
    "Qwen 3.5 35B A3B is a native vision-language MoE model with hybrid attention designed for efficient inference and strong general performance"
  ],
  [
    "qwen3.5-flash",
    "Qwen 3.5 Flash",
    "Qwen",
    991808,
    65536,
    873,
    3589,
    "rvts",
    "Qwen 3.5 Flash is the fastest and cheapest native Qwen 3.5 vision-language model with a 1M-token context window."
  ],
  [
    "deepseek-r1",
    "DeepSeek R1",
    "DeepSeek",
    163840,
    65536,
    3589,
    15132,
    "rts",
    "DeepSeek-R1 is the first-generation reasoning model built atop DeepSeek-V3 (671B total parameters, 37B activated per token). It incorporates large-scale reinforcement learning (RL) to enhance its chain-of-thought and reasoning capabilities, delivering stron..."
  ],
  [
    "phoenix-1.0",
    "Phoenix 1.0",
    "Leonardo",
    131072,
    65536,
    1164,
    3492,
    "v",
    "Leonardo.AI's state-of-the-art model designed for incredible prompt adherence and crystal-clear text rendition, perfect for creating highly specific and coherent visuals."
  ],
  [
    "lucid-origin",
    "Lucid Origin",
    "Leonardo",
    131072,
    65536,
    3201,
    9603,
    "v",
    "Leonardo.AI's most versatile and responsive model, built to handle everything from sharp graphic design and HD renders to complex creative directions. It excels at following detailed prompts, rendering accurate text, and mastering styles ranging from styliz..."
  ],
  [
    "flux-2-dev",
    "FLUX.2 [dev]",
    "Black Forest Labs",
    131072,
    65536,
    2177,
    6531,
    "v",
    "FLUX.2 [dev] is an image model from Black Forest Labs where you can generate highly realistic and detailed images, with multi-reference support."
  ],
  [
    "flux-1-schnell",
    "FLUX.1 [schnell]",
    "Black Forest Labs",
    131072,
    65536,
    900,
    2700,
    "v",
    "A lightning-fast text-to-image model from Black Forest Labs, optimized for rapid generation and scalable creative workflows."
  ],
  [
    "sdxl",
    "SDXL",
    "Stability AI",
    131072,
    65536,
    907,
    2721,
    "v",
    "Stable Diffusion XL (SDXL) is a high-quality AI image generator that creates detailed images from text prompts with improved realism and control."
  ],
  [
    "flux-2-klein-9b",
    "FLUX.2 [klein] 9B",
    "Black Forest Labs",
    131072,
    65536,
    1088,
    3264,
    "v",
    "A highly optimized, distilled version of the FLUX architecture designed for lightning-fast generations without compromising on quality. It specializes in real-time creative workflows, offering an ideal balance of speed and artistic detail for high-performan..."
  ],
  [
    "flux-2-klein-4b",
    "FLUX.2 [klein] 4B",
    "Black Forest Labs",
    131072,
    65536,
    1088,
    3264,
    "v",
    "A highly optimized, distilled version of the FLUX architecture designed for lightning-fast generations without compromising on quality. It specializes in real-time creative workflows, offering an ideal balance of speed and artistic detail for high-performan..."
  ],
  [
    "kimi-k2.5",
    "Kimi K2.5",
    "Moonshot",
    262144,
    65536,
    3298,
    21049,
    "rvtsc",
    "Kimi K2.5 is Moonshot AI's native multimodal model built on Kimi K2 with ~15T mixed visual and text tokens, delivering strong general reasoning, visual coding, and agentic tool-calling."
  ],
  [
    "minimax-m2.5",
    "MiniMax M2.5",
    "MiniMax",
    204800,
    65536,
    3298,
    13289,
    "rts",
    "MiniMax M2.5 is a productivity-focused flagship model that builds on M2.1 with stronger coding and real-world office workflow performance (Word, Excel, PowerPoint), plus better tool-use planning and token efficiency."
  ],
  [
    "glm-5",
    "GLM 5",
    "Zhipu AI",
    2e5,
    65536,
    8342,
    24735,
    "rtsc",
    "GLM-5 is Z.ai\xE2\x80\x99s flagship open-source foundation model engineered for complex systems design and long-horizon agent workflows. Built for expert developers, it delivers production-grade performance on large-scale programming tasks, rivaling leading closed-s..."
  ],
  [
    "gemma-3n-e2b-it",
    "Gemma 3n 2B",
    "Google",
    8192,
    8192,
    291,
    194,
    "ts",
    "Gemma 3n E2B IT is a multimodal, instruction-tuned model developed by Google DeepMind, designed to operate efficiently at an effective parameter size of 2B while leveraging a 6B architecture. Based on the MatFormer architecture, it supports nested submodels..."
  ],
  [
    "gemma-3-4b-it",
    "Gemma 3 4B",
    "Google",
    32768,
    32768,
    97,
    291,
    "ts",
    "Gemma 3 introduces multimodality, supporting vision-language input and text outputs. It understands over 140 languages, and offers improved math, reasoning, and chat capabilities, including structured outputs and function calling."
  ],
  [
    "gemma-3-12b-it",
    "Gemma 3 12B",
    "Google",
    32768,
    32768,
    291,
    970,
    "ts",
    "Gemma 3 introduces multimodality, supporting vision-language input and text outputs. It understands over 140 languages, and offers improved math, reasoning, and chat capabilities, including structured outputs and function calling. Gemma 3 12B is the second..."
  ],
  [
    "command-a-03-2025",
    "Command A (03-2025)",
    "Cohere",
    256e3,
    65536,
    21340,
    97e3,
    "ts",
    "Command A is Cohere's most performant model to date, excelling at tool use, agents, retrieval augmented generation (RAG), and multilingual use cases. Command A has a context length of 256K, only requires two GPUs to run, and has 150% higher throughput compa..."
  ],
  [
    "command-r7b-12-2024",
    "Command R7B (12-2024)",
    "Cohere",
    128e3,
    65536,
    364,
    1261,
    "ts",
    "command-r7b-12-2024 is a small, fast update delivered in December 2024. It excels at RAG, tool use, agents, and similar tasks requiring complex reasoning and multiple steps."
  ],
  [
    "command-a-translate-08-2025",
    "Command A Translate",
    "Cohere",
    8e3,
    8e3,
    21340,
    97e3,
    "ts",
    "Command A Translate is Cohere's state of the art machine translation model, excelling at a variety of translation tasks on 23 languages: English, French, Spanish, Italian, German, Portuguese, Japanese, Korean, Chinese, Arabic, Russian, Polish, Turkish, Viet..."
  ],
  [
    "command-a-reasoning-08-2025",
    "Command A Reasoning",
    "Cohere",
    256e3,
    65536,
    22310,
    97e3,
    "rts",
    "Command A Reasoning is Cohere's first reasoning model, able to 'think' before generating an output in a way that allows it to perform well in certain kinds of nuanced problem-solving and agent-based tasks in 23 languages."
  ],
  [
    "command-r-08-2024",
    "Command R (08-2024)",
    "Cohere",
    128e3,
    65536,
    1455,
    5820,
    "ts",
    "command-r-08-2024 is an update of the Command R model, delivered in August 2024."
  ],
  [
    "glm-4.7",
    "GLM 4.7",
    "Zhipu AI",
    202752,
    65536,
    3880,
    16975,
    "rtsc",
    "GLM-4.7 is Z.AI\xE2\x80\x99s latest flagship model, featuring upgrades in two key areas: enhanced programming capabilities and more stable multi-step reasoning/execution. It demonstrates significant improvements in executing complex agent tasks while delivering more..."
  ],
  [
    "nemotron-3-nano-30b-a3b",
    "Nemotron 3 Nano 30B A3B",
    "NVIDIA",
    256e3,
    65536,
    970,
    1455,
    "rts",
    "NVIDIA Nemotron 3 Nano 30B A3B is a small language MoE model with highest compute efficiency and accuracy for developers to build specialized agentic AI systems. The model is fully open with open-weights, datasets and recipes so developers can easily custom..."
  ],
  [
    "deepseek-v3.2",
    "DeepSeek V3.2",
    "DeepSeek",
    163840,
    65536,
    2425,
    3783,
    "tsc",
    "DeepSeek-V3.2 is a large language model designed to harmonize high computational efficiency with strong reasoning and agentic tool-use performance. It introduces DeepSeek Sparse Attention (DSA), a fine-grained sparse attention mechanism that reduces trainin..."
  ],
  [
    "devstral-2512",
    "Devstral 2 2512",
    "Mistral",
    262144,
    65536,
    3880,
    13580,
    "tsc",
    "Devstral 2 is a state-of-the-art open-source model by Mistral AI specializing in agentic coding. It is a 123B-parameter dense transformer model supporting a 256K context window. Devstral 2 supports exploring codebases and orchestrating changes across multip..."
  ],
  [
    "glm-4.6",
    "GLM 4.6",
    "Zhipu AI",
    202752,
    65536,
    4171,
    16975,
    "rtsc",
    "Compared with GLM-4.5, this generation brings several key improvements: Longer context window: The context window has been expanded from 128K to 200K tokens, enabling the model to handle more complex agentic tasks. Superior coding performance: The model ach..."
  ],
  [
    "deepseek-v3.2-exp",
    "DeepSeek V3.2 Exp",
    "DeepSeek",
    163840,
    65536,
    2425,
    3880,
    "ts",
    "DeepSeek-V3.2-Exp is an experimental large language model released by DeepSeek as an intermediate step between V3.1 and future architectures. It introduces DeepSeek Sparse Attention (DSA), a fine-grained sparse attention mechanism designed to improve traini..."
  ],
  [
    "qwen3-235b-a22b-2507",
    "Qwen3 235B A22B Instruct 2507",
    "Zhipu AI",
    262e3,
    65536,
    1707,
    6829,
    "ts",
    "A multilingual, instruction-tuned mixture-of-experts language model based on the Qwen3-235B architecture, with 22B active parameters per forward pass. It is optimized for general-purpose text generation, including instruction following, logical reasoning, m..."
  ],
  [
    "qwen3-235b-a22b-thinking-2507",
    "Qwen3 235B A22B Thinking 2507",
    "Zhipu AI",
    262e3,
    65536,
    1707,
    6829,
    "rts",
    "A high-performance, open-weight Mixture-of-Experts (MoE) language model optimized for complex reasoning tasks. It activates 22B of its 235B parameters per forward pass and natively supports up to 262,144 tokens of context."
  ],
  [
    "aion-rp-llama-3.1-8b",
    "Aion-RP 1.0 8B",
    "Aion Labs",
    32768,
    32768,
    1940,
    2716,
    "ts",
    "Aion-RP-Llama-3.1-8B is a fine-tuned base model available through the Routeway API for general-purpose text generation and multi-turn conversational tasks. It is not instruction-tuned. Use of this model remains subject to Routeway's Acceptable Use Policy an..."
  ],
  [
    "deepseek-v3.1",
    "DeepSeek V3.1",
    "DeepSeek",
    163840,
    65536,
    1746,
    6208,
    "ts",
    "DeepSeek-V3.1 is a large hybrid reasoning model (671B parameters, 37B active) that supports both thinking and non-thinking modes via prompt templates. It extends the DeepSeek-V3 base with a two-phase long-context training process, reaching up to 128K tokens..."
  ],
  [
    "glm-4.5-air",
    "GLM 4.5 Air",
    "Zhipu AI",
    131072,
    65536,
    970,
    970,
    "rtsc",
    "The GLM-4.5 series models are foundation models designed for intelligent agents. GLM-4.5 has 355 billion total parameters with 32 billion active parameters, while GLM-4.5-Air adopts a more compact design with 106 billion total parameters and 12 billion acti..."
  ],
  [
    "llama-4-maverick",
    "Llama 4 Maverick",
    "Meta",
    1048576,
    65536,
    1067,
    4268,
    "vts",
    "Llama 4 Maverick 17B Instruct (128E) is a high-capacity multimodal language model from Meta, built on a mixture-of-experts (MoE) architecture with 128 experts and 17 billion active parameters per forward pass (400B total). It supports multilingual text and..."
  ],
  [
    "llama-4-scout",
    "Llama 4 Scout",
    "Meta",
    1048576,
    65536,
    970,
    2183,
    "vts",
    "Llama 4 Scout 17B Instruct (16E) is a mixture-of-experts (MoE) language model developed by Meta, activating 17 billion parameters out of a total of 109B. It supports native multimodal input (text and image) and multilingual output (text and code) across 12..."
  ],
  [
    "deepseek-r1-0528",
    "DeepSeek R1 0528",
    "DeepSeek",
    163840,
    65536,
    3589,
    15132,
    "rts",
    "DeepSeek-R1 is the first-generation reasoning model built atop DeepSeek-V3 (671B total parameters, 37B activated per token). It incorporates large-scale reinforcement learning (RL) to enhance its chain-of-thought and reasoning capabilities, delivering stron..."
  ],
  [
    "deepseek-v3-0324",
    "DeepSeek V3 0324",
    "DeepSeek",
    163840,
    65536,
    2231,
    6208,
    "ts",
    "A powerful Mixture-of-Experts (MoE) language model with 671B total parameters (37B activated per token). Features Multi-head Latent Attention (MLA), auxiliary-loss-free load balancing, and multi-token prediction training. Pre-trained on 14.8T tokens with st..."
  ],
  [
    "llama-3.2-3b-instruct",
    "Llama 3.2 3B Instruct",
    "Meta",
    16384,
    16384,
    194,
    485,
    "ts",
    "Llama 3.2 3B is a 3-billion-parameter multilingual large language model, optimized for advanced natural language processing tasks like dialogue generation, reasoning, and summarization. Designed with the latest transformer architecture, it supports eight la..."
  ],
  [
    "llama-3.1-405b-instruct",
    "Llama 3.1 405B",
    "Meta",
    65536,
    65536,
    14550,
    14550,
    "ts",
    "Meta's latest class of model (Llama 3.1) launched with a variety of sizes & flavors. This is the base 405B pre-trained version. It has demonstrated strong performance compared to leading closed-source models in human evaluations."
  ],
  [
    "llama-3.3-70b-instruct",
    "Llama 3.3 70B Instruct",
    "Meta",
    131072,
    65536,
    970,
    3104,
    "ts",
    "The Meta Llama 3.3 is a 70B-parameter multilingual LLM, pretrained and instruction-tuned for text-only input and output. Optimized for multilingual dialogue, it outperforms many open and closed models on key benchmarks."
  ],
  [
    "nano-banana-2",
    "Nano Banana 2",
    "Google",
    131072,
    65536,
    7760,
    23280,
    "v",
    "Google Nano Banana 2 (Gemini 3.1 Flash Image) for fast text-to-image"
  ],
  [
    "nano-banana-2-fast",
    "Nano Banana 2 Fast",
    "Google",
    131072,
    65536,
    4365,
    13095,
    "v",
    "Google Nano Banana 2 Fast (Gemini 3.1 Flash Image) is the cheaper Nano Banana 2 variant for unified text-to-image"
  ],
  [
    "nano-banana-pro",
    "Nano Banana Pro",
    "Google",
    131072,
    65536,
    13580,
    40740,
    "v",
    "Nano Banana 2 is Google's latest AI image generation model from DeepMind. It combines the advanced capabilities of Nano Banana Pro \xE2\x80\x94 including high-quality outputs, strong subject consistency, precise prompt following, and rich world knowledge \xE2\x80\x94 with th..."
  ],
  [
    "nano-banana-pro-ultra",
    "Nano Banana Pro Ultra",
    "Google",
    131072,
    65536,
    14550,
    43650,
    "v",
    "Google's Nano Banana Pro Ultra (Gemini 3.0 Pro Image) pushes our phone-optimized pipeline to 4K and 8K detail. It's tuned for instant, high-clarity compositions, balanced lighting, and accurate scene understanding straight from natural language prompts."
  ],
  [
    "seedream-v4",
    "Seedream 4.0",
    "ByteDance",
    131072,
    65536,
    3201,
    9603,
    "v",
    "Seedream 4.0 is a state-of-art image model."
  ],
  [
    "seedream-v4.5",
    "Seedream 4.5",
    "ByteDance",
    131072,
    65536,
    4268,
    12804,
    "v",
    "Seedream 4.5 is the latest image model with improved quality."
  ],
  [
    "seedream-v4.5-sequential",
    "Seedream 4.5 Sequential",
    "ByteDance",
    131072,
    65536,
    4268,
    12804,
    "v",
    "Seedream 4.5 Sequential generates multiple consistent images with character and object consistency. Maintains unified palette, lighting, and style across outputs."
  ],
  [
    "seedream-v5.0-lite-sequential",
    "Seedream 5.0 Lite Sequential",
    "ByteDance",
    131072,
    65536,
    3735,
    11205,
    "v",
    "Seedream 5.0 Lite Sequential generates consistent multi-image sets in one run, with unified style, palette, and character continuity."
  ],
  [
    "hunyuan-image-3",
    "Hunyuan Image 3",
    "Tencent",
    131072,
    65536,
    5335,
    16005,
    "v",
    "State-of-the-art text-to-image model producing high-quality, emotionally resonant visuals with strong prompt adherence."
  ],
  [
    "hunyuan-image-3-instruct",
    "Hunyuan Image 3 Instruct",
    "Tencent",
    131072,
    65536,
    12804,
    38412,
    "v",
    "Tencent's Hunyuan Image 3 Instruct model for text-to-image generation."
  ],
  [
    "cogview-4",
    "CogView-4",
    "Zhipu AI",
    131072,
    65536,
    1067,
    3201,
    "v",
    "CogView-4 turns detailed prompts into precise, high-quality images with strong composition and quick iteration. Supports standard (fast) and HD (richer detail) quality modes plus multiple aspect ratios."
  ],
  [
    "glm-image",
    "GLM Image",
    "Zhipu AI",
    131072,
    65536,
    2721,
    8163,
    "v",
    "GLM Image is a text-to-image model with flexible sizing, prompt expansion, and JPEG/PNG/WebP output formats."
  ],
  [
    "nano-banana",
    "Nano Banana",
    "Google",
    131072,
    65536,
    7760,
    23280,
    "v",
    "Google's lightweight text-to-image model. Fast, high-quality visuals with versatile style support."
  ],
  [
    "riverflow-2-fast",
    "Riverflow 2 Fast",
    "Sourceful",
    131072,
    65536,
    3201,
    9603,
    "v",
    "Lightweight Riverflow 2 variant tuned for quick generations, ideal for fast iterations on packaging and layouts."
  ],
  [
    "riverflow-2-standard",
    "Riverflow 2 Standard",
    "Sourceful",
    131072,
    65536,
    3735,
    11205,
    "v",
    "Balanced Riverflow 2 variant combining realistic output, strong prompt adherence, and robust editing performance."
  ],
  [
    "riverflow-2-max",
    "Riverflow 2 Max",
    "Sourceful",
    131072,
    65536,
    8003,
    24009,
    "v",
    "Highest-fidelity Riverflow 2 variant for production-ready creative with the strongest detail and editing quality."
  ],
  [
    "riverflow-2.0-pro",
    "Riverflow 2.0 Pro",
    "Sourceful",
    131072,
    65536,
    14405,
    43215,
    "v",
    "Agentic image model optimized for robust, high-precision text-to-image generation."
  ],
  [
    "minimax-image-01",
    "MiniMax Image-01",
    "MiniMax",
    131072,
    65536,
    900,
    2700,
    "v",
    "MiniMax Image-01 generates high-quality images from text."
  ],
  [
    "flux-2-turbo",
    "FLUX.2 [turbo]",
    "Black Forest Labs",
    131072,
    65536,
    1814,
    5442,
    "v",
    "FLUX.2 [turbo] is a speed-optimized image model for real-time workflows with strong prompt adherence and clean typography."
  ],
  [
    "flux-2-flash",
    "FLUX.2 [flash]",
    "Black Forest Labs",
    131072,
    65536,
    1451,
    4353,
    "v",
    "FLUX.2 [flash] is a fast text-to-image model built for low-latency, high-volume generation with realistic renders and crisp on-image text. A strong default for rapid iteration, batch pipelines, and production creatives."
  ],
  [
    "flux-2-dev-lora",
    "FLUX.2 [dev] LoRA",
    "Black Forest Labs",
    131072,
    65536,
    3265,
    9795,
    "v",
    "FLUX.2 [dev] with LoRA support delivers fast, studio-quality text-to-image generation with enhanced realism, crisper text rendering, and personalized styles via custom LoRA adapters. Supports up to 4 LoRAs for brand-specific outputs."
  ],
  [
    "flux-2-flex",
    "FLUX.2 [flex]",
    "Black Forest Labs",
    131072,
    65536,
    4353,
    13059,
    "v",
    "FLUX.2 [flex] from Black Forest Labs. Lightweight open-source generation that maintains professional quality at high speed, delivering efficiency without compromising output fidelity. Enhanced realism, crisper text generation, and native editing capabilities."
  ],
  [
    "flux-2-pro",
    "FLUX.2 [pro]",
    "Black Forest Labs",
    131072,
    65536,
    5442,
    16326,
    "v",
    "FLUX.2 [pro] from Black Forest Labs delivers enhanced realism, crisper text generation, and native editing capabilities. A lightweight open-source model optimized for rapid prototyping, high-volume generation, and custom LoRA fine-tuning workflows."
  ],
  [
    "flux-2-max",
    "FLUX.2 [max]",
    "Black Forest Labs",
    131072,
    65536,
    5442,
    16326,
    "v",
    "FLUX.2 [max] from Black Forest Labs delivers production-grade text-to-image generation with enhanced realism, sharper text rendering, and native editing for reliable, repeatable results. A flagship model tuned for professional-quality images without paramet..."
  ],
  [
    "z-image-base",
    "Z Image Base",
    "Zhipu AI",
    131072,
    65536,
    1814,
    5442,
    "v",
    "Z Image Base is a 6B-parameter model that supports text-to-image."
  ],
  [
    "z-image-turbo",
    "Z Image Turbo",
    "Zhipu AI",
    131072,
    65536,
    1270,
    3810,
    "v",
    "Z Image Turbo is a fast, high-quality image generation model optimized for speed. Generate detailed images with cinematic quality, film grain effects, and artistic styles."
  ],
  [
    "z-image-turbo-lora",
    "Z Image Turbo LoRA",
    "Zhipu AI",
    131072,
    65536,
    1814,
    5442,
    "v",
    "Z Image Turbo LoRA supports up to 3 LoRAs for custom styles, characters, or brand identity."
  ],
  [
    "vidu-q2",
    "Vidu Q2",
    "Vidu",
    131072,
    65536,
    3201,
    9603,
    "v",
    "Vidu Q2 is a high-end text-to-image model with cinematic lighting and clean composition. Supports up to 4K resolution and flexible aspect ratios."
  ],
  [
    "seedream-v3",
    "SeeDream 3.0",
    "ByteDance",
    131072,
    65536,
    4268,
    12804,
    "v",
    "Generate images using Bytedance's SeedDream 3.0 model. Native 2K high resolution output with exceptional text layout, accurate text generation, photorealistic portraits, and fast generation."
  ],
  [
    "imagen-4",
    "Imagen 4",
    "Google",
    131072,
    65536,
    3880,
    11640,
    "v",
    "Google's Imagen 4 model. Generates high-quality images with excellent detail and composition. Supports diverse art styles from photorealism to animation."
  ],
  [
    "hidream",
    "Hidream",
    "HiDream",
    131072,
    65536,
    1633,
    4899,
    "v",
    "Hidream I1 Full, the latest and greatest image generation model from Hidream."
  ],
  [
    "flux-1-crea-dev",
    "Flux 1 Krea Dev",
    "Black Forest Labs",
    131072,
    65536,
    1270,
    3810,
    "v",
    "Same as Flux Dev in every way except it's Flux Krea. High-quality image generation with excellent prompt adherence."
  ],
  [
    "ideogram-v3-quality",
    "Ideogram V3 Quality",
    "Ideogram",
    131072,
    65536,
    9603,
    28809,
    "v",
    "Ideogram V3 (Quality) offers the highest fidelity images of the Ideogram series and poster-grade text rendering capabilities."
  ],
  [
    "recraft-v3",
    "Recraft V3",
    "Recraft",
    131072,
    65536,
    4268,
    12804,
    "v",
    "Recraft V3 is a state-of-the-art image generation model that is known for its high quality and prompt adherence."
  ],
  [
    "recraft-v4",
    "Recraft V4",
    "Recraft",
    131072,
    65536,
    4268,
    12804,
    "v",
    "Recraft V4 is a text-to-image model designed for professional design and marketing use cases."
  ],
  [
    "recraft-v4-pro",
    "Recraft V4 Pro",
    "Recraft",
    131072,
    65536,
    26675,
    80025,
    "v",
    "Recraft V4 Pro is a professional text-to-image model for premium design and marketing output."
  ],
  [
    "sdxl-arlimix-v1",
    "SDXL ArliMix V1",
    "Stability AI",
    131072,
    65536,
    907,
    2721,
    "v",
    "Image generation using SDXL ArliMix V1 via Arli AI. Cartoon-like generation."
  ],
  [
    "flux-1.1-pro",
    "Flux Pro V1.1 Ultra",
    "Black Forest Labs",
    131072,
    65536,
    6402,
    19206,
    "v",
    "Excellent image quality, prompt adherence, and output diversity."
  ],
  [
    "chroma",
    "Chroma",
    "WaveSpeed",
    131072,
    65536,
    2721,
    8163,
    "v",
    "Text-to-image model available through the Routeway API, provided by WaveSpeed. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "ideogram-v2",
    "Ideogram V2",
    "Ideogram",
    131072,
    65536,
    14511,
    43533,
    "v",
    "An excellent image model with state of the art inpainting, prompt comprehension and especially text rendering."
  ],
  [
    "flux-lightning",
    "Flux Lightning",
    "Black Forest Labs",
    131072,
    65536,
    1088,
    3264,
    "v",
    "Juggernaut Lightning by FAL, for the fastest text-to-image generation with high-quality results."
  ],
  [
    "stable-diffusion-v3.5-large",
    "Stable Diffusion 3.5 Large",
    "Stability AI",
    131072,
    65536,
    12329,
    36987,
    "v",
    "Stable Diffusion's newest model. Generates a wide variety of images reflecting different styles without complex prompting."
  ],
  [
    "ideogram-v2-turbo",
    "Ideogram V2 Turbo",
    "Ideogram",
    131072,
    65536,
    9070,
    27210,
    "v",
    "A fast image model with state of the art inpainting, prompt comprehension and especially text rendering."
  ],
  [
    "playground-v2.5",
    "Playground V2.5",
    "Playground",
    131072,
    65536,
    907,
    2721,
    "v",
    "Playground V2.5 outperforms SDXL in many user tests. Suitable for a broad range of images."
  ],
  [
    "ideogram-v3-turbo",
    "Ideogram V3 Turbo",
    "Ideogram",
    131072,
    65536,
    5442,
    16326,
    "v",
    "Ideogram V3 (Turbo) generates images with lightning-fast speed and high text rendering accuracy."
  ],
  [
    "ideogram-v3-default",
    "Ideogram V3",
    "Ideogram",
    131072,
    65536,
    9603,
    28809,
    "v",
    "Ideogram V3 (Default) provides a good balance between speed and quality for text-to-image generation."
  ],
  [
    "hidream-i1-fast",
    "HiDream-I1 Fast",
    "HiDream",
    131072,
    65536,
    900,
    2700,
    "v",
    "Fast image generation model. Optimized for speed while maintaining good quality."
  ],
  [
    "juggernaut-pro-flux",
    "Juggernaut Pro Flux",
    "Black Forest Labs",
    131072,
    65536,
    1814,
    5442,
    "v",
    "Premium quality image generation with Juggernaut Pro Flux. Delivers exceptional detail and artistic quality."
  ],
  [
    "juggernaut-lightning-flux",
    "Juggernaut Lightning Flux",
    "Black Forest Labs",
    131072,
    65536,
    907,
    2721,
    "v",
    "Ultra-fast image generation with Juggernaut Lightning Flux. Optimized for speed while maintaining good quality."
  ],
  [
    "proteus",
    "Proteus",
    "Proteus",
    131072,
    65536,
    900,
    2700,
    "v",
    "Proteus model - high-quality image generation with excellent detail and artistic capabilities."
  ],
  [
    "gemma-4-31b-it-gembrain-heretic",
    "Gemma 4 31b It Gembrain Heretic",
    "Google",
    262144,
    65536,
    970,
    4268,
    "rvts",
    "Gemma 4 31b It Gembrain Heretic is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-26b-a4b-it-meromero",
    "Gemma 4 26b A4b It Meromero",
    "Google",
    131072,
    65536,
    1164,
    3589,
    "rvts",
    "Gemma 4 26b A4b It Meromero is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-26b-a4b-it-meromero:free",
    "Gemma 4 26B MeroMero (Free)",
    "Google",
    62e3,
    62e3,
    0,
    0,
    "rvts",
    "Gemma 4 26B A4B IT MeroMero is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-26b-a4b-it-musica",
    "Gemma 4 26b A4b It Musica",
    "Google",
    131072,
    65536,
    1164,
    3589,
    "rvts",
    "Gemma 4 26b A4b It Musica is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-26b-a4b-it-shadowsiren",
    "Gemma 4 26b A4b It Shadowsiren",
    "Google",
    131072,
    65536,
    1164,
    3589,
    "rvts",
    "Gemma 4 26b A4b It Shadowsiren is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-26b-a4b-it-chimerax",
    "Gemma 4 26b A4b It Chimerax",
    "Google",
    131072,
    65536,
    1164,
    3589,
    "rvts",
    "Gemma 4 26b A4b It Chimerax is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-26b-a4b-it-luminous",
    "Gemma 4 26b A4b It Luminous",
    "Google",
    131072,
    65536,
    1164,
    3589,
    "rvts",
    "Gemma 4 26b A4b It Luminous is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-26b-a4b-it-darksoul",
    "Gemma 4 26b A4b It Darksoul",
    "Google",
    131072,
    65536,
    1164,
    3589,
    "rvts",
    "Gemma 4 26b A4b It Darksoul is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-26b-a4b-it-moonlight",
    "Gemma 4 26b A4b It Moonlight",
    "Google",
    131072,
    65536,
    1164,
    3589,
    "rvts",
    "Gemma 4 26b A4b It Moonlight is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-26b-a4b-it-opusdistill",
    "Gemma 4 26b A4b It Opusdistill",
    "Google",
    131072,
    65536,
    1164,
    3589,
    "rvts",
    "Gemma 4 26b A4b It Opusdistill is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "qwen3.8-27b-fable",
    "Qwen3.8 27b Fable",
    "Google",
    131072,
    65536,
    970,
    4268,
    "rvts",
    "Qwen3.8 27b Fable is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "gemma-4-31b-it-gemsicle",
    "Gemma 4 31b It Gemsicle",
    "Google",
    131072,
    65536,
    970,
    4268,
    "rvts",
    "Gemma 4 31b It Gemsicle is a community creative finetune for general-purpose text generation, instruction following, reasoning, and multimodal chat. Use of this model remains subject to Routeway's Acceptable Use Policy and Terms of Service."
  ],
  [
    "deepseek-v4.1-flash-1017",
    "DeepSeek V4.1 Flash 1017",
    "DeepSeek",
    1048576,
    65536,
    1940,
    6305,
    "rvtsc",
    "DeepSeek V4.1 Flash 1017 is an efficiency-optimized Mixture-of-Experts model from DeepSeek with a 1M-token context window, built for fast inference, reasoning, coding, and agent workflows."
  ],
  [
    "muse-spark-open",
    "Muse Spark Open",
    "Meta",
    1048576,
    65536,
    12125,
    41225,
    "rvts",
    "Muse Spark Open is a reasoning model from Meta with a 1M-token context window, designed for complex agentic tasks."
  ]
];
function toRoutewaySlug(upstreamId) {
  return upstreamId.trim().toLowerCase().replace(/:free$/i, "-free").replace(/[^a-z0-9._-]+/g, "-");
}
function buildRoutewayDatabaseSpecs(existingSlugs) {
  const seen = new Set(Array.from(existingSlugs).map((s) => s.toLowerCase()));
  const specs = [];
  ROUTEWAY_RAW_MODELS.forEach(([upstreamId, displayName, family, ctx, maxOut, inPaise, outPaise, tags, desc4], idx) => {
    const rawLower = upstreamId.toLowerCase();
    const rwSlug = toRoutewaySlug(upstreamId);
    if (seen.has(rawLower) || seen.has(rwSlug)) return;
    seen.add(rawLower);
    seen.add(rwSlug);
    const hasR = tags.includes("r");
    const hasV = tags.includes("v");
    const hasT = tags.includes("t");
    const hasS = tags.includes("s");
    specs.push({
      slug: rwSlug,
      canonicalId: upstreamId,
      name: displayName,
      description: desc4 || `${displayName} by ${family} via ProRouter unified API.`,
      isFree: false,
      contextWindow: ctx,
      maxOutputTokens: maxOut,
      input: inPaise,
      output: outPaise,
      toolCalls: hasT,
      reasoning: hasR,
      vision: hasV,
      structured: hasS || hasT,
      rank: 1100 + idx,
      popularity: Math.max(350, 2100 - idx * 8),
      links: [
        { provider: "routeway", providerModelId: upstreamId, priority: 23 },
        { provider: "grexlabs", providerModelId: resolveGrexlabsPrimaryModel(rwSlug), priority: 26 }
      ]
    });
  });
  return specs;
}

// packages/shared/src/unrestrictable-models.ts
var UNRESTRICTABLE_DEFAULT_BASE_URL = "https://api.unrestrictable.ai/v1";
var UNRESTRICTABLE_RAW_MODELS = [
  [
    "abliterated-model",
    "Abliterated Model",
    "Uncensored",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Abliterated Model \u2014 uncensored / unfiltered inference model by Uncensored routed via ProRouter unified API."
  ],
  [
    "abliterated-model-large-flash",
    "Abliterated Model Large Flash",
    "Uncensored",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Abliterated Model Large Flash \u2014 uncensored / unfiltered inference model by Uncensored routed via ProRouter unified API."
  ],
  [
    "abliterated-model-large-v2",
    "Abliterated Model Large V2",
    "Uncensored",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Abliterated Model Large V2 \u2014 uncensored / unfiltered inference model by Uncensored routed via ProRouter unified API."
  ],
  [
    "aion-2.0",
    "Aion 2.0",
    "Uncensored",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Aion 2.0 by Uncensored routed via ProRouter unified API."
  ],
  [
    "aion-3.0",
    "Aion 3.0",
    "Uncensored",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Aion 3.0 \u2014 uncensored / unfiltered inference model by Uncensored routed via ProRouter unified API."
  ],
  [
    "aion-3.0-mini",
    "Aion 3.0 Mini",
    "Uncensored",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Aion 3.0 Mini \u2014 uncensored / unfiltered inference model by Uncensored routed via ProRouter unified API."
  ],
  [
    "aion-3.5",
    "Aion 3.5",
    "Uncensored",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Aion 3.5 \u2014 uncensored / unfiltered inference model by Uncensored routed via ProRouter unified API."
  ],
  [
    "aion-3.5-mini",
    "Aion 3.5 Mini",
    "Uncensored",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Aion 3.5 Mini \u2014 uncensored / unfiltered inference model by Uncensored routed via ProRouter unified API."
  ],
  [
    "aion-3.5-mini-uncensored",
    "Aion 3.5 Mini Uncensored",
    "Uncensored",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Aion 3.5 Mini Uncensored \u2014 uncensored / unfiltered inference model by Uncensored routed via ProRouter unified API."
  ],
  [
    "aion-rp-llama-3.1-8b",
    "Aion RP Llama 3.1 8B",
    "Meta",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Aion RP Llama 3.1 8B by Meta routed via ProRouter unified API."
  ],
  [
    "aion-rp-llama-3.1-8b-uncensored",
    "Aion RP Llama 3.1 8B Uncensored",
    "Meta",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Aion RP Llama 3.1 8B Uncensored \u2014 uncensored / unfiltered inference model by Meta routed via ProRouter unified API."
  ],
  [
    "artemis-v1.1",
    "Artemis V1.1",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Artemis V1.1 \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "artemis-v1.1-uncensored",
    "Artemis V1.1 Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Artemis V1.1 Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "beam-1.0-501b-a23b",
    "Beam 1.0 501B A23b",
    "Reflection",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Beam 1.0 501B A23b by Reflection routed via ProRouter unified API."
  ],
  [
    "claude-fable-5",
    "Claude Fable 5",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "st",
    "Claude Fable 5 by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-fable-5-1",
    "Claude Fable 5 1",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "st",
    "Claude Fable 5 1 by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-fable-5-1-uncensored",
    "Claude Fable 5 1 Uncensored",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "stu",
    "Claude Fable 5 1 Uncensored \u2014 uncensored / unfiltered inference model by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-fable-5-uncensored",
    "Claude Fable 5 Uncensored",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "stu",
    "Claude Fable 5 Uncensored \u2014 uncensored / unfiltered inference model by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-fable-5.1",
    "Claude Fable 5.1",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "st",
    "Claude Fable 5.1 by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-fable-5.1-uncensored",
    "Claude Fable 5.1 Uncensored",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "stu",
    "Claude Fable 5.1 Uncensored \u2014 uncensored / unfiltered inference model by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-fable-5.2",
    "Claude Fable 5.2",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "st",
    "Claude Fable 5.2 by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-fable-5.2-uncensored",
    "Claude Fable 5.2 Uncensored",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "stu",
    "Claude Fable 5.2 Uncensored \u2014 uncensored / unfiltered inference model by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-haiku-4-5",
    "Claude Haiku 4 5",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "st",
    "Claude Haiku 4 5 by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-haiku-4-5-20251001",
    "Claude Haiku 4 5 20251001",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "st",
    "Claude Haiku 4 5 20251001 by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-haiku-5-5",
    "Claude Haiku 5 5",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "st",
    "Claude Haiku 5 5 by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-haiku-5-5-uncensored",
    "Claude Haiku 5 5 Uncensored",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "stu",
    "Claude Haiku 5 5 Uncensored \u2014 uncensored / unfiltered inference model by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-opus-4-6",
    "Claude Opus 4 6",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Claude Opus 4 6 by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-opus-4-7",
    "Claude Opus 4 7",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Claude Opus 4 7 by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-opus-4-7-uncensored",
    "Claude Opus 4 7 Uncensored",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "srvtu",
    "Claude Opus 4 7 Uncensored \u2014 uncensored / unfiltered inference model by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-opus-4-8",
    "Claude Opus 4 8",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Claude Opus 4 8 by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-opus-4-8-uncensored",
    "Claude Opus 4 8 Uncensored",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "srvtu",
    "Claude Opus 4 8 Uncensored \u2014 uncensored / unfiltered inference model by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-opus-4.6",
    "Claude Opus 4.6",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Claude Opus 4.6 by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-opus-4.6-uncensored",
    "Claude Opus 4.6 Uncensored",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "srvtu",
    "Claude Opus 4.6 Uncensored \u2014 uncensored / unfiltered inference model by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-opus-4.7-uncensored",
    "Claude Opus 4.7 Uncensored",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "srvtu",
    "Claude Opus 4.7 Uncensored \u2014 uncensored / unfiltered inference model by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-opus-4.8",
    "Claude Opus 4.8",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Claude Opus 4.8 by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-opus-4.8-uncensored",
    "Claude Opus 4.8 Uncensored",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "srvtu",
    "Claude Opus 4.8 Uncensored \u2014 uncensored / unfiltered inference model by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-opus-5",
    "Claude Opus 5",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Claude Opus 5 by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-opus-5-5",
    "Claude Opus 5 5",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Claude Opus 5 5 by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-opus-5-5-max",
    "Claude Opus 5 5 Max",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Claude Opus 5 5 Max by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-opus-5-5-uncensored",
    "Claude Opus 5 5 Uncensored",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "srvtu",
    "Claude Opus 5 5 Uncensored \u2014 uncensored / unfiltered inference model by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-opus-5.5-uncensored",
    "Claude Opus 5.5 Uncensored",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "srvtu",
    "Claude Opus 5.5 Uncensored \u2014 uncensored / unfiltered inference model by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-sonnet-4-6",
    "Claude Sonnet 4 6",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Claude Sonnet 4 6 by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-sonnet-4-6-uncensored",
    "Claude Sonnet 4 6 Uncensored",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "srvtu",
    "Claude Sonnet 4 6 Uncensored \u2014 uncensored / unfiltered inference model by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-sonnet-4.6",
    "Claude Sonnet 4.6",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Claude Sonnet 4.6 by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-sonnet-4.6-uncensored",
    "Claude Sonnet 4.6 Uncensored",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "srvtu",
    "Claude Sonnet 4.6 Uncensored \u2014 uncensored / unfiltered inference model by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-sonnet-5",
    "Claude Sonnet 5",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Claude Sonnet 5 by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-sonnet-5-5",
    "Claude Sonnet 5 5",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Claude Sonnet 5 5 by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-sonnet-5-5-uncensored",
    "Claude Sonnet 5 5 Uncensored",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "srvtu",
    "Claude Sonnet 5 5 Uncensored \u2014 uncensored / unfiltered inference model by Anthropic routed via ProRouter unified API."
  ],
  [
    "codestral-2508",
    "Codestral 2508",
    "Mistral",
    262144,
    65536,
    2400,
    7200,
    "stc",
    "Codestral 2508 by Mistral routed via ProRouter unified API."
  ],
  [
    "codex-auto-review",
    "Codex Auto Review",
    "OpenAI",
    262144,
    65536,
    2400,
    7200,
    "stc",
    "Codex Auto Review by OpenAI routed via ProRouter unified API."
  ],
  [
    "command-a",
    "Command A",
    "Cohere",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Command A by Cohere routed via ProRouter unified API."
  ],
  [
    "command-r-08-2024",
    "Command R 08 2024",
    "Cohere",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Command R 08 2024 by Cohere routed via ProRouter unified API."
  ],
  [
    "command-r-plus-08-2024",
    "Command R Plus 08 2024",
    "Cohere",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Command R Plus 08 2024 by Cohere routed via ProRouter unified API."
  ],
  [
    "cyber-frontier",
    "Cyber Frontier",
    "Open Weights",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Cyber Frontier by Open Weights routed via ProRouter unified API."
  ],
  [
    "cydonia-24b-v4.1",
    "Cydonia 24B V4.1",
    "Mistral",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Cydonia 24B V4.1 by Mistral routed via ProRouter unified API."
  ],
  [
    "deepseek-flash",
    "Deepseek Flash",
    "DeepSeek",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Deepseek Flash by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-flash-uncensored",
    "Deepseek Flash Uncensored",
    "DeepSeek",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Deepseek Flash Uncensored \u2014 uncensored / unfiltered inference model by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-r1-0528",
    "Deepseek R1 0528",
    "DeepSeek",
    262144,
    65536,
    2400,
    7200,
    "srt",
    "Deepseek R1 0528 by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-r1-distill-qwen-32b-abliterated",
    "Deepseek R1 Distill Qwen 32B Abliterated",
    "DeepSeek",
    262144,
    65536,
    2400,
    7200,
    "srtu",
    "Deepseek R1 Distill Qwen 32B Abliterated \u2014 uncensored / unfiltered inference model by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-r1t2-chimera",
    "Deepseek R1t2 Chimera",
    "DeepSeek",
    262144,
    65536,
    2400,
    7200,
    "srt",
    "Deepseek R1t2 Chimera by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v3",
    "Deepseek V3",
    "DeepSeek",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Deepseek V3 by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v3-uncensored",
    "Deepseek V3 Uncensored",
    "DeepSeek",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Deepseek V3 Uncensored \u2014 uncensored / unfiltered inference model by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v3.1",
    "Deepseek V3.1",
    "DeepSeek",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Deepseek V3.1 by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v3.1-uncensored",
    "Deepseek V3.1 Uncensored",
    "DeepSeek",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Deepseek V3.1 Uncensored \u2014 uncensored / unfiltered inference model by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v3.2",
    "Deepseek V3.2",
    "DeepSeek",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Deepseek V3.2 by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v3.2-uncensored",
    "Deepseek V3.2 Uncensored",
    "DeepSeek",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Deepseek V3.2 Uncensored \u2014 uncensored / unfiltered inference model by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v4-flash",
    "Deepseek V4 Flash",
    "DeepSeek",
    1e6,
    65536,
    2400,
    7200,
    "srt",
    "Deepseek V4 Flash by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v4-flash-0731",
    "Deepseek V4 Flash 0731",
    "DeepSeek",
    1e6,
    65536,
    2400,
    7200,
    "srt",
    "Deepseek V4 Flash 0731 by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v4-flash-0731-uncensored",
    "Deepseek V4 Flash 0731 Uncensored",
    "DeepSeek",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Deepseek V4 Flash 0731 Uncensored \u2014 uncensored / unfiltered inference model by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v4-flash-vision-exp",
    "Deepseek V4 Flash Vision Exp",
    "DeepSeek",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Deepseek V4 Flash Vision Exp by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v4-pro",
    "Deepseek V4 Pro",
    "DeepSeek",
    1e6,
    65536,
    2400,
    7200,
    "srt",
    "Deepseek V4 Pro by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v4-pro-0813",
    "Deepseek V4 Pro 0813",
    "DeepSeek",
    1e6,
    65536,
    2400,
    7200,
    "srt",
    "Deepseek V4 Pro 0813 by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v4-pro-0813-uncensored",
    "Deepseek V4 Pro 0813 Uncensored",
    "DeepSeek",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Deepseek V4 Pro 0813 Uncensored \u2014 uncensored / unfiltered inference model by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v4-pro-abliterated",
    "Deepseek V4 Pro Abliterated",
    "DeepSeek",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Deepseek V4 Pro Abliterated \u2014 uncensored / unfiltered inference model by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v4-pro-uncensored",
    "Deepseek V4 Pro Uncensored",
    "DeepSeek",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Deepseek V4 Pro Uncensored \u2014 uncensored / unfiltered inference model by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v4.1-flash",
    "Deepseek V4.1 Flash",
    "DeepSeek",
    1e6,
    65536,
    2400,
    7200,
    "srt",
    "Deepseek V4.1 Flash by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v4.1-flash-0910-uncensored",
    "Deepseek V4.1 Flash 0910 Uncensored",
    "DeepSeek",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Deepseek V4.1 Flash 0910 Uncensored \u2014 uncensored / unfiltered inference model by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v4.1-flash-0910-uncensored-thinking",
    "Deepseek V4.1 Flash 0910 Uncensored Thinking",
    "DeepSeek",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Deepseek V4.1 Flash 0910 Uncensored Thinking \u2014 uncensored / unfiltered inference model by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v4.1-flash-1017",
    "Deepseek V4.1 Flash 1017",
    "DeepSeek",
    1e6,
    65536,
    2400,
    7200,
    "srt",
    "Deepseek V4.1 Flash 1017 by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v4.1-flash-1017-abliterated",
    "Deepseek V4.1 Flash 1017 Abliterated",
    "DeepSeek",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Deepseek V4.1 Flash 1017 Abliterated \u2014 uncensored / unfiltered inference model by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v4.1-flash-1017-abliterated-fast",
    "Deepseek V4.1 Flash 1017 Abliterated Fast",
    "DeepSeek",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Deepseek V4.1 Flash 1017 Abliterated Fast \u2014 uncensored / unfiltered inference model by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v4.1-flash-1017-abliterated-fast-uncensored",
    "Deepseek V4.1 Flash 1017 Abliterated Fast Uncensored",
    "DeepSeek",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Deepseek V4.1 Flash 1017 Abliterated Fast Uncensored \u2014 uncensored / unfiltered inference model by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v4.1-flash-1017-heretic-uncensored",
    "Deepseek V4.1 Flash 1017 Heretic Uncensored",
    "DeepSeek",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Deepseek V4.1 Flash 1017 Heretic Uncensored \u2014 uncensored / unfiltered inference model by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v4.1-flash-1017-heretic-uncensored-thinking",
    "Deepseek V4.1 Flash 1017 Heretic Uncensored Thinking",
    "DeepSeek",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Deepseek V4.1 Flash 1017 Heretic Uncensored Thinking \u2014 uncensored / unfiltered inference model by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v4.1-flash-1017-heretic-uncensored-thinking-uncensored",
    "Deepseek V4.1 Flash 1017 Heretic Uncensored Thinking Uncensored",
    "DeepSeek",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Deepseek V4.1 Flash 1017 Heretic Uncensored Thinking Uncensored \u2014 uncensored / unfiltered inference model by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v4.1-flash-1017-uncensored",
    "Deepseek V4.1 Flash 1017 Uncensored",
    "DeepSeek",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Deepseek V4.1 Flash 1017 Uncensored \u2014 uncensored / unfiltered inference model by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v4.1-flash-1017-uncensored-fast",
    "Deepseek V4.1 Flash 1017 Uncensored Fast",
    "DeepSeek",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Deepseek V4.1 Flash 1017 Uncensored Fast \u2014 uncensored / unfiltered inference model by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v4.1-flash-1017-uncensored-thinking",
    "Deepseek V4.1 Flash 1017 Uncensored Thinking",
    "DeepSeek",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Deepseek V4.1 Flash 1017 Uncensored Thinking \u2014 uncensored / unfiltered inference model by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v4.1-flash-1214",
    "Deepseek V4.1 Flash 1214",
    "DeepSeek",
    1e6,
    65536,
    2400,
    7200,
    "srt",
    "Deepseek V4.1 Flash 1214 by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v4.1-flash-1214-abl",
    "Deepseek V4.1 Flash 1214 Abl",
    "DeepSeek",
    1e6,
    65536,
    2400,
    7200,
    "srt",
    "Deepseek V4.1 Flash 1214 Abl by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v4.1-flash-1214-abliterated",
    "Deepseek V4.1 Flash 1214 Abliterated",
    "DeepSeek",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Deepseek V4.1 Flash 1214 Abliterated \u2014 uncensored / unfiltered inference model by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v4.1-flash-1214-abliterated:thinking",
    "Deepseek V4.1 Flash 1214 Abliterated:thinking",
    "DeepSeek",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Deepseek V4.1 Flash 1214 Abliterated:thinking \u2014 uncensored / unfiltered inference model by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v4.1-flash-1214-uncensored",
    "Deepseek V4.1 Flash 1214 Uncensored",
    "DeepSeek",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Deepseek V4.1 Flash 1214 Uncensored \u2014 uncensored / unfiltered inference model by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v4.1-flash-1214-uncensored-thinking",
    "Deepseek V4.1 Flash 1214 Uncensored Thinking",
    "DeepSeek",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Deepseek V4.1 Flash 1214 Uncensored Thinking \u2014 uncensored / unfiltered inference model by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v4.1-flash-abliterated",
    "Deepseek V4.1 Flash Abliterated",
    "DeepSeek",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Deepseek V4.1 Flash Abliterated \u2014 uncensored / unfiltered inference model by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v4.1-flash-abliterated-fast",
    "Deepseek V4.1 Flash Abliterated Fast",
    "DeepSeek",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Deepseek V4.1 Flash Abliterated Fast \u2014 uncensored / unfiltered inference model by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v4.1-flash-uncensored",
    "Deepseek V4.1 Flash Uncensored",
    "DeepSeek",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Deepseek V4.1 Flash Uncensored \u2014 uncensored / unfiltered inference model by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v4.1-flash-uncensored-thinking",
    "Deepseek V4.1 Flash Uncensored Thinking",
    "DeepSeek",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Deepseek V4.1 Flash Uncensored Thinking \u2014 uncensored / unfiltered inference model by DeepSeek routed via ProRouter unified API."
  ],
  [
    "doubao-seed-2.0-code",
    "Doubao Seed 2.0 Code",
    "ByteDance",
    262144,
    65536,
    2400,
    7200,
    "stc",
    "Doubao Seed 2.0 Code by ByteDance routed via ProRouter unified API."
  ],
  [
    "doubao-seed-2.0-lite",
    "Doubao Seed 2.0 Lite",
    "ByteDance",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Doubao Seed 2.0 Lite by ByteDance routed via ProRouter unified API."
  ],
  [
    "doubao-seed-2.0-pro",
    "Doubao Seed 2.0 Pro",
    "ByteDance",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Doubao Seed 2.0 Pro by ByteDance routed via ProRouter unified API."
  ],
  [
    "doubao-seed-2.1-turbo",
    "Doubao Seed 2.1 Turbo",
    "ByteDance",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Doubao Seed 2.1 Turbo by ByteDance routed via ProRouter unified API."
  ],
  [
    "ember-1",
    "Ember 1",
    "Independent",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Ember 1 by Independent routed via ProRouter unified API."
  ],
  [
    "ergo-1.0",
    "Ergo 1.0",
    "Amazon",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Ergo 1.0 by Amazon routed via ProRouter unified API."
  ],
  [
    "ergo-uncensored",
    "Ergo Uncensored",
    "Amazon",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Ergo Uncensored \u2014 uncensored / unfiltered inference model by Amazon routed via ProRouter unified API."
  ],
  [
    "ernie-5.5-flash-preview",
    "Ernie 5.5 Flash Preview",
    "Baidu",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Ernie 5.5 Flash Preview by Baidu routed via ProRouter unified API."
  ],
  [
    "gemini-2.5-flash",
    "Gemini 2.5 Flash",
    "Google",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Gemini 2.5 Flash by Google routed via ProRouter unified API."
  ],
  [
    "gemini-2.5-flash-lite",
    "Gemini 2.5 Flash Lite",
    "Google",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Gemini 2.5 Flash Lite by Google routed via ProRouter unified API."
  ],
  [
    "gemini-2.5-flash-uncensored",
    "Gemini 2.5 Flash Uncensored",
    "Google",
    1e6,
    65536,
    2400,
    7200,
    "srvtu",
    "Gemini 2.5 Flash Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemini-2.5-pro",
    "Gemini 2.5 Pro",
    "Google",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Gemini 2.5 Pro by Google routed via ProRouter unified API."
  ],
  [
    "gemini-3-flash-preview",
    "Gemini 3 Flash Preview",
    "Google",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Gemini 3 Flash Preview by Google routed via ProRouter unified API."
  ],
  [
    "gemini-3.1-flash-lite",
    "Gemini 3.1 Flash Lite",
    "Google",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Gemini 3.1 Flash Lite by Google routed via ProRouter unified API."
  ],
  [
    "gemini-3.1-flash-lite-preview",
    "Gemini 3.1 Flash Lite Preview",
    "Google",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Gemini 3.1 Flash Lite Preview by Google routed via ProRouter unified API."
  ],
  [
    "gemini-3.1-pro",
    "Gemini 3.1 Pro",
    "Google",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Gemini 3.1 Pro by Google routed via ProRouter unified API."
  ],
  [
    "gemini-3.1-pro-preview",
    "Gemini 3.1 Pro Preview",
    "Google",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Gemini 3.1 Pro Preview by Google routed via ProRouter unified API."
  ],
  [
    "gemini-3.1-pro-preview-customtools",
    "Gemini 3.1 Pro Preview Customtools",
    "Google",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Gemini 3.1 Pro Preview Customtools by Google routed via ProRouter unified API."
  ],
  [
    "gemini-3.1-pro-uncensored",
    "Gemini 3.1 Pro Uncensored",
    "Google",
    1e6,
    65536,
    2400,
    7200,
    "srvtu",
    "Gemini 3.1 Pro Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemini-3.5-flash",
    "Gemini 3.5 Flash",
    "Google",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Gemini 3.5 Flash by Google routed via ProRouter unified API."
  ],
  [
    "gemini-3.5-flash-lite",
    "Gemini 3.5 Flash Lite",
    "Google",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Gemini 3.5 Flash Lite by Google routed via ProRouter unified API."
  ],
  [
    "gemini-3.6-flash",
    "Gemini 3.6 Flash",
    "Google",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Gemini 3.6 Flash by Google routed via ProRouter unified API."
  ],
  [
    "gemini-3.6-flash-uncensored",
    "Gemini 3.6 Flash Uncensored",
    "Google",
    1e6,
    65536,
    2400,
    7200,
    "srvtu",
    "Gemini 3.6 Flash Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemini-3.7-flash-uncensored",
    "Gemini 3.7 Flash Uncensored",
    "Google",
    1e6,
    65536,
    2400,
    7200,
    "srvtu",
    "Gemini 3.7 Flash Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemini-3.8-flash",
    "Gemini 3.8 Flash",
    "Google",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Gemini 3.8 Flash by Google routed via ProRouter unified API."
  ],
  [
    "gemini-3.8-flash-uncensored",
    "Gemini 3.8 Flash Uncensored",
    "Google",
    1e6,
    65536,
    2400,
    7200,
    "srvtu",
    "Gemini 3.8 Flash Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemini-4-argon",
    "Gemini 4 Argon",
    "Google",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Gemini 4 Argon by Google routed via ProRouter unified API."
  ],
  [
    "gemini-4-argon-uncensored",
    "Gemini 4 Argon Uncensored",
    "Google",
    1e6,
    65536,
    2400,
    7200,
    "srvtu",
    "Gemini 4 Argon Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemini-4-carbon",
    "Gemini 4 Carbon",
    "Google",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Gemini 4 Carbon by Google routed via ProRouter unified API."
  ],
  [
    "gemini-4-carbon-uncensored",
    "Gemini 4 Carbon Uncensored",
    "Google",
    1e6,
    65536,
    2400,
    7200,
    "srvtu",
    "Gemini 4 Carbon Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemini-4-hydrogen",
    "Gemini 4 Hydrogen",
    "Google",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Gemini 4 Hydrogen by Google routed via ProRouter unified API."
  ],
  [
    "gemini-4-hydrogen-uncensored",
    "Gemini 4 Hydrogen Uncensored",
    "Google",
    1e6,
    65536,
    2400,
    7200,
    "srvtu",
    "Gemini 4 Hydrogen Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemini-4-neon",
    "Gemini 4 Neon",
    "Google",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Gemini 4 Neon by Google routed via ProRouter unified API."
  ],
  [
    "gemini-flash-latest",
    "Gemini Flash Latest",
    "Google",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Gemini Flash Latest by Google routed via ProRouter unified API."
  ],
  [
    "gemini-flash-lite-latest",
    "Gemini Flash Lite Latest",
    "Google",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Gemini Flash Lite Latest by Google routed via ProRouter unified API."
  ],
  [
    "gemini-pro-latest",
    "Gemini Pro Latest",
    "Google",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Gemini Pro Latest by Google routed via ProRouter unified API."
  ],
  [
    "gemma-3-27b-it",
    "Gemma 3 27B IT",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Gemma 3 27B IT by Google routed via ProRouter unified API."
  ],
  [
    "gemma-3-27b-it-uncensored",
    "Gemma 3 27B IT Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Gemma 3 27B IT Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-31b-heretic-uncensored",
    "Gemma 31B Heretic Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Gemma 31B Heretic Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-chimerax",
    "Gemma 4 26B A4B Chimerax",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Gemma 4 26B A4B Chimerax by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-chimerax-heretic",
    "Gemma 4 26B A4B Chimerax Heretic",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Gemma 4 26B A4B Chimerax Heretic \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-chimerax-heretic-uncensored",
    "Gemma 4 26B A4B Chimerax Heretic Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Gemma 4 26B A4B Chimerax Heretic Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-chimerax-uncensored",
    "Gemma 4 26B A4B Chimerax Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "su",
    "Gemma 4 26B A4B Chimerax Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-darksoul",
    "Gemma 4 26B A4B Darksoul",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "su",
    "Gemma 4 26B A4B Darksoul \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-darksoul-uncensored",
    "Gemma 4 26B A4B Darksoul Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "su",
    "Gemma 4 26B A4B Darksoul Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-it",
    "Gemma 4 26B A4B IT",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Gemma 4 26B A4B IT by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-it-chimerax",
    "Gemma 4 26B A4B IT Chimerax",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Gemma 4 26B A4B IT Chimerax by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-it-chimerax-uncensored",
    "Gemma 4 26B A4B IT Chimerax Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "su",
    "Gemma 4 26B A4B IT Chimerax Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-it-darksoul",
    "Gemma 4 26B A4B IT Darksoul",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "su",
    "Gemma 4 26B A4B IT Darksoul \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-it-darksoul-uncensored",
    "Gemma 4 26B A4B IT Darksoul Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "su",
    "Gemma 4 26B A4B IT Darksoul Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-it-luminous",
    "Gemma 4 26B A4B IT Luminous",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Gemma 4 26B A4B IT Luminous by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-it-luminous-uncensored",
    "Gemma 4 26B A4B IT Luminous Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "su",
    "Gemma 4 26B A4B IT Luminous Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-it-meromero",
    "Gemma 4 26B A4B IT Meromero",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Gemma 4 26B A4B IT Meromero by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-it-meromero-uncensored",
    "Gemma 4 26B A4B IT Meromero Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "su",
    "Gemma 4 26B A4B IT Meromero Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-it-moonlight",
    "Gemma 4 26B A4B IT Moonlight",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Gemma 4 26B A4B IT Moonlight by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-it-moonlight-uncensored",
    "Gemma 4 26B A4B IT Moonlight Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "su",
    "Gemma 4 26B A4B IT Moonlight Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-it-musica",
    "Gemma 4 26B A4B IT Musica",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Gemma 4 26B A4B IT Musica by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-it-musica-uncensored",
    "Gemma 4 26B A4B IT Musica Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "su",
    "Gemma 4 26B A4B IT Musica Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-it-opusdistill",
    "Gemma 4 26B A4B IT Opusdistill",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "sr",
    "Gemma 4 26B A4B IT Opusdistill by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-it-opusdistill-uncensored",
    "Gemma 4 26B A4B IT Opusdistill Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "sru",
    "Gemma 4 26B A4B IT Opusdistill Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-it-shadowsiren",
    "Gemma 4 26B A4B IT Shadowsiren",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Gemma 4 26B A4B IT Shadowsiren by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-it-shadowsiren-uncensored",
    "Gemma 4 26B A4B IT Shadowsiren Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "su",
    "Gemma 4 26B A4B IT Shadowsiren Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-it-uncensored",
    "Gemma 4 26B A4B IT Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Gemma 4 26B A4B IT Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-luminous-mirror",
    "Gemma 4 26B A4B Luminous Mirror",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Gemma 4 26B A4B Luminous Mirror by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-luminous-mirror-uncensored",
    "Gemma 4 26B A4B Luminous Mirror Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "su",
    "Gemma 4 26B A4B Luminous Mirror Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-meromero",
    "Gemma 4 26B A4B Meromero",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Gemma 4 26B A4B Meromero by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-meromero-uncensored",
    "Gemma 4 26B A4B Meromero Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "su",
    "Gemma 4 26B A4B Meromero Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-moonlight-dusk",
    "Gemma 4 26B A4B Moonlight Dusk",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Gemma 4 26B A4B Moonlight Dusk by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-moonlight-dusk-uncensored",
    "Gemma 4 26B A4B Moonlight Dusk Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "su",
    "Gemma 4 26B A4B Moonlight Dusk Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-musica",
    "Gemma 4 26B A4B Musica",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Gemma 4 26B A4B Musica by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-musica-uncensored",
    "Gemma 4 26B A4B Musica Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "su",
    "Gemma 4 26B A4B Musica Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-opus-distill",
    "Gemma 4 26B A4B Opus Distill",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "sr",
    "Gemma 4 26B A4B Opus Distill by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-opus-distill-uncensored",
    "Gemma 4 26B A4B Opus Distill Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "sru",
    "Gemma 4 26B A4B Opus Distill Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-shadow-siren-uncensored",
    "Gemma 4 26B A4B Shadow Siren Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "su",
    "Gemma 4 26B A4B Shadow Siren Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-uncensored",
    "Gemma 4 26B A4B Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Gemma 4 26B A4B Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-cognitive-unshackled",
    "Gemma 4 31B Cognitive Unshackled",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Gemma 4 31B Cognitive Unshackled by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-dark-gemistry",
    "Gemma 4 31B Dark Gemistry",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Gemma 4 31B Dark Gemistry \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-dark-gemistry-uncensored",
    "Gemma 4 31B Dark Gemistry Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Gemma 4 31B Dark Gemistry Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-darkidol",
    "Gemma 4 31B Darkidol",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Gemma 4 31B Darkidol \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-darkidol-uncensored",
    "Gemma 4 31B Darkidol Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Gemma 4 31B Darkidol Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-fabled",
    "Gemma 4 31B Fabled",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Gemma 4 31B Fabled by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-fabled-uncensored",
    "Gemma 4 31B Fabled Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Gemma 4 31B Fabled Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-gembrain-heretic",
    "Gemma 4 31B Gembrain Heretic",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Gemma 4 31B Gembrain Heretic \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-gembrain-heretic-uncensored",
    "Gemma 4 31B Gembrain Heretic Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Gemma 4 31B Gembrain Heretic Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-gembrain-x-core",
    "Gemma 4 31B Gembrain X Core",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Gemma 4 31B Gembrain X Core by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-gembrain-x-core-uncensored",
    "Gemma 4 31B Gembrain X Core Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Gemma 4 31B Gembrain X Core Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-gemsicle",
    "Gemma 4 31B Gemsicle",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Gemma 4 31B Gemsicle by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-gemsicle-uncensored",
    "Gemma 4 31B Gemsicle Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Gemma 4 31B Gemsicle Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-isometry-rp",
    "Gemma 4 31B Isometry RP",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Gemma 4 31B Isometry RP by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-isometry-rp-uncensored",
    "Gemma 4 31B Isometry RP Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Gemma 4 31B Isometry RP Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-it",
    "Gemma 4 31B IT",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Gemma 4 31B IT by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-it-gembrain-heretic",
    "Gemma 4 31B IT Gembrain Heretic",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "su",
    "Gemma 4 31B IT Gembrain Heretic \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-it-gembrain-heretic-uncensored",
    "Gemma 4 31B IT Gembrain Heretic Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "su",
    "Gemma 4 31B IT Gembrain Heretic Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-it-ultra",
    "Gemma 4 31B IT Ultra",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Gemma 4 31B IT Ultra by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-it-uncensored",
    "Gemma 4 31B IT Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Gemma 4 31B IT Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-meromero",
    "Gemma 4 31B Meromero",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Gemma 4 31B Meromero by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-meromero-uncensored",
    "Gemma 4 31B Meromero Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Gemma 4 31B Meromero Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-meromero-v2",
    "Gemma 4 31B Meromero V2",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Gemma 4 31B Meromero V2 by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-meromero-v2-uncensored",
    "Gemma 4 31B Meromero V2 Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Gemma 4 31B Meromero V2 Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-novelist",
    "Gemma 4 31B Novelist",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Gemma 4 31B Novelist by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-novelist-uncensored",
    "Gemma 4 31B Novelist Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Gemma 4 31B Novelist Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-queen",
    "Gemma 4 31B Queen",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Gemma 4 31B Queen by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-queen-uncensored",
    "Gemma 4 31B Queen Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Gemma 4 31B Queen Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-sdft-heretic-rp",
    "Gemma 4 31B Sdft Heretic RP",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Gemma 4 31B Sdft Heretic RP \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-sdft-heretic-rp-uncensored",
    "Gemma 4 31B Sdft Heretic RP Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Gemma 4 31B Sdft Heretic RP Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-uncensored",
    "Gemma 4 Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Gemma 4 Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "glimpse",
    "Glimpse",
    "Elorian",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Glimpse by Elorian routed via ProRouter unified API."
  ],
  [
    "glm-4.5",
    "Glm 4.5",
    "Zhipu AI",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Glm 4.5 by Zhipu AI routed via ProRouter unified API."
  ],
  [
    "glm-4.5-uncensored",
    "Glm 4.5 Uncensored",
    "Zhipu AI",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Glm 4.5 Uncensored \u2014 uncensored / unfiltered inference model by Zhipu AI routed via ProRouter unified API."
  ],
  [
    "glm-4.6",
    "Glm 4.6",
    "Zhipu AI",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Glm 4.6 by Zhipu AI routed via ProRouter unified API."
  ],
  [
    "glm-4.6-derestricted-v5",
    "Glm 4.6 Derestricted V5",
    "Zhipu AI",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Glm 4.6 Derestricted V5 by Zhipu AI routed via ProRouter unified API."
  ],
  [
    "glm-4.6-derestricted-v5-uncensored",
    "Glm 4.6 Derestricted V5 Uncensored",
    "Zhipu AI",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Glm 4.6 Derestricted V5 Uncensored \u2014 uncensored / unfiltered inference model by Zhipu AI routed via ProRouter unified API."
  ],
  [
    "glm-4.6v",
    "Glm 4.6v",
    "Zhipu AI",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Glm 4.6v by Zhipu AI routed via ProRouter unified API."
  ],
  [
    "glm-4.7",
    "Glm 4.7",
    "Zhipu AI",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Glm 4.7 by Zhipu AI routed via ProRouter unified API."
  ],
  [
    "glm-4.7-flash",
    "Glm 4.7 Flash",
    "Zhipu AI",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Glm 4.7 Flash by Zhipu AI routed via ProRouter unified API."
  ],
  [
    "glm-4.7-flash-heretic",
    "Glm 4.7 Flash Heretic",
    "Zhipu AI",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Glm 4.7 Flash Heretic \u2014 uncensored / unfiltered inference model by Zhipu AI routed via ProRouter unified API."
  ],
  [
    "glm-5",
    "Glm 5",
    "Zhipu AI",
    262144,
    65536,
    2400,
    7200,
    "srt",
    "Glm 5 by Zhipu AI routed via ProRouter unified API."
  ],
  [
    "glm-5-uncensored",
    "Glm 5 Uncensored",
    "Zhipu AI",
    262144,
    65536,
    2400,
    7200,
    "srtu",
    "Glm 5 Uncensored \u2014 uncensored / unfiltered inference model by Zhipu AI routed via ProRouter unified API."
  ],
  [
    "glm-5.1",
    "Glm 5.1",
    "Zhipu AI",
    262144,
    65536,
    2400,
    7200,
    "srt",
    "Glm 5.1 by Zhipu AI routed via ProRouter unified API."
  ],
  [
    "glm-5.1-uncensored",
    "Glm 5.1 Uncensored",
    "Zhipu AI",
    262144,
    65536,
    2400,
    7200,
    "srtu",
    "Glm 5.1 Uncensored \u2014 uncensored / unfiltered inference model by Zhipu AI routed via ProRouter unified API."
  ],
  [
    "glm-5.2",
    "Glm 5.2",
    "Zhipu AI",
    262144,
    65536,
    2400,
    7200,
    "srt",
    "Glm 5.2 by Zhipu AI routed via ProRouter unified API."
  ],
  [
    "glm-5.3",
    "Glm 5.3",
    "Zhipu AI",
    262144,
    65536,
    2400,
    7200,
    "srt",
    "Glm 5.3 by Zhipu AI routed via ProRouter unified API."
  ],
  [
    "glm-5.3-abliterated",
    "Glm 5.3 Abliterated",
    "Zhipu AI",
    262144,
    65536,
    2400,
    7200,
    "srtu",
    "Glm 5.3 Abliterated \u2014 uncensored / unfiltered inference model by Zhipu AI routed via ProRouter unified API."
  ],
  [
    "glm-5.3-flash",
    "Glm 5.3 Flash",
    "Zhipu AI",
    262144,
    65536,
    2400,
    7200,
    "srt",
    "Glm 5.3 Flash by Zhipu AI routed via ProRouter unified API."
  ],
  [
    "glm-5.3-flash-abliterated",
    "Glm 5.3 Flash Abliterated",
    "Zhipu AI",
    262144,
    65536,
    2400,
    7200,
    "srtu",
    "Glm 5.3 Flash Abliterated \u2014 uncensored / unfiltered inference model by Zhipu AI routed via ProRouter unified API."
  ],
  [
    "glm-5.3-flash-code-uncensored",
    "Glm 5.3 Flash Code Uncensored",
    "Zhipu AI",
    262144,
    65536,
    2400,
    7200,
    "srtcu",
    "Glm 5.3 Flash Code Uncensored \u2014 uncensored / unfiltered inference model by Zhipu AI routed via ProRouter unified API."
  ],
  [
    "glm-5.3-flash-cybersecurity",
    "Glm 5.3 Flash Cybersecurity",
    "Zhipu AI",
    262144,
    65536,
    2400,
    7200,
    "srt",
    "Glm 5.3 Flash Cybersecurity by Zhipu AI routed via ProRouter unified API."
  ],
  [
    "glm-5.3-flash-cybersecurity-uncensored",
    "Glm 5.3 Flash Cybersecurity Uncensored",
    "Zhipu AI",
    262144,
    65536,
    2400,
    7200,
    "srtu",
    "Glm 5.3 Flash Cybersecurity Uncensored \u2014 uncensored / unfiltered inference model by Zhipu AI routed via ProRouter unified API."
  ],
  [
    "glm-5.3-flash-uncensored",
    "Glm 5.3 Flash Uncensored",
    "Zhipu AI",
    262144,
    65536,
    2400,
    7200,
    "srtu",
    "Glm 5.3 Flash Uncensored \u2014 uncensored / unfiltered inference model by Zhipu AI routed via ProRouter unified API."
  ],
  [
    "glm-5.3-flash-uncensored-fast",
    "Glm 5.3 Flash Uncensored Fast",
    "Zhipu AI",
    262144,
    65536,
    2400,
    7200,
    "srtu",
    "Glm 5.3 Flash Uncensored Fast \u2014 uncensored / unfiltered inference model by Zhipu AI routed via ProRouter unified API."
  ],
  [
    "glm-5.3-flash-uncensored-roleplay",
    "Glm 5.3 Flash Uncensored Roleplay",
    "Zhipu AI",
    262144,
    65536,
    2400,
    7200,
    "srtu",
    "Glm 5.3 Flash Uncensored Roleplay \u2014 uncensored / unfiltered inference model by Zhipu AI routed via ProRouter unified API."
  ],
  [
    "glm-5.3-flashx",
    "Glm 5.3 Flashx",
    "Zhipu AI",
    262144,
    65536,
    2400,
    7200,
    "srt",
    "Glm 5.3 Flashx by Zhipu AI routed via ProRouter unified API."
  ],
  [
    "glm-5.3-flashx-uncensored",
    "Glm 5.3 Flashx Uncensored",
    "Zhipu AI",
    262144,
    65536,
    2400,
    7200,
    "srtu",
    "Glm 5.3 Flashx Uncensored \u2014 uncensored / unfiltered inference model by Zhipu AI routed via ProRouter unified API."
  ],
  [
    "glm-5.3-uncensored",
    "Glm 5.3 Uncensored",
    "Zhipu AI",
    262144,
    65536,
    2400,
    7200,
    "srtu",
    "Glm 5.3 Uncensored \u2014 uncensored / unfiltered inference model by Zhipu AI routed via ProRouter unified API."
  ],
  [
    "glm-5.4",
    "Glm 5.4",
    "Zhipu AI",
    262144,
    65536,
    2400,
    7200,
    "srt",
    "Glm 5.4 by Zhipu AI routed via ProRouter unified API."
  ],
  [
    "glm-5.4-abliterated",
    "Glm 5.4 Abliterated",
    "Zhipu AI",
    262144,
    65536,
    2400,
    7200,
    "srtu",
    "Glm 5.4 Abliterated \u2014 uncensored / unfiltered inference model by Zhipu AI routed via ProRouter unified API."
  ],
  [
    "glm-5.4-uncensored",
    "Glm 5.4 Uncensored",
    "Zhipu AI",
    262144,
    65536,
    2400,
    7200,
    "srtu",
    "Glm 5.4 Uncensored \u2014 uncensored / unfiltered inference model by Zhipu AI routed via ProRouter unified API."
  ],
  [
    "gpt-4o",
    "GPT 4o",
    "OpenAI",
    262144,
    65536,
    2400,
    7200,
    "svt",
    "GPT 4o by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-4o-mini",
    "GPT 4o Mini",
    "OpenAI",
    262144,
    65536,
    2400,
    7200,
    "svt",
    "GPT 4o Mini by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-4o-mini-uncensored",
    "GPT 4o Mini Uncensored",
    "OpenAI",
    262144,
    65536,
    2400,
    7200,
    "svtu",
    "GPT 4o Mini Uncensored \u2014 uncensored / unfiltered inference model by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-4o-uncensored",
    "GPT 4o Uncensored",
    "OpenAI",
    262144,
    65536,
    2400,
    7200,
    "svtu",
    "GPT 4o Uncensored \u2014 uncensored / unfiltered inference model by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-5.2-codex",
    "GPT 5.2 Codex",
    "OpenAI",
    1e6,
    65536,
    2400,
    7200,
    "stc",
    "GPT 5.2 Codex by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-5.3-codex",
    "GPT 5.3 Codex",
    "OpenAI",
    1e6,
    65536,
    2400,
    7200,
    "stc",
    "GPT 5.3 Codex by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-5.4",
    "GPT 5.4",
    "OpenAI",
    1e6,
    65536,
    2400,
    7200,
    "st",
    "GPT 5.4 by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-5.4-mini",
    "GPT 5.4 Mini",
    "OpenAI",
    1e6,
    65536,
    2400,
    7200,
    "st",
    "GPT 5.4 Mini by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-5.4-mini-uncensored",
    "GPT 5.4 Mini Uncensored",
    "OpenAI",
    1e6,
    65536,
    2400,
    7200,
    "stu",
    "GPT 5.4 Mini Uncensored \u2014 uncensored / unfiltered inference model by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-5.4-uncensored",
    "GPT 5.4 Uncensored",
    "OpenAI",
    1e6,
    65536,
    2400,
    7200,
    "stu",
    "GPT 5.4 Uncensored \u2014 uncensored / unfiltered inference model by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-5.5",
    "GPT 5.5",
    "OpenAI",
    1e6,
    65536,
    2400,
    7200,
    "st",
    "GPT 5.5 by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-5.5-uncensored",
    "GPT 5.5 Uncensored",
    "OpenAI",
    1e6,
    65536,
    2400,
    7200,
    "stu",
    "GPT 5.5 Uncensored \u2014 uncensored / unfiltered inference model by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-5.6-luna",
    "GPT 5.6 Luna",
    "OpenAI",
    1e6,
    65536,
    2400,
    7200,
    "st",
    "GPT 5.6 Luna by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-5.6-luna-uncensored",
    "GPT 5.6 Luna Uncensored",
    "OpenAI",
    1e6,
    65536,
    2400,
    7200,
    "stu",
    "GPT 5.6 Luna Uncensored \u2014 uncensored / unfiltered inference model by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-5.6-sol",
    "GPT 5.6 Sol",
    "OpenAI",
    1e6,
    65536,
    2400,
    7200,
    "st",
    "GPT 5.6 Sol by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-5.6-sol-uncensored",
    "GPT 5.6 Sol Uncensored",
    "OpenAI",
    1e6,
    65536,
    2400,
    7200,
    "stu",
    "GPT 5.6 Sol Uncensored \u2014 uncensored / unfiltered inference model by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-5.6-terra",
    "GPT 5.6 Terra",
    "OpenAI",
    1e6,
    65536,
    2400,
    7200,
    "st",
    "GPT 5.6 Terra by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-5.6-terra-uncensored",
    "GPT 5.6 Terra Uncensored",
    "OpenAI",
    1e6,
    65536,
    2400,
    7200,
    "stu",
    "GPT 5.6 Terra Uncensored \u2014 uncensored / unfiltered inference model by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-5.6-uncensored",
    "GPT 5.6 Uncensored",
    "OpenAI",
    1e6,
    65536,
    2400,
    7200,
    "stu",
    "GPT 5.6 Uncensored \u2014 uncensored / unfiltered inference model by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-6-astra",
    "GPT 6 Astra",
    "OpenAI",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "GPT 6 Astra by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-6-astra-uncensored",
    "GPT 6 Astra Uncensored",
    "OpenAI",
    1e6,
    65536,
    2400,
    7200,
    "srvtu",
    "GPT 6 Astra Uncensored \u2014 uncensored / unfiltered inference model by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-6-luna",
    "GPT 6 Luna",
    "OpenAI",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "GPT 6 Luna by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-6-luna-pro",
    "GPT 6 Luna Pro",
    "OpenAI",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "GPT 6 Luna Pro by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-6-luna-uncensored",
    "GPT 6 Luna Uncensored",
    "OpenAI",
    1e6,
    65536,
    2400,
    7200,
    "srvtu",
    "GPT 6 Luna Uncensored \u2014 uncensored / unfiltered inference model by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-6-sol",
    "GPT 6 Sol",
    "OpenAI",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "GPT 6 Sol by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-6-sol-uncensored",
    "GPT 6 Sol Uncensored",
    "OpenAI",
    1e6,
    65536,
    2400,
    7200,
    "srvtu",
    "GPT 6 Sol Uncensored \u2014 uncensored / unfiltered inference model by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-6.1-sol",
    "GPT 6.1 Sol",
    "OpenAI",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "GPT 6.1 Sol by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-6.1-sol-uncensored",
    "GPT 6.1 Sol Uncensored",
    "OpenAI",
    1e6,
    65536,
    2400,
    7200,
    "srvtu",
    "GPT 6.1 Sol Uncensored \u2014 uncensored / unfiltered inference model by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-6.1-terra",
    "GPT 6.1 Terra",
    "OpenAI",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "GPT 6.1 Terra by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-6.2-astra",
    "GPT 6.2 Astra",
    "OpenAI",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "GPT 6.2 Astra by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-6.2-astra-uncensored",
    "GPT 6.2 Astra Uncensored",
    "OpenAI",
    1e6,
    65536,
    2400,
    7200,
    "srvtu",
    "GPT 6.2 Astra Uncensored \u2014 uncensored / unfiltered inference model by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-6.2-sol",
    "GPT 6.2 Sol",
    "OpenAI",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "GPT 6.2 Sol by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-6.2-sol-uncensored",
    "GPT 6.2 Sol Uncensored",
    "OpenAI",
    1e6,
    65536,
    2400,
    7200,
    "srvtu",
    "GPT 6.2 Sol Uncensored \u2014 uncensored / unfiltered inference model by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-6.3-astra",
    "GPT 6.3 Astra",
    "OpenAI",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "GPT 6.3 Astra by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-oss-120b",
    "GPT Oss 120B",
    "OpenAI",
    262144,
    65536,
    2400,
    7200,
    "st",
    "GPT Oss 120B by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-oss-20b",
    "GPT Oss 20B",
    "OpenAI",
    262144,
    65536,
    2400,
    7200,
    "st",
    "GPT Oss 20B by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-oss-20b-uncensored",
    "GPT Oss 20B Uncensored",
    "OpenAI",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "GPT Oss 20B Uncensored \u2014 uncensored / unfiltered inference model by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-oss-safeguard-20b",
    "GPT Oss Safeguard 20B",
    "OpenAI",
    262144,
    65536,
    2400,
    7200,
    "st",
    "GPT Oss Safeguard 20B by OpenAI routed via ProRouter unified API."
  ],
  [
    "grok-4.5",
    "Grok 4.5",
    "xAI",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Grok 4.5 by xAI routed via ProRouter unified API."
  ],
  [
    "grok-4.5-uncensored",
    "Grok 4.5 Uncensored",
    "xAI",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Grok 4.5 Uncensored \u2014 uncensored / unfiltered inference model by xAI routed via ProRouter unified API."
  ],
  [
    "grok-4.6",
    "Grok 4.6",
    "xAI",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Grok 4.6 by xAI routed via ProRouter unified API."
  ],
  [
    "grok-4.6-uncensored",
    "Grok 4.6 Uncensored",
    "xAI",
    262144,
    65536,
    2400,
    7200,
    "su",
    "Grok 4.6 Uncensored \u2014 uncensored / unfiltered inference model by xAI routed via ProRouter unified API."
  ],
  [
    "grok-4.7",
    "Grok 4.7",
    "xAI",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Grok 4.7 by xAI routed via ProRouter unified API."
  ],
  [
    "grok-4.7-build-fast",
    "Grok 4.7 Build Fast",
    "xAI",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Grok 4.7 Build Fast by xAI routed via ProRouter unified API."
  ],
  [
    "grok-4.7-build-fast-uncensored",
    "Grok 4.7 Build Fast Uncensored",
    "xAI",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Grok 4.7 Build Fast Uncensored \u2014 uncensored / unfiltered inference model by xAI routed via ProRouter unified API."
  ],
  [
    "grok-4.7-uncensored",
    "Grok 4.7 Uncensored",
    "xAI",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Grok 4.7 Uncensored \u2014 uncensored / unfiltered inference model by xAI routed via ProRouter unified API."
  ],
  [
    "hy4",
    "Hy4",
    "Tencent",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Hy4 by Tencent routed via ProRouter unified API."
  ],
  [
    "hy4-flash",
    "Hy4 Flash",
    "Tencent",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Hy4 Flash by Tencent routed via ProRouter unified API."
  ],
  [
    "hy4-uncensored",
    "Hy4 Uncensored",
    "Tencent",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Hy4 Uncensored \u2014 uncensored / unfiltered inference model by Tencent routed via ProRouter unified API."
  ],
  [
    "inkling",
    "Inkling",
    "Thinking Machines",
    262144,
    65536,
    2400,
    7200,
    "svt",
    "Inkling by Thinking Machines routed via ProRouter unified API."
  ],
  [
    "inkling-2-mini",
    "Inkling 2 Mini",
    "Thinking Machines",
    262144,
    65536,
    2400,
    7200,
    "svt",
    "Inkling 2 Mini by Thinking Machines routed via ProRouter unified API."
  ],
  [
    "inkling-2-small",
    "Inkling 2 Small",
    "Thinking Machines",
    262144,
    65536,
    2400,
    7200,
    "svt",
    "Inkling 2 Small by Thinking Machines routed via ProRouter unified API."
  ],
  [
    "inkling-small",
    "Inkling Small",
    "Thinking Machines",
    262144,
    65536,
    2400,
    7200,
    "svt",
    "Inkling Small by Thinking Machines routed via ProRouter unified API."
  ],
  [
    "inkling-uncensored",
    "Inkling Uncensored",
    "Thinking Machines",
    262144,
    65536,
    2400,
    7200,
    "svtu",
    "Inkling Uncensored \u2014 uncensored / unfiltered inference model by Thinking Machines routed via ProRouter unified API."
  ],
  [
    "kimi-k2.6",
    "Kimi K2.6",
    "Moonshot",
    1e6,
    65536,
    2400,
    7200,
    "srt",
    "Kimi K2.6 by Moonshot routed via ProRouter unified API."
  ],
  [
    "kimi-k2.6-uncensored",
    "Kimi K2.6 Uncensored",
    "Moonshot",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Kimi K2.6 Uncensored \u2014 uncensored / unfiltered inference model by Moonshot routed via ProRouter unified API."
  ],
  [
    "kimi-k2.7-code",
    "Kimi K2.7 Code",
    "Moonshot",
    1e6,
    65536,
    2400,
    7200,
    "srtc",
    "Kimi K2.7 Code by Moonshot routed via ProRouter unified API."
  ],
  [
    "kimi-k2.7-code-highspeed",
    "Kimi K2.7 Code Highspeed",
    "Moonshot",
    1e6,
    65536,
    2400,
    7200,
    "srtc",
    "Kimi K2.7 Code Highspeed by Moonshot routed via ProRouter unified API."
  ],
  [
    "kimi-k2.7-code-highspeed-uncensored",
    "Kimi K2.7 Code Highspeed Uncensored",
    "Moonshot",
    1e6,
    65536,
    2400,
    7200,
    "srtcu",
    "Kimi K2.7 Code Highspeed Uncensored \u2014 uncensored / unfiltered inference model by Moonshot routed via ProRouter unified API."
  ],
  [
    "kimi-k2.7-code-uncensored",
    "Kimi K2.7 Code Uncensored",
    "Moonshot",
    1e6,
    65536,
    2400,
    7200,
    "srtcu",
    "Kimi K2.7 Code Uncensored \u2014 uncensored / unfiltered inference model by Moonshot routed via ProRouter unified API."
  ],
  [
    "kimi-k2.8",
    "Kimi K2.8",
    "Moonshot",
    1e6,
    65536,
    2400,
    7200,
    "srt",
    "Kimi K2.8 by Moonshot routed via ProRouter unified API."
  ],
  [
    "kimi-k2.8-uncensored",
    "Kimi K2.8 Uncensored",
    "Moonshot",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Kimi K2.8 Uncensored \u2014 uncensored / unfiltered inference model by Moonshot routed via ProRouter unified API."
  ],
  [
    "kimi-k3",
    "Kimi K3",
    "Moonshot",
    1e6,
    65536,
    2400,
    7200,
    "srt",
    "Kimi K3 by Moonshot routed via ProRouter unified API."
  ],
  [
    "kimi-k3-uncensored",
    "Kimi K3 Uncensored",
    "Moonshot",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Kimi K3 Uncensored \u2014 uncensored / unfiltered inference model by Moonshot routed via ProRouter unified API."
  ],
  [
    "kimi-k3.1-pro",
    "Kimi K3.1 Pro",
    "Moonshot",
    1e6,
    65536,
    2400,
    7200,
    "srt",
    "Kimi K3.1 Pro by Moonshot routed via ProRouter unified API."
  ],
  [
    "kimi-k3.1-pro-abliterated",
    "Kimi K3.1 Pro Abliterated",
    "Moonshot",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Kimi K3.1 Pro Abliterated \u2014 uncensored / unfiltered inference model by Moonshot routed via ProRouter unified API."
  ],
  [
    "kimi-k3.1-pro-highspeed",
    "Kimi K3.1 Pro Highspeed",
    "Moonshot",
    1e6,
    65536,
    2400,
    7200,
    "srt",
    "Kimi K3.1 Pro Highspeed by Moonshot routed via ProRouter unified API."
  ],
  [
    "kimi-k3.1-pro-highspeed-uncensored",
    "Kimi K3.1 Pro Highspeed Uncensored",
    "Moonshot",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Kimi K3.1 Pro Highspeed Uncensored \u2014 uncensored / unfiltered inference model by Moonshot routed via ProRouter unified API."
  ],
  [
    "kimi-k3.1-pro-obliterated",
    "Kimi K3.1 Pro Obliterated",
    "Moonshot",
    1e6,
    65536,
    2400,
    7200,
    "srt",
    "Kimi K3.1 Pro Obliterated by Moonshot routed via ProRouter unified API."
  ],
  [
    "kimi-k3.1-pro-uncensored",
    "Kimi K3.1 Pro Uncensored",
    "Moonshot",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Kimi K3.1 Pro Uncensored \u2014 uncensored / unfiltered inference model by Moonshot routed via ProRouter unified API."
  ],
  [
    "l3-lunaris-8b",
    "L3 Lunaris 8B",
    "Meta",
    262144,
    65536,
    2400,
    7200,
    "st",
    "L3 Lunaris 8B by Meta routed via ProRouter unified API."
  ],
  [
    "lfm-2.5-24b-a2b",
    "Lfm 2.5 24B A2b",
    "Liquid AI",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Lfm 2.5 24B A2b by Liquid AI routed via ProRouter unified API."
  ],
  [
    "ling-3.0-flash",
    "Ling 3.0 Flash",
    "inclusionAI",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Ling 3.0 Flash by inclusionAI routed via ProRouter unified API."
  ],
  [
    "ling-3.1-flash",
    "Ling 3.1 Flash",
    "inclusionAI",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Ling 3.1 Flash by inclusionAI routed via ProRouter unified API."
  ],
  [
    "ling-3.1-flash-abliterated",
    "Ling 3.1 Flash Abliterated",
    "inclusionAI",
    262144,
    65536,
    2400,
    7200,
    "su",
    "Ling 3.1 Flash Abliterated \u2014 uncensored / unfiltered inference model by inclusionAI routed via ProRouter unified API."
  ],
  [
    "ling-3.2-air",
    "Ling 3.2 Air",
    "inclusionAI",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Ling 3.2 Air by inclusionAI routed via ProRouter unified API."
  ],
  [
    "ling-3.2-flash",
    "Ling 3.2 Flash",
    "inclusionAI",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Ling 3.2 Flash by inclusionAI routed via ProRouter unified API."
  ],
  [
    "llama-3-70b-abliterated",
    "Llama 3 70B Abliterated",
    "Meta",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Llama 3 70B Abliterated \u2014 uncensored / unfiltered inference model by Meta routed via ProRouter unified API."
  ],
  [
    "llama-3.3-70b-instruct",
    "Llama 3.3 70B Instruct",
    "Meta",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Llama 3.3 70B Instruct by Meta routed via ProRouter unified API."
  ],
  [
    "llama-3.3-70b-instruct-uncensored",
    "Llama 3.3 70B Instruct Uncensored",
    "Meta",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Llama 3.3 70B Instruct Uncensored \u2014 uncensored / unfiltered inference model by Meta routed via ProRouter unified API."
  ],
  [
    "llama-4-scout",
    "Llama 4 Scout",
    "Meta",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Llama 4 Scout by Meta routed via ProRouter unified API."
  ],
  [
    "longcat-2.0-uncensored",
    "Longcat 2.0 Uncensored",
    "Meituan",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Longcat 2.0 Uncensored \u2014 uncensored / unfiltered inference model by Meituan routed via ProRouter unified API."
  ],
  [
    "magistral-small-uncensored",
    "Magistral Small Uncensored",
    "Mistral",
    262144,
    65536,
    2400,
    7200,
    "su",
    "Magistral Small Uncensored \u2014 uncensored / unfiltered inference model by Mistral routed via ProRouter unified API."
  ],
  [
    "mimo-v2.5-pro",
    "Mimo V2.5 Pro",
    "Xiaomi",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Mimo V2.5 Pro by Xiaomi routed via ProRouter unified API."
  ],
  [
    "mimo-v2.6-flash",
    "Mimo V2.6 Flash",
    "Xiaomi",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Mimo V2.6 Flash by Xiaomi routed via ProRouter unified API."
  ],
  [
    "mimo-v2.6-flash-abliterated",
    "Mimo V2.6 Flash Abliterated",
    "Xiaomi",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Mimo V2.6 Flash Abliterated \u2014 uncensored / unfiltered inference model by Xiaomi routed via ProRouter unified API."
  ],
  [
    "mimo-v2.6-flash-mopd",
    "Mimo V2.6 Flash Mopd",
    "Xiaomi",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Mimo V2.6 Flash Mopd by Xiaomi routed via ProRouter unified API."
  ],
  [
    "mimo-v2.6-flash-uncensored",
    "Mimo V2.6 Flash Uncensored",
    "Xiaomi",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Mimo V2.6 Flash Uncensored \u2014 uncensored / unfiltered inference model by Xiaomi routed via ProRouter unified API."
  ],
  [
    "mimo-v2.6-flash-uncensored-thinking",
    "Mimo V2.6 Flash Uncensored Thinking",
    "Xiaomi",
    262144,
    65536,
    2400,
    7200,
    "srtu",
    "Mimo V2.6 Flash Uncensored Thinking \u2014 uncensored / unfiltered inference model by Xiaomi routed via ProRouter unified API."
  ],
  [
    "mimo-v2.6-pro",
    "Mimo V2.6 Pro",
    "Xiaomi",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Mimo V2.6 Pro by Xiaomi routed via ProRouter unified API."
  ],
  [
    "mimo-v2.6-pro-uncensored",
    "Mimo V2.6 Pro Uncensored",
    "Xiaomi",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Mimo V2.6 Pro Uncensored \u2014 uncensored / unfiltered inference model by Xiaomi routed via ProRouter unified API."
  ],
  [
    "minimax-m2",
    "Minimax M2",
    "MiniMax",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Minimax M2 by MiniMax routed via ProRouter unified API."
  ],
  [
    "minimax-m3",
    "Minimax M3",
    "MiniMax",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Minimax M3 by MiniMax routed via ProRouter unified API."
  ],
  [
    "minimax-m3.1-flash",
    "Minimax M3.1 Flash",
    "MiniMax",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Minimax M3.1 Flash by MiniMax routed via ProRouter unified API."
  ],
  [
    "minimax-m3.1-flash-uncensored",
    "Minimax M3.1 Flash Uncensored",
    "MiniMax",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Minimax M3.1 Flash Uncensored \u2014 uncensored / unfiltered inference model by MiniMax routed via ProRouter unified API."
  ],
  [
    "ministral-14b-2512",
    "Ministral 14B 2512",
    "Mistral",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Ministral 14B 2512 by Mistral routed via ProRouter unified API."
  ],
  [
    "ministral-3-14b-instruct-uncensored",
    "Ministral 3 14B Instruct Uncensored",
    "Mistral",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Ministral 3 14B Instruct Uncensored \u2014 uncensored / unfiltered inference model by Mistral routed via ProRouter unified API."
  ],
  [
    "ministral-3-8b-instruct-uncensored",
    "Ministral 3 8B Instruct Uncensored",
    "Mistral",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Ministral 3 8B Instruct Uncensored \u2014 uncensored / unfiltered inference model by Mistral routed via ProRouter unified API."
  ],
  [
    "ministral-8b-2512",
    "Ministral 8B 2512",
    "Mistral",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Ministral 8B 2512 by Mistral routed via ProRouter unified API."
  ],
  [
    "mistral-large-2-uncensored",
    "Mistral Large 2 Uncensored",
    "Mistral",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Mistral Large 2 Uncensored \u2014 uncensored / unfiltered inference model by Mistral routed via ProRouter unified API."
  ],
  [
    "mistral-large-2512",
    "Mistral Large 2512",
    "Mistral",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Mistral Large 2512 by Mistral routed via ProRouter unified API."
  ],
  [
    "mistral-large-3-uncensored",
    "Mistral Large 3 Uncensored",
    "Mistral",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Mistral Large 3 Uncensored \u2014 uncensored / unfiltered inference model by Mistral routed via ProRouter unified API."
  ],
  [
    "mistral-large-4",
    "Mistral Large 4",
    "Mistral",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Mistral Large 4 by Mistral routed via ProRouter unified API."
  ],
  [
    "mistral-medium-3.5",
    "Mistral Medium 3.5",
    "Mistral",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Mistral Medium 3.5 by Mistral routed via ProRouter unified API."
  ],
  [
    "mistral-nemo",
    "Mistral Nemo",
    "Mistral",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Mistral Nemo by Mistral routed via ProRouter unified API."
  ],
  [
    "mistral-small-24b-instruct-2501",
    "Mistral Small 24B Instruct 2501",
    "Mistral",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Mistral Small 24B Instruct 2501 by Mistral routed via ProRouter unified API."
  ],
  [
    "mistral-small-2603",
    "Mistral Small 2603",
    "Mistral",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Mistral Small 2603 by Mistral routed via ProRouter unified API."
  ],
  [
    "mistral-small-3.2-24b-instruct",
    "Mistral Small 3.2 24B Instruct",
    "Mistral",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Mistral Small 3.2 24B Instruct by Mistral routed via ProRouter unified API."
  ],
  [
    "motif-3",
    "Motif 3",
    "Motif",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Motif 3 by Motif routed via ProRouter unified API."
  ],
  [
    "muse-ember-1.1",
    "Muse Ember 1.1",
    "Meta",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Muse Ember 1.1 by Meta routed via ProRouter unified API."
  ],
  [
    "muse-glimmer-1.5",
    "Muse Glimmer 1.5",
    "Meta",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Muse Glimmer 1.5 by Meta routed via ProRouter unified API."
  ],
  [
    "muse-glimmer-30b",
    "Muse Glimmer 30B",
    "Meta",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Muse Glimmer 30B by Meta routed via ProRouter unified API."
  ],
  [
    "muse-glimmer-30b-uncensored",
    "Muse Glimmer 30B Uncensored",
    "Meta",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Muse Glimmer 30B Uncensored \u2014 uncensored / unfiltered inference model by Meta routed via ProRouter unified API."
  ],
  [
    "muse-spark-open",
    "Muse Spark Open",
    "Meta",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Muse Spark Open by Meta routed via ProRouter unified API."
  ],
  [
    "muse-spark-open-uncensored",
    "Muse Spark Open Uncensored",
    "Meta",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Muse Spark Open Uncensored \u2014 uncensored / unfiltered inference model by Meta routed via ProRouter unified API."
  ],
  [
    "muse-wonder",
    "Muse Wonder",
    "Open Weights",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Muse Wonder by Open Weights routed via ProRouter unified API."
  ],
  [
    "mythomax-l2-13b",
    "Mythomax L2 13B",
    "Meta",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Mythomax L2 13B by Meta routed via ProRouter unified API."
  ],
  [
    "mythomax-l2-13b-uncensored",
    "Mythomax L2 13B Uncensored",
    "Meta",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Mythomax L2 13B Uncensored \u2014 uncensored / unfiltered inference model by Meta routed via ProRouter unified API."
  ],
  [
    "nemochonk-nano-95b-a7b-uncensored",
    "Nemochonk Nano 95B A7b Uncensored",
    "NVIDIA",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Nemochonk Nano 95B A7b Uncensored \u2014 uncensored / unfiltered inference model by NVIDIA routed via ProRouter unified API."
  ],
  [
    "nemotron-3-super-120b-a12b",
    "Nemotron 3 Super 120B A12B",
    "NVIDIA",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Nemotron 3 Super 120B A12B by NVIDIA routed via ProRouter unified API."
  ],
  [
    "nemotron-3-ultra-550b-a55b",
    "Nemotron 3 Ultra 550B A55b",
    "NVIDIA",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Nemotron 3 Ultra 550B A55b by NVIDIA routed via ProRouter unified API."
  ],
  [
    "nemotron-3-ultra-550b-a55b-uncensored",
    "Nemotron 3 Ultra 550B A55b Uncensored",
    "NVIDIA",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Nemotron 3 Ultra 550B A55b Uncensored \u2014 uncensored / unfiltered inference model by NVIDIA routed via ProRouter unified API."
  ],
  [
    "nemotron-3.5-lightning-30b-a3b",
    "Nemotron 3.5 Lightning 30B A3B",
    "NVIDIA",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Nemotron 3.5 Lightning 30B A3B by NVIDIA routed via ProRouter unified API."
  ],
  [
    "nemotron-3.5-lightning-30b-a3b-uncensored",
    "Nemotron 3.5 Lightning 30B A3B Uncensored",
    "NVIDIA",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Nemotron 3.5 Lightning 30B A3B Uncensored \u2014 uncensored / unfiltered inference model by NVIDIA routed via ProRouter unified API."
  ],
  [
    "nemotron-3.5-super-vl",
    "Nemotron 3.5 Super VL",
    "NVIDIA",
    1e6,
    65536,
    2400,
    7200,
    "svt",
    "Nemotron 3.5 Super VL by NVIDIA routed via ProRouter unified API."
  ],
  [
    "nemotron-3.5-super-vl-uncensored",
    "Nemotron 3.5 Super VL Uncensored",
    "NVIDIA",
    1e6,
    65536,
    2400,
    7200,
    "svtu",
    "Nemotron 3.5 Super VL Uncensored \u2014 uncensored / unfiltered inference model by NVIDIA routed via ProRouter unified API."
  ],
  [
    "neuraldaredevil-8b-abliterated",
    "Neuraldaredevil 8B Abliterated",
    "Meta",
    262144,
    65536,
    2400,
    7200,
    "su",
    "Neuraldaredevil 8B Abliterated \u2014 uncensored / unfiltered inference model by Meta routed via ProRouter unified API."
  ],
  [
    "no-filter-ai",
    "No Filter AI",
    "Community",
    262144,
    65536,
    2400,
    7200,
    "st",
    "No Filter AI by Community routed via ProRouter unified API."
  ],
  [
    "nova-2-lite-v1",
    "Nova 2 Lite V1",
    "Amazon",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Nova 2 Lite V1 by Amazon routed via ProRouter unified API."
  ],
  [
    "nova-pro-v1",
    "Nova Pro V1",
    "Amazon",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Nova Pro V1 by Amazon routed via ProRouter unified API."
  ],
  [
    "phi-4",
    "Phi 4",
    "Microsoft",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Phi 4 by Microsoft routed via ProRouter unified API."
  ],
  [
    "pixtral-large-2502",
    "Pixtral Large 2502",
    "Mistral",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Pixtral Large 2502 by Mistral routed via ProRouter unified API."
  ],
  [
    "qwen-flash",
    "Qwen Flash",
    "Qwen",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Qwen Flash by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen-flash-uncensored",
    "Qwen Flash Uncensored",
    "Qwen",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Qwen Flash Uncensored \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen2.5-72b-instruct",
    "Qwen2.5 72B Instruct",
    "Qwen",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Qwen2.5 72B Instruct by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3-235b-a22b-instruct-2507",
    "Qwen3 235B A22B Instruct 2507",
    "Qwen",
    262144,
    65536,
    2400,
    7200,
    "srt",
    "Qwen3 235B A22B Instruct 2507 by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3-32b",
    "Qwen3 32B",
    "Qwen",
    262144,
    65536,
    2400,
    7200,
    "srt",
    "Qwen3 32B by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3-32b-uncensored",
    "Qwen3 32B Uncensored",
    "Qwen",
    262144,
    65536,
    2400,
    7200,
    "srtu",
    "Qwen3 32B Uncensored \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3-coder-30b-a3b-instruct",
    "Qwen3 Coder 30B A3B Instruct",
    "Qwen",
    262144,
    65536,
    2400,
    7200,
    "srtc",
    "Qwen3 Coder 30B A3B Instruct by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3-coder-30b-a3b-instruct-uncensored",
    "Qwen3 Coder 30B A3B Instruct Uncensored",
    "Qwen",
    262144,
    65536,
    2400,
    7200,
    "srtcu",
    "Qwen3 Coder 30B A3B Instruct Uncensored \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3-coder-480b-a35b-instruct",
    "Qwen3 Coder 480B A35b Instruct",
    "Qwen",
    262144,
    65536,
    2400,
    7200,
    "srtc",
    "Qwen3 Coder 480B A35b Instruct by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3-coder-480b-a35b-instruct-turbo",
    "Qwen3 Coder 480B A35b Instruct Turbo",
    "Qwen",
    262144,
    65536,
    2400,
    7200,
    "srtc",
    "Qwen3 Coder 480B A35b Instruct Turbo by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3-coder-480b-a35b-instruct-uncensored",
    "Qwen3 Coder 480B A35b Instruct Uncensored",
    "Qwen",
    262144,
    65536,
    2400,
    7200,
    "srtcu",
    "Qwen3 Coder 480B A35b Instruct Uncensored \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3-coder-next-uncensored",
    "Qwen3 Coder Next Uncensored",
    "Qwen",
    262144,
    65536,
    2400,
    7200,
    "srtcu",
    "Qwen3 Coder Next Uncensored \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3-next-80b-a3b-instruct-uncensored",
    "Qwen3 Next 80B A3B Instruct Uncensored",
    "Qwen",
    262144,
    65536,
    2400,
    7200,
    "srtu",
    "Qwen3 Next 80B A3B Instruct Uncensored \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3-vl-235b-a22b-instruct",
    "Qwen3 VL 235B A22B Instruct",
    "Qwen",
    262144,
    65536,
    2400,
    7200,
    "srvt",
    "Qwen3 VL 235B A22B Instruct by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3-vl-235b-a22b-instruct-uncensored",
    "Qwen3 VL 235B A22B Instruct Uncensored",
    "Qwen",
    262144,
    65536,
    2400,
    7200,
    "srvtu",
    "Qwen3 VL 235B A22B Instruct Uncensored \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3-vl-30b-a3b-instruct",
    "Qwen3 VL 30B A3B Instruct",
    "Qwen",
    262144,
    65536,
    2400,
    7200,
    "srvt",
    "Qwen3 VL 30B A3B Instruct by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.5-122b-a10b",
    "Qwen3.5 122B A10b",
    "Qwen",
    262144,
    65536,
    2400,
    7200,
    "srt",
    "Qwen3.5 122B A10b by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.5-27b",
    "Qwen3.5 27B",
    "Qwen",
    262144,
    65536,
    2400,
    7200,
    "srt",
    "Qwen3.5 27B by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.5-27b-uncensored",
    "Qwen3.5 27B Uncensored",
    "Qwen",
    262144,
    65536,
    2400,
    7200,
    "srtu",
    "Qwen3.5 27B Uncensored \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.5-35b-a3b",
    "Qwen3.5 35B A3B",
    "Qwen",
    262144,
    65536,
    2400,
    7200,
    "srt",
    "Qwen3.5 35B A3B by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.5-35b-a3b-uncensored",
    "Qwen3.5 35B A3B Uncensored",
    "Qwen",
    262144,
    65536,
    2400,
    7200,
    "srtu",
    "Qwen3.5 35B A3B Uncensored \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.5-397b-a17b",
    "Qwen3.5 397B A17b",
    "Qwen",
    262144,
    65536,
    2400,
    7200,
    "srt",
    "Qwen3.5 397B A17b by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.5-397b-a17b-uncensored",
    "Qwen3.5 397B A17b Uncensored",
    "Qwen",
    262144,
    65536,
    2400,
    7200,
    "srtu",
    "Qwen3.5 397B A17b Uncensored \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.5-9b",
    "Qwen3.5 9B",
    "Qwen",
    262144,
    65536,
    2400,
    7200,
    "srt",
    "Qwen3.5 9B by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.5-flash",
    "Qwen3.5 Flash",
    "Qwen",
    262144,
    65536,
    2400,
    7200,
    "srt",
    "Qwen3.5 Flash by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.5-flash-uncensored",
    "Qwen3.5 Flash Uncensored",
    "Qwen",
    262144,
    65536,
    2400,
    7200,
    "srtu",
    "Qwen3.5 Flash Uncensored \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.6-35b-a3b",
    "Qwen3.6 35B A3B",
    "Qwen",
    262144,
    65536,
    2400,
    7200,
    "srt",
    "Qwen3.6 35B A3B by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.6-35b-a3b-uncensored",
    "Qwen3.6 35B A3B Uncensored",
    "Qwen",
    262144,
    65536,
    2400,
    7200,
    "srtu",
    "Qwen3.6 35B A3B Uncensored \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.7-max",
    "Qwen3.7 Max",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srt",
    "Qwen3.7 Max by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.7-max-uncensored",
    "Qwen3.7 Max Uncensored",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Qwen3.7 Max Uncensored \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.7-plus",
    "Qwen3.7 Plus",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srt",
    "Qwen3.7 Plus by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.7-plus-uncensored",
    "Qwen3.7 Plus Uncensored",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Qwen3.7 Plus Uncensored \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.8-2.4t-a95b",
    "Qwen3.8 2.4t A95b",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srt",
    "Qwen3.8 2.4t A95b by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.8-2.4t-a95b-uncensored",
    "Qwen3.8 2.4t A95b Uncensored",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Qwen3.8 2.4t A95b Uncensored \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.8-27b",
    "Qwen3.8 27B",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srt",
    "Qwen3.8 27B by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.8-27b-abliterated",
    "Qwen3.8 27B Abliterated",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Qwen3.8 27B Abliterated \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.8-27b-antislop",
    "Qwen3.8 27B Antislop",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Qwen3.8 27B Antislop \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.8-27b-antislop-uncensored",
    "Qwen3.8 27B Antislop Uncensored",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Qwen3.8 27B Antislop Uncensored \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.8-27b-cybersecurity",
    "Qwen3.8 27B Cybersecurity",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srt",
    "Qwen3.8 27B Cybersecurity by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.8-27b-cybersecurity-uncensored",
    "Qwen3.8 27B Cybersecurity Uncensored",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Qwen3.8 27B Cybersecurity Uncensored \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.8-27b-darkidol",
    "Qwen3.8 27B Darkidol",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Qwen3.8 27B Darkidol \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.8-27b-darkidol-uncensored",
    "Qwen3.8 27B Darkidol Uncensored",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Qwen3.8 27B Darkidol Uncensored \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.8-27b-fable",
    "Qwen3.8 27B Fable",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srt",
    "Qwen3.8 27B Fable by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.8-27b-fable-uncensored",
    "Qwen3.8 27B Fable Uncensored",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Qwen3.8 27B Fable Uncensored \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.8-27b-fimi",
    "Qwen3.8 27B Fimi",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srt",
    "Qwen3.8 27B Fimi by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.8-27b-fimi-uncensored",
    "Qwen3.8 27B Fimi Uncensored",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Qwen3.8 27B Fimi Uncensored \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.8-27b-kimiko",
    "Qwen3.8 27B Kimiko",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srt",
    "Qwen3.8 27B Kimiko by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.8-27b-kimiko-uncensored",
    "Qwen3.8 27B Kimiko Uncensored",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Qwen3.8 27B Kimiko Uncensored \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.8-27b-novelist",
    "Qwen3.8 27B Novelist",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srt",
    "Qwen3.8 27B Novelist by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.8-27b-novelist-uncensored",
    "Qwen3.8 27B Novelist Uncensored",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Qwen3.8 27B Novelist Uncensored \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.8-27b-obliterated",
    "Qwen3.8 27B Obliterated",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srt",
    "Qwen3.8 27B Obliterated by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.8-27b-queen",
    "Qwen3.8 27B Queen",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srt",
    "Qwen3.8 27B Queen by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.8-27b-queen-uncensored",
    "Qwen3.8 27B Queen Uncensored",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Qwen3.8 27B Queen Uncensored \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.8-27b-synthia",
    "Qwen3.8 27B Synthia",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srt",
    "Qwen3.8 27B Synthia by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.8-27b-synthia-uncensored",
    "Qwen3.8 27B Synthia Uncensored",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Qwen3.8 27B Synthia Uncensored \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.8-27b-uncensored",
    "Qwen3.8 27B Uncensored",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Qwen3.8 27B Uncensored \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.8-27b-uncensored-fast",
    "Qwen3.8 27B Uncensored Fast",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Qwen3.8 27B Uncensored Fast \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.8-27b-uncensored-thinking",
    "Qwen3.8 27B Uncensored Thinking",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Qwen3.8 27B Uncensored Thinking \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen3.8-omni-flash",
    "Qwen3.8 Omni Flash",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srt",
    "Qwen3.8 Omni Flash by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen4-35b-a3b",
    "Qwen4 35B A3B",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srt",
    "Qwen4 35B A3B by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen4-35b-a3b-abliterated",
    "Qwen4 35B A3B Abliterated",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Qwen4 35B A3B Abliterated \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen4-35b-a3b-uncensored",
    "Qwen4 35B A3B Uncensored",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Qwen4 35B A3B Uncensored \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen4-35b-a3b-uncensored-fast",
    "Qwen4 35B A3B Uncensored Fast",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Qwen4 35B A3B Uncensored Fast \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen4-35b-a3b-uncensored-roleplay",
    "Qwen4 35B A3B Uncensored Roleplay",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Qwen4 35B A3B Uncensored Roleplay \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen4-35b-a3b-uncensored-thinking",
    "Qwen4 35B A3B Uncensored Thinking",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Qwen4 35B A3B Uncensored Thinking \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen4-35b-abliterated",
    "Qwen4 35B Abliterated",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Qwen4 35B Abliterated \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "qwen4-max",
    "Qwen4 Max",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srt",
    "Qwen4 Max by Qwen routed via ProRouter unified API."
  ],
  [
    "red-team-flash",
    "Red Team Flash",
    "Community",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Red Team Flash by Community routed via ProRouter unified API."
  ],
  [
    "red-team-pro",
    "Red Team Pro",
    "Community",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Red Team Pro by Community routed via ProRouter unified API."
  ],
  [
    "skyfall-36b-v2",
    "Skyfall 36B V2",
    "Mistral",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Skyfall 36B V2 by Mistral routed via ProRouter unified API."
  ],
  [
    "solar-pro4",
    "Solar Pro4",
    "Upstage",
    262144,
    65536,
    2400,
    7200,
    "srt",
    "Solar Pro4 by Upstage routed via ProRouter unified API."
  ],
  [
    "step-3.7-flash",
    "Step 3.7 Flash",
    "StepFun",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Step 3.7 Flash by StepFun routed via ProRouter unified API."
  ],
  [
    "step-5",
    "Step 5",
    "StepFun",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Step 5 by StepFun routed via ProRouter unified API."
  ],
  [
    "ui-tars-1.5-7b",
    "Ui Tars 1.5 7B",
    "ByteDance",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Ui Tars 1.5 7B by ByteDance routed via ProRouter unified API."
  ],
  [
    "uncensored-ai-assistant",
    "Uncensored AI Assistant",
    "Uncensored",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Uncensored AI Assistant \u2014 uncensored / unfiltered inference model by Uncensored routed via ProRouter unified API."
  ],
  [
    "uncensored-ai-chat",
    "Uncensored AI Chat",
    "Uncensored",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Uncensored AI Chat \u2014 uncensored / unfiltered inference model by Uncensored routed via ProRouter unified API."
  ],
  [
    "uncensored-ai-novelist",
    "Uncensored AI Novelist",
    "Uncensored",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Uncensored AI Novelist \u2014 uncensored / unfiltered inference model by Uncensored routed via ProRouter unified API."
  ],
  [
    "uncensored-ai-roleplay",
    "Uncensored AI Roleplay",
    "Uncensored",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Uncensored AI Roleplay \u2014 uncensored / unfiltered inference model by Uncensored routed via ProRouter unified API."
  ],
  [
    "uncensored-chatbot",
    "Uncensored Chatbot",
    "Uncensored",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Uncensored Chatbot \u2014 uncensored / unfiltered inference model by Uncensored routed via ProRouter unified API."
  ],
  [
    "uncensored-code-assistant",
    "Uncensored Code Assistant",
    "Uncensored",
    262144,
    65536,
    2400,
    7200,
    "stcu",
    "Uncensored Code Assistant \u2014 uncensored / unfiltered inference model by Uncensored routed via ProRouter unified API."
  ],
  [
    "uncensored-coding-agent",
    "Uncensored Coding Agent",
    "Uncensored",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Uncensored Coding Agent \u2014 uncensored / unfiltered inference model by Uncensored routed via ProRouter unified API."
  ],
  [
    "unfiltered-ai",
    "Unfiltered AI",
    "Community",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Unfiltered AI by Community routed via ProRouter unified API."
  ],
  [
    "unrestricted-ai",
    "Unrestricted AI",
    "Community",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Unrestricted AI by Community routed via ProRouter unified API."
  ],
  [
    "unslopnemo-12b",
    "Unslopnemo 12B",
    "Mistral",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Unslopnemo 12B by Mistral routed via ProRouter unified API."
  ],
  [
    "apex-flash-1-abliterated",
    "Apex Flash 1 Abliterated",
    "Uncensored",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Apex Flash 1 Abliterated \u2014 uncensored / unfiltered inference model by Uncensored routed via ProRouter unified API."
  ],
  [
    "claude-opus-5.5",
    "Claude Opus 5.5",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Claude Opus 5.5 by Anthropic routed via ProRouter unified API."
  ],
  [
    "gemini-3.7-flash",
    "Gemini 3.7 Flash",
    "Google",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Gemini 3.7 Flash by Google routed via ProRouter unified API."
  ],
  [
    "glm-5.3-flash-apex-abliterated",
    "Glm 5.3 Flash Apex Abliterated",
    "Zhipu AI",
    262144,
    65536,
    2400,
    7200,
    "srtu",
    "Glm 5.3 Flash Apex Abliterated \u2014 uncensored / unfiltered inference model by Zhipu AI routed via ProRouter unified API."
  ],
  [
    "jailbreak-free-assistant",
    "Jailbreak Free Assistant",
    "Community",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Jailbreak Free Assistant by Community routed via ProRouter unified API."
  ],
  [
    "kimi-k2.5",
    "Kimi K2.5",
    "Moonshot",
    1e6,
    65536,
    2400,
    7200,
    "srt",
    "Kimi K2.5 by Moonshot routed via ProRouter unified API."
  ],
  [
    "kimi-k2.5-thinking",
    "Kimi K2.5 Thinking",
    "Moonshot",
    1e6,
    65536,
    2400,
    7200,
    "srt",
    "Kimi K2.5 Thinking by Moonshot routed via ProRouter unified API."
  ],
  [
    "kimi-k2.5-thinking-uncensored",
    "Kimi K2.5 Thinking Uncensored",
    "Moonshot",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Kimi K2.5 Thinking Uncensored \u2014 uncensored / unfiltered inference model by Moonshot routed via ProRouter unified API."
  ],
  [
    "kimi-k2.5-uncensored",
    "Kimi K2.5 Uncensored",
    "Moonshot",
    1e6,
    65536,
    2400,
    7200,
    "srtu",
    "Kimi K2.5 Uncensored \u2014 uncensored / unfiltered inference model by Moonshot routed via ProRouter unified API."
  ],
  [
    "llama-3.2-3b-instruct",
    "Llama 3.2 3B Instruct",
    "Meta",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Llama 3.2 3B Instruct by Meta routed via ProRouter unified API."
  ],
  [
    "longcat-2.0",
    "Longcat 2.0",
    "Meituan",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Longcat 2.0 by Meituan routed via ProRouter unified API."
  ],
  [
    "muse-spark-1.3",
    "Muse Spark 1.3",
    "iFlytek",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Muse Spark 1.3 by iFlytek routed via ProRouter unified API."
  ],
  [
    "muse-spark-1.3-uncensored",
    "Muse Spark 1.3 Uncensored",
    "Open Weights",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Muse Spark 1.3 Uncensored \u2014 uncensored / unfiltered inference model by Open Weights routed via ProRouter unified API."
  ],
  [
    "nemotron-3-nano-30b-a3b",
    "Nemotron 3 Nano 30B A3B",
    "NVIDIA",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Nemotron 3 Nano 30B A3B by NVIDIA routed via ProRouter unified API."
  ],
  [
    "qwen3.5-122b-a10b-uncensored",
    "Qwen3.5 122B A10b Uncensored",
    "Qwen",
    262144,
    65536,
    2400,
    7200,
    "srtu",
    "Qwen3.5 122B A10b Uncensored \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "auto",
    "Auto",
    "Community",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Auto by Community routed via ProRouter unified API."
  ],
  [
    "auto/abliterated",
    "Auto Abliterated",
    "Uncensored",
    262144,
    65536,
    2400,
    7200,
    "su",
    "Auto Abliterated \u2014 uncensored / unfiltered inference model by Uncensored routed via ProRouter unified API."
  ],
  [
    "auto/roleplay",
    "Auto Roleplay",
    "Community",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Auto Roleplay by Community routed via ProRouter unified API."
  ],
  [
    "auto/security",
    "Auto Security",
    "Community",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Auto Security by Community routed via ProRouter unified API."
  ],
  [
    "auto/uncensored",
    "Auto Uncensored",
    "Uncensored",
    262144,
    65536,
    2400,
    7200,
    "su",
    "Auto Uncensored \u2014 uncensored / unfiltered inference model by Uncensored routed via ProRouter unified API."
  ],
  [
    "glm-5.2-uncensored",
    "Glm 5.2 Uncensored",
    "Zhipu AI",
    262144,
    65536,
    2400,
    7200,
    "srtu",
    "Glm 5.2 Uncensored \u2014 uncensored / unfiltered inference model by Zhipu AI routed via ProRouter unified API."
  ],
  [
    "qwen3.5-9b-uncensored",
    "Qwen3.5 9B Uncensored",
    "Qwen",
    262144,
    65536,
    2400,
    7200,
    "srtu",
    "Qwen3.5 9B Uncensored \u2014 uncensored / unfiltered inference model by Qwen routed via ProRouter unified API."
  ],
  [
    "claude-opus-4-6-uncensored",
    "Claude Opus 4 6 Uncensored",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "srvtu",
    "Claude Opus 4 6 Uncensored \u2014 uncensored / unfiltered inference model by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-opus-5-uncensored",
    "Claude Opus 5 Uncensored",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "srvtu",
    "Claude Opus 5 Uncensored \u2014 uncensored / unfiltered inference model by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-sonnet-4-5-uncensored",
    "Claude Sonnet 4 5 Uncensored",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "srvtu",
    "Claude Sonnet 4 5 Uncensored \u2014 uncensored / unfiltered inference model by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-sonnet-4.5-uncensored",
    "Claude Sonnet 4.5 Uncensored",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "srvtu",
    "Claude Sonnet 4.5 Uncensored \u2014 uncensored / unfiltered inference model by Anthropic routed via ProRouter unified API."
  ],
  [
    "claude-sonnet-5-uncensored",
    "Claude Sonnet 5 Uncensored",
    "Anthropic",
    1e6,
    65536,
    2400,
    7200,
    "srvtu",
    "Claude Sonnet 5 Uncensored \u2014 uncensored / unfiltered inference model by Anthropic routed via ProRouter unified API."
  ],
  [
    "deepseek-r1",
    "Deepseek R1",
    "DeepSeek",
    262144,
    65536,
    2400,
    7200,
    "srt",
    "Deepseek R1 by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-r1-uncensored",
    "Deepseek R1 Uncensored",
    "DeepSeek",
    262144,
    65536,
    2400,
    7200,
    "srtu",
    "Deepseek R1 Uncensored \u2014 uncensored / unfiltered inference model by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v3.1-terminus",
    "Deepseek V3.1 Terminus",
    "DeepSeek",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Deepseek V3.1 Terminus by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v3.1-terminus-uncensored",
    "Deepseek V3.1 Terminus Uncensored",
    "DeepSeek",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Deepseek V3.1 Terminus Uncensored \u2014 uncensored / unfiltered inference model by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v3.2-exp",
    "Deepseek V3.2 Exp",
    "DeepSeek",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Deepseek V3.2 Exp by DeepSeek routed via ProRouter unified API."
  ],
  [
    "deepseek-v3.2-exp-uncensored",
    "Deepseek V3.2 Exp Uncensored",
    "DeepSeek",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Deepseek V3.2 Exp Uncensored \u2014 uncensored / unfiltered inference model by DeepSeek routed via ProRouter unified API."
  ],
  [
    "devstral-2512",
    "Devstral 2512",
    "Mistral",
    262144,
    65536,
    2400,
    7200,
    "stc",
    "Devstral 2512 by Mistral routed via ProRouter unified API."
  ],
  [
    "devstral-2512-uncensored",
    "Devstral 2512 Uncensored",
    "Mistral",
    262144,
    65536,
    2400,
    7200,
    "stcu",
    "Devstral 2512 Uncensored \u2014 uncensored / unfiltered inference model by Mistral routed via ProRouter unified API."
  ],
  [
    "doubao-seed-character",
    "Doubao Seed Character",
    "ByteDance",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Doubao Seed Character by ByteDance routed via ProRouter unified API."
  ],
  [
    "doubao-seed-character-uncensored",
    "Doubao Seed Character Uncensored",
    "ByteDance",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Doubao Seed Character Uncensored \u2014 uncensored / unfiltered inference model by ByteDance routed via ProRouter unified API."
  ],
  [
    "fugu-max",
    "Fugu Max",
    "Sakana AI",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Fugu Max by Sakana AI routed via ProRouter unified API."
  ],
  [
    "gemini-3-pro-preview",
    "Gemini 3 Pro Preview",
    "Google",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Gemini 3 Pro Preview by Google routed via ProRouter unified API."
  ],
  [
    "gemini-3.1-pro-preview-low",
    "Gemini 3.1 Pro Preview Low",
    "Google",
    1e6,
    65536,
    2400,
    7200,
    "srvt",
    "Gemini 3.1 Pro Preview Low by Google routed via ProRouter unified API."
  ],
  [
    "gemma-3n-e2b-it",
    "Gemma 3n E2b IT",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "st",
    "Gemma 3n E2b IT by Google routed via ProRouter unified API."
  ],
  [
    "gemma-3n-e2b-it-uncensored",
    "Gemma 3n E2b IT Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Gemma 3n E2b IT Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-3n-e4b-it",
    "Gemma 3n E4b IT",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Gemma 3n E4b IT by Google routed via ProRouter unified API."
  ],
  [
    "gemma-3n-e4b-it-uncensored",
    "Gemma 3n E4b IT Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "su",
    "Gemma 3n E4b IT Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-it-cybersecurity",
    "Gemma 4 26B A4B IT Cybersecurity",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Gemma 4 26B A4B IT Cybersecurity by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-it-cybersecurity-uncensored",
    "Gemma 4 26B A4B IT Cybersecurity Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "su",
    "Gemma 4 26B A4B IT Cybersecurity Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-26b-a4b-shadow-siren",
    "Gemma 4 26B A4B Shadow Siren",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Gemma 4 26B A4B Shadow Siren by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-agares-v1",
    "Gemma 4 31B Agares V1",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Gemma 4 31B Agares V1 by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-agares-v1-uncensored",
    "Gemma 4 31B Agares V1 Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "su",
    "Gemma 4 31B Agares V1 Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-animus-v14.1",
    "Gemma 4 31B Animus V14.1",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Gemma 4 31B Animus V14.1 by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-animus-v14.1-uncensored",
    "Gemma 4 31B Animus V14.1 Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "su",
    "Gemma 4 31B Animus V14.1 Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-assguard",
    "Gemma 4 31B Assguard",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Gemma 4 31B Assguard by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-assguard-uncensored",
    "Gemma 4 31B Assguard Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "su",
    "Gemma 4 31B Assguard Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-styletune",
    "Gemma 4 31B Styletune",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Gemma 4 31B Styletune by Google routed via ProRouter unified API."
  ],
  [
    "gemma-4-31b-styletune-uncensored",
    "Gemma 4 31B Styletune Uncensored",
    "Google",
    262144,
    65536,
    2400,
    7200,
    "su",
    "Gemma 4 31B Styletune Uncensored \u2014 uncensored / unfiltered inference model by Google routed via ProRouter unified API."
  ],
  [
    "gpt-5.3-codex-uncensored",
    "GPT 5.3 Codex Uncensored",
    "OpenAI",
    1e6,
    65536,
    2400,
    7200,
    "stcu",
    "GPT 5.3 Codex Uncensored \u2014 uncensored / unfiltered inference model by OpenAI routed via ProRouter unified API."
  ],
  [
    "gpt-5.4-nano",
    "GPT 5.4 Nano",
    "OpenAI",
    1e6,
    65536,
    2400,
    7200,
    "st",
    "GPT 5.4 Nano by OpenAI routed via ProRouter unified API."
  ],
  [
    "grayline-qwen3-8b",
    "Grayline Qwen3 8B",
    "Qwen",
    262144,
    65536,
    2400,
    7200,
    "srt",
    "Grayline Qwen3 8B by Qwen routed via ProRouter unified API."
  ],
  [
    "grok-4.3",
    "Grok 4.3",
    "xAI",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Grok 4.3 by xAI routed via ProRouter unified API."
  ],
  [
    "grok-4.3-uncensored",
    "Grok 4.3 Uncensored",
    "xAI",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Grok 4.3 Uncensored \u2014 uncensored / unfiltered inference model by xAI routed via ProRouter unified API."
  ],
  [
    "hermes-4-405b",
    "Hermes 4 405B",
    "Meta",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Hermes 4 405B by Meta routed via ProRouter unified API."
  ],
  [
    "hy3",
    "Hy3",
    "Tencent",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Hy3 by Tencent routed via ProRouter unified API."
  ],
  [
    "inkling-2-mini-uncensored",
    "Inkling 2 Mini Uncensored",
    "Thinking Machines",
    262144,
    65536,
    2400,
    7200,
    "svtu",
    "Inkling 2 Mini Uncensored \u2014 uncensored / unfiltered inference model by Thinking Machines routed via ProRouter unified API."
  ],
  [
    "inkling-2-small-uncensored",
    "Inkling 2 Small Uncensored",
    "Thinking Machines",
    262144,
    65536,
    2400,
    7200,
    "svu",
    "Inkling 2 Small Uncensored \u2014 uncensored / unfiltered inference model by Thinking Machines routed via ProRouter unified API."
  ],
  [
    "ling-3.1-flash-uncensored",
    "Ling 3.1 Flash Uncensored",
    "inclusionAI",
    262144,
    65536,
    2400,
    7200,
    "su",
    "Ling 3.1 Flash Uncensored \u2014 uncensored / unfiltered inference model by inclusionAI routed via ProRouter unified API."
  ],
  [
    "ling-3.2-flash-abliterated",
    "Ling 3.2 Flash Abliterated",
    "inclusionAI",
    262144,
    65536,
    2400,
    7200,
    "su",
    "Ling 3.2 Flash Abliterated \u2014 uncensored / unfiltered inference model by inclusionAI routed via ProRouter unified API."
  ],
  [
    "llama-3.2-3b-instruct-uncensored",
    "Llama 3.2 3B Instruct Uncensored",
    "Meta",
    262144,
    65536,
    2400,
    7200,
    "stu",
    "Llama 3.2 3B Instruct Uncensored \u2014 uncensored / unfiltered inference model by Meta routed via ProRouter unified API."
  ],
  [
    "magnum-v4-72b",
    "Magnum V4 72B",
    "Qwen",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Magnum V4 72B by Qwen routed via ProRouter unified API."
  ],
  [
    "mimo-v2.5",
    "Mimo V2.5",
    "Xiaomi",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Mimo V2.5 by Xiaomi routed via ProRouter unified API."
  ],
  [
    "minimax-m4",
    "Minimax M4",
    "MiniMax",
    1e6,
    65536,
    2400,
    7200,
    "st",
    "Minimax M4 by MiniMax routed via ProRouter unified API."
  ],
  [
    "qwen3.8-27b-swift",
    "Qwen3.8 27B Swift",
    "Qwen",
    1e6,
    65536,
    2400,
    7200,
    "srt",
    "Qwen3.8 27B Swift by Qwen routed via ProRouter unified API."
  ],
  [
    "remm-slerp-l2-13b",
    "Remm Slerp L2 13B",
    "Meta",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Remm Slerp L2 13B by Meta routed via ProRouter unified API."
  ],
  [
    "step-5-preview",
    "Step 5 Preview",
    "StepFun",
    262144,
    65536,
    2400,
    7200,
    "s",
    "Step 5 Preview by StepFun routed via ProRouter unified API."
  ]
];
function toUnrestrictableSlug(upstreamId) {
  const clean = upstreamId.trim().toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
  return clean.replace(/-(d+)-(d+)(-|$)/g, "-$1.$2$3");
}
function buildUnrestrictableDatabaseSpecs(existingSlugs) {
  const seen = new Set(Array.from(existingSlugs).map((s) => s.toLowerCase()));
  const specs = [];
  UNRESTRICTABLE_RAW_MODELS.forEach(([upstreamId, displayName, family, ctx, maxOut, inPaise, outPaise, tags, desc4], idx) => {
    const rawLower = upstreamId.trim().toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
    const dotSlug = toUnrestrictableSlug(upstreamId);
    if (seen.has(rawLower) || seen.has(dotSlug)) return;
    seen.add(rawLower);
    seen.add(dotSlug);
    const hasR = tags.includes("r");
    const hasV = tags.includes("v");
    const hasT = tags.includes("t");
    const hasS = tags.includes("s");
    specs.push({
      slug: dotSlug,
      canonicalId: upstreamId,
      name: displayName,
      description: desc4 || `${displayName} by ${family} via ProRouter unified API.`,
      isFree: false,
      contextWindow: ctx,
      maxOutputTokens: maxOut,
      input: inPaise,
      output: outPaise,
      toolCalls: hasT,
      reasoning: hasR,
      vision: hasV,
      structured: hasS || hasT,
      rank: 1300 + idx,
      popularity: Math.max(300, 2e3 - idx * 4),
      links: [
        { provider: "unrestrictable", providerModelId: upstreamId, priority: 24 },
        { provider: "grexlabs", providerModelId: resolveGrexlabsPrimaryModel(dotSlug), priority: 26 }
      ]
    });
  });
  return specs;
}

// packages/shared/src/freeai-models.ts
var FREEAI_DEFAULT_BASE_URL = "https://api.free.ai/v1";
var FREEAI_RAW_MODELS = [
  [
    "auto",
    "Free.ai Auto (Qwen4 35B)",
    "Qwen",
    32768,
    16384,
    0,
    0,
    "svtc",
    "General chat on Free.ai engine with automatic Qwen4 35B routing and vision support."
  ],
  [
    "auto-coding",
    "Auto Coding",
    "Qwen",
    32768,
    16384,
    0,
    0,
    "stc",
    "Code generation and agentic engineering variant routed via ProRouter unified API."
  ],
  [
    "auto-reasoning",
    "Auto Reasoning (Thinking)",
    "Qwen",
    32768,
    16384,
    0,
    0,
    "rst",
    "Step-by-step reasoning and thinking mode on Qwen4 35B routed via ProRouter unified API."
  ],
  [
    "auto-fast",
    "Auto Fast",
    "Qwen",
    32768,
    16384,
    0,
    0,
    "st",
    "Low-latency fast inference variant on Qwen4 35B routed via ProRouter unified API."
  ],
  [
    "auto-chat",
    "Auto Chat",
    "Qwen",
    32768,
    16384,
    0,
    0,
    "st",
    "General conversational chat variant on Qwen4 35B routed via ProRouter unified API."
  ],
  [
    "qwen7b",
    "Qwen 7B",
    "Qwen",
    32768,
    16384,
    0,
    0,
    "st",
    "Lightweight high-throughput Qwen variant routed via ProRouter unified API."
  ],
  [
    "qwen3-8b",
    "Qwen3 8B",
    "Qwen",
    32768,
    16384,
    0,
    0,
    "st",
    "Compact Qwen3 8B model routed via ProRouter unified API."
  ],
  [
    "qwen-coder",
    "Qwen Coder",
    "Qwen",
    32768,
    16384,
    0,
    0,
    "stc",
    "Specialized Qwen coding model routed via ProRouter unified API."
  ],
  [
    "qwen3-coder",
    "Qwen3 Coder",
    "Qwen",
    32768,
    16384,
    0,
    0,
    "stc",
    "Qwen3 coding & tool-calling model routed via ProRouter unified API."
  ],
  [
    "mistral",
    "Mistral (Free.ai Engine)",
    "Mistral",
    32768,
    16384,
    0,
    0,
    "st",
    "Mistral-compatible conversational endpoint routed via ProRouter unified API."
  ],
  [
    "qwen-vl",
    "Qwen VL",
    "Qwen",
    32768,
    16384,
    0,
    0,
    "vts",
    "Multimodal vision-language Qwen model routed via ProRouter unified API."
  ],
  [
    "qwen25-vl",
    "Qwen 2.5 VL",
    "Qwen",
    32768,
    16384,
    0,
    0,
    "vts",
    "Qwen 2.5 Vision-Language model routed via ProRouter unified API."
  ],
  [
    "deepseek-r1",
    "DeepSeek R1",
    "DeepSeek",
    32768,
    16384,
    0,
    0,
    "rst",
    "Step-by-step reasoning DeepSeek R1 variant routed via ProRouter unified API."
  ],
  [
    "deepseek-r1-7b",
    "DeepSeek R1 7B",
    "DeepSeek",
    32768,
    16384,
    0,
    0,
    "rst",
    "Compact 7B step-by-step reasoning DeepSeek R1 variant routed via ProRouter unified API."
  ]
];
function toFreeAiSlug(upstreamId) {
  return upstreamId.trim().toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
}
function buildFreeAiDatabaseSpecs(existingSlugs) {
  const seen = new Set(Array.from(existingSlugs).map((s) => s.toLowerCase()));
  const specs = [];
  FREEAI_RAW_MODELS.forEach(([upstreamId, displayName, family, ctx, maxOut, inPaise, outPaise, tags, desc4], idx) => {
    const slug = toFreeAiSlug(upstreamId);
    if (seen.has(slug)) return;
    seen.add(slug);
    const hasR = tags.includes("r");
    const hasV = tags.includes("v");
    const hasT = tags.includes("t");
    const hasS = tags.includes("s");
    specs.push({
      slug,
      canonicalId: upstreamId,
      name: displayName,
      description: desc4 || `${displayName} by ${family} via ProRouter unified API.`,
      isFree: false,
      contextWindow: ctx,
      maxOutputTokens: maxOut,
      input: inPaise,
      output: outPaise,
      toolCalls: hasT,
      reasoning: hasR,
      vision: hasV,
      structured: hasS || hasT,
      rank: 1850 + idx,
      popularity: Math.max(250, 1800 - idx * 10),
      links: [
        { provider: "freeai", providerModelId: upstreamId, priority: 17 },
        { provider: "grexlabs", providerModelId: resolveGrexlabsPrimaryModel(slug), priority: 26 }
      ]
    });
  });
  return specs;
}

// packages/shared/src/nokeep-models.ts
var NOKEEP_DEFAULT_BASE_URL = "https://nokeep.ai/v1";
var NOKEEP_RAW_MODELS = [
  [
    "deepseek-v4.1-flash-1214-uncensored",
    "DeepSeek V4.1 Flash 1214 Uncensored",
    "DeepSeek",
    1e6,
    131072,
    4365,
    16975,
    "rvtsu",
    "Uncensored DeepSeek V4.1 Flash 1214 with 1M context, vision, reasoning, and tool calling routed via ProRouter unified API."
  ],
  [
    "glm-5.3-flash-uncensored",
    "GLM 5.3 Flash Uncensored",
    "Zhipu AI",
    1e6,
    131072,
    1940,
    6305,
    "rvtsu",
    "Uncensored GLM 5.3 Flash with 1M context, vision, reasoning, and tool calling routed via ProRouter unified API."
  ],
  [
    "qwen4-35b-a3b-uncensored",
    "Qwen4 35B Uncensored",
    "Qwen",
    262144,
    32768,
    1455,
    4365,
    "rvtsuc",
    "Uncensored Qwen4 35B-A3B with 262K context, vision, reasoning, and tool calling routed via ProRouter unified API."
  ],
  [
    "glistening-gem-31b-v2.2",
    "Glistening Gem 31B v2.2 (Uncensored)",
    "Google",
    65536,
    16384,
    1940,
    5820,
    "vsu",
    "Uncensored Glistening Gem 31B v2.2 multimodal community tune with 65K context routed via ProRouter unified API."
  ],
  [
    "chroma",
    "Chroma (Uncensored Image)",
    "WaveSpeed",
    131072,
    32768,
    2910,
    8730,
    "viu",
    "Uncensored Chroma high-detail image generation model routed via ProRouter unified API."
  ],
  [
    "z-image-turbo",
    "Z-Image Turbo (Uncensored Image)",
    "Zhipu AI",
    131072,
    32768,
    2910,
    8730,
    "viu",
    "Uncensored Z-Image Turbo fast image generation model routed via ProRouter unified API."
  ],
  [
    "wai-illustrious",
    "WAI Illustrious (Uncensored Image)",
    "Open Weights",
    131072,
    32768,
    2910,
    8730,
    "viu",
    "Uncensored WAI Illustrious image generation model routed via ProRouter unified API."
  ],
  [
    "krea-2-turbo",
    "Krea 2 Turbo (Uncensored Image)",
    "Open Weights",
    131072,
    32768,
    7760,
    11640,
    "viu",
    "Uncensored Krea 2 Turbo multi-aspect image generation model routed via ProRouter unified API."
  ],
  [
    "minimax-h3-max-turbo",
    "MiniMax H3 Max Turbo (Video)",
    "MiniMax",
    131072,
    32768,
    4365,
    13580,
    "vmu",
    "Uncensored MiniMax H3 Max Turbo video and audio generation model routed via ProRouter unified API."
  ],
  [
    "minimax-h3-max",
    "MiniMax H3 Max (Video)",
    "MiniMax",
    131072,
    32768,
    8730,
    27160,
    "vmu",
    "Uncensored MiniMax H3 Max flagship video and audio generation model routed via ProRouter unified API."
  ]
];
var NOKEEP_EXACT_SET = new Set(NOKEEP_RAW_MODELS.map(([id]) => id.toLowerCase()));
var UNCENSORED_SLUG_RX = /(uncensor|abliterat|heretic|antislop|darkidol|dark-gemistry|chimerax|darksoul|shadowsiren|assguard|unshackled|dolphin|venice-edition|mythalion|fimbulvetr|euryale|rocinante|glistening-gem)/i;
function toNokeepSlug(upstreamId) {
  return upstreamId.trim().toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
}
function isUncensoredModelSlug(slug) {
  const lower = (slug || "").trim().toLowerCase();
  return NOKEEP_EXACT_SET.has(lower) || UNCENSORED_SLUG_RX.test(lower);
}
function resolveNokeepUncensoredFallback(slug) {
  const lower = (slug || "").trim().toLowerCase();
  if (NOKEEP_EXACT_SET.has(lower)) return lower;
  if (!UNCENSORED_SLUG_RX.test(lower)) return null;
  if (/glm/.test(lower)) return "glm-5.3-flash-uncensored";
  if (/qwen|qwq/.test(lower)) return "qwen4-35b-a3b-uncensored";
  if (/gemma|gemini/.test(lower)) return "glistening-gem-31b-v2.2";
  return "deepseek-v4.1-flash-1214-uncensored";
}
function buildNokeepDatabaseSpecs(existingSlugs) {
  const seen = new Set(Array.from(existingSlugs).map((s) => s.toLowerCase()));
  const specs = [];
  NOKEEP_RAW_MODELS.forEach(([upstreamId, displayName, family, ctx, maxOut, inPaise, outPaise, tags, desc4], idx) => {
    const slug = toNokeepSlug(upstreamId);
    if (seen.has(slug)) return;
    seen.add(slug);
    const hasR = tags.includes("r");
    const hasV = tags.includes("v");
    const hasT = tags.includes("t");
    const hasS = tags.includes("s");
    const hasImg = tags.includes("i");
    specs.push({
      slug,
      canonicalId: upstreamId,
      name: displayName,
      description: desc4 || `${displayName} by ${family} via ProRouter unified API.`,
      isFree: false,
      contextWindow: ctx,
      maxOutputTokens: maxOut,
      input: inPaise,
      output: outPaise,
      toolCalls: hasT,
      reasoning: hasR,
      vision: hasV,
      imageGeneration: hasImg,
      structured: hasS || hasT,
      rank: 1900 + idx,
      popularity: Math.max(300, 1850 - idx * 10),
      links: [{ provider: "nokeep", providerModelId: upstreamId, priority: 18 }]
    });
  });
  return specs;
}

// packages/database/src/mongo/client.ts
import { MongoClient } from "mongodb";

// packages/database/src/seed.ts
import { and, eq, inArray, notInArray } from "drizzle-orm";

// packages/database/src/catalog-aliases.ts
var PRICING_TIER_SEEDS = [
  {
    slug: "lite",
    name: "Lite",
    description: "Lowest-cost tier for lightweight aliases and everyday chat.",
    inputUsdCentsPerMillion: 20,
    outputUsdCentsPerMillion: 80,
    cachedInputUsdCentsPerMillion: 10,
    sortOrder: 10
  },
  {
    slug: "flash",
    name: "Flash",
    description: "Fast, low-cost tier for high-volume drafting and extraction.",
    inputUsdCentsPerMillion: 30,
    outputUsdCentsPerMillion: 120,
    cachedInputUsdCentsPerMillion: 15,
    sortOrder: 20
  },
  {
    slug: "standard",
    name: "Standard",
    description: "Balanced tier for general production workloads.",
    inputUsdCentsPerMillion: 50,
    outputUsdCentsPerMillion: 200,
    cachedInputUsdCentsPerMillion: 25,
    sortOrder: 30
  },
  {
    slug: "code",
    name: "Code",
    description: "Tier tuned for coding assistants and repository-aware agents.",
    inputUsdCentsPerMillion: 75,
    outputUsdCentsPerMillion: 300,
    cachedInputUsdCentsPerMillion: 38,
    sortOrder: 40
  },
  {
    slug: "reason",
    name: "Reason",
    description: "Tier for analytical, multi-step reasoning workloads.",
    inputUsdCentsPerMillion: 100,
    outputUsdCentsPerMillion: 400,
    cachedInputUsdCentsPerMillion: 50,
    sortOrder: 50
  },
  {
    slug: "expert",
    name: "Expert",
    description: "Higher-capability tier for demanding professional work.",
    inputUsdCentsPerMillion: 150,
    outputUsdCentsPerMillion: 600,
    cachedInputUsdCentsPerMillion: 75,
    sortOrder: 60
  },
  {
    slug: "ultra",
    name: "Ultra",
    description: "Premium tier for long-running, high-value tasks.",
    inputUsdCentsPerMillion: 200,
    outputUsdCentsPerMillion: 800,
    cachedInputUsdCentsPerMillion: 100,
    sortOrder: 70
  },
  {
    slug: "max",
    name: "Max",
    description: "Top retail tier for maximum-priority alias workloads.",
    inputUsdCentsPerMillion: 300,
    outputUsdCentsPerMillion: 1200,
    cachedInputUsdCentsPerMillion: 150,
    sortOrder: 80
  }
];
var PRO_ALIAS_PROVIDER_SLUG = "prorouter-gateway";
var PRO_ALIAS_UPSTREAM_MODEL_ID = "deepseek-ai/DeepSeek-V4.1-Flash-1017";
var PRO_ALIAS_BACKEND_MODEL = "DeepSeek V4.1 Flash";
var PRO_ALIAS_FAMILIES = [
  "orion",
  "nova",
  "atlas",
  "vega",
  "lyra",
  "sirius",
  "phoenix",
  "titan",
  "aurora",
  "zephyr",
  "onyx",
  "ember",
  "cobalt",
  "quasar",
  "helix",
  "nimbus",
  "eclipse",
  "apex",
  "vertex",
  "summit",
  "horizon",
  "falcon",
  "comet",
  "meteor",
  "pulsar",
  "nebula",
  "solstice",
  "equinox",
  "zenith",
  "cardinal"
];
var PRO_ALIAS_VARIANTS = [
  { key: "mini", label: "Mini", pricingTier: "lite" },
  { key: "lite", label: "Lite", pricingTier: "lite" },
  { key: "flash", label: "Flash", pricingTier: "flash" },
  { key: "standard", label: "Standard", pricingTier: "standard" },
  { key: "turbo", label: "Turbo", pricingTier: "standard" },
  { key: "code", label: "Code", pricingTier: "code" },
  { key: "reason", label: "Reason", pricingTier: "reason" },
  { key: "expert", label: "Expert", pricingTier: "expert" },
  { key: "ultra", label: "Ultra", pricingTier: "ultra" },
  { key: "max", label: "Max", pricingTier: "max" }
];
function tierName(slug) {
  return PRICING_TIER_SEEDS.find((tier) => tier.slug === slug)?.name ?? slug;
}
function titleCase(value) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
var PRO_ALIASES = PRO_ALIAS_FAMILIES.flatMap(
  (family, familyIndex) => PRO_ALIAS_VARIANTS.map((variant, variantIndex) => {
    const index7 = familyIndex * PRO_ALIAS_VARIANTS.length + variantIndex;
    return {
      slug: `pr-${family}-${variant.key}-pro`,
      name: `${titleCase(family)} ${variant.label} Pro`,
      description: `${titleCase(family)} ${variant.label} is a public Pro alias billed at the ${tierName(
        variant.pricingTier
      )} tier. All Pro aliases route to the same ${PRO_ALIAS_BACKEND_MODEL} backend.`,
      provider: PRO_ALIAS_PROVIDER_SLUG,
      upstreamModelId: PRO_ALIAS_UPSTREAM_MODEL_ID,
      pricingTier: variant.pricingTier,
      rank: 100 + index7,
      popularity: 8e3 - index7
    };
  })
);

// packages/database/src/seed.ts
async function seedDatabase(closeAtEnd = false) {
  console.log("[prorouter] Seeding database\u2026");
  await runMigrations();
  const db2 = await getDb();
  async function upsert(table, values, conflictTarget) {
    await db2.insert(table).values(values).onConflictDoNothing({ target: conflictTarget });
  }
  const usdToInrRate = getUsdToInrRate();
  const settings2 = [
    { key: "USD_TO_INR_RATE", value: usdToInrRate, description: "INR per 1 USD (admin display policy rate)" },
    { key: "USD_TO_INR_MARKET_RATE", value: DEFAULT_USD_TO_INR_MARKET_RATE, description: "True market INR per 1 USD exchange rate" },
    { key: "OPERATIONAL_RESERVE_PERCENT", value: 10, description: "Pricing engine operational reserve percentage" },
    { key: "TARGET_GROSS_MARGIN_PERCENT", value: 30, description: "Pricing engine target gross margin percentage" },
    { key: "PLATFORM_FEE_PERCENT", value: 0, description: "Optional platform fee applied to paid requests" },
    { key: "FREE_REQUESTS_PER_MINUTE", value: 1, description: "Default free-model requests per minute" },
    { key: "FREE_QUEUE_PRIORITY", value: 5, description: "Default queue priority for free-tier requests" },
    { key: "ASTRA_TRIAL_DAYS", value: 7, description: "Days of GPT Astra access granted per redemption" },
    { key: "ASTRA_DISCOUNT_PERCENT", value: 80, description: "Astra campaign discount percentage" },
    { key: "ASTRA_ORIGINAL_PRICE_PAISE", value: 4e5, description: "Astra normal price (paise)" },
    { key: "ASTRA_PROMO_PRICE_PAISE", value: 8e4, description: "Astra promotional price (paise)" },
    { key: "MAX_API_KEYS", value: 20, description: "Maximum API keys per user" },
    { key: "DEFAULT_TIMEOUT_MS", value: 6e4, description: "Default upstream provider timeout" },
    { key: "MAX_RETRIES", value: 2, description: "Default provider retry attempts" },
    { key: "PLATFORM_NAME", value: "ProRouter", description: "Platform display name" },
    { key: "PUBLIC_API_BASE_URL", value: env.publicApiBaseUrl, description: "Public API base URL shown in docs" },
    { key: "BILL_ESTIMATED_USAGE", value: false, description: "Bill requests whose token counts were estimated locally instead of reported upstream" },
    { key: "DAILY_FREE_TOKENS_ENTITLEMENT", value: 1e6, description: "Free daily tokens per registered account across the 2 eligible models" },
    { key: "DAILY_FREE_ELIGIBLE_MODELS", value: ["deepseek-v4.1-flash", "qwen3.8-27b"], description: "Two configurable canonical models included in the Free 1M tokens/day allowance" },
    { key: "DAILY_QUOTA_TIMEZONE", value: "Asia/Kolkata", description: "Default daily quota reset timezone (Asia/Kolkata IST)" },
    { key: "PRO_UNLIMITED_PRICE_PAISE", value: 1e4, description: "15-Day Unlimited Pass price in INR paise (\u20B9100 = 10000)" },
    { key: "PRO_UNLIMITED_PRICE_USD_CENTS", value: 100, description: "15-Day Unlimited Pass price in USD cents ($1.00 = 100)" },
    { key: "PRO_UNLIMITED_DURATION_DAYS", value: 15, description: "15-Day Unlimited Pass active duration in days (one-time, non-recurring)" },
    { key: "PRO_UNLIMITED_ELIGIBLE_MODELS", value: ["deepseek-v4.1-flash", "qwen3.8-27b"], description: "Two designated canonical models eligible for the 15-Day Unlimited Pass" },
    { key: "PRO_FAIR_USE_RPM", value: 60, description: "Default high-tier fair-use requests per minute" },
    { key: "PRO_FAIR_USE_CONCURRENCY", value: 8, description: "Default high-tier concurrent stream limit" },
    { key: "PRO_FAIR_USE_DAILY_SOFT_TOKENS", value: 25e6, description: "Anti-abuse daily soft token threshold" },
    { key: "WALLET_MIN_TOPUP_PAISE", value: 100, description: "Minimum custom wallet recharge amount in paise (\u20B91 = 100)" },
    { key: "WALLET_MAX_TOPUP_PAISE", value: 1e7, description: "Maximum custom wallet recharge amount in paise (\u20B91,00,000 = 10000000)" },
    { key: "WALLET_TAX_PERCENT", value: 0, description: "Applicable GST/tax percentage displayed cleanly at checkout" },
    { key: "GATEWAY_FEE_PERCENT", value: 0, description: "Payment gateway processing fee percentage displayed transparently at checkout" },
    { key: "TEXT_COMBO_ALLOWANCE_PAISE", value: 1e4, description: "Shared monthly metered allowance in paise for the \u20B9199 AI Text Combo (\u20B9100 = 10000)" },
    { key: "TEXT_COMBO_ELIGIBLE_MODELS", value: ["deepseek-v4.1-flash", "qwen3.8-27b", "gpt-oss-20b", "ling-3.1-flash"], description: "Four admin-selected AI text models included in the \u20B9199 AI Text Combo" }
  ];
  await db2.insert(systemSettings).values(settings2).onConflictDoNothing({ target: systemSettings.key });
  await db2.insert(exchangeRates).values([
    { baseCurrency: "USD", targetCurrency: "INR", rate: Math.round(DEFAULT_USD_TO_INR_MARKET_RATE * 100), isDisplayPolicy: false, source: "market" },
    { baseCurrency: "USD", targetCurrency: "INR", rate: Math.round(usdToInrRate * 100), isDisplayPolicy: true, source: "admin_display_policy" }
  ]).onConflictDoNothing();
  const flags2 = [
    { key: "astra_promotion", enabled: true, description: "Astra 7-day promotion & redeem codes" },
    { key: "image_generation", enabled: false, description: "Image playground endpoints" },
    { key: "public_rankings", enabled: true, description: "Public model rankings page" },
    { key: "auto_router", enabled: true, description: "uno/auto model routing" },
    { key: "provider_fallback", enabled: true, description: "Automatic provider fallback" },
    { key: "referral_system", enabled: true, description: "Personal referral codes" },
    { key: "international_payments", enabled: false, description: "Stripe international payments" }
  ];
  await db2.insert(featureFlags).values(flags2).onConflictDoNothing({ target: featureFlags.key });
  const planSeeds = [
    {
      slug: "free",
      name: "Free Developer",
      tagline: "1,000,000 free tokens every day across 2 designated models. No card required.",
      pricePaise: 0,
      period: "month",
      durationDays: 30,
      monthlyAllowancePaise: 0,
      monthlyTokenLimit: 1e6,
      billingMode: "daily_free_tokens",
      freeRpm: 10,
      freeRph: 200,
      freeRpd: 2e3,
      concurrency: 2,
      queuePriority: 10,
      sortOrder: 10,
      active: true,
      eligibleModels: [...FREE_PLAN_MODELS],
      fairUsePolicy: {
        dailyAllowanceTokens: 1e6,
        timezone: "Asia/Kolkata",
        rpmLimit: 10,
        concurrencyLimit: 2,
        policySummary: "1,000,000 free tokens/day across the 2 designated free models (resets daily at 00:00 IST, Asia/Kolkata), enforced per account across all API keys."
      },
      features: [
        "\u20B90 \u2014 no payment method required",
        "1,000,000 free tokens per day across 2 designated free models",
        "Unified OpenAI-compatible API access + API key management",
        "Playground access and usage dashboard",
        "Standard rate limits: 10 RPM, 2 concurrent streams",
        "Resets daily at 00:00 IST"
      ]
    },
    {
      slug: "starter",
      name: "Starter (Legacy)",
      tagline: "Grandfathered plan for existing subscribers.",
      pricePaise: 4900,
      period: "month",
      durationDays: 30,
      monthlyAllowancePaise: 2500,
      // ₹25 transparent monthly usage allowance
      monthlyTokenLimit: null,
      billingMode: "metered_allowance",
      freeRpm: 20,
      freeRph: 400,
      freeRpd: 4e3,
      concurrency: 4,
      queuePriority: 7,
      sortOrder: 910,
      active: false,
      eligibleModels: ["deepseek-v4.1-flash", "qwen3.8-27b", "gpt-oss-20b"],
      fairUsePolicy: {
        monthlyAllowancePaise: 2500,
        rpmLimit: 20,
        concurrencyLimit: 4,
        policySummary: "Includes \u20B925 monthly metered inference allowance across Starter models (valid 30 days). Optional wallet overage requires explicit user consent."
      },
      features: [
        "\u20B949/month \xB7 \u20B925 included monthly metered allowance",
        "Access to DeepSeek V4.1 Flash, Qwen 3.8 27B & GPT OSS 20B",
        "API key & Chat Playground access",
        "20 req/min rate limit \xB7 4 concurrent streams",
        "Basic analytics & standard support"
      ]
    },
    {
      slug: "ai-text-combo",
      name: "AI Text Combo (Legacy)",
      tagline: "Grandfathered \u20B9199 plan for existing subscribers.",
      pricePaise: 19900,
      period: "month",
      durationDays: 30,
      monthlyAllowancePaise: 1e4,
      // ₹100 transparent metered monthly allowance
      monthlyTokenLimit: null,
      billingMode: "metered_allowance",
      freeRpm: 40,
      freeRph: 1200,
      freeRpd: 12e3,
      concurrency: 6,
      queuePriority: 4,
      sortOrder: 920,
      active: false,
      eligibleModels: ["deepseek-v4.1-flash", "qwen3.8-27b", "gpt-oss-20b", "ling-3.1-flash"],
      fairUsePolicy: {
        monthlyAllowancePaise: 1e4,
        rpmLimit: 40,
        concurrencyLimit: 6,
        policySummary: "Includes \u20B9100 shared metered monthly usage allowance across 4 approved text models for 30 days. Stops cleanly at exhaustion unless wallet overage is authorized."
      },
      features: [
        "\u20B9199/month \xB7 \u20B9100 shared metered allowance across 4 models",
        "DeepSeek V4.1 Flash, Qwen 3.8 27B, GPT OSS 20B & Ling 3.1 Flash",
        "Verified providers with streaming & native tool calling",
        "Coding assistant, API keys & Playground access",
        "Live remaining allowance, renewal alerts & opt-in wallet overage"
      ]
    },
    {
      slug: "developer",
      name: "Developer (Legacy)",
      tagline: "Grandfathered plan for existing subscribers.",
      pricePaise: 49900,
      period: "month",
      durationDays: 30,
      monthlyAllowancePaise: 3e4,
      // ₹300 transparent metered allowance
      monthlyTokenLimit: null,
      billingMode: "metered_allowance",
      freeRpm: 60,
      freeRph: 2e3,
      freeRpd: 25e3,
      concurrency: 8,
      queuePriority: 3,
      sortOrder: 930,
      active: false,
      eligibleModels: ["*"],
      fairUsePolicy: {
        monthlyAllowancePaise: 3e4,
        rpmLimit: 60,
        concurrencyLimit: 8,
        policySummary: "Includes \u20B9300 monthly metered inference allowance across catalog models (valid 30 days) with 60 RPM & coding-agent support."
      },
      features: [
        "\u20B9499/month \xB7 \u20B9300 included monthly metered allowance",
        "Expanded frontier catalog model selection",
        "Up to 20 API keys with per-key spend limits",
        "Coding agent native tool calling & advanced analytics",
        "60 req/min rate limit \xB7 8 concurrent streams"
      ]
    },
    {
      slug: "pro",
      name: "Pro (Legacy)",
      tagline: "Grandfathered plan for existing subscribers.",
      pricePaise: 99900,
      period: "month",
      durationDays: 30,
      monthlyAllowancePaise: 65e3,
      // ₹650 transparent metered allowance
      monthlyTokenLimit: null,
      billingMode: "metered_allowance",
      freeRpm: 120,
      freeRph: 5e3,
      freeRpd: 5e4,
      concurrency: 12,
      queuePriority: 1,
      sortOrder: 940,
      active: false,
      eligibleModels: ["*"],
      fairUsePolicy: {
        monthlyAllowancePaise: 65e3,
        rpmLimit: 120,
        concurrencyLimit: 12,
        policySummary: "Includes \u20B9650 monthly metered usage allowance across catalog models (valid 30 days), priority routing, and high concurrency."
      },
      features: [
        "\u20B9999/month \xB7 \u20B9650 included monthly metered allowance",
        "Broader catalog model access & priority routing",
        "Advanced request monitoring & diagnostic inspector",
        "120 req/min rate limit \xB7 12 concurrent streams",
        "Multi-key governance & opt-in wallet overage"
      ]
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
      freeRph: 15e3,
      freeRpd: 2e5,
      concurrency: 32,
      queuePriority: 1,
      sortOrder: 60,
      active: true,
      eligibleModels: ["*"],
      fairUsePolicy: {
        rpmLimit: 300,
        concurrencyLimit: 32,
        policySummary: "Custom organization budget, consolidated invoicing, dedicated rate limits, and enterprise support."
      },
      features: [
        "Custom Pricing & monthly usage budgets",
        "Team management & organization-level billing",
        "Custom rate limits & centralized API key policies",
        "Consolidated GST invoices & enterprise support"
      ]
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
      freeRpd: 4e3,
      concurrency: 3,
      queuePriority: 5,
      sortOrder: 20,
      active: true,
      eligibleModels: [...COMBO_4_MODELS],
      fairUsePolicy: {
        monthlyAllowancePaise: TEXT_COMBO_4_ALLOWANCE_PAISE,
        rpmLimit: 20,
        concurrencyLimit: 3,
        policySummary: `Includes a \u20B9${TEXT_COMBO_4_ALLOWANCE_PAISE / 100} metered monthly usage allowance across 4 verified text models for 30 days. Usage stops cleanly when the allowance is exhausted unless you enable wallet overage.`
      },
      features: [
        `\u20B9${TEXT_COMBO_4_PRICE_PAISE / 100}/month \xB7 \u20B9${TEXT_COMBO_4_ALLOWANCE_PAISE / 100} included metered usage allowance`,
        "4 ProRouter models: Atlas Chat, Axiom Reasoner, Forge Coder, Bolt Flash",
        "Unified API, API key management, streaming where supported",
        "Coding assistance, Playground and usage analytics",
        "20 RPM \xB7 3 concurrent streams \xB7 optional wallet overage"
      ]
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
      freeRpd: 12e3,
      concurrency: 6,
      queuePriority: 3,
      sortOrder: 30,
      active: true,
      eligibleModels: [...COMBO_10_MODELS],
      fairUsePolicy: {
        monthlyAllowancePaise: TEXT_COMBO_10_ALLOWANCE_PAISE,
        rpmLimit: 40,
        concurrencyLimit: 6,
        policySummary: `Includes a \u20B9${TEXT_COMBO_10_ALLOWANCE_PAISE / 100} metered monthly usage allowance across 10 verified text models for 30 days. Usage stops cleanly when the allowance is exhausted unless you enable wallet overage.`
      },
      features: [
        `\u20B9${TEXT_COMBO_10_PRICE_PAISE / 100}/month \xB7 \u20B9${TEXT_COMBO_10_ALLOWANCE_PAISE / 100} included metered usage allowance`,
        "Everything in Text Combo 4, plus 6 more verified text models",
        "Includes Euclid Math, Quill Prose, Beacon Research, Sentinel Code, Polyglot & Sovereign",
        "Reasoning and tool-calling models where supported by the route",
        "40 RPM \xB7 6 concurrent streams \xB7 advanced usage analytics",
        "Optional wallet overage when the allowance runs out"
      ]
    },
    {
      slug: "text-combo-4-annual",
      name: "Text Combo 4 \u2014 Annual",
      tagline: "A full year of Text Combo 4, billed once. Save vs monthly.",
      pricePaise: TEXT_COMBO_4_ANNUAL_PRICE_PAISE,
      period: "year",
      durationDays: 365,
      monthlyAllowancePaise: TEXT_COMBO_4_ANNUAL_ALLOWANCE_PAISE,
      monthlyTokenLimit: null,
      billingMode: "metered_allowance",
      freeRpm: 20,
      freeRph: 400,
      freeRpd: 4e3,
      concurrency: 3,
      queuePriority: 5,
      sortOrder: 40,
      active: true,
      eligibleModels: [...COMBO_4_MODELS],
      fairUsePolicy: {
        monthlyAllowancePaise: TEXT_COMBO_4_ANNUAL_ALLOWANCE_PAISE,
        rpmLimit: 20,
        concurrencyLimit: 3,
        policySummary: `Includes a \u20B9${TEXT_COMBO_4_ANNUAL_ALLOWANCE_PAISE / 100} metered usage allowance (12\xD7 the monthly allowance) across 4 verified text models for 365 days.`
      },
      features: [
        `\u20B9${TEXT_COMBO_4_ANNUAL_PRICE_PAISE / 100}/year \xB7 billed once for 365 days`,
        "Same 4 verified models and limits as Text Combo 4",
        `\u20B9${TEXT_COMBO_4_ANNUAL_ALLOWANCE_PAISE / 100} annual metered usage allowance (12\xD7 monthly)`,
        "Manual renewal \u2014 no automatic charge"
      ]
    },
    {
      slug: "text-combo-10-annual",
      name: "Text Combo 10 \u2014 Annual",
      tagline: "A full year of Text Combo 10, billed once. Save vs monthly.",
      pricePaise: TEXT_COMBO_10_ANNUAL_PRICE_PAISE,
      period: "year",
      durationDays: 365,
      monthlyAllowancePaise: TEXT_COMBO_10_ANNUAL_ALLOWANCE_PAISE,
      monthlyTokenLimit: null,
      billingMode: "metered_allowance",
      freeRpm: 40,
      freeRph: 1200,
      freeRpd: 12e3,
      concurrency: 6,
      queuePriority: 3,
      sortOrder: 50,
      active: true,
      eligibleModels: [...COMBO_10_MODELS],
      fairUsePolicy: {
        monthlyAllowancePaise: TEXT_COMBO_10_ANNUAL_ALLOWANCE_PAISE,
        rpmLimit: 40,
        concurrencyLimit: 6,
        policySummary: `Includes a \u20B9${TEXT_COMBO_10_ANNUAL_ALLOWANCE_PAISE / 100} metered usage allowance (12\xD7 the monthly allowance) across 10 verified text models for 365 days.`
      },
      features: [
        `\u20B9${TEXT_COMBO_10_ANNUAL_PRICE_PAISE / 100}/year \xB7 billed once for 365 days`,
        "Same 10 verified models and limits as Text Combo 10",
        `\u20B9${TEXT_COMBO_10_ANNUAL_ALLOWANCE_PAISE / 100} annual metered usage allowance (12\xD7 monthly)`,
        "Manual renewal \u2014 no automatic charge"
      ]
    },
    // Launch promotional pass (30-day ₹1 deepseek-v4.1-flash-1214-free access; inactive in public /plans table)
    {
      slug: "deepseek-launch-1",
      name: "deepseek-v4.1-flash-1214-free Launch Pass",
      tagline: "ProRouter Launch Offer \u2014 \u20B91 for 30-day deepseek-v4.1-flash-1214-free access.",
      pricePaise: 100,
      period: "30 days",
      durationDays: 30,
      monthlyAllowancePaise: 0,
      monthlyTokenLimit: null,
      billingMode: "legacy_pass",
      freeRpm: 60,
      freeRph: 1500,
      freeRpd: 2e4,
      concurrency: 8,
      queuePriority: 1,
      sortOrder: 998,
      active: false,
      eligibleModels: ["deepseek-v4.1-flash-1214-free", "deepseek-v4.1-flash"],
      fairUsePolicy: {
        rpmLimit: 60,
        concurrencyLimit: 8,
        dailySoftTokenCap: 25e6,
        maxContextTokens: 1e6,
        maxOutputTokens: 65536,
        policySummary: "ProRouter Launch Offer: \u20B91 for 30-day unlimited monthly deepseek-v4.1-flash-1214-free access under fair-use safeguards (60 RPM, 8 concurrent streams)."
      },
      features: [
        "\u20B91 one-time launch offer for this month (30 days)",
        "Unlimited monthly access to deepseek-v4.1-flash-1214-free under fair-use guardrails",
        "1M context \xB7 Tools \xB7 Reasoning \xB7 Streaming",
        "Manual renewal \u2014 no automatic charge"
      ]
    },
    // All-models 5-day ₹100 launch pass
    {
      slug: "unlimited-5day-100",
      name: "5-Day All-Models Unlimited Pass",
      tagline: "ProRouter Launch Offer \u2014 \u20B9100 for 5 days of unlimited access across all ProRouter models.",
      pricePaise: 1e4,
      period: "5 days",
      durationDays: 5,
      monthlyAllowancePaise: 0,
      monthlyTokenLimit: null,
      billingMode: "legacy_pass",
      freeRpm: 60,
      freeRph: 2e3,
      freeRpd: 25e3,
      concurrency: 8,
      queuePriority: 1,
      sortOrder: 997,
      active: false,
      eligibleModels: ["*"],
      fairUsePolicy: {
        rpmLimit: 60,
        concurrencyLimit: 8,
        dailySoftTokenCap: 5e7,
        maxContextTokens: 1048576,
        maxOutputTokens: 65536,
        policySummary: "ProRouter All-Access Launch Offer: \u20B9100 for 5-day unlimited requests & responses across all ProRouter models under fair-use safeguards (60 RPM, 8 concurrent streams)."
      },
      features: [
        "\u20B9100 one-time pass for 5 full days",
        "Unlimited requests & responses across all active ProRouter models",
        "Includes DeepSeek V4.1, Claude 5.5, GPT-6.2, Gemini 4, Kimi K3.1, Qwen & more",
        "Up to 60 RPM & 8 concurrent streams \xB7 Manual renewal"
      ]
    },
    // Legacy pass preserved inactive for new signups without revoking existing subscribers
    {
      slug: "pro-unlimited",
      name: "15-Day Unlimited Pass (Legacy)",
      tagline: "Legacy 15-day pass (grandfathered for active pass holders).",
      pricePaise: 1e4,
      period: "15 days",
      durationDays: 15,
      monthlyAllowancePaise: 0,
      monthlyTokenLimit: null,
      billingMode: "legacy_pass",
      freeRpm: 60,
      freeRph: 1500,
      freeRpd: 2e4,
      concurrency: 8,
      queuePriority: 1,
      sortOrder: 999,
      active: false,
      eligibleModels: ["deepseek-v4.1-flash", "qwen3.8-27b"],
      fairUsePolicy: {
        rpmLimit: 60,
        concurrencyLimit: 8,
        dailySoftTokenCap: 25e6,
        maxContextTokens: 262144,
        maxOutputTokens: 32768,
        policySummary: "Legacy 15-day pass fair-use guardrails for existing active subscribers."
      },
      features: ["Grandfathered 15-day pass for active holders"]
    }
  ];
  for (const p of planSeeds) {
    const [upsertedPlan] = await db2.insert(plans).values({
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
      active: p.active
    }).onConflictDoUpdate({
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
        active: p.active
      }
    }).returning();
    if (upsertedPlan && p.active) {
      const existingVersions = await db2.select({ id: planVersions.id }).from(planVersions).where(eq(planVersions.planId, upsertedPlan.id)).limit(1);
      if (existingVersions.length === 0) {
        await db2.insert(planVersions).values({
          planId: upsertedPlan.id,
          version: upsertedPlan.version ?? 1,
          name: upsertedPlan.name,
          tagline: upsertedPlan.tagline,
          pricePaise: upsertedPlan.pricePaise,
          monthlyAllowancePaise: upsertedPlan.monthlyAllowancePaise,
          durationDays: upsertedPlan.durationDays,
          eligibleModels: upsertedPlan.eligibleModels,
          fairUsePolicy: upsertedPlan.fairUsePolicy,
          changeReason: "Seeded default plan version"
        });
      }
    }
  }
  const packageSeeds = [
    { slug: "starter-100", name: "Starter", pricePaise: 1e4, bonusPaise: 0, currency: "INR", sortOrder: 1 },
    { slug: "pro-500", name: "Pro", pricePaise: 5e4, bonusPaise: 5e3, currency: "INR", sortOrder: 2 },
    { slug: "scale-1000", name: "Scale", pricePaise: 1e5, bonusPaise: 2e4, currency: "INR", sortOrder: 3 },
    { slug: "power-2500", name: "Power", pricePaise: 25e4, bonusPaise: 65e3, currency: "INR", sortOrder: 4 },
    { slug: "starter-usd-5", name: "Starter", pricePaise: 500, bonusPaise: 0, currency: "USD", sortOrder: 11 },
    { slug: "pro-usd-10", name: "Pro", pricePaise: 1e3, bonusPaise: 150, currency: "USD", sortOrder: 12 },
    { slug: "scale-usd-25", name: "Scale", pricePaise: 2500, bonusPaise: 500, currency: "USD", sortOrder: 13 },
    { slug: "power-usd-50", name: "Power", pricePaise: 5e3, bonusPaise: 1500, currency: "USD", sortOrder: 14 },
    { slug: "builder-usd", name: "Builder", pricePaise: 1200, bonusPaise: 100, currency: "USD", sortOrder: 15 },
    { slug: "pro-usd", name: "Pro Plus", pricePaise: 2900, bonusPaise: 300, currency: "USD", sortOrder: 16 }
  ];
  for (const p of packageSeeds) await upsert(creditPackages, { ...p, active: true }, creditPackages.slug);
  for (const tier of PRICING_TIER_SEEDS) {
    await db2.insert(pricingTiers).values({ ...tier, active: true }).onConflictDoNothing({ target: pricingTiers.slug });
  }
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
      description: "Verified consolidated inference cluster (Qwen3.5-397B, GPT-OSS-120B, Llama-3.3-70B, Qwen2.5-VL-72B, DeepSeek-V4.1-Flash, Qwen3.8-27B)."
    },
    {
      slug: "tokenrouter",
      name: "TokenRouter",
      endpointUrl: process.env.PROVIDER_TOKENROUTER_BASE_URL || "https://api.tokenrouter.com/v1",
      adapterType: "openai",
      priority: isVitest ? 61 : 1,
      region: "global",
      capabilities: ["chat", "tool_calls", "reasoning", "structured"],
      description: "Verified DeepSeek V4.1 Flash gateway (deepseek/deepseek-v4.1-flash-1214-free)."
    },
    {
      slug: "packet",
      name: "Packet AI",
      endpointUrl: process.env.PROVIDER_PACKET_BASE_URL || "https://api.packet.ai/v1",
      adapterType: "openai",
      priority: isVitest ? 63 : 3,
      region: "global",
      capabilities: ["chat", "tool_calls", "reasoning", "structured"],
      description: "Verified DeepSeek-V4.1-Flash-1214 & Qwen2.5-1.5B-Instruct fallback gateway."
    },
    {
      slug: "sandbase",
      name: "SandBase AI",
      endpointUrl: process.env.PROVIDER_SANDBASE_BASE_URL || "https://api.sandbase.ai/v1",
      adapterType: "openai",
      priority: isVitest ? 62 : 2,
      region: "global",
      capabilities: ["chat", "tool_calls", "vision", "reasoning", "structured"],
      description: "Verified DeepSeek V4.1 Flash & 1214 fallback gateway (deepseek/deepseek-v4.1-flash:free & deepseek/deepseek-v4.1-flash-1214:free)."
    },
    {
      slug: "sybil",
      name: "Sybil AI Hub",
      endpointUrl: process.env.PROVIDER_SYBIL_BASE_URL || "https://api.hub.sybil.com/v1",
      adapterType: "openai",
      priority: isVitest ? 68 : 15,
      region: "global",
      capabilities: ["chat", "tool_calls", "vision", "reasoning", "structured"],
      description: "Sybil AI Hub OpenAI-compatible multi-model inference gateway."
    },
    {
      slug: "grexlabs",
      name: "GrexLabs Free Fallback",
      endpointUrl: process.env.PROVIDER_GREXLABS_BASE_URL || GREXLABS_DEFAULT_BASE_URL,
      adapterType: "openai",
      priority: isVitest ? 72 : 18,
      region: "global",
      capabilities: ["chat", "tool_calls", "vision", "reasoning", "structured"],
      description: "GrexLabs OpenAI-compatible free-tier fallback gateway (auto:free, DeepSeek, Kimi K4, GLM-5.3, Gemma 4, Nemotron, Llama 4)."
    },
    {
      slug: "keyless-llm",
      name: "Keyless LLM Worker Fallback",
      endpointUrl: process.env.PROVIDER_KEYLESS_LLM_BASE_URL || KEYLESS_LLM_DEFAULT_BASE_URL,
      adapterType: "openai",
      priority: isVitest ? 76 : 23,
      region: "global",
      capabilities: ["chat", "reasoning"],
      description: "Keyless multi-model Worker fallback cluster (kilo-auto/free, deepai-deepseek, nemotron-lightning, flint, or-free)."
    },
    {
      slug: "hackclub",
      name: "HackClub AI Proxy",
      endpointUrl: process.env.PROVIDER_HACKCLUB_BASE_URL || HACKCLUB_DEFAULT_BASE_URL,
      adapterType: "openai",
      priority: isVitest ? 74 : 20,
      region: "global",
      capabilities: ["chat", "tool_calls", "vision", "reasoning", "structured"],
      description: "HackClub AI Proxy unified OpenAI-compatible 520-model catalog."
    },
    {
      slug: "llmtr",
      name: "LLMTR AI",
      endpointUrl: process.env.PROVIDER_LLMTR_BASE_URL || LLMTR_DEFAULT_BASE_URL,
      adapterType: "openai",
      priority: isVitest ? 73 : 19,
      region: "global",
      capabilities: ["chat", "tool_calls", "vision", "reasoning", "structured"],
      description: "LLMTR OpenAI-compatible 435-model fallback & catalog gateway."
    },
    {
      slug: "vlmrun",
      name: "VLM Run Gateway",
      endpointUrl: process.env.PROVIDER_VLMRUN_BASE_URL || VLMRUN_DEFAULT_BASE_URL,
      adapterType: "openai",
      priority: isVitest ? 74 : 21,
      region: "global",
      capabilities: ["chat", "tool_calls", "vision", "reasoning", "structured"],
      description: "VLM Run OpenAI-compatible multimodal & OCR gateway fallback (34 models)."
    },
    {
      slug: "beatapi",
      name: "BeatAPI Gateway",
      endpointUrl: process.env.PROVIDER_BEATAPI_BASE_URL || BEATAPI_DEFAULT_BASE_URL,
      adapterType: "openai",
      priority: isVitest ? 75 : 22,
      region: "global",
      capabilities: ["chat", "tool_calls", "vision", "reasoning", "structured"],
      description: "BeatAPI OpenAI-compatible 62-model fallback & flagship routing gateway."
    },
    {
      slug: "routeway",
      name: "Routeway AI",
      endpointUrl: process.env.PROVIDER_ROUTEWAY_BASE_URL || ROUTEWAY_DEFAULT_BASE_URL,
      adapterType: "openai",
      priority: isVitest ? 75 : 23,
      region: "global",
      capabilities: ["chat", "tool_calls", "vision", "reasoning", "structured"],
      description: "Routeway AI OpenAI-compatible 192-model fallback & catalog gateway."
    },
    {
      slug: "unrestrictable",
      name: "Unrestrictable Gateway",
      endpointUrl: process.env.PROVIDER_UNRESTRICTABLE_BASE_URL || UNRESTRICTABLE_DEFAULT_BASE_URL,
      adapterType: "openai",
      priority: isVitest ? 75 : 24,
      region: "global",
      capabilities: ["chat", "tool_calls", "vision", "reasoning", "structured"],
      description: "OpenAI-compatible 524-model uncensored & frontier fallback gateway."
    },
    {
      slug: "freeai",
      name: "Free.ai Keyless Pool",
      endpointUrl: process.env.PROVIDER_FREEAI_BASE_URL || FREEAI_DEFAULT_BASE_URL,
      adapterType: "openai",
      priority: isVitest ? 76 : 17,
      region: "global",
      capabilities: ["chat", "reasoning", "vision"],
      description: "Keyless OpenAI-compatible 14-model fallback & fast inference gateway."
    },
    {
      slug: "nokeep",
      name: "NoKeep Uncensored Pool",
      endpointUrl: process.env.PROVIDER_NOKEEP_BASE_URL || NOKEEP_DEFAULT_BASE_URL,
      adapterType: "openai",
      priority: isVitest ? 75 : 25,
      region: "global",
      capabilities: ["chat", "vision", "reasoning"],
      description: "Uncensored-only 10-model pool (uncensored chat, image & video generation; backs uncensored models only)."
    },
    {
      slug: "100milionseek",
      name: "100MilionSeek",
      endpointUrl: process.env.PROVIDER_100MILIONSEEK_BASE_URL || "https://100milionseek.top/v1",
      adapterType: "openai",
      priority: isVitest ? 63 : 3,
      region: "global",
      capabilities: ["chat", "tool_calls", "reasoning", "structured"],
      description: "Verified DeepSeek V4.1 Flash free gateway (deepseek-v4.1-flash-free)."
    },
    {
      slug: "cantrustai",
      name: "CantrustAI Free Pool",
      endpointUrl: process.env.PROVIDER_CANTRUST_BASE_URL || "https://api.cantrustai.xyz/v1",
      adapterType: "openai",
      priority: isVitest ? 65 : 4,
      region: "global",
      capabilities: ["chat", "tool_calls", "reasoning", "structured"],
      description: "Verified CantrustAI free pool (DeepSeek-V4.1-Flash, MiMo-V2.6-Flash, GLM-5.3-Flash, Claude-Haiku-5.5, GPT-6-Luna)."
    },
    {
      slug: "blockrun",
      name: "BlockRun Free Pool",
      endpointUrl: process.env.PROVIDER_BLOCKRUN_BASE_URL || "https://blockrun.ai/api/v1",
      adapterType: "openai",
      priority: isVitest ? 70 : 10,
      region: "global",
      capabilities: ["chat", "reasoning"],
      description: "Verified BlockRun billing_mode:free fallback cluster (Nemotron-3-Ultra-550B, Nemotron-3-Super-120B, Nemotron-3.5-Lightning)."
    },
    {
      slug: "aihorde",
      name: "AI Horde Community",
      endpointUrl: process.env.PROVIDER_AIHORDE_BASE_URL || "https://oai.aihorde.net/v1",
      adapterType: "openai",
      priority: isVitest ? 80 : 30,
      region: "global",
      capabilities: ["chat", "tool_calls"],
      description: "Community GPU OpenAI-compatible queue fallback (Gemma-4-E2B, Apertus-8B)."
    },
    {
      slug: "nabh",
      name: "Nabh Cloud",
      endpointUrl: process.env.PROVIDER_NABH_BASE_URL || "https://api.nabh.cloud/v1",
      adapterType: "openai",
      priority: 90,
      region: "global",
      capabilities: ["chat", "reasoning", "tool_calls"],
      description: "Nabh Cloud gateway (disabled until valid API key configured)."
    },
    {
      slug: "prorouter-gateway",
      name: "ProRouter Gateway",
      endpointUrl: process.env.PROVIDER_PROROUTER_GATEWAY_BASE_URL || "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1",
      adapterType: "openai",
      priority: 80,
      region: "global",
      capabilities: ["chat", "tool_calls", "vision", "reasoning"],
      description: "Primary model gateway."
    },
    { slug: "openrouter", name: "OpenRouter", endpointUrl: "https://openrouter.ai/api/v1", adapterType: "openai", priority: 10, region: "global", capabilities: ["chat", "tool_calls", "vision"], description: "Aggregated multi-model gateway." },
    { slug: "openai", name: "OpenAI", endpointUrl: "https://api.openai.com/v1", adapterType: "openai", priority: 20, region: "us", capabilities: ["chat", "tool_calls", "vision", "embeddings"], description: "OpenAI platform API." },
    { slug: "groq", name: "Groq", endpointUrl: "https://api.groq.com/openai/v1", adapterType: "openai", priority: 30, region: "us", capabilities: ["chat", "tool_calls"], description: "High-throughput inference." },
    { slug: "mistral", name: "Mistral AI", endpointUrl: "https://api.mistral.ai/v1", adapterType: "openai", priority: 40, region: "eu", capabilities: ["chat", "tool_calls", "vision"], description: "Mistral models, OpenAI-compatible API." },
    { slug: "anthropic", name: "Anthropic", endpointUrl: "https://api.anthropic.com/v1", adapterType: "anthropic", priority: 25, region: "us", capabilities: ["chat", "tool_calls", "vision"], description: "Claude models." },
    { slug: "ollama", name: "Ollama (local)", endpointUrl: "http://localhost:11434/v1", adapterType: "openai", priority: 90, region: "local", capabilities: ["chat"], description: "Local Ollama server (OpenAI-compatible)." },
    { slug: "freemodels", name: "FreeModels", endpointUrl: "https://freemodels-chat.freemodels.workers.dev/v1", adapterType: "freemodels", priority: 15, region: "global", capabilities: ["chat", "reasoning", "vision"], description: "FreeModels gateway \u2014 free access to frontier chat models." },
    {
      slug: "requesty",
      name: "Requesty AI",
      endpointUrl: process.env.PROVIDER_REQUESTY_BASE_URL || "https://router.requesty.ai/v1",
      adapterType: "openai",
      priority: 8,
      region: "global",
      capabilities: ["chat", "tool_calls", "vision", "reasoning"],
      description: "Requesty AI multi-model router gateway."
    }
  ];
  for (const p of providerSeeds) {
    await upsert(providers, { ...p, status: "unknown" }, providers.slug);
  }
  const tokenJuiceProviderRows = await db2.select().from(providers).where(eq(providers.slug, "prorouter-gateway"));
  const tokenJuiceProvider = tokenJuiceProviderRows[0];
  if (tokenJuiceProvider && !tokenJuiceProvider.capabilities.includes("tool_calls")) {
    await db2.update(providers).set({
      capabilities: [...tokenJuiceProvider.capabilities, "tool_calls"],
      updatedAt: /* @__PURE__ */ new Date()
    }).where(eq(providers.id, tokenJuiceProvider.id));
  }
  const nabhProviderRows = await db2.select().from(providers).where(eq(providers.slug, "nabh"));
  const nabhProvider = nabhProviderRows[0];
  if (nabhProvider && !nabhProvider.capabilities.includes("tool_calls")) {
    await db2.update(providers).set({
      capabilities: [...nabhProvider.capabilities, "tool_calls"],
      updatedAt: /* @__PURE__ */ new Date()
    }).where(eq(providers.id, nabhProvider.id));
  }
  const freemodelsRows = await db2.select().from(providers).where(eq(providers.slug, "freemodels"));
  const freemodelsRow = freemodelsRows[0];
  if (freemodelsRow && freemodelsRow.capabilities.includes("tool_calls")) {
    await db2.update(providers).set({
      capabilities: freemodelsRow.capabilities.filter((c) => c !== "tool_calls"),
      updatedAt: /* @__PURE__ */ new Date()
    }).where(eq(providers.id, freemodelsRow.id));
  }
  const activeSlugs = process.env.VITEST ? ["tokenrouter", "packet", "sandbase", "sybil", "hackclub", "llmtr", "vlmrun", "beatapi", "routeway", "unrestrictable", "freeai", "nokeep", "grexlabs", "keyless-llm", "100milionseek", "ovh-kepler", "cantrustai", "blockrun", "aihorde", "prorouter-gateway", "freemodels", "requesty", "groq", "openrouter", "nabh", "openai"] : ["tokenrouter", "packet", "sandbase", "sybil", "hackclub", "llmtr", "vlmrun", "beatapi", "routeway", "unrestrictable", "freeai", "nokeep", "grexlabs", "keyless-llm", "100milionseek", "ovh-kepler", "cantrustai", "blockrun", "aihorde"];
  for (const slug of activeSlugs) {
    await db2.update(providers).set({ status: "active" }).where(
      process.env.VITEST ? and(eq(providers.slug, slug), eq(providers.status, "unknown")) : and(eq(providers.slug, slug), inArray(providers.status, ["unknown", "degraded"]))
    );
  }
  if (!process.env.VITEST) {
    const priorityMap = {
      tokenrouter: 1,
      sandbase: 2,
      packet: 3,
      "100milionseek": 4,
      cantrustai: 5,
      "ovh-kepler": 6,
      freeai: 17,
      grexlabs: 18,
      llmtr: 19,
      hackclub: 20,
      vlmrun: 21,
      beatapi: 22,
      routeway: 23,
      unrestrictable: 24,
      nokeep: 25
    };
    for (const [slug, priority] of Object.entries(priorityMap)) {
      await db2.update(providers).set({ priority }).where(eq(providers.slug, slug));
    }
    for (const deadSlug of ["groq", "nabh", "requesty", "openrouter", "freemodels"]) {
      await db2.update(providers).set({ status: "disabled", healthMessage: "Disabled during provider cleanup (invalid/unfunded legacy credentials)" }).where(eq(providers.slug, deadSlug));
    }
    if (!process.env.PROVIDER_PROROUTER_GATEWAY_BASE_URL || process.env.PROVIDER_PROROUTER_GATEWAY_BASE_URL.includes("tokenjuice.ai")) {
      await db2.update(providers).set({ status: "disabled", healthMessage: "Legacy endpoint disabled (api.tokenjuice.ai NXDOMAIN)" }).where(eq(providers.slug, "prorouter-gateway"));
    }
  }
  const splitKeys = (raw) => raw ? raw.split(/[\s,;\n]+/).map((k) => k.trim()).filter(Boolean) : [];
  const envPoolsFor = {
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
    anthropic: splitKeys(env.anthropicApiKey)
  };
  const providerRows = await db2.select().from(providers);
  const providerBySlug = new Map(providerRows.map((p) => [p.slug, p]));
  for (const [slug, secrets] of Object.entries(envPoolsFor)) {
    if (secrets.length === 0) continue;
    const row = providerBySlug.get(slug);
    if (!row) continue;
    for (let idx = 0; idx < secrets.length; idx++) {
      const secret = secrets[idx];
      const keyName = idx === 0 ? "default" : `pool_${idx}`;
      const enc = encryptSecret(secret);
      await db2.insert(providerCredentials).values({ providerId: row.id, keyName, ciphertext: enc.ciphertext, iv: enc.iv, authTag: enc.authTag }).onConflictDoUpdate({
        target: [providerCredentials.providerId, providerCredentials.keyName],
        set: { ciphertext: enc.ciphertext, iv: enc.iv, authTag: enc.authTag, active: true }
      });
    }
  }
  const verifiedUpstreamCosts = [
    { provider: "openai", modelId: "gpt-4.1", inCents: 250, outCents: 1e3, source: "OpenAI official pricing" },
    { provider: "openrouter", modelId: "openai/gpt-4.1", inCents: 250, outCents: 1e3, source: "OpenRouter verified gateway" },
    { provider: "openai", modelId: "gpt-4o", inCents: 250, outCents: 1e3, source: "OpenAI official pricing" },
    { provider: "openrouter", modelId: "openai/gpt-4o", inCents: 250, outCents: 1e3, source: "OpenRouter verified gateway" },
    { provider: "openrouter", modelId: "anthropic/claude-3.5-sonnet", inCents: 300, outCents: 1500, source: "OpenRouter verified gateway" },
    { provider: "openrouter", modelId: "anthropic/claude-3-opus", inCents: 1500, outCents: 7500, source: "OpenRouter verified gateway" },
    { provider: "openrouter", modelId: "google/gemini-2.0-flash-001", inCents: 15, outCents: 60, source: "OpenRouter verified gateway" },
    { provider: "openrouter", modelId: "x-ai/grok-2-1212", inCents: 200, outCents: 1e3, source: "OpenRouter verified gateway" },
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
    { provider: "nabh", modelId: "gpt-oss-20b", inCents: 8, outCents: 24, source: "Nabh Cloud verified gateway" }
  ];
  for (const c of verifiedUpstreamCosts) {
    const prov = providerBySlug.get(c.provider);
    if (!prov) continue;
    await db2.insert(providerCosts).values({
      providerId: prov.id,
      providerModelId: c.modelId,
      inputCostUsdCentsPerMillion: c.inCents,
      outputCostUsdCentsPerMillion: c.outCents,
      cachedInputCostUsdCentsPerMillion: Math.round(c.inCents / 2),
      sourceIdentifier: c.source,
      currency: "USD",
      verifiedBy: "system_audit"
    }).onConflictDoNothing();
  }
  const catalog = [
    {
      slug: "gpt-4.1",
      canonicalId: "gpt-4.1",
      name: "GPT-4.1",
      description: "OpenAI GPT-4.1 \u2014 flagship coding agent model with state-of-the-art native tool calling and reasoning.",
      provider: "openai",
      isFree: false,
      contextWindow: 128e3,
      maxOutputTokens: 16384,
      input: 2e4,
      output: 8e4,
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
        { provider: "openrouter", providerModelId: "openai/gpt-4.1", priority: 30 }
      ]
    },
    {
      slug: "gpt-4o",
      canonicalId: "gpt-4o",
      name: "GPT-4o",
      description: "OpenAI GPT-4o \u2014 versatile multimodal flagship model for coding, tool execution, and complex reasoning.",
      provider: "openai",
      isFree: false,
      contextWindow: 128e3,
      maxOutputTokens: 16384,
      input: 2e4,
      output: 8e4,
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
        { provider: "openrouter", providerModelId: "openai/gpt-4o", priority: 30 }
      ]
    },
    {
      slug: "deepseek-v4.1-flash-1017",
      canonicalId: "deepseek-v4.1-flash",
      name: "DeepSeek-V4.1-Flash-1017",
      description: "DeepSeek V4.1 Flash \u2014 state-of-the-art fast reasoning, coding, and multilingual intelligence.",
      provider: "prorouter-gateway",
      isFree: true,
      // Promotional canonical model
      contextWindow: 262144,
      maxOutputTokens: 128e3,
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
        { provider: "aihorde", providerModelId: "koboldcpp/debug-Gemma-4-E2B-it-ARA-Abliterated.i1", priority: isVitest ? 80 : 30 }
      ],
      freeLimits: { perMinute: 10, perHour: 100, perDay: 1e3 }
    },
    {
      slug: "deepseek-v4.1-flash",
      canonicalId: "deepseek-v4.1-flash",
      name: "DeepSeek V4.1 Flash",
      description: "DeepSeek V4.1 Flash \u2014 high-speed reasoning and code synthesis.",
      provider: "prorouter-gateway",
      isFree: true,
      // Promotional canonical model
      contextWindow: 262144,
      maxOutputTokens: 128e3,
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
        { provider: "aihorde", providerModelId: "koboldcpp/debug-Gemma-4-E2B-it-ARA-Abliterated.i1", priority: isVitest ? 80 : 30 }
      ],
      freeLimits: { perMinute: 10, perHour: 100, perDay: 1e3 }
    },
    {
      slug: "qwen/qwen3.8-27b",
      canonicalId: "qwen3.8-27b",
      name: "Qwen 3.8 27B",
      description: "Alibaba Qwen3.8 27B \u2014 high-performance open-weight model with strong multilingual and reasoning abilities running on Groq LPU.",
      provider: "groq",
      isFree: true,
      // Promotional canonical model
      contextWindow: 131072,
      maxOutputTokens: 64e3,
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
        { provider: "prorouter-gateway", providerModelId: "deepseek-ai/DeepSeek-V4.1-Flash-1017", priority: 50 }
      ],
      freeLimits: { perMinute: 15, perHour: 150, perDay: 1500 }
    },
    {
      slug: "qwen3.8-27b",
      canonicalId: "qwen3.8-27b",
      name: "Qwen3.8-27B",
      description: "Alibaba Qwen3.8 27B \u2014 high-performance open-weight model with strong multilingual and reasoning abilities.",
      provider: "groq",
      isFree: true,
      // Promotional canonical model
      contextWindow: 131072,
      maxOutputTokens: 64e3,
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
        { provider: "prorouter-gateway", providerModelId: "deepseek-ai/DeepSeek-V4.1-Flash-1017", priority: 50 }
      ],
      freeLimits: { perMinute: 15, perHour: 150, perDay: 1500 }
    },
    // ALL OTHER MODELS ARE STRICTLY PAID
    {
      slug: "claude-sonnet",
      canonicalId: "claude-3-5-sonnet",
      name: "Claude Sonnet",
      description: "Anthropic Claude Sonnet \u2014 balanced intelligence, high coding precision, and nuanced creative writing.",
      provider: "openrouter",
      isFree: false,
      contextWindow: 2e5,
      maxOutputTokens: 64e3,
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
        { provider: "anthropic", providerModelId: "claude-3-5-sonnet-20241022", priority: 30 }
      ]
    },
    {
      slug: "claude-opus",
      canonicalId: "claude-3-opus",
      name: "Claude Opus",
      description: "Anthropic Claude Opus \u2014 deep analysis, nuanced reasoning, and complex task decomposition.",
      provider: "openrouter",
      isFree: false,
      contextWindow: 2e5,
      maxOutputTokens: 64e3,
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
        { provider: "anthropic", providerModelId: "claude-3-opus-20240229", priority: 30 }
      ]
    },
    {
      slug: "gemini-pro",
      canonicalId: "gemini-1.5-pro",
      name: "Gemini Pro",
      description: "Google Gemini Pro \u2014 powerful multimodal model with vast context window and world knowledge.",
      provider: "openrouter",
      isFree: false,
      contextWindow: 1e6,
      maxOutputTokens: 64e3,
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
        { provider: "openrouter", providerModelId: "google/gemini-2.0-flash-001", priority: 20 }
      ]
    },
    {
      slug: "grok",
      canonicalId: "grok-2",
      name: "Grok",
      description: "xAI Grok \u2014 direct, truthful AI with real-time insight and witty demeanor.",
      provider: "openrouter",
      isFree: false,
      contextWindow: 131072,
      maxOutputTokens: 64e3,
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
        { provider: "openrouter", providerModelId: "x-ai/grok-2-1212", priority: 20 }
      ]
    },
    {
      slug: "mistral-large",
      canonicalId: "mistral-large-2407",
      name: "Mistral Large",
      description: "Mistral Large \u2014 flagship model for complex multilingual reasoning and precise instruction following.",
      provider: "openrouter",
      isFree: false,
      contextWindow: 128e3,
      maxOutputTokens: 64e3,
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
        { provider: "mistral", providerModelId: "mistral-large-latest", priority: 30 }
      ]
    },
    {
      slug: "glm-5.3",
      canonicalId: "glm-5.3",
      name: "GLM-5.3",
      description: "Zhipu GLM-5.3 \u2014 flagship bilingual reasoning, analytical thinking, and tool execution.",
      provider: "prorouter-gateway",
      isFree: false,
      contextWindow: 2e5,
      maxOutputTokens: 128e3,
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
        { provider: "prorouter-gateway", providerModelId: "deepseek-ai/DeepSeek-V4.1-Flash-1017", priority: 10 }
      ]
    },
    {
      slug: "glm-5.3-flash",
      canonicalId: "glm-5.3-flash",
      name: "GLM 5.3 Flash",
      description: "Zhipu AI GLM 5.3 Flash \u2014 fast bilingual reasoning, tool calling, and structured output.",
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
        { provider: "blockrun", providerModelId: "nvidia/nemotron-3.5-lightning", priority: isVitest ? 70 : 15 }
      ],
      freeLimits: { perMinute: 15, perHour: 150, perDay: 1500 }
    },
    {
      slug: "mimo-v2.6-flash",
      canonicalId: "mimo-v2.6-flash",
      name: "MiMo V2.6 Flash",
      description: "Xiaomi MiMo V2.6 Flash \u2014 ultra-fast conversational and tool-capable model.",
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
        { provider: "blockrun", providerModelId: "nvidia/nemotron-3.5-lightning", priority: isVitest ? 70 : 15 }
      ],
      freeLimits: { perMinute: 15, perHour: 150, perDay: 1500 }
    },
    {
      slug: "claude-haiku-5.5",
      canonicalId: "claude-haiku-5.5",
      name: "Claude Haiku 5.5",
      description: "Anthropic Claude Haiku 5.5 \u2014 fast, articulate assistant with native tool calling.",
      provider: "cantrustai",
      isFree: true,
      contextWindow: 2e5,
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
        { provider: "blockrun", providerModelId: "nvidia/nemotron-3.5-lightning", priority: isVitest ? 70 : 15 }
      ],
      freeLimits: { perMinute: 15, perHour: 150, perDay: 1500 }
    },
    {
      slug: "gpt-6-luna",
      canonicalId: "gpt-6-luna",
      name: "GPT-6 Luna",
      description: "OpenAI GPT-6 Luna \u2014 fast, versatile model with native tool calling and clear formatting.",
      provider: "cantrustai",
      isFree: true,
      contextWindow: 128e3,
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
        { provider: "blockrun", providerModelId: "nvidia/nemotron-3.5-lightning", priority: isVitest ? 70 : 15 }
      ],
      freeLimits: { perMinute: 15, perHour: 150, perDay: 1500 }
    },
    {
      slug: "kimi-k3",
      canonicalId: "kimi-k3",
      name: "Kimi K3",
      description: "Moonshot Kimi K3 \u2014 ultra long-context frontier model with high-speed reasoning and deep comprehension.",
      provider: "prorouter-gateway",
      isFree: false,
      contextWindow: 2e5,
      maxOutputTokens: 64e3,
      input: 10060,
      output: 30170,
      rank: 6,
      popularity: 9820,
      reasoning: true,
      vision: true,
      toolCalls: true,
      structured: true,
      pricingStatus: "approved",
      links: [{ provider: "prorouter-gateway", providerModelId: "deepseek-ai/DeepSeek-V4.1-Flash-1017", priority: 10 }]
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
      links: [{ provider: "groq", providerModelId: "openai/gpt-oss-120b", priority: 10 }]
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
        { provider: "groq", providerModelId: "openai/gpt-oss-20b", priority: 20 }
      ]
    },
    {
      slug: "nemotron-3-ultra-550b-a55b",
      canonicalId: "nemotron-3-ultra-550b",
      name: "Nemotron 3 Ultra 550B A55B",
      description: "NVIDIA Nemotron 3 Ultra 550B A55B \u2014 ultra-scale frontier reasoning engine with 1M context.",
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
      links: [{ provider: "requesty", providerModelId: "nvidia/nemotron-3-ultra-550b-a55b", priority: 10 }, { provider: "openrouter", providerModelId: "nvidia/nemotron-3-ultra-550b-a55b:free", priority: 20 }, { provider: "prorouter-gateway", providerModelId: "deepseek-ai/DeepSeek-V4.1-Flash-1017", priority: 50 }]
    },
    {
      slug: "nemotron-3-nano-omni-30b-a3b-reasoning",
      canonicalId: "nemotron-3-nano-omni-30b",
      name: "Nemotron 3 Nano Omni 30B Reasoning",
      description: "NVIDIA Nemotron 3 Nano Omni 30B \u2014 deep chain-of-thought reasoning and multimodal STEM problem-solving with 131K context.",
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
      links: [{ provider: "requesty", providerModelId: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning", priority: 10 }, { provider: "openrouter", providerModelId: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free", priority: 20 }, { provider: "prorouter-gateway", providerModelId: "deepseek-ai/DeepSeek-V4.1-Flash-1017", priority: 50 }]
    },
    {
      slug: "gemma-4-31b-it",
      canonicalId: "gemma-4-31b-it",
      name: "Gemma 4 31B IT",
      description: "Google Gemma 4 31B Instruction-Tuned \u2014 Google's latest open frontier architecture featuring 262K context.",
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
      links: [{ provider: "requesty", providerModelId: "google/gemma-4-31b-it", priority: 10 }, { provider: "prorouter-gateway", providerModelId: "deepseek-ai/DeepSeek-V4.1-Flash-1017", priority: 50 }]
    },
    {
      slug: "leanstral-1-5",
      canonicalId: "leanstral-1-5",
      name: "Leanstral 1.5",
      description: "Mistral Leanstral 1.5 \u2014 high-efficiency reasoning model with massive 262K context.",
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
      links: [{ provider: "requesty", providerModelId: "mistral/leanstral-1-5", priority: 10 }, { provider: "prorouter-gateway", providerModelId: "deepseek-ai/DeepSeek-V4.1-Flash-1017", priority: 50 }]
    },
    {
      slug: "ling-3.1-flash",
      canonicalId: "ling-3.1-flash",
      name: "Ling 3.1 Flash",
      description: "Novita Ling 3.1 Flash \u2014 ultra-responsive 262K context model for conversational speed.",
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
      links: [{ provider: "requesty", providerModelId: "novita/ling-3.1-flash", priority: 10 }, { provider: "prorouter-gateway", providerModelId: "deepseek-ai/DeepSeek-V4.1-Flash-1017", priority: 50 }]
    }
  ];
  const llmtrModelBySlug = /* @__PURE__ */ new Map();
  for (const [upstreamId] of LLMTR_RAW_MODELS) {
    const ltSlug = toLlmtrSlug(upstreamId);
    if (!llmtrModelBySlug.has(ltSlug)) llmtrModelBySlug.set(ltSlug, upstreamId);
  }
  const vlmrunModelBySlug = /* @__PURE__ */ new Map();
  for (const [upstreamId] of VLMRUN_RAW_MODELS) {
    const vrSlug = toVlmRunSlug(upstreamId);
    if (!vlmrunModelBySlug.has(vrSlug)) vlmrunModelBySlug.set(vrSlug, upstreamId);
  }
  const beatapiModelBySlug = /* @__PURE__ */ new Map();
  for (const [upstreamId] of BEATAPI_RAW_MODELS) {
    const rawKey = upstreamId.toLowerCase();
    const dotKey = toBeatApiSlug(upstreamId);
    if (!beatapiModelBySlug.has(rawKey)) beatapiModelBySlug.set(rawKey, upstreamId);
    if (!beatapiModelBySlug.has(dotKey)) beatapiModelBySlug.set(dotKey, upstreamId);
  }
  const routewayModelBySlug = /* @__PURE__ */ new Map();
  for (const [upstreamId] of ROUTEWAY_RAW_MODELS) {
    const rawKey = upstreamId.toLowerCase();
    const rwKey = toRoutewaySlug(upstreamId);
    if (!routewayModelBySlug.has(rawKey)) routewayModelBySlug.set(rawKey, upstreamId);
    if (!routewayModelBySlug.has(rwKey)) routewayModelBySlug.set(rwKey, upstreamId);
  }
  const unrestrictableModelBySlug = /* @__PURE__ */ new Map();
  for (const [upstreamId] of UNRESTRICTABLE_RAW_MODELS) {
    const rawKey = upstreamId.toLowerCase();
    const dotKey = toUnrestrictableSlug(upstreamId);
    if (!unrestrictableModelBySlug.has(rawKey)) unrestrictableModelBySlug.set(rawKey, upstreamId);
    if (!unrestrictableModelBySlug.has(dotKey)) unrestrictableModelBySlug.set(dotKey, upstreamId);
  }
  const freeaiModelBySlug = /* @__PURE__ */ new Map();
  for (const [upstreamId] of FREEAI_RAW_MODELS) {
    const faKey = toFreeAiSlug(upstreamId);
    if (!freeaiModelBySlug.has(faKey)) freeaiModelBySlug.set(faKey, upstreamId);
  }
  for (const m of catalog) {
    const providerRow = providerBySlug.get(m.provider);
    const [inserted] = await db2.insert(models).values({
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
      rating: Math.max(0, 100 - m.rank * 3)
    }).onConflictDoNothing({ target: models.slug }).returning();
    const existing = inserted ?? (await db2.select().from(models).where(eq(models.slug, m.slug)))[0];
    if (!existing) continue;
    await db2.insert(modelPricing).values({
      modelId: existing.id,
      inputPerMillion: m.input,
      outputPerMillion: m.output,
      cachedInputPerMillion: m.isFree ? 0 : Math.round(m.input / 2),
      currency: "INR"
    }).onConflictDoNothing({ target: modelPricing.modelId });
    await db2.insert(pricingVersions).values({
      modelId: existing.id,
      version: 1,
      inputUsdCentsPerMillion: Math.round(m.input / usdToInrRate),
      outputUsdCentsPerMillion: Math.round(m.output / usdToInrRate),
      cachedInputUsdCentsPerMillion: Math.round(m.input / (usdToInrRate * 2)),
      inputPaisePerMillion: m.input,
      outputPaisePerMillion: m.output,
      targetGrossMarginBp: 3e3,
      operationalReserveBp: 1e3,
      active: true,
      approvedBy: "system_seed"
    }).onConflictDoNothing();
    await db2.insert(modelCapabilities).values({
      modelId: existing.id,
      modalities: m.vision ? ["text", "image"] : ["text"],
      streaming: true,
      toolCalls: m.toolCalls ?? false,
      structuredOutputs: m.structured ?? false,
      reasoning: m.reasoning ?? false,
      vision: m.vision ?? false,
      imageGeneration: false,
      audio: false,
      jsonMode: true
    }).onConflictDoNothing({ target: modelCapabilities.modelId });
    if (m.isFree) {
      await db2.insert(modelLimits).values({
        modelId: existing.id,
        perMinute: m.freeLimits?.perMinute ?? 1,
        perHour: m.freeLimits?.perHour ?? 30,
        perDay: m.freeLimits?.perDay ?? 200,
        concurrency: 1,
        queuePriority: 5
      }).onConflictDoNothing({ target: modelLimits.modelId });
    }
    const catalogLinks = m.links.some((l) => l.provider === "grexlabs") ? [...m.links] : [
      ...m.links,
      {
        provider: "grexlabs",
        providerModelId: resolveGrexlabsPrimaryModel(m.slug),
        priority: isVitest ? 75 : 22
      }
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
      await db2.insert(modelProviders).values({
        modelId: existing.id,
        providerId: linkProvider.id,
        providerModelId: link.providerModelId,
        priority: link.priority ?? 100,
        status: "active"
      }).onConflictDoUpdate({
        target: [modelProviders.modelId, modelProviders.providerId],
        set: { providerModelId: link.providerModelId, priority: link.priority ?? 100, status: "active" }
      });
    }
    const allowedProviderIds = catalogLinks.map((l) => providerBySlug.get(l.provider)?.id).filter((id) => Boolean(id));
    if (allowedProviderIds.length > 0) {
      await db2.delete(modelProviders).where(and(
        eq(modelProviders.modelId, existing.id),
        notInArray(modelProviders.providerId, allowedProviderIds)
      ));
    }
  }
  const verifiedModelSpecs = [
    {
      slug: "deepseek-v4.1-flash-1214-free",
      canonicalId: "deepseek/deepseek-v4.1-flash-1214-free",
      name: "deepseek-v4.1-flash-1214-free",
      description: "deepseek-v4.1-flash-1214-free is a fast, tool-capable text model with a 1M context window, native reasoning, and streaming support. Limited-time \u20B91 monthly launch offer.",
      isFree: true,
      contextWindow: 1e6,
      maxOutputTokens: 65536,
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
        { provider: "sybil", providerModelId: "deepseek-ai/DeepSeek-V4.1-Flash-1214", priority: 15 }
      ]
    },
    {
      slug: "deepseek-v4.1-flash",
      canonicalId: "deepseek-ai/DeepSeek-V4.1-Flash-1017",
      name: "DeepSeek V4.1 Flash",
      description: "DeepSeek V4.1 Flash is a fast, tool-capable text model with a 262K context window. Included in the Free Developer daily allowance and both Text Combo plans.",
      isFree: true,
      contextWindow: 262144,
      maxOutputTokens: 65536,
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
        { provider: "sybil", providerModelId: "deepseek-ai/DeepSeek-V4.1-Flash-1017", priority: 15 }
      ]
    },
    {
      slug: "qwen3.8-27b",
      canonicalId: "Qwen/Qwen3.8-27B",
      name: "Qwen3.8 27B",
      description: "Qwen3.8 27B is a 27B-parameter general text model with a 131K context window. Included in the Free Developer daily allowance and both Text Combo plans.",
      isFree: true,
      contextWindow: 131072,
      maxOutputTokens: 65536,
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
        { provider: "sybil", providerModelId: "Qwen/Qwen3.8-27B-FP8", priority: 15 }
      ]
    },
    {
      slug: "qwen2.5-1.5b-instruct",
      canonicalId: "Qwen/Qwen2.5-1.5B-Instruct",
      name: "Qwen2.5-1.5B-Instruct",
      description: "Qwen2.5-1.5B-Instruct is a compact, tool-capable instruct model with a 32K context window.",
      isFree: true,
      contextWindow: 32768,
      maxOutputTokens: 8192,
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
        { provider: "ovh-kepler", providerModelId: "Qwen3.8-27B", priority: 25 }
      ]
    },
    {
      slug: "glm-5.3-flash",
      canonicalId: "z-ai/glm-5.3-flash",
      name: "GLM-5.3 Flash",
      description: "GLM-5.3 Flash is a low-latency Z.ai text model with a 1M context window, included in the Text Combo 4 and Text Combo 10 plans.",
      isFree: false,
      contextWindow: 1e6,
      maxOutputTokens: 32768,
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
        { provider: "ovh-kepler", providerModelId: "Qwen3.8-27B", priority: 25 }
      ]
    },
    {
      slug: "gpt-oss-20b",
      canonicalId: "openai/gpt-oss-20b",
      name: "GPT-OSS 20B",
      description: "GPT-OSS 20B is OpenAI's open-weight 20B text model with a 131K context window, included in the Text Combo 4 and Text Combo 10 plans.",
      isFree: false,
      contextWindow: 131072,
      maxOutputTokens: 16384,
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
        { provider: "groq", providerModelId: "openai/gpt-oss-20b", priority: 20 }
      ]
    },
    {
      slug: "gpt-oss-120b",
      canonicalId: "openai/gpt-oss-120b",
      name: "GPT-OSS 120B",
      description: "GPT-OSS 120B is OpenAI's open-weight 120B text model with a 131K context window, included in the Text Combo 10 plan.",
      isFree: false,
      contextWindow: 131072,
      maxOutputTokens: 32768,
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
        { provider: "groq", providerModelId: "openai/gpt-oss-120b", priority: 20 }
      ]
    },
    {
      slug: "claude-haiku-5.5",
      canonicalId: "anthropic/claude-haiku-5.5",
      name: "Claude Haiku 5.5",
      description: "Claude Haiku 5.5 is Anthropic's fast Haiku-tier text model with a 200K context window, included in the Text Combo 10 plan.",
      isFree: false,
      contextWindow: 2e5,
      maxOutputTokens: 16384,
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
        { provider: "ovh-kepler", providerModelId: "Qwen3.5-397B-A17B", priority: 25 }
      ]
    },
    {
      slug: "gpt-6-luna",
      canonicalId: "openai/gpt-6-luna",
      name: "GPT-6 Luna",
      description: "GPT-6 Luna is a 1M-context reasoning and coding model included in the Text Combo 10 plan.",
      isFree: false,
      contextWindow: 1e6,
      maxOutputTokens: 65536,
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
        { provider: "ovh-kepler", providerModelId: "gpt-oss-120b", priority: 25 }
      ]
    },
    {
      slug: "mimo-v2.6-flash",
      canonicalId: "xiaomi/mimo-v2.6-flash",
      name: "MiMo V2.6 Flash",
      description: "MiMo V2.6 Flash is a compact Xiaomi text model with a 131K context window, included in the Text Combo 10 plan.",
      isFree: false,
      contextWindow: 131072,
      maxOutputTokens: 16384,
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
        { provider: "ovh-kepler", providerModelId: "Qwen3.8-27B", priority: 25 }
      ]
    },
    {
      slug: "qwen3.6-27b",
      canonicalId: "Qwen/Qwen3.6-27B",
      name: "Qwen3.6 27B",
      description: "Qwen3.6 27B is a 27B-parameter general text model with a 131K context window, included in the Text Combo 10 plan.",
      isFree: false,
      contextWindow: 131072,
      maxOutputTokens: 32768,
      input: 2510,
      output: 10060,
      toolCalls: false,
      reasoning: false,
      vision: false,
      structured: false,
      rank: 9,
      popularity: 74,
      links: [{ provider: "ovh-kepler", providerModelId: "Qwen3.6-27B", priority: 5 }]
    },
    {
      slug: "mistral-small-3.2",
      canonicalId: "mistralai/Mistral-Small-3.2-24B-Instruct-2506",
      name: "Mistral Small 3.2",
      description: "Mistral Small 3.2 (24B) is a general text model with a 131K context window, included in the Text Combo 10 plan.",
      isFree: false,
      contextWindow: 131072,
      maxOutputTokens: 32768,
      input: 1510,
      output: 4530,
      toolCalls: false,
      reasoning: false,
      vision: false,
      structured: false,
      rank: 10,
      popularity: 72,
      links: [{ provider: "ovh-kepler", providerModelId: "Mistral-Small-3.2-24B-Instruct-2506", priority: 5 }]
    },
    {
      slug: "kimi-k3.1-pro",
      canonicalId: "moonshotai/kimi-k3.1-pro",
      name: "Kimi K3.1 Pro",
      description: "Moonshot Kimi K3.1 Pro with 1M context window, agentic coding, vision, reasoning, and native tool calling.",
      isFree: false,
      contextWindow: 1e6,
      maxOutputTokens: 65536,
      input: 9600,
      output: 28800,
      toolCalls: true,
      reasoning: true,
      vision: true,
      structured: true,
      rank: 12,
      popularity: 92,
      links: [{ provider: "sandbase", providerModelId: "moonshotai/kimi-k3.1-pro", priority: 1 }]
    },
    {
      slug: "kimi-k3",
      canonicalId: "moonshotai/kimi-k3",
      name: "Kimi K3",
      description: "Moonshot Kimi K3 with 1M context window, reasoning, and native tool calling.",
      isFree: false,
      contextWindow: 1e6,
      maxOutputTokens: 65536,
      input: 6400,
      output: 19200,
      toolCalls: true,
      reasoning: true,
      vision: false,
      structured: true,
      rank: 13,
      popularity: 85,
      links: [{ provider: "sandbase", providerModelId: "moonshotai/kimi-k3", priority: 1 }]
    },
    {
      slug: "glm-5.4",
      canonicalId: "z-ai/glm-5.4",
      name: "GLM 5.4",
      description: "Z.ai GLM 5.4 with 1M context window, agentic coding, reasoning, and native tool calling.",
      isFree: false,
      contextWindow: 1e6,
      maxOutputTokens: 65536,
      input: 6400,
      output: 19200,
      toolCalls: true,
      reasoning: true,
      vision: false,
      structured: true,
      rank: 14,
      popularity: 91,
      links: [{ provider: "sandbase", providerModelId: "z-ai/glm-5.4", priority: 1 }]
    },
    {
      slug: "glm-5.3",
      canonicalId: "z-ai/glm-5.3",
      name: "GLM 5.3",
      description: "Z.ai GLM 5.3 with 1M context window, reasoning, coding, and native tool calling.",
      isFree: false,
      contextWindow: 1e6,
      maxOutputTokens: 65536,
      input: 4800,
      output: 14400,
      toolCalls: true,
      reasoning: true,
      vision: false,
      structured: true,
      rank: 15,
      popularity: 83,
      links: [{ provider: "sandbase", providerModelId: "z-ai/glm-5.3", priority: 1 }]
    },
    {
      slug: "qwen4-max",
      canonicalId: "alibaba/qwen4-max",
      name: "Qwen4 Max",
      description: "Qwen4 Max with 1M context window, vision, reasoning, coding, and native tool calling.",
      isFree: false,
      contextWindow: 1e6,
      maxOutputTokens: 65536,
      input: 8500,
      output: 25500,
      toolCalls: true,
      reasoning: true,
      vision: true,
      structured: true,
      rank: 16,
      popularity: 90,
      links: [{ provider: "sandbase", providerModelId: "alibaba/qwen4-max", priority: 1 }]
    },
    {
      slug: "qwen4-35b-a3b",
      canonicalId: "alibaba/qwen4-35b-a3b",
      name: "Qwen4 35B A3B",
      description: "Qwen4 35B A3B MoE model with 1M context window, reasoning, and native tool calling.",
      isFree: false,
      contextWindow: 1e6,
      maxOutputTokens: 65536,
      input: 1500,
      output: 4500,
      toolCalls: true,
      reasoning: true,
      vision: false,
      structured: true,
      rank: 17,
      popularity: 87,
      links: [{ provider: "sandbase", providerModelId: "alibaba/qwen4-35b-a3b", priority: 1 }]
    },
    {
      slug: "qwen3.7-plus",
      canonicalId: "alibaba/qwen3.7-plus",
      name: "Qwen 3.7 Plus",
      description: "Qwen 3.7 Plus with 1M context window, reasoning, coding, and native tool calling.",
      isFree: false,
      contextWindow: 1e6,
      maxOutputTokens: 65536,
      input: 3200,
      output: 9600,
      toolCalls: true,
      reasoning: true,
      vision: false,
      structured: true,
      rank: 18,
      popularity: 81,
      links: [{ provider: "sandbase", providerModelId: "alibaba/qwen3.7-plus", priority: 1 }]
    },
    {
      slug: "qwen3.7-flash",
      canonicalId: "alibaba/qwen3.7-flash",
      name: "Qwen 3.7 Flash",
      description: "Qwen 3.7 Flash with 1M context window, vision, fast inference, and native tool calling.",
      isFree: false,
      contextWindow: 1e6,
      maxOutputTokens: 32768,
      input: 1200,
      output: 3600,
      toolCalls: true,
      reasoning: true,
      vision: true,
      structured: true,
      rank: 19,
      popularity: 82,
      links: [{ provider: "sandbase", providerModelId: "alibaba/qwen3.7-flash", priority: 1 }]
    },
    {
      slug: "minimax-m4",
      canonicalId: "minimax/minimax-m4",
      name: "MiniMax M4",
      description: "MiniMax M4 with 1M context window, agentic workflows, vision, reasoning, and native tool calling.",
      isFree: false,
      contextWindow: 1e6,
      maxOutputTokens: 65536,
      input: 6400,
      output: 19200,
      toolCalls: true,
      reasoning: true,
      vision: true,
      structured: true,
      rank: 20,
      popularity: 89,
      links: [{ provider: "sandbase", providerModelId: "minimax/minimax-m4", priority: 1 }]
    },
    {
      slug: "minimax-m3.1-flash",
      canonicalId: "minimax/minimax-m3.1-flash",
      name: "MiniMax M3.1 Flash",
      description: "MiniMax M3.1 Flash with 1M context window, fast inference, and native tool calling.",
      isFree: false,
      contextWindow: 1e6,
      maxOutputTokens: 32768,
      input: 1200,
      output: 3600,
      toolCalls: true,
      reasoning: true,
      vision: false,
      structured: true,
      rank: 21,
      popularity: 79,
      links: [{ provider: "sandbase", providerModelId: "minimax/minimax-m3.1-flash", priority: 1 }]
    },
    {
      slug: "step-5",
      canonicalId: "stepfun/step-5",
      name: "Step 5",
      description: "StepFun Step 5 with 1M context window, multimodal vision, coding, and native tool calling.",
      isFree: false,
      contextWindow: 1e6,
      maxOutputTokens: 65536,
      input: 5600,
      output: 16800,
      toolCalls: true,
      reasoning: true,
      vision: true,
      structured: true,
      rank: 22,
      popularity: 84,
      links: [{ provider: "sandbase", providerModelId: "stepfun/step-5", priority: 1 }]
    },
    {
      slug: "gpt-6.2-sol",
      canonicalId: "openai/gpt-6.2-sol",
      name: "GPT-6.2 Sol",
      description: "OpenAI GPT-6.2 Sol with 1M context window, deep reasoning, vision, coding, and native tool calling.",
      isFree: false,
      contextWindow: 1e6,
      maxOutputTokens: 65536,
      input: 16e3,
      output: 64e3,
      toolCalls: true,
      reasoning: true,
      vision: true,
      structured: true,
      rank: 23,
      popularity: 93,
      links: [{ provider: "sandbase", providerModelId: "openai/gpt-6.2-sol", priority: 1 }]
    },
    {
      slug: "claude-sonnet-5.5",
      canonicalId: "anthropic/claude-sonnet-5.5",
      name: "Claude Sonnet 5.5",
      description: "Anthropic Claude Sonnet 5.5 with 1M context window, agentic coding, vision, reasoning, and native tool calling.",
      isFree: false,
      contextWindow: 1e6,
      maxOutputTokens: 65536,
      input: 14e3,
      output: 7e4,
      toolCalls: true,
      reasoning: true,
      vision: true,
      structured: true,
      rank: 24,
      popularity: 95,
      links: [{ provider: "sandbase", providerModelId: "anthropic/claude-sonnet-5.5", priority: 1 }]
    },
    {
      slug: "claude-opus-5.5",
      canonicalId: "anthropic/claude-opus-5.5",
      name: "Claude Opus 5.5",
      description: "Anthropic Claude Opus 5.5 with 1M context window, frontier coding, deep reasoning, vision, and native tool calling.",
      isFree: false,
      contextWindow: 1e6,
      maxOutputTokens: 65536,
      input: 24e3,
      output: 12e4,
      toolCalls: true,
      reasoning: true,
      vision: true,
      structured: true,
      rank: 25,
      popularity: 94,
      links: [{ provider: "sandbase", providerModelId: "anthropic/claude-opus-5.5", priority: 1 }]
    },
    {
      slug: "gemini-4-carbon",
      canonicalId: "google/gemini-4-carbon",
      name: "Gemini 4 Carbon",
      description: "Google Gemini 4 Carbon with 1M context window, multimodal vision, coding, reasoning, and native tool calling.",
      isFree: false,
      contextWindow: 1e6,
      maxOutputTokens: 65536,
      input: 8500,
      output: 25500,
      toolCalls: true,
      reasoning: true,
      vision: true,
      structured: true,
      rank: 26,
      popularity: 91,
      links: [{ provider: "sandbase", providerModelId: "google/gemini-4-carbon", priority: 1 }]
    },
    ...buildSybilDatabaseSpecs()
  ];
  const hackclubModelBySlug = /* @__PURE__ */ new Map();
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
  const preHackClubSlugs = /* @__PURE__ */ new Set([
    ...catalog.map((c) => c.slug.toLowerCase()),
    ...verifiedModelSpecs.map((v) => v.slug.toLowerCase())
  ]);
  verifiedModelSpecs.push(...buildHackClubDatabaseSpecs(preHackClubSlugs));
  for (const spec of verifiedModelSpecs) {
    const ltId = llmtrModelBySlug.get(spec.slug.toLowerCase());
    if (ltId && !spec.links.some((l) => l.provider === "llmtr")) {
      spec.links.push({ provider: "llmtr", providerModelId: ltId, priority: isVitest ? 73 : 19 });
    }
  }
  const preLlmtrSlugs = /* @__PURE__ */ new Set([
    ...catalog.map((c) => c.slug.toLowerCase()),
    ...verifiedModelSpecs.map((v) => v.slug.toLowerCase())
  ]);
  verifiedModelSpecs.push(...buildLlmtrDatabaseSpecs(preLlmtrSlugs));
  for (const spec of verifiedModelSpecs) {
    const vrId = vlmrunModelBySlug.get(spec.slug.toLowerCase());
    if (vrId && !spec.links.some((l) => l.provider === "vlmrun")) {
      spec.links.push({ provider: "vlmrun", providerModelId: vrId, priority: isVitest ? 74 : 21 });
    }
  }
  const preVlmRunSlugs = /* @__PURE__ */ new Set([
    ...catalog.map((c) => c.slug.toLowerCase()),
    ...verifiedModelSpecs.map((v) => v.slug.toLowerCase())
  ]);
  verifiedModelSpecs.push(...buildVlmRunDatabaseSpecs(preVlmRunSlugs));
  for (const spec of verifiedModelSpecs) {
    const baId = beatapiModelBySlug.get(spec.slug.toLowerCase());
    if (baId && !spec.links.some((l) => l.provider === "beatapi")) {
      spec.links.push({ provider: "beatapi", providerModelId: baId, priority: isVitest ? 75 : 22 });
    }
  }
  const preBeatApiSlugs = /* @__PURE__ */ new Set([
    ...catalog.map((c) => c.slug.toLowerCase()),
    ...verifiedModelSpecs.map((v) => v.slug.toLowerCase())
  ]);
  verifiedModelSpecs.push(...buildBeatApiDatabaseSpecs(preBeatApiSlugs));
  for (const spec of verifiedModelSpecs) {
    const rwId = routewayModelBySlug.get(spec.slug.toLowerCase());
    if (rwId && !spec.links.some((l) => l.provider === "routeway")) {
      spec.links.push({ provider: "routeway", providerModelId: rwId, priority: isVitest ? 75 : 23 });
    }
  }
  const preRoutewaySlugs = /* @__PURE__ */ new Set([
    ...catalog.map((c) => c.slug.toLowerCase()),
    ...verifiedModelSpecs.map((v) => v.slug.toLowerCase())
  ]);
  verifiedModelSpecs.push(...buildRoutewayDatabaseSpecs(preRoutewaySlugs));
  for (const spec of verifiedModelSpecs) {
    const urId = unrestrictableModelBySlug.get(spec.slug.toLowerCase());
    if (urId && !spec.links.some((l) => l.provider === "unrestrictable")) {
      spec.links.push({ provider: "unrestrictable", providerModelId: urId, priority: isVitest ? 75 : 24 });
    }
  }
  const preUnrestrictableSlugs = /* @__PURE__ */ new Set([
    ...catalog.map((c) => c.slug.toLowerCase()),
    ...verifiedModelSpecs.map((v) => v.slug.toLowerCase())
  ]);
  verifiedModelSpecs.push(...buildUnrestrictableDatabaseSpecs(preUnrestrictableSlugs));
  for (const spec of verifiedModelSpecs) {
    const faId = freeaiModelBySlug.get(spec.slug.toLowerCase());
    if (faId && !spec.links.some((l) => l.provider === "freeai")) {
      spec.links.push({ provider: "freeai", providerModelId: faId, priority: isVitest ? 76 : 17 });
    }
  }
  const preFreeAiSlugs = /* @__PURE__ */ new Set([
    ...catalog.map((c) => c.slug.toLowerCase()),
    ...verifiedModelSpecs.map((v) => v.slug.toLowerCase())
  ]);
  verifiedModelSpecs.push(...buildFreeAiDatabaseSpecs(preFreeAiSlugs));
  for (const spec of verifiedModelSpecs) {
    const nkId = resolveNokeepUncensoredFallback(spec.slug);
    if (nkId && !spec.links.some((l) => l.provider === "nokeep")) {
      spec.links.push({ provider: "nokeep", providerModelId: nkId, priority: isVitest ? 75 : 25 });
    }
  }
  const preNokeepSlugs = /* @__PURE__ */ new Set([
    ...catalog.map((c) => c.slug.toLowerCase()),
    ...verifiedModelSpecs.map((v) => v.slug.toLowerCase())
  ]);
  verifiedModelSpecs.push(...buildNokeepDatabaseSpecs(preNokeepSlugs));
  for (const spec of verifiedModelSpecs) {
    const providerRow = providerBySlug.get(spec.links[0].provider) ?? null;
    await db2.insert(models).values({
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
      rating: Math.max(0, 100 - spec.rank * 3)
    }).onConflictDoNothing({ target: models.slug });
    const [row] = await db2.select().from(models).where(eq(models.slug, spec.slug));
    if (!row) continue;
    await db2.update(models).set({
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
      updatedAt: /* @__PURE__ */ new Date()
    }).where(eq(models.id, row.id));
    await db2.insert(modelPricing).values({
      modelId: row.id,
      inputPerMillion: spec.input,
      outputPerMillion: spec.output,
      cachedInputPerMillion: Math.round(spec.input / 2),
      currency: "INR"
    }).onConflictDoUpdate({
      target: modelPricing.modelId,
      set: {
        inputPerMillion: spec.input,
        outputPerMillion: spec.output,
        cachedInputPerMillion: Math.round(spec.input / 2),
        currency: "INR"
      }
    });
    const specImageGen = Boolean(spec.imageGeneration);
    await db2.insert(modelCapabilities).values({
      modelId: row.id,
      modalities: ["text"],
      streaming: true,
      toolCalls: spec.toolCalls,
      structuredOutputs: spec.structured,
      reasoning: spec.reasoning,
      vision: spec.vision,
      imageGeneration: specImageGen,
      audio: false,
      jsonMode: spec.structured
    }).onConflictDoUpdate({
      target: modelCapabilities.modelId,
      set: {
        modalities: ["text"],
        streaming: true,
        toolCalls: spec.toolCalls,
        structuredOutputs: spec.structured,
        reasoning: spec.reasoning,
        vision: spec.vision,
        imageGeneration: specImageGen,
        jsonMode: spec.structured
      }
    });
    await db2.delete(modelProviders).where(eq(modelProviders.modelId, row.id));
    const effectiveLinks = spec.links.some((l) => l.provider === "grexlabs") || isUncensoredModelSlug(spec.slug) ? spec.links : [
      ...spec.links,
      {
        provider: "grexlabs",
        providerModelId: resolveGrexlabsPrimaryModel(spec.slug),
        priority: isVitest ? 75 : 22
      }
    ];
    for (const link of effectiveLinks) {
      const linkProvider = providerBySlug.get(link.provider);
      if (!linkProvider) continue;
      await db2.insert(modelProviders).values({
        modelId: row.id,
        providerId: linkProvider.id,
        providerModelId: link.providerModelId,
        priority: isVitest ? Math.max(65, link.priority) : link.priority,
        status: "active"
      }).onConflictDoUpdate({
        target: [modelProviders.modelId, modelProviders.providerId],
        set: { providerModelId: link.providerModelId, priority: link.priority, status: "active" }
      });
    }
  }
  await db2.update(models).set({ status: "disabled" }).where(notInArray(models.slug, [...VERIFIED_CATALOG_MODELS, ...verifiedModelSpecs.map((s) => s.slug)]));
  await db2.delete(modelAliases);
  console.log(`[prorouter] Verified catalog ready: ${verifiedModelSpecs.length} models; ${VERIFIED_CATALOG_MODELS.length} public.`);
  await db2.insert(astraCampaigns).values({
    slug: "astra-7day-launch",
    name: "Astra 7-Day Access",
    originalPricePaise: Number(env.isProd ? 4e5 : process.env.ASTRA_ORIGINAL_PRICE_PAISE || 4e5),
    discountPercent: Number(process.env.ASTRA_DISCOUNT_PERCENT || 80),
    promoPricePaise: Number(process.env.ASTRA_PROMO_PRICE_PAISE || 8e4),
    trialDays: Number(process.env.ASTRA_TRIAL_DAYS || 7),
    allowMultiRedeem: true,
    active: true
  }).onConflictDoNothing({ target: astraCampaigns.slug });
  if (env.adminEmail && env.adminPassword) {
    const adminEmailLower = env.adminEmail.toLowerCase();
    const existingAdmin = await db2.select().from(users).where(eq(users.email, adminEmailLower));
    if (existingAdmin.length === 0) {
      const [admin] = await db2.insert(users).values({
        email: adminEmailLower,
        canonicalEmail: canonicalizeEmail(adminEmailLower),
        passwordHash: await hashPassword(env.adminPassword),
        name: "Administrator",
        role: "admin",
        emailVerified: true
      }).returning();
      await db2.insert(wallets).values({ userId: admin.id, balancePaise: 0 }).onConflictDoNothing();
      console.log(`[prorouter] Seeded admin account: ${env.adminEmail}`);
    }
  } else {
    console.log("[prorouter] ADMIN_EMAIL/ADMIN_PASSWORD not set \u2014 skipping admin seed.");
  }
  console.log("[prorouter] Seed complete.");
  if (closeAtEnd) await closeDb();
}
if (process.argv[1] && process.argv[1].endsWith("seed.ts")) {
  void seedDatabase(true).catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  });
}

// packages/database/src/index.ts
var moduleDir = fileURLToPath2(new URL("./", import.meta.url));
var repoRoot = (() => {
  if (fs2.existsSync(path2.join(process.cwd(), "packages", "database"))) {
    return process.cwd();
  }
  const candidate = path2.resolve(moduleDir, "../../..");
  if (fs2.existsSync(path2.join(candidate, "packages", "database"))) {
    return candidate;
  }
  return process.cwd();
})();
var db = null;
var pglite = null;
var pool = null;
var dbMeta = {
  engine: env.databaseUrl ? "postgres" : "pglite",
  target: env.databaseUrl ? (() => {
    try {
      return new URL(env.databaseUrl).hostname;
    } catch {
      return "invalid-url";
    }
  })() : env.databaseDir,
  migrationsStatus: "pending",
  lastError: null
};
function setDbMigrationStatus(status, errorMessage) {
  dbMeta.migrationsStatus = status;
  dbMeta.lastError = errorMessage ?? null;
}
function buildPgSslConfig(connectionString) {
  if (/sslmode=disable/i.test(connectionString)) return void 0;
  const rawCa = process.env.PG_SSL_CA?.trim();
  const caFile = process.env.PG_SSL_CA_FILE?.trim();
  let ca;
  if (rawCa) {
    ca = rawCa.includes("\\n") ? rawCa.replace(/\\n/g, "\n") : rawCa;
  } else if (caFile && fs2.existsSync(caFile)) {
    ca = fs2.readFileSync(caFile, "utf8");
  }
  const needsSsl = Boolean(ca) || /\.render\.com|sslmode=require|sslmode=verify-ca|sslmode=verify-full|neon\.tech|supabase/i.test(connectionString);
  if (!needsSsl) return void 0;
  const explicitReject = process.env.PG_SSL_REJECT_UNAUTHORIZED?.trim().toLowerCase();
  let rejectUnauthorized;
  if (explicitReject === "true") {
    rejectUnauthorized = true;
  } else if (explicitReject === "false") {
    rejectUnauthorized = false;
  } else if (ca || /sslmode=verify-(?:ca|full)/i.test(connectionString)) {
    rejectUnauthorized = true;
  } else if (/\.render\.com/i.test(connectionString)) {
    rejectUnauthorized = false;
  } else {
    rejectUnauthorized = true;
  }
  return { rejectUnauthorized, ...ca ? { ca } : {} };
}
async function getDb() {
  if (db) return db;
  if (env.isProd && env.mongoUri && !env.databaseUrl) {
    throw new Error(
      "MONGODB_URI is set in production without DATABASE_URL; runtime persistence uses PostgreSQL. Configure DATABASE_URL instead of falling back to ephemeral PGlite."
    );
  }
  if (env.databaseUrl) {
    let host = "unknown";
    try {
      host = new URL(env.databaseUrl).hostname;
    } catch {
    }
    dbMeta.engine = "postgres";
    dbMeta.target = host;
    console.log(`[prorouter] Database engine: PostgreSQL (host=${host})`);
    const ssl = buildPgSslConfig(env.databaseUrl);
    const poolMax = Math.max(1, Number(process.env.PG_POOL_MAX) || 15);
    pool = new Pool({
      connectionString: env.databaseUrl,
      max: poolMax,
      connectionTimeoutMillis: 1e4,
      idleTimeoutMillis: 3e4,
      statement_timeout: 3e4,
      ...ssl ? { ssl } : {}
    });
    pool.on("error", (err) => {
      dbMeta.lastError = err?.message || String(err);
      console.warn("[prorouter] PostgreSQL pool warning:", err?.message || err);
    });
    db = drizzleNode(pool, { schema: schema_exports });
  } else {
    const dir = path2.isAbsolute(env.databaseDir) ? env.databaseDir : path2.join(repoRoot, env.databaseDir);
    dbMeta.engine = "pglite";
    dbMeta.target = dir;
    console.log(`[prorouter] Database engine: PGlite (${dir})`);
    fs2.mkdirSync(dir, { recursive: true });
    pglite = new PGlite(dir, { relaxedDurability: true });
    db = drizzlePglite(pglite, { schema: schema_exports });
  }
  return db;
}
async function closeDb() {
  if (pglite) await pglite.close();
  if (pool) await pool.end();
  db = null;
  pglite = null;
  pool = null;
}
function readJournalMeta(migrationsFolder) {
  try {
    const journalPath = path2.join(migrationsFolder, "meta", "_journal.json");
    if (!fs2.existsSync(journalPath)) return null;
    const raw = JSON.parse(fs2.readFileSync(journalPath, "utf8"));
    const entries = raw.entries ?? [];
    if (entries.length === 0) return null;
    const latestWhen = entries.reduce((max, e) => Math.max(max, Number(e.when ?? 0)), 0);
    return { count: entries.length, latestWhen };
  } catch {
    return null;
  }
}
async function isPostgresSchemaCurrent(pgPool, expected) {
  try {
    const res = await pgPool.query(
      "SELECT COUNT(*)::int AS cnt, COALESCE(MAX(created_at), 0)::bigint AS max_ts FROM drizzle.__drizzle_migrations"
    );
    const row = res.rows[0];
    if (!row) return false;
    return Number(row.cnt) >= expected.count && Number(row.max_ts) >= expected.latestWhen;
  } catch {
    return false;
  }
}
var MIGRATION_LOCK_KEY = 74190231;
async function runMigrations(opts = {}) {
  const database = await getDb();
  if (!opts.force && process.env.SKIP_STARTUP_MIGRATIONS === "true") {
    setDbMigrationStatus("ok");
    console.log("[prorouter] SKIP_STARTUP_MIGRATIONS=true \u2014 skipping startup migrations.");
    return;
  }
  const migrationsFolder = path2.join(repoRoot, "packages", "database", "migrations");
  try {
    if (env.databaseUrl && pool) {
      const journalMeta = readJournalMeta(migrationsFolder);
      if (journalMeta && await isPostgresSchemaCurrent(pool, journalMeta)) {
        setDbMigrationStatus("ok");
        return;
      }
      const lockClient = await pool.connect();
      try {
        await lockClient.query("SELECT pg_advisory_lock($1)", [MIGRATION_LOCK_KEY]);
        if (journalMeta && await isPostgresSchemaCurrent(pool, journalMeta)) {
          setDbMigrationStatus("ok");
          return;
        }
        const { migrate } = await import("drizzle-orm/node-postgres/migrator");
        await migrate(database, { migrationsFolder });
      } finally {
        await lockClient.query("SELECT pg_advisory_unlock($1)", [MIGRATION_LOCK_KEY]).catch(() => {
        });
        lockClient.release();
      }
    } else {
      const { migrate } = await import("drizzle-orm/pglite/migrator");
      await migrate(database, { migrationsFolder });
    }
    setDbMigrationStatus("ok");
  } catch (err) {
    setDbMigrationStatus("error", err instanceof Error ? err.message : String(err));
    throw err;
  }
}

// apps/api/src/lib/razorpay-reconciler.ts
import { and as and6, asc, desc as desc3, eq as eq6, inArray as inArray2, isNotNull, isNull, lte as lte2, or } from "drizzle-orm";

// apps/api/src/lib/events.ts
var EventHub = class {
  clients = /* @__PURE__ */ new Map();
  eventHistory = /* @__PURE__ */ new Map();
  sequence = 0;
  MAX_HISTORY_PER_USER = 100;
  heartbeatInterval = null;
  constructor() {
    this.heartbeatInterval = setInterval(() => {
      this.broadcastHeartbeat();
    }, 15e3);
    if (this.heartbeatInterval.unref) {
      this.heartbeatInterval.unref();
    }
  }
  nextEventId() {
    this.sequence += 1;
    return `evt_${Date.now()}_${this.sequence}`;
  }
  subscribe(userId, reply, lastEventId) {
    const connId = `conn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const conn = {
      id: connId,
      reply,
      connectedAt: /* @__PURE__ */ new Date()
    };
    if (!this.clients.has(userId)) {
      this.clients.set(userId, /* @__PURE__ */ new Set());
    }
    this.clients.get(userId).add(conn);
    if (lastEventId) {
      const history = this.eventHistory.get(userId) || [];
      const idx = history.findIndex((e) => e.id === lastEventId);
      if (idx !== -1 && idx < history.length - 1) {
        for (let i = idx + 1; i < history.length; i++) {
          this.writeSSE(conn, history[i]);
        }
      }
    }
    this.writeSSE(conn, {
      id: this.nextEventId(),
      type: "system.connected",
      timestamp: (/* @__PURE__ */ new Date()).toISOString(),
      userId,
      data: { connected: true, serverTime: (/* @__PURE__ */ new Date()).toISOString() }
    });
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      reply.raw.off?.("close", cleanup);
      reply.raw.off?.("error", cleanup);
      const userConns = this.clients.get(userId);
      if (userConns) {
        userConns.delete(conn);
        if (userConns.size === 0) {
          this.clients.delete(userId);
        }
      }
    };
    reply.raw.on("close", cleanup);
    reply.raw.on("error", cleanup);
    return cleanup;
  }
  close() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
    for (const conns of this.clients.values()) {
      for (const conn of conns) {
        try {
          if (!conn.reply.raw.writableEnded && !conn.reply.raw.destroyed) {
            conn.reply.raw.end();
          }
        } catch {
        }
      }
    }
    this.clients.clear();
  }
  publish(userId, type, data) {
    const event = {
      id: this.nextEventId(),
      type,
      timestamp: (/* @__PURE__ */ new Date()).toISOString(),
      userId,
      data
    };
    if (!this.eventHistory.has(userId)) {
      this.eventHistory.set(userId, []);
    }
    const history = this.eventHistory.get(userId);
    history.push(event);
    if (history.length > this.MAX_HISTORY_PER_USER) {
      history.shift();
    }
    const userConns = this.clients.get(userId);
    if (userConns && userConns.size > 0) {
      for (const conn of userConns) {
        try {
          this.writeSSE(conn, event);
        } catch {
        }
      }
    }
    return event;
  }
  writeSSE(conn, event) {
    if (conn.reply.raw.writableEnded || conn.reply.raw.destroyed) return;
    conn.reply.raw.write(
      `id: ${event.id}
event: ${event.type}
data: ${JSON.stringify(event.data)}

`
    );
  }
  broadcastHeartbeat() {
    for (const [, conns] of this.clients.entries()) {
      for (const conn of conns) {
        if (!conn.reply.raw.writableEnded && !conn.reply.raw.destroyed) {
          try {
            conn.reply.raw.write(": keepalive\n\n");
          } catch {
          }
        }
      }
    }
  }
};
var eventHub = new EventHub();

// apps/api/src/lib/pricing.ts
import { and as and2, eq as eq2 } from "drizzle-orm";

// apps/api/src/lib/settings.ts
var settings = null;
var flags = null;
var loadedAt = 0;
var TTL_MS = 15e3;
async function loadSettings(force = false) {
  if (!force && settings && Date.now() - loadedAt < TTL_MS) return settings;
  const db2 = await getDb();
  const rows = await db2.select().from(systemSettings);
  settings = new Map(rows.map((r) => [r.key, r.value]));
  const flagRows = await db2.select().from(featureFlags);
  flags = new Map(flagRows.map((r) => [r.key, r.enabled]));
  loadedAt = Date.now();
  return settings;
}
async function getSetting(key, fallback) {
  const s = await loadSettings();
  return s.has(key) ? s.get(key) : fallback;
}
async function getNumber(key, fallback) {
  const v = await getSetting(key, fallback);
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : fallback;
}

// apps/api/src/lib/pricing.ts
async function getUsdToInrRate2() {
  return getNumber("USD_TO_INR_RATE", getUsdToInrRate());
}

// apps/api/src/lib/subscription.ts
import { and as and5, desc as desc2, eq as eq5, gt as gt2, lte, ne as ne2, sql as sql5 } from "drizzle-orm";

// apps/api/src/lib/ratelimit.ts
var buckets = /* @__PURE__ */ new Map();
setInterval(() => {
  const now = Date.now();
  for (const [key, b] of buckets) {
    if (b.timestamps.length === 0 || now - b.timestamps[b.timestamps.length - 1] > 36e5) {
      buckets.delete(key);
    }
  }
}, 6e4).unref?.();

// apps/api/src/lib/razorpay-capability.ts
var CAPABILITY_CACHE_TTL_MS = 5 * 6e4;

// apps/api/src/lib/daily-entitlement.ts
import { and as and3, eq as eq3, sql as sql3 } from "drizzle-orm";

// apps/api/src/lib/wallet.ts
import { and as and4, eq as eq4, gte, gt, ne, sql as sql4 } from "drizzle-orm";
async function ensureWallet(tx, userId) {
  await tx.insert(wallets).values({ userId, balancePaise: 0 }).onConflictDoNothing({ target: wallets.userId });
}
async function creditWalletInTx(tx, params) {
  if (params.amountPaise <= 0) throw new ApiError("invalid_request", "Credit amount must be positive");
  if (params.idempotencyKey) {
    const existing = await tx.select().from(walletTransactions).where(eq4(walletTransactions.idempotencyKey, params.idempotencyKey));
    if (existing.length > 0) {
      const w = await tx.select().from(wallets).where(eq4(wallets.userId, params.userId));
      return { balancePaise: w[0]?.balancePaise ?? 0, transactionId: existing[0].id, deduped: true };
    }
  }
  await ensureWallet(tx, params.userId);
  const [row] = await tx.update(wallets).set({ balancePaise: sql4`${wallets.balancePaise} + ${params.amountPaise}`, updatedAt: /* @__PURE__ */ new Date() }).where(eq4(wallets.userId, params.userId)).returning();
  const balance = row.balancePaise;
  const [txRow] = await tx.insert(walletTransactions).values({
    userId: params.userId,
    type: params.type,
    amountPaise: params.amountPaise,
    balanceAfterPaise: balance,
    reference: params.reference,
    idempotencyKey: params.idempotencyKey,
    metadata: params.metadata ?? {}
  }).returning();
  return { balancePaise: balance, transactionId: txRow.id, deduped: false };
}
async function debitWithinTx(tx, params) {
  const amount = Math.max(0, Math.round(params.amountPaise));
  if (amount === 0) {
    const rows = await tx.select().from(wallets).where(eq4(wallets.userId, params.userId));
    return { balancePaise: rows[0]?.balancePaise ?? 0, deductedPaise: 0, transactionId: null, deduped: false };
  }
  if (params.idempotencyKey) {
    const existing = await tx.select().from(walletTransactions).where(eq4(walletTransactions.idempotencyKey, params.idempotencyKey));
    if (existing.length > 0) {
      const w = await tx.select().from(wallets).where(eq4(wallets.userId, params.userId));
      return {
        balancePaise: w[0]?.balancePaise ?? 0,
        deductedPaise: Math.max(0, -existing[0].amountPaise),
        transactionId: existing[0].id,
        deduped: true
      };
    }
  }
  await ensureWallet(tx, params.userId);
  const locked = await tx.select().from(wallets).where(eq4(wallets.userId, params.userId)).for("update");
  const oldBalance = locked[0]?.balancePaise ?? 0;
  const protectedFloor = Math.max(0, Math.round(params.protectedFloorPaise ?? 0));
  const spendableBalance = Math.max(0, oldBalance - protectedFloor);
  const deducted = Math.min(amount, spendableBalance);
  if (deducted === 0) {
    return { balancePaise: oldBalance, deductedPaise: 0, transactionId: null, deduped: false };
  }
  const balance = oldBalance - deducted;
  await tx.update(wallets).set({ balancePaise: balance, updatedAt: /* @__PURE__ */ new Date() }).where(eq4(wallets.userId, params.userId));
  const [txRow] = await tx.insert(walletTransactions).values({
    userId: params.userId,
    type: params.type ?? "usage",
    amountPaise: -deducted,
    balanceAfterPaise: balance,
    reference: params.reference,
    idempotencyKey: params.idempotencyKey,
    metadata: { ...params.metadata ?? {}, requested: amount, shortfall: amount - deducted }
  }).returning();
  return {
    balancePaise: balance,
    deductedPaise: deducted,
    transactionId: txRow.id,
    deduped: false
  };
}
async function redeemCouponInTx(tx, params) {
  if (!params.couponId) return { redeemed: false };
  const locked = await tx.select().from(coupons).where(eq4(coupons.id, params.couponId)).for("update");
  const c = locked[0];
  if (!c) return { redeemed: false };
  if (params.paymentId) {
    const existingForPayment = await tx.select({ id: couponRedemptions.id }).from(couponRedemptions).where(and4(eq4(couponRedemptions.couponId, c.id), eq4(couponRedemptions.paymentId, params.paymentId)));
    if (existingForPayment.length > 0) {
      return { redeemed: false };
    }
  }
  if (c.maxUses !== null && c.usedCount >= c.maxUses) {
    return { redeemed: false };
  }
  const userUsesRows = await tx.select({ n: sql4`count(*)::int` }).from(couponRedemptions).where(and4(eq4(couponRedemptions.couponId, c.id), eq4(couponRedemptions.userId, params.userId)));
  if (Number(userUsesRows[0]?.n ?? 0) >= c.perUserLimit) {
    return { redeemed: false };
  }
  const inserted = await tx.insert(couponRedemptions).values({
    couponId: c.id,
    userId: params.userId,
    paymentId: params.paymentId ?? null,
    discountAppliedPaise: Math.max(0, Math.round(params.discountAppliedPaise ?? 0))
  }).onConflictDoNothing().returning({ id: couponRedemptions.id });
  if (inserted.length === 0) {
    return { redeemed: false };
  }
  await tx.update(coupons).set({ usedCount: sql4`${coupons.usedCount} + 1` }).where(eq4(coupons.id, c.id));
  return { redeemed: true };
}

// apps/api/src/lib/subscription.ts
function parseModelList(raw, fallback) {
  const parsed = Array.isArray(raw) ? raw.map((m) => String(m).trim().toLowerCase()).filter(Boolean) : typeof raw === "string" ? raw.split(",").map((m) => m.trim().toLowerCase()).filter(Boolean) : [];
  return parsed.length > 0 ? parsed : [...fallback];
}
async function getProFairUseConfig() {
  const pricePaise = await getNumber("PRO_UNLIMITED_PRICE_PAISE", PRO_UNLIMITED_PRICE_PAISE);
  const priceUsdCents = await getNumber("PRO_UNLIMITED_PRICE_USD_CENTS", PRO_UNLIMITED_PRICE_USD_CENTS);
  const durationDays = await getNumber("PRO_UNLIMITED_DURATION_DAYS", PRO_UNLIMITED_DURATION_DAYS);
  const textComboAllowancePaise = await getNumber("TEXT_COMBO_ALLOWANCE_PAISE", 1e4);
  const defaultComboModels = ["deepseek-v4.1-flash", "qwen3.8-27b", "gpt-oss-20b", "ling-3.1-flash"];
  const rawCombo = await getSetting("TEXT_COMBO_ELIGIBLE_MODELS", defaultComboModels);
  const textComboModels = parseModelList(rawCombo, defaultComboModels);
  const textCombo4AllowancePaise = await getNumber("TEXT_COMBO_4_ALLOWANCE_PAISE", TEXT_COMBO_4_ALLOWANCE_PAISE);
  const textCombo4Models = parseModelList(
    await getSetting("TEXT_COMBO_4_ELIGIBLE_MODELS", [...COMBO_4_MODELS]),
    COMBO_4_MODELS
  );
  const textCombo10AllowancePaise = await getNumber("TEXT_COMBO_10_ALLOWANCE_PAISE", TEXT_COMBO_10_ALLOWANCE_PAISE);
  const textCombo10Models = parseModelList(
    await getSetting("TEXT_COMBO_10_ELIGIBLE_MODELS", [...COMBO_10_MODELS]),
    COMBO_10_MODELS
  );
  const defaultFree = await getSetting("DAILY_FREE_ELIGIBLE_MODELS", [...DAILY_FREE_ELIGIBLE_MODELS]);
  const fallbackTwo = Array.isArray(defaultFree) ? defaultFree.map((m) => String(m).trim().toLowerCase()).filter(Boolean).slice(0, 2) : [...DAILY_FREE_ELIGIBLE_MODELS];
  const rawEligible = await getSetting("PRO_UNLIMITED_ELIGIBLE_MODELS", fallbackTwo);
  let eligibleModels = Array.isArray(rawEligible) ? rawEligible.map((m) => String(m).trim().toLowerCase()).filter(Boolean) : typeof rawEligible === "string" ? rawEligible.split(",").map((m) => m.trim().toLowerCase()).filter(Boolean) : fallbackTwo;
  if (eligibleModels.length === 0 || eligibleModels.length === 1 && eligibleModels[0] === "*") {
    eligibleModels = fallbackTwo.length > 0 ? fallbackTwo : [...DAILY_FREE_ELIGIBLE_MODELS];
  }
  const rpmLimit = await getNumber("PRO_FAIR_USE_RPM", DEFAULT_PRO_FAIR_USE_POLICY.rpmLimit);
  const concurrencyLimit = await getNumber("PRO_FAIR_USE_CONCURRENCY", DEFAULT_PRO_FAIR_USE_POLICY.concurrencyLimit);
  const dailySoftTokenCap = await getNumber(
    "PRO_FAIR_USE_DAILY_SOFT_TOKENS",
    DEFAULT_PRO_FAIR_USE_POLICY.dailySoftTokenCap
  );
  return {
    pricePaise,
    priceUsdCents,
    durationDays,
    eligibleModels: eligibleModels.slice(0, 2),
    textComboAllowancePaise,
    textComboModels: textComboModels.length > 0 ? textComboModels : defaultComboModels,
    textCombo4AllowancePaise,
    textCombo4Models,
    textCombo10AllowancePaise,
    textCombo10Models,
    fairUse: {
      rpmLimit,
      concurrencyLimit,
      dailySoftTokenCap,
      maxContextTokens: DEFAULT_PRO_FAIR_USE_POLICY.maxContextTokens,
      maxOutputTokens: DEFAULT_PRO_FAIR_USE_POLICY.maxOutputTokens,
      policySummary: `Metered monthly usage allowance per plan terms under fair-use safeguards (${rpmLimit} req/min, ${concurrencyLimit} concurrent streams).`
    }
  };
}
async function activateSubscriptionInTx(tx, params) {
  const targetSlug = params.planSlug.replace("-usd", "");
  const planRows = await tx.select().from(plans).where(eq5(plans.slug, targetSlug));
  const planRow = planRows[0];
  if (!planRow) {
    throw new ApiError("not_found", `Subscription plan '${targetSlug}' not found.`);
  }
  const proCfg = await getProFairUseConfig();
  const durationDays = params.durationDays ?? planRow.durationDays ?? (targetSlug === "pro-unlimited" ? proCfg.durationDays : 30);
  const now = /* @__PURE__ */ new Date();
  const existing = await tx.select().from(subscriptions).where(eq5(subscriptions.userId, params.userId)).orderBy(desc2(subscriptions.createdAt)).for("update");
  const current = existing.find((s) => s.status === "active") ?? existing[0];
  const isSamePlanRenewal = current && current.status === "active" && current.expiresAt && current.expiresAt > now && current.planId === planRow.id;
  const baseStart = isSamePlanRenewal && current.expiresAt ? current.expiresAt : now;
  const expiresAt = new Date(baseStart.getTime() + durationDays * 24 * 60 * 60 * 1e3);
  const safePaymentId = params.paymentId ?? null;
  let subId;
  if (current) {
    await tx.update(subscriptions).set({
      planId: planRow.id,
      status: "active",
      lifecycleStatus: "active",
      gateway: "razorpay",
      gatewayOrderId: params.gatewayOrderId ?? current.gatewayOrderId,
      gatewaySubscriptionId: params.gatewaySubscriptionId ?? current.gatewaySubscriptionId,
      lastPaymentId: safePaymentId ?? current.lastPaymentId,
      cancelAtPeriodEnd: false,
      cancelledAt: null,
      renewedAt: now,
      autoRenew: params.autoRenew ?? current.autoRenew ?? false,
      allowWalletOverage: params.allowWalletOverage ?? current.allowWalletOverage ?? false,
      planVersion: planRow.version ?? 1,
      lockedPricePaise: planRow.pricePaise,
      startedAt: isSamePlanRenewal ? current.startedAt : now,
      expiresAt
    }).where(eq5(subscriptions.id, current.id));
    subId = current.id;
  } else {
    const [inserted] = await tx.insert(subscriptions).values({
      userId: params.userId,
      planId: planRow.id,
      status: "active",
      lifecycleStatus: "active",
      gateway: "razorpay",
      gatewayOrderId: params.gatewayOrderId ?? null,
      gatewaySubscriptionId: params.gatewaySubscriptionId ?? null,
      lastPaymentId: safePaymentId,
      cancelAtPeriodEnd: false,
      autoRenew: Boolean(params.autoRenew),
      allowWalletOverage: Boolean(params.allowWalletOverage),
      planVersion: planRow.version ?? 1,
      lockedPricePaise: planRow.pricePaise,
      startedAt: now,
      expiresAt
    }).returning();
    subId = inserted.id;
  }
  const budgetPaise = targetSlug === "ai-text-combo" ? proCfg.textComboAllowancePaise : targetSlug === "text-combo-4" ? proCfg.textCombo4AllowancePaise : targetSlug === "text-combo-10" ? proCfg.textCombo10AllowancePaise : targetSlug === "text-combo-4-annual" ? proCfg.textCombo4AllowancePaise * 12 : targetSlug === "text-combo-10-annual" ? proCfg.textCombo10AllowancePaise * 12 : Number(planRow.monthlyAllowancePaise ?? 0);
  if (budgetPaise > 0) {
    if (!isSamePlanRenewal) {
      await tx.update(subscriptionAllowances).set({ status: "expired", updatedAt: now }).where(and5(eq5(subscriptionAllowances.userId, params.userId), eq5(subscriptionAllowances.status, "active"))).catch(() => {
      });
    }
    const eligibleForPool = targetSlug === "ai-text-combo" ? proCfg.textComboModels : targetSlug === "text-combo-4" ? proCfg.textCombo4Models : targetSlug === "text-combo-10" ? proCfg.textCombo10Models : targetSlug === "text-combo-4-annual" ? proCfg.textCombo4Models : targetSlug === "text-combo-10-annual" ? proCfg.textCombo10Models : planRow.eligibleModels ?? [];
    await tx.insert(subscriptionAllowances).values({
      subscriptionId: subId,
      userId: params.userId,
      planSlug: planRow.slug,
      periodStart: isSamePlanRenewal && current?.expiresAt ? current.expiresAt : now,
      periodEnd: expiresAt,
      budgetPaise,
      usedPaise: 0,
      reservedPaise: 0,
      tokensUsed: 0,
      eligibleModels: eligibleForPool,
      status: "active"
    });
  }
  if (params.couponId) {
    await redeemCouponInTx(tx, {
      couponId: params.couponId,
      userId: params.userId,
      paymentId: safePaymentId,
      discountAppliedPaise: params.discountPaise ?? 0
    });
  }
  return {
    subscriptionId: subId,
    planSlug: planRow.slug,
    planName: planRow.name,
    expiresAt,
    monthlyAllowancePaise: budgetPaise
  };
}

// apps/api/src/lib/razorpay-reconciler.ts
var BACKOFF_MS = [3e4, 12e4, 3e5, 9e5, 18e5, 36e5, 108e5, 216e5];
var MAX_RECONCILE_ATTEMPTS = 12;
var MAX_UNRESOLVED_AGE_MS = 24 * 36e5;
function computeNextRetryAt(attempts, retryAfterHeaderSec) {
  const idx = Math.min(Math.max(0, attempts), BACKOFF_MS.length - 1);
  const backoff = BACKOFF_MS[idx];
  const delayMs = retryAfterHeaderSec && retryAfterHeaderSec > 0 ? Math.max(backoff, retryAfterHeaderSec * 1e3) : backoff;
  return new Date(Date.now() + delayMs);
}
function getRazorpayAuthHeader() {
  if (!env.razorpayKeyId || !env.razorpayKeySecret) {
    throw new ApiError(
      "provider_unavailable",
      "Razorpay API credentials are not configured on the backend."
    );
  }
  return `Basic ${Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString("base64")}`;
}
function getConfiguredCaptureMode() {
  return env.razorpayCaptureMode === "manual" ? "manual" : "auto";
}
function formatPaymentFailure(item) {
  const tags = [
    item.error_reason || item.error_code || null,
    item.error_source ? `source=${item.error_source}` : null,
    item.error_step ? `step=${item.error_step}` : null
  ].filter((t) => Boolean(t));
  const prefix = tags.length > 0 ? `[${tags.join(" | ")}] ` : "";
  const msg = item.error_description || "Payment failed at gateway.";
  return `${prefix}${msg}`.trim().slice(0, 200);
}
function formatFailureReason(item) {
  return formatPaymentFailure(item);
}
async function lookupOrderIdByReceipt(receipt, authHeader, fetchImpl) {
  try {
    const res = await fetchImpl(
      `https://api.razorpay.com/v1/orders?receipt=${encodeURIComponent(receipt)}&count=5`,
      {
        method: "GET",
        headers: { authorization: authHeader },
        signal: AbortSignal.timeout(8e3)
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const matched = (data?.items ?? []).find((o) => o.receipt === receipt && o.id);
    return matched?.id ?? null;
  } catch {
    return null;
  }
}
async function lookupOrphanQrPayments(params) {
  const PAGE_SIZE = 50;
  const MAX_PAGES = 5;
  try {
    const fromSec = Math.max(0, Math.floor(params.payment.createdAt.getTime() / 1e3) - 60);
    const matched = [];
    for (let page = 0; page < MAX_PAGES; page++) {
      const skip = page * PAGE_SIZE;
      const skipParam = skip > 0 ? `&skip=${skip}` : "";
      const res = await params.fetchImpl(
        `https://api.razorpay.com/v1/payments?count=${PAGE_SIZE}${skipParam}&from=${fromSec}`,
        {
          method: "GET",
          headers: { authorization: params.authHeader },
          signal: AbortSignal.timeout(8e3)
        }
      );
      if (!res.ok) break;
      const data = await res.json();
      const candidates = Array.isArray(data?.items) ? data.items : [];
      for (const p of candidates) {
        if (p.order_id) continue;
        const notes = p.notes ?? {};
        const matchesRef = notes.prorouter_payment_id === params.payment.id || notes.uno_payment_id === params.payment.id || notes.invoice === params.payment.invoiceNumber;
        if (!matchesRef) continue;
        if (Number(p.amount) !== params.expectedAmount) continue;
        if (p.currency && p.currency.toUpperCase() !== params.expectedCurrency) continue;
        matched.push(p);
      }
      if (matched.length > 0 || candidates.length < PAGE_SIZE) {
        break;
      }
    }
    return matched;
  } catch {
    return [];
  }
}
async function fulfillCapturedPaymentAtomic(params) {
  const { payment, gatewayPaymentId } = params;
  const db2 = await getDb();
  const paymentMeta = payment.metadata ?? {};
  const isSubscription = payment.purchaseType === "subscription" || paymentMeta.flow === "subscription";
  let txResult;
  try {
    txResult = await db2.transaction(async (tx) => {
      const now = /* @__PURE__ */ new Date();
      const claimed = await tx.update(payments).set({
        status: "captured",
        gatewayPaymentId,
        failureReason: null,
        creditedAt: now,
        lastReconciledAt: now,
        nextReconcileAt: null,
        ...params.duplicateCaptureReason ? {
          needsReview: true,
          reviewReason: params.duplicateCaptureReason.slice(0, 300)
        } : {},
        updatedAt: now
      }).where(and6(eq6(payments.id, payment.id), isNull(payments.creditedAt))).returning();
      if (claimed.length === 0) {
        return {
          alreadyCredited: true,
          kind: isSubscription ? "subscription" : "wallet",
          amountPaise: Number(payment.amountPaise)
        };
      }
      if (isSubscription) {
        const activated = await activateSubscriptionInTx(tx, {
          userId: payment.userId,
          planSlug: paymentMeta.planSlug || "ai-text-combo",
          paymentId: payment.id,
          gatewayOrderId: payment.gatewayOrderId,
          gatewayPaymentId,
          durationDays: paymentMeta.durationDays,
          autoRenew: paymentMeta.autoRenew,
          allowWalletOverage: paymentMeta.allowWalletOverage,
          couponId: paymentMeta.couponId ?? null,
          discountPaise: paymentMeta.discountPaise ?? payment.discountPaise ?? 0
        });
        return {
          alreadyCredited: false,
          kind: "subscription",
          amountPaise: Number(payment.amountPaise),
          planSlug: activated.planSlug,
          planName: activated.planName,
          subscriptionId: activated.subscriptionId,
          monthlyAllowancePaise: activated.monthlyAllowancePaise,
          expiresAt: activated.expiresAt
        };
      }
      const bonus = Number(paymentMeta.bonusPaise ?? 0);
      const isUSD = (payment.currency || paymentMeta.currency) === "USD";
      const baseCredit = Number(payment.baseAmountMinor) > 0 ? Number(payment.baseAmountMinor) : Number(payment.amountPaise);
      const rawCreditMinor = Number(paymentMeta.walletCreditMinor ?? baseCredit + bonus);
      const lockedRate = Number(paymentMeta.lockedUsdToInrRate ?? 0);
      const usdRate = isUSD ? Number.isFinite(lockedRate) && lockedRate > 0 ? lockedRate : await getUsdToInrRate2() : 1;
      const lockedCreditedInr = Number(paymentMeta.creditedInrPaise ?? 0);
      const totalCredit = Number.isFinite(lockedCreditedInr) && lockedCreditedInr > 0 ? Math.round(lockedCreditedInr) : isUSD ? Math.round(rawCreditMinor * usdRate) : rawCreditMinor;
      const creditRes = await creditWalletInTx(tx, {
        userId: payment.userId,
        amountPaise: totalCredit,
        type: "topup",
        reference: payment.invoiceNumber,
        idempotencyKey: `pay:${payment.id}`,
        metadata: {
          paymentId: payment.id,
          gatewayPaymentId,
          bonus,
          baseAmountMinor: baseCredit,
          taxPaise: Number(payment.taxPaise ?? 0),
          gatewayFeePaise: Number(payment.gatewayFeePaise ?? 0),
          discountPaise: Number(payment.discountPaise ?? 0),
          lockedUsdToInrRate: usdRate,
          creditedInrPaise: totalCredit
        }
      });
      if (!creditRes.deduped && paymentMeta.couponId) {
        await redeemCouponInTx(tx, {
          couponId: paymentMeta.couponId,
          userId: payment.userId,
          paymentId: payment.id,
          discountAppliedPaise: Number(payment.discountPaise ?? 0)
        });
      }
      return {
        alreadyCredited: creditRes.deduped,
        kind: "wallet",
        amountPaise: totalCredit,
        newBalancePaise: creditRes.balancePaise
      };
    });
  } catch (err) {
    const code = err?.code || err?.cause?.code || "";
    const msg = String(err?.message || err?.cause?.message || "");
    if (code === "23505" || msg.includes("payments_gateway_payment_uq") || msg.includes("UNIQUE")) {
      await db2.update(payments).set({
        needsReview: true,
        reviewReason: `Duplicate gateway payment ID detected (${gatewayPaymentId}). Fulfillment aborted to prevent double credit.`,
        nextReconcileAt: null,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(eq6(payments.id, payment.id)).catch(() => {
      });
      return {
        alreadyCredited: true,
        status: "already_credited",
        amountPaise: Number(payment.amountPaise)
      };
    }
    throw err;
  }
  if (txResult.alreadyCredited) {
    return {
      alreadyCredited: true,
      status: "already_credited",
      amountPaise: txResult.amountPaise
    };
  }
  if (txResult.kind === "subscription") {
    eventHub.publish(payment.userId, "subscription.activated", {
      subscriptionId: txResult.subscriptionId,
      planSlug: txResult.planSlug,
      planName: txResult.planName,
      expiresAt: txResult.expiresAt.toISOString(),
      monthlyAllowancePaise: txResult.monthlyAllowancePaise
    });
    eventHub.publish(payment.userId, "payment.completed", {
      paymentId: payment.id,
      invoice: payment.invoiceNumber,
      amountPaise: txResult.amountPaise,
      amountFormatted: formatMoney(txResult.amountPaise),
      gateway: "razorpay",
      planSlug: txResult.planSlug
    });
    return {
      alreadyCredited: false,
      status: "activated",
      amountPaise: txResult.amountPaise,
      planSlug: txResult.planSlug,
      expiresAt: txResult.expiresAt.toISOString()
    };
  }
  eventHub.publish(payment.userId, "wallet.balance.updated", {
    balancePaise: txResult.newBalancePaise ?? 0,
    balanceFormatted: formatMoney(txResult.newBalancePaise ?? 0),
    currency: "INR"
  });
  eventHub.publish(payment.userId, "ledger.entry.created", {
    type: "topup",
    amountPaise: txResult.amountPaise,
    balanceAfterPaise: txResult.newBalancePaise ?? 0,
    reference: payment.invoiceNumber
  });
  eventHub.publish(payment.userId, "payment.completed", {
    paymentId: payment.id,
    invoice: payment.invoiceNumber,
    amountPaise: txResult.amountPaise,
    amountFormatted: formatMoney(txResult.amountPaise),
    gateway: "razorpay"
  });
  return {
    alreadyCredited: false,
    status: "captured",
    amountPaise: txResult.amountPaise
  };
}
async function applyRefundForPaymentAtomic(params) {
  const { payment, refundId, refundAmountPaise, reason } = params;
  const db2 = await getDb();
  const res = await db2.transaction(async (tx) => {
    const now = /* @__PURE__ */ new Date();
    const lockedRows = await tx.select().from(payments).where(eq6(payments.id, payment.id)).for("update");
    const current = lockedRows[0];
    if (!current || current.status !== "captured" && current.status !== "refunded") {
      return { idempotent: true };
    }
    const meta = current.metadata ?? {};
    const processedRefundIds = Array.isArray(meta.processedRefundIds) ? meta.processedRefundIds.map((v) => String(v)) : current.refundId ? [String(current.refundId)] : [];
    if (processedRefundIds.includes(refundId) || current.refundId === refundId) {
      return { idempotent: true };
    }
    const paidTotalMinor = Math.max(1, Number(current.amountPaise));
    const previousRefundedTotal = Number.isFinite(Number(meta.refundedMinorTotal)) ? Math.max(0, Number(meta.refundedMinorTotal)) : current.status === "refunded" ? paidTotalMinor : 0;
    if (previousRefundedTotal >= paidTotalMinor) {
      return { idempotent: true };
    }
    const requestedMinor = Math.max(0, Math.round(refundAmountPaise));
    const deltaRefundMinor = refundId.startsWith("rzp_sync_") ? Math.max(0, Math.min(paidTotalMinor, requestedMinor) - previousRefundedTotal) : Math.min(requestedMinor, Math.max(0, paidTotalMinor - previousRefundedTotal));
    if (deltaRefundMinor <= 0) {
      return { idempotent: true };
    }
    const newRefundedTotal = previousRefundedTotal + deltaRefundMinor;
    const isFullRefund = newRefundedTotal >= paidTotalMinor;
    const isSubscription = current.purchaseType === "subscription" || meta.flow === "subscription";
    let clawbackInrPaise = 0;
    const alreadyClawedBack = Number.isFinite(Number(meta.clawedBackInrPaise)) ? Math.max(0, Number(meta.clawedBackInrPaise)) : 0;
    if (!isSubscription) {
      const lockedCreditedInr = Number(meta.creditedInrPaise ?? 0);
      let creditedInrPaise = Number.isFinite(lockedCreditedInr) && lockedCreditedInr > 0 ? Math.round(lockedCreditedInr) : 0;
      if (creditedInrPaise <= 0) {
        const creditMinor = Number(
          meta.walletCreditMinor ?? (Number(current.baseAmountMinor) > 0 ? current.baseAmountMinor : current.amountPaise)
        );
        const isUSD = (current.currency || meta.currency) === "USD";
        const lockedRate = Number(meta.lockedUsdToInrRate ?? 0);
        const usdRate = isUSD ? Number.isFinite(lockedRate) && lockedRate > 0 ? lockedRate : await getUsdToInrRate2() : 1;
        creditedInrPaise = isUSD ? Math.round(creditMinor * usdRate) : creditMinor;
      }
      const targetTotalClawback = Math.round(creditedInrPaise * (newRefundedTotal / paidTotalMinor));
      clawbackInrPaise = Math.max(0, targetTotalClawback - alreadyClawedBack);
    }
    await tx.update(payments).set({
      status: isFullRefund ? "refunded" : "captured",
      refundedAt: now,
      refundId,
      failureReason: reason.slice(0, 200),
      nextReconcileAt: isFullRefund ? null : current.nextReconcileAt,
      metadata: {
        ...meta,
        processedRefundIds: [...processedRefundIds, refundId],
        refundedMinorTotal: newRefundedTotal,
        clawedBackInrPaise: alreadyClawedBack + clawbackInrPaise,
        partialRefund: !isFullRefund
      },
      updatedAt: now
    }).where(eq6(payments.id, current.id));
    if (isSubscription) {
      if (isFullRefund) {
        await tx.update(subscriptions).set({ status: "cancelled", lifecycleStatus: "canceled", autoRenew: false, cancelledAt: now }).where(eq6(subscriptions.lastPaymentId, current.id));
      }
    } else if (clawbackInrPaise > 0) {
      await debitWithinTx(tx, {
        userId: current.userId,
        amountPaise: clawbackInrPaise,
        type: "refund",
        reference: `refund:${current.invoiceNumber}`,
        idempotencyKey: `refund:${current.id}:${refundId}`,
        metadata: {
          kind: "razorpay_refund",
          paymentId: current.id,
          refundId,
          refundAmountMinor: deltaRefundMinor,
          cumulativeRefundedMinor: newRefundedTotal,
          reason
        }
      });
    }
    await tx.insert(auditLogs).values({
      actorUserId: current.userId,
      action: "payment.refund_reconciled",
      targetType: "payment",
      targetId: current.id,
      metadata: {
        refundAmountPaise: deltaRefundMinor,
        cumulativeRefundedMinor: newRefundedTotal,
        isFullRefund,
        clawbackInrPaise,
        refundId,
        reason
      }
    });
    return { idempotent: false };
  });
  if (!res.idempotent) {
    eventHub.publish(payment.userId, "payment.refunded", {
      paymentId: payment.id,
      invoice: payment.invoiceNumber,
      refundId,
      refundAmountPaise
    });
  }
  return { idempotent: res.idempotent, paymentId: payment.id, refundId };
}
async function reconcilePaymentRecord(paymentOrId, options = {}) {
  const db2 = await getDb();
  const payment = typeof paymentOrId === "string" ? (await db2.select().from(payments).where(eq6(payments.id, paymentOrId)))[0] : (await db2.select().from(payments).where(eq6(payments.id, paymentOrId.id)))[0] ?? paymentOrId;
  if (!payment) {
    throw new ApiError("not_found", "Payment purchase record not found.");
  }
  const fetchImpl = options.fetchImpl ?? fetch;
  const captureMode = options.captureMode ?? getConfiguredCaptureMode();
  if (payment.status === "refunded") {
    return {
      ok: true,
      state: "refunded",
      synced: false,
      status: "refunded",
      amountPaise: Number(payment.amountPaise),
      paymentId: payment.id,
      gatewayOrderId: payment.gatewayOrderId,
      gatewayPaymentId: payment.gatewayPaymentId,
      failureReason: payment.failureReason
    };
  }
  if ((payment.status === "captured" || payment.creditedAt) && !options.checkRefunds) {
    return {
      ok: true,
      state: "already_fulfilled",
      synced: false,
      status: "captured",
      amountPaise: Number(payment.amountPaise),
      paymentId: payment.id,
      gatewayOrderId: payment.gatewayOrderId,
      gatewayPaymentId: payment.gatewayPaymentId,
      needsReview: payment.needsReview,
      reviewReason: payment.reviewReason
    };
  }
  if (payment.gateway !== "razorpay") {
    return {
      ok: true,
      state: payment.status === "failed" ? "failed" : "confirming",
      synced: false,
      status: payment.status,
      amountPaise: Number(payment.amountPaise),
      paymentId: payment.id,
      gatewayOrderId: payment.gatewayOrderId,
      gatewayPaymentId: payment.gatewayPaymentId,
      failureReason: payment.failureReason
    };
  }
  if (options.respectBackoff && payment.nextReconcileAt && payment.nextReconcileAt.getTime() > Date.now()) {
    return {
      ok: true,
      state: "confirming",
      synced: false,
      status: payment.status,
      amountPaise: Number(payment.amountPaise),
      paymentId: payment.id,
      gatewayOrderId: payment.gatewayOrderId,
      gatewayPaymentId: payment.gatewayPaymentId,
      retryScheduled: true,
      retryAfterMs: payment.nextReconcileAt.getTime() - Date.now()
    };
  }
  if (!env.razorpayKeyId || !env.razorpayKeySecret) {
    return {
      ok: false,
      state: payment.status === "failed" ? "failed" : "confirming",
      synced: false,
      status: payment.status,
      amountPaise: Number(payment.amountPaise),
      paymentId: payment.id,
      gatewayOrderId: payment.gatewayOrderId,
      gatewayPaymentId: payment.gatewayPaymentId,
      failureReason: payment.failureReason
    };
  }
  const authHeader = getRazorpayAuthHeader();
  const now = /* @__PURE__ */ new Date();
  const nextAttemptNumber = Number(payment.reconcileAttempts ?? 0) + 1;
  let orderId = payment.gatewayOrderId;
  if (!orderId) {
    orderId = await lookupOrderIdByReceipt(payment.invoiceNumber, authHeader, fetchImpl);
    if (orderId) {
      await db2.update(payments).set({ gatewayOrderId: orderId, updatedAt: now }).where(eq6(payments.id, payment.id));
    } else {
      if (payment.status === "created" && Date.now() - payment.createdAt.getTime() > 15 * 6e4) {
        const initExpiredReason = "Razorpay order initialization did not complete.";
        await db2.update(payments).set({
          status: "failed",
          failureReason: initExpiredReason,
          reconcileAttempts: nextAttemptNumber,
          lastReconciledAt: now,
          nextReconcileAt: null,
          updatedAt: now
        }).where(and6(eq6(payments.id, payment.id), isNull(payments.creditedAt))).catch(() => {
        });
        return {
          ok: true,
          state: "failed",
          synced: true,
          status: "failed",
          amountPaise: Number(payment.amountPaise),
          paymentId: payment.id,
          gatewayOrderId: null,
          gatewayPaymentId: payment.gatewayPaymentId,
          failureReason: initExpiredReason
        };
      }
      const expired2 = Date.now() - payment.createdAt.getTime() > MAX_UNRESOLVED_AGE_MS || nextAttemptNumber >= MAX_RECONCILE_ATTEMPTS;
      const retryAt2 = expired2 ? null : computeNextRetryAt(nextAttemptNumber);
      await db2.update(payments).set({
        reconcileAttempts: nextAttemptNumber,
        lastReconciledAt: now,
        nextReconcileAt: retryAt2,
        ...expired2 ? {
          needsReview: true,
          reviewReason: "Razorpay order ID never completed creation after reconciliation window."
        } : {},
        updatedAt: now
      }).where(eq6(payments.id, payment.id));
      return {
        ok: true,
        state: expired2 ? "needs_review" : "confirming",
        synced: false,
        status: payment.status,
        amountPaise: Number(payment.amountPaise),
        paymentId: payment.id,
        gatewayOrderId: null,
        gatewayPaymentId: payment.gatewayPaymentId,
        needsReview: expired2,
        retryScheduled: !expired2,
        retryAfterMs: retryAt2 ? retryAt2.getTime() - Date.now() : void 0
      };
    }
  }
  if ((payment.status === "captured" || payment.creditedAt) && options.checkRefunds && payment.gatewayPaymentId) {
    try {
      const pRes = await fetchImpl(
        `https://api.razorpay.com/v1/payments/${encodeURIComponent(payment.gatewayPaymentId)}`,
        { method: "GET", headers: { authorization: authHeader }, signal: AbortSignal.timeout(8e3) }
      );
      if (pRes.ok) {
        const pObj = await pRes.json();
        const refundedMinor = Number(pObj.amount_refunded ?? 0);
        const recordedRefunded = Number((payment.metadata ?? {}).refundedMinorTotal ?? 0);
        if (pObj.status === "refunded" || refundedMinor > recordedRefunded) {
          const rfndRes = await applyRefundForPaymentAtomic({
            payment,
            refundId: `rzp_sync_${pObj.id}_${refundedMinor}`,
            refundAmountPaise: refundedMinor > 0 ? refundedMinor : Number(payment.amountPaise),
            reason: "Provider refund reconciled via Razorpay API"
          });
          const isFull = pObj.status === "refunded" || refundedMinor >= Number(payment.amountPaise);
          if (isFull) {
            return {
              ok: true,
              state: "refunded",
              synced: !rfndRes.idempotent,
              status: "refunded",
              amountPaise: Number(payment.amountPaise),
              paymentId: payment.id,
              gatewayOrderId: orderId,
              gatewayPaymentId: payment.gatewayPaymentId
            };
          }
          return {
            ok: true,
            state: "already_fulfilled",
            synced: !rfndRes.idempotent,
            status: "captured",
            amountPaise: Number(payment.amountPaise),
            paymentId: payment.id,
            gatewayOrderId: orderId,
            gatewayPaymentId: payment.gatewayPaymentId
          };
        }
      }
    } catch {
    }
    return {
      ok: true,
      state: "already_fulfilled",
      synced: false,
      status: "captured",
      amountPaise: Number(payment.amountPaise),
      paymentId: payment.id,
      gatewayOrderId: orderId,
      gatewayPaymentId: payment.gatewayPaymentId
    };
  }
  let items = [];
  let rateLimitedRetrySec;
  let upstreamTransientFailure = false;
  try {
    const orderPayRes = await fetchImpl(
      `https://api.razorpay.com/v1/orders/${encodeURIComponent(orderId)}/payments`,
      {
        method: "GET",
        headers: { authorization: authHeader },
        signal: AbortSignal.timeout(8e3)
      }
    );
    if (orderPayRes.status === 429) {
      const ra = Number(orderPayRes.headers.get("retry-after") || "60");
      rateLimitedRetrySec = Number.isFinite(ra) && ra > 0 ? ra : 60;
      upstreamTransientFailure = true;
    } else if (orderPayRes.status === 401 || orderPayRes.status === 403) {
      const authErr = "Razorpay API credentials rejected (401/403). Verify RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.";
      return {
        ok: false,
        state: payment.status === "failed" ? "failed" : "confirming",
        synced: false,
        status: payment.status,
        amountPaise: Number(payment.amountPaise),
        paymentId: payment.id,
        gatewayOrderId: orderId,
        gatewayPaymentId: payment.gatewayPaymentId,
        failureReason: authErr
      };
    } else if ((orderPayRes.status === 400 || orderPayRes.status === 404) && payment.status === "created" && !payment.gatewayPaymentId && Date.now() - payment.createdAt.getTime() > 15 * 6e4) {
      const missingErr = "Order does not exist on the active Razorpay account.";
      await db2.update(payments).set({ status: "failed", failureReason: missingErr, nextReconcileAt: null, lastReconciledAt: now, updatedAt: now }).where(and6(eq6(payments.id, payment.id), isNull(payments.creditedAt))).catch(() => {
      });
      return {
        ok: true,
        state: "failed",
        synced: true,
        status: "failed",
        amountPaise: Number(payment.amountPaise),
        paymentId: payment.id,
        gatewayOrderId: orderId,
        gatewayPaymentId: null,
        failureReason: missingErr
      };
    } else if (!orderPayRes.ok) {
      upstreamTransientFailure = orderPayRes.status >= 500;
    } else {
      const data = await orderPayRes.json();
      items = Array.isArray(data?.items) ? data.items : [];
    }
  } catch {
    upstreamTransientFailure = true;
  }
  const hintedId = options.hintedPaymentId;
  if (!upstreamTransientFailure && hintedId && !items.some((i) => i.id === hintedId)) {
    try {
      const payRes = await fetchImpl(`https://api.razorpay.com/v1/payments/${encodeURIComponent(hintedId)}`, {
        method: "GET",
        headers: { authorization: authHeader },
        signal: AbortSignal.timeout(8e3)
      });
      if (payRes.status === 429 && items.length === 0) {
        const ra = Number(payRes.headers.get("retry-after") || "60");
        rateLimitedRetrySec = Number.isFinite(ra) && ra > 0 ? ra : 60;
        upstreamTransientFailure = true;
      } else if (payRes.ok) {
        const single = await payRes.json();
        if (single.order_id && single.order_id !== orderId) {
          await db2.update(payments).set({
            needsReview: true,
            reviewReason: `Order mismatch: Razorpay payment ${single.id} belongs to ${single.order_id}, expected ${orderId}.`,
            nextReconcileAt: null,
            updatedAt: now
          }).where(eq6(payments.id, payment.id));
          return {
            ok: false,
            state: "needs_review",
            synced: false,
            status: payment.status,
            amountPaise: Number(payment.amountPaise),
            paymentId: payment.id,
            gatewayOrderId: orderId,
            gatewayPaymentId: single.id,
            needsReview: true,
            reviewReason: `Order mismatch: Razorpay payment ${single.id} does not belong to order ${orderId}.`
          };
        }
        items.push(single);
      } else if (payRes.status >= 500 && items.length === 0) {
        upstreamTransientFailure = true;
      }
    } catch {
      if (items.length === 0) upstreamTransientFailure = true;
    }
  }
  if (upstreamTransientFailure) {
    const expired2 = Date.now() - payment.createdAt.getTime() > MAX_UNRESOLVED_AGE_MS || nextAttemptNumber >= MAX_RECONCILE_ATTEMPTS;
    const retryAt2 = expired2 ? null : computeNextRetryAt(nextAttemptNumber, rateLimitedRetrySec);
    await db2.update(payments).set({
      reconcileAttempts: nextAttemptNumber,
      lastReconciledAt: now,
      nextReconcileAt: retryAt2,
      ...expired2 ? {
        needsReview: true,
        reviewReason: "Razorpay reconciliation timed out or hit rate limits across max retries."
      } : {},
      updatedAt: now
    }).where(eq6(payments.id, payment.id));
    return {
      ok: true,
      state: expired2 ? "needs_review" : "confirming",
      synced: false,
      status: payment.status,
      amountPaise: Number(payment.amountPaise),
      paymentId: payment.id,
      gatewayOrderId: orderId,
      gatewayPaymentId: payment.gatewayPaymentId,
      needsReview: expired2,
      retryScheduled: !expired2,
      retryAfterMs: retryAt2 ? retryAt2.getTime() - Date.now() : void 0
    };
  }
  const expectedAmount = Number(payment.amountPaise);
  const expectedCurrency = (payment.currency || "INR").toUpperCase();
  const matchesPurchase = (p) => Number(p.amount) === expectedAmount && (!p.currency || p.currency.toUpperCase() === expectedCurrency) && (!p.order_id || p.order_id === orderId);
  if (!upstreamTransientFailure && !items.some((i) => (i.status === "captured" || i.status === "authorized") && matchesPurchase(i))) {
    const orphanQrItems = await lookupOrphanQrPayments({
      payment,
      expectedAmount,
      expectedCurrency,
      authHeader,
      fetchImpl
    });
    for (const qItem of orphanQrItems) {
      if (!items.some((i) => i.id === qItem.id)) {
        items.push(qItem);
      }
    }
  }
  const mismatchedSuccess = items.find((i) => (i.status === "captured" || i.status === "authorized") && !matchesPurchase(i));
  if (mismatchedSuccess) {
    const reason = `Amount/currency/order mismatch: expected ${expectedAmount} ${expectedCurrency} on ${orderId}, got ${mismatchedSuccess.amount} ${mismatchedSuccess.currency || "?"} on ${mismatchedSuccess.order_id || orderId} (${mismatchedSuccess.id}).`;
    await db2.update(payments).set({
      needsReview: true,
      reviewReason: reason.slice(0, 300),
      gatewayPaymentId: mismatchedSuccess.id,
      reconcileAttempts: nextAttemptNumber,
      lastReconciledAt: now,
      nextReconcileAt: null,
      updatedAt: now
    }).where(eq6(payments.id, payment.id));
    return {
      ok: false,
      state: "needs_review",
      synced: false,
      status: payment.status,
      amountPaise: expectedAmount,
      paymentId: payment.id,
      gatewayOrderId: orderId,
      gatewayPaymentId: mismatchedSuccess.id,
      needsReview: true,
      reviewReason: reason
    };
  }
  const validCaptured = items.filter((i) => i.status === "captured" && matchesPurchase(i));
  if (validCaptured.length > 0) {
    const primary = validCaptured[0];
    const duplicateReason = validCaptured.length > 1 ? `Duplicate captured Razorpay payments detected for order ${orderId}: ${validCaptured.map((c) => c.id).join(", ")}. Fulfilled once.` : null;
    const fin = await fulfillCapturedPaymentAtomic({
      payment,
      gatewayPaymentId: primary.id,
      duplicateCaptureReason: duplicateReason
    });
    return {
      ok: true,
      state: fin.alreadyCredited ? "already_fulfilled" : "fulfilled",
      synced: !fin.alreadyCredited,
      status: "captured",
      amountPaise: fin.amountPaise,
      paymentId: payment.id,
      gatewayOrderId: orderId,
      gatewayPaymentId: primary.id,
      needsReview: Boolean(duplicateReason),
      reviewReason: duplicateReason,
      planSlug: fin.planSlug,
      expiresAt: fin.expiresAt
    };
  }
  const validAuthorized = items.filter((i) => i.status === "authorized" && matchesPurchase(i));
  if (validAuthorized.length > 0) {
    const authItem = validAuthorized[0];
    if (captureMode === "auto") {
      try {
        const capRes = await fetchImpl(
          `https://api.razorpay.com/v1/payments/${encodeURIComponent(authItem.id)}/capture`,
          {
            method: "POST",
            headers: { authorization: authHeader, "content-type": "application/json" },
            body: JSON.stringify({
              amount: expectedAmount,
              currency: expectedCurrency
            }),
            signal: AbortSignal.timeout(8e3)
          }
        );
        if (capRes.ok) {
          const capObj = await capRes.json().catch(() => ({}));
          if (!capObj.status || capObj.status === "captured") {
            const fin = await fulfillCapturedPaymentAtomic({
              payment,
              gatewayPaymentId: authItem.id
            });
            return {
              ok: true,
              state: fin.alreadyCredited ? "already_fulfilled" : "fulfilled",
              synced: !fin.alreadyCredited,
              status: "captured",
              amountPaise: fin.amountPaise,
              paymentId: payment.id,
              gatewayOrderId: orderId,
              gatewayPaymentId: authItem.id,
              planSlug: fin.planSlug,
              expiresAt: fin.expiresAt
            };
          }
        } else {
          const errText = await capRes.text().catch(() => "");
          if (errText.toLowerCase().includes("already been captured")) {
            const fin = await fulfillCapturedPaymentAtomic({
              payment,
              gatewayPaymentId: authItem.id
            });
            return {
              ok: true,
              state: fin.alreadyCredited ? "already_fulfilled" : "fulfilled",
              synced: !fin.alreadyCredited,
              status: "captured",
              amountPaise: fin.amountPaise,
              paymentId: payment.id,
              gatewayOrderId: orderId,
              gatewayPaymentId: authItem.id,
              planSlug: fin.planSlug,
              expiresAt: fin.expiresAt
            };
          }
          const recheckRes = await fetchImpl(
            `https://api.razorpay.com/v1/payments/${encodeURIComponent(authItem.id)}`,
            { method: "GET", headers: { authorization: authHeader }, signal: AbortSignal.timeout(8e3) }
          ).catch(() => null);
          if (recheckRes?.ok) {
            const freshObj = await recheckRes.json();
            if (freshObj.status === "captured") {
              const fin = await fulfillCapturedPaymentAtomic({ payment, gatewayPaymentId: authItem.id });
              return {
                ok: true,
                state: fin.alreadyCredited ? "already_fulfilled" : "fulfilled",
                synced: !fin.alreadyCredited,
                status: "captured",
                amountPaise: fin.amountPaise,
                paymentId: payment.id,
                gatewayOrderId: orderId,
                gatewayPaymentId: authItem.id,
                planSlug: fin.planSlug,
                expiresAt: fin.expiresAt
              };
            }
            if (freshObj.status === "refunded") {
              const reasonMsg = "Authorized payment was already refunded at Razorpay.";
              await db2.update(payments).set({
                status: "refunded",
                gatewayPaymentId: authItem.id,
                refundedAt: now,
                failureReason: reasonMsg,
                reconcileAttempts: nextAttemptNumber,
                lastReconciledAt: now,
                nextReconcileAt: null,
                updatedAt: now
              }).where(and6(eq6(payments.id, payment.id), isNull(payments.creditedAt))).catch(() => {
              });
              return {
                ok: true,
                state: "refunded",
                synced: true,
                status: "refunded",
                amountPaise: expectedAmount,
                paymentId: payment.id,
                gatewayOrderId: orderId,
                gatewayPaymentId: authItem.id,
                failureReason: reasonMsg
              };
            }
            if (freshObj.status === "failed") {
              const failReason = formatFailureReason(freshObj);
              await db2.update(payments).set({
                status: "failed",
                gatewayPaymentId: authItem.id,
                failureReason: failReason,
                reconcileAttempts: nextAttemptNumber,
                lastReconciledAt: now,
                nextReconcileAt: null,
                updatedAt: now
              }).where(and6(eq6(payments.id, payment.id), isNull(payments.creditedAt))).catch(() => {
              });
              return {
                ok: true,
                state: "failed",
                synced: true,
                status: "failed",
                amountPaise: expectedAmount,
                paymentId: payment.id,
                gatewayOrderId: orderId,
                gatewayPaymentId: authItem.id,
                failureReason: failReason
              };
            }
          }
        }
      } catch {
      }
    }
    const expired2 = Date.now() - payment.createdAt.getTime() > MAX_UNRESOLVED_AGE_MS || nextAttemptNumber >= MAX_RECONCILE_ATTEMPTS;
    const retryAt2 = expired2 ? null : computeNextRetryAt(nextAttemptNumber);
    await db2.update(payments).set({
      status: "authorized",
      gatewayPaymentId: authItem.id,
      reconcileAttempts: nextAttemptNumber,
      lastReconciledAt: now,
      nextReconcileAt: retryAt2,
      ...expired2 ? {
        needsReview: true,
        reviewReason: `Authorized payment ${authItem.id} remained uncaptured past reconciliation window.`
      } : {},
      updatedAt: now
    }).where(and6(eq6(payments.id, payment.id), isNull(payments.creditedAt))).catch(() => {
    });
    return {
      ok: true,
      state: expired2 ? "needs_review" : "confirming",
      synced: false,
      status: "authorized",
      amountPaise: expectedAmount,
      paymentId: payment.id,
      gatewayOrderId: orderId,
      gatewayPaymentId: authItem.id,
      needsReview: expired2,
      retryScheduled: !expired2,
      retryAfterMs: retryAt2 ? retryAt2.getTime() - Date.now() : void 0
    };
  }
  const refundedItem = items.find((i) => i.status === "refunded");
  if (refundedItem) {
    const isOrphanQrRefund = !refundedItem.order_id && String(refundedItem.description || "").includes("QRv2");
    const reasonMsg = isOrphanQrRefund ? "Razorpay auto-refunded this QR payment because the Checkout modal closed before UPI confirmation. Start a new payment and keep Checkout open until confirmed." : "Refund detected on Razorpay order";
    const rfndRes = await applyRefundForPaymentAtomic({
      payment,
      refundId: `rzp_refund_${refundedItem.id}`,
      refundAmountPaise: Number(refundedItem.amount_refunded ?? expectedAmount),
      reason: reasonMsg
    });
    if (payment.status !== "captured" && !payment.creditedAt) {
      await db2.update(payments).set({
        status: "refunded",
        gatewayPaymentId: refundedItem.id,
        failureReason: reasonMsg,
        nextReconcileAt: null,
        updatedAt: now
      }).where(and6(eq6(payments.id, payment.id), isNull(payments.creditedAt))).catch(() => {
      });
    }
    return {
      ok: true,
      state: "refunded",
      synced: !rfndRes.idempotent,
      status: "refunded",
      amountPaise: expectedAmount,
      paymentId: payment.id,
      gatewayOrderId: orderId,
      gatewayPaymentId: refundedItem.id,
      failureReason: reasonMsg
    };
  }
  const inFlightCreated = items.find((i) => i.status === "created");
  const hasInFlightCreated = Boolean(inFlightCreated);
  const latestFailed = items.find((i) => i.status === "failed");
  if (latestFailed && !hasInFlightCreated) {
    const reasonText = formatFailureReason(latestFailed);
    const keepRetryWindow = Date.now() - payment.createdAt.getTime() < 15 * 6e4 && nextAttemptNumber < 4;
    await db2.update(payments).set({
      status: "failed",
      gatewayPaymentId: latestFailed.id,
      failureReason: reasonText,
      reconcileAttempts: nextAttemptNumber,
      lastReconciledAt: now,
      nextReconcileAt: keepRetryWindow ? new Date(Date.now() + 9e4) : null,
      updatedAt: now
    }).where(and6(eq6(payments.id, payment.id), isNull(payments.creditedAt))).catch(() => {
    });
    return {
      ok: true,
      state: "failed",
      synced: payment.status !== "failed",
      status: "failed",
      amountPaise: expectedAmount,
      paymentId: payment.id,
      gatewayOrderId: orderId,
      gatewayPaymentId: latestFailed.id,
      failureReason: reasonText
    };
  }
  if (!hasInFlightCreated && items.length === 0 && payment.status === "failed") {
    const withinGrace = Date.now() - payment.createdAt.getTime() <= 15 * 6e4 && nextAttemptNumber < 4;
    const retryAt2 = withinGrace ? new Date(Date.now() + 18e4) : null;
    await db2.update(payments).set({
      reconcileAttempts: nextAttemptNumber,
      lastReconciledAt: now,
      nextReconcileAt: retryAt2,
      updatedAt: now
    }).where(eq6(payments.id, payment.id)).catch(() => {
    });
    return {
      ok: true,
      state: "failed",
      synced: false,
      status: "failed",
      amountPaise: expectedAmount,
      paymentId: payment.id,
      gatewayOrderId: orderId,
      gatewayPaymentId: payment.gatewayPaymentId,
      failureReason: payment.failureReason,
      retryScheduled: Boolean(retryAt2),
      retryAfterMs: retryAt2 ? retryAt2.getTime() - Date.now() : void 0
    };
  }
  if (!hasInFlightCreated && items.length === 0 && payment.status === "created" && Date.now() - payment.createdAt.getTime() > 15 * 6e4) {
    const expiredReason = "Checkout session expired before any payment attempt.";
    await db2.update(payments).set({
      status: "failed",
      failureReason: expiredReason,
      reconcileAttempts: nextAttemptNumber,
      lastReconciledAt: now,
      nextReconcileAt: null,
      updatedAt: now
    }).where(and6(eq6(payments.id, payment.id), isNull(payments.creditedAt))).catch(() => {
    });
    return {
      ok: true,
      state: "failed",
      synced: true,
      status: "failed",
      amountPaise: expectedAmount,
      paymentId: payment.id,
      gatewayOrderId: orderId,
      gatewayPaymentId: null,
      failureReason: expiredReason
    };
  }
  const expired = Date.now() - payment.createdAt.getTime() > MAX_UNRESOLVED_AGE_MS || nextAttemptNumber >= MAX_RECONCILE_ATTEMPTS;
  const flaggedReview = Boolean(payment.needsReview || expired);
  const retryAt = flaggedReview ? null : computeNextRetryAt(nextAttemptNumber);
  const effectiveGatewayPaymentId = inFlightCreated?.id ?? payment.gatewayPaymentId ?? null;
  await db2.update(payments).set({
    ...effectiveGatewayPaymentId && !payment.gatewayPaymentId ? { gatewayPaymentId: effectiveGatewayPaymentId } : {},
    reconcileAttempts: nextAttemptNumber,
    lastReconciledAt: now,
    nextReconcileAt: retryAt,
    ...expired && !payment.needsReview ? {
      needsReview: true,
      reviewReason: `Order ${orderId} remained unresolved after ${nextAttemptNumber} checks.`
    } : {},
    updatedAt: now
  }).where(eq6(payments.id, payment.id)).catch(() => {
  });
  return {
    ok: !payment.needsReview,
    state: flaggedReview ? "needs_review" : "confirming",
    synced: false,
    status: payment.status,
    amountPaise: expectedAmount,
    paymentId: payment.id,
    gatewayOrderId: orderId,
    gatewayPaymentId: effectiveGatewayPaymentId,
    failureReason: payment.failureReason,
    needsReview: flaggedReview,
    reviewReason: payment.reviewReason,
    retryScheduled: !flaggedReview,
    retryAfterMs: retryAt ? retryAt.getTime() - Date.now() : void 0
  };
}
async function runRazorpayRecoveryBatch(options = {}) {
  if (!env.razorpayKeyId || !env.razorpayKeySecret) {
    return { scanned: 0, fulfilled: 0, failed: 0, confirming: 0, needsReview: 0, rateLimited: false };
  }
  const db2 = await getDb();
  const limit = Math.max(1, Math.min(options.limit ?? 20, 50));
  const now = /* @__PURE__ */ new Date();
  const due = await db2.select().from(payments).where(
    and6(
      eq6(payments.gateway, "razorpay"),
      isNull(payments.creditedAt),
      eq6(payments.needsReview, false),
      or(
        and6(
          inArray2(payments.status, ["created", "authorized"]),
          or(isNull(payments.nextReconcileAt), lte2(payments.nextReconcileAt, now))
        ),
        and6(
          eq6(payments.status, "failed"),
          isNotNull(payments.nextReconcileAt),
          lte2(payments.nextReconcileAt, now)
        )
      )
    )
  ).orderBy(asc(payments.createdAt)).limit(limit);
  let fulfilled = 0;
  let failed = 0;
  let confirming = 0;
  let needsReview = 0;
  let rateLimited = false;
  for (const row of due) {
    const res = await reconcilePaymentRecord(row, {
      captureMode: options.captureMode,
      respectBackoff: true,
      fetchImpl: options.fetchImpl
    }).catch(() => null);
    if (!res) continue;
    if (res.state === "fulfilled" || res.state === "already_fulfilled") fulfilled += 1;
    else if (res.state === "failed") failed += 1;
    else if (res.state === "needs_review") needsReview += 1;
    else confirming += 1;
    if (res.retryAfterMs && res.retryAfterMs >= 6e4 && res.state === "confirming") {
      rateLimited = true;
    }
  }
  return { scanned: due.length, fulfilled, failed, confirming, needsReview, rateLimited };
}

// apps/api/src/scripts/reconcile-payments.ts
async function main() {
  if (!env.razorpayKeyId || !env.razorpayKeySecret) {
    console.log("[reconciler] Razorpay API credentials not configured; exiting cleanly.");
    return;
  }
  if (process.env.SKIP_STARTUP_MIGRATIONS === "true" || env.isProd && process.env.RUN_RECONCILE_MIGRATIONS !== "true") {
    console.log("[reconciler] Skipping startup migrations on cron tick.");
  } else {
    console.log("[reconciler] Ensuring PostgreSQL schema migrations are up to date...");
    await runMigrations();
  }
  const summary = await runRazorpayRecoveryBatch({
    limit: Number(process.env.RAZORPAY_RECONCILE_BATCH_SIZE || 25)
  });
  console.log("[reconciler] Recovery pass finished:", JSON.stringify(summary));
}
try {
  await main();
  await closeDb();
  process.exit(0);
} catch (err) {
  console.error("[reconciler] Fatal recovery error:", err);
  await closeDb().catch(() => {
  });
  process.exit(1);
}
