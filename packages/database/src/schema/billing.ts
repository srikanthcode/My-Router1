import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { users } from "./auth.js";

export const walletTxTypeEnum = pgEnum("wallet_tx_type", [
  "topup",
  "refund",
  "promotional",
  "gift",
  "usage",
  "adjustment",
]);
export const paymentStatusEnum = pgEnum("payment_status", [
  "created",
  "authorized",
  "captured",
  "failed",
  "refunded",
]);
export const subscriptionStatusEnum = pgEnum("subscription_status", ["active", "expired", "cancelled"]);

/** Every user has exactly one wallet. Balance is integer paise (§48). */
export const wallets = pgTable(
  "wallets",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    balancePaise: bigint("balance_paise", { mode: "number" }).notNull().default(0),
    currency: text("currency").notNull().default("INR"),
    dailySpendLimitPaise: bigint("daily_spend_limit_paise", { mode: "number" }),
    monthlySpendLimitPaise: bigint("monthly_spend_limit_paise", { mode: "number" }),
    maxRequestCostPaise: bigint("max_request_cost_paise", { mode: "number" }),
    lowBalanceThresholdPaise: bigint("low_balance_threshold_paise", { mode: "number" }).notNull().default(1000),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [check("wallets_balance_non_negative_chk", sql`${t.balancePaise} >= 0`)],
);

/**
 * Immutable ledger (§48). Rows are never updated or deleted; balance changes
 * are performed inside a DB transaction that inserts a new row here.
 */
export const walletTransactions = pgTable(
  "wallet_transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    type: walletTxTypeEnum("type").notNull(),
    amountPaise: bigint("amount_paise", { mode: "number" }).notNull(),
    balanceAfterPaise: bigint("balance_after_paise", { mode: "number" }).notNull(),
    currency: text("currency").notNull().default("INR"),
    reference: text("reference"),
    idempotencyKey: text("idempotency_key"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [
    index("wallet_tx_user_idx").on(t.userId, t.createdAt),
    uniqueIndex("wallet_tx_idem_uq").on(t.idempotencyKey),
  ],
);

/** Admin-configurable credit packages (§20) — no hard-coded pricing. */
export const creditPackages = pgTable(
  "credit_packages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    pricePaise: bigint("price_paise", { mode: "number" }).notNull(),
    bonusPaise: bigint("bonus_paise", { mode: "number" }).notNull().default(0),
    currency: text("currency").notNull().default("INR"),
    active: boolean("active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(100),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("credit_packages_slug_uq").on(t.slug)],
);

/** Plans (§23) — DB-driven multi-tier subscription catalog with versioning & metered allowances. */
export const plans = pgTable(
  "plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    tagline: text("tagline").notNull().default(""),
    pricePaise: bigint("price_paise", { mode: "number" }).notNull().default(0),
    currency: text("currency").notNull().default("INR"),
    period: text("period").notNull().default("month"),
    durationDays: integer("duration_days").notNull().default(30),
    monthlyAllowancePaise: bigint("monthly_allowance_paise", { mode: "number" }).notNull().default(0),
    monthlyTokenLimit: bigint("monthly_token_limit", { mode: "number" }),
    isCustom: boolean("is_custom").notNull().default(false),
    billingMode: text("billing_mode").notNull().default("metered_allowance"),
    version: integer("version").notNull().default(1),
    effectiveAt: timestamp("effective_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    freeRpm: integer("free_rpm").notNull().default(1),
    freeRph: integer("free_rph").notNull().default(20),
    freeRpd: integer("free_rpd").notNull().default(100),
    concurrency: integer("concurrency").notNull().default(1),
    queuePriority: integer("queue_priority").notNull().default(5),
    features: jsonb("features").$type<string[]>().notNull().default([]),
    eligibleModels: jsonb("eligible_models").$type<string[]>().notNull().default([]),
    fairUsePolicy: jsonb("fair_use_policy").$type<Record<string, unknown>>().notNull().default({}),
    active: boolean("active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(100),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("plans_slug_uq").on(t.slug)],
);

export const planVersions = pgTable(
  "plan_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => plans.id, { onDelete: "cascade" }),
    version: integer("version").notNull().default(1),
    name: text("name").notNull(),
    tagline: text("tagline").notNull().default(""),
    pricePaise: bigint("price_paise", { mode: "number" }).notNull().default(0),
    monthlyAllowancePaise: bigint("monthly_allowance_paise", { mode: "number" }).notNull().default(0),
    durationDays: integer("duration_days").notNull().default(30),
    eligibleModels: jsonb("eligible_models").$type<string[]>().notNull().default([]),
    fairUsePolicy: jsonb("fair_use_policy").$type<Record<string, unknown>>().notNull().default({}),
    effectiveAt: timestamp("effective_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    createdByUserId: uuid("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
    changeReason: text("change_reason").notNull().default("Initial plan version"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [index("plan_versions_plan_idx").on(t.planId, t.version)],
);

export const subscriptions = pgTable(
  "subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    planId: uuid("plan_id")
      .notNull()
      .references(() => plans.id),
    status: subscriptionStatusEnum("status").notNull().default("active"),
    lifecycleStatus: text("lifecycle_status").notNull().default("active"),
    autoRenew: boolean("auto_renew").notNull().default(false),
    allowWalletOverage: boolean("allow_wallet_overage").notNull().default(false),
    planVersion: integer("plan_version").notNull().default(1),
    lockedPricePaise: bigint("locked_price_paise", { mode: "number" }),
    gateway: text("gateway").notNull().default("razorpay"),
    gatewaySubscriptionId: text("gateway_subscription_id"),
    gatewayOrderId: text("gateway_order_id"),
    lastPaymentId: uuid("last_payment_id").references((): AnyPgColumn => payments.id, { onDelete: "set null" }),
    cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: "date" }),
    renewedAt: timestamp("renewed_at", { withTimezone: true, mode: "date" }),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    startedAt: timestamp("started_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [
    index("subscriptions_user_idx").on(t.userId),
    index("subscriptions_last_payment_idx").on(t.lastPaymentId),
    uniqueIndex("subscriptions_active_user_uq").on(t.userId).where(sql`${t.status} = 'active'`),
  ],
);

/** Metered monthly allowance pool per subscription billing period (separate from wallet credits). */
export const subscriptionAllowances = pgTable(
  "subscription_allowances",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    subscriptionId: uuid("subscription_id")
      .notNull()
      .references(() => subscriptions.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    planSlug: text("plan_slug").notNull(),
    periodStart: timestamp("period_start", { withTimezone: true, mode: "date" }).notNull(),
    periodEnd: timestamp("period_end", { withTimezone: true, mode: "date" }).notNull(),
    budgetPaise: bigint("budget_paise", { mode: "number" }).notNull().default(0),
    usedPaise: bigint("used_paise", { mode: "number" }).notNull().default(0),
    reservedPaise: bigint("reserved_paise", { mode: "number" }).notNull().default(0),
    tokensUsed: bigint("tokens_used", { mode: "number" }).notNull().default(0),
    eligibleModels: jsonb("eligible_models").$type<string[]>().notNull().default([]),
    status: text("status").notNull().default("active"),
    exhaustedNotifiedAt: timestamp("exhausted_notified_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [
    index("sub_allowance_user_idx").on(t.userId, t.status),
    index("sub_allowance_sub_idx").on(t.subscriptionId),
  ],
);

export const allowanceReservations = pgTable(
  "allowance_reservations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    allowanceId: uuid("allowance_id")
      .notNull()
      .references(() => subscriptionAllowances.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    requestId: text("request_id").notNull(),
    amountPaise: bigint("amount_paise", { mode: "number" }).notNull(),
    settledPaise: bigint("settled_paise", { mode: "number" }).notNull().default(0),
    status: text("status").notNull().default("active"),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("allowance_res_req_uq").on(t.requestId),
    index("allowance_res_user_idx").on(t.userId, t.status),
  ],
);

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    packageId: uuid("package_id").references(() => creditPackages.id),
    gateway: text("gateway").notNull(),
    gatewayOrderId: text("gateway_order_id"),
    gatewayPaymentId: text("gateway_payment_id"),
    amountPaise: bigint("amount_paise", { mode: "number" }).notNull(),
    currency: text("currency").notNull().default("INR"),
    baseAmountMinor: bigint("base_amount_minor", { mode: "number" }).notNull().default(0),
    taxPaise: bigint("tax_paise", { mode: "number" }).notNull().default(0),
    gatewayFeePaise: bigint("gateway_fee_paise", { mode: "number" }).notNull().default(0),
    discountPaise: bigint("discount_paise", { mode: "number" }).notNull().default(0),
    couponCode: text("coupon_code"),
    failureReason: text("failure_reason"),
    purchaseType: text("purchase_type").notNull().default("wallet_topup"),
    reconcileAttempts: integer("reconcile_attempts").notNull().default(0),
    lastReconciledAt: timestamp("last_reconciled_at", { withTimezone: true, mode: "date" }),
    nextReconcileAt: timestamp("next_reconcile_at", { withTimezone: true, mode: "date" }),
    needsReview: boolean("needs_review").notNull().default(false),
    reviewReason: text("review_reason"),
    refundedAt: timestamp("refunded_at", { withTimezone: true, mode: "date" }),
    refundId: text("refund_id"),
    status: paymentStatusEnum("status").notNull().default("created"),
    idempotencyKey: text("idempotency_key"),
    invoiceNumber: text("invoice_number").notNull(),
    creditedAt: timestamp("credited_at", { withTimezone: true, mode: "date" }),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("payments_idem_uq").on(t.idempotencyKey),
    uniqueIndex("payments_invoice_uq").on(t.invoiceNumber),
    uniqueIndex("payments_gateway_payment_uq").on(t.gatewayPaymentId).where(sql`${t.gatewayPaymentId} IS NOT NULL`),
    index("payments_user_idx").on(t.userId),
    index("payments_gateway_order_idx").on(t.gatewayOrderId),
    index("payments_reconcile_idx").on(t.gateway, t.status, t.nextReconcileAt),
    check("payments_amount_positive_chk", sql`${t.amountPaise} > 0`),
  ],
);

export const coupons = pgTable(
  "coupons",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull(),
    description: text("description").notNull().default(""),
    discountType: text("discount_type").notNull().default("percent"), // percent | fixed_paise | bonus_paise
    discountValue: integer("discount_value").notNull().default(0),
    minOrderPaise: bigint("min_order_paise", { mode: "number" }).notNull().default(100),
    appliesTo: text("applies_to").notNull().default("all"), // all | wallet | subscription
    maxUses: integer("max_uses"),
    usedCount: integer("used_count").notNull().default(0),
    perUserLimit: integer("per_user_limit").notNull().default(1),
    startsAt: timestamp("starts_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("coupons_code_uq").on(t.code)],
);

export const couponRedemptions = pgTable(
  "coupon_redemptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    couponId: uuid("coupon_id")
      .notNull()
      .references(() => coupons.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    paymentId: uuid("payment_id").references(() => payments.id, { onDelete: "set null" }),
    discountAppliedPaise: bigint("discount_applied_paise", { mode: "number" }).notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [
    index("coupon_redemptions_user_idx").on(t.couponId, t.userId),
    uniqueIndex("coupon_redemptions_coupon_payment_uq").on(t.couponId, t.paymentId).where(sql`${t.paymentId} IS NOT NULL`),
  ],
);

/** Webhook events are idempotent: unique event id prevents double-credit (§55). */
export const paymentWebhooks = pgTable(
  "payment_webhooks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    paymentId: uuid("payment_id").references(() => payments.id),
    eventId: text("event_id").notNull(),
    gateway: text("gateway").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    signatureValid: boolean("signature_valid").notNull().default(false),
    processedAt: timestamp("processed_at", { withTimezone: true, mode: "date" }),
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("payment_webhooks_event_uq").on(t.eventId)],
);


/**
 * Active wallet reservations for in-flight LLM inference (§54).
 * Prevents concurrent requests from overspending the same balance.
 */
export const walletReservations = pgTable(
  "wallet_reservations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    requestId: text("request_id").notNull(),
    amountPaise: bigint("amount_paise", { mode: "number" }).notNull(),
    status: text("status").notNull().default("active"),
    settledPaise: bigint("settled_paise", { mode: "number" }).notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [
    index("wallet_res_user_idx").on(t.userId, t.status),
    uniqueIndex("wallet_res_req_uq").on(t.requestId),
    check("wallet_reservations_amount_non_negative_chk", sql`${t.amountPaise} >= 0`),
  ],
);
