DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'pricing_audit_logs' AND column_name = 'actor_userId'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'pricing_audit_logs' AND column_name = 'actor_user_id'
  ) THEN
    ALTER TABLE "pricing_audit_logs" RENAME COLUMN "actor_userId" TO "actor_user_id";
  END IF;
END $$;
--> statement-breakpoint
ALTER TABLE "pricing_audit_logs" ADD COLUMN IF NOT EXISTS "actor_user_id" text;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "promotional_activations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "public"."users"("id") ON DELETE cascade,
  "campaign_slug" text DEFAULT 'launch-48h-special' NOT NULL,
  "activated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "request_count" integer DEFAULT 0 NOT NULL,
  "tokens_consumed" integer DEFAULT 0 NOT NULL,
  "active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "promo_act_user_campaign_uq" ON "promotional_activations" USING btree ("user_id", "campaign_slug");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "promo_act_user_idx" ON "promotional_activations" USING btree ("user_id", "active");
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "canonical_email" text;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION prorouter_canonicalize_email(raw_email text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN raw_email IS NULL OR btrim(raw_email) = '' THEN NULL
    ELSE (
      WITH parts AS (
        SELECT
          lower(btrim(raw_email)) AS norm,
          position('@' IN reverse(lower(btrim(raw_email)))) AS rev_at
      ),
      split AS (
        SELECT
          CASE WHEN rev_at = 0 THEN norm ELSE left(norm, length(norm) - rev_at) END AS local_part,
          CASE WHEN rev_at = 0 THEN '' ELSE right(norm, rev_at - 1) END AS domain_part,
          rev_at
        FROM parts
      ),
      norm_domain AS (
        SELECT
          local_part,
          CASE WHEN domain_part = 'googlemail.com' THEN 'gmail.com' ELSE domain_part END AS domain_part,
          rev_at
        FROM split
      )
      SELECT CASE
        WHEN rev_at = 0 THEN local_part
        WHEN domain_part = 'gmail.com' THEN replace(split_part(local_part, '+', 1), '.', '') || '@gmail.com'
        ELSE local_part || '@' || domain_part
      END
      FROM norm_domain
    )
  END;
$$;
--> statement-breakpoint
WITH ranked_users AS (
  SELECT
    "id",
    prorouter_canonicalize_email("email") AS ce,
    ROW_NUMBER() OVER (
      PARTITION BY prorouter_canonicalize_email("email")
      ORDER BY "created_at" ASC, "id" ASC
    ) AS rn
  FROM "users"
  WHERE "canonical_email" IS NULL
)
UPDATE "users" u
SET "canonical_email" = r.ce
FROM ranked_users r
WHERE u."id" = r."id"
  AND r.rn = 1
  AND r.ce IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM "users" u2 WHERE u2."canonical_email" = r.ce
  );
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "users_canonical_email_uq" ON "users" USING btree ("canonical_email");
--> statement-breakpoint
CREATE OR REPLACE FUNCTION prorouter_sync_user_canonical_email()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."canonical_email" IS NULL OR (TG_OP = 'UPDATE' AND NEW."email" IS DISTINCT FROM OLD."email" AND NEW."canonical_email" IS NOT DISTINCT FROM OLD."canonical_email") THEN
    NEW."canonical_email" := prorouter_canonicalize_email(NEW."email");
  ELSE
    NEW."canonical_email" := prorouter_canonicalize_email(NEW."canonical_email");
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "trg_users_canonical_email" ON "users";
--> statement-breakpoint
CREATE TRIGGER "trg_users_canonical_email"
BEFORE INSERT OR UPDATE ON "users"
FOR EACH ROW
EXECUTE FUNCTION prorouter_sync_user_canonical_email();
--> statement-breakpoint
WITH ranked_active_subs AS (
  SELECT
    "id",
    ROW_NUMBER() OVER (PARTITION BY "user_id" ORDER BY "created_at" DESC, "id" DESC) AS rn
  FROM "subscriptions"
  WHERE "status" = 'active'
)
UPDATE "subscriptions" s
SET "status" = 'expired', "lifecycle_status" = 'expired'
FROM ranked_active_subs r
WHERE s."id" = r."id" AND r.rn > 1;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "subscriptions_active_user_uq"
  ON "subscriptions" USING btree ("user_id")
  WHERE "status" = 'active';
--> statement-breakpoint
WITH ranked_redemptions AS (
  SELECT
    "id",
    ROW_NUMBER() OVER (PARTITION BY "coupon_id", "payment_id" ORDER BY "created_at" ASC, "id" ASC) AS rn
  FROM "coupon_redemptions"
  WHERE "payment_id" IS NOT NULL
)
DELETE FROM "coupon_redemptions" cr
USING ranked_redemptions r
WHERE cr."id" = r."id" AND r.rn > 1;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "coupon_redemptions_coupon_payment_uq"
  ON "coupon_redemptions" USING btree ("coupon_id", "payment_id")
  WHERE "payment_id" IS NOT NULL;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "wallets" ADD CONSTRAINT "wallets_balance_non_negative_chk" CHECK ("balance_paise" >= 0);
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "wallet_reservations" ADD CONSTRAINT "wallet_reservations_amount_non_negative_chk" CHECK ("amount_paise" >= 0);
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "payments" ADD CONSTRAINT "payments_amount_positive_chk" CHECK ("amount_paise" > 0);
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
ALTER TABLE "pricing_versions" ALTER COLUMN "input_paise_per_million" TYPE bigint;
--> statement-breakpoint
ALTER TABLE "pricing_versions" ALTER COLUMN "output_paise_per_million" TYPE bigint;
--> statement-breakpoint
UPDATE "subscriptions" s
SET "last_payment_id" = NULL
WHERE s."last_payment_id" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "payments" p WHERE p."id" = s."last_payment_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "subscriptions_last_payment_idx" ON "subscriptions" USING btree ("last_payment_id");
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "subscriptions"
    ADD CONSTRAINT "subscriptions_last_payment_id_payments_id_fk"
    FOREIGN KEY ("last_payment_id") REFERENCES "public"."payments"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT c.conname, t.relname AS tbl
    FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON t.relnamespace = n.oid
    JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(c.conkey)
    WHERE n.nspname = 'public'
      AND c.contype = 'f'
      AND t.relname IN ('wallet_transactions', 'payments', 'promotional_token_ledger')
      AND a.attname = 'user_id'
  LOOP
    EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT IF EXISTS %I', r.tbl, r.conname);
  END LOOP;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "wallet_transactions"
    ADD CONSTRAINT "wallet_transactions_user_id_users_id_fk"
    FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "payments"
    ADD CONSTRAINT "payments_user_id_users_id_fk"
    FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "promotional_token_ledger"
    ADD CONSTRAINT "promotional_token_ledger_user_id_users_id_fk"
    FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION prorouter_prevent_append_only_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Table % is append-only; % is not permitted', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'check_violation';
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS "trg_wallet_transactions_append_only" ON "wallet_transactions";
--> statement-breakpoint
CREATE TRIGGER "trg_wallet_transactions_append_only"
BEFORE UPDATE OR DELETE ON "wallet_transactions"
FOR EACH ROW
EXECUTE FUNCTION prorouter_prevent_append_only_mutation();
--> statement-breakpoint
DROP TRIGGER IF EXISTS "trg_promotional_token_ledger_append_only" ON "promotional_token_ledger";
--> statement-breakpoint
CREATE TRIGGER "trg_promotional_token_ledger_append_only"
BEFORE UPDATE OR DELETE ON "promotional_token_ledger"
FOR EACH ROW
EXECUTE FUNCTION prorouter_prevent_append_only_mutation();
--> statement-breakpoint
DROP TRIGGER IF EXISTS "trg_audit_logs_append_only" ON "audit_logs";
--> statement-breakpoint
CREATE TRIGGER "trg_audit_logs_append_only"
BEFORE UPDATE OR DELETE ON "audit_logs"
FOR EACH ROW
EXECUTE FUNCTION prorouter_prevent_append_only_mutation();
--> statement-breakpoint
DROP TRIGGER IF EXISTS "trg_pricing_audit_logs_append_only" ON "pricing_audit_logs";
--> statement-breakpoint
CREATE TRIGGER "trg_pricing_audit_logs_append_only"
BEFORE UPDATE OR DELETE ON "pricing_audit_logs"
FOR EACH ROW
EXECUTE FUNCTION prorouter_prevent_append_only_mutation();
