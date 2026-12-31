// ── Free Playground Request Rate Limiter (10 free requests per IP/user) ──
interface PlaygroundIpUsage {
  count: number;
  lastReset: number;
}
const freePlaygroundIpUsage = new Map<string, PlaygroundIpUsage>();
const FREE_PLAYGROUND_LIMIT = 10;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

import { NextRequest, NextResponse } from "next/server";
import { getUserDailyFreeTokensUsed, recordTelemetryRequest, type TelemetryUserScope } from "@/lib/telemetry-store";
import { recordBuiltinKeyUsage, resolveBuiltinCaller } from "@/lib/builtin-gateway";
import { CodingIntentDetector, isAgentOrStructuredRequest } from "@/lib/coding-intent";
import { normalizeWebResponsesPayload, wrapChatSseAsResponsesSse } from "@/lib/responses-compat";
import {
  getGrexlabsApiKey,
  getKeylessLlmApiKey,
  GREXLABS_BASE_URL,
  KEYLESS_LLM_BASE_URL,
  resolveWebGrexlabsFallbackModels,
  resolveWebKeylessLlmFallbackModels,
} from "@/lib/grexlabs-fallback";

const webEnvKeyCursors = new Map<string, number>();

function firstEnvKey(val: string | undefined, poolName?: string): string {
  if (!val) return "";
  const pool = val.split(/[\s,;\n]+/).map((k) => k.trim()).filter(Boolean);
  if (pool.length === 0) return "";
  if (pool.length === 1 || !poolName) return pool[0]!;
  const idx = (webEnvKeyCursors.get(poolName) ?? 0) % pool.length;
  webEnvKeyCursors.set(poolName, (idx + 1) % pool.length);
  return pool[idx]!;
}

function messagesContainVision(msgs: Array<{ content?: unknown }>): boolean {
  for (const m of msgs) {
    if (Array.isArray(m?.content)) {
      for (const part of m.content as Array<{ type?: string; image_url?: unknown }>) {
        if (part?.type === "image_url" || part?.image_url) return true;
      }
    }
  }
  return false;
}

function buildVerifiedRescuePools(
  requestedRawModel: string,
  hasTools: boolean,
  msgs: Array<{ content?: unknown }>,
): Array<{ tag: string; baseUrl: string; apiKey: string; models: string[] }> {
  const hasVision = messagesContainVision(msgs);
  const pools: Array<{ tag: string; baseUrl: string; apiKey: string; models: string[] }> = [];

  // Order by measured live latency (fastest first):
  // inferbase (~1.18s) -> freeai (~1.58s) -> inferdex flex/batch (~2.49-3.49s) -> freeaicom -> sandbase -> 100milionseek (~12.14s)
  if (!hasVision) {
    const inferbaseKey = firstEnvKey(process.env.PROVIDER_INFERBASE_API_KEY, "inferbase");
    const inferbaseUrl = (process.env.PROVIDER_INFERBASE_BASE_URL || "https://api.inferbase.ai/v1").replace(/\/+$/, "");
    if (inferbaseKey) {
      pools.push({ tag: "inferbase", baseUrl: inferbaseUrl, apiKey: inferbaseKey, models: ["deepseek-v4.1-flash", "qwen3.8-27b"] });
    }

    const freeaiKey = firstEnvKey(process.env.PROVIDER_FREEAI_API_KEY, "freeai");
    const freeaiUrl = (process.env.PROVIDER_FREEAI_BASE_URL || "https://api.free.ai/v1").replace(/\/+$/, "");
    if (freeaiKey || freeaiUrl) {
      pools.push({
        tag: "freeai",
        baseUrl: freeaiUrl,
        apiKey: freeaiKey,
        models: hasTools ? ["auto-coding", "auto"] : ["auto-fast", "auto"],
      });
    }
  }

  const inferdexKey = firstEnvKey(process.env.PROVIDER_INFERDEX_API_KEY, "inferdex");
  const inferdexUrl = (process.env.PROVIDER_INFERDEX_BASE_URL || "https://inferdex.dev/v1").replace(/\/+$/, "");
  if (inferdexKey) {
    const inferdexModels = hasVision
      ? (hasTools
        ? ["inferdex/deepseek-v4.1-flash-1214-batch:free"]
        : ["inferdex/deepseek-v4.1-flash-1214-batch:free", "inferdex/muse-ember-1.1:free"])
      : ["inferdex/deepseek-v4.1-flash-1214-flex:free", "inferdex/deepseek-v4.1-flash-1214-batch:free"];
    pools.push({ tag: "inferdex", baseUrl: inferdexUrl, apiKey: inferdexKey, models: inferdexModels });
  }

  if (!hasVision) {
    const freeaicomKey = firstEnvKey(process.env.PROVIDER_FREEAICOM_API_KEY, "freeaicom");
    const freeaicomUrl = (process.env.PROVIDER_FREEAICOM_BASE_URL || "https://www.freeai.com/api/v1").replace(/\/+$/, "");
    if (freeaicomKey) {
      pools.push({
        tag: "freeaicom",
        baseUrl: freeaicomUrl,
        apiKey: freeaicomKey,
        models: hasTools
          ? ["auto/coding:free", "auto/reasoning:free", "nemotron-3.5-lightning-free"]
          : ["auto/chat:free", "auto/coding:free", "nemotron-3.5-lightning-free"],
      });
    }

    const sandbaseKey = firstEnvKey(process.env.PROVIDER_SANDBASE_API_KEY);
    const sandbaseUrl = (process.env.PROVIDER_SANDBASE_BASE_URL || "https://api.sandbase.ai/v1").replace(/\/+$/, "");
    if (sandbaseKey) {
      pools.push({ tag: "sandbase", baseUrl: sandbaseUrl, apiKey: sandbaseKey, models: ["deepseek/deepseek-v4.1-flash:free", "deepseek-v4.1-flash"] });
    }

    const seek100Key = firstEnvKey(process.env.PROVIDER_100MILIONSEEK_API_KEY);
    const seek100Url = (process.env.PROVIDER_100MILIONSEEK_BASE_URL || "https://100milionseek.top/v1").replace(/\/+$/, "");
    if (seek100Key) {
      pools.push({ tag: "100milionseek", baseUrl: seek100Url, apiKey: seek100Key, models: ["deepseek-v4.1-flash-free"] });
    }
  }

  return pools;
}

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60; // Support full streaming inference duration on Vercel


// Provider credentials are configured exclusively through environment
// variables. Never commit live credentials to source control.
export function getNabhKeyPool(): string[] {
  const envVal =
    process.env.PROVIDER_NABH_API_KEY ||
    process.env.NABH_API_KEYS ||
    "";
  return envVal
    .split(/[\s,;\n]+/)
    .map((k) => k.trim())
    .filter(Boolean);
}
const nabhCooldownMap = new Map<string, number>();
let nabhCursor = 0;

export function markNabhCooldown(key: string, durationMs = 60_000) {
  nabhCooldownMap.set(key, Date.now() + durationMs);
}

const nabhModelCooldownMap = new Map<string, number>();

export function isNabhModelAvailable(model: string): boolean {
  return (nabhModelCooldownMap.get(model.toLowerCase()) || 0) <= Date.now();
}

export function markNabhModelUnavailable(model: string, durationMs = 600_000) {
  nabhModelCooldownMap.set(model.toLowerCase(), Date.now() + durationMs);
}

export function getNextNabhKey(): string | null {
  const keys = getNabhKeyPool();
  if (keys.length === 0) return null;
  const now = Date.now();
  for (let offset = 0; offset < keys.length; offset++) {
    const index = (nabhCursor + offset) % keys.length;
    const candidate = keys[index];
    if ((nabhCooldownMap.get(candidate) || 0) <= now) {
      nabhCursor = (index + 1) % keys.length;
      return candidate;
    }
  }
  return null;
}

export function resolveNabhModelCandidates(requestedRawModel: string): string[] {
  const lower = (requestedRawModel || "").toLowerCase();
  const candidates: string[] = [];
  if (lower.includes("gpt-oss-120b")) {
    candidates.push("gpt-oss-120b");
  } else if (lower.includes("gpt-oss-20b")) {
    candidates.push("gpt-oss-20b");
  } else {
    const normalized = requestedRawModel.includes("/")
      ? requestedRawModel.split("/").pop() || requestedRawModel
      : requestedRawModel;
    const dottedToHyphen = normalized.replace(/\./g, "-");
    if (dottedToHyphen) candidates.push(dottedToHyphen);
  }
  if (!candidates.includes("gpt-oss-20b")) {
    candidates.push("gpt-oss-20b");
  }
  const active = candidates.filter((m) => isNabhModelAvailable(m));
  return active.length > 0 ? active : ["gpt-oss-20b"];
}

const UPSTREAM_OPENAI_ALLOWED_FIELDS = [
  "messages",
  "tools",
  "tool_choice",
  "parallel_tool_calls",
  "temperature",
  "top_p",
  "max_tokens",
  "max_completion_tokens",
  "stop",
  "presence_penalty",
  "frequency_penalty",
  "response_format",
  "seed",
  "user",
  "stream_options",
  "reasoning_effort",
  "n",
] as const;

export function buildUpstreamOpenAiBody(
  payload: Record<string, unknown>,
  messages: unknown[],
  model: string,
  stream: boolean
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model,
    messages,
    stream,
  };
  for (const field of UPSTREAM_OPENAI_ALLOWED_FIELDS) {
    if (field === "messages") continue;
    if (payload[field] !== undefined) {
      body[field] = payload[field];
    }
  }
  if (!stream) {
    delete body.stream_options;
  }
  return body;
}

export async function fetchNabhWithRetry(
  payload: Record<string, unknown>,
  messages: unknown[],
  requestedRawModel: string,
  stream: boolean,
  clientSignal?: AbortSignal,
  timeoutMs = 30_000
): Promise<{ res: Response; usedModel: string } | null> {
  const keys = getNabhKeyPool();
  if (keys.length === 0) return null;

  const modelCandidates = resolveNabhModelCandidates(requestedRawModel);
  const maxAttempts = Math.min(keys.length * 2, 16);
  let modelIdx = 0;

  for (let attempt = 0; attempt < maxAttempts && modelIdx < modelCandidates.length; attempt++) {
    const key = getNextNabhKey();
    if (!key) break;
    const nabhModel = modelCandidates[modelIdx];
    try {
      const res = await fetchWithHeaderTimeout("https://api.nabh.cloud/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + key,
        },
        body: JSON.stringify(buildUpstreamOpenAiBody(payload, messages, nabhModel, stream)),
      }, timeoutMs, clientSignal);

      if (res.ok) {
        return { res, usedModel: nabhModel };
      }

      const errText = await res.clone().text().catch(() => "");
      const lowerErr = errText.toLowerCase();
      const isModelRestriction =
        res.status === 404 ||
        lowerErr.includes("not available on the free plan") ||
        lowerErr.includes("model_not_found") ||
        (res.status === 403 && lowerErr.includes("model") && !lowerErr.includes("api key"));

      if (isModelRestriction) {
        markNabhModelUnavailable(nabhModel, 600_000);
        modelIdx += 1;
        continue;
      }

      if (res.status === 401 || res.status === 403) markNabhCooldown(key, 86_400_000);
      else if (res.status === 429) markNabhCooldown(key, 60_000);
      else if (res.status >= 500) markNabhCooldown(key, 15_000);
    } catch (err) {
      if (clientSignal?.aborted) throw err;
      markNabhCooldown(key, 10_000);
    }
  }
  return null;
}

export function getRequestyKeyPool(): string[] {
  const envVal = (
    process.env.PROVIDER_REQUESTY_API_KEY ||
    process.env.REQUESTY_API_KEYS ||
    ""
  ).trim();
  if (!envVal) return [];
  return envVal.split(/[\s,;\n]+/).map((k) => k.trim()).filter(Boolean);
}

const requestyCooldownMap = new Map<string, number>();
let requestyCursor = 0;

export function markRequestyCooldown(key: string, durationMs = 60_000) {
  requestyCooldownMap.set(key, Date.now() + durationMs);
}

export function getNextRequestyKey(): string | null {
  const keys = getRequestyKeyPool();
  if (keys.length === 0) return null;
  const now = Date.now();
  for (let offset = 0; offset < keys.length; offset++) {
    const index = (requestyCursor + offset) % keys.length;
    const candidate = keys[index];
    if ((requestyCooldownMap.get(candidate) || 0) <= now) {
      requestyCursor = (index + 1) % keys.length;
      return candidate;
    }
  }
  return null;
}

const requestyModelCooldownMap = new Map<string, number>();

export function markRequestyModelUnavailable(model: string, durationMs = 600_000) {
  requestyModelCooldownMap.set(model.toLowerCase(), Date.now() + durationMs);
}

export const REQUESTY_FALLBACK_MODELS = [
  "nvidia/nemotron-3.5-lightning-30b-a3b",
  "nvidia/nemotron-3-ultra-550b-a55b",
  "google/gemma-4-31b-it",
  "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning",
] as const;

export function resolveRequestyModelCandidates(requestedRawModel: string): string[] {
  const lower = (requestedRawModel || "").toLowerCase();
  const ordered: string[] = [];
  const mappedDirect = REQUESTY_MODELS_MAP[requestedRawModel] || REQUESTY_MODELS_MAP[lower];
  if (mappedDirect) {
    ordered.push(mappedDirect);
  } else if (requestedRawModel.includes("/")) {
    ordered.push(requestedRawModel);
  }
  for (const fb of REQUESTY_FALLBACK_MODELS) {
    if (!ordered.includes(fb)) ordered.push(fb);
  }
  const now = Date.now();
  const active = ordered.filter((m) => (requestyModelCooldownMap.get(m.toLowerCase()) || 0) <= now);
  return active.length > 0 ? active : [...REQUESTY_FALLBACK_MODELS];
}

export async function fetchRequestyWithRetry(
  payload: Record<string, unknown>,
  messages: unknown[],
  requestedRawModel: string,
  stream: boolean,
  clientSignal?: AbortSignal,
  timeoutMs = 30_000
): Promise<{ res: Response; usedModel: string } | null> {
  const keys = getRequestyKeyPool();
  if (keys.length === 0) return null;

  const modelCandidates = resolveRequestyModelCandidates(requestedRawModel);
  const maxAttempts = Math.min(keys.length + modelCandidates.length + 2, 24);
  let modelIdx = 0;

  for (let attempt = 0; attempt < maxAttempts && modelIdx < modelCandidates.length; attempt++) {
    const key = getNextRequestyKey();
    if (!key) break;
    const reqModel = modelCandidates[modelIdx];
    try {
      const res = await fetchWithHeaderTimeout(`${REQUESTY_BASE}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + key,
        },
        body: JSON.stringify(buildUpstreamOpenAiBody(payload, messages, reqModel, stream)),
      }, timeoutMs, clientSignal);

      if (res.ok) {
        return { res, usedModel: reqModel };
      }

      if (res.status === 401 || res.status === 403) {
        markRequestyCooldown(key, 86_400_000);
        continue;
      }
      if (res.status === 429) {
        markRequestyCooldown(key, 60_000);
        continue;
      }
      if (res.status === 400 || res.status === 402 || res.status === 404) {
        markRequestyModelUnavailable(reqModel, 600_000);
        modelIdx += 1;
        continue;
      }
      if (res.status >= 500) {
        markRequestyCooldown(key, 15_000);
      }
    } catch (err) {
      if (clientSignal?.aborted) throw err;
      markRequestyCooldown(key, 10_000);
    }
  }
  return null;
}

// ── Upstream AI Gateway Configuration (All secrets read from private environment variables) ──
const BACKEND_BASE = (process.env.API_BASE_URL || process.env.NEXT_PUBLIC_API_URL || "")
  .replace(/\/v1\/?$/i, "")
  .replace(/\/+$/, "");

export function isExternalBackendAvailable(): boolean {
  if (!BACKEND_BASE) return false;
  if (BACKEND_BASE.includes("localhost") || BACKEND_BASE.includes("127.0.0.1")) {
    return process.env.NODE_ENV !== "production";
  }
  return true;
}
const DEFAULT_GATEWAY_BASE = "https://api.tokenjuice.ai/v1";
const GATEWAY_BASE = (process.env.PROVIDER_PROROUTER_GATEWAY_BASE_URL || DEFAULT_GATEWAY_BASE).replace(/\/+$/, "");
const GATEWAY_MODEL = process.env.PROVIDER_PROROUTER_GATEWAY_MODEL || "deepseek-ai/DeepSeek-V4.1-Flash-1017";

function isGatewayModelMatch(requestedRawModel: string): boolean {
  const req = (requestedRawModel || "").trim().toLowerCase();
  const gw = GATEWAY_MODEL.trim().toLowerCase();
  if (!req) return true;
  if (req === gw) return true;
  const reqBase = req.split("/").pop() || req;
  const gwBase = gw.split("/").pop() || gw;
  if (reqBase === gwBase) return true;
  if (gwBase.includes("deepseek-v4.1-flash") && (reqBase === "deepseek-v4.1-flash" || reqBase === "pr-echo")) {
    return true;
  }
  return false;
}

// Read API keys dynamically from environment variable (comma, semicolon, or space-separated)
export function getGatewayKeyPool(): string[] {
  const envVal = process.env.PROVIDER_PROROUTER_GATEWAY_API_KEY || process.env.PROROUTER_GATEWAY_KEYS || "";
  return envVal
    .split(/[\s,;\n]+/)
    .map((k) => k.trim())
    .filter(Boolean);
}

const cooldownMap = new Map<string, number>();
let keyCursor = 0;
let gatewayHostCooldownUntil = 0;

export function getNextGatewayKey(): string | null {
  const keys = getGatewayKeyPool();
  if (keys.length === 0) return null;
  const now = Date.now();
  for (let offset = 0; offset < keys.length; offset++) {
    const index = (keyCursor + offset) % keys.length;
    const candidate = keys[index];
    if ((cooldownMap.get(candidate) || 0) <= now) {
      keyCursor = (index + 1) % keys.length;
      return candidate;
    }
  }
  return [...keys].sort((a, b) => (cooldownMap.get(a) || 0) - (cooldownMap.get(b) || 0))[0] || null;
}

export function markGatewayCooldown(key: string, durationMs = 60_000) {
  cooldownMap.set(key, Date.now() + durationMs);
}

export function isGatewayAvailable(): boolean {
  if (gatewayHostCooldownUntil > Date.now()) return false;
  const keys = getGatewayKeyPool();
  if (keys.length === 0) return false;
  const now = Date.now();
  return keys.some((k) => (cooldownMap.get(k) || 0) <= now);
}

export async function fetchGatewayWithRetry(
  url: string,
  body: Record<string, unknown>,
  clientSignal?: AbortSignal,
  maxAttempts = 3
): Promise<{ res: Response; usedKey: string }> {
  if (gatewayHostCooldownUntil > Date.now()) {
    throw new Error("Primary gateway host temporarily in cooldown");
  }
  let lastRes: Response | null = null;
  let lastErr: Error | null = null;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const key = getNextGatewayKey();
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (key) {
      headers["Authorization"] = `Bearer ${key}`;
    }

    // Only the wait for response headers is bounded. Once headers arrive the
    // body may stream for as long as the client stays connected.
    const ctrl = new AbortController();
    const onClientAbort = () => ctrl.abort(clientSignal?.reason);
    if (clientSignal) {
      if (clientSignal.aborted) ctrl.abort(clientSignal.reason);
      else clientSignal.addEventListener("abort", onClientAbort, { once: true });
    }
    const headerTimer = setTimeout(
      () => ctrl.abort(new Error("Upstream gateway header timeout")),
      12_000
    );

    try {
      const res = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });

      if (res.status === 401 || res.status === 403) {
        if (key) markGatewayCooldown(key, 86_400_000);
        lastRes = res;
        continue;
      }

      if (res.status === 429 || res.status === 408 || res.status === 500 || res.status === 502 || res.status === 503 || res.status === 504) {
        if (key) markGatewayCooldown(key, res.status === 429 ? 60_000 : 15_000);
        lastRes = res;
        continue;
      }

      return { res, usedKey: key || "" };
    } catch (err: unknown) {
      if (key) markGatewayCooldown(key, 10_000);
      lastErr = err instanceof Error ? err : new Error(String(err));
      const causeCode = (err as any)?.cause?.code || (err as any)?.code || "";
      if (causeCode === "ENOTFOUND" || causeCode === "EAI_AGAIN" || causeCode === "ECONNREFUSED") {
        gatewayHostCooldownUntil = Date.now() + 120_000;
        break;
      }
      if (clientSignal?.aborted) throw lastErr;
    } finally {
      clearTimeout(headerTimer);
      clientSignal?.removeEventListener("abort", onClientAbort);
    }
  }

  if (lastRes) return { res: lastRes, usedKey: "" };
  throw lastErr || new Error("All upstream gateway connections exhausted");
}

/**
 * Fetch an upstream stream with a bounded wait for response headers. The
 * timer is cleared as soon as headers arrive, so long coding-agent streams
 * are not aborted by a total request timeout. Client disconnects still abort
 * the upstream body through the forwarded signal.
 */
async function fetchWithHeaderTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 30_000,
  clientSignal?: AbortSignal
): Promise<Response> {
  const ctrl = new AbortController();
  const onClientAbort = () => ctrl.abort(clientSignal?.reason);
  if (clientSignal) {
    if (clientSignal.aborted) ctrl.abort(clientSignal.reason);
    else clientSignal.addEventListener("abort", onClientAbort, { once: true });
  }
  const timer = setTimeout(
    () => ctrl.abort(new Error("Upstream header timeout")),
    timeoutMs
  );
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

// ── Upstream 2: FreeModels Pro Worker (For Official Pro Router Tiered Text Models) ──
const FREEMODELS_URL = "https://freemodels-chat.freemodels.workers.dev";
const FREEMODELS_HEADERS = {
  "Content-Type": "application/json",
  "Accept": "text/event-stream, application/json",
  "Origin": "https://freemodels.pro",
  "Referer": "https://freemodels.pro/",
};

// 5 Official Pro Router Tiered Models
const FREEMODELS_TIERED_MODELS = new Set([
  "pr-echo",
  "pr-swift",
  "pr-nova",
  "pr-aura",
  "pr-zenith",
]);

const REQUESTY_BASE = (process.env.PROVIDER_REQUESTY_BASE_URL || "https://router.requesty.ai/v1").replace(/\/+$/, "");
function getRequestyKey(): string {
  return getRequestyKeyPool()[0] || "";
}

export const REQUESTY_MODELS_MAP: Record<string, string> = {
  "leanstral-1-5": "mistral/leanstral-1-5",
  "mistral/leanstral-1-5": "mistral/leanstral-1-5",
  "ling-3.1-flash": "novita/ling-3.1-flash",
  "novita/ling-3.1-flash": "novita/ling-3.1-flash",
  "nemotron-3-nano-omni-30b-a3b-reasoning": "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning",
  "nemotron-3-nano-omni-30b": "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning",
  "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning": "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning",
  "nemotron-3.5-lightning": "nvidia/nemotron-3.5-lightning-30b-a3b",
  "nemotron-3.5-lightning-30b-a3b": "nvidia/nemotron-3.5-lightning-30b-a3b",
  "nvidia/nemotron-3.5-lightning-30b-a3b": "nvidia/nemotron-3.5-lightning-30b-a3b",
  "nemotron-3-ultra-550b": "nvidia/nemotron-3-ultra-550b-a55b",
  "nemotron-3-ultra-550b-a55b": "nvidia/nemotron-3-ultra-550b-a55b",
  "nvidia/nemotron-3-ultra-550b-a55b": "nvidia/nemotron-3-ultra-550b-a55b",
  "gemma-4-31b-it": "google/gemma-4-31b-it",
  "google/gemma-4-31b-it": "google/gemma-4-31b-it",
};

const FREEMODELS_UPSTREAM_MAP: Record<string, string> = {
  "pr-echo": "claude-sonnet-5",
  "pr-swift": "deepseek-v3",
  "pr-nova": "terra",
  "pr-aura": "kimi-k3",
  "pr-zenith": "claude-opus-5.5",
  "deepseek-v4.1-flash": "deepseek-v3",
  "deepseek-v4.1-flash-1017": "deepseek-v3",
  "deepseek-chat": "deepseek-v3",
  "deepseek-coder": "deepseek-v3",
  "deepseek-r1": "deepseek-r1",
  "qwen3.8-27b": "qwen",
  "qwen-2.5-coder-32b-instruct": "qwen",
  "kimi-k2.7-code": "kimi-k3",
};

export interface ModelEntry {
  id: string;
  name: string;
  object: string;
  created: number;
  owned_by: string;
  category?: string;
  tier?: string;
  description?: string;
  pricing?: {
    input_usd_per_million: number;
    output_usd_per_million: number;
  };
}

import { ALL_MODELS_500, MODEL_PROFILES_500 } from "@/lib/model-profiles-data";
import { HACKCLUB_FRONTEND_MODELS } from "@/lib/hackclub-catalog";
import { LLMTR_FRONTEND_MODELS } from "@/lib/llmtr-catalog";
import { VLMRUN_FRONTEND_MODELS } from "@/lib/vlmrun-catalog";
import { BEATAPI_FRONTEND_MODELS } from "@/lib/beatapi-catalog";
import { ROUTEWAY_FRONTEND_MODELS } from "@/lib/routeway-catalog";
import { UNRESTRICTABLE_FRONTEND_MODELS } from "@/lib/unrestrictable-catalog";
import { FREEAI_FRONTEND_MODELS } from "@/lib/freeai-catalog";
import { INFERDEX_FRONTEND_MODELS } from "@/lib/inferdex-catalog";
import { NOKEEP_FRONTEND_MODELS } from "@/lib/nokeep-catalog";

const EXTERNAL_CATALOG_ENTRIES: ModelEntry[] = [...HACKCLUB_FRONTEND_MODELS, ...LLMTR_FRONTEND_MODELS, ...VLMRUN_FRONTEND_MODELS, ...BEATAPI_FRONTEND_MODELS, ...ROUTEWAY_FRONTEND_MODELS, ...UNRESTRICTABLE_FRONTEND_MODELS, ...FREEAI_FRONTEND_MODELS, ...INFERDEX_FRONTEND_MODELS, ...NOKEEP_FRONTEND_MODELS].map((m) => ({
  id: m.slug,
  name: m.name,
  object: "model",
  created: 1710000000,
  owned_by: m.providerSlug || "prorouter",
  category: m.categoryLabel || m.category || "General Purpose",
  description: m.description,
  pricing: {
    input_usd_per_million: Number((m.pricing.inputPerMillion / 9700).toFixed(4)),
    output_usd_per_million: Number((m.pricing.outputPerMillion / 9700).toFixed(4)),
  },
}));

const RAW_LEGACY_COMPAT_MODELS: ModelEntry[] = [
  ...ALL_MODELS_500,
  ...EXTERNAL_CATALOG_ENTRIES,
  // ── 1. Official Pro Router Tiered Models (Routed to FreeModels Pro) ──
  {
    id: "pr-echo",
    name: "Pro Router Echo",
    object: "model",
    created: 1710000000,
    owned_by: "prorouter",
    category: "Pro Router Tiered",
    tier: "Starter",
    description: "A basic, affordable text-to-text model for everyday questions, short answers, summaries, and simple chat.",
    pricing: { input_usd_per_million: 0.20, output_usd_per_million: 0.80 },
  },
  {
    id: "pr-swift",
    name: "Pro Router Swift",
    object: "model",
    created: 1710000000,
    owned_by: "prorouter",
    category: "Pro Router Tiered",
    tier: "Fast",
    description: "Designed for quick responses, customer support, chatbots, and high-volume applications.",
    pricing: { input_usd_per_million: 0.30, output_usd_per_million: 1.20 },
  },
  {
    id: "pr-nova",
    name: "Pro Router Nova",
    object: "model",
    created: 1710000000,
    owned_by: "prorouter",
    category: "Pro Router Tiered",
    tier: "Chat",
    description: "Your general-purpose premium model for detailed answers, writing, reasoning, and everyday development assistance.",
    pricing: { input_usd_per_million: 0.50, output_usd_per_million: 2.00 },
  },
  {
    id: "pr-aura",
    name: "Pro Router Aura",
    object: "model",
    created: 1710000000,
    owned_by: "prorouter",
    category: "Pro Router Tiered",
    tier: "Writing",
    description: "Positioned for more advanced reasoning, long-form content, complex instructions, and coding assistance.",
    pricing: { input_usd_per_million: 0.75, output_usd_per_million: 3.00 },
  },
  {
    id: "pr-zenith",
    name: "Pro Router Zenith",
    object: "model",
    created: 1710000000,
    owned_by: "prorouter",
    category: "Pro Router Tiered",
    tier: "Flagship",
    description: "Your flagship tier for the most demanding text tasks, complex analysis, and coding workflows.",
    pricing: { input_usd_per_million: 1.00, output_usd_per_million: 4.00 },
  },

  // ── 2. Frontier Intelligence Series ──
  {
    id: "gpt-oss-20b",
    name: "GPT OSS 20B",
    object: "model",
    created: 1710000000,
    owned_by: "openai",
    category: "Open Weights Series",
    description: "Open-weight 20B parameter reasoning and chat model with high speed and chain-of-thought capabilities.",
    pricing: { input_usd_per_million: 0, output_usd_per_million: 0 },
  },
  {
    id: "gpt-oss-120b",
    name: "GPT OSS 120B",
    object: "model",
    created: 1710000000,
    owned_by: "openai",
    category: "Open Weights Series",
    description: "OpenAI open-weight 120B parameter MoE reasoning architecture with high throughput on Groq LPU.",
    pricing: { input_usd_per_million: 0, output_usd_per_million: 0 },
  },
  {
    id: "nemotron-3-ultra-550b-a55b",
    name: "Nemotron 3 Ultra 550B A55B",
    object: "model",
    created: 1710000000,
    owned_by: "nvidia",
    category: "NVIDIA Series",
    description: "NVIDIA Nemotron 3 Ultra 550B A55B — ultra-scale frontier reasoning engine with 1M context.",
    pricing: { input_usd_per_million: 0, output_usd_per_million: 0 },
  },
  {
    id: "nemotron-3-nano-omni-30b-a3b-reasoning",
    name: "Nemotron 3 Nano Omni 30B Reasoning",
    object: "model",
    created: 1710000000,
    owned_by: "nvidia",
    category: "NVIDIA Series",
    description: "NVIDIA Nemotron 3 Nano Omni 30B — deep chain-of-thought reasoning and multimodal STEM problem-solving.",
    pricing: { input_usd_per_million: 0, output_usd_per_million: 0 },
  },
  {
    id: "nemotron-3.5-lightning-30b-a3b",
    name: "Nemotron 3.5 Lightning 30B A3B",
    object: "model",
    created: 1710000000,
    owned_by: "nvidia",
    category: "NVIDIA Series",
    description: "NVIDIA Nemotron 3.5 Lightning 30B A3B — lightning-fast inference with an extraordinary 1M context window.",
    pricing: { input_usd_per_million: 0, output_usd_per_million: 0 },
  },
  {
    id: "nemotron-3.5-lightning",
    name: "Nemotron 3.5 Lightning",
    object: "model",
    created: 1710000000,
    owned_by: "nvidia",
    category: "NVIDIA Series",
    description: "NVIDIA Nemotron 3.5 Lightning — low-latency assistant for high-volume work.",
    pricing: { input_usd_per_million: 0, output_usd_per_million: 0 },
  },
  {
    id: "nemotron-3.5-super-vl",
    name: "Nemotron 3.5 Super VL",
    object: "model",
    created: 1710000000,
    owned_by: "nvidia",
    category: "NVIDIA Series",
    description: "NVIDIA Nemotron 3.5 Super — high-capacity vision-language reasoning.",
    pricing: { input_usd_per_million: 0, output_usd_per_million: 0 },
  },
  {
    id: "gemma-4-31b-it",
    name: "Gemma 4 31B IT",
    object: "model",
    created: 1710000000,
    owned_by: "google",
    category: "Google Series",
    description: "Google Gemma 4 31B Instruction-Tuned — Google's latest open frontier architecture featuring 262K context.",
    pricing: { input_usd_per_million: 0, output_usd_per_million: 0 },
  },
  {
    id: "leanstral-1-5",
    name: "Leanstral 1.5",
    object: "model",
    created: 1710000000,
    owned_by: "mistral",
    category: "Mistral Series",
    description: "Mistral Leanstral 1.5 — high-efficiency reasoning model with massive 262K context.",
    pricing: { input_usd_per_million: 0, output_usd_per_million: 0 },
  },
  {
    id: "ling-3.1-flash",
    name: "Ling 3.1 Flash",
    object: "model",
    created: 1710000000,
    owned_by: "novita",
    category: "Novita Series",
    description: "Novita Ling 3.1 Flash — ultra-responsive 262K context model for conversational speed.",
    pricing: { input_usd_per_million: 0, output_usd_per_million: 0 },
  },
  {
    id: "allam-2-7b",
    name: "Allam 2 7B",
    object: "model",
    created: 1710000000,
    owned_by: "sdaia",
    category: "Regional Series",
    description: "SDAIA high-performance bilingual Arabic & English foundational language model.",
    pricing: { input_usd_per_million: 0, output_usd_per_million: 0 },
  },
  {
    id: "beam",
    name: "Beam",
    object: "model",
    created: 1710000000,
    owned_by: "prorouter",
    category: "Pro Router Tiered",
    description: "Fast general-purpose model for everyday chat and drafting.",
    pricing: { input_usd_per_million: 0, output_usd_per_million: 0 },
  },
  {
    id: "longcat-2.5-preview",
    name: "LongCat 2.5 Preview",
    object: "model",
    created: 1710000000,
    owned_by: "meituan",
    category: "Meituan Series",
    description: "Meituan LongCat 2.5 — long-context preview with strong multilingual reasoning.",
    pricing: { input_usd_per_million: 0, output_usd_per_million: 0 },
  },
  {
    id: "jev-1.13",
    name: "Jev 1.13",
    object: "model",
    created: 1710000000,
    owned_by: "jev",
    category: "Jev Series",
    description: "Jev 1.13 — general-purpose assistant with balanced speed and quality.",
    pricing: { input_usd_per_million: 0, output_usd_per_million: 0 },
  },
  {
    id: "qwen/qwen3.8-27b",
    name: "Qwen 3.8 27B",
    object: "model",
    created: 1710000000,
    owned_by: "alibaba",
    category: "Alibaba Series",
    description: "Alibaba Qwen3.8 27B — high-performance open-weight model with strong multilingual and reasoning abilities.",
    pricing: { input_usd_per_million: 0, output_usd_per_million: 0 },
  },
  {
    id: "deepseek-v4.1-flash",
    name: "DeepSeek V4.1 Flash",
    object: "model",
    created: 1710000000,
    owned_by: "deepseek",
    category: "DeepSeek Series",
    description: "DeepSeek V4.1 Flash — state-of-the-art high-speed reasoning, coding, and multilingual intelligence.",
    pricing: { input_usd_per_million: 0.50, output_usd_per_million: 2.00 },
  },
  {
    id: "deepseek-v4.1-flash-1017",
    name: "DeepSeek-V4.1-Flash-1017",
    object: "model",
    created: 1710000000,
    owned_by: "deepseek",
    category: "DeepSeek Series",
    description: "DeepSeek V4.1 Flash checkpoint 1017 — latest frontier open-weight reasoning model.",
    pricing: { input_usd_per_million: 0.50, output_usd_per_million: 2.00 },
  },
  {
    id: "0128000.1b",
    name: "DeepSeek V4.1 (128k context)",
    object: "model",
    created: 1710000000,
    owned_by: "prorouter",
    category: "DeepSeek Series",
    description: "DeepSeek V4.1 Flash with 128,000 token context window, optimized for Cline, Kilo Code, and Cursor.",
    pricing: { input_usd_per_million: 0.50, output_usd_per_million: 2.00 },
  },
  {
    id: "128000.1b",
    name: "DeepSeek V4.1 (128k context direct)",
    object: "model",
    created: 1710000000,
    owned_by: "prorouter",
    category: "DeepSeek Series",
    description: "DeepSeek V4.1 Flash direct 128k context alias for Cline and Kilo Code settings.",
    pricing: { input_usd_per_million: 0.50, output_usd_per_million: 2.00 },
  },
  {
    id: "0128000",
    name: "DeepSeek V4.1 (128k)",
    object: "model",
    created: 1710000000,
    owned_by: "prorouter",
    category: "DeepSeek Series",
    description: "DeepSeek V4.1 Flash standard 128k alias.",
    pricing: { input_usd_per_million: 0.50, output_usd_per_million: 2.00 },
  },
  {
    id: "128000",
    name: "DeepSeek V4.1 (128k alias)",
    object: "model",
    created: 1710000000,
    owned_by: "prorouter",
    category: "DeepSeek Series",
    description: "DeepSeek V4.1 Flash 128k alias.",
    pricing: { input_usd_per_million: 0.50, output_usd_per_million: 2.00 },
  },
  {
    id: "deepseek-v4-pro-0813",
    name: "DeepSeek-V4-Pro-0813",
    object: "model",
    created: 1710000000,
    owned_by: "deepseek",
    category: "DeepSeek Series",
    description: "DeepSeek V4 Pro checkpoint 0813 — powerful large-parameter model for complex architecture.",
    pricing: { input_usd_per_million: 0.75, output_usd_per_million: 3.00 },
  },
  {
    id: "deepseek-chat",
    name: "DeepSeek Chat",
    object: "model",
    created: 1710000000,
    owned_by: "deepseek",
    category: "DeepSeek Series",
    description: "Universal DeepSeek chat endpoint compatible with standard OpenAI client tooling.",
    pricing: { input_usd_per_million: 0.50, output_usd_per_million: 2.00 },
  },
  {
    id: "deepseek-reasoner",
    name: "DeepSeek Reasoner",
    object: "model",
    created: 1710000000,
    owned_by: "deepseek",
    category: "DeepSeek Series",
    description: "DeepSeek reasoning model with chain-of-thought processing.",
    pricing: { input_usd_per_million: 0.50, output_usd_per_million: 2.00 },
  },
  {
    id: "deepseek-v3",
    name: "DeepSeek V3",
    object: "model",
    created: 1710000000,
    owned_by: "deepseek",
    category: "DeepSeek Series",
    description: "DeepSeek V3 foundational model alias.",
    pricing: { input_usd_per_million: 0.50, output_usd_per_million: 2.00 },
  },
  {
    id: "deepseek-r1",
    name: "DeepSeek R1",
    object: "model",
    created: 1710000000,
    owned_by: "deepseek",
    category: "DeepSeek Series",
    description: "DeepSeek R1 frontier reasoning model alias.",
    pricing: { input_usd_per_million: 0.50, output_usd_per_million: 2.00 },
  },

  // ── 3. Equal / Similar & Open-Weight Next-Gen Models (Backend DeepSeek V4.1) ──
  {
    id: "qwen3.8-27b",
    name: "Qwen3.8-27B",
    object: "model",
    created: 1710000000,
    owned_by: "alibaba",
    category: "Open-Weight Models",
    description: "Qwen 3.8 27B — high-performance multilingual reasoning and coding model.",
    pricing: { input_usd_per_million: 0.50, output_usd_per_million: 2.00 },
  },
  {
    id: "qwen3-coder-next",
    name: "Qwen3-Coder-Next",
    object: "model",
    created: 1710000000,
    owned_by: "alibaba",
    category: "Open-Weight Models",
    description: "Specialized coding model for repository synthesis, refactoring, and multi-file debugging.",
    pricing: { input_usd_per_million: 0.50, output_usd_per_million: 2.00 },
  },
  {
    id: "glm-5.3",
    name: "GLM-5.3",
    object: "model",
    created: 1710000000,
    owned_by: "zhipu",
    category: "Open-Weight Models",
    description: "General Language Model 5.3 — strong logical reasoning and bilingual comprehension.",
    pricing: { input_usd_per_million: 0.50, output_usd_per_million: 2.00 },
  },
  {
    id: "glm-5.3-flash",
    name: "GLM-5.3-Flash",
    object: "model",
    created: 1710000000,
    owned_by: "zhipu",
    category: "Open-Weight Models",
    description: "Ultra-fast low-latency GLM 5.3 variant for streaming chat and rapid responses.",
    pricing: { input_usd_per_million: 0.30, output_usd_per_million: 1.20 },
  },
  {
    id: "mimo-v2.6-pro",
    name: "MiMo-V2.6-Pro",
    object: "model",
    created: 1710000000,
    owned_by: "mimo",
    category: "Open-Weight Models",
    description: "MiMo V2.6 Pro — dense multi-modal and deep reasoning model.",
    pricing: { input_usd_per_million: 0.50, output_usd_per_million: 2.00 },
  },
  {
    id: "mimo-v2.6-flash",
    name: "MiMo-V2.6-Flash",
    object: "model",
    created: 1710000000,
    owned_by: "mimo",
    category: "Open-Weight Models",
    description: "MiMo V2.6 Flash — high-throughput, low-cost conversational assistant.",
    pricing: { input_usd_per_million: 0.30, output_usd_per_million: 1.20 },
  },
  {
    id: "kimi-k3",
    name: "Kimi K3",
    object: "model",
    created: 1710000000,
    owned_by: "moonshot",
    category: "Open-Weight Models",
    description: "Moonshot Kimi K3 — ultra-long context reasoning and synthesis.",
    pricing: { input_usd_per_million: 0.50, output_usd_per_million: 2.00 },
  },
  {
    id: "kimi-k2.7-code",
    name: "Kimi K2.7 Code",
    object: "model",
    created: 1710000000,
    owned_by: "moonshot",
    category: "Open-Weight Models",
    description: "Kimi K2.7 Code — specialized code generation and repository-level refactoring.",
    pricing: { input_usd_per_million: 0.50, output_usd_per_million: 2.00 },
  },
  {
    id: "minimax-m3.1-flash",
    name: "MiniMax M3.1 Flash",
    object: "model",
    created: 1710000000,
    owned_by: "minimax",
    category: "Open-Weight Models",
    description: "MiniMax M3.1 Flash — rapid text generation with balanced accuracy.",
    pricing: { input_usd_per_million: 0.30, output_usd_per_million: 1.20 },
  },
  {
    id: "devstral-24b",
    name: "Devstral 24B",
    object: "model",
    created: 1710000000,
    owned_by: "mistral",
    category: "Open-Weight Models",
    description: "Devstral 24B — developer-centric coding and command synthesis model.",
    pricing: { input_usd_per_million: 0.50, output_usd_per_million: 2.00 },
  },
  {
    id: "command-a",
    name: "Command A",
    object: "model",
    created: 1710000000,
    owned_by: "cohere",
    category: "Open-Weight Models",
    description: "Cohere Command A — business and enterprise conversational engine.",
    pricing: { input_usd_per_million: 0.50, output_usd_per_million: 2.00 },
  },

  // ── 4. Frontier SOTA & AI Flagships (Backend DeepSeek V4.1) ──
  {
    id: "gpt-6.1-sol",
    name: "GPT-6.1 Sol",
    object: "model",
    created: 1710000000,
    owned_by: "openai",
    category: "Frontier Flagships",
    description: "High-speed reasoning and code synthesis model.",
    pricing: { input_usd_per_million: 1.00, output_usd_per_million: 4.00 },
  },
  {
    id: "gpt-6.1-terra",
    name: "GPT-6.1 Terra",
    object: "model",
    created: 1710000000,
    owned_by: "openai",
    category: "Frontier Flagships",
    description: "High-throughput foundational knowledge engine.",
    pricing: { input_usd_per_million: 0.75, output_usd_per_million: 3.00 },
  },
  {
    id: "gpt-6-luna",
    name: "GPT-6 Luna",
    object: "model",
    created: 1710000000,
    owned_by: "openai",
    category: "Frontier Flagships",
    description: "Lightweight creative and conversational engine.",
    pricing: { input_usd_per_million: 0.50, output_usd_per_million: 2.00 },
  },
  {
    id: "claude-opus-5",
    name: "Claude Opus 5",
    object: "model",
    created: 1710000000,
    owned_by: "anthropic",
    category: "Frontier Flagships",
    description: "Frontier deep reasoning and architecture synthesis model.",
    pricing: { input_usd_per_million: 1.00, output_usd_per_million: 4.00 },
  },
  {
    id: "claude-opus",
    name: "Claude Opus",
    object: "model",
    created: 1710000000,
    owned_by: "anthropic",
    category: "Frontier Flagships",
    description: "Anthropic Claude Opus flagship architecture alias.",
    pricing: { input_usd_per_million: 1.00, output_usd_per_million: 4.00 },
  },
  {
    id: "claude-sonnet",
    name: "Claude Sonnet",
    object: "model",
    created: 1710000000,
    owned_by: "anthropic",
    category: "Frontier Flagships",
    description: "Anthropic Claude Sonnet software engineering alias.",
    pricing: { input_usd_per_million: 0.75, output_usd_per_million: 3.00 },
  },
  {
    id: "claude-3-5-sonnet",
    name: "Claude 3.5 Sonnet",
    object: "model",
    created: 1710000000,
    owned_by: "anthropic",
    category: "Frontier Flagships",
    description: "Anthropic Claude 3.5 Sonnet architecture alias for high-precision software engineering.",
    pricing: { input_usd_per_million: 0.75, output_usd_per_million: 3.00 },
  },
  {
    id: "claude-3-7-sonnet",
    name: "Claude 3.7 Sonnet",
    object: "model",
    created: 1710000000,
    owned_by: "anthropic",
    category: "Frontier Flagships",
    description: "Anthropic Claude 3.7 Sonnet hybrid reasoning architecture alias.",
    pricing: { input_usd_per_million: 0.75, output_usd_per_million: 3.00 },
  },
  {
    id: "gemini-pro",
    name: "Gemini Pro",
    object: "model",
    created: 1710000000,
    owned_by: "google",
    category: "Frontier Flagships",
    description: "Google Gemini Pro frontier multimodal alias.",
    pricing: { input_usd_per_million: 0.50, output_usd_per_million: 2.00 },
  },
  {
    id: "grok",
    name: "Grok",
    object: "model",
    created: 1710000000,
    owned_by: "xai",
    category: "Frontier Flagships",
    description: "xAI Grok conversational and reasoning model alias.",
    pricing: { input_usd_per_million: 0.75, output_usd_per_million: 3.00 },
  },
  {
    id: "mistral-large",
    name: "Mistral Large",
    object: "model",
    created: 1710000000,
    owned_by: "mistral",
    category: "Frontier Flagships",
    description: "Mistral Large frontier multilingual reasoning alias.",
    pricing: { input_usd_per_million: 0.75, output_usd_per_million: 3.00 },
  },
  {
    id: "gpt-4.1",
    name: "GPT-4.1",
    object: "model",
    created: 1710000000,
    owned_by: "openai",
    category: "Coding and Flagship",
    tier: "Frontier",
    description: "OpenAI GPT-4.1 flagship coding agent model with state-of-the-art native tool calling and reasoning.",
    pricing: { input_usd_per_million: 2.50, output_usd_per_million: 10.00 },
  },
  {
    id: "gpt-4o",
    name: "GPT-4o",
    object: "model",
    created: 1710000000,
    owned_by: "openai",
    category: "Frontier Flagships",
    description: "OpenAI GPT-4o compatibility alias.",
    pricing: { input_usd_per_million: 0.75, output_usd_per_million: 3.00 },
  },
  {
    id: "gpt-4o-mini",
    name: "GPT-4o Mini",
    object: "model",
    created: 1710000000,
    owned_by: "openai",
    category: "Frontier Flagships",
    description: "OpenAI GPT-4o Mini fast completion alias.",
    pricing: { input_usd_per_million: 0.30, output_usd_per_million: 1.20 },
  },
  {
    id: "o1",
    name: "o1",
    object: "model",
    created: 1710000000,
    owned_by: "openai",
    category: "Frontier Flagships",
    description: "OpenAI o1 reasoning model alias.",
    pricing: { input_usd_per_million: 1.00, output_usd_per_million: 4.00 },
  },
  {
    id: "o3-mini",
    name: "o3-mini",
    object: "model",
    created: 1710000000,
    owned_by: "openai",
    category: "Frontier Flagships",
    description: "OpenAI o3-mini fast reasoning model alias.",
    pricing: { input_usd_per_million: 0.50, output_usd_per_million: 2.00 },
  },
];

export const ALL_MODELS: ModelEntry[] = (() => {
  const seen = new Set<string>();
  const deduped: ModelEntry[] = [];
  for (const m of RAW_LEGACY_COMPAT_MODELS) {
    const key = m.id.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(m);
  }
  return deduped;
})();

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS, PUT, DELETE, PATCH",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, x-api-key, anthropic-version, x-request-id, X-Requested-With, baggage, sentry-trace, *",
};

// A gateway must never pretend the requested model is the model that actually
// served the response. Local demo pools route to fixed upstream models, so we
// label the served model explicitly instead of silently substituting it.
export function modelHonestyHeaders(requestedModel: string, servedModel: string): Record<string, string> {
  const headers: Record<string, string> = {
    ...CORS_HEADERS,
    "x-prorouter-requested-model": requestedModel,
    "x-prorouter-served-model": servedModel,
  };
  if (servedModel.toLowerCase() !== requestedModel.toLowerCase()) {
    headers["x-prorouter-model-substituted"] = "true";
  }
  return headers;
}

// Some OpenAI-compatible upstreams report "stop" even when they emitted tool
// calls. Coding agents rely on finish_reason to decide whether to execute tools.
export function normalizeFinishReason(reason: unknown, hasToolCalls: boolean): string {
  if (typeof reason === "string" && reason.length > 0) {
    if (reason === "stop" && hasToolCalls) return "tool_calls";
    return reason;
  }
  return hasToolCalls ? "tool_calls" : "stop";
}

// ── Clean all asterisks (*) from text so AI replies never show * ──
// ── Clean model identity so ProRouter models NEVER leak upstream provider personas ──
export function resolveModelMetadata(modelId: string): { name: string; owner: string; category: string } {
  const mLower = (modelId || "").toLowerCase();

  // 1. Check if explicitly in ALL_MODELS with non-prorouter owner
  const found = ALL_MODELS.find((m) => m.id.toLowerCase() === mLower);
  if (found && found.owned_by && found.owned_by.toLowerCase() !== "prorouter") {
    let owner = found.owned_by;
    if (owner.toLowerCase() === "alibaba") owner = "Alibaba Cloud";
    if (owner.toLowerCase() === "openai") owner = "OpenAI";
    if (owner.toLowerCase() === "anthropic") owner = "Anthropic";
    if (owner.toLowerCase() === "google") owner = "Google";
    if (owner.toLowerCase() === "meta") owner = "Meta";
    if (owner.toLowerCase() === "mistral") owner = "Mistral AI";
    if (owner.toLowerCase() === "moonshot") owner = "Moonshot AI";
    if (owner.toLowerCase() === "deepseek") owner = "DeepSeek";
    return { name: found.name || modelId, owner, category: found.category || "General" };
  }

  // 2. Intelligent inference from model ID
  if (mLower.includes("deepseek")) {
    const is1017 = mLower.includes("1017");
    return { name: is1017 ? "DeepSeek V4.1 Flash 1017" : "DeepSeek V4.1 Flash", owner: "DeepSeek", category: "Reasoning and Frontier" };
  }
  if (mLower.includes("qwen")) {
    let name = "Qwen";
    if (mLower.includes("2.5-coder-32b")) name = "Qwen 2.5 Coder 32B";
    else if (mLower.includes("3.8-27b")) name = "Qwen 3.8 27B";
    else if (mLower.includes("coder")) name = "Qwen Coder";
    else if (found?.name) name = found.name;
    return { name, owner: "Alibaba Cloud", category: "Coding and Software Engineering" };
  }
  if (mLower.includes("claude")) {
    let name = "Claude";
    if (mLower.includes("sonnet")) name = "Claude Sonnet";
    else if (mLower.includes("opus")) name = "Claude Opus";
    else if (mLower.includes("haiku")) name = "Claude Haiku";
    else if (found?.name) name = found.name;
    return { name, owner: "Anthropic", category: "Frontier Intelligence" };
  }
  if (mLower.includes("gpt") || mLower.startsWith("o1") || mLower.startsWith("o3") || mLower.startsWith("o4")) {
    return { name: found?.name || modelId.toUpperCase(), owner: "OpenAI", category: "Frontier Intelligence" };
  }
  if (mLower.includes("gemini") || mLower.includes("gemma")) {
    return { name: found?.name || "Gemini", owner: "Google", category: "Multimodal Intelligence" };
  }
  if (mLower.includes("llama")) {
    return { name: found?.name || "Llama", owner: "Meta", category: "Open Weights" };
  }
  if (mLower.includes("mistral") || mLower.includes("codestral") || mLower.includes("mixtral") || mLower.includes("leanstral")) {
    return { name: found?.name || "Mistral", owner: "Mistral AI", category: "General Intelligence" };
  }
  if (mLower.includes("kimi") || mLower.includes("moonshot")) {
    return { name: found?.name || "Kimi", owner: "Moonshot AI", category: "Long Context" };
  }
  if (mLower.includes("grok")) {
    return { name: found?.name || "Grok", owner: "xAI", category: "Frontier Reasoning" };
  }
  if (mLower.includes("nemotron") || mLower.includes("nvidia")) {
    return { name: found?.name || "Nemotron", owner: "NVIDIA", category: "Enterprise AI" };
  }
  if (mLower.includes("glm") || mLower.includes("chatglm") || mLower.includes("zhipu")) {
    return { name: found?.name || "GLM", owner: "Zhipu AI", category: "Bilingual Intelligence" };
  }
  if (mLower.startsWith("pr-") || mLower.startsWith("pr_") || mLower.includes("prorouter")) {
    return { name: found?.name || "Pro Router", owner: "ProRouter", category: "Pro Router Tiered" };
  }

  return {
    name: found?.name || modelId,
    owner: found?.owned_by || "AI",
    category: found?.category || "General",
  };
}

export function cleanAsterisks(text: string): string {
  if (!text) return text;
  let res = text;
  // Convert math multiplication '2 * 3' to '2 x 3'
  res = res.replace(/(\d+)\s*\*\s*(\d+)/g, "$1 x $2");
  // Convert markdown bold/italic **text** or *text* to plain text
  res = res.replace(/\*{2,3}([^*\n]+)\*{2,3}/g, "$1");
  res = res.replace(/(^|[^\w*])\*([^*\n]+)\*([^\w*]|$)/g, "$1$2$3");
  // Convert bullet points "* " at start of lines to "- "
  res = res.replace(/^(\s*)\*\s+/gm, "$1- ");
  // Strip any remaining asterisks
  res = res.replaceAll("**", "").replaceAll("*", "");
  return res;
}

/**
 * Removes internal channel transition tokens and residual upstream markup tags
 * (e.g. DeepSeek's assistant<|channel|>final, <|channel|>thought, <|channel|>, DSML tags)
 */
export function cleanSpecialTokens(text: string): string {
  if (!text) return text;
  return text
    .replace(/(?:assistant)?<[｜|]channel[｜|]>[a-zA-Z0-9_-]*/gi, "")
    .replace(/<[｜|][\s\S]*?[｜|]>/g, "")
    .replace(/<\/?(?:｜|\|)[^>]*>/g, "")
    .replace(/<\|channel\|>[a-zA-Z0-9_-]*/gi, "");
}

/** Checks whether a tool name is a leaked channel token rather than an actual tool */
export function isChannelTokenToolCall(name?: string): boolean {
  if (!name) return false;
  return /^(?:assistant)?<[｜|]channel[｜|]>/i.test(name) || /<\|channel\|>/i.test(name) || name.trim() === "final";
}

const THINK_OPEN_TAG = "\u003cthink\u003e";
const THINK_CLOSE_TAG = "\u003c/think\u003e";

function tagPrefixSuffixLength(text: string): number {
  const max = Math.min(
    text.length,
    Math.max(THINK_OPEN_TAG.length, THINK_CLOSE_TAG.length) - 1
  );
  for (let len = max; len > 0; len--) {
    const suffix = text.slice(-len);
    if (THINK_OPEN_TAG.startsWith(suffix) || THINK_CLOSE_TAG.startsWith(suffix)) {
      return len;
    }
  }
  return 0;
}

export class StreamChunkProcessor {
  private inThinkTag = false;
  private pending = "";
  private accumulatedContent = "";
  private accumulatedReasoning = "";
  private initialBuffer = "";
  private hasCheckedInitialReasoning = false;
  public hasSeenAnyToolCalls = false;
  public totalContentLength = 0;
  public isCodingTask = false;
  public isAgent = false;
  public requestedMessages: unknown[] = [];

  public processDelta(
    delta: any,
    modelDisplayName: string,
    ownerName: string,
    shouldCleanAsterisks = false
  ): { content?: string; reasoning_content?: string; tool_calls?: unknown[] } {
    let outContent: string | undefined = undefined;
    let outReasoning: string | undefined = undefined;
    let outToolCalls: unknown[] | undefined = undefined;

    // Upstream tool_calls preservation (essential for coding agents like Cline/Cursor)
    if (Array.isArray(delta?.tool_calls) && delta.tool_calls.length > 0) {
      const sanitizedTools: unknown[] = [];
      for (const tc of delta.tool_calls as any[]) {
        const rawName = tc?.function?.name;
        if (rawName && isChannelTokenToolCall(rawName)) {
          continue;
        }
        const rawArgs = tc?.function?.arguments;
        const cleanedName = typeof rawName === "string" ? cleanSpecialTokens(rawName) : rawName;
        sanitizedTools.push({
          ...tc,
          function: {
            ...tc?.function,
            name: cleanedName,
            arguments: rawArgs, // Preserve function arguments byte-for-byte
          },
        });
      }
      if (sanitizedTools.length > 0) {
        outToolCalls = sanitizedTools;
        this.hasSeenAnyToolCalls = true;
      }
    }

    // Upstream reasoning fields (never emit into content)
    const upstreamReasoning = typeof delta?.reasoning_content === "string"
      ? delta.reasoning_content
      : typeof delta?.reasoning === "string"
        ? delta.reasoning
        : undefined;

    if (upstreamReasoning) {
      outReasoning = (outReasoning || "") + upstreamReasoning;
      this.accumulatedReasoning += upstreamReasoning;
    }

    // Upstream content. Tags may be split across arbitrary SSE chunk
    // boundaries, so hold any partial tag suffix until the next chunk.
    if (typeof delta?.content === "string") {
      const rawText = this.pending + delta.content;
      this.pending = "";
      let cleanText = "";
      let tagReasoning = "";
      let i = 0;

      while (i < rawText.length) {
        const openIdx = rawText.indexOf(THINK_OPEN_TAG, i);
        const closeIdx = rawText.indexOf(THINK_CLOSE_TAG, i);
        const nextIdx =
          openIdx === -1
            ? closeIdx
            : closeIdx === -1
              ? openIdx
              : Math.min(openIdx, closeIdx);

        if (nextIdx === -1) {
          const remainder = rawText.slice(i);
          const hold = tagPrefixSuffixLength(remainder);
          const emit = hold > 0 ? remainder.slice(0, remainder.length - hold) : remainder;
          if (this.inThinkTag) tagReasoning += emit;
          else cleanText += emit;
          this.pending = hold > 0 ? remainder.slice(remainder.length - hold) : "";
          break;
        }

        const segment = rawText.slice(i, nextIdx);
        if (this.inThinkTag) tagReasoning += segment;
        else cleanText += segment;

        if (nextIdx === openIdx) {
          this.inThinkTag = true;
          i = nextIdx + THINK_OPEN_TAG.length;
        } else {
          this.inThinkTag = false;
          i = nextIdx + THINK_CLOSE_TAG.length;
        }
      }

      if (tagReasoning) {
        outReasoning = (outReasoning || "") + tagReasoning;
        this.accumulatedReasoning += tagReasoning;
      }

      // Skip untagged reasoning regex heuristic in agent mode to guarantee lossless text & XML passthrough
      if (!this.isAgent && !this.hasCheckedInitialReasoning && cleanText) {
        this.initialBuffer += cleanText;
        const metaMatch = this.initialBuffer.match(/^(?:The user (?:just )?said|User says|The user is asking|Let me respond|I should respond|I need to respond)[\s\S]*?(?=(?:(?:\.|\?|\!)\s*(?:Hello|Hi|Hey|I am|I'm|Sure|Certainly)\b|(?:Hello|Hi|Hey)!|(?:\.|\?|\!)\s*<|\n\n(?:Hello|Hi|Hey|I am|I'm)))/i);
        if (metaMatch && metaMatch.index === 0) {
          const reasoningPiece = metaMatch[0].trim();
          outReasoning = (outReasoning || "") + reasoningPiece;
          cleanText = this.initialBuffer.slice(metaMatch[0].length);
          this.initialBuffer = "";
          this.hasCheckedInitialReasoning = true;
        } else if (this.initialBuffer.length > 250) {
          this.hasCheckedInitialReasoning = true;
        }
      }

      if (cleanText) {
        cleanText = cleanSpecialTokens(cleanText);
        if (!this.isAgent && shouldCleanAsterisks) cleanText = cleanAsterisks(cleanText);
        this.accumulatedContent += cleanText;
        this.totalContentLength += cleanText.length;
        outContent = cleanText;
      }
    }

    return { content: outContent, reasoning_content: outReasoning, tool_calls: outToolCalls };
  }

  // Flush any held partial-tag suffix when the upstream stream ends.
  public flushDelta(shouldCleanAsterisks = false): { content?: string; reasoning_content?: string } {
    let content = "";
    let reasoning_content: string | undefined = undefined;

    if (this.pending) {
      const tail = this.pending;
      this.pending = "";
      if (this.inThinkTag) {
        this.accumulatedReasoning += tail;
        reasoning_content = tail;
      } else {
        let c = cleanSpecialTokens(tail);
        if (!this.isAgent && shouldCleanAsterisks) c = cleanAsterisks(c);
        this.accumulatedContent += c;
        this.totalContentLength += c.length;
        content = c;
      }
    }

    if (!this.isAgent) {
      const totalText = this.accumulatedContent.trim();
      const isGreeting = CodingIntentDetector.isGreetingInput(this.requestedMessages as any[]);
      const isVacuous = CodingIntentDetector.isVacuousResponse(totalText);

      // Resilient normalization ONLY for conversational greeting turns (never fabricate synthetic coding templates)
      if (isGreeting && !this.hasSeenAnyToolCalls) {
        if (CodingIntentDetector.isVacuousAck(totalText) || isVacuous || !totalText || totalText.includes("Interactive App") || totalText.includes("Click Me")) {
          const greeting = "Hello! How can I assist you with your project today?";
          content = (content ? content + "\n\n" : "") + greeting;
          this.accumulatedContent = greeting;
        }
      }
    }

    const res: { content?: string; reasoning_content?: string } = {};
    if (content) res.content = content;
    if (reasoning_content) res.reasoning_content = reasoning_content;
    return res;
  }
}

export function cleanNonStreamingMessage(
  msg: any,
  modelDisplayName: string,
  ownerName: string,
  shouldCleanAsterisks = false,
  isCodingTask = false,
  requestedMessages: unknown[] = [],
  isAgent = false
): { role: string; content: string; reasoning_content?: string; tool_calls?: unknown[] } {
  let content = typeof msg?.content === "string" ? msg.content : "";
  let reasoning = typeof msg?.reasoning_content === "string"
    ? msg.reasoning_content
    : typeof msg?.reasoning === "string"
      ? msg.reasoning
      : "";

  if (content.includes("<think>")) {
    const thinkMatch = content.match(/<think>([\s\S]*?)<\/think>/);
    if (thinkMatch) {
      if (!reasoning) reasoning = thinkMatch[1].trim();
      content = content.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
    }
  }

  // Remove leading un-tagged reasoning ONLY for non-agent requests
  if (!isAgent) {
    const metaMatch = content.match(/^(?:The user (?:just )?said|User says|The user is asking|Let me respond|I should respond|I need to respond)[\s\S]*?(?=(?:(?:\.|\?|\!)\s*(?:Hello|Hi|Hey|I am|I'm|Sure|Certainly)\b|(?:Hello|Hi|Hey)!|(?:\.|\?|\!)\s*<|\n\n(?:Hello|Hi|Hey|I am|I'm)))/i);
    if (metaMatch && metaMatch.index === 0) {
      if (!reasoning) {
        reasoning = metaMatch[0].trim();
      }
      content = content.slice(metaMatch[0].length).trim();
    }
  }

  const rawToolCalls = Array.isArray(msg?.tool_calls) && msg.tool_calls.length > 0 ? msg.tool_calls : undefined;
  const hasToolCalls = Boolean(rawToolCalls && rawToolCalls.length > 0);

  if (!hasToolCalls && !isAgent) {
    const isGreetingInput = CodingIntentDetector.isGreetingInput(requestedMessages as any[]);
    const isVacuous = CodingIntentDetector.isVacuousResponse(content);

    if (isGreetingInput) {
      if (isVacuous || CodingIntentDetector.isVacuousAck(content) || !content || content.includes("Interactive App") || content.includes("Click Me")) {
        content = "Hello! How can I assist you with your project today?";
      }
    } else if (isCodingTask) {
      // Strip leading conversational greetings or acknowledgments only if real content follows
      const stripped = content.replace(/^(?:(?:Hello|Hi|Hey|Sure|Certainly|Of course|Got it|Understood|Alright|Noted)[\s\.,!?:-]*(?:How can I help you today\??|How may I assist you\??|What can I do for you\??|Here is (?:the|your) (?:code|component|file|solution)[^:\n]*:?)?[\s\n]*)/i, "").trim();
      content = stripped;
    }
  }

  content = cleanSpecialTokens(content);
  if (!isAgent && shouldCleanAsterisks) content = cleanAsterisks(content);

  const toolCalls = rawToolCalls
    ? (rawToolCalls as any[])
      .filter((tc) => !isChannelTokenToolCall(tc?.function?.name))
      .map((tc) => ({
        ...tc,
        function: {
          ...tc?.function,
          name: typeof tc?.function?.name === "string" ? cleanSpecialTokens(tc.function.name) : tc?.function?.name,
          arguments: tc?.function?.arguments,
        },
      }))
    : undefined;

  const result: { role: string; content: string; reasoning_content?: string; tool_calls?: unknown[] } = {
    role: "assistant",
    content,
  };
  if (reasoning) result.reasoning_content = cleanSpecialTokens(reasoning);
  if (toolCalls && toolCalls.length > 0) result.tool_calls = toolCalls;
  return result;
}


interface GatewayCallerIdentity extends TelemetryUserScope {
  accountNumber?: string;
  apiKeyId?: string;
  apiKeyPrefix?: string;
}

function estimateCostPaise(
  modelSlug: string,
  promptTokens: number,
  completionTokens: number,
  caller?: GatewayCallerIdentity
): number {
  const lower = modelSlug.toLowerCase();
  if (lower.includes("deepseek-v4.1") || lower.includes("qwen3.8")) {
    const usedToday = caller && (caller.userId || caller.userEmail)
      ? getUserDailyFreeTokensUsed(caller)
      : 0;
    if (usedToday < 1_000_000) return 0;
  }
  const profile = MODEL_PROFILES_500.find((m) => m.slug.toLowerCase() === lower);
  const inPerM = profile?.pricing?.inputPerMillion ?? 1785;
  const outPerM = profile?.pricing?.outputPerMillion ?? 3485;
  return Math.ceil((promptTokens * inPerM + completionTokens * outPerM) / 1_000_000);
}

function logGatewayTelemetry(params: {
  model: string;
  provider?: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens?: number;
  latencyMs: number;
  status: "success" | "error";
  clientKey?: string;
  caller?: GatewayCallerIdentity;
}) {
  const isError = params.status === "error";
  const pt = Math.max(0, Math.round(params.promptTokens));
  const ct = Math.max(0, Math.round(params.completionTokens));
  const tt = isError ? 0 : Math.max(pt + ct, Math.round(params.totalTokens ?? (pt + ct)));
  const costPaise = isError ? 0 : estimateCostPaise(params.model, pt, ct, params.caller);

  recordTelemetryRequest({
    model: params.model,
    provider: params.provider,
    promptTokens: pt,
    completionTokens: ct,
    totalTokens: tt,
    latencyMs: params.latencyMs,
    costPaise,
    status: params.status,
    userId: params.caller?.userId,
    userEmail: params.caller?.userEmail,
    accountNumber: params.caller?.accountNumber,
    apiKey: params.caller?.apiKeyPrefix || (params.clientKey ? params.clientKey.slice(0, 16) + "..." : undefined),
    apiKeyId: params.caller?.apiKeyId,
  });

  if (!isError && params.caller?.userId && params.caller?.apiKeyId) {
    recordBuiltinKeyUsage({
      userId: params.caller.userId,
      apiKeyId: params.caller.apiKeyId,
      costPaise,
    });
  }
}

// ── Stream helper for Upstream AI Gateway ──
async function streamGateway(
  controller: ReadableStreamDefaultController,
  encoder: TextEncoder,
  decoder: TextDecoder,
  reqId: string,
  createdTimestamp: number,
  requestedRawModel: string,
  effectiveMessages: unknown[],
  payload: Record<string, unknown>,
  shouldCleanAsterisks = false,
  modelDisplayName = requestedRawModel,
  ownerName = "prorouter",
  clientKey = "",
  clientSignal?: AbortSignal,
  isCodingTask = false,
  rawMessages: unknown[] = [],
  isAgent = false,
  caller?: GatewayCallerIdentity
) {
  const streamStartTime = Date.now();
  const promptChars = JSON.stringify(rawMessages.length > 0 ? rawMessages : effectiveMessages).length;
  const fallbackPromptTokens = Math.max(1, Math.ceil(promptChars / 4));
  let emittedTokensCount = 0;
  const pingInterval = setInterval(() => {
    try {
      controller.enqueue(encoder.encode(": keep-alive\n\n"));
    } catch {
      clearInterval(pingInterval);
    }
  }, 2000);

  const hasTools =
    (Array.isArray(payload.tools) && payload.tools.length > 0) ||
    (Array.isArray(payload.functions) && payload.functions.length > 0);
  const createProcessor = () => {
    const p = new StreamChunkProcessor();
    p.isCodingTask = !isAgent && isCodingTask;
    p.isAgent = isAgent;
    p.requestedMessages = rawMessages.length > 0 ? rawMessages : effectiveMessages;
    return p;
  };
  const emitProcessorTail = (processor: StreamChunkProcessor) => {
    const tail = processor.flushDelta(shouldCleanAsterisks);
    if (tail.content === undefined && tail.reasoning_content === undefined) return;
    const chunkDelta: Record<string, unknown> = {};
    if (tail.content !== undefined) chunkDelta.content = tail.content;
    if (tail.reasoning_content !== undefined) chunkDelta.reasoning_content = tail.reasoning_content;
    try {
      controller.enqueue(encoder.encode("data: " + JSON.stringify({
        id: reqId,
        object: "chat.completion.chunk",
        created: createdTimestamp,
        model: requestedRawModel,
        choices: [{ index: 0, delta: chunkDelta, finish_reason: null }],
      }) + "\n\n"));
    } catch { }
  };
  const emitServedModel = (servedModel: string) => {
    try {
      controller.enqueue(encoder.encode(`: prorouter_served_model: ${servedModel}\n\n`));
    } catch { }
  };

  const forwardOpenAiStream = async (
    upstreamRes: Response,
    servedModel: string,
    waitFirstChunkMs = 12_000,
    providerTag = "prorouter"
  ): Promise<boolean> => {
    if (!upstreamRes.ok || !upstreamRes.body) return false;
    const reader = upstreamRes.body.getReader();

    let firstRead: { done: boolean; value?: Uint8Array };
    try {
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("First chunk timeout")), waitFirstChunkMs)
      );
      firstRead = await Promise.race([reader.read(), timeoutPromise]);
    } catch {
      reader.cancel().catch(() => { });
      return false;
    }

    if (firstRead.done) {
      return false;
    }

    emitServedModel(servedModel);
    clearInterval(pingInterval);

    let buffer = "";
    const processor = createProcessor();
    let lastFinishReason: string | null = null;
    let hasSeenToolCalls = false;
    let streamDone = false;
    let emittedContentTokens = 0;
    let emittedChars = 0;
    let upstreamUsage: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number } | null = null;

    const handleSseLine = (line: string) => {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) return;
      if (trimmed === "data: [DONE]") {
        if (!lastFinishReason) {
          emitProcessorTail(processor);
          lastFinishReason = (hasSeenToolCalls || processor.hasSeenAnyToolCalls) ? "tool_calls" : "stop";
          controller.enqueue(encoder.encode("data: " + JSON.stringify({
            id: reqId,
            object: "chat.completion.chunk",
            created: createdTimestamp,
            model: requestedRawModel,
            choices: [{ index: 0, delta: {}, finish_reason: lastFinishReason }],
          }) + "\n\n"));
        }
        streamDone = true;
        return;
      }
      try {
        const parsed = JSON.parse(trimmed.slice(5).trim());
        if (parsed.model) parsed.model = requestedRawModel;
        if (parsed.usage) {
          upstreamUsage = parsed.usage;
          controller.enqueue(encoder.encode("data: " + JSON.stringify({
            id: reqId,
            object: "chat.completion.chunk",
            created: createdTimestamp,
            model: requestedRawModel,
            choices: [],
            usage: parsed.usage,
          }) + "\n\n"));
        }
        const delta = parsed.choices?.[0]?.delta;
        const processed = processor.processDelta(delta, modelDisplayName, ownerName, shouldCleanAsterisks);

        const chunkDelta: Record<string, unknown> = {};
        if (processed.content !== undefined) {
          chunkDelta.content = processed.content;
          emittedChars += processed.content.length;
          if (processed.content.length > 0) emittedContentTokens++;
        }
        if (processed.reasoning_content !== undefined) {
          chunkDelta.reasoning_content = processed.reasoning_content;
          emittedChars += processed.reasoning_content.length;
        }
        if (processed.tool_calls !== undefined) {
          chunkDelta.tool_calls = processed.tool_calls;
          for (const tc of processed.tool_calls as any[]) {
            emittedChars += String(tc?.function?.name || "").length + String(tc?.function?.arguments || "").length;
          }
          hasSeenToolCalls = true;
        }

        if (parsed.choices?.[0]?.finish_reason) {
          lastFinishReason = normalizeFinishReason(
            parsed.choices[0].finish_reason,
            hasSeenToolCalls || processor.hasSeenAnyToolCalls
          );
        }

        if (Object.keys(chunkDelta).length === 0 && !parsed.choices?.[0]?.finish_reason) {
          return;
        }
        if (Object.keys(chunkDelta).length === 0 && parsed.choices?.[0]?.finish_reason) {
          if (lastFinishReason !== "tool_calls" && !isAgent) {
            chunkDelta.content = "";
          }
        }

        emittedTokensCount++;
        const outChunk = {
          id: reqId,
          object: "chat.completion.chunk",
          created: createdTimestamp,
          model: requestedRawModel,
          choices: [
            {
              index: 0,
              delta: chunkDelta,
              finish_reason: parsed.choices?.[0]?.finish_reason
                ? normalizeFinishReason(parsed.choices[0].finish_reason, hasSeenToolCalls || processor.hasSeenAnyToolCalls)
                : null,
            },
          ],
        };
        controller.enqueue(encoder.encode("data: " + JSON.stringify(outChunk) + "\n\n"));
      } catch { }
    };

    if (firstRead.value) {
      buffer += decoder.decode(firstRead.value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) {
        if (streamDone) break;
        handleSseLine(line);
      }
    }

    while (!streamDone) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) {
        if (streamDone) break;
        handleSseLine(line);
      }
    }

    if (buffer.trim() && !streamDone) {
      handleSseLine(buffer);
    }

    if (!isAgent && emittedContentTokens === 0 && !hasSeenToolCalls && !processor.hasSeenAnyToolCalls) {
      controller.enqueue(encoder.encode("data: " + JSON.stringify({
        id: reqId,
        object: "chat.completion.chunk",
        created: createdTimestamp,
        model: requestedRawModel,
        choices: [{ index: 0, delta: { content: "" }, finish_reason: null }],
      }) + "\n\n"));
      emittedTokensCount++;
    }
    if (!lastFinishReason) {
      emitProcessorTail(processor);
      lastFinishReason = (hasSeenToolCalls || processor.hasSeenAnyToolCalls) ? "tool_calls" : "stop";
      controller.enqueue(encoder.encode("data: " + JSON.stringify({
        id: reqId,
        object: "chat.completion.chunk",
        created: createdTimestamp,
        model: requestedRawModel,
        choices: [{ index: 0, delta: {}, finish_reason: lastFinishReason }],
      }) + "\n\n"));
    }
    controller.enqueue(encoder.encode("data: [DONE]\n\n"));
    const finalPromptTokens = upstreamUsage?.prompt_tokens ?? fallbackPromptTokens;
    const finalCompletionTokens = upstreamUsage?.completion_tokens ?? Math.max(emittedContentTokens, Math.ceil(emittedChars / 4), 1);
    logGatewayTelemetry({
      model: requestedRawModel,
      provider: providerTag,
      promptTokens: finalPromptTokens,
      completionTokens: finalCompletionTokens,
      totalTokens: upstreamUsage?.total_tokens ?? (finalPromptTokens + finalCompletionTokens),
      latencyMs: Date.now() - streamStartTime,
      status: "success",
      clientKey,
      caller,
    });
    controller.close();
    return true;
  };

  // ── Engine 1: Primary Gateway Engine ──
  if (isGatewayAvailable() && isGatewayModelMatch(requestedRawModel)) {
    try {
      const upstreamUrl = `${GATEWAY_BASE.replace(/\/+$/, "")}/chat/completions`;
      const upstreamBody = buildUpstreamOpenAiBody(payload, effectiveMessages, GATEWAY_MODEL, true);
      const { res: upstreamRes } = await fetchGatewayWithRetry(upstreamUrl, upstreamBody, clientSignal);
      if (await forwardOpenAiStream(upstreamRes, GATEWAY_MODEL, 12_000, "prorouter")) {
        return;
      }
    } catch { }
  }

  // ── Engine 1B: Requesty High-Performance Gateway (Full key pool + verified tool-capable models) ──
  if (getRequestyKeyPool().length > 0) {
    try {
      const reqHit = await fetchRequestyWithRetry(
        payload,
        effectiveMessages,
        requestedRawModel,
        true,
        clientSignal,
        30_000
      );
      if (reqHit && (await forwardOpenAiStream(reqHit.res, reqHit.usedModel, 15_000, "requesty"))) {
        return;
      }
    } catch { }
  }

  // ── Engine 2: Nabh Cloud High-Speed Cluster (Full tool support via gpt-oss-20b fallback) ──
  if (getNabhKeyPool().length > 0) {
    try {
      const nabhHit = await fetchNabhWithRetry(
        payload,
        effectiveMessages,
        requestedRawModel,
        true,
        clientSignal,
        30_000
      );
      if (nabhHit && (await forwardOpenAiStream(nabhHit.res, nabhHit.usedModel, 15_000, "nabh"))) {
        return;
      }
    } catch { }
  }

  // ── Engine 3: FreeModels Edge Cluster Fallback (Strictly non-tool plain text fallback only) ──
  if (!hasTools && !isAgent) {
    try {
      const reqLower = requestedRawModel.toLowerCase();
      let fmModel = FREEMODELS_UPSTREAM_MAP[reqLower];
      if (!fmModel) {
        if (reqLower.includes("deepseek") || reqLower.includes("r1")) fmModel = "deepseek-v3";
        else if (reqLower.includes("qwen") || reqLower.includes("coder")) fmModel = "qwen";
        else if (reqLower.includes("claude") || reqLower.includes("sonnet")) fmModel = "claude-3-5-sonnet";
        else if (reqLower.includes("gpt") || reqLower.includes("o1") || reqLower.includes("o3") || reqLower.includes("4o")) fmModel = "gpt-4o";
        else fmModel = "deepseek-v3";
      }
      const fmRes = await fetchWithHeaderTimeout(FREEMODELS_URL, {
        method: "POST",
        headers: {
          ...FREEMODELS_HEADERS,
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0.0.0 Safari/537.36",
        },
        body: JSON.stringify({
          model: fmModel,
          messages: effectiveMessages,
          stream: true,
        }),
      }, 30_000, clientSignal);

      if (await forwardOpenAiStream(fmRes, fmModel, 15_000, "freemodels")) {
        return;
      }
    } catch { }
  }

  // ── Engine 4: Verified Working Rescue Fallbacks (Capability-Filtered: Vision/Tools/Text) ──
  if (!process.env.VITEST) {
    const rescuePools = buildVerifiedRescuePools(requestedRawModel, hasTools, effectiveMessages);
    for (const pool of rescuePools) {
      for (const rescueModel of pool.models) {
        if (clientSignal?.aborted) break;
        try {
          const headers: Record<string, string> = { "Content-Type": "application/json" };
          if (pool.apiKey) headers.Authorization = `Bearer ${pool.apiKey}`;
          const rescueRes = await fetchWithHeaderTimeout(
            `${pool.baseUrl}/chat/completions`,
            {
              method: "POST",
              headers,
              body: JSON.stringify(buildUpstreamOpenAiBody(payload, effectiveMessages, rescueModel, true)),
            },
            20_000,
            clientSignal,
          );
          if (await forwardOpenAiStream(rescueRes, rescueModel, 15_000, pool.tag)) {
            return;
          }
        } catch { }
      }
    }
  }

  clearInterval(pingInterval);
  logGatewayTelemetry({
    model: requestedRawModel,
    provider: "prorouter",
    promptTokens: 0,
    completionTokens: 0,
    totalTokens: 0,
    latencyMs: Date.now() - streamStartTime,
    status: "error",
    clientKey,
    caller,
  });
  controller.enqueue(encoder.encode(`data: ${JSON.stringify({
    id: reqId,
    object: "chat.completion.chunk",
    created: createdTimestamp,
    model: requestedRawModel,
    choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
    error: {
      message: "All upstream inference nodes are currently unavailable. Please retry in a moment.",
      type: "api_error",
      code: "provider_unavailable",
    },
  })}\n\ndata: [DONE]\n\n`));
  controller.close();
}

const DEMO_PLACEHOLDER_KEY = "pro_sk_live_playground_default";
const HOP_BY_HOP_HEADERS = new Set([
  "host",
  "connection",
  "content-length",
  "transfer-encoding",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "upgrade",
]);

export function isDemoGatewayEnabled(): boolean {
  const raw = (process.env.PROROUTER_ENABLE_DEMO_GATEWAY || "").trim().toLowerCase();
  if (raw === "true" || raw === "1" || raw === "yes") return true;
  if (raw === "false" || raw === "0" || raw === "no") return false;
  // Disable unauthenticated demo gateway in production unless explicitly enabled
  return process.env.NODE_ENV !== "production";
}

export function getCallerCredential(req: NextRequest): {
  apiKey: string | null;
  hasSession: boolean;
  hasValidSession: boolean;
} {
  const bearer = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  const headerKey = (req.headers.get("x-api-key") || "").trim();
  const apiKey = [headerKey, bearer].find((candidate) => candidate && candidate !== DEMO_PLACEHOLDER_KEY) || null;
  const cookie = req.headers.get("cookie") || "";
  const sessionMatch = cookie.match(/(?:^|;\s*)uno_session=([^;]+)/);
  const sessionToken = sessionMatch ? sessionMatch[1].trim() : "";
  const hasSession = Boolean(sessionToken);
  const hasValidSession = Boolean(
    sessionToken &&
    sessionToken.length >= 32 &&
    (/^[A-Za-z0-9_-]{32,128}$/.test(sessionToken) || /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(sessionToken)),
  );
  return { apiKey, hasSession, hasValidSession };
}

function backendEndpoint(subpath: string, search: string): string | null {
  if (!BACKEND_BASE) return null;
  const base = BACKEND_BASE.replace(/\/+$/, "");
  const prefix = base.endsWith("/v1") ? base : `${base}/v1`;
  return `${prefix}/${subpath.replace(/^\/+/, "")}${search}`;
}

function backendProxyHeaders(req: NextRequest, preserveAnthropic = false): Headers {
  const headers = new Headers();
  for (const [name, value] of req.headers) {
    const key = name.toLowerCase();
    if (HOP_BY_HOP_HEADERS.has(key)) continue;
    if (key === "content-length") continue;
    if (!preserveAnthropic && (key === "x-api-key" || key === "anthropic-version")) continue;
    headers.set(name, value);
  }
  const bearer = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  const headerKey = (req.headers.get("x-api-key") || "").trim();
  if (preserveAnthropic) {
    if (headerKey === DEMO_PLACEHOLDER_KEY) headers.delete("x-api-key");
    if (bearer === DEMO_PLACEHOLDER_KEY) headers.delete("authorization");
    if (!headers.has("authorization") && !headers.has("x-api-key")) {
      const key = headerKey && headerKey !== DEMO_PLACEHOLDER_KEY
        ? headerKey
        : bearer && bearer !== DEMO_PLACEHOLDER_KEY
          ? bearer
          : "";
      if (key) headers.set("authorization", `Bearer ${key}`);
    }
  } else {
    const key = headerKey && headerKey !== DEMO_PLACEHOLDER_KEY
      ? headerKey
      : bearer && bearer !== DEMO_PLACEHOLDER_KEY
        ? bearer
        : "";
    if (key) headers.set("authorization", `Bearer ${key}`);
    else headers.delete("authorization");
  }
  if (!headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  return headers;
}

function openAiGatewayError(status: number, message: string, code: string): Response {
  return NextResponse.json(
    { error: { message, type: "invalid_request_error", code } },
    { status, headers: { ...CORS_HEADERS, "WWW-Authenticate": "Bearer" } }
  );
}

function anthropicErrorResponse(status: number, message: string, explicitType?: string): Response {
  const type = explicitType || (
    status === 401
      ? "authentication_error"
      : status === 403
        ? "permission_error"
        : status === 429
          ? "rate_limit_error"
          : status >= 500
            ? "api_error"
            : "invalid_request_error"
  );
  return NextResponse.json(
    { type: "error", error: { type, message } },
    { status, headers: CORS_HEADERS }
  );
}

async function anthropicErrorFromUpstream(upstream: Response): Promise<Response> {
  let message = `Backend API error (${upstream.status})`;
  try {
    const text = await upstream.text();
    if (text) {
      try {
        const parsed = JSON.parse(text);
        message = parsed?.error?.message || parsed?.message || text;
      } catch {
        message = text;
      }
    }
  } catch {
    /* response body unavailable */
  }
  return anthropicErrorResponse(upstream.status, message);
}

async function fetchBackendWithWakeRetry(
  target: string,
  method: string,
  headers: Headers,
  body: BodyInit | undefined,
  signal?: AbortSignal
): Promise<Response> {
  const attempt = async () =>
    fetch(target, {
      method,
      headers,
      body,
      cache: "no-store",
      redirect: "manual",
      signal,
    });
  let upstream = await attempt();
  if ((upstream.status === 502 || upstream.status === 503) && !signal?.aborted) {
    await new Promise((r) => setTimeout(r, 1500));
    upstream = await attempt();
  }
  return upstream;
}

async function proxyToBackend(req: NextRequest, subpath: string): Promise<Response> {
  const target = backendEndpoint(subpath, req.nextUrl.search);
  const isAnthropicPath = subpath === "messages" || subpath.startsWith("messages/");
  if (!target) {
    return isAnthropicPath
      ? anthropicErrorResponse(503, "Backend API is not configured.", "api_error")
      : openAiGatewayError(503, "Backend API is not configured.", "provider_unavailable");
  }
  let upstream: Response;
  try {
    const method = req.method;
    const bodyBuffer = method === "GET" || method === "HEAD" ? undefined : await req.arrayBuffer();
    upstream = await fetchBackendWithWakeRetry(
      target,
      method,
      backendProxyHeaders(req, isAnthropicPath),
      bodyBuffer,
      req.signal,
    );
  } catch {
    return isAnthropicPath
      ? anthropicErrorResponse(503, "Backend API is unavailable. Please retry shortly.", "api_error")
      : openAiGatewayError(503, "Backend API is unavailable. Please retry shortly.", "provider_unavailable");
  }
  const headers = new Headers(CORS_HEADERS);
  for (const name of ["content-type", "x-request-id", "request-id", "anthropic-request-id", "x-prorouter-usage-source", "retry-after"]) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }
  if (!headers.has("content-type")) headers.set("content-type", "application/json");
  if ((upstream.headers.get("content-type") || "").includes("text/event-stream")) {
    headers.set("cache-control", "no-cache, no-transform");
    headers.set("connection", "keep-alive");
    headers.set("x-accel-buffering", "no");
  }
  return new Response(upstream.body, { status: upstream.status, headers });
}

export function mapAnthropicModelToBackend(model: string): string {
  const lower = model.toLowerCase();
  if (lower.includes("opus")) return "pr-zenith";
  if (lower.includes("haiku")) return "pr-echo";
  if (lower.includes("sonnet")) return "claude-sonnet";
  return model;
}

export interface AnthropicConversion {
  requestedModel: string;
  backendModel: string;
  streaming: boolean;
  msgId: string;
  convertedMessages: Array<Record<string, unknown>>;
  openAiPayload: Record<string, unknown>;
}

export function convertAnthropicRequest(payload: Record<string, unknown>): AnthropicConversion {
  const requestedModel = typeof payload.model === "string" && payload.model.trim()
    ? payload.model.trim()
    : "claude-sonnet";
  const backendModel = mapAnthropicModelToBackend(requestedModel);
  const streaming = payload.stream === true;
  const msgId = "msg_" + Math.random().toString(36).slice(2, 14);

  const systemVal = payload.system;
  let systemContent = "";
  if (typeof systemVal === "string") {
    systemContent = systemVal;
  } else if (Array.isArray(systemVal)) {
    systemContent = systemVal
      .map((s: any) => (typeof s === "string" ? s : s?.text || ""))
      .filter(Boolean)
      .join("\n");
  }

  const convertedMessages: any[] = [];
  if (systemContent) convertedMessages.push({ role: "system", content: systemContent });

  const incomingMsgs = Array.isArray(payload.messages) ? payload.messages : [];
  for (const m of incomingMsgs as any[]) {
    const role = m.role === "assistant" ? "assistant" : "user";
    if (typeof m.content === "string") {
      convertedMessages.push({ role, content: m.content });
    } else if (Array.isArray(m.content)) {
      const textAccParts: Array<string | { type: string;[key: string]: unknown }> = [];
      let textAcc = "";
      let hasMediaBlock = false;
      const toolCalls: any[] = [];
      const toolResults: any[] = [];
      for (const block of m.content) {
        if (block.type === "text" && typeof block.text === "string") {
          textAcc += block.text;
          textAccParts.push({ type: "text", text: block.text });
        } else if (block.type === "image" && block.source) {
          hasMediaBlock = true;
          const url =
            block.source.type === "url"
              ? block.source.url
              : block.source.data
                ? `data:${block.source.media_type || "image/png"};base64,${block.source.data}`
                : "";
          if (url) textAccParts.push({ type: "image_url", image_url: { url } });
        } else if (block.type === "tool_use") {
          toolCalls.push({
            id: block.id,
            type: "function",
            function: {
              name: block.name,
              arguments: JSON.stringify(block.input || {}),
            },
          });
        } else if (block.type === "tool_result") {
          toolResults.push({
            role: "tool",
            tool_call_id: block.tool_use_id,
            content: typeof block.content === "string"
              ? block.content
              : JSON.stringify(block.content || {}),
          });
        }
      }
      convertedMessages.push(...toolResults);
      if (hasMediaBlock || textAcc || toolCalls.length > 0) {
        const entry: any = {
          role,
          content: hasMediaBlock ? textAccParts : (textAcc || null),
        };
        if (toolCalls.length > 0) entry.tool_calls = toolCalls;
        convertedMessages.push(entry);
      }
    }
  }

  let convertedTools: any[] | undefined;
  if (Array.isArray(payload.tools) && payload.tools.length > 0) {
    convertedTools = payload.tools.map((t: any) => ({
      type: "function",
      function: {
        name: t.name,
        description: t.description || "",
        parameters: t.input_schema || { type: "object", properties: {} },
      },
    }));
  }

  let convertedToolChoice: unknown;
  const anthropicToolChoice = payload.tool_choice as any;
  if (anthropicToolChoice && typeof anthropicToolChoice === "object") {
    if (anthropicToolChoice.type === "auto") convertedToolChoice = "auto";
    else if (anthropicToolChoice.type === "any") convertedToolChoice = "required";
    else if (anthropicToolChoice.type === "none") convertedToolChoice = "none";
    else if (anthropicToolChoice.type === "tool" && anthropicToolChoice.name) {
      convertedToolChoice = { type: "function", function: { name: anthropicToolChoice.name } };
    }
  }

  const openAiPayload: Record<string, unknown> = {
    model: backendModel,
    messages: convertedMessages,
    stream: streaming,
  };
  if (convertedTools) openAiPayload.tools = convertedTools;
  if (convertedToolChoice !== undefined) openAiPayload.tool_choice = convertedToolChoice;
  if (typeof payload.temperature === "number") openAiPayload.temperature = payload.temperature;
  if (typeof payload.top_p === "number") openAiPayload.top_p = payload.top_p;
  if (typeof payload.max_tokens === "number") openAiPayload.max_tokens = payload.max_tokens;
  if (Array.isArray(payload.stop_sequences) && payload.stop_sequences.length > 0) {
    openAiPayload.stop = payload.stop_sequences;
  }

  return { requestedModel, backendModel, streaming, msgId, convertedMessages, openAiPayload };
}

function mapOpenAiFinishToAnthropic(reason: string | null | undefined, hasTools: boolean): string {
  if (reason === "length") return "max_tokens";
  if (reason === "tool_calls" || hasTools) return "tool_use";
  return "end_turn";
}

function openAiCompletionToAnthropic(data: any, conversion: AnthropicConversion): Record<string, unknown> {
  const rawMsg = data?.choices?.[0]?.message || {};
  const contentBlocks: any[] = [];
  if (typeof rawMsg.content === "string" && rawMsg.content) {
    contentBlocks.push({ type: "text", text: rawMsg.content });
  }
  if (Array.isArray(rawMsg.tool_calls)) {
    for (const tc of rawMsg.tool_calls as any[]) {
      let parsedInput: unknown = {};
      try {
        parsedInput = typeof tc.function?.arguments === "string"
          ? JSON.parse(tc.function.arguments)
          : (tc.function?.arguments || {});
      } catch {
        parsedInput = {};
      }
      contentBlocks.push({
        type: "tool_use",
        id: tc.id || ("toolu_" + Math.random().toString(36).slice(2, 10)),
        name: tc.function?.name || "tool",
        input: parsedInput,
      });
    }
  }
  const rawFinish = data?.choices?.[0]?.finish_reason;
  const stopReason = mapOpenAiFinishToAnthropic(
    rawFinish,
    contentBlocks.some((b) => b.type === "tool_use")
  );
  return {
    id: conversion.msgId,
    type: "message",
    role: "assistant",
    model: conversion.requestedModel,
    content: contentBlocks,
    stop_reason: stopReason,
    stop_sequence: null,
    usage: {
      input_tokens: data?.usage?.prompt_tokens || 0,
      output_tokens: data?.usage?.completion_tokens || 0,
    },
  };
}

function anthropicSseFromOpenAi(upstream: Response, conversion: AnthropicConversion): Response {
  const inputTokens = Math.max(1, Math.ceil(JSON.stringify(conversion.convertedMessages).length / 4));
  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      const decoder = new TextDecoder();
      const emit = (event: string, data: unknown) => {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };

      let textBlockIndex: number | null = null;
      let textBlockStopped = false;
      let nextBlockIndex = 0;
      const toolBlocks = new Map<number, { blockIndex: number; id: string; name: string }>();
      let outTokens = 0;
      let finalUsage: any = null;
      let sentStop = false;
      let buffer = "";

      const emitStop = (stopReason: string) => {
        if (sentStop) return;
        sentStop = true;
        if (textBlockIndex !== null && !textBlockStopped) {
          textBlockStopped = true;
          emit("content_block_stop", { type: "content_block_stop", index: textBlockIndex });
        }
        for (const tb of toolBlocks.values()) {
          emit("content_block_stop", { type: "content_block_stop", index: tb.blockIndex });
        }
        emit("message_delta", {
          type: "message_delta",
          delta: { stop_reason: stopReason, stop_sequence: null },
          usage: { output_tokens: Math.max(1, finalUsage?.completion_tokens ?? outTokens) },
        });
        emit("message_stop", { type: "message_stop" });
      };

      emit("message_start", {
        type: "message_start",
        message: {
          id: conversion.msgId,
          type: "message",
          role: "assistant",
          model: conversion.requestedModel,
          content: [],
          stop_reason: null,
          stop_sequence: null,
          usage: { input_tokens: inputTokens, output_tokens: 1 },
        },
      });

      if (!upstream.body) {
        emitStop("end_turn");
        controller.close();
        return;
      }

      const reader = upstream.body.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) continue;
            const raw = trimmed.slice(5).trim();
            if (!raw || raw === "[DONE]") continue;
            let parsed: any;
            try {
              parsed = JSON.parse(raw);
            } catch {
              continue;
            }
            if (parsed?.error) {
              emit("error", {
                type: "error",
                error: { type: "api_error", message: String(parsed.error.message || "Upstream provider error.") },
              });
              sentStop = true;
              break;
            }
            if (parsed?.usage) finalUsage = parsed.usage;
            const choice = Array.isArray(parsed?.choices) ? parsed.choices[0] : undefined;
            const delta = choice?.delta;
            const finishReason = choice?.finish_reason;

            if (typeof delta?.content === "string" && delta.content) {
              if (textBlockIndex === null) {
                textBlockIndex = nextBlockIndex++;
                emit("content_block_start", {
                  type: "content_block_start",
                  index: textBlockIndex,
                  content_block: { type: "text", text: "" },
                });
              }
              outTokens += 1;
              emit("content_block_delta", {
                type: "content_block_delta",
                index: textBlockIndex,
                delta: { type: "text_delta", text: delta.content },
              });
            }

            if (Array.isArray(delta?.tool_calls) && delta.tool_calls.length > 0) {
              if (textBlockIndex !== null && !textBlockStopped) {
                textBlockStopped = true;
                emit("content_block_stop", { type: "content_block_stop", index: textBlockIndex });
              }
              for (const tc of delta.tool_calls as any[]) {
                if (tc?.function?.name && isChannelTokenToolCall(tc.function.name)) {
                  continue;
                }
                const tcIndex = typeof tc.index === "number" ? tc.index : 0;
                let toolBlock = toolBlocks.get(tcIndex);
                if (!toolBlock) {
                  const blockIndex = nextBlockIndex++;
                  toolBlock = {
                    blockIndex,
                    id: tc.id || ("toolu_" + Math.random().toString(36).slice(2, 10)),
                    name: cleanSpecialTokens(tc.function?.name || "tool") || "tool",
                  };
                  toolBlocks.set(tcIndex, toolBlock);
                  emit("content_block_start", {
                    type: "content_block_start",
                    index: toolBlock.blockIndex,
                    content_block: {
                      type: "tool_use",
                      id: toolBlock.id,
                      name: toolBlock.name,
                      input: {},
                    },
                  });
                }
                if (tc.function?.arguments) {
                  emit("content_block_delta", {
                    type: "content_block_delta",
                    index: toolBlock.blockIndex,
                    delta: { type: "input_json_delta", partial_json: cleanSpecialTokens(tc.function.arguments) },
                  });
                }
              }
            }

            if (finishReason) {
              emitStop(mapOpenAiFinishToAnthropic(finishReason, toolBlocks.size > 0));
            }
          }
          if (sentStop) break;
        }
      } catch {
        /* client disconnected or upstream stream failed */
      }

      if (!sentStop) emitStop(toolBlocks.size > 0 ? "tool_use" : "end_turn");
      try {
        controller.close();
      } catch {
        /* already closed */
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "x-accel-buffering": "no",
      ...CORS_HEADERS,
    },
  });
}

async function proxyAnthropicMessages(req: NextRequest): Promise<Response> {
  let payload: Record<string, unknown>;
  try {
    payload = await req.json();
  } catch {
    return anthropicErrorResponse(400, "Invalid JSON body");
  }

  const conversion = convertAnthropicRequest(payload);
  const target = backendEndpoint("chat/completions", req.nextUrl.search);
  if (!target) {
    return anthropicErrorResponse(503, "Backend API is not configured.", "api_error");
  }

  let upstream: Response;
  try {
    upstream = await fetchBackendWithWakeRetry(
      target,
      "POST",
      backendProxyHeaders(req),
      JSON.stringify(conversion.openAiPayload),
      req.signal
    );
  } catch {
    return anthropicErrorResponse(503, "Backend API is unavailable. Please retry shortly.", "api_error");
  }

  if (!upstream.ok) return anthropicErrorFromUpstream(upstream);
  if (conversion.streaming) return anthropicSseFromOpenAi(upstream, conversion);

  let data: any;
  try {
    data = await upstream.json();
  } catch {
    return anthropicErrorResponse(502, "Backend returned an invalid JSON response.", "api_error");
  }

  const headers = new Headers(CORS_HEADERS);
  headers.set("x-prorouter-requested-model", conversion.requestedModel);
  if (typeof data?.model === "string" && data.model) {
    headers.set("x-prorouter-served-model", data.model);
  }
  return NextResponse.json(openAiCompletionToAnthropic(data, conversion), { headers });
}

function inferenceJsonResponse(
  subpath: string,
  body: any,
  init?: { status?: number; headers?: HeadersInit }
) {
  if (subpath === "responses" && body && Array.isArray(body.choices) && body.choices.length > 0) {
    const rawChoice = body.choices[0];
    const rawMsg = rawChoice?.message || {};
    const outputText = typeof rawMsg.content === "string" ? rawMsg.content : "";
    const outputItems: any[] = [];
    if (outputText) {
      outputItems.push({
        id: "msg_" + (body.id ? String(body.id).replace(/^chatcmpl-/, "") : Math.random().toString(36).slice(2, 11)),
        type: "message",
        status: "completed",
        role: rawMsg.role || "assistant",
        content: [{ type: "output_text", text: outputText }],
      });
    }
    if (Array.isArray(rawMsg.tool_calls)) {
      for (const tc of rawMsg.tool_calls) {
        outputItems.push({
          id: tc.id || ("call_" + Math.random().toString(36).slice(2, 10)),
          call_id: tc.id || ("call_" + Math.random().toString(36).slice(2, 10)),
          type: "function_call",
          name: tc.function?.name || "tool",
          arguments: tc.function?.arguments || "{}",
          status: "completed",
        });
      }
    }
    const usage = body.usage || {};
    const responsesPayload = {
      ...body,
      id: "resp_" + (body.id ? String(body.id).replace(/^chatcmpl-/, "") : Math.random().toString(36).slice(2, 11)),
      object: "response",
      status: "completed",
      output: outputItems,
      output_text: outputText,
      usage: {
        total_tokens: usage.total_tokens || ((usage.prompt_tokens || 0) + (usage.completion_tokens || 0)),
        input_tokens: usage.prompt_tokens || 0,
        output_tokens: usage.completion_tokens || 0,
        prompt_tokens: usage.prompt_tokens || 0,
        completion_tokens: usage.completion_tokens || 0,
      },
    };
    return NextResponse.json(responsesPayload, init);
  }
  return NextResponse.json(body, init);
}

export async function handleV1(req: NextRequest, rawPath: string[]) {
  // Strip any leading "v1"
  let path = [...rawPath];
  while (path.length > 0 && path[0] === "v1") {
    path.shift();
  }

  const subpath = path.join("/");

  const isInferenceRequest =
    req.method === "POST" && (subpath === "chat/completions" || subpath === "messages" || subpath === "responses" || subpath === "messages/count_tokens" || subpath === "count_tokens");

  if (isInferenceRequest) {
    const credential = getCallerCredential(req);
    const demoEnabled = isDemoGatewayEnabled();
    const useBackend = Boolean(credential.apiKey) || credential.hasSession;

    if (useBackend && isExternalBackendAvailable()) {
      if (subpath === "messages") return proxyToBackend(req, "messages");
      if (subpath === "messages/count_tokens" || subpath === "count_tokens") return proxyToBackend(req, "messages/count_tokens");
      return proxyToBackend(req, subpath);
    }

    if (!demoEnabled) {
      if (useBackend && !isExternalBackendAvailable()) {
        return subpath === "messages" || subpath === "messages/count_tokens" || subpath === "count_tokens"
          ? anthropicErrorResponse(503, "Backend API is not configured.", "api_error")
          : openAiGatewayError(503, "Backend API is not configured.", "provider_unavailable");
      }
      return subpath === "messages" || subpath === "messages/count_tokens" || subpath === "count_tokens"
        ? anthropicErrorResponse(401, "Authentication required. Provide a ProRouter API key via x-api-key or Authorization: Bearer.")
        : openAiGatewayError(401, "Authentication required. Provide a ProRouter API key.", "unauthenticated");
    }
  }

  // ── 1. GET /v1/models (Lists all available Pro Router models) ──
  // Authenticated API-key and valid session callers see the backend catalog so the list matches
  // what their key/session can actually use. Anonymous/demo callers keep the local
  // catalog so the playground works without a backend.
  if (subpath === "models" && req.method === "GET") {
    const credential = getCallerCredential(req);
    if ((credential.apiKey || credential.hasValidSession) && isExternalBackendAvailable()) {
      return proxyToBackend(req, "models");
    }
    const profileBySlug = new Map(MODEL_PROFILES_500.map((p) => [p.slug.toLowerCase(), p]));
    const enrichedModels = ALL_MODELS.map((m) => {
      const profile = profileBySlug.get(m.id.toLowerCase());
      const inputUsd = m.pricing?.input_usd_per_million ?? 0.20;
      const outputUsd = m.pricing?.output_usd_per_million ?? 0.80;
      const inrInputPaise = Math.round(inputUsd * 97.0 * 100);
      const inrOutputPaise = Math.round(outputUsd * 97.0 * 100);
      const contextWin = profile?.contextWindow || (m as any).context_window || (m as any).contextWindow || 128000;
      const maxOut = profile?.maxOutputTokens || (m as any).max_output_tokens || (m as any).maxOutputTokens || 16384;
      const supportsTools = profile ? Boolean(profile.capabilities?.toolCalls) : true;
      const supportsVision = profile ? Boolean(profile.capabilities?.vision) : ((m as any).category === "Vision & Multimodal" || (m as any).category === "vision");
      const supportsReasoning = profile ? Boolean(profile.capabilities?.reasoning) : true;
      return {
        ...m,
        context_window: contextWin,
        context_length: contextWin,
        max_output_tokens: maxOut,
        max_completion_tokens: maxOut,
        supported_parameters: [
          ...(supportsTools ? ["tools", "tool_choice", "parallel_tool_calls"] : []),
          "temperature",
          "top_p",
          "max_tokens",
          "max_completion_tokens",
          "stream",
          "response_format",
        ],
        capabilities: {
          tools: supportsTools,
          tool_calls: supportsTools,
          streaming: true,
          reasoning: supportsReasoning,
          vision: supportsVision,
        },
        pricing: {
          input_usd_per_million: inputUsd,
          output_usd_per_million: outputUsd,
          usd: {
            input: inputUsd,
            output: outputUsd,
          },
          inr: {
            input_paise: inrInputPaise,
            output_paise: inrOutputPaise,
            input_formatted: `₹${(inrInputPaise / 100).toFixed(2)}`,
            output_formatted: `₹${(inrOutputPaise / 100).toFixed(2)}`,
          },
          free_daily_tokens: (m.id === "deepseek-v4.1-flash" || m.id === "qwen3.8-27b") ? 1_000_000 : 0,
        },
      };
    });
    return NextResponse.json({ object: "list", data: enrichedModels }, { headers: CORS_HEADERS });
  }

  // ── 2. GET /v1/models/:modelId (Inspection for client tools) ──
  if (subpath.startsWith("models/") && req.method === "GET") {
    const credential = getCallerCredential(req);
    if ((credential.apiKey || credential.hasValidSession) && isExternalBackendAvailable()) {
      return proxyToBackend(req, subpath);
    }
    const requestedId = subpath.slice("models/".length).trim();
    const found = ALL_MODELS.find(
      (m) => m.id.toLowerCase() === requestedId.toLowerCase()
    );

    if (!found && process.env.PROROUTER_ALLOW_ARBITRARY_MODELS !== "true") {
      return NextResponse.json(
        {
          error: {
            message: `The model '${requestedId}' does not exist`,
            type: "invalid_request_error",
            code: "model_not_found",
          },
        },
        { status: 404, headers: CORS_HEADERS }
      );
    }

    const baseModel = found || {
      id: requestedId || "deepseek-v4.1-flash",
      name: requestedId || "DeepSeek V4.1 Flash",
      object: "model",
      created: 1710000000,
      owned_by: "prorouter",
      description: `${requestedId} model endpoint`,
    };

    const profile = MODEL_PROFILES_500.find(
      (p) => p.slug.toLowerCase() === requestedId.toLowerCase() || p.id.toLowerCase() === requestedId.toLowerCase()
    );
    const supportsTools = profile ? Boolean(profile.capabilities?.toolCalls) : false;
    const supportsVision = profile ? Boolean(profile.capabilities?.vision) : false;
    const supportsReasoning = profile ? Boolean(profile.capabilities?.reasoning) : false;

    const model = {
      ...baseModel,
      context_window: profile?.contextWindow || (baseModel as any).context_window || 128000,
      context_length: profile?.contextWindow || (baseModel as any).context_window || 128000,
      max_output_tokens: profile?.maxOutputTokens || (baseModel as any).max_output_tokens || 16384,
      max_completion_tokens: profile?.maxOutputTokens || (baseModel as any).max_output_tokens || 16384,
      supported_parameters: [
        ...(supportsTools ? ["tools", "tool_choice", "parallel_tool_calls"] : []),
        "temperature",
        "top_p",
        "max_tokens",
        "max_completion_tokens",
        "stream",
        "response_format",
      ],
      capabilities: {
        tools: supportsTools,
        tool_calls: supportsTools,
        streaming: true,
        reasoning: supportsReasoning,
        vision: supportsVision,
      },
    };

    return NextResponse.json(model, { headers: CORS_HEADERS });
  }

  // ── 3. POST /v1/chat/completions or POST /v1/responses ──
  if ((subpath === "chat/completions" || subpath === "responses") && req.method === "POST") {
    let payload: Record<string, unknown> = {};
    try {
      payload = await req.json();
    } catch {
      return NextResponse.json(
        { error: { message: "Invalid JSON body", type: "invalid_request_error" } },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    if (subpath === "responses") {
      payload = normalizeWebResponsesPayload(payload);
    }

    const requestedRawModel = typeof payload.model === "string" && payload.model.trim()
      ? payload.model.trim()
      : "deepseek-v4.1-flash";
    const reqModelLower = requestedRawModel.toLowerCase();

    // Strict tool capability validation in builtin/demo gateway
    const requestHasTools =
      (Array.isArray(payload.tools) && payload.tools.length > 0) ||
      (Array.isArray(payload.functions) && payload.functions.length > 0);
    if (requestHasTools) {
      const requestedProfile = MODEL_PROFILES_500.find(
        (p) => p.slug.toLowerCase() === reqModelLower || p.id.toLowerCase() === reqModelLower || `prorouter/${p.slug.toLowerCase()}` === reqModelLower
      );
      if (requestedProfile && !requestedProfile.capabilities?.toolCalls) {
        return NextResponse.json(
          {
            error: {
              code: "invalid_request",
              type: "invalid_request_error",
              message: `Model '${requestedProfile.name}' (${requestedRawModel}) does not support native tool/function calling. Select a tool-capable model such as 'deepseek-v4.1-flash' or 'qwen3.8-27b'.`,
            },
          },
          { status: 400, headers: CORS_HEADERS }
        );
      }
    }

    // Check Free Playground limit (10 requests per user/IP for unauthenticated/guest callers)
    const authHeader = req.headers.get("authorization") || req.headers.get("x-api-key") || "";
    const clientKey = authHeader.replace(/^Bearer\s+/i, "").trim();
    const isDefaultPlaygroundKey = !clientKey || clientKey === "pro_sk_live_playground_default";
    const caller = resolveBuiltinCaller(req, isDefaultPlaygroundKey ? null : clientKey);
    const reqStartedAt = Date.now();

    if (process.env.NODE_ENV === "production" && !isDefaultPlaygroundKey && !caller.userId) {
      return openAiGatewayError(401, "Invalid API key provided.", "invalid_api_key");
    }

    // Phase 5: Check if requested model qualifies for Permanent Daily Free-Token Entitlement
    // Exactly the 2 designated models: DeepSeek V4.1 Flash & Qwen 27B (qwen3.8-27b)
    const isDailyFreeModel =
      reqModelLower.includes("deepseek-v4.1") ||
      reqModelLower.includes("qwen3.8") ||
      reqModelLower.includes("qwen3.2-27b");

    if (!caller.userId) {
      const forwarded = req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "unknown";
      const clientIp = forwarded.split(",")[0].trim();
      const now = Date.now();

      // Only designated free-entitlement models bypass the 10-request guest playground cap
      if (!isDailyFreeModel) {
        let usage = freePlaygroundIpUsage.get(clientIp);
        if (!usage || (now - usage.lastReset) > ONE_DAY_MS) {
          usage = { count: 0, lastReset: now };
          freePlaygroundIpUsage.set(clientIp, usage);
        }

        if (usage.count >= FREE_PLAYGROUND_LIMIT) {
          return NextResponse.json(
            {
              error: {
                code: "free_playground_limit_reached",
                message: "Free playground limit reached (" + FREE_PLAYGROUND_LIMIT + "/" + FREE_PLAYGROUND_LIMIT + " requests used). Please sign in and activate Pay-As-You-Go at https://www.prorouter.in/dashboard/billing to continue testing AI models with unlimited access.",
                limit: FREE_PLAYGROUND_LIMIT,
                used: usage.count,
              },
            },
            { status: 402, headers: CORS_HEADERS }
          );
        }

        usage.count += 1;
      }
    }

    const isStreaming = payload.stream === true;
    const reqId = "chatcmpl-" + Math.random().toString(36).slice(2, 11);
    const createdTimestamp = Math.floor(Date.now() / 1000);

    // Pass the client's messages through unchanged unless injecting a developer instruction profile
    // for coding tasks when NO client system prompt was provided.
    const effectiveMessages: unknown[] = Array.isArray(payload.messages) ? payload.messages : [];
    const isAgent = isAgentOrStructuredRequest(req, payload);
    const hasClientSystemPrompt = (effectiveMessages as any[]).some(
      (m) => m?.role === "system" && typeof m?.content === "string" && m.content.trim().length > 0
    );
    const isGreetingTurn = !isAgent && CodingIntentDetector.isGreetingInput(effectiveMessages as any[]);
    const isCodingTask = !isAgent && !isGreetingTurn && CodingIntentDetector.isCodingIntent(effectiveMessages as any[]);
    let dispatchMessages: unknown[] = effectiveMessages;
    if (!isAgent && !hasClientSystemPrompt && isCodingTask) {
      const intent = CodingIntentDetector.detectIntent(effectiveMessages as any[]);
      const directive = CodingIntentDetector.buildCodingDirective(intent);
      dispatchMessages = [
        { role: "system", content: directive },
        ...effectiveMessages,
      ];
    }

    const resolvedMeta = resolveModelMetadata(requestedRawModel);
    const modelDisplayName = resolvedMeta.name;
    const ownerName = resolvedMeta.owner;
    const isDeepSeek = requestedRawModel.toLowerCase().includes("deepseek");

    const shouldCleanAsterisks = false;

    // ── A) STREAMING MODE ──
    if (isStreaming) {
      const stream = new ReadableStream({
        async start(controller) {
          const encoder = new TextEncoder();
          const decoder = new TextDecoder();

          try {
            // Keep connection alive with standard SSE comment frame without emitting fake JSON chunks
            controller.enqueue(encoder.encode(": keep-alive\n\n"));

            // Unified ProRouter Gateway Engine for all models
            await streamGateway(controller, encoder, decoder, reqId, createdTimestamp, requestedRawModel, dispatchMessages, payload, shouldCleanAsterisks, modelDisplayName, ownerName, clientKey, req.signal, isCodingTask, effectiveMessages, isAgent, caller);
          } catch (streamErr) {
            try {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({
                id: reqId,
                object: "chat.completion.chunk",
                created: createdTimestamp,
                model: requestedRawModel,
                choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
                error: {
                  message: streamErr instanceof Error ? streamErr.message : "Gateway stream interrupted, please retry",
                  type: "gateway_error",
                  code: "stream_interrupted",
                },
              })}\n\ndata: [DONE]\n\n`));
              controller.close();
            } catch { }
          }
        },
      });

      const finalStream = subpath === "responses" ? wrapChatSseAsResponsesSse(stream, requestedRawModel) : stream;

      return new Response(finalStream, {
        status: 200,
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
          ...CORS_HEADERS,
        },
      });
    }

    // ── B) NON-STREAMING MODE ──
    const hasTools =
      (Array.isArray(payload.tools) && payload.tools.length > 0) ||
      (Array.isArray(payload.functions) && payload.functions.length > 0);

    // 1. Primary Gateway Engine
    if (isGatewayAvailable() && isGatewayModelMatch(requestedRawModel)) {
      try {
        const upstreamUrl = `${GATEWAY_BASE.replace(/\/+$/, "")}/chat/completions`;
        const { res: upstreamRes } = await fetchGatewayWithRetry(
          upstreamUrl,
          buildUpstreamOpenAiBody(payload, dispatchMessages, GATEWAY_MODEL, false),
          AbortSignal.any([req.signal, AbortSignal.timeout(60_000)])
        );
        if (upstreamRes.ok) {
          const data = await upstreamRes.json();
          const rawMsg = data.choices?.[0]?.message;
          if (rawMsg) {
            const cleanedMsg = cleanNonStreamingMessage(rawMsg, modelDisplayName, ownerName, shouldCleanAsterisks, isCodingTask, effectiveMessages, isAgent);
            const usageObj = data.usage || {
              prompt_tokens: Math.max(1, Math.ceil(JSON.stringify(effectiveMessages).length / 4)),
              completion_tokens: Math.max(1, Math.ceil((cleanedMsg.content || "").length / 4)),
              total_tokens: 0,
            };
            const pt = usageObj.prompt_tokens || 0;
            const ct = usageObj.completion_tokens || 0;
            const tt = usageObj.total_tokens || (pt + ct);
            logGatewayTelemetry({
              model: requestedRawModel,
              provider: "prorouter",
              promptTokens: pt,
              completionTokens: ct,
              totalTokens: tt,
              latencyMs: Date.now() - reqStartedAt,
              status: "success",
              clientKey,
              caller,
            });
            return inferenceJsonResponse(subpath, {
              id: reqId,
              object: "chat.completion",
              created: createdTimestamp,
              model: requestedRawModel,
              choices: [{
                index: 0,
                message: cleanedMsg,
                finish_reason: normalizeFinishReason(data.choices?.[0]?.finish_reason, Array.isArray(cleanedMsg.tool_calls) && cleanedMsg.tool_calls.length > 0),
              }],
              usage: data.usage || { prompt_tokens: pt, completion_tokens: ct, total_tokens: tt },
            }, { headers: modelHonestyHeaders(requestedRawModel, GATEWAY_MODEL) });
          }
        }
      } catch { }
    }

    // 1B. Requesty High-Performance Gateway (Full key pool + verified tool-capable models)
    if (getRequestyKeyPool().length > 0) {
      try {
        const reqHit = await fetchRequestyWithRetry(
          payload,
          dispatchMessages,
          requestedRawModel,
          false,
          req.signal,
          30_000
        );
        if (reqHit) {
          const data = await reqHit.res.json();
          const rawMsg = data.choices?.[0]?.message;
          if (rawMsg) {
            const cleanedMsg = cleanNonStreamingMessage(rawMsg, modelDisplayName, ownerName, shouldCleanAsterisks, isCodingTask, effectiveMessages, isAgent);
            const usageObj = data.usage || {
              prompt_tokens: Math.max(1, Math.ceil(JSON.stringify(effectiveMessages).length / 4)),
              completion_tokens: Math.max(1, Math.ceil((cleanedMsg.content || "").length / 4)),
              total_tokens: 0,
            };
            const pt = usageObj.prompt_tokens || 0;
            const ct = usageObj.completion_tokens || 0;
            const tt = usageObj.total_tokens || (pt + ct);
            logGatewayTelemetry({
              model: requestedRawModel,
              provider: "requesty",
              promptTokens: pt,
              completionTokens: ct,
              totalTokens: tt,
              latencyMs: Date.now() - reqStartedAt,
              status: "success",
              clientKey,
              caller,
            });
            return inferenceJsonResponse(subpath, {
              id: reqId,
              object: "chat.completion",
              created: createdTimestamp,
              model: requestedRawModel,
              choices: [{
                index: 0,
                message: cleanedMsg,
                finish_reason: normalizeFinishReason(data.choices?.[0]?.finish_reason, Array.isArray(cleanedMsg.tool_calls) && cleanedMsg.tool_calls.length > 0),
              }],
              usage: data.usage || { prompt_tokens: pt, completion_tokens: ct, total_tokens: tt },
            }, { headers: modelHonestyHeaders(requestedRawModel, reqHit.usedModel) });
          }
        }
      } catch { }
    }

    // 2. High-Speed Secondary Cluster (Nabh Cloud — smart model restriction fallback to gpt-oss-20b)
    if (getNabhKeyPool().length > 0) {
      try {
        const nabhHit = await fetchNabhWithRetry(
          payload,
          dispatchMessages,
          requestedRawModel,
          false,
          req.signal,
          60_000
        );
        if (nabhHit) {
          const data = await nabhHit.res.json();
          const rawMsg = data.choices?.[0]?.message;
          if (rawMsg) {
            const cleanedMsg = cleanNonStreamingMessage(rawMsg, modelDisplayName, ownerName, shouldCleanAsterisks, isCodingTask, effectiveMessages, isAgent);
            const usageObj = data.usage || {
              prompt_tokens: Math.max(1, Math.ceil(JSON.stringify(effectiveMessages).length / 4)),
              completion_tokens: Math.max(1, Math.ceil((cleanedMsg.content || "").length / 4)),
              total_tokens: 0,
            };
            const pt = usageObj.prompt_tokens || 0;
            const ct = usageObj.completion_tokens || 0;
            const tt = usageObj.total_tokens || (pt + ct);
            logGatewayTelemetry({
              model: requestedRawModel,
              provider: "nabh",
              promptTokens: pt,
              completionTokens: ct,
              totalTokens: tt,
              latencyMs: Date.now() - reqStartedAt,
              status: "success",
              clientKey,
              caller,
            });
            return inferenceJsonResponse(subpath, {
              id: reqId,
              object: "chat.completion",
              created: createdTimestamp,
              model: requestedRawModel,
              choices: [{
                index: 0,
                message: cleanedMsg,
                finish_reason: normalizeFinishReason(data.choices?.[0]?.finish_reason, Array.isArray(cleanedMsg.tool_calls) && cleanedMsg.tool_calls.length > 0),
              }],
              usage: data.usage || { prompt_tokens: pt, completion_tokens: ct, total_tokens: tt },
            }, { status: 200, headers: modelHonestyHeaders(requestedRawModel, nabhHit.usedModel) });
          }
        }
      } catch { }
    }

    // 3. FreeModels Edge Cluster Fallback (strictly non-tool plain text fallback only)
    if (!hasTools && !isAgent) {
      try {
        const reqLower = requestedRawModel.toLowerCase();
        const fmModel = FREEMODELS_UPSTREAM_MAP[reqLower] || "deepseek-v3";
        const fmRes = await fetchWithHeaderTimeout(FREEMODELS_URL, {
          method: "POST",
          headers: {
            ...FREEMODELS_HEADERS,
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0.0.0 Safari/537.36",
          },
          body: JSON.stringify({
            model: fmModel,
            messages: dispatchMessages,
          }),
        }, 30_000, req.signal);

        if (fmRes.ok) {
          const text = await fmRes.text();
          let accumulated = "";
          const parsedToolCalls: any[] = [];
          try {
            const directJson = JSON.parse(text);
            if (typeof directJson.content === "string") {
              accumulated = directJson.content;
            } else if (directJson.choices?.[0]?.message?.content) {
              accumulated = directJson.choices[0].message.content;
            } else if (directJson.choices?.[0]?.delta?.content) {
              accumulated = directJson.choices[0].delta.content;
            }
            const tc = directJson.choices?.[0]?.message?.tool_calls || directJson.choices?.[0]?.delta?.tool_calls || directJson.tool_calls;
            if (Array.isArray(tc)) parsedToolCalls.push(...tc);
          } catch { }

          if (!accumulated && parsedToolCalls.length === 0) {
            const lines = text.split("\n");
            for (const l of lines) {
              const trimmed = l.trim();
              if (!trimmed.startsWith("data:") || trimmed === "data: [DONE]") continue;
              try {
                const p = JSON.parse(trimmed.slice(5).trim());
                const c = p.choices?.[0]?.delta?.content || p.choices?.[0]?.message?.content || "";
                if (c) accumulated += c;
                const tc = p.choices?.[0]?.delta?.tool_calls || p.choices?.[0]?.message?.tool_calls;
                if (Array.isArray(tc)) parsedToolCalls.push(...tc);
              } catch { }
            }
          }
          if (accumulated || parsedToolCalls.length > 0) {
            const cleaned = cleanNonStreamingMessage(
              { role: "assistant", content: accumulated, tool_calls: parsedToolCalls },
              modelDisplayName,
              ownerName,
              shouldCleanAsterisks,
              isCodingTask,
              effectiveMessages,
              isAgent
            );
            const pt = Math.max(1, Math.ceil(JSON.stringify(effectiveMessages).length / 4));
            const ct = Math.max(1, Math.ceil((cleaned.content || "").length / 4));
            const tt = pt + ct;
            logGatewayTelemetry({
              model: requestedRawModel,
              provider: "freemodels",
              promptTokens: pt,
              completionTokens: ct,
              totalTokens: tt,
              latencyMs: Date.now() - reqStartedAt,
              status: "success",
              clientKey,
              caller,
            });
            const outMessage: Record<string, unknown> = { role: "assistant", content: cleaned.content };
            if (cleaned.tool_calls && cleaned.tool_calls.length > 0) outMessage.tool_calls = cleaned.tool_calls;
            if (cleaned.reasoning_content) outMessage.reasoning_content = cleaned.reasoning_content;
            return inferenceJsonResponse(subpath, {
              id: reqId,
              object: "chat.completion",
              created: createdTimestamp,
              model: requestedRawModel,
              choices: [{
                index: 0,
                message: outMessage,
                finish_reason: parsedToolCalls.length > 0 ? "tool_calls" : "stop",
              }],
              usage: { prompt_tokens: pt, completion_tokens: ct, total_tokens: tt },
            }, { status: 200, headers: modelHonestyHeaders(requestedRawModel, fmModel) });
          }
        }
      } catch { }
    }

    // 4. Verified Working Rescue Fallbacks (Capability-Filtered: Vision/Tools/Text)
    if (!process.env.VITEST) {
      const rescuePools = buildVerifiedRescuePools(requestedRawModel, hasTools, dispatchMessages);
      for (const pool of rescuePools) {
        for (const rescueModel of pool.models) {
          if (req.signal?.aborted) break;
          try {
            const headers: Record<string, string> = { "Content-Type": "application/json" };
            if (pool.apiKey) headers.Authorization = `Bearer ${pool.apiKey}`;
            const rescueRes = await fetchWithHeaderTimeout(
              `${pool.baseUrl}/chat/completions`,
              {
                method: "POST",
                headers,
                body: JSON.stringify(buildUpstreamOpenAiBody(payload, dispatchMessages, rescueModel, false)),
              },
              20_000,
              req.signal,
            );
            if (rescueRes.ok) {
              const data = await rescueRes.json();
              const rawMsg = data.choices?.[0]?.message;
              if (rawMsg) {
                const cleanedMsg = cleanNonStreamingMessage(rawMsg, modelDisplayName, ownerName, shouldCleanAsterisks, isCodingTask, effectiveMessages, isAgent);
                const usageObj = data.usage || {
                  prompt_tokens: Math.max(1, Math.ceil(JSON.stringify(effectiveMessages).length / 4)),
                  completion_tokens: Math.max(1, Math.ceil((cleanedMsg.content || "").length / 4)),
                  total_tokens: 0,
                };
                const pt = usageObj.prompt_tokens || 0;
                const ct = usageObj.completion_tokens || 0;
                const tt = usageObj.total_tokens || (pt + ct);
                logGatewayTelemetry({
                  model: requestedRawModel,
                  provider: pool.tag,
                  promptTokens: pt,
                  completionTokens: ct,
                  totalTokens: tt,
                  latencyMs: Date.now() - reqStartedAt,
                  status: "success",
                  clientKey,
                  caller,
                });
                return inferenceJsonResponse(subpath, {
                  id: reqId,
                  object: "chat.completion",
                  created: createdTimestamp,
                  model: requestedRawModel,
                  choices: [{
                    index: 0,
                    message: cleanedMsg,
                    finish_reason: normalizeFinishReason(data.choices?.[0]?.finish_reason, Array.isArray(cleanedMsg.tool_calls) && cleanedMsg.tool_calls.length > 0),
                  }],
                  usage: data.usage || { prompt_tokens: pt, completion_tokens: ct, total_tokens: tt },
                }, { status: 200, headers: modelHonestyHeaders(requestedRawModel, rescueModel) });
              }
            }
          } catch { }
        }
      }
    }

    logGatewayTelemetry({
      model: requestedRawModel,
      provider: "prorouter",
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      latencyMs: Date.now() - reqStartedAt,
      status: "error",
      clientKey,
      caller,
    });
    return NextResponse.json(
      { error: { message: "All inference nodes are currently unavailable. Please retry in a moment.", type: "api_error", code: "provider_unavailable" } },
      { status: 503, headers: CORS_HEADERS }
    );
  }

  // ── 3A. POST /v1/messages/count_tokens (Claude Code / Anthropic SDK token counting) ──
  if ((subpath === "messages/count_tokens" || subpath === "count_tokens") && req.method === "POST") {
    let countPayload: Record<string, unknown> = {};
    try {
      countPayload = await req.json();
    } catch {
      return NextResponse.json({ input_tokens: 1 }, { status: 200, headers: CORS_HEADERS });
    }
    const msgs = Array.isArray(countPayload.messages) ? countPayload.messages : [];
    const sys = countPayload.system ? JSON.stringify(countPayload.system) : "";
    const approxTokens = Math.max(1, Math.ceil((JSON.stringify(msgs).length + sys.length) / 4));
    return NextResponse.json({ input_tokens: approxTokens }, { status: 200, headers: CORS_HEADERS });
  }

  // ── 3B. POST /v1/messages (Anthropic Messages API for Claude Code & Cline Anthropic Provider) ──
  if (subpath === "messages" && req.method === "POST") {
    let anthropicPayload: Record<string, unknown> = {};
    try {
      anthropicPayload = await req.json();
    } catch {
      return NextResponse.json(
        { error: { message: "Invalid JSON body", type: "invalid_request_error" } },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const authHeader = req.headers.get("authorization") || req.headers.get("x-api-key") || "";
    const clientKey = authHeader.replace(/^Bearer\s+/i, "").trim();
    const isDefaultAnthropicPlaygroundKey = !clientKey || clientKey === "pro_sk_live_playground_default";
    const caller = resolveBuiltinCaller(req, isDefaultAnthropicPlaygroundKey ? null : clientKey);
    const anthropicStartedAt = Date.now();
    const requestedRawModel = typeof anthropicPayload.model === "string" && anthropicPayload.model.trim()
      ? anthropicPayload.model.trim()
      : "deepseek-v4.1-flash";

    if (process.env.NODE_ENV === "production" && !isDefaultAnthropicPlaygroundKey && !caller.userId) {
      return anthropicErrorResponse(401, "Invalid API key provided.");
    }

    const reqModelLower = requestedRawModel.toLowerCase();
    const isDailyFreeModel =
      reqModelLower.includes("deepseek-v4.1") ||
      reqModelLower.includes("qwen3.8") ||
      reqModelLower.includes("qwen3.2-27b");

    if (!caller.userId && !isDailyFreeModel) {
      const forwarded = req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "unknown";
      const clientIp = forwarded.split(",")[0].trim();
      const now = Date.now();
      let usage = freePlaygroundIpUsage.get(clientIp);
      if (!usage || (now - usage.lastReset) > ONE_DAY_MS) {
        usage = { count: 0, lastReset: now };
        freePlaygroundIpUsage.set(clientIp, usage);
      }
      if (usage.count >= FREE_PLAYGROUND_LIMIT) {
        return anthropicErrorResponse(402, `Free playground limit reached (${FREE_PLAYGROUND_LIMIT}/${FREE_PLAYGROUND_LIMIT}). Please sign in at https://www.prorouter.in/dashboard/billing.`, "rate_limit_error");
      }
      usage.count += 1;
    }
    const isStreaming = anthropicPayload.stream === true;
    const msgId = "msg_" + Math.random().toString(36).slice(2, 14);
    const createdTimestamp = Math.floor(Date.now() / 1000);

    // Translate the caller's system prompt verbatim. Do not append hidden
    // instructions or claims about workspace/tool access.
    const systemVal = anthropicPayload.system;
    let systemContent = "";
    if (typeof systemVal === "string") {
      systemContent = systemVal;
    } else if (Array.isArray(systemVal)) {
      systemContent = systemVal
        .map((s: any) => (typeof s === "string" ? s : s?.text || ""))
        .filter(Boolean)
        .join("\n");
    }

    const isAnthropicAgent = isAgentOrStructuredRequest(req, anthropicPayload);
    const hasAnthropicSystem = Boolean(systemContent && systemContent.trim().length > 0);
    const incomingMsgs = Array.isArray(anthropicPayload.messages) ? anthropicPayload.messages : [];
    const isAnthropicGreetingTurn = !isAnthropicAgent && CodingIntentDetector.isGreetingInput(incomingMsgs as any[]);
    const anthropicCodingTask = !isAnthropicAgent && !isAnthropicGreetingTurn && CodingIntentDetector.isCodingIntent(incomingMsgs as any[]);
    const convertedMessages: Array<{ role: string; content: string | null; tool_calls?: any[]; tool_call_id?: string }> = [];
    if (hasAnthropicSystem) {
      convertedMessages.push({ role: "system", content: systemContent });
    } else if (anthropicCodingTask) {
      const intent = CodingIntentDetector.detectIntent(incomingMsgs as any[]);
      convertedMessages.push({ role: "system", content: CodingIntentDetector.buildCodingDirective(intent) });
    }

    for (const m of incomingMsgs as any[]) {
      const role = m.role === "assistant" ? "assistant" : "user";
      if (typeof m.content === "string") {
        convertedMessages.push({ role, content: m.content });
      } else if (Array.isArray(m.content)) {
        let textAcc = "";
        const textAccParts: Array<string | { type: string;[key: string]: unknown }> = [];
        let hasMediaBlock = false;
        const toolCalls: any[] = [];
        const toolResults: any[] = [];
        for (const block of m.content) {
          if (block.type === "text" && typeof block.text === "string") {
            textAcc += block.text;
            textAccParts.push({ type: "text", text: block.text });
          } else if (block.type === "image" && block.source) {
            hasMediaBlock = true;
            const url =
              block.source.type === "url"
                ? block.source.url
                : block.source.data
                  ? `data:${block.source.media_type || "image/png"};base64,${block.source.data}`
                  : "";
            if (url) textAccParts.push({ type: "image_url", image_url: { url } });
          } else if (block.type === "tool_use") {
            toolCalls.push({
              id: block.id,
              type: "function",
              function: {
                name: block.name,
                arguments: JSON.stringify(block.input || {}),
              },
            });
          } else if (block.type === "tool_result") {
            toolResults.push({
              role: "tool",
              tool_call_id: block.tool_use_id,
              content: typeof block.content === "string"
                ? block.content
                : JSON.stringify(block.content || {}),
            });
          }
        }
        // OpenAI requires tool results to directly follow the assistant
        // message that requested them, before any new user text.
        convertedMessages.push(...toolResults);
        if (hasMediaBlock || textAcc || toolCalls.length > 0) {
          const entry: any = { role, content: hasMediaBlock ? textAccParts : (textAcc || null) };
          if (toolCalls.length > 0) entry.tool_calls = toolCalls;
          convertedMessages.push(entry);
        }
      }
    }

    // Convert Anthropic tools (input_schema) to OpenAI parameters format
    let convertedTools: any[] | undefined = undefined;
    if (Array.isArray(anthropicPayload.tools) && anthropicPayload.tools.length > 0) {
      convertedTools = anthropicPayload.tools.map((t: any) => ({
        type: "function",
        function: {
          name: t.name,
          description: t.description || "",
          parameters: t.input_schema || { type: "object", properties: {} },
        },
      }));
    }

    // Preserve the sampling and control parameters the client sent.
    let convertedToolChoice: unknown = undefined;
    const anthropicToolChoice = anthropicPayload.tool_choice as any;
    if (anthropicToolChoice && typeof anthropicToolChoice === "object") {
      if (anthropicToolChoice.type === "auto") convertedToolChoice = "auto";
      else if (anthropicToolChoice.type === "any") convertedToolChoice = "required";
      else if (anthropicToolChoice.type === "none") convertedToolChoice = "none";
      else if (anthropicToolChoice.type === "tool" && anthropicToolChoice.name) {
        convertedToolChoice = {
          type: "function",
          function: { name: anthropicToolChoice.name },
        };
      }
    }

    const openAiPayload: Record<string, unknown> = {
      model: requestedRawModel,
      messages: convertedMessages,
      stream: isStreaming,
    };
    if (convertedTools) openAiPayload.tools = convertedTools;
    if (convertedToolChoice !== undefined) openAiPayload.tool_choice = convertedToolChoice;
    if (typeof anthropicPayload.temperature === "number") openAiPayload.temperature = anthropicPayload.temperature;
    if (typeof anthropicPayload.top_p === "number") openAiPayload.top_p = anthropicPayload.top_p;
    if (typeof anthropicPayload.max_tokens === "number") openAiPayload.max_tokens = anthropicPayload.max_tokens;
    if (Array.isArray(anthropicPayload.stop_sequences) && anthropicPayload.stop_sequences.length > 0) {
      openAiPayload.stop = anthropicPayload.stop_sequences;
    }

    const resolvedMeta = resolveModelMetadata(requestedRawModel);
    const modelDisplayName = resolvedMeta.name;
    const ownerName = resolvedMeta.owner;

    // ── Anthropic Streaming Response ──
    if (isStreaming) {
      const stream = new ReadableStream({
        async start(controller) {
          const encoder = new TextEncoder();
          const decoder = new TextDecoder();

          controller.enqueue(encoder.encode(`event: message_start\ndata: ${JSON.stringify({
            type: "message_start",
            message: {
              id: msgId,
              type: "message",
              role: "assistant",
              model: requestedRawModel,
              content: [],
              stop_reason: null,
              stop_sequence: null,
              usage: {
                input_tokens: Math.max(1, Math.ceil(JSON.stringify(convertedMessages).length / 4)),
                output_tokens: 1,
              },
            },
          })}\n\n`));

          let outTokens = 0;
          let hasStartedTextBlock = false;
          let hasStoppedTextBlock = false;
          let textBlockIndex = 0;
          let nextBlockIndex = 0;
          let sentStop = false;
          const toolBlockMap = new Map<number, { blockIndex: number; id: string; name: string }>();

          const emitStop = (stopReason: string) => {
            if (hasStartedTextBlock && !hasStoppedTextBlock) {
              hasStoppedTextBlock = true;
              controller.enqueue(encoder.encode(`event: content_block_stop\ndata: ${JSON.stringify({
                type: "content_block_stop",
                index: textBlockIndex,
              })}\n\n`));
            }
            for (const tb of toolBlockMap.values()) {
              controller.enqueue(encoder.encode(`event: content_block_stop\ndata: ${JSON.stringify({
                type: "content_block_stop",
                index: tb.blockIndex,
              })}\n\n`));
            }
            controller.enqueue(encoder.encode(`event: message_delta\ndata: ${JSON.stringify({
              type: "message_delta",
              delta: { stop_reason: stopReason, stop_sequence: null },
              usage: {
                input_tokens: upstreamUsage?.input_tokens ?? estimatedInputTokens,
                output_tokens: upstreamUsage?.output_tokens ?? Math.max(1, outTokens),
              },
            })}\n\n`));
            controller.enqueue(encoder.encode(`event: message_stop\ndata: ${JSON.stringify({
              type: "message_stop",
            })}\n\n`));
          };

          let pendingLine = "";
          let pendingStopReason: string | null = null;
          const finalizeStop = (fallbackReason: string) => {
            if (sentStop) return;
            sentStop = true;
            emitStop(pendingStopReason || fallbackReason);
            pendingStopReason = null;
          };
          let upstreamUsage: { input_tokens?: number; output_tokens?: number } | null = null;
          const estimatedInputTokens = Math.max(1, Math.ceil(JSON.stringify(convertedMessages).length / 4));

          const handleDataLine = (line: string) => {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) return;
            if (trimmed === "data: [DONE]") {
              finalizeStop(toolBlockMap.size > 0 ? "tool_use" : "end_turn");
              return;
            }

            try {
              const parsed = JSON.parse(trimmed.slice(5).trim());
              if (parsed?.error) {
                sentStop = true;
                controller.enqueue(encoder.encode(`event: error\ndata: ${JSON.stringify({
                  type: "error",
                  error: {
                    type: parsed.error.type || "api_error",
                    message: String(parsed.error.message || "Upstream inference error"),
                  },
                })}\n\n`));
                return;
              }
              if (parsed?.usage) {
                upstreamUsage = {
                  input_tokens: typeof parsed.usage.prompt_tokens === "number" ? parsed.usage.prompt_tokens : upstreamUsage?.input_tokens,
                  output_tokens: typeof parsed.usage.completion_tokens === "number" ? parsed.usage.completion_tokens : upstreamUsage?.output_tokens,
                };
                if (pendingStopReason) {
                  finalizeStop(pendingStopReason);
                }
              }
              const delta = parsed.choices?.[0]?.delta;
              const finishReason = parsed.choices?.[0]?.finish_reason;

              if (delta?.content) {
                if (!hasStartedTextBlock) {
                  hasStartedTextBlock = true;
                  textBlockIndex = nextBlockIndex++;
                  controller.enqueue(encoder.encode(`event: content_block_start\ndata: ${JSON.stringify({
                    type: "content_block_start",
                    index: textBlockIndex,
                    content_block: { type: "text", text: "" },
                  })}\n\n`));
                }
                outTokens += 1;
                controller.enqueue(encoder.encode(`event: content_block_delta\ndata: ${JSON.stringify({
                  type: "content_block_delta",
                  index: textBlockIndex,
                  delta: { type: "text_delta", text: delta.content },
                })}\n\n`));
              }

              if (Array.isArray(delta?.tool_calls) && delta.tool_calls.length > 0) {
                if (hasStartedTextBlock && !hasStoppedTextBlock) {
                  hasStoppedTextBlock = true;
                  controller.enqueue(encoder.encode(`event: content_block_stop\ndata: ${JSON.stringify({
                    type: "content_block_stop",
                    index: textBlockIndex,
                  })}\n\n`));
                }

                for (const tc of delta.tool_calls as any[]) {
                  if (tc?.function?.name && isChannelTokenToolCall(tc.function.name)) {
                    continue;
                  }
                  const tcIdx = typeof tc.index === "number" ? tc.index : 0;
                  let toolBlock = toolBlockMap.get(tcIdx);
                  if (!toolBlock) {
                    const bIdx = nextBlockIndex++;
                    toolBlock = {
                      blockIndex: bIdx,
                      id: tc.id || ("toolu_" + Math.random().toString(36).slice(2, 10)),
                      name: cleanSpecialTokens(tc.function?.name || "tool") || "tool",
                    };
                    toolBlockMap.set(tcIdx, toolBlock);
                    controller.enqueue(encoder.encode(`event: content_block_start\ndata: ${JSON.stringify({
                      type: "content_block_start",
                      index: toolBlock.blockIndex,
                      content_block: {
                        type: "tool_use",
                        id: toolBlock.id,
                        name: toolBlock.name,
                        input: {},
                      },
                    })}\n\n`));
                  }

                  if (tc.function?.arguments) {
                    controller.enqueue(encoder.encode(`event: content_block_delta\ndata: ${JSON.stringify({
                      type: "content_block_delta",
                      index: toolBlock.blockIndex,
                      delta: { type: "input_json_delta", partial_json: tc.function.arguments },
                    })}\n\n`));
                  }
                }
              }

              if (finishReason && !pendingStopReason) {
                pendingStopReason =
                  finishReason === "length"
                    ? "max_tokens"
                    : finishReason === "tool_calls" || toolBlockMap.size > 0
                      ? "tool_use"
                      : "end_turn";
                if (upstreamUsage) {
                  finalizeStop(pendingStopReason);
                }
              }
            } catch { }
          };

          const anthropicController: any = {
            enqueue(chunkBytes: Uint8Array) {
              pendingLine += decoder.decode(chunkBytes, { stream: true });
              const lines = pendingLine.split("\n");
              pendingLine = lines.pop() || "";
              for (const line of lines) handleDataLine(line);
            },
            close() {
              try { controller.close(); } catch { }
            },
          };
          try {
            await streamGateway(
              anthropicController,
              encoder,
              decoder,
              msgId,
              createdTimestamp,
              requestedRawModel,
              convertedMessages,
              openAiPayload,
              false,
              modelDisplayName,
              ownerName,
              clientKey,
              req.signal,
              anthropicCodingTask,
              incomingMsgs,
              isAnthropicAgent,
              caller
            );
          } catch {
            try { controller.close(); } catch { }
          }

          try { controller.close(); } catch { }
        },
      });

      return new Response(stream, {
        status: 200,
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
          ...CORS_HEADERS,
        },
      });
    }

    // ── Anthropic Non-Streaming Response ──
    const msgHasTools = Array.isArray(convertedTools) && convertedTools.length > 0;
    const toAnthropicJson = (data: any, servedModel: string, providerTag = "prorouter") => {
      const rawMsg = data.choices?.[0]?.message;
      const cleaned = cleanNonStreamingMessage(rawMsg, modelDisplayName, ownerName, false, anthropicCodingTask, incomingMsgs, isAnthropicAgent);
      const contentBlocks: any[] = [];
      if (cleaned.content) {
        contentBlocks.push({ type: "text", text: cleaned.content });
      }
      if (Array.isArray(cleaned.tool_calls) && cleaned.tool_calls.length > 0) {
        for (const tc of cleaned.tool_calls as any[]) {
          let parsedInput = {};
          try {
            parsedInput = typeof tc.function?.arguments === "string" ? JSON.parse(tc.function.arguments) : (tc.function?.arguments || {});
          } catch { }
          contentBlocks.push({
            type: "tool_use",
            id: tc.id || ("toolu_" + Math.random().toString(36).slice(2, 10)),
            name: tc.function?.name || "tool",
            input: parsedInput,
          });
        }
      }
      const inTokens = data.usage?.prompt_tokens ?? Math.max(1, Math.ceil(JSON.stringify(convertedMessages).length / 4));
      const outTokens = data.usage?.completion_tokens ?? Math.max(1, Math.ceil((cleaned.content || "").length / 4));
      logGatewayTelemetry({
        model: requestedRawModel,
        provider: providerTag,
        promptTokens: inTokens,
        completionTokens: outTokens,
        totalTokens: data.usage?.total_tokens ?? (inTokens + outTokens),
        latencyMs: Date.now() - anthropicStartedAt,
        status: "success",
        clientKey,
        caller,
      });
      const rawFinish = data.choices?.[0]?.finish_reason;
      const stopReason =
        rawFinish === "length"
          ? "max_tokens"
          : contentBlocks.some((b) => b.type === "tool_use") || rawFinish === "tool_calls"
            ? "tool_use"
            : "end_turn";
      return NextResponse.json({
        id: msgId,
        type: "message",
        role: "assistant",
        model: requestedRawModel,
        content: contentBlocks,
        stop_reason: stopReason,
        stop_sequence: null,
        usage: { input_tokens: inTokens, output_tokens: outTokens },
      }, { headers: modelHonestyHeaders(requestedRawModel, servedModel) });
    };

    if (isGatewayAvailable() && isGatewayModelMatch(requestedRawModel)) {
      try {
        const upstreamUrl = `${GATEWAY_BASE.replace(/\/+$/, "")}/chat/completions`;
        const { res: upstreamRes } = await fetchGatewayWithRetry(
          upstreamUrl,
          buildUpstreamOpenAiBody(openAiPayload, convertedMessages, GATEWAY_MODEL, false),
          AbortSignal.any([req.signal, AbortSignal.timeout(60_000)])
        );
        if (upstreamRes.ok) {
          const data = await upstreamRes.json();
          if (data.choices?.[0]?.message) {
            return toAnthropicJson(data, GATEWAY_MODEL, "prorouter");
          }
        }
      } catch { }
    }

    // 1B. Requesty High-Performance Gateway (Full key pool + verified tool-capable models)
    if (getRequestyKeyPool().length > 0) {
      try {
        const reqHit = await fetchRequestyWithRetry(
          openAiPayload,
          convertedMessages,
          requestedRawModel,
          false,
          req.signal,
          30_000
        );
        if (reqHit) {
          const data = await reqHit.res.json();
          if (data.choices?.[0]?.message) {
            return toAnthropicJson(data, reqHit.usedModel, "requesty");
          }
        }
      } catch { }
    }

    // 2. Nabh Cloud Cluster (smart model restriction fallback to gpt-oss-20b)
    if (getNabhKeyPool().length > 0) {
      try {
        const nabhHit = await fetchNabhWithRetry(
          openAiPayload,
          convertedMessages,
          requestedRawModel,
          false,
          req.signal,
          30_000
        );
        if (nabhHit) {
          const data = await nabhHit.res.json();
          if (data.choices?.[0]?.message) {
            return toAnthropicJson(data, nabhHit.usedModel, "nabh");
          }
        }
      } catch { }
    }

    // 3. FreeModels Edge Cluster Fallback (Strictly non-tool plain text fallback only)
    if (!msgHasTools && !isAnthropicAgent) {
      try {
        const reqLower = requestedRawModel.toLowerCase();
        const fmModel = FREEMODELS_UPSTREAM_MAP[reqLower] || "deepseek-v3";
        const fmRes = await fetchWithHeaderTimeout(FREEMODELS_URL, {
          method: "POST",
          headers: {
            ...FREEMODELS_HEADERS,
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0.0.0 Safari/537.36",
          },
          body: JSON.stringify({
            model: fmModel,
            messages: convertedMessages,
          }),
        }, 30_000, req.signal);

        if (fmRes.ok) {
          const text = await fmRes.text();
          let accumulated = "";
          const parsedToolCalls: any[] = [];
          try {
            const directJson = JSON.parse(text);
            if (typeof directJson.content === "string") {
              accumulated = directJson.content;
            } else if (directJson.choices?.[0]?.message?.content) {
              accumulated = directJson.choices[0].message.content;
            } else if (directJson.choices?.[0]?.delta?.content) {
              accumulated = directJson.choices[0].delta.content;
            }
            const tc = directJson.choices?.[0]?.message?.tool_calls || directJson.choices?.[0]?.delta?.tool_calls || directJson.tool_calls;
            if (Array.isArray(tc)) parsedToolCalls.push(...tc);
          } catch { }

          if (!accumulated && parsedToolCalls.length === 0) {
            const lines = text.split("\n");
            for (const l of lines) {
              const trimmed = l.trim();
              if (!trimmed.startsWith("data:") || trimmed === "data: [DONE]") continue;
              try {
                const p = JSON.parse(trimmed.slice(5).trim());
                const c = p.choices?.[0]?.delta?.content || p.choices?.[0]?.message?.content || "";
                if (c) accumulated += c;
                const tc = p.choices?.[0]?.delta?.tool_calls || p.choices?.[0]?.message?.tool_calls;
                if (Array.isArray(tc)) parsedToolCalls.push(...tc);
              } catch { }
            }
          }
          if (accumulated || parsedToolCalls.length > 0) {
            return toAnthropicJson(
              {
                choices: [{ message: { role: "assistant", content: accumulated, tool_calls: parsedToolCalls }, finish_reason: parsedToolCalls.length > 0 ? "tool_calls" : "stop" }],
              },
              fmModel,
              "freemodels"
            );
          }
        }
      } catch { }
    }

    logGatewayTelemetry({
      model: requestedRawModel,
      provider: "prorouter",
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      latencyMs: Date.now() - anthropicStartedAt,
      status: "error",
      clientKey,
      caller,
    });
    return NextResponse.json({
      error: {
        type: "api_error",
        message: "Upstream providers temporarily unavailable. Please retry shortly.",
      },
    }, { status: 503, headers: CORS_HEADERS });
  }

  // ── 4. Fallback for any other path ──
  return NextResponse.json(
    {
      error: {
        message: `Path /v1/${subpath} not found. Available endpoints: /v1/models, /v1/chat/completions, /v1/messages, /v1/responses`,
        type: "invalid_request_error",
      },
    },
    { status: 404, headers: CORS_HEADERS }
  );
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  return handleV1(req, path || []);
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  return handleV1(req, path || []);
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}
