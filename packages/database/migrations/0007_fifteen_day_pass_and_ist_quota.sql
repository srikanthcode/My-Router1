-- Upgrade Free Plan (1M tokens/day in Asia/Kolkata) & 15-Day Unlimited AI Model Pass (₹100 / $1 on 2 designated models)
INSERT INTO "system_settings" ("key", "value", "description", "updated_at")
VALUES
  ('DAILY_QUOTA_TIMEZONE', '"Asia/Kolkata"'::jsonb, 'Default timezone for daily free token allowance reset', now()),
  ('PRO_UNLIMITED_PRICE_USD_CENTS', '100'::jsonb, '15-Day Unlimited Pass price in USD cents ($1.00 = 100)', now()),
  ('PRO_UNLIMITED_DURATION_DAYS', '15'::jsonb, 'Duration in days for the 15-Day Unlimited AI Model Pass', now())
ON CONFLICT ("key") DO NOTHING;
--> statement-breakpoint
UPDATE "system_settings"
SET "value" = '["deepseek-v4.1-flash","qwen3.8-27b"]'::jsonb,
    "description" = 'Two designated canonical AI models eligible for the 15-Day Unlimited Pass',
    "updated_at" = now()
WHERE "key" = 'PRO_UNLIMITED_ELIGIBLE_MODELS'
  AND ("value" = '["*"]'::jsonb OR "value"::text = '["*"]');
--> statement-breakpoint
UPDATE "plans"
SET "name" = 'Free',
    "tagline" = '1,000,000 free tokens every day across 2 selected AI models.',
    "period" = 'day',
    "eligible_models" = '["deepseek-v4.1-flash","qwen3.8-27b"]'::jsonb,
    "fair_use_policy" = '{"dailyAllowanceTokens":1000000,"timezone":"Asia/Kolkata","rpmLimit":10,"concurrencyLimit":2,"policySummary":"1,000,000 free tokens per day across two selected AI models (resets midnight Asia/Kolkata IST), enforced account-wide across all API keys."}'::jsonb,
    "features" = '["1,000,000 free tokens per day","Access to two selected AI models","OpenAI-compatible API & streaming","Chat Playground & Usage analytics","Automatic daily reset (Asia/Kolkata IST)","No payment or recurring subscription required"]'::jsonb
WHERE "slug" = 'free';
--> statement-breakpoint
UPDATE "plans"
SET "name" = '15-Day Unlimited Pass',
    "tagline" = '15 Days. Two Premium AI Models. Unlimited Usage.',
    "period" = '15 days',
    "price_paise" = 10000,
    "eligible_models" = CASE WHEN "eligible_models"::text = '["*"]' THEN '["deepseek-v4.1-flash","qwen3.8-27b"]'::jsonb ELSE "eligible_models" END,
    "fair_use_policy" = '{"rpmLimit":60,"concurrencyLimit":8,"dailySoftTokenCap":25000000,"maxContextTokens":262144,"maxOutputTokens":32768,"policySummary":"Unlimited eligible usage on the 2 designated AI models for 15 days under fair-use safeguards (60 RPM, 8 concurrent streams, upstream rate limits, and automated abuse prevention)."}'::jsonb,
    "features" = '["15-day access from payment confirmation","₹100 (India) or $1 (International) one-time payment","Unlimited eligible requests & responses on the 2 selected models","Removes the 1,000,000 daily token cap on eligible models","OpenAI-compatible API, streaming & Chat Playground","No automatic recurring subscription"]'::jsonb
WHERE "slug" = 'pro-unlimited';
