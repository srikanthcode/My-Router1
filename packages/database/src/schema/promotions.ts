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
import { users } from "./auth.js";

export const codeStatusEnum = pgEnum("code_status", ["active", "suspended", "revoked"]);
export const entitlementStatusEnum = pgEnum("entitlement_status", ["active", "expired", "revoked"]);

/**
 * Astra campaign (§25). All prices/discounts are configurable by admin —
 * nothing is hard-coded in application logic.
 */
export const astraCampaigns = pgTable(
  "astra_campaigns",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    originalPricePaise: bigint("original_price_paise", { mode: "number" }).notNull().default(400000),
    discountPercent: integer("discount_percent").notNull().default(80),
    promoPricePaise: bigint("promo_price_paise", { mode: "number" }).notNull().default(80000),
    trialDays: integer("trial_days").notNull().default(7),
    allowMultiRedeem: boolean("allow_multi_redeem").notNull().default(true),
    maxRedemptionsPerCode: integer("max_redemptions_per_code"),
    startsAt: timestamp("starts_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    endsAt: timestamp("ends_at", { withTimezone: true, mode: "date" }),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("astra_campaigns_slug_uq").on(t.slug)],
);

/**
 * Personal referral/gift codes (§26). A code may be redeemed by MANY distinct
 * users; (code_id, redeemer_user_id) is unique — NOT a global "used" boolean.
 */
export const giftCodes = pgTable(
  "gift_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => astraCampaigns.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    ownerUserId: uuid("owner_user_id").references(() => users.id, { onDelete: "set null" }),
    maxRedemptions: integer("max_redemptions"),
    redemptionCount: integer("redemption_count").notNull().default(0),
    status: codeStatusEnum("status").notNull().default("active"),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("gift_codes_code_uq").on(t.code),
    index("gift_codes_owner_idx").on(t.ownerUserId),
    index("gift_codes_campaign_idx").on(t.campaignId),
  ],
);

/** Uniqueness: one redemption per (code, redeemer). Owner cannot redeem own (§50). */
export const giftCodeRedemptions = pgTable(
  "gift_code_redemptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => astraCampaigns.id, { onDelete: "cascade" }),
    codeId: uuid("code_id")
      .notNull()
      .references(() => giftCodes.id, { onDelete: "cascade" }),
    redeemerUserId: uuid("redeemer_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    redeemedAt: timestamp("redeemed_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("redemptions_code_user_uq").on(t.codeId, t.redeemerUserId),
    index("redemptions_redeemer_idx").on(t.redeemerUserId),
    index("redemptions_campaign_idx").on(t.campaignId),
  ],
);

/** GPT Astra access entitlement (§49) — verified server-side on every request. */
export const astraEntitlements = pgTable(
  "astra_entitlements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => astraCampaigns.id, { onDelete: "cascade" }),
    sourceCodeId: uuid("source_code_id").references(() => giftCodes.id, { onDelete: "set null" }),
    activatedAt: timestamp("activated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
    status: entitlementStatusEnum("status").notNull().default("active"),
  },
  (t) => [
    index("astra_entitlements_user_idx").on(t.userId, t.status),
    uniqueIndex("astra_entitlements_code_user_uq").on(t.sourceCodeId, t.userId),
  ],
);

/**
 * 48-Hour Promotional Launch Campaign Activations (§Phase 4)
 * Free access exclusively for DeepSeek V4.1 Flash & Qwen3.8-27B for 48 hours.
 */
export const promotionalActivations = pgTable(
  "promotional_activations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    campaignSlug: text("campaign_slug").notNull().default("launch-48h-special"),
    activatedAt: timestamp("activated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
    requestCount: integer("request_count").notNull().default(0),
    tokensConsumed: integer("tokens_consumed").notNull().default(0),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("promo_act_user_campaign_uq").on(t.userId, t.campaignSlug),
    index("promo_act_user_idx").on(t.userId, t.active),
  ],
);

/**
 * Permanent Daily Free-Token Entitlement (§Phase 5)
 * 1,000,000 free tokens per day PER ELIGIBLE MODEL for registered accounts.
 * Resets automatically each UTC day.
 */
export const dailyFreeTokenUsage = pgTable(
  "daily_free_token_usage",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    modelSlug: text("model_slug").notNull().default("deepseek-v4.1-flash"),
    dayKey: text("day_key").notNull(),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    tokensConsumed: integer("tokens_consumed").notNull().default(0),
    tokensReserved: integer("tokens_reserved").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("daily_free_token_usage_user_model_day_uq").on(t.userId, t.modelSlug, t.dayKey),
    index("daily_free_token_usage_user_idx").on(t.userId),
  ],
);

/**
 * Unique, permanent server-generated referral code per ProRouter user.
 * Kept strictly free of emails, DB IDs, or auth tokens.
 */
export const referralProfiles = pgTable(
  "referral_profiles",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    referralCode: text("referral_code").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("referral_profiles_code_uq").on(t.referralCode)],
);

/**
 * One referral attribution per newly registered invited account (referred_user_id unique).
 * Rewards transition atomically from pending -> rewarded upon first verified sign-in.
 */
export const referralAttributions = pgTable(
  "referral_attributions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    referrerUserId: uuid("referrer_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    referredUserId: uuid("referred_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    referralCode: text("referral_code").notNull(),
    status: text("status").notNull().default("pending"), // pending | rewarded | rejected
    rewardTokens: bigint("reward_tokens", { mode: "number" }).notNull().default(1_000_000),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    qualifiedAt: timestamp("qualified_at", { withTimezone: true, mode: "date" }),
    rewardedAt: timestamp("rewarded_at", { withTimezone: true, mode: "date" }),
  },
  (t) => [
    uniqueIndex("referral_attributions_referred_user_uq").on(t.referredUserId),
    index("referral_attributions_referrer_idx").on(t.referrerUserId, t.status, t.createdAt),
  ],
);

/**
 * Separate promotional free-token balance (stored strictly in token units,
 * never mixed into monetary wallet currency balances).
 */
export const promotionalTokenBalances = pgTable("promotional_token_balances", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  lifetimeEarnedTokens: bigint("lifetime_earned_tokens", { mode: "number" }).notNull().default(0),
  availableTokens: bigint("available_tokens", { mode: "number" }).notNull().default(0),
  reservedTokens: bigint("reserved_tokens", { mode: "number" }).notNull().default(0),
  spentTokens: bigint("spent_tokens", { mode: "number" }).notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
});

/** Immutable append-only ledger for promotional referral tokens and consumption. */
export const promotionalTokenLedger = pgTable(
  "promotional_token_ledger",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    attributionId: uuid("attribution_id").references(() => referralAttributions.id, { onDelete: "set null" }),
    deltaTokens: bigint("delta_tokens", { mode: "number" }).notNull(),
    balanceAfterTokens: bigint("balance_after_tokens", { mode: "number" }).notNull(),
    reason: text("reason").notNull(),
    referenceId: text("reference_id").notNull(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("promo_token_ledger_ref_uq").on(t.referenceId),
    index("promo_token_ledger_user_idx").on(t.userId, t.createdAt),
  ],
);
