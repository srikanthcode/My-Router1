/**
 * Environment configuration. Secrets live here; business configuration lives
 * in the system_settings table and is editable from Admin → System.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Load the repo-root `.env` once, before any value below is read. The file is
 * gitignored and is the only place upstream credentials are configured; they
 * stay in the API process and are never sent to the browser.
 */
(function loadRootEnv() {
  try {
    const here = fileURLToPath(new URL(".", import.meta.url)); // packages/shared/src/
    const root = path.resolve(here, "../../..");
    const candidates = [path.join(root, ".env"), path.resolve(process.cwd(), ".env")];
    for (const file of candidates) {
      if (fs.existsSync(file)) {
        process.loadEnvFile(file);
        return;
      }
    }
  } catch {
    /* .env is optional — process env still applies */
  }
})();

function num(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const v = Number(raw);
  return Number.isFinite(v) ? v : fallback;
}

function str(name: string, fallback = ""): string {
  const raw = process.env[name];
  return raw === undefined || raw === "" ? fallback : raw.trim();
}

function csvList(name: string): string[] {
  const raw = str(name);
  if (!raw) return [];
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseRazorpayInternationalMode(): "auto" | "true" | "false" {
  const raw = str("RAZORPAY_INTERNATIONAL_ENABLED", "auto").toLowerCase();
  if (raw === "true") return "true";
  if (raw === "false") return "false";
  return "auto";
}

const nodeEnv = str("NODE_ENV", "development");
const isProd = nodeEnv === "production";
const databaseUrl = str("DATABASE_URL");
const requiresStrongSecrets = isProd || Boolean(databaseUrl);

export const env = {
  nodeEnv,
  isProd,
  apiPort: num("PORT", num("API_PORT", 4000)),
  webPort: num("WEB_PORT", 3000),
  apiBaseUrl: str("API_BASE_URL", "http://localhost:4000"),
  webBaseUrl: str("WEB_BASE_URL", "http://localhost:3000"),
  publicApiBaseUrl: str("PUBLIC_API_BASE_URL", "http://localhost:4000"),
  corsAllowedOrigins: csvList("CORS_ALLOWED_ORIGINS"),
  trustProxyHops: Math.max(0, Math.floor(num("TRUST_PROXY_HOPS", 1))),

  databaseUrl,
  databaseDir: str("DATABASE_DIR", ".data/db"),
  redisUrl: str("REDIS_URL"),

  /**
   * Legacy/optional MongoDB configuration. Runtime persistence uses PostgreSQL
   * (or PGlite in local dev); MongoDB DataStore is not wired to API routes.
   */
  mongoUri: str("MONGODB_URI"),
  mongoDb: str("MONGODB_DB", "prorouter"),

  authSecret: requiresStrongSecrets ? str("AUTH_SECRET") : str("AUTH_SECRET", "dev-secret-change-me"),
  sessionTtlHours: num("SESSION_TTL_HOURS", 720),

  encryptionKey: str("ENCRYPTION_KEY"),

  razorpayKeyId: str("RAZORPAY_KEY_ID"),
  razorpayKeySecret: str("RAZORPAY_KEY_SECRET"),
  razorpayCaptureMode: (str("RAZORPAY_CAPTURE_MODE", "auto").toLowerCase() === "manual" ? "manual" : "auto") as "auto" | "manual",
  razorpayWebhookSecret: str("RAZORPAY_WEBHOOK_SECRET"),
  razorpayInternationalEnabled: parseRazorpayInternationalMode(),
  stripeSecretKey: str("STRIPE_SECRET_KEY"),
  stripeWebhookSecret: str("STRIPE_WEBHOOK_SECRET"),

  openaiApiKey: str("OPENAI_API_KEY"),
  anthropicApiKey: str("ANTHROPIC_API_KEY"),
  googleApiKey: str("GOOGLE_API_KEY"),
  groqApiKey: str("GROQ_API_KEY"),
  mistralApiKey: str("MISTRAL_API_KEY"),
  /** Server-only credential for the ProRouter gateway upstream. Never exposed to the web app. */
  proRouterGatewayBaseUrl: str("PROVIDER_PROROUTER_GATEWAY_BASE_URL", "https://api.tokenjuice.ai/v1"),
  proRouterGatewayApiKey: str("PROVIDER_PROROUTER_GATEWAY_API_KEY"),
  requestyBaseUrl: str("PROVIDER_REQUESTY_BASE_URL", "https://router.requesty.ai/v1"),
  requestyApiKey: str("PROVIDER_REQUESTY_API_KEY"),

  /** Server-only configuration for the Qwen4-35B-A3B central backend orchestrator. */
  qwenOrchestratorEnabled: str("QWEN_ORCHESTRATOR_ENABLED", "false").toLowerCase() === "true",
  qwenOrchestratorBaseUrl: str("QWEN_ORCHESTRATOR_BASE_URL", "https://cheapllm.shop/v1").replace(/\/+$/, ""),
  qwenOrchestratorApiKey: str("QWEN_ORCHESTRATOR_API_KEY"),
  qwenOrchestratorModel: str("QWEN_ORCHESTRATOR_MODEL", "qwen4-35b-a3b"),
  qwenOrchestratorContextWindow: Math.max(4096, num("QWEN_ORCHESTRATOR_CONTEXT_WINDOW", 1_048_576)),
  qwenOrchestratorMaxConcurrent: Math.max(1, Math.min(4, Math.floor(num("QWEN_ORCHESTRATOR_MAX_CONCURRENT_REQUESTS", 4)))),
  qwenOrchestratorTimeoutMs: Math.max(5_000, num("QWEN_ORCHESTRATOR_TIMEOUT", 120_000)),
  qwenOrchestratorMode: (["direct", "orchestrated", "hybrid"].includes(str("QWEN_ORCHESTRATOR_MODE", "hybrid").toLowerCase())
    ? str("QWEN_ORCHESTRATOR_MODE", "hybrid").toLowerCase()
    : "hybrid") as "direct" | "orchestrated" | "hybrid",
  qwenOrchestratorFallbackDirect: str("QWEN_ORCHESTRATOR_FALLBACK_DIRECT", "true").toLowerCase() !== "false",

  emailApiKey: str("EMAIL_API_KEY"),
  emailFrom: str("EMAIL_FROM", "noreply@prorouter.com"),
  sentryDsn: str("SENTRY_DSN"),
  logLevel: str("LOG_LEVEL", "info"),

  adminEmail: str("ADMIN_EMAIL"),
  adminPassword: str("ADMIN_PASSWORD"),
} as const;

if (requiresStrongSecrets) {
  if (!env.authSecret || env.authSecret === "dev-secret-change-me" || env.authSecret.length < 32) {
    throw new Error("AUTH_SECRET must be set to a unique value of at least 32 characters in production or when DATABASE_URL is configured.");
  }
  if (!env.encryptionKey || env.encryptionKey.length < 32) {
    throw new Error("ENCRYPTION_KEY must be set to a unique value of at least 32 characters in production or when DATABASE_URL is configured.");
  }
  if (env.encryptionKey === env.authSecret) {
    throw new Error("ENCRYPTION_KEY must be distinct from AUTH_SECRET in production or when DATABASE_URL is configured.");
  }
}

if (env.isProd && env.mongoUri && !env.databaseUrl) {
  throw new Error("MONGODB_URI is set in production without DATABASE_URL; runtime persistence uses PostgreSQL. Configure DATABASE_URL instead of falling back to ephemeral PGlite.");
}