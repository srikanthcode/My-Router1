ALTER TABLE "daily_free_token_usage" ADD COLUMN IF NOT EXISTS "model_slug" text DEFAULT 'deepseek-v4.1-flash' NOT NULL;
--> statement-breakpoint
ALTER TABLE "daily_free_token_usage" ADD COLUMN IF NOT EXISTS "input_tokens" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "daily_free_token_usage" ADD COLUMN IF NOT EXISTS "output_tokens" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
DROP INDEX IF EXISTS "daily_free_token_usage_user_day_uq";
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "daily_free_token_usage_user_model_day_uq" ON "daily_free_token_usage" USING btree ("user_id", "model_slug", "day_key");
--> statement-breakpoint
ALTER TABLE "plans" ADD COLUMN IF NOT EXISTS "eligible_models" jsonb DEFAULT '[]'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "plans" ADD COLUMN IF NOT EXISTS "fair_use_policy" jsonb DEFAULT '{}'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "gateway" text DEFAULT 'razorpay' NOT NULL;
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "gateway_subscription_id" text;
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "gateway_order_id" text;
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "last_payment_id" uuid;
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "cancel_at_period_end" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "cancelled_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "renewed_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN IF NOT EXISTS "cached_tokens" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN IF NOT EXISTS "reasoning_tokens" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN IF NOT EXISTS "requested_model" text;
--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN IF NOT EXISTS "provider_model" text;
--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN IF NOT EXISTS "tool_count" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN IF NOT EXISTS "retry_count" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN IF NOT EXISTS "fair_use_flagged" boolean DEFAULT false NOT NULL;
