ALTER TABLE "requests" ADD COLUMN IF NOT EXISTS "endpoint" text;
--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN IF NOT EXISTS "request_method" text DEFAULT 'POST';
--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN IF NOT EXISTS "diagnostic_trace" jsonb;
--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN IF NOT EXISTS "completed_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "request_attempts" ADD COLUMN IF NOT EXISTS "provider_model_id" text;
--> statement-breakpoint
ALTER TABLE "request_attempts" ADD COLUMN IF NOT EXISTS "input_tokens" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "request_attempts" ADD COLUMN IF NOT EXISTS "output_tokens" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "request_attempts" ADD COLUMN IF NOT EXISTS "total_tokens" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "request_attempts" ADD COLUMN IF NOT EXISTS "retry_reason" text;
