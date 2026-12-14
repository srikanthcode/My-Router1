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
  uuid,
} from "drizzle-orm/pg-core";

export const providerStatusEnum = pgEnum("provider_status", ["active", "degraded", "disabled", "unknown"]);
export const modelStatusEnum = pgEnum("model_status", ["active", "coming_soon", "disabled", "archived"]);
export const modelTypeEnum = pgEnum("model_type", ["chat", "completion", "embedding", "image", "audio"]);
export const linkStatusEnum = pgEnum("link_status", ["active", "degraded", "disabled"]);
export const pricingStatusEnum = pgEnum("pricing_status", ["approved", "pricing_pending", "disabled", "draft"]);

export const providers = pgTable(
  "providers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    region: text("region").notNull().default("global"),
    endpointUrl: text("endpoint_url").notNull(),
    adapterType: text("adapter_type").notNull().default("openai"),
    status: providerStatusEnum("status").notNull().default("unknown"),
    priority: integer("priority").notNull().default(100),
    timeoutMs: integer("timeout_ms").notNull().default(60000),
    retryCount: integer("retry_count").notNull().default(2),
    retentionPolicy: text("retention_policy").notNull().default("zero_retention"),
    capabilities: jsonb("capabilities").$type<string[]>().notNull().default([]),
    healthMessage: text("health_message"),
    lastHealthAt: timestamp("last_health_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("providers_slug_uq").on(t.slug)],
);

/** Encrypted upstream credentials — never exposed to the frontend (§42). */
export const providerCredentials = pgTable(
  "provider_credentials",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    providerId: uuid("provider_id")
      .notNull()
      .references(() => providers.id, { onDelete: "cascade" }),
    keyName: text("key_name").notNull(),
    ciphertext: text("ciphertext").notNull(),
    iv: text("iv").notNull(),
    alg: text("alg").notNull().default("aes-256-gcm"),
    authTag: text("auth_tag"),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("provider_credentials_uq").on(t.providerId, t.keyName)],
);

export const providerHealth = pgTable(
  "provider_health",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    providerId: uuid("provider_id")
      .notNull()
      .references(() => providers.id, { onDelete: "cascade" }),
    checkedAt: timestamp("checked_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    available: boolean("available").notNull().default(false),
    latencyMs: integer("latency_ms"),
    successRateBp: integer("success_rate_bp").notNull().default(0),
    errorRateBp: integer("error_rate_bp").notNull().default(10000),
    message: text("message"),
  },
  (t) => [index("provider_health_idx").on(t.providerId, t.checkedAt)],
);

/**
 * Retail pricing tiers (§75). Stored in USD cents per 1M tokens so the
 * catalogue is independent of the INR conversion rate; API responses convert
 * to paise using the admin-configurable USD_TO_INR_RATE setting.
 */
export const pricingTiers = pgTable(
  "pricing_tiers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    inputUsdCentsPerMillion: integer("input_usd_cents_per_million").notNull(),
    outputUsdCentsPerMillion: integer("output_usd_cents_per_million").notNull(),
    cachedInputUsdCentsPerMillion: integer("cached_input_usd_cents_per_million"),
    sortOrder: integer("sort_order").notNull().default(100),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("pricing_tiers_slug_uq").on(t.slug)],
);

export const models = pgTable(
  "models",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    canonicalModelId: text("canonical_model_id"),
    description: text("description").notNull().default(""),
    providerId: uuid("provider_id").references(() => providers.id, { onDelete: "set null" }),
    type: modelTypeEnum("type").notNull().default("chat"),
    status: modelStatusEnum("status").notNull().default("active"),
    pricingStatus: pricingStatusEnum("pricing_status").notNull().default("approved"),
    isFree: boolean("is_free").notNull().default(false),
    pricingTier: text("pricing_tier"),
    contextWindow: integer("context_window").notNull().default(128000),
    maxOutputTokens: integer("max_output_tokens").notNull().default(8192),
    rank: integer("rank").notNull().default(100),
    popularity: integer("popularity").notNull().default(0),
    rating: integer("rating").notNull().default(0),
    benchmarks: jsonb("benchmarks").$type<Record<string, unknown>>().notNull().default({}),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("models_slug_uq").on(t.slug),
    index("models_status_idx").on(t.status),
    index("models_pricing_status_idx").on(t.pricingStatus),
    index("models_rank_idx").on(t.rank),
    index("models_pricing_tier_idx").on(t.pricingTier),
  ],
);

export const modelPricing = pgTable(
  "model_pricing",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    modelId: uuid("model_id")
      .notNull()
      .references(() => models.id, { onDelete: "cascade" }),
    inputPerMillion: bigint("input_per_million", { mode: "number" }).notNull().default(0),
    outputPerMillion: bigint("output_per_million", { mode: "number" }).notNull().default(0),
    cachedInputPerMillion: bigint("cached_input_per_million", { mode: "number" }),
    currency: text("currency").notNull().default("INR"),
  },
  (t) => [uniqueIndex("model_pricing_model_uq").on(t.modelId)],
);

export const modelCapabilities = pgTable("model_capabilities", {
  modelId: uuid("model_id")
    .primaryKey()
    .references(() => models.id, { onDelete: "cascade" }),
  modalities: jsonb("modalities").$type<string[]>().notNull().default(["text"]),
  streaming: boolean("streaming").notNull().default(true),
  toolCalls: boolean("tool_calls").notNull().default(false),
  structuredOutputs: boolean("structured_outputs").notNull().default(false),
  reasoning: boolean("reasoning").notNull().default(false),
  vision: boolean("vision").notNull().default(false),
  imageGeneration: boolean("image_generation").notNull().default(false),
  audio: boolean("audio").notNull().default(false),
  jsonMode: boolean("json_mode").notNull().default(false),
});

/** Which upstream providers can serve a model, and under which upstream ID. */
export const modelProviders = pgTable(
  "model_providers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    modelId: uuid("model_id")
      .notNull()
      .references(() => models.id, { onDelete: "cascade" }),
    providerId: uuid("provider_id")
      .notNull()
      .references(() => providers.id, { onDelete: "cascade" }),
    providerModelId: text("provider_model_id").notNull(),
    priority: integer("priority").notNull().default(100),
    status: linkStatusEnum("status").notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("model_providers_uq").on(t.modelId, t.providerId),
    index("model_providers_provider_idx").on(t.providerId),
  ],
);

/** Free-model platform limits (§21) — configurable per model by admin. */
export const modelLimits = pgTable("model_limits", {
  modelId: uuid("model_id")
    .primaryKey()
    .references(() => models.id, { onDelete: "cascade" }),
  perMinute: integer("per_minute").notNull().default(1),
  perHour: integer("per_hour").notNull().default(30),
  perDay: integer("per_day").notNull().default(200),
  concurrency: integer("concurrency").notNull().default(1),
  queuePriority: integer("queue_priority").notNull().default(5),
});

/** Database-driven routing rules (§90). */
export const routingRules = pgTable(
  "routing_rules",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    priority: integer("priority").notNull().default(100),
    conditions: jsonb("conditions").$type<Record<string, unknown>>().notNull().default({}),
    action: jsonb("action").$type<Record<string, unknown>>().notNull().default({}),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [index("routing_rules_priority_idx").on(t.priority)],
);

/** Model Aliases (§10). Maps incoming alias strings to canonical model IDs. */
export const modelAliases = pgTable(
  "model_aliases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    alias: text("alias").notNull(),
    canonicalModelId: text("canonical_model_id").notNull(),
    providerSlug: text("provider_slug"),
    description: text("description").notNull().default(""),
    profileConfig: jsonb("profile_config").$type<Record<string, unknown>>(),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("model_aliases_alias_uq").on(t.alias), index("model_aliases_canonical_idx").on(t.canonicalModelId)],
);

/** Verified Backend Model Benchmarks (§11). */
export const modelBenchmarks = pgTable(
  "model_benchmarks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    backendModelId: text("backend_model_id").notNull(),
    providerSlug: text("provider_slug").notNull(),
    upstreamModelId: text("upstream_model_id").notNull(),
    tier: text("tier").notNull().default("medium"),
    ttftMs: integer("ttft_ms"),
    latencyMs: integer("latency_ms"),
    tokensPerSec: integer("tokens_per_sec"),
    successRateBp: integer("success_rate_bp").notNull().default(0),
    errorRateBp: integer("error_rate_bp").notNull().default(0),
    sampleCount: integer("sample_count").notNull().default(0),
    supportsStreaming: boolean("supports_streaming").notNull().default(false),
    supportsTools: boolean("supports_tools").notNull().default(false),
    supportsJson: boolean("supports_json").notNull().default(false),
    supportsVision: boolean("supports_vision").notNull().default(false),
    functionalSummary: jsonb("functional_summary").$type<Record<string, unknown>>().notNull().default({}),
    testedAt: timestamp("tested_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("model_benchmarks_backend_uq").on(t.backendModelId), index("model_benchmarks_provider_idx").on(t.providerSlug)],
);

/** Upstream Provider Costs (§4). Verified cost per 1M tokens in USD cents. */
export const providerCosts = pgTable(
  "provider_costs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    providerId: uuid("provider_id")
      .notNull()
      .references(() => providers.id, { onDelete: "cascade" }),
    providerModelId: text("provider_model_id").notNull(),
    inputCostUsdCentsPerMillion: integer("input_cost_usd_cents_per_million").notNull(),
    outputCostUsdCentsPerMillion: integer("output_cost_usd_cents_per_million").notNull(),
    cachedInputCostUsdCentsPerMillion: integer("cached_input_cost_usd_cents_per_million"),
    sourceUrl: text("source_url"),
    sourceIdentifier: text("source_identifier"),
    currency: text("currency").notNull().default("USD"),
    verificationTimestamp: timestamp("verification_timestamp", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    verifiedBy: text("verified_by"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("provider_costs_prov_model_uq").on(t.providerId, t.providerModelId)],
);

/** Historical Model Pricing Versions (§10). Revisions are immutable. */
export const pricingVersions = pgTable(
  "pricing_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    modelId: uuid("model_id")
      .notNull()
      .references(() => models.id, { onDelete: "cascade" }),
    version: integer("version").notNull().default(1),
    inputUsdCentsPerMillion: integer("input_usd_cents_per_million").notNull(),
    outputUsdCentsPerMillion: integer("output_usd_cents_per_million").notNull(),
    cachedInputUsdCentsPerMillion: integer("cached_input_usd_cents_per_million"),
    inputPaisePerMillion: bigint("input_paise_per_million", { mode: "number" }).notNull(),
    outputPaisePerMillion: bigint("output_paise_per_million", { mode: "number" }).notNull(),
    targetGrossMarginBp: integer("target_gross_margin_bp").notNull().default(3000), // 30%
    operationalReserveBp: integer("operational_reserve_bp").notNull().default(1000), // 10%
    active: boolean("active").notNull().default(true),
    approvedBy: text("approved_by"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [index("pricing_versions_model_idx").on(t.modelId, t.version)],
);

/** Pricing Audit Logs (§9, §10). */
export const pricingAuditLogs = pgTable(
  "pricing_audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    modelSlug: text("model_slug").notNull(),
    actorUserId: text("actor_user_id"),
    action: text("action").notNull(),
    oldPricing: jsonb("old_pricing").$type<Record<string, unknown>>(),
    newPricing: jsonb("new_pricing").$type<Record<string, unknown>>().notNull(),
    reason: text("reason").notNull().default("Admin pricing update"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [index("pricing_audit_logs_slug_idx").on(t.modelSlug, t.createdAt)],
);

/** Pricing Synchronization Logs (§9, §12). */
export const pricingSyncLogs = pgTable(
  "pricing_sync_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    provider: text("provider").notNull(),
    syncType: text("sync_type").notNull().default("manual"),
    status: text("status").notNull(),
    modelsUpdated: integer("models_updated").notNull().default(0),
    errors: jsonb("errors").$type<string[]>().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [index("pricing_sync_logs_provider_idx").on(t.provider, t.createdAt)],
);

/** Configurable Exchange Rates (§7). */
export const exchangeRates = pgTable(
  "exchange_rates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    baseCurrency: text("base_currency").notNull().default("USD"),
    targetCurrency: text("target_currency").notNull().default("INR"),
    rate: integer("rate").notNull(), // Rate * 100 e.g. 8800 for 88.00
    isDisplayPolicy: boolean("is_display_policy").notNull().default(false),
    source: text("source").notNull().default("admin"),
    effectiveDate: timestamp("effective_date", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [index("exchange_rates_target_idx").on(t.targetCurrency, t.effectiveDate)],
);