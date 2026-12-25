/**
 * Shared GrexLabs free-pool fallback resolver.
 * Verified live against https://www.grexlabs.in/api/v1/models (304 models, 30 free).
 * All `:free` endpoints operate keylessly on /api/v1/chat/completions as fallback
 * rescue routes when primary upstream providers return errors or rate limits.
 */

export const GREXLABS_DEFAULT_BASE_URL = "https://www.grexlabs.in/api/v1";

export const GREXLABS_FREE_MODELS = [
  "auto:free",
  "deepseek/deepseek-v4:free",
  "deepseek/deepseek-r2:free",
  "moonshotai/kimi-k4:free",
  "zhipu/glm-5.3:free",
  "google/gemma-4-31b-it:free",
  "google/gemma-4-26b-a4b-it:free",
  "google/gemma-3-4b:free",
  "nvidia/nemotron-3-ultra-550b:free",
  "nvidia/nemotron-3-ultra-550b-a55b:free",
  "nvidia/nemotron-3.5-lightning:free",
  "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
  "meta/llama-4-maverick:free",
  "meta/llama-3-70b:free",
  "meta/llama-3.2-3b:free",
  "mistralai/mistral-small-2409:free",
  "baidu/ernie-5.5-flash-preview:free",
  "inclusionai/ling-3.2-flash:free",
  "recursive/flint-v1.0:free",
  "particle-ai/particle-1:free",
] as const;

const GREXLABS_FAMILY_RULES: Array<{ match: RegExp; models: string[] }> = [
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

export function resolveGrexlabsFallbackModels(
  modelSlug: string,
  opts: { requiresTools?: boolean; limit?: number } = {},
): string[] {
  const lower = (modelSlug || "").trim().toLowerCase();
  const limit = Math.max(1, opts.limit ?? 3);

  let matched: string[] = [];
  for (const rule of GREXLABS_FAMILY_RULES) {
    if (rule.match.test(lower)) {
      matched = [...rule.models];
      break;
    }
  }
  if (matched.length === 0) {
    matched = ["auto:free", "zhipu/glm-5.3:free", "google/gemma-4-31b-it:free"];
  }

  // Tool-calling requests prioritize GrexLabs models verified for native OpenAI tool_calls.
  const ordered = opts.requiresTools
    ? ["zhipu/glm-5.3:free", "auto:free", ...matched]
    : [...matched, "auto:free", "zhipu/glm-5.3:free", "google/gemma-4-31b-it:free"];

  const deduped: string[] = [];
  for (const candidate of ordered) {
    if (!deduped.includes(candidate)) deduped.push(candidate);
    if (deduped.length >= limit) break;
  }
  return deduped;
}

export function resolveGrexlabsPrimaryModel(modelSlug: string): string {
  return resolveGrexlabsFallbackModels(modelSlug, { limit: 1 })[0] ?? "auto:free";
}

/**
 * Shared Keyless-LLM Worker fallback resolver.
 * Verified live against https://keyless-llm.nafimods.workers.dev/v1 (36 models, keyless).
 */
export const KEYLESS_LLM_DEFAULT_BASE_URL = "https://keyless-llm.nafimods.workers.dev/v1";

const KEYLESS_LLM_FAMILY_RULES: Array<{ match: RegExp; models: string[] }> = [
  { match: /deepseek|r1|r2/, models: ["deepai-deepseek", "kilo/kilo-auto/free", "or-free"] },
  { match: /nemotron-3-ultra/, models: ["nemotron-ultra", "nemotron-lightning", "kilo/kilo-auto/free"] },
  { match: /nemotron-3-nano|omni/, models: ["nemotron-nano", "nemotron-lightning", "kilo/kilo-auto/free"] },
  { match: /nemotron/, models: ["nemotron-lightning", "nemotron-ultra", "kilo/kilo-auto/free"] },
  { match: /gemma/, models: ["deepai-gemma", "kilo/kilo-auto/free", "or-free"] },
  { match: /gemini/, models: ["deepai-gemini", "kilo/kilo-auto/free", "or-free"] },
  { match: /flint/, models: ["flint", "kilo/kilo-auto/free", "or-free"] },
  { match: /north/, models: ["north-mini-code", "kilo/kilo-auto/free", "or-free"] },
  { match: /gpt|openai|o1|o3|o4/, models: ["openai", "kilo/kilo-auto/free", "deepai-deepseek"] },
  { match: /llama/, models: ["llama-3.3-70b", "kilo/kilo-auto/free", "deepai-deepseek"] },
  { match: /mistral/, models: ["mistral-small", "mistral-nemo", "kilo/kilo-auto/free"] },
];

export function resolveKeylessLlmFallbackModels(modelSlug: string, limit = 3): string[] {
  const lower = (modelSlug || "").trim().toLowerCase();
  let matched: string[] = [];
  for (const rule of KEYLESS_LLM_FAMILY_RULES) {
    if (rule.match.test(lower)) {
      matched = [...rule.models];
      break;
    }
  }
  const ordered = [...matched, "deepai-deepseek", "nemotron-lightning", "kilo/kilo-auto/free", "or-free"];
  const deduped: string[] = [];
  for (const m of ordered) {
    if (!deduped.includes(m)) deduped.push(m);
    if (deduped.length >= limit) break;
  }
  return deduped;
}
