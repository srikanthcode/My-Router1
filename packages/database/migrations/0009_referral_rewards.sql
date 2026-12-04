CREATE TABLE IF NOT EXISTS "referral_profiles" (
  "user_id" uuid PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE,
  "referral_code" text NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "referral_profiles_code_uq"
  ON "referral_profiles" ("referral_code");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "referral_attributions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "referrer_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "referred_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "referral_code" text NOT NULL,
  "status" text NOT NULL DEFAULT 'pending',
  "reward_tokens" bigint NOT NULL DEFAULT 1000000,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "qualified_at" timestamptz,
  "rewarded_at" timestamptz
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "referral_attributions_referred_user_uq"
  ON "referral_attributions" ("referred_user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "referral_attributions_referrer_idx"
  ON "referral_attributions" ("referrer_user_id", "status", "created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "promotional_token_balances" (
  "user_id" uuid PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE,
  "lifetime_earned_tokens" bigint NOT NULL DEFAULT 0,
  "available_tokens" bigint NOT NULL DEFAULT 0,
  "reserved_tokens" bigint NOT NULL DEFAULT 0,
  "spent_tokens" bigint NOT NULL DEFAULT 0,
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "promotional_token_ledger" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "attribution_id" uuid REFERENCES "referral_attributions"("id") ON DELETE SET NULL,
  "delta_tokens" bigint NOT NULL,
  "balance_after_tokens" bigint NOT NULL,
  "reason" text NOT NULL,
  "reference_id" text NOT NULL,
  "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "promo_token_ledger_ref_uq"
  ON "promotional_token_ledger" ("reference_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "promo_token_ledger_user_idx"
  ON "promotional_token_ledger" ("user_id", "created_at");
--> statement-breakpoint
INSERT INTO "system_settings" ("key", "value", "description")
VALUES
  ('REFERRAL_REWARD_TOKENS', '1000000'::jsonb, 'Tokens awarded to referrer when an invited user creates a new account and signs in for the first time'),
  ('REFERRAL_ELIGIBLE_MODELS', '["deepseek-v4.1-flash","qwen3.8-27b","gpt-oss-20b","ling-3.1-flash"]'::jsonb, 'AI models eligible to consume referral promotional free tokens')
ON CONFLICT ("key") DO NOTHING;
