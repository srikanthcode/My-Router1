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
  "deepseek-v4.1-flash",
  "qwen3.8-27b",
  "glm-5.3-flash",
  "gpt-oss-20b"
];
var COMBO_10_MODELS = [
  ...COMBO_4_MODELS,
  "gpt-oss-120b",
  "claude-haiku-5.5",
  "gpt-6-luna",
  "mimo-v2.6-flash",
  "qwen3.6-27b",
  "mistral-small-3.2"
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
        "4 verified text models: DeepSeek V4.1 Flash, Qwen3.8 27B, GLM-5.3 Flash, GPT-OSS 20B",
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
        "Includes Claude Haiku 5.5, GPT-6 Luna, GPT-OSS 120B and MiMo V2.6 Flash routes",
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
  const activeSlugs = process.env.VITEST ? ["tokenrouter", "packet", "sandbase", "sybil", "100milionseek", "ovh-kepler", "cantrustai", "blockrun", "aihorde", "prorouter-gateway", "freemodels", "requesty", "groq", "openrouter", "nabh", "openai"] : ["tokenrouter", "packet", "sandbase", "sybil", "100milionseek", "ovh-kepler", "cantrustai", "blockrun", "aihorde"];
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
      "ovh-kepler": 6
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
    for (const link of m.links) {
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
    const allowedProviderIds = m.links.map((l) => providerBySlug.get(l.provider)?.id).filter((id) => Boolean(id));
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
    await db2.insert(modelCapabilities).values({
      modelId: row.id,
      modalities: ["text"],
      streaming: true,
      toolCalls: spec.toolCalls,
      structuredOutputs: spec.structured,
      reasoning: spec.reasoning,
      vision: spec.vision,
      imageGeneration: false,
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
        jsonMode: spec.structured
      }
    });
    await db2.delete(modelProviders).where(eq(modelProviders.modelId, row.id));
    for (const link of spec.links) {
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
