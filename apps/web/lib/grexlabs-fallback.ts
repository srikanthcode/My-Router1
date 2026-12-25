/**
 * Standalone GrexLabs free-pool fallback helper for the Next.js `/v1/*` edge proxy.
 * Uses https://www.grexlabs.in/api/v1 (`:free` keyless endpoints) whenever
 * primary inference pools are exhausted or rate-limited.
 */

export const GREXLABS_BASE_URL = (
  process.env.PROVIDER_GREXLABS_BASE_URL || "https://www.grexlabs.in/api/v1"
).replace(/\/+$/, "");

const FAMILY_RULES: Array<{ match: RegExp; models: string[] }> = [
  { match: /deepseek|r1|r2/, models: ["deepseek/deepseek-v4:free", "deepseek/deepseek-r2:free", "auto:free"] },
  { match: /glm/, models: ["zhipu/glm-5.3:free", "auto:free", "moonshotai/kimi-k4:free"] },
  { match: /kimi/, models: ["moonshotai/kimi-k4:free", "auto:free", "zhipu/glm-5.3:free"] },
  { match: /gemma-4-26b/, models: ["google/gemma-4-26b-a4b-it:free", "google/gemma-4-31b-it:free", "auto:free"] },
  { match: /gemma|gemini/, models: ["google/gemma-4-31b-it:free", "google/gemma-4-26b-a4b-it:free", "auto:free"] },
  { match: /nemotron-3-ultra/, models: ["nvidia/nemotron-3-ultra-550b-a55b:free", "nvidia/nemotron-3-ultra-550b:free", "auto:free"] },
  { match: /nemotron-3-nano|omni/, models: ["nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free", "nvidia/nemotron-3.5-lightning:free", "auto:free"] },
  { match: /nemotron/, models: ["nvidia/nemotron-3.5-lightning:free", "nvidia/nemotron-3-ultra-550b-a55b:free", "auto:free"] },
  { match: /llama-4|maverick|muse/, models: ["meta/llama-4-maverick:free", "auto:free", "zhipu/glm-5.3:free"] },
  { match: /llama-3\.2|llama-3-2/, models: ["meta/llama-3.2-3b:free", "meta/llama-3-70b:free", "auto:free"] },
  { match: /llama/, models: ["meta/llama-3-70b:free", "meta/llama-4-maverick:free", "auto:free"] },
  { match: /mistral|leanstral|ministral|devstral/, models: ["mistralai/mistral-small-2409:free", "auto:free", "zhipu/glm-5.3:free"] },
  { match: /ling/, models: ["inclusionai/ling-3.2-flash:free", "auto:free", "zhipu/glm-5.3:free"] },
  { match: /flint/, models: ["recursive/flint-v1.0:free", "auto:free", "zhipu/glm-5.3:free"] },
  { match: /ernie/, models: ["baidu/ernie-5.5-flash-preview:free", "auto:free", "zhipu/glm-5.3:free"] },
  { match: /particle/, models: ["particle-ai/particle-1:free", "auto:free", "zhipu/glm-5.3:free"] },
];

export function resolveWebGrexlabsFallbackModels(
  requestedModel: string,
  requiresTools: boolean,
  limit = 2,
): string[] {
  const lower = (requestedModel || "").toLowerCase();
  let matched: string[] = [];
  for (const rule of FAMILY_RULES) {
    if (rule.match.test(lower)) {
      matched = [...rule.models];
      break;
    }
  }
  if (matched.length === 0) {
    matched = ["auto:free", "zhipu/glm-5.3:free", "google/gemma-4-31b-it:free"];
  }
  const ordered = requiresTools
    ? ["zhipu/glm-5.3:free", "auto:free", ...matched]
    : [...matched, "auto:free", "zhipu/glm-5.3:free"];
  const deduped: string[] = [];
  for (const m of ordered) {
    if (!deduped.includes(m)) deduped.push(m);
    if (deduped.length >= limit) break;
  }
  return deduped;
}

export function getGrexlabsApiKey(): string | undefined {
  const pool = (process.env.PROVIDER_GREXLABS_API_KEY || "")
    .split(/[\s,;\n]+/)
    .map((k) => k.trim())
    .filter(Boolean);
  return pool[0];
}

export const KEYLESS_LLM_BASE_URL = (
  process.env.PROVIDER_KEYLESS_LLM_BASE_URL || "https://keyless-llm.nafimods.workers.dev/v1"
).replace(/\/+$/, "");

const KEYLESS_LLM_RULES: Array<{ match: RegExp; models: string[] }> = [
  { match: /deepseek|r1|r2/, models: ["deepai-deepseek", "kilo/kilo-auto/free"] },
  { match: /nemotron-3-ultra/, models: ["nemotron-ultra", "nemotron-lightning"] },
  { match: /nemotron/, models: ["nemotron-lightning", "kilo/kilo-auto/free"] },
  { match: /gemma/, models: ["deepai-gemma", "kilo/kilo-auto/free"] },
  { match: /gemini/, models: ["deepai-gemini", "kilo/kilo-auto/free"] },
  { match: /gpt|openai|o1|o3|o4/, models: ["openai", "deepai-deepseek"] },
  { match: /flint/, models: ["flint", "kilo/kilo-auto/free"] },
  { match: /north/, models: ["north-mini-code", "kilo/kilo-auto/free"] },
];

export function resolveWebKeylessLlmFallbackModels(requestedModel: string, limit = 2): string[] {
  const lower = (requestedModel || "").toLowerCase();
  let matched: string[] = [];
  for (const rule of KEYLESS_LLM_RULES) {
    if (rule.match.test(lower)) {
      matched = [...rule.models];
      break;
    }
  }
  const ordered = [...matched, "deepai-deepseek", "nemotron-lightning", "kilo/kilo-auto/free"];
  const deduped: string[] = [];
  for (const m of ordered) {
    if (!deduped.includes(m)) deduped.push(m);
    if (deduped.length >= limit) break;
  }
  return deduped;
}

export function getKeylessLlmApiKey(): string | undefined {
  const pool = (process.env.PROVIDER_KEYLESS_LLM_API_KEY || "")
    .split(/[\s,;\n]+/)
    .map((k) => k.trim())
    .filter(Boolean);
  return pool[0];
}
