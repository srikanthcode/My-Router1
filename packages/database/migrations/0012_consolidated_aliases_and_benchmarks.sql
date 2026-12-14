-- 0012: Consolidated alias profile overrides & verified backend model benchmarks
ALTER TABLE "model_aliases" ADD COLUMN IF NOT EXISTS "profile_config" jsonb;
--> statement-breakpoint
ALTER TABLE "model_aliases" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone NOT NULL DEFAULT now();
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "model_benchmarks" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "backend_model_id" text NOT NULL,
  "provider_slug" text NOT NULL,
  "upstream_model_id" text NOT NULL,
  "tier" text NOT NULL DEFAULT 'medium',
  "ttft_ms" integer,
  "latency_ms" integer,
  "tokens_per_sec" integer,
  "success_rate_bp" integer NOT NULL DEFAULT 0,
  "error_rate_bp" integer NOT NULL DEFAULT 0,
  "sample_count" integer NOT NULL DEFAULT 0,
  "supports_streaming" boolean NOT NULL DEFAULT false,
  "supports_tools" boolean NOT NULL DEFAULT false,
  "supports_json" boolean NOT NULL DEFAULT false,
  "supports_vision" boolean NOT NULL DEFAULT false,
  "functional_summary" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "tested_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "model_benchmarks_backend_uq" ON "model_benchmarks" ("backend_model_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "model_benchmarks_provider_idx" ON "model_benchmarks" ("provider_slug");
