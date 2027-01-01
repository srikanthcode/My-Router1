import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import { decryptSecret, env, ApiError, usdToPaise, BEATAPI_DEFAULT_BASE_URL, BEATAPI_RAW_MODELS, FREEAI_DEFAULT_BASE_URL, FREEAI_RAW_MODELS, GREXLABS_DEFAULT_BASE_URL, HACKCLUB_DEFAULT_BASE_URL, HACKCLUB_RAW_MODELS, INFERDEX_DEFAULT_BASE_URL, INFERDEX_RAW_MODELS, KEYLESS_LLM_DEFAULT_BASE_URL, LLMTR_DEFAULT_BASE_URL, LLMTR_RAW_MODELS, NOKEEP_DEFAULT_BASE_URL, NOKEEP_RAW_MODELS, ROUTEWAY_DEFAULT_BASE_URL, ROUTEWAY_RAW_MODELS, UNRESTRICTABLE_DEFAULT_BASE_URL, UNRESTRICTABLE_RAW_MODELS, VLMRUN_DEFAULT_BASE_URL, VLMRUN_RAW_MODELS, isUncensoredModelSlug, resolveFreeAiFallbackModels, resolveGrexlabsFallbackModels, resolveKeylessLlmFallbackModels, SYBIL_EXISTING_MODEL_LINKS, SYBIL_RAW_MODELS, toBeatApiSlug, toFreeAiSlug, toHackClubSlug, toInferdexSlug, toLlmtrSlug, toNokeepSlug, toRoutewaySlug, toSybilSlug, toUnrestrictableSlug, toVlmRunSlug, type ChatMessage, type Usage, type UsageSource } from "@pro/shared";
import { createAdapter, ProviderError, type AdapterChatParams, type ProviderAdapter, type StreamEvent } from "@pro/providers";
import { routeRequest, selectAutoModel, type RouteCandidate, type RouteDecision, ModelProfileRegistry, IntelligentModelRouter, ProviderHealthMonitor, ModelBehaviorEngine, resolveProfilePricingInr } from "@pro/routing";
import { getDb, modelProviders, models, providerCredentials, providers, providerHealth, modelPricing, modelCapabilities, modelLimits, pricingTiers } from "@pro/database";
import { getUsdToInrRate, resolveEffectivePricing, type PricingTierRow } from "./pricing.js";

export const MODEL_ALIASES: Record<string, string> = {
  // Pro Router Official Tiered Models
  "pr-zenith": "claude-haiku-5.5",
  "zenith": "claude-haiku-5.5",
  "pr-aura": "deepseek-v4.1-flash-1017",
  "aura": "deepseek-v4.1-flash-1017",
  "pr-nova": "deepseek-v4.1-flash",
  "nova": "deepseek-v4.1-flash",
  "pr-swift": "deepseek-v4.1-flash",
  "swift": "deepseek-v4.1-flash",
  "pr-echo": "deepseek-v4.1-flash",
  "echo": "deepseek-v4.1-flash",

  // ProRouter 7-Day Unlimited Models (internal upstream routing)
  "inferdex/deepseek-v4.1-flash-1214-batch:free": "deepseek-v4.1-flash-1214-batch-free",
  "prorouter/deepseek-v4.1-flash-1214-batch:free": "deepseek-v4.1-flash-1214-batch-free",
  "deepseek-v4.1-flash-1214-batch:free": "deepseek-v4.1-flash-1214-batch-free",
  "inferdex/deepseek-v4.1-flash-1214-flex:free": "deepseek-v4.1-flash-1214-flex-free",
  "prorouter/deepseek-v4.1-flash-1214-flex:free": "deepseek-v4.1-flash-1214-flex-free",
  "deepseek-v4.1-flash-1214-flex:free": "deepseek-v4.1-flash-1214-flex-free",
  "inferdex/muse-ember-1.1:free": "muse-ember-1.1-free",
  "prorouter/muse-ember-1.1:free": "muse-ember-1.1-free",
  "muse-ember-1.1:free": "muse-ember-1.1-free",

  // DeepSeek
  "deepseek-v4.1-flash-1214-free": "deepseek-v4.1-flash-1214-free",
  "deepseek/deepseek-v4.1-flash-1214-free": "deepseek-v4.1-flash-1214-free",
  "deepseek/deepseek-v4.1-flash-1214:free": "deepseek-v4.1-flash-1214-free",
  "deepseek-ai-deepseek-v4-1-flash-1214": "deepseek-v4.1-flash-1214-free",
  "deepseek-v4.1-flash-1017": "deepseek-v4.1-flash-1017",
  "deepseek-ai/deepseek-v4.1-flash-1017": "deepseek-v4.1-flash-1017",
  "deepseek-ai/deepseek-v4.1-flash": "deepseek-v4.1-flash-1017",
  "deepseek/deepseek-v4.1-flash:free": "deepseek-v4.1-flash",
  "deepseek-v4.1-flash": "deepseek-v4.1-flash",
  "deepseek-v4-pro-0813": "deepseek-v4.1-flash-1214",
  "deepseek-v4-pro": "deepseek-v4.1-flash-1214",
  "deepseek-v4": "deepseek-v4.1-flash-1017",
  "deepseek": "deepseek-v4.1-flash-1017",

  // Qwen
  "qwen3.8-27b": "qwen3.8-27b",
  "qwen-3.8-27b": "qwen3.8-27b",
  "qwen3.8": "qwen3.8-27b",
  "qwen2.5-1.5b-instruct": "qwen2.5-1.5b-instruct",
  "qwen-qwen2-5-1-5b-instruct": "qwen2.5-1.5b-instruct",
  "qwen/qwen2.5-1.5b-instruct": "qwen2.5-1.5b-instruct",
  "qwen4-max": "qwen4-max",
  "alibaba/qwen4-max": "qwen4-max",
  "qwen4-35b-a3b": "qwen4-35b-a3b",
  "alibaba/qwen4-35b-a3b": "qwen4-35b-a3b",
  "qwen3.7-plus": "qwen3.7-plus",
  "alibaba/qwen3.7-plus": "qwen3.7-plus",
  "qwen3.7-flash": "qwen3.7-flash",
  "alibaba/qwen3.7-flash": "qwen3.7-flash",
  "qwen3-coder-next": "qwen3-coder-next",
  "qwen-coder": "qwen3-coder-next",
  "qwen": "qwen3.8-27b",

  // GLM
  "glm-5.4": "glm-5.4",
  "z-ai/glm-5.4": "glm-5.4",
  "glm-5.3": "glm-5.3",
  "z-ai/glm-5.3": "glm-5.3",
  "glm5.3": "glm-5.3",
  "glm-5.3-flash": "glm-5.3-flash",
  "z-ai/glm-5.3-flash": "glm-5.3-flash",
  "glm5.3-flash": "glm-5.3-flash",
  "glm": "glm-5.3",

  // Kimi
  "kimi-k3.1-pro": "kimi-k3.1-pro",
  "moonshotai/kimi-k3.1-pro": "kimi-k3.1-pro",
  "kimi-k3": "kimi-k3",
  "moonshotai/kimi-k3": "kimi-k3",
  "kimi-3": "kimi-k3",
  "kimi3": "kimi-k3",
  "kimik3": "kimi-k3",
  "kimi-k2.7-code": "kimi-k2.7-code",
  "kimi-code": "kimi-k2.7-code",
  "kimi": "kimi-k3",

  // MiMo
  "mimo-v2.6-pro": "mimo-v2.6-pro",
  "mimo-v2.6-flash": "mimo-v2.6-flash",
  "mimo-pro": "mimo-v2.6-pro",
  "mimo-flash": "mimo-v2.6-flash",
  "mimo": "mimo-v2.6-pro",

  // MiniMax
  "minimax-m4": "minimax-m4",
  "minimax/minimax-m4": "minimax-m4",
  "minimax-m3.1-flash": "minimax-m3.1-flash",
  "minimax/minimax-m3.1-flash": "minimax-m3.1-flash",
  "minimax-flash": "minimax-m3.1-flash",
  "minimax": "minimax-m3.1-flash",

  // StepFun
  "step-5": "step-5",
  "stepfun/step-5": "step-5",

  // Devstral
  "devstral-24b": "devstral-24b",
  "devstral": "devstral-24b",

  // Claude
  "claude-sonnet": "claude-sonnet",
  "claude-sonnet-4-5": "claude-sonnet",
  "claude-3-7-sonnet": "claude-sonnet",
  "claude-3-5-sonnet": "claude-sonnet",
  "claude-3-5-sonnet-20241022": "claude-sonnet",
  "claude-3-7-sonnet-20250219": "claude-sonnet",
  "claude-3-5-sonnet-latest": "claude-sonnet",
  "claude-3-7-sonnet-latest": "claude-sonnet",
  "claude-opus": "claude-opus",
  "claude-opus-4-5": "claude-opus",
  "claude-3-opus": "claude-opus",
  "claude-3-opus-latest": "claude-opus",
  "claude-opus-5.5": "claude-opus-5.5",
  "anthropic/claude-opus-5.5": "claude-opus-5.5",
  "claude-sonnet-5.5": "claude-sonnet-5.5",
  "anthropic/claude-sonnet-5.5": "claude-sonnet-5.5",
  "claude-opus-5": "claude-haiku-5.5",
  "claude-haiku-5.5": "claude-haiku-5.5",
  "claude-haiku": "claude-haiku-5.5",
  "claude-haiku-4-5": "claude-haiku-5.5",
  "claude-3-5-haiku": "claude-haiku-5.5",
  "claude-3-5-haiku-latest": "claude-haiku-5.5",
  "claude": "claude-sonnet",

  // Gemini
  "gemini-4-carbon": "gemini-4-carbon",
  "google/gemini-4-carbon": "gemini-4-carbon",
  "gemini-pro": "gemini-pro",
  "gemini-1.5-pro": "gemini-pro",
  "gemini-2.0-flash": "gemini-pro",
  "gemini-2.0-pro": "gemini-pro",
  "gemini": "gemini-pro",

  // Grok
  "grok": "grok",
  "grok-2": "grok",
  "grok-3": "grok",

  // Mistral
  "mistral-large": "mistral-large",
  "mistral": "mistral-large",

  // GPT
  "gpt-4.1": "gpt-4.1",
  "openai/gpt-4.1": "gpt-4.1",
  "gpt-4o": "gpt-4o",
  "openai/gpt-4o": "gpt-4o",
  "gpt-4": "gpt-4o",
  "gpt-6.2-sol": "gpt-6.2-sol",
  "openai/gpt-6.2-sol": "gpt-6.2-sol",
  "gpt-6.1-sol": "gpt-6.1-sol",
  "gpt-6.1-terra": "gpt-6.1-terra",
  "gpt-6-luna": "gpt-6-luna",
  "openai/gpt-6-luna": "gpt-6-luna",
  // Requesty 6 models aliases
  "mistral/leanstral-1-5": "leanstral-1-5",
  "leanstral-1-5": "leanstral-1-5",
  "novita/ling-3.1-flash": "ling-3.1-flash",
  "ling-3.1-flash": "ling-3.1-flash",
  "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning": "nemotron-3-nano-omni-30b-a3b-reasoning",
  "nemotron-3-nano-omni-30b-a3b-reasoning": "nemotron-3-nano-omni-30b-a3b-reasoning",
  "nvidia/nemotron-3.5-lightning-30b-a3b": "nemotron-3.5-lightning-30b-a3b",
  "nemotron-3.5-lightning-30b-a3b": "nemotron-3.5-lightning-30b-a3b",
  "nvidia/nemotron-3-ultra-550b-a55b": "nemotron-3-ultra-550b-a55b",
  "nemotron-3-ultra-550b-a55b": "nemotron-3-ultra-550b-a55b",
  "google/gemma-4-31b-it": "gemma-4-31b-it",
  "gemma-4-31b-it": "gemma-4-31b-it",
  "qwen/qwen3.8-27b": "qwen3.8-27b",
  "openai/gpt-oss-20b": "gpt-oss-20b",
  "openai/gpt-oss-120b": "gpt-oss-120b",
};

for (const [upstreamId] of SYBIL_RAW_MODELS) {
  const mappedSlug = SYBIL_EXISTING_MODEL_LINKS[upstreamId] ?? toSybilSlug(upstreamId);
  const fullLower = upstreamId.toLowerCase();
  if (!MODEL_ALIASES[fullLower]) MODEL_ALIASES[fullLower] = mappedSlug;
  const slugLower = toSybilSlug(upstreamId);
  if (!MODEL_ALIASES[slugLower]) MODEL_ALIASES[slugLower] = mappedSlug;
}

for (const [upstreamId] of HACKCLUB_RAW_MODELS) {
  const hcSlug = toHackClubSlug(upstreamId);
  const fullLower = upstreamId.toLowerCase();
  if (!MODEL_ALIASES[fullLower]) MODEL_ALIASES[fullLower] = hcSlug;
  if (!MODEL_ALIASES[hcSlug]) MODEL_ALIASES[hcSlug] = hcSlug;
}

for (const [upstreamId] of LLMTR_RAW_MODELS) {
  const llmtrSlug = toLlmtrSlug(upstreamId);
  const fullLower = upstreamId.toLowerCase();
  if (!MODEL_ALIASES[fullLower]) MODEL_ALIASES[fullLower] = llmtrSlug;
  if (!MODEL_ALIASES[llmtrSlug]) MODEL_ALIASES[llmtrSlug] = llmtrSlug;
}

for (const [upstreamId] of VLMRUN_RAW_MODELS) {
  const vlmSlug = toVlmRunSlug(upstreamId);
  const fullLower = upstreamId.toLowerCase();
  if (!MODEL_ALIASES[fullLower]) MODEL_ALIASES[fullLower] = vlmSlug;
  if (!MODEL_ALIASES[vlmSlug]) MODEL_ALIASES[vlmSlug] = vlmSlug;
}

for (const [upstreamId] of BEATAPI_RAW_MODELS) {
  const baSlug = toBeatApiSlug(upstreamId);
  const fullLower = upstreamId.toLowerCase();
  if (!MODEL_ALIASES[fullLower]) MODEL_ALIASES[fullLower] = baSlug;
  if (!MODEL_ALIASES[baSlug]) MODEL_ALIASES[baSlug] = baSlug;
}

for (const [upstreamId] of ROUTEWAY_RAW_MODELS) {
  const rwSlug = toRoutewaySlug(upstreamId);
  const fullLower = upstreamId.toLowerCase();
  if (!MODEL_ALIASES[fullLower]) MODEL_ALIASES[fullLower] = rwSlug;
  if (!MODEL_ALIASES[rwSlug]) MODEL_ALIASES[rwSlug] = rwSlug;
}

for (const [upstreamId] of UNRESTRICTABLE_RAW_MODELS) {
  const urSlug = toUnrestrictableSlug(upstreamId);
  const fullLower = upstreamId.toLowerCase();
  if (!MODEL_ALIASES[fullLower]) MODEL_ALIASES[fullLower] = urSlug;
  if (!MODEL_ALIASES[urSlug]) MODEL_ALIASES[urSlug] = urSlug;
}

for (const [upstreamId] of FREEAI_RAW_MODELS) {
  const faSlug = toFreeAiSlug(upstreamId);
  const fullLower = upstreamId.toLowerCase();
  if (!MODEL_ALIASES[fullLower]) MODEL_ALIASES[fullLower] = faSlug;
  if (!MODEL_ALIASES[faSlug]) MODEL_ALIASES[faSlug] = faSlug;
}

for (const [upstreamId] of NOKEEP_RAW_MODELS) {
  const nkSlug = toNokeepSlug(upstreamId);
  const fullLower = upstreamId.toLowerCase();
  if (!MODEL_ALIASES[fullLower]) MODEL_ALIASES[fullLower] = nkSlug;
  if (!MODEL_ALIASES[nkSlug]) MODEL_ALIASES[nkSlug] = nkSlug;
}

/** Resolve user-supplied model id: "slug", "prorouter/slug", "provider/slug" or "prorouter/auto". */
export async function resolveModelInput(input: string): Promise<{ auto: boolean; slug: string; forcedProvider?: string }> {
  let raw = input.trim();
  if (raw === "prorouter/auto" || raw === "auto") return { auto: true, slug: "auto" };
  if (raw.startsWith("prorouter/")) raw = raw.slice(10);
  if (raw.startsWith("uno/")) raw = raw.slice(4); // legacy alias still accepted

  const lower = raw.toLowerCase();
  if (ModelProfileRegistry.has(lower)) return { auto: false, slug: lower };
  if (ModelProfileRegistry.has(raw)) return { auto: false, slug: raw };
  if (MODEL_ALIASES[lower]) {
    return { auto: false, slug: MODEL_ALIASES[lower] };
  }

  if (raw.includes("/")) {
    const idx = raw.indexOf("/");
    const maybeProvider = raw.slice(0, idx);
    const slug = raw.slice(idx + 1);
    const routingProviders = new Set([
      "prorouter-gateway",
      "openrouter",
      "requesty",
      "nabh",
      "groq",
      "sandbase",
      "sybil",
      "hackclub",
      "llmtr",
      "vlmrun",
      "beatapi",
      "routeway",
      "unrestrictable",
      "freeai",
      "nokeep",
      "grexlabs",
      "keyless-llm",
      "packet",
      "tokenrouter",
      "100milionseek",
      "cantrustai",
      "local-stub",
      "freemodels",
    ]);
    if (routingProviders.has(maybeProvider.toLowerCase())) {
      const aliasedSlug = MODEL_ALIASES[slug.toLowerCase()] ?? slug;
      return { auto: false, slug: aliasedSlug, forcedProvider: maybeProvider.toLowerCase() };
    }
    raw = slug;
  }

  const normalized = raw.toLowerCase().replace(/\s+/g, "-");
  if (MODEL_ALIASES[normalized]) {
    return { auto: false, slug: MODEL_ALIASES[normalized] };
  }
  if (normalized.includes("sonnet")) return { auto: false, slug: "claude-sonnet" };
  if (normalized.includes("opus")) return { auto: false, slug: "claude-opus" };
  if (normalized.includes("haiku")) return { auto: false, slug: "claude-sonnet" };

  return { auto: false, slug: raw };
}

export interface ModelContext {
  model: typeof models.$inferSelect;
  pricing: typeof modelPricing.$inferSelect | null;
  tier: PricingTierRow | null;
  caps: typeof modelCapabilities.$inferSelect | null;
  limits: typeof modelLimits.$inferSelect | null;
  pricingStatus?: string;
  canonicalModelId?: string | null;
}

const MODEL_CONTEXT_CACHE_TTL_MS = 30_000;
const modelContextCache = new Map<string, { value: ModelContext | null; expiresAt: number }>();

export async function loadModelContext(slug: string): Promise<ModelContext | null> {
  const lowerSlug = slug.toLowerCase();
  const now = Date.now();
  const cached = modelContextCache.get(lowerSlug);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }
  const db = await getDb();
  const rows = await db.select({ model: models, pricing: modelPricing, tier: pricingTiers, caps: modelCapabilities, limits: modelLimits }).from(models)
    .leftJoin(modelPricing, eq(modelPricing.modelId, models.id))
    .leftJoin(pricingTiers, eq(pricingTiers.slug, models.pricingTier))
    .leftJoin(modelCapabilities, eq(modelCapabilities.modelId, models.id))
    .leftJoin(modelLimits, eq(modelLimits.modelId, models.id))
    .where(or(
      eq(models.slug, slug),
      sql`lower(${models.slug}) = ${lowerSlug}`,
      sql`lower(${models.name}) = ${lowerSlug}`
    ));
  let r = rows[0];
  if (!r) {
    const profile = ModelProfileRegistry.get(slug) || ModelProfileRegistry.get(lowerSlug);
    if (profile) {
      const fallbackRows = await db.select({ model: models, pricing: modelPricing, tier: pricingTiers, caps: modelCapabilities, limits: modelLimits }).from(models)
        .leftJoin(modelPricing, eq(modelPricing.modelId, models.id))
        .leftJoin(pricingTiers, eq(pricingTiers.slug, models.pricingTier))
        .leftJoin(modelCapabilities, eq(modelCapabilities.modelId, models.id))
        .leftJoin(modelLimits, eq(modelLimits.modelId, models.id))
        .where(eq(models.slug, "deepseek-v4.1-flash-1017"));
      const baseRow = fallbackRows[0];

      const usdToInrRate = await getUsdToInrRate();
      const resolvedInr = resolveProfilePricingInr(profile, usdToInrRate);
      const inputPaise =
        !profile.isFree && resolvedInr.inputPerMillion === 0 && resolvedInr.outputPerMillion === 0
          ? usdToPaise(0.20, usdToInrRate)
          : resolvedInr.inputPerMillion;
      const outputPaise =
        !profile.isFree && resolvedInr.inputPerMillion === 0 && resolvedInr.outputPerMillion === 0
          ? usdToPaise(0.80, usdToInrRate)
          : resolvedInr.outputPerMillion;
      const cachedPaise = resolvedInr.cachedInputPerMillion ?? 0;

      const ctx: ModelContext = {
        model: {
          id: `profile-${profile.id}`,
          slug: profile.id,
          name: profile.name,
          description: profile.description,
          providerId: baseRow?.model.providerId ?? null,
          type: "chat",
          status: "active" as const,
          pricingStatus: profile.pricingStatus ?? "approved",
          canonicalModelId: profile.canonicalModelId ?? profile.id,
          isFree: profile.isFree,
          contextWindow: profile.contextWindow,
          maxOutputTokens: profile.maxOutputTokens,
          rank: profile.rank,
          popularity: profile.popularity,
          rating: 98,
          pricingTier: null,
          metadata: { category: profile.category },
          benchmarks: (profile.benchmarks ?? {}) as unknown as Record<string, unknown>,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        pricing: {
          id: `pricing-${profile.id}`,
          modelId: `profile-${profile.id}`,
          inputPerMillion: inputPaise,
          outputPerMillion: outputPaise,
          cachedInputPerMillion: cachedPaise,
          currency: "INR",
        },
        tier: null,
        caps: {
          modelId: `profile-${profile.id}`,
          modalities: profile.capabilities.vision === "supported" ? ["text", "image"] : ["text"],
          streaming: profile.capabilities.streaming === "supported",
          toolCalls: profile.capabilities.tool_calling === "supported",
          structuredOutputs: profile.capabilities.json_structured === "supported",
          reasoning: profile.capabilities.reasoning === "supported",
          vision: profile.capabilities.vision === "supported",
          imageGeneration: false,
          audio: false,
          jsonMode: true,
        },
        limits: {
          modelId: `profile-${profile.id}`,
          perMinute: 30,
          perHour: 300,
          perDay: 3000,
          concurrency: 5,
          queuePriority: 1,
        },
        pricingStatus: profile.pricingStatus ?? "approved",
        canonicalModelId: profile.canonicalModelId ?? profile.id,
      };
      modelContextCache.set(lowerSlug, { value: ctx, expiresAt: Date.now() + MODEL_CONTEXT_CACHE_TTL_MS });
      return ctx;
    }
    // Fallback alias lookup for catalog slugs not yet seeded in DB (e.g. Inferdex 7-day unlimited -free variants)
    const CATALOG_DB_FALLBACKS: Record<string, { target: string; forceFree?: boolean }> = {
      "deepseek-v4.1-flash-1214-batch-free": { target: "deepseek-v4.1-flash-1214-batch", forceFree: true },
      "deepseek-v4.1-flash-1214-flex-free": { target: "deepseek-v4.1-flash-1214", forceFree: true },
      "muse-ember-1.1-free": { target: "muse-ember-1.1", forceFree: true },
      "deepseek-v4-pro": { target: "deepseek-v4.1-flash-1214" },
      "deepseek-v4-pro-0813": { target: "deepseek-v4.1-flash-1214" },
    };
    const fb = CATALOG_DB_FALLBACKS[lowerSlug];
    if (fb && fb.target.toLowerCase() !== lowerSlug) {
      const fbCtx = await loadModelContext(fb.target);
      if (fbCtx) {
        const cloned: ModelContext = {
          ...fbCtx,
          model: {
            ...fbCtx.model,
            slug,
            isFree: fb.forceFree ? true : fbCtx.model.isFree,
          },
        };
        modelContextCache.set(lowerSlug, { value: cloned, expiresAt: Date.now() + MODEL_CONTEXT_CACHE_TTL_MS });
        return cloned;
      }
    }
    // Unknown models are rejected rather than silently routed to another model.
    modelContextCache.set(lowerSlug, { value: null, expiresAt: Date.now() + 10_000 });
    return null;
  }
  const ctx: ModelContext = {
    model: r.model,
    pricing: r.pricing,
    tier: r.tier,
    caps: r.caps,
    limits: r.limits,
    pricingStatus: (r.model as any).pricingStatus ?? "approved",
    canonicalModelId: (r.model as any).canonicalModelId ?? r.model.slug,
  };
  modelContextCache.set(lowerSlug, { value: ctx, expiresAt: Date.now() + MODEL_CONTEXT_CACHE_TTL_MS });
  return ctx;
}

const HYDRATE_CACHE_TTL_MS = 15_000;
const hydrateCandidatesCache = new Map<string, { value: RouteCandidate[]; expiresAt: number }>();

/** Hydrate routing candidates for a model from DB + latest health (short-TTL cached for 60 RPM bursts). */
export async function hydrateCandidates(
  modelId: string,
  forcedProvider?: string,
  requirements?: { tools?: boolean; reasoning?: boolean; vision?: boolean }
): Promise<RouteCandidate[]> {
  const cacheKey = `${modelId}|${forcedProvider ?? ""}|${requirements?.tools ? 1 : 0}|${requirements?.reasoning ? 1 : 0}|${requirements?.vision ? 1 : 0}`;
  const now = Date.now();
  const cached = hydrateCandidatesCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.value.map((c) => {
      const healthy = ProviderHealthMonitor.isAvailable(c.providerSlug);
      return c.health ? { ...c, health: { ...c.health, available: healthy && c.health.available } } : { ...c };
    });
  }
  const db = await getDb();
  const linkRows = await db.select({ link: modelProviders, provider: providers }).from(modelProviders)
    .innerJoin(providers, eq(providers.id, modelProviders.providerId))
    .where(eq(modelProviders.modelId, modelId));
  const modelRows = await db.select().from(models).where(eq(models.id, modelId));
  const model = modelRows[0];
  const pricingRows = await db.select().from(modelPricing).where(eq(modelPricing.modelId, modelId));
  const pricing = pricingRows[0];
  const tier = model?.pricingTier
    ? (await db.select().from(pricingTiers).where(eq(pricingTiers.slug, model.pricingTier)))[0] ?? null
    : null;
  const usdToInrRate = await getUsdToInrRate();
  const effective = model ? resolveEffectivePricing(model, pricing ?? null, tier, usdToInrRate) : null;
  const providerIds = linkRows.map((l) => l.provider.id);
  const healthRows = providerIds.length ? await db.select().from(providerHealth).where(inArray(providerHealth.providerId, providerIds)).orderBy(desc(providerHealth.checkedAt)) : [];
  const latestHealth = new Map<string, typeof providerHealth.$inferSelect>();
  for (const h of healthRows) if (!latestHealth.has(h.providerId)) latestHealth.set(h.providerId, h);

  if (linkRows.length === 0) {
    const cleanId = modelId.startsWith("profile-") ? modelId.slice(8) : modelId;
    const profile = ModelProfileRegistry.get(cleanId);
    if (profile) {
      const decision = IntelligentModelRouter.route(cleanId, {
        requiresTools: requirements?.tools,
        requiresReasoning: requirements?.reasoning,
      });
      const chain = decision?.fallbackChain ?? [];
      const allProviders = await db.select().from(providers);
      const providerBySlug = new Map(allProviders.map((p) => [p.slug, p]));
      const dynamicCandidates: RouteCandidate[] = [];

      const profilePricing = resolveProfilePricingInr(profile, usdToInrRate);

      for (let i = 0; i < chain.length; i++) {
        const backend = chain[i];
        if (forcedProvider && backend.provider !== forcedProvider) continue;
        const dbProvider = providerBySlug.get(backend.provider);
        if (!dbProvider) continue;
        if (requirements?.tools) {
          const providerSupportsTools = dbProvider.capabilities?.includes("tool_calls");
          const backendSupportsTools = backend.capabilities.tool_calling === "supported";
          if (!providerSupportsTools || !backendSupportsTools) continue;
        }
        const isHealthy = ProviderHealthMonitor.isAvailable(backend.provider);
        dynamicCandidates.push({
          linkId: `dyn-${backend.id}-${i}`,
          providerId: dbProvider.id,
          providerSlug: dbProvider.slug,
          providerName: dbProvider.name,
          upstreamModelId: backend.upstreamModelId,
          linkPriority: (i + 1) * 10,
          providerPriority: dbProvider.priority,
          providerStatus: isHealthy ? "active" : "degraded",
          linkStatus: "active",
          timeoutMs: dbProvider.timeoutMs,
          retryCount: dbProvider.retryCount,
          capabilities: dbProvider.capabilities ?? [],
          health: {
            available: isHealthy,
            latencyMs: 180 + i * 50,
            successRateBp: isHealthy ? 10000 : 5000,
            checkedAt: new Date(),
          },
          inputPerMillion: profilePricing.inputPerMillion,
          outputPerMillion: profilePricing.outputPerMillion,
          isFree: profile.isFree,
        });
      }
      if (dynamicCandidates.length > 0) {
        hydrateCandidatesCache.set(cacheKey, { value: dynamicCandidates, expiresAt: Date.now() + HYDRATE_CACHE_TTL_MS });
        return dynamicCandidates;
      }
    }
  }

  // A model-level tool_calls flag is not enough: every concrete upstream
  // provider candidate must also advertise native tool-call support. Without
  // this filter a model with a chat-only fallback (for example Nabh) could be
  // selected for a request that contains tools, and return ordinary text.
  const eligibleLinkRows = linkRows.filter((l) => {
    if (forcedProvider && l.provider.slug !== forcedProvider) return false;
    if (requirements?.tools && !l.provider.capabilities?.includes("tool_calls")) return false;
    if (requirements?.vision && !l.provider.capabilities?.includes("vision")) return false;
    return true;
  });

  const hydrated = eligibleLinkRows
    .map((l) => {
      const h = latestHealth.get(l.provider.id);
      return {
        linkId: l.link.id,
        providerId: l.provider.id,
        providerSlug: l.provider.slug,
        providerName: l.provider.name,
        upstreamModelId: l.link.providerModelId,
        linkPriority: l.link.priority,
        providerPriority: l.provider.priority,
        providerStatus: l.provider.status,
        linkStatus: l.link.status,
        timeoutMs: l.provider.timeoutMs,
        retryCount: l.provider.retryCount,
        capabilities: l.provider.capabilities ?? [],
        health: h ? { available: h.available, latencyMs: h.latencyMs, successRateBp: h.successRateBp, checkedAt: h.checkedAt } : null,
        inputPerMillion: effective?.pricing.inputPerMillion ?? 0,
        outputPerMillion: effective?.pricing.outputPerMillion ?? 0,
        isFree: model?.isFree ?? false,
      } satisfies RouteCandidate;
    });
  if (hydrateCandidatesCache.size > 5_000) {
    for (const [k, v] of hydrateCandidatesCache) {
      if (v.expiresAt <= Date.now()) hydrateCandidatesCache.delete(k);
    }
  }
  hydrateCandidatesCache.set(cacheKey, { value: hydrated, expiresAt: Date.now() + HYDRATE_CACHE_TTL_MS });
  return hydrated;
}

// ── ProRouter Gateway Key Pool (Loaded securely from process.env) ──
function getBackendGatewayPool(): string[] {
  const envVal = process.env.PROVIDER_PROROUTER_GATEWAY_API_KEY || process.env.PROROUTER_GATEWAY_KEYS || "";
  if (!envVal.trim()) return [];
  return envVal
    .split(/[\s,;\n]+/)
    .map((k) => k.trim())
    .filter(Boolean);
}

let backendPoolIndex = 0;
export function getBackendGatewayKey(): string | undefined {
  const pool = getBackendGatewayPool();
  if (pool.length === 0) return process.env.PROVIDER_PROROUTER_GATEWAY_API_KEY;
  const key = pool[backendPoolIndex % pool.length];
  backendPoolIndex = (backendPoolIndex + 1) % pool.length;
  return key;
}

function getBackendRequestyPool(): string[] {
  const envVal = process.env.PROVIDER_REQUESTY_API_KEY || "";
  if (!envVal.trim()) return [];
  return envVal
    .split(/[\s,;\n]+/)
    .map((k) => k.trim())
    .filter(Boolean);
}

let backendRequestyPoolIndex = 0;
export function getBackendRequestyKey(): string | undefined {
  const pool = getBackendRequestyPool();
  if (pool.length === 0) return undefined;
  const key = pool[backendRequestyPoolIndex % pool.length];
  backendRequestyPoolIndex = (backendRequestyPoolIndex + 1) % pool.length;
  return key;
}

function getBackendGroqPool(): string[] {
  const envVal = process.env.GROQ_API_KEY || "";
  if (!envVal.trim()) return [];
  return envVal
    .split(/[\s,;\n]+/)
    .map((k) => k.trim())
    .filter(Boolean);
}

let backendGroqPoolIndex = 0;
export function getBackendGroqKey(): string | undefined {
  const pool = getBackendGroqPool();
  if (pool.length === 0) return process.env.GROQ_API_KEY;
  const key = pool[backendGroqPoolIndex % pool.length];
  backendGroqPoolIndex = (backendGroqPoolIndex + 1) % pool.length;
  return key;
}

function getBackendOpenRouterPool(): string[] {
  const envVal = process.env.PROVIDER_OPENROUTER_API_KEY || "";
  if (!envVal.trim()) return [];
  return envVal
    .split(/[\s,;\n]+/)
    .map((k) => k.trim())
    .filter(Boolean);
}

function getBackendNabhPool(): string[] {
  const envVal = process.env.PROVIDER_NABH_API_KEY || "";
  if (!envVal.trim()) return [];
  return envVal
    .split(/[\s,;\n]+/)
    .map((k) => k.trim())
    .filter(Boolean);
}

let backendNabhPoolIndex = 0;
export function getBackendNabhKey(): string | undefined {
  const pool = getBackendNabhPool();
  if (pool.length === 0) return process.env.PROVIDER_NABH_API_KEY;
  const key = pool[backendNabhPoolIndex % pool.length];
  backendNabhPoolIndex = (backendNabhPoolIndex + 1) % pool.length;
  return key;
}

let backendOpenRouterPoolIndex = 0;
export function getBackendOpenRouterKey(): string | undefined {
  const pool = getBackendOpenRouterPool();
  if (pool.length === 0) return process.env.PROVIDER_OPENROUTER_API_KEY;
  const key = pool[backendOpenRouterPoolIndex % pool.length];
  backendOpenRouterPoolIndex = (backendOpenRouterPoolIndex + 1) % pool.length;
  return key;
}

function getBackendOpenAIPool(): string[] {
  const envVal = process.env.PROVIDER_OPENAI_API_KEY || process.env.OPENAI_API_KEY || env.openaiApiKey || "";
  if (!envVal.trim()) return [];
  return envVal
    .split(/[\s,;\n]+/)
    .map((k) => k.trim())
    .filter(Boolean);
}

let backendOpenAIPoolIndex = 0;
export function getBackendOpenAIKey(): string | undefined {
  const pool = getBackendOpenAIPool();
  if (pool.length === 0) return process.env.PROVIDER_OPENAI_API_KEY || process.env.OPENAI_API_KEY || env.openaiApiKey;
  const key = pool[backendOpenAIPoolIndex % pool.length];
  backendOpenAIPoolIndex = (backendOpenAIPoolIndex + 1) % pool.length;
  return key;
}

const ENV_KEY_MAP: Record<string, string | undefined> = {
  "prorouter-gateway": process.env.PROVIDER_PROROUTER_GATEWAY_API_KEY,
  openai: getBackendOpenAIKey(),
  groq: env.groqApiKey,
  mistral: env.mistralApiKey,
  anthropic: env.anthropicApiKey,
  openrouter: process.env.PROVIDER_OPENROUTER_API_KEY,
  requesty: process.env.PROVIDER_REQUESTY_API_KEY,
  nabh: process.env.PROVIDER_NABH_API_KEY,
};

/** Slugs that always require a server-side credential. */
const REQUIRES_API_KEY = new Set([
  "prorouter-gateway",
  "requesty",
  "groq",
  "openrouter",
  "nabh",
  "openai",
  "anthropic",
  "mistral",
  "cantrustai",
  "100milionseek",
  "tokenrouter",
  "packet",
  "sandbase",
  "sybil",
  "hackclub",
  "llmtr",
  "beatapi",
  "routeway",
  "unrestrictable",
  "nokeep",
]);

const credentialCursor = new Map<string, number>();
const pipelineKeyCooldownMap = new Map<string, number>();
const pipelineHostCooldownMap = new Map<string, number>();

function markPipelineKeyCooldown(providerSlug: string, key: string | undefined, ms: number): void {
  if (!key) return;
  pipelineKeyCooldownMap.set(`${providerSlug}:${key}`, Date.now() + ms);
}

function isPipelineKeyCoolingDown(providerSlug: string, key: string): boolean {
  return (pipelineKeyCooldownMap.get(`${providerSlug}:${key}`) ?? 0) > Date.now();
}

function markPipelineHostDown(providerSlug: string, ms = 120_000): void {
  pipelineHostCooldownMap.set(providerSlug, Date.now() + ms);
}

function isPipelineHostDown(providerSlug: string): boolean {
  return (pipelineHostCooldownMap.get(providerSlug) ?? 0) > Date.now();
}

function isHostUnreachableError(pErr: ProviderError): boolean {
  const m = (pErr.message || "").toLowerCase();
  return (
    pErr.httpStatus === 0 &&
    (m.includes("enotfound") || m.includes("econnrefused") || m.includes("eai_again") || m.includes("fetch failed"))
  );
}

const PROVIDER_CACHE_TTL_MS = 60_000;
const providerRowCache = new Map<string, { value: typeof providers.$inferSelect; expiresAt: number }>();
const decryptedCredsCache = new Map<string, { keys: string[]; expiresAt: number }>();

async function getDecryptedDbCredentials(providerId: string): Promise<string[]> {
  const now = Date.now();
  const cached = decryptedCredsCache.get(providerId);
  if (cached && cached.expiresAt > now) {
    return cached.keys;
  }
  const out: string[] = [];
  try {
    const db = await getDb();
    const creds = await db
      .select()
      .from(providerCredentials)
      .where(and(eq(providerCredentials.providerId, providerId), eq(providerCredentials.active, true)));
    for (const cred of creds) {
      try {
        const decrypted = decryptSecret(cred.ciphertext, cred.iv, cred.authTag ?? "");
        if (decrypted && !out.includes(decrypted)) out.push(decrypted);
      } catch {
        // ignore decrypt failure
      }
    }
    decryptedCredsCache.set(providerId, { keys: out, expiresAt: now + PROVIDER_CACHE_TTL_MS });
  } catch {
    // db fallback
  }
  return out;
}

async function getCachedProviderRow(providerId: string): Promise<typeof providers.$inferSelect | undefined> {
  const now = Date.now();
  const cached = providerRowCache.get(providerId);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }
  const db = await getDb();
  const providerRows = await db.select().from(providers).where(eq(providers.id, providerId));
  const provider = providerRows[0];
  if (provider) {
    providerRowCache.set(providerId, { value: provider, expiresAt: now + PROVIDER_CACHE_TTL_MS });
  }
  return provider;
}

/** Get ordered candidate key pool for in-request rotation and retries. */
export async function getCandidateKeyPool(candidate: RouteCandidate): Promise<string[]> {
  const keys: string[] = [];

  const dbCreds = await getDecryptedDbCredentials(candidate.providerId);
  if (dbCreds.length > 0) {
    const start = (credentialCursor.get(candidate.providerId) ?? 0) % dbCreds.length;
    credentialCursor.set(candidate.providerId, start + 1);
    for (let offset = 0; offset < dbCreds.length; offset++) {
      const k = dbCreds[(start + offset) % dbCreds.length]!;
      if (!keys.includes(k)) keys.push(k);
    }
  }

  let envPool: string[] = [];
  if (candidate.providerSlug === "prorouter-gateway") {
    envPool = getBackendGatewayPool();
    if (envPool.length === 0 && process.env.PROVIDER_PROROUTER_GATEWAY_API_KEY) {
      envPool = [process.env.PROVIDER_PROROUTER_GATEWAY_API_KEY];
    }
  } else if (candidate.providerSlug === "openai") {
    envPool = getBackendOpenAIPool();
  } else if (candidate.providerSlug === "requesty") {
    envPool = getBackendRequestyPool();
  } else if (candidate.providerSlug === "groq") {
    envPool = getBackendGroqPool();
  } else if (candidate.providerSlug === "openrouter") {
    envPool = getBackendOpenRouterPool();
  } else if (candidate.providerSlug === "nabh") {
    envPool = getBackendNabhPool();
  } else if (candidate.providerSlug === "aihorde") {
    envPool = [process.env.PROVIDER_AIHORDE_API_KEY || "0000000000"];
  } else if (candidate.providerSlug === "ovh-kepler") {
    const k = process.env.PROVIDER_OVH_API_KEY?.trim();
    if (k) envPool = [k];
  } else if (candidate.providerSlug === "blockrun") {
    const k = process.env.PROVIDER_BLOCKRUN_API_KEY?.trim();
    if (k) envPool = [k];
  } else if (candidate.providerSlug === "cantrustai") {
    const k = process.env.PROVIDER_CANTRUST_API_KEY?.trim();
    if (k) envPool = [k];
  } else if (candidate.providerSlug === "100milionseek") {
    const raw = process.env.PROVIDER_100MILIONSEEK_API_KEY?.trim();
    if (raw) envPool = raw.split(/[\s,;\n]+/).map((k) => k.trim()).filter(Boolean);
  } else if (candidate.providerSlug === "tokenrouter") {
    const raw = process.env.PROVIDER_TOKENROUTER_API_KEY?.trim();
    if (raw) envPool = raw.split(/[\s,;\n]+/).map((k) => k.trim()).filter(Boolean);
  } else if (candidate.providerSlug === "packet") {
    const raw = process.env.PROVIDER_PACKET_API_KEY?.trim();
    if (raw) envPool = raw.split(/[\s,;\n]+/).map((k) => k.trim()).filter(Boolean);
  } else if (candidate.providerSlug === "sandbase") {
    const raw = process.env.PROVIDER_SANDBASE_API_KEY?.trim();
    if (raw) envPool = raw.split(/[\s,;\n]+/).map((k) => k.trim()).filter(Boolean);
  } else if (candidate.providerSlug === "sybil") {
    const raw = process.env.PROVIDER_SYBIL_API_KEY?.trim();
    if (raw) envPool = raw.split(/[\s,;\n]+/).map((k) => k.trim()).filter(Boolean);
  } else if (candidate.providerSlug === "hackclub") {
    const raw = process.env.PROVIDER_HACKCLUB_API_KEY?.trim();
    if (raw) envPool = raw.split(/[\s,;\n]+/).map((k) => k.trim()).filter(Boolean);
  } else if (candidate.providerSlug === "llmtr") {
    const raw = process.env.PROVIDER_LLMTR_API_KEY?.trim();
    if (raw) envPool = raw.split(/[\s,;\n]+/).map((k) => k.trim()).filter(Boolean);
  } else if (candidate.providerSlug === "vlmrun") {
    const raw = process.env.PROVIDER_VLMRUN_API_KEY?.trim();
    if (raw) envPool = raw.split(/[\s,;\n]+/).map((k) => k.trim()).filter(Boolean);
  } else if (candidate.providerSlug === "beatapi") {
    const raw = process.env.PROVIDER_BEATAPI_API_KEY?.trim();
    if (raw) envPool = raw.split(/[\s,;\n]+/).map((k) => k.trim()).filter(Boolean);
  } else if (candidate.providerSlug === "routeway") {
    const raw = process.env.PROVIDER_ROUTEWAY_API_KEY?.trim();
    if (raw) envPool = raw.split(/[\s,;\n]+/).map((k) => k.trim()).filter(Boolean);
  } else if (candidate.providerSlug === "unrestrictable") {
    const raw = process.env.PROVIDER_UNRESTRICTABLE_API_KEY?.trim();
    if (raw) envPool = raw.split(/[\s,;\n]+/).map((k) => k.trim()).filter(Boolean);
  } else if (candidate.providerSlug === "freeai") {
    const raw = process.env.PROVIDER_FREEAI_API_KEY?.trim();
    if (raw) envPool = raw.split(/[\s,;\n]+/).map((k) => k.trim()).filter(Boolean);
  } else if (candidate.providerSlug === "inferdex") {
    const raw = process.env.PROVIDER_INFERDEX_API_KEY?.trim();
    if (raw) envPool = raw.split(/[\s,;\n]+/).map((k) => k.trim()).filter(Boolean);
  } else if (candidate.providerSlug === "inferbase") {
    const raw = process.env.PROVIDER_INFERBASE_API_KEY?.trim();
    if (raw) envPool = raw.split(/[\s,;\n]+/).map((k) => k.trim()).filter(Boolean);
  } else if (candidate.providerSlug === "freeaicom") {
    const raw = process.env.PROVIDER_FREEAICOM_API_KEY?.trim();
    if (raw) envPool = raw.split(/[\s,;\n]+/).map((k) => k.trim()).filter(Boolean);
  } else if (candidate.providerSlug === "nokeep") {
    const raw = process.env.PROVIDER_NOKEEP_API_KEY?.trim();
    if (raw) envPool = raw.split(/[\s,;\n]+/).map((k) => k.trim()).filter(Boolean);
  } else if (candidate.providerSlug === "grexlabs") {
    const raw = process.env.PROVIDER_GREXLABS_API_KEY?.trim();
    if (raw) envPool = raw.split(/[\s,;\n]+/).map((k) => k.trim()).filter(Boolean);
  } else if (candidate.providerSlug === "keyless-llm") {
    const raw = process.env.PROVIDER_KEYLESS_LLM_API_KEY?.trim();
    if (raw) envPool = raw.split(/[\s,;\n]+/).map((k) => k.trim()).filter(Boolean);
  } else if (ENV_KEY_MAP[candidate.providerSlug]) {
    envPool = [ENV_KEY_MAP[candidate.providerSlug]!];
  }

  if (envPool.length > 0) {
    let poolIndex = 0;
    if (candidate.providerSlug === "prorouter-gateway") {
      poolIndex = backendPoolIndex;
      backendPoolIndex = (backendPoolIndex + 1) % envPool.length;
    } else if (candidate.providerSlug === "openai") {
      poolIndex = backendOpenAIPoolIndex;
      backendOpenAIPoolIndex = (backendOpenAIPoolIndex + 1) % envPool.length;
    } else if (candidate.providerSlug === "requesty") {
      poolIndex = backendRequestyPoolIndex;
      backendRequestyPoolIndex = (backendRequestyPoolIndex + 1) % envPool.length;
    } else if (candidate.providerSlug === "groq") {
      poolIndex = backendGroqPoolIndex;
      backendGroqPoolIndex = (backendGroqPoolIndex + 1) % envPool.length;
    } else if (candidate.providerSlug === "openrouter") {
      poolIndex = backendOpenRouterPoolIndex;
      backendOpenRouterPoolIndex = (backendOpenRouterPoolIndex + 1) % envPool.length;
    } else if (candidate.providerSlug === "nabh") {
      poolIndex = backendNabhPoolIndex;
      backendNabhPoolIndex = (backendNabhPoolIndex + 1) % envPool.length;
    } else if (envPool.length > 1) {
      poolIndex = nextPoolIndex(candidate.providerSlug, envPool.length);
    }
    for (let i = 0; i < envPool.length; i++) {
      const k = envPool[(poolIndex + i) % envPool.length];
      if (k && !keys.includes(k)) keys.push(k);
    }
  }

  const active = keys.filter((k) => !isPipelineKeyCoolingDown(candidate.providerSlug, k));
  return active.length > 0 ? active : keys;
}

const dynamicPoolCursors = new Map<string, number>();

function nextPoolIndex(slug: string, len: number): number {
  const idx = (dynamicPoolCursors.get(slug) ?? 0) % len;
  dynamicPoolCursors.set(slug, (idx + 1) % len);
  return idx;
}

/** Build an adapter with decrypted credentials (secrets never leave the server). */
export async function getAdapter(candidate: RouteCandidate, apiKeyOverride?: string): Promise<ProviderAdapter> {
  const provider = await getCachedProviderRow(candidate.providerId);
  if (!provider) throw new ApiError("provider_unavailable", "Provider configuration missing.");

  let apiKey: string | undefined = apiKeyOverride;
  if (!apiKey) {
    const dbCreds = await getDecryptedDbCredentials(candidate.providerId);
    if (dbCreds.length > 0) {
      const start = (credentialCursor.get(candidate.providerId) ?? 0) % dbCreds.length;
      credentialCursor.set(candidate.providerId, start + 1);
      apiKey = dbCreds[start];
    }

    if (candidate.providerSlug === "prorouter-gateway") {
      apiKey = getBackendGatewayKey() || apiKey;
    } else if (candidate.providerSlug === "openai") {
      apiKey = getBackendOpenAIKey() || apiKey;
    } else if (candidate.providerSlug === "requesty") {
      apiKey = getBackendRequestyKey() || apiKey;
    } else if (candidate.providerSlug === "groq") {
      apiKey = getBackendGroqKey() || apiKey;
    } else if (candidate.providerSlug === "openrouter") {
      apiKey = getBackendOpenRouterKey() || apiKey;
    } else if (candidate.providerSlug === "nabh") {
      apiKey = getBackendNabhKey() || apiKey;
    } else if (candidate.providerSlug === "aihorde") {
      apiKey = process.env.PROVIDER_AIHORDE_API_KEY || apiKey || "0000000000";
    } else if (candidate.providerSlug === "ovh-kepler") {
      apiKey = process.env.PROVIDER_OVH_API_KEY?.trim() || apiKey;
    } else if (candidate.providerSlug === "blockrun") {
      apiKey = process.env.PROVIDER_BLOCKRUN_API_KEY?.trim() || apiKey;
    } else if (candidate.providerSlug === "cantrustai") {
      apiKey = process.env.PROVIDER_CANTRUST_API_KEY?.trim() || apiKey;
    } else if (candidate.providerSlug === "100milionseek") {
      const pool = (process.env.PROVIDER_100MILIONSEEK_API_KEY || "")
        .split(/[\s,;\n]+/)
        .map((k) => k.trim())
        .filter(Boolean);
      apiKey = pool[0] || apiKey;
    } else if (candidate.providerSlug === "tokenrouter") {
      const pool = (process.env.PROVIDER_TOKENROUTER_API_KEY || "")
        .split(/[\s,;\n]+/)
        .map((k) => k.trim())
        .filter(Boolean);
      apiKey = pool[0] || apiKey;
    } else if (candidate.providerSlug === "packet") {
      const pool = (process.env.PROVIDER_PACKET_API_KEY || "")
        .split(/[\s,;\n]+/)
        .map((k) => k.trim())
        .filter(Boolean);
      apiKey = pool[0] || apiKey;
    } else if (candidate.providerSlug === "sandbase") {
      const pool = (process.env.PROVIDER_SANDBASE_API_KEY || "")
        .split(/[\s,;\n]+/)
        .map((k) => k.trim())
        .filter(Boolean);
      apiKey = pool[0] || apiKey;
    } else if (candidate.providerSlug === "sybil") {
      const pool = (process.env.PROVIDER_SYBIL_API_KEY || "")
        .split(/[\s,;\n]+/)
        .map((k) => k.trim())
        .filter(Boolean);
      apiKey = (pool.length > 0 ? pool[nextPoolIndex("sybil", pool.length)] : undefined) || apiKey;
    } else if (candidate.providerSlug === "hackclub") {
      const pool = (process.env.PROVIDER_HACKCLUB_API_KEY || "")
        .split(/[\s,;\n]+/)
        .map((k) => k.trim())
        .filter(Boolean);
      apiKey = pool[0] || apiKey;
    } else if (candidate.providerSlug === "llmtr") {
      const pool = (process.env.PROVIDER_LLMTR_API_KEY || "")
        .split(/[\s,;\n]+/)
        .map((k) => k.trim())
        .filter(Boolean);
      apiKey = pool[0] || apiKey;
    } else if (candidate.providerSlug === "vlmrun") {
      const pool = (process.env.PROVIDER_VLMRUN_API_KEY || "")
        .split(/[\s,;\n]+/)
        .map((k) => k.trim())
        .filter(Boolean);
      apiKey = pool[0] || apiKey;
    } else if (candidate.providerSlug === "beatapi") {
      const pool = (process.env.PROVIDER_BEATAPI_API_KEY || "")
        .split(/[\s,;\n]+/)
        .map((k) => k.trim())
        .filter(Boolean);
      apiKey = pool[0] || apiKey;
    } else if (candidate.providerSlug === "routeway") {
      const pool = (process.env.PROVIDER_ROUTEWAY_API_KEY || "")
        .split(/[\s,;\n]+/)
        .map((k) => k.trim())
        .filter(Boolean);
      apiKey = pool[0] || apiKey;
    } else if (candidate.providerSlug === "unrestrictable") {
      const pool = (process.env.PROVIDER_UNRESTRICTABLE_API_KEY || "")
        .split(/[\s,;\n]+/)
        .map((k) => k.trim())
        .filter(Boolean);
      apiKey = pool[0] || apiKey;
    } else if (candidate.providerSlug === "freeai") {
      const pool = (process.env.PROVIDER_FREEAI_API_KEY || "")
        .split(/[\s,;\n]+/)
        .map((k) => k.trim())
        .filter(Boolean);
      apiKey = (pool.length > 0 ? pool[nextPoolIndex("freeai", pool.length)] : undefined) || apiKey;
    } else if (candidate.providerSlug === "inferdex") {
      const pool = (process.env.PROVIDER_INFERDEX_API_KEY || "")
        .split(/[\s,;\n]+/)
        .map((k) => k.trim())
        .filter(Boolean);
      apiKey = (pool.length > 0 ? pool[nextPoolIndex("inferdex", pool.length)] : undefined) || apiKey;
    } else if (candidate.providerSlug === "inferbase") {
      const pool = (process.env.PROVIDER_INFERBASE_API_KEY || "")
        .split(/[\s,;\n]+/)
        .map((k) => k.trim())
        .filter(Boolean);
      apiKey = (pool.length > 0 ? pool[nextPoolIndex("inferbase", pool.length)] : undefined) || apiKey;
    } else if (candidate.providerSlug === "freeaicom") {
      const pool = (process.env.PROVIDER_FREEAICOM_API_KEY || "")
        .split(/[\s,;\n]+/)
        .map((k) => k.trim())
        .filter(Boolean);
      apiKey = (pool.length > 0 ? pool[nextPoolIndex("freeaicom", pool.length)] : undefined) || apiKey;
    } else if (candidate.providerSlug === "nokeep") {
      const pool = (process.env.PROVIDER_NOKEEP_API_KEY || "")
        .split(/[\s,;\n]+/)
        .map((k) => k.trim())
        .filter(Boolean);
      apiKey = pool[0] || apiKey;
    } else if (candidate.providerSlug === "grexlabs") {
      const pool = (process.env.PROVIDER_GREXLABS_API_KEY || "")
        .split(/[\s,;\n]+/)
        .map((k) => k.trim())
        .filter(Boolean);
      apiKey = pool[0] || apiKey;
    } else if (candidate.providerSlug === "keyless-llm") {
      const pool = (process.env.PROVIDER_KEYLESS_LLM_API_KEY || "")
        .split(/[\s,;\n]+/)
        .map((k) => k.trim())
        .filter(Boolean);
      apiKey = pool[0] || apiKey;
    } else if (!apiKey) {
      apiKey = ENV_KEY_MAP[candidate.providerSlug];
    }
  }

  if (!apiKey && REQUIRES_API_KEY.has(candidate.providerSlug)) {
    throw new ProviderError(candidate.providerSlug, "no_credential", "No API key configured for this provider.", 503);
  }

  let endpointUrl = provider.endpointUrl;
  let timeoutMs = candidate.timeoutMs;

  if (candidate.providerSlug === "ovh-kepler" && process.env.PROVIDER_OVH_BASE_URL) {
    endpointUrl = process.env.PROVIDER_OVH_BASE_URL;
  } else if (candidate.providerSlug === "blockrun" && process.env.PROVIDER_BLOCKRUN_BASE_URL) {
    endpointUrl = process.env.PROVIDER_BLOCKRUN_BASE_URL;
  } else if (candidate.providerSlug === "cantrustai" && process.env.PROVIDER_CANTRUST_BASE_URL) {
    endpointUrl = process.env.PROVIDER_CANTRUST_BASE_URL;
  } else if (candidate.providerSlug === "100milionseek" && process.env.PROVIDER_100MILIONSEEK_BASE_URL) {
    endpointUrl = process.env.PROVIDER_100MILIONSEEK_BASE_URL;
  } else if (candidate.providerSlug === "tokenrouter" && process.env.PROVIDER_TOKENROUTER_BASE_URL) {
    endpointUrl = process.env.PROVIDER_TOKENROUTER_BASE_URL;
  } else if (candidate.providerSlug === "packet" && process.env.PROVIDER_PACKET_BASE_URL) {
    endpointUrl = process.env.PROVIDER_PACKET_BASE_URL;
  } else if (candidate.providerSlug === "sandbase" && process.env.PROVIDER_SANDBASE_BASE_URL) {
    endpointUrl = process.env.PROVIDER_SANDBASE_BASE_URL;
  } else if (candidate.providerSlug === "sybil" && process.env.PROVIDER_SYBIL_BASE_URL) {
    endpointUrl = process.env.PROVIDER_SYBIL_BASE_URL;
  } else if (candidate.providerSlug === "hackclub") {
    endpointUrl = process.env.PROVIDER_HACKCLUB_BASE_URL || endpointUrl || HACKCLUB_DEFAULT_BASE_URL;
  } else if (candidate.providerSlug === "llmtr") {
    endpointUrl = process.env.PROVIDER_LLMTR_BASE_URL || endpointUrl || LLMTR_DEFAULT_BASE_URL;
  } else if (candidate.providerSlug === "vlmrun") {
    endpointUrl = process.env.PROVIDER_VLMRUN_BASE_URL || endpointUrl || VLMRUN_DEFAULT_BASE_URL;
  } else if (candidate.providerSlug === "beatapi") {
    endpointUrl = process.env.PROVIDER_BEATAPI_BASE_URL || endpointUrl || BEATAPI_DEFAULT_BASE_URL;
  } else if (candidate.providerSlug === "routeway") {
    endpointUrl = process.env.PROVIDER_ROUTEWAY_BASE_URL || endpointUrl || ROUTEWAY_DEFAULT_BASE_URL;
  } else if (candidate.providerSlug === "unrestrictable") {
    endpointUrl = process.env.PROVIDER_UNRESTRICTABLE_BASE_URL || endpointUrl || UNRESTRICTABLE_DEFAULT_BASE_URL;
  } else if (candidate.providerSlug === "freeai") {
    endpointUrl = process.env.PROVIDER_FREEAI_BASE_URL || endpointUrl || FREEAI_DEFAULT_BASE_URL;
  } else if (candidate.providerSlug === "nokeep") {
    endpointUrl = process.env.PROVIDER_NOKEEP_BASE_URL || endpointUrl || NOKEEP_DEFAULT_BASE_URL;
  } else if (candidate.providerSlug === "grexlabs") {
    endpointUrl = process.env.PROVIDER_GREXLABS_BASE_URL || endpointUrl || GREXLABS_DEFAULT_BASE_URL;
  } else if (candidate.providerSlug === "keyless-llm") {
    endpointUrl = process.env.PROVIDER_KEYLESS_LLM_BASE_URL || endpointUrl || KEYLESS_LLM_DEFAULT_BASE_URL;
  } else if (candidate.providerSlug === "aihorde" && process.env.PROVIDER_AIHORDE_BASE_URL) {
    endpointUrl = process.env.PROVIDER_AIHORDE_BASE_URL;
  } else if (candidate.providerSlug === "openai") {
    if (process.env.PROVIDER_OPENAI_BASE_URL) {
      endpointUrl = process.env.PROVIDER_OPENAI_BASE_URL;
    }
  } else if (candidate.providerSlug === "prorouter-gateway") {
    if (process.env.PROVIDER_PROROUTER_GATEWAY_BASE_URL) {
      endpointUrl = process.env.PROVIDER_PROROUTER_GATEWAY_BASE_URL;
    }
    const envTimeout = Number(process.env.PROVIDER_PROROUTER_GATEWAY_TIMEOUT_MS);
    if (!Number.isNaN(envTimeout) && envTimeout > 0) {
      timeoutMs = Math.max(timeoutMs, envTimeout);
    }
  }

  return createAdapter(provider.adapterType, {
    providerSlug: candidate.providerSlug,
    endpointUrl,
    apiKey,
    timeoutMs,
  });
}

export interface ExecutionResult {
  content: string;
  reasoningContent?: string;
  toolCalls: unknown[];
  finishReason: string;
  usage: Usage;
  usageSource: UsageSource;
  providerSlug: string;
  providerId: string;
  providerModelId: string;
  attempts: Array<{
    providerId: string;
    providerSlug: string;
    providerModelId?: string;
    status: string;
    httpStatus: number | null;
    latencyMs: number;
    retryReason?: string | null;
    error: string | null;
  }>;
}

/** Non-streaming execution with provider fallback (§54) and in-request key rotation. */
export async function executeChat(decision: RouteDecision, params: AdapterChatParams, signal?: AbortSignal): Promise<ExecutionResult> {
  const chain = [decision.primary, ...decision.fallbackChain];
  const attempts: ExecutionResult["attempts"] = [];
  let lastError: ProviderError | null = null;
  for (let i = 0; i < chain.length; i++) {
    const candidate = chain[i];
    if (candidate.providerSlug === "nokeep" && !isUncensoredModelSlug(params.model || decision.primary.upstreamModelId)) {
      continue;
    }
    if (signal?.aborted) {
      throw new ProviderError(candidate.providerSlug, "client_aborted", "Client disconnected", 499, false);
    }
    if (isPipelineHostDown(candidate.providerSlug) && i < chain.length - 1) {
      continue;
    }
    const keyPool = await getCandidateKeyPool(candidate);
    const keysToTry = keyPool.length > 0 ? keyPool.slice(0, 25) : [undefined];
    let effectiveUpstreamModel = candidate.upstreamModelId;

    let candidateFailed = false;
    for (let kIdx = 0; kIdx < keysToTry.length; kIdx++) {
      const currentApiKey = keysToTry[kIdx];
      const startedAt = Date.now();
      try {
        const adapter = await getAdapter(candidate, currentApiKey);
        const result = await adapter.chat({ ...params, model: effectiveUpstreamModel }, signal);
        ProviderHealthMonitor.recordSuccess({
          backendId: candidate.providerSlug,
          provider: candidate.providerSlug,
          latencyMs: Date.now() - startedAt,
        });
        attempts.push({ providerId: candidate.providerId, providerSlug: candidate.providerSlug, providerModelId: effectiveUpstreamModel, status: "success", httpStatus: 200, latencyMs: Date.now() - startedAt, error: null });
        return { ...result, providerSlug: candidate.providerSlug, providerId: candidate.providerId, providerModelId: effectiveUpstreamModel, attempts };
      } catch (err) {
        if (signal?.aborted) {
          throw new ProviderError(candidate.providerSlug, "client_aborted", "Client disconnected", 499, false);
        }
        const pErr = err instanceof ProviderError ? err : new ProviderError(candidate.providerSlug, "unknown", (err as Error).message, 500);
        const lowerMsg = (pErr.message || "").toLowerCase();
        const isClientSchemaError =
          pErr.httpStatus === 400 &&
          (lowerMsg.includes("invalid json") ||
            lowerMsg.includes("malformed") ||
            lowerMsg.includes("invalid_request_error") ||
            lowerMsg.includes("schema") ||
            lowerMsg.includes("messages[") ||
            lowerMsg.includes("maximum context length") ||
            lowerMsg.includes("context_length_exceeded"));
        lastError = isClientSchemaError
          ? new ProviderError(pErr.providerSlug, pErr.code, pErr.message, 400, false)
          : pErr;
        if (!isClientSchemaError) {
          ProviderHealthMonitor.recordFailure({
            backendId: candidate.providerSlug,
            provider: candidate.providerSlug,
            error: pErr.code,
            status: pErr.httpStatus || pErr.code,
            latencyMs: Date.now() - startedAt,
          });
        }
        attempts.push({ providerId: candidate.providerId, providerSlug: candidate.providerSlug, providerModelId: effectiveUpstreamModel, status: "failed", httpStatus: pErr.httpStatus || null, latencyMs: Date.now() - startedAt, retryReason: pErr.code, error: pErr.message });

        if (isClientSchemaError) {
          candidateFailed = true;
          break;
        }

        if (isHostUnreachableError(pErr)) {
          markPipelineHostDown(candidate.providerSlug, 120_000);
          candidateFailed = true;
          break;
        }

        if (pErr.httpStatus === 401 || pErr.httpStatus === 403) markPipelineKeyCooldown(candidate.providerSlug, currentApiKey, 86_400_000);
        else if (pErr.httpStatus === 429) markPipelineKeyCooldown(candidate.providerSlug, currentApiKey, 60_000);

        const canTryNextKey =
          kIdx < keysToTry.length - 1 &&
          (pErr.httpStatus === 401 ||
            pErr.httpStatus === 402 ||
            pErr.httpStatus === 403 ||
            pErr.httpStatus === 408 ||
            pErr.httpStatus === 429 ||
            (pErr.httpStatus !== null && pErr.httpStatus >= 500));
        if (!canTryNextKey) {
          candidateFailed = true;
          break;
        }
      }
    }
    if (candidateFailed && !lastError?.retryable) {
      break;
    }
  }
  const ovhCandidate = chain.find((c) => c.providerSlug === "ovh-kepler");
  if (!process.env.VITEST && ovhCandidate && !signal?.aborted && lastError && lastError.httpStatus !== 400 && !isHostUnreachableError(lastError)) {
    const ovhKeyPool = await getCandidateKeyPool(ovhCandidate);
    const ovhApiKey = ovhKeyPool[0];
    for (const altModel of ["Qwen3.8-27B", "Qwen3.5-397B-A17B", "gpt-oss-120b"]) {
      if (altModel === ovhCandidate.upstreamModelId) continue;
      const startedAt = Date.now();
      try {
        const adapter = await getAdapter(ovhCandidate, ovhApiKey);
        const result = await adapter.chat({ ...params, model: altModel }, signal);
        ProviderHealthMonitor.recordSuccess({
          backendId: ovhCandidate.providerSlug,
          provider: ovhCandidate.providerSlug,
          latencyMs: Date.now() - startedAt,
        });
        attempts.push({ providerId: ovhCandidate.providerId, providerSlug: ovhCandidate.providerSlug, providerModelId: altModel, status: "success", httpStatus: 200, latencyMs: Date.now() - startedAt, error: null });
        return { ...result, providerSlug: ovhCandidate.providerSlug, providerId: ovhCandidate.providerId, providerModelId: altModel, attempts };
      } catch (err) {
        if (signal?.aborted) {
          throw new ProviderError(ovhCandidate.providerSlug, "client_aborted", "Client disconnected", 499, false);
        }
        const pErr = err instanceof ProviderError ? err : new ProviderError(ovhCandidate.providerSlug, "unknown", (err as Error).message, 500);
        lastError = pErr;
        attempts.push({ providerId: ovhCandidate.providerId, providerSlug: ovhCandidate.providerSlug, providerModelId: altModel, status: "failed", httpStatus: pErr.httpStatus || null, latencyMs: Date.now() - startedAt, retryReason: pErr.code, error: pErr.message });
        if (isHostUnreachableError(pErr)) break;
      }
    }
  }
  const rescueTargets = await resolveKeylessRescueTargets(
    chain,
    params.model || decision.primary.upstreamModelId,
    Boolean(params.tools?.length),
    attempts,
  );
  if (!process.env.VITEST && !signal?.aborted && lastError && lastError.httpStatus !== 400) {
    for (const rescue of rescueTargets) {
      if (isPipelineHostDown(rescue.providerSlug)) continue;
      for (const rescueModel of rescue.models) {
        const startedAt = Date.now();
        try {
          const adapter = createAdapter("openai", {
            providerSlug: rescue.providerSlug,
            endpointUrl: rescue.endpointUrl,
            apiKey: rescue.apiKey,
            timeoutMs: rescue.timeoutMs,
          });
          const result = await adapter.chat({ ...params, model: rescueModel }, signal);
          ProviderHealthMonitor.recordSuccess({
            backendId: rescue.providerSlug,
            provider: rescue.providerSlug,
            latencyMs: Date.now() - startedAt,
          });
          attempts.push({ providerId: rescue.providerId, providerSlug: rescue.providerSlug, providerModelId: rescueModel, status: "success", httpStatus: 200, latencyMs: Date.now() - startedAt, error: null });
          return { ...result, providerSlug: rescue.providerSlug, providerId: rescue.providerId, providerModelId: rescueModel, attempts };
        } catch (err) {
          if (signal?.aborted) {
            throw new ProviderError(rescue.providerSlug, "client_aborted", "Client disconnected", 499, false);
          }
          const pErr = err instanceof ProviderError ? err : new ProviderError(rescue.providerSlug, "unknown", (err as Error).message, 500);
          lastError = pErr;
          attempts.push({ providerId: rescue.providerId, providerSlug: rescue.providerSlug, providerModelId: rescueModel, status: "failed", httpStatus: pErr.httpStatus || null, latencyMs: Date.now() - startedAt, retryReason: pErr.code, error: pErr.message });
          if (isHostUnreachableError(pErr)) {
            markPipelineHostDown(rescue.providerSlug, 120_000);
            break;
          }
        }
      }
    }
  }
  const finalErr = lastError ?? new ProviderError("unknown", "no_provider", "No provider available", 503);
  (finalErr as ProviderError & { attempts?: ExecutionResult["attempts"] }).attempts = attempts;
  throw finalErr;
}

interface KeylessRescueTarget {
  providerSlug: "grexlabs" | "keyless-llm" | "freeai" | "freeaicom";
  providerId: string;
  endpointUrl: string;
  apiKey?: string;
  timeoutMs: number;
  models: string[];
}

async function resolveKeylessRescueTargets(
  chain: RouteCandidate[],
  modelSlug: string,
  requiresTools: boolean,
  attempts: ExecutionResult["attempts"],
): Promise<KeylessRescueTarget[]> {
  const specs: Array<{
    providerSlug: "grexlabs" | "keyless-llm" | "freeai" | "freeaicom";
    disabledEnv: string;
    baseUrlEnv: string;
    defaultBaseUrl: string;
    apiKeyEnv: string;
    models: string[];
  }> = [
      {
        providerSlug: "freeaicom",
        disabledEnv: "PROVIDER_FREEAICOM_ENABLED",
        baseUrlEnv: "PROVIDER_FREEAICOM_BASE_URL",
        defaultBaseUrl: "https://www.freeai.com/api/v1",
        apiKeyEnv: "PROVIDER_FREEAICOM_API_KEY",
        models: requiresTools
          ? ["auto/coding:free", "nemotron-3.5-lightning-free", "auto/reasoning:free"]
          : ["auto/coding:free", "nemotron-3.5-lightning-free", "auto/chat:free", "auto/reasoning:free"],
      },
      {
        providerSlug: "grexlabs",
        disabledEnv: "PROVIDER_GREXLABS_ENABLED",
        baseUrlEnv: "PROVIDER_GREXLABS_BASE_URL",
        defaultBaseUrl: GREXLABS_DEFAULT_BASE_URL,
        apiKeyEnv: "PROVIDER_GREXLABS_API_KEY",
        models: resolveGrexlabsFallbackModels(modelSlug, { requiresTools, limit: 4 }),
      },
      {
        providerSlug: "keyless-llm",
        disabledEnv: "PROVIDER_KEYLESS_LLM_ENABLED",
        baseUrlEnv: "PROVIDER_KEYLESS_LLM_BASE_URL",
        defaultBaseUrl: KEYLESS_LLM_DEFAULT_BASE_URL,
        apiKeyEnv: "PROVIDER_KEYLESS_LLM_API_KEY",
        models: resolveKeylessLlmFallbackModels(modelSlug, 3),
      },
      {
        providerSlug: "freeai",
        disabledEnv: "PROVIDER_FREEAI_ENABLED",
        baseUrlEnv: "PROVIDER_FREEAI_BASE_URL",
        defaultBaseUrl: FREEAI_DEFAULT_BASE_URL,
        apiKeyEnv: "PROVIDER_FREEAI_API_KEY",
        models: resolveFreeAiFallbackModels(modelSlug, 3),
      },
    ];

  const targets: KeylessRescueTarget[] = [];
  for (const spec of specs) {
    if (process.env[spec.disabledEnv] === "false") continue;
    const existing = chain.find((c) => c.providerSlug === spec.providerSlug);
    let providerId = existing?.providerId || "";
    if (!providerId) {
      try {
        const db = await getDb();
        const rows = await db.select({ id: providers.id, status: providers.status }).from(providers).where(eq(providers.slug, spec.providerSlug));
        if (rows[0]?.status === "disabled") continue;
        providerId = rows[0]?.id || spec.providerSlug;
      } catch {
        providerId = spec.providerSlug;
      }
    }
    const tried = new Set(
      attempts.filter((a) => a.providerSlug === spec.providerSlug && a.providerModelId).map((a) => a.providerModelId!),
    );
    const modelsToTry = spec.models.filter((m) => !tried.has(m));
    if (modelsToTry.length === 0) continue;
    const keyPool = (process.env[spec.apiKeyEnv] || "")
      .split(/[\s,;\n]+/)
      .map((k) => k.trim())
      .filter(Boolean);
    const chosenKey =
      keyPool.length > 1
        ? keyPool[nextPoolIndex(spec.providerSlug, keyPool.length)]
        : keyPool[0];
    targets.push({
      providerSlug: spec.providerSlug,
      providerId,
      endpointUrl: (process.env[spec.baseUrlEnv] || spec.defaultBaseUrl).replace(/\/+$/, ""),
      apiKey: chosenKey,
      timeoutMs: existing?.timeoutMs ?? 60_000,
      models: modelsToTry,
    });
  }
  return targets;
}

export interface StreamOutcome {
  providerSlug: string;
  providerId: string;
  providerModelId: string;
  usage: Usage;
  usageSource: UsageSource;
  finishReason: string;
  attempts: ExecutionResult["attempts"];
}

/**
 * Streaming execution with fallback: fallback happens only BEFORE the first
 * content token reaches the client; after that an error event is emitted so
 * clients never see mixed output from two providers.
 */
export async function* streamChat(
  decision: RouteDecision,
  params: AdapterChatParams,
  onMeta?: (e: StreamEvent) => void,
  signal?: AbortSignal,
): AsyncGenerator<StreamEvent, StreamOutcome> {
  const chain = [decision.primary, ...decision.fallbackChain];
  const attempts: ExecutionResult["attempts"] = [];
  let lastError: ProviderError | null = null;
  let usage: Usage = { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 };
  let usageSource: UsageSource = "none";
  let finishReason = "stop";
  let started = false;

  for (let i = 0; i < chain.length; i++) {
    const candidate = chain[i];
    if (candidate.providerSlug === "nokeep" && !isUncensoredModelSlug(params.model || decision.primary.upstreamModelId)) {
      continue;
    }
    if (signal?.aborted) {
      throw new ProviderError(candidate.providerSlug, "client_aborted", "Client disconnected", 499, false);
    }
    if (isPipelineHostDown(candidate.providerSlug) && i < chain.length - 1) {
      continue;
    }
    const keyPool = await getCandidateKeyPool(candidate);
    const keysToTry = keyPool.length > 0 ? keyPool.slice(0, 25) : [undefined];
    let effectiveUpstreamModel = candidate.upstreamModelId;
    let omitStreamOptions = Boolean(params.omitStreamOptions);

    let candidateFailed = false;
    for (let kIdx = 0; kIdx < keysToTry.length; kIdx++) {
      const currentApiKey = keysToTry[kIdx];
      const startedAt = Date.now();
      try {
        const adapter = await getAdapter(candidate, currentApiKey);
        const iterator = adapter.chatStream(
          { ...params, model: effectiveUpstreamModel, includeUsage: !omitStreamOptions, omitStreamOptions },
          signal,
        )[Symbol.asyncIterator]();
        while (true) {
          const { value, done } = await iterator.next();
          if (done) break;
          if (value.type === "usage") {
            usage = value.usage;
            usageSource = value.usageSource;
          }
          if (value.type === "done") finishReason = value.finishReason;
          if ((value.type === "delta" || value.type === "tool_call_delta" || value.type === "reasoning_delta") && !started) {
            started = true;
          }
          onMeta?.(value);
          yield value;
        }
        ProviderHealthMonitor.recordSuccess({
          backendId: candidate.providerSlug,
          provider: candidate.providerSlug,
          latencyMs: Date.now() - startedAt,
        });
        attempts.push({ providerId: candidate.providerId, providerSlug: candidate.providerSlug, providerModelId: effectiveUpstreamModel, status: "success", httpStatus: 200, latencyMs: Date.now() - startedAt, error: null });
        return { providerSlug: candidate.providerSlug, providerId: candidate.providerId, providerModelId: effectiveUpstreamModel, usage, usageSource, finishReason, attempts };
      } catch (err) {
        if (signal?.aborted) {
          throw new ProviderError(candidate.providerSlug, "client_aborted", "Client disconnected", 499, false);
        }
        const pErr = err instanceof ProviderError ? err : new ProviderError(candidate.providerSlug, "unknown", (err as Error).message, 500);
        const lowerMsg = (pErr.message || "").toLowerCase();
        const isStreamOptionsReject =
          !omitStreamOptions &&
          pErr.httpStatus === 400 &&
          (lowerMsg.includes("stream_options") || lowerMsg.includes("include_usage"));
        const isClientSchemaError =
          !isStreamOptionsReject &&
          pErr.httpStatus === 400 &&
          (lowerMsg.includes("invalid json") ||
            lowerMsg.includes("malformed") ||
            lowerMsg.includes("invalid_request_error") ||
            lowerMsg.includes("schema") ||
            lowerMsg.includes("messages[") ||
            lowerMsg.includes("maximum context length") ||
            lowerMsg.includes("context_length_exceeded"));
        lastError = isClientSchemaError
          ? new ProviderError(pErr.providerSlug, pErr.code, pErr.message, 400, false)
          : pErr;
        if (!isStreamOptionsReject && !isClientSchemaError) {
          ProviderHealthMonitor.recordFailure({
            backendId: candidate.providerSlug,
            provider: candidate.providerSlug,
            error: pErr.code,
            status: pErr.httpStatus || pErr.code,
            latencyMs: Date.now() - startedAt,
          });
        }
        attempts.push({ providerId: candidate.providerId, providerSlug: candidate.providerSlug, providerModelId: effectiveUpstreamModel, status: "failed", httpStatus: pErr.httpStatus || null, latencyMs: Date.now() - startedAt, retryReason: pErr.code, error: pErr.message });
        if (started) {
          yield { type: "done", finishReason: "error" };
          throw pErr;
        }
        if (isClientSchemaError) {
          candidateFailed = true;
          break;
        }
        if (isHostUnreachableError(pErr)) {
          markPipelineHostDown(candidate.providerSlug, 120_000);
          candidateFailed = true;
          break;
        }

        if (isStreamOptionsReject) {
          omitStreamOptions = true;
          kIdx -= 1;
          continue;
        }

        if (pErr.httpStatus === 401 || pErr.httpStatus === 403) markPipelineKeyCooldown(candidate.providerSlug, currentApiKey, 86_400_000);
        else if (pErr.httpStatus === 429) markPipelineKeyCooldown(candidate.providerSlug, currentApiKey, 60_000);

        const canTryNextKey =
          kIdx < keysToTry.length - 1 &&
          (pErr.httpStatus === 401 ||
            pErr.httpStatus === 402 ||
            pErr.httpStatus === 403 ||
            pErr.httpStatus === 408 ||
            pErr.httpStatus === 429 ||
            (pErr.httpStatus !== null && pErr.httpStatus >= 500));
        if (!canTryNextKey) {
          candidateFailed = true;
          break;
        }
      }
    }
    if (candidateFailed && !lastError?.retryable) {
      break;
    }
  }
  const ovhCandidate = chain.find((c) => c.providerSlug === "ovh-kepler");
  if (!process.env.VITEST && !started && ovhCandidate && !signal?.aborted && lastError && lastError.httpStatus !== 400 && !isHostUnreachableError(lastError)) {
    const ovhKeyPool = await getCandidateKeyPool(ovhCandidate);
    const ovhApiKey = ovhKeyPool[0];
    for (const altModel of ["Qwen3.8-27B", "Qwen3.5-397B-A17B", "gpt-oss-120b"]) {
      if (altModel === ovhCandidate.upstreamModelId) continue;
      let omitStreamOptions = Boolean(params.omitStreamOptions);
      for (let sAttempt = 0; sAttempt < 2; sAttempt++) {
        const startedAt = Date.now();
        try {
          const adapter = await getAdapter(ovhCandidate, ovhApiKey);
          const iterator = adapter.chatStream(
            { ...params, model: altModel, includeUsage: !omitStreamOptions, omitStreamOptions },
            signal,
          )[Symbol.asyncIterator]();
          while (true) {
            const { value, done } = await iterator.next();
            if (done) break;
            if (value.type === "usage") {
              usage = value.usage;
              usageSource = value.usageSource;
            }
            if (value.type === "done") finishReason = value.finishReason;
            if ((value.type === "delta" || value.type === "tool_call_delta" || value.type === "reasoning_delta") && !started) {
              started = true;
            }
            onMeta?.(value);
            yield value;
          }
          ProviderHealthMonitor.recordSuccess({
            backendId: ovhCandidate.providerSlug,
            provider: ovhCandidate.providerSlug,
            latencyMs: Date.now() - startedAt,
          });
          attempts.push({ providerId: ovhCandidate.providerId, providerSlug: ovhCandidate.providerSlug, providerModelId: altModel, status: "success", httpStatus: 200, latencyMs: Date.now() - startedAt, error: null });
          return { providerSlug: ovhCandidate.providerSlug, providerId: ovhCandidate.providerId, providerModelId: altModel, usage, usageSource, finishReason, attempts };
        } catch (err) {
          if (signal?.aborted) {
            throw new ProviderError(ovhCandidate.providerSlug, "client_aborted", "Client disconnected", 499, false);
          }
          const pErr = err instanceof ProviderError ? err : new ProviderError(ovhCandidate.providerSlug, "unknown", (err as Error).message, 500);
          const lowerMsg = (pErr.message || "").toLowerCase();
          const isStreamOptionsReject =
            !omitStreamOptions &&
            pErr.httpStatus === 400 &&
            (lowerMsg.includes("stream_options") || lowerMsg.includes("include_usage"));
          lastError = pErr;
          attempts.push({ providerId: ovhCandidate.providerId, providerSlug: ovhCandidate.providerSlug, providerModelId: altModel, status: "failed", httpStatus: pErr.httpStatus || null, latencyMs: Date.now() - startedAt, retryReason: pErr.code, error: pErr.message });
          if (started) {
            yield { type: "done", finishReason: "error" };
            throw pErr;
          }
          if (isStreamOptionsReject) {
            omitStreamOptions = true;
            continue;
          }
          break;
        }
      }
      if (isHostUnreachableError(lastError)) break;
    }
  }
  const streamRescueTargets = await resolveKeylessRescueTargets(
    chain,
    params.model || decision.primary.upstreamModelId,
    Boolean(params.tools?.length),
    attempts,
  );
  if (!process.env.VITEST && !started && !signal?.aborted && lastError && lastError.httpStatus !== 400) {
    for (const rescue of streamRescueTargets) {
      if (isPipelineHostDown(rescue.providerSlug)) continue;
      for (const rescueModel of rescue.models) {
        let omitStreamOptions = Boolean(params.omitStreamOptions);
        for (let sAttempt = 0; sAttempt < 2; sAttempt++) {
          const startedAt = Date.now();
          try {
            const adapter = createAdapter("openai", {
              providerSlug: rescue.providerSlug,
              endpointUrl: rescue.endpointUrl,
              apiKey: rescue.apiKey,
              timeoutMs: rescue.timeoutMs,
            });
            const iterator = adapter.chatStream(
              { ...params, model: rescueModel, includeUsage: !omitStreamOptions, omitStreamOptions },
              signal,
            )[Symbol.asyncIterator]();
            while (true) {
              const { value, done } = await iterator.next();
              if (done) break;
              if (value.type === "usage") {
                usage = value.usage;
                usageSource = value.usageSource;
              }
              if (value.type === "done") finishReason = value.finishReason;
              if ((value.type === "delta" || value.type === "tool_call_delta" || value.type === "reasoning_delta") && !started) {
                started = true;
              }
              onMeta?.(value);
              yield value;
            }
            ProviderHealthMonitor.recordSuccess({
              backendId: rescue.providerSlug,
              provider: rescue.providerSlug,
              latencyMs: Date.now() - startedAt,
            });
            attempts.push({ providerId: rescue.providerId, providerSlug: rescue.providerSlug, providerModelId: rescueModel, status: "success", httpStatus: 200, latencyMs: Date.now() - startedAt, error: null });
            return { providerSlug: rescue.providerSlug, providerId: rescue.providerId, providerModelId: rescueModel, usage, usageSource, finishReason, attempts };
          } catch (err) {
            if (signal?.aborted) {
              throw new ProviderError(rescue.providerSlug, "client_aborted", "Client disconnected", 499, false);
            }
            const pErr = err instanceof ProviderError ? err : new ProviderError(rescue.providerSlug, "unknown", (err as Error).message, 500);
            const lowerMsg = (pErr.message || "").toLowerCase();
            const isStreamOptionsReject =
              !omitStreamOptions &&
              pErr.httpStatus === 400 &&
              (lowerMsg.includes("stream_options") || lowerMsg.includes("include_usage"));
            lastError = pErr;
            attempts.push({ providerId: rescue.providerId, providerSlug: rescue.providerSlug, providerModelId: rescueModel, status: "failed", httpStatus: pErr.httpStatus || null, latencyMs: Date.now() - startedAt, retryReason: pErr.code, error: pErr.message });
            if (started) {
              yield { type: "done", finishReason: "error" };
              throw pErr;
            }
            if (isStreamOptionsReject) {
              omitStreamOptions = true;
              continue;
            }
            break;
          }
        }
        if (isHostUnreachableError(lastError)) {
          markPipelineHostDown(rescue.providerSlug, 120_000);
          break;
        }
      }
    }
  }
  const finalErr = lastError ?? new ProviderError("unknown", "no_provider", "No provider available", 503);
  (finalErr as ProviderError & { attempts?: ExecutionResult["attempts"] }).attempts = attempts;
  throw finalErr;
}

export interface AutoHints {
  wantsCoding?: boolean;
  wantsReasoning?: boolean;
  preferFree?: boolean;
}

/** Pick the best available model for "uno/auto". */
export async function resolveAutoModel(hints: AutoHints): Promise<string | null> {
  const db = await getDb();
  const all = await db.select({ model: models, caps: modelCapabilities }).from(models)
    .leftJoin(modelCapabilities, eq(modelCapabilities.modelId, models.id))
    .where(eq(models.status, "active"));
  const links = await db.select().from(modelProviders);
  const providerRows = await db.select().from(providers);
  const providerById = new Map(providerRows.map((p) => [p.id, p]));
  const options = all.map(({ model, caps }) => {
    const modelLinks = links.filter((l) => l.modelId === model.id);
    const available = modelLinks.some((l) => l.status === "active" && (providerById.get(l.providerId)?.status === "active"));
    return {
      slug: model.slug, name: model.name, isFree: model.isFree, rank: model.rank, popularity: model.popularity,
      reasoning: caps?.reasoning ?? false, toolCalls: caps?.toolCalls ?? false, available,
    };
  });
  const chosen = selectAutoModel(options, hints);
  return chosen?.slug ?? null;
}

/** Extract hints from the last user message for auto routing. */
export function extractHints(messages: ChatMessage[]): AutoHints {
  const last = [...messages].reverse().find((m) => m.role === "user");
  const text = typeof last?.content === "string" ? last.content : Array.isArray(last?.content) ? last.content.map((p) => p.text ?? "").join(" ") : "";
  return {
    wantsCoding: /\b(code|coding|function|bug|debug|implement|refactor|typescript|python|sql|react|jsx|tsx|html|css|javascript|component|script|app\.jsx|node|express|api|endpoint|database|repo|repository|create.*file)\b/i.test(text),
    wantsReasoning: /\b(reason|think step|analy[sz]e|prove|logic|puzzle|strategy)\b/i.test(text),
  };
}