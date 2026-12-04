ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "purchase_type" text NOT NULL DEFAULT 'wallet_topup';
--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "reconcile_attempts" integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "last_reconciled_at" timestamptz;
--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "next_reconcile_at" timestamptz;
--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "needs_review" boolean NOT NULL DEFAULT false;
--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "review_reason" text;
--> statement-breakpoint
UPDATE "payments"
SET "purchase_type" = 'subscription'
WHERE ("metadata"->>'flow') = 'subscription' AND "purchase_type" <> 'subscription';
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "payments_gateway_payment_uq"
  ON "payments" ("gateway_payment_id")
  WHERE "gateway_payment_id" IS NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payments_reconcile_idx"
  ON "payments" ("gateway", "status", "next_reconcile_at");
