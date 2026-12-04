-- Flexible multi-tier plans, custom ₹1 recharge, metered combo allowances, coupons & spend caps
ALTER TABLE "wallets" ADD COLUMN IF NOT EXISTS "daily_spend_limit_paise" bigint;
--> statement-breakpoint
ALTER TABLE "wallets" ADD COLUMN IF NOT EXISTS "monthly_spend_limit_paise" bigint;
--> statement-breakpoint
ALTER TABLE "wallets" ADD COLUMN IF NOT EXISTS "max_request_cost_paise" bigint;
--> statement-breakpoint
ALTER TABLE "wallets" ADD COLUMN IF NOT EXISTS "low_balance_threshold_paise" bigint DEFAULT 1000 NOT NULL;
--> statement-breakpoint
ALTER TABLE "plans" ADD COLUMN IF NOT EXISTS "duration_days" integer DEFAULT 30 NOT NULL;
--> statement-breakpoint
ALTER TABLE "plans" ADD COLUMN IF NOT EXISTS "monthly_allowance_paise" bigint DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "plans" ADD COLUMN IF NOT EXISTS "monthly_token_limit" bigint;
--> statement-breakpoint
ALTER TABLE "plans" ADD COLUMN IF NOT EXISTS "is_custom" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "plans" ADD COLUMN IF NOT EXISTS "billing_mode" text DEFAULT 'metered_allowance' NOT NULL;
--> statement-breakpoint
ALTER TABLE "plans" ADD COLUMN IF NOT EXISTS "version" integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE "plans" ADD COLUMN IF NOT EXISTS "effective_at" timestamp with time zone DEFAULT now() NOT NULL;
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "lifecycle_status" text DEFAULT 'active' NOT NULL;
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "auto_renew" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "allow_wallet_overage" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "plan_version" integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "locked_price_paise" bigint;
--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "currency" text DEFAULT 'INR' NOT NULL;
--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "base_amount_minor" bigint DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "tax_paise" bigint DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "gateway_fee_paise" bigint DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "discount_paise" bigint DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "coupon_code" text;
--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "failure_reason" text;
--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "refunded_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "refund_id" text;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "plan_versions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "plan_id" uuid NOT NULL REFERENCES "public"."plans"("id") ON DELETE cascade,
  "version" integer DEFAULT 1 NOT NULL,
  "name" text NOT NULL,
  "tagline" text DEFAULT '' NOT NULL,
  "price_paise" bigint DEFAULT 0 NOT NULL,
  "monthly_allowance_paise" bigint DEFAULT 0 NOT NULL,
  "duration_days" integer DEFAULT 30 NOT NULL,
  "eligible_models" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "fair_use_policy" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "effective_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by_user_id" uuid REFERENCES "public"."users"("id") ON DELETE set null,
  "change_reason" text DEFAULT 'Initial plan version' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "plan_versions_plan_idx" ON "plan_versions" USING btree ("plan_id", "version");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "subscription_allowances" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "subscription_id" uuid NOT NULL REFERENCES "public"."subscriptions"("id") ON DELETE cascade,
  "user_id" uuid NOT NULL REFERENCES "public"."users"("id") ON DELETE cascade,
  "plan_slug" text NOT NULL,
  "period_start" timestamp with time zone NOT NULL,
  "period_end" timestamp with time zone NOT NULL,
  "budget_paise" bigint DEFAULT 0 NOT NULL,
  "used_paise" bigint DEFAULT 0 NOT NULL,
  "reserved_paise" bigint DEFAULT 0 NOT NULL,
  "tokens_used" bigint DEFAULT 0 NOT NULL,
  "eligible_models" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "status" text DEFAULT 'active' NOT NULL,
  "exhausted_notified_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sub_allowance_user_idx" ON "subscription_allowances" USING btree ("user_id", "status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sub_allowance_sub_idx" ON "subscription_allowances" USING btree ("subscription_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "allowance_reservations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "allowance_id" uuid NOT NULL REFERENCES "public"."subscription_allowances"("id") ON DELETE cascade,
  "user_id" uuid NOT NULL REFERENCES "public"."users"("id") ON DELETE cascade,
  "request_id" text NOT NULL,
  "amount_paise" bigint NOT NULL,
  "settled_paise" bigint DEFAULT 0 NOT NULL,
  "status" text DEFAULT 'active' NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "allowance_res_req_uq" ON "allowance_reservations" USING btree ("request_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "allowance_res_user_idx" ON "allowance_reservations" USING btree ("user_id", "status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "coupons" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "code" text NOT NULL,
  "description" text DEFAULT '' NOT NULL,
  "discount_type" text DEFAULT 'percent' NOT NULL,
  "discount_value" integer DEFAULT 0 NOT NULL,
  "min_order_paise" bigint DEFAULT 100 NOT NULL,
  "applies_to" text DEFAULT 'all' NOT NULL,
  "max_uses" integer,
  "used_count" integer DEFAULT 0 NOT NULL,
  "per_user_limit" integer DEFAULT 1 NOT NULL,
  "starts_at" timestamp with time zone DEFAULT now() NOT NULL,
  "expires_at" timestamp with time zone,
  "active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "coupons_code_uq" ON "coupons" USING btree ("code");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "coupon_redemptions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "coupon_id" uuid NOT NULL REFERENCES "public"."coupons"("id") ON DELETE cascade,
  "user_id" uuid NOT NULL REFERENCES "public"."users"("id") ON DELETE cascade,
  "payment_id" uuid REFERENCES "public"."payments"("id") ON DELETE set null,
  "discount_applied_paise" bigint DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "coupon_redemptions_user_idx" ON "coupon_redemptions" USING btree ("coupon_id", "user_id");
--> statement-breakpoint
INSERT INTO "system_settings" ("key", "value", "description", "updated_at")
VALUES
  ('WALLET_MIN_TOPUP_PAISE', '100'::jsonb, 'Minimum custom wallet recharge amount in paise (₹1 = 100)', now()),
  ('WALLET_MAX_TOPUP_PAISE', '10000000'::jsonb, 'Maximum custom wallet recharge amount in paise (₹1,00,000 = 10000000)', now()),
  ('WALLET_TAX_PERCENT', '0'::jsonb, 'Optional GST/tax percentage applied cleanly on checkout breakdown (default 0 unless enabled)', now()),
  ('GATEWAY_FEE_PERCENT', '0'::jsonb, 'Optional payment gateway processing fee percentage shown transparently at checkout', now()),
  ('TEXT_COMBO_ALLOWANCE_PAISE', '10000'::jsonb, 'Monthly metered usage allowance for the ₹199 AI Text Combo (₹100 = 10000 paise)', now()),
  ('TEXT_COMBO_ELIGIBLE_MODELS', '["deepseek-v4.1-flash","qwen3.8-27b","gpt-oss-20b","ling-3.1-flash"]'::jsonb, 'Four admin-approved AI text models included in the ₹199 AI Text Combo', now())
ON CONFLICT ("key") DO NOTHING;
--> statement-breakpoint
UPDATE "plans" SET "active" = false WHERE "slug" IN ('pro-unlimited', 'builder');
