import type {
  BackendModel,
  CapabilityProfile,
  FrontendModelProfile,
  ModelCategory,
  ProfileBehavior,
  RoutingPolicy,
} from "./types.js";
import { getUsdToInrRate } from "@pro/shared";
import { CURATED_MODELS } from "./model-alias-registry.js";
import type { CuratedModelEntry } from "./model-alias-registry.js";
import { VERIFIED_BACKEND_MODELS } from "./backend-registry.js";

function getRequiredBackend(m: CuratedModelEntry): BackendModel {
  const backend = VERIFIED_BACKEND_MODELS[m.backendTarget];
  if (!backend) {
    throw new Error(
      `Curated model "${m.slug}" references unknown backend "${m.backendTarget}".`
    );
  }
  return backend;
}

function resolveRoutingPolicy(m: CuratedModelEntry): RoutingPolicy {
  const primary = getRequiredBackend(m);
  const chain = m.fallbackChain.map((backendId) => {
    const backend = VERIFIED_BACKEND_MODELS[backendId];
    if (!backend) {
      throw new Error(
        `Curated model "${m.slug}" references unknown fallback backend "${backendId}".`
      );
    }
    return backend;
  });

  const secondary = chain.find((backend) => backend.id !== primary.id);
  const final = chain[chain.length - 1] ?? primary;
  const requiredCapabilities: (keyof CapabilityProfile)[] = [];

  if (m.category === "coding") {
    requiredCapabilities.push("coding");
  }
  if (m.supportsNativeTools) {
    requiredCapabilities.push("tool_calling");
  }
  if (m.supportsVision) {
    requiredCapabilities.push("vision");
  }
  if (m.supportsReasoning) {
    requiredCapabilities.push("reasoning");
  }

  return {
    primaryBackend: primary.id,
    secondaryBackend: secondary?.id,
    finalFallback: final.id,
    requiredCapabilities,
  };
}

function deriveCapabilities(
  m: CuratedModelEntry,
  backend: BackendModel
): CapabilityProfile {
  const base = backend.capabilities;

  return {
    general_intelligence: base.general_intelligence,
    reasoning: m.supportsReasoning ? "supported" : "unsupported",
    deep_reasoning: base.deep_reasoning,
    mathematics: base.mathematics,
    coding: base.coding,
    agentic_coding: base.agentic_coding,
    tool_calling: m.supportsNativeTools ? "supported" : "unsupported",
    function_calling: m.supportsNativeTools ? "supported" : "unsupported",
    vision: m.supportsVision ? "supported" : "unsupported",
    image_understanding: m.supportsVision ? "supported" : "unsupported",
    document_understanding: base.document_understanding,
    multilingual: base.multilingual,
    tamil_language: base.tamil_language,
    long_context:
      m.contextWindow >= 200_000
        ? "supported"
        : base.long_context,
    json_structured: base.json_structured,
    streaming: base.streaming,
    low_latency: base.low_latency,
    complex_analysis: base.complex_analysis,
    research: base.research,
    planning: base.planning,
    instruction_following: base.instruction_following,
  };
}

export function generateProfiles(_usdToInrRate = getUsdToInrRate()): FrontendModelProfile[] {
  return CURATED_MODELS.map((m, index) => {
    const primary = getRequiredBackend(m);
    const isCoding = m.category === "coding";
    const isReasoning = m.category === "reasoning";

    const behavior: ProfileBehavior = {
      reasoning_style: isReasoning ? "step_by_step" : "structured",
      answer_style: isCoding ? "code_first" : "clear_and_precise",
      verbosity: "adaptive",
      instruction_following: "strict",
      tool_usage: m.supportsNativeTools ? "always" : "never",
      formatting: isCoding ? "code_focused" : "chat_assistant",
      uncertainty_handling: "transparent",
    };

    const routingPolicy = resolveRoutingPolicy(m);
    const capabilities = deriveCapabilities(m, primary);

    const tags = [
      m.category,
      m.family.toLowerCase(),
      ...(m.supportsNativeTools ? ["tools"] : []),
      ...(m.supportsVision ? ["vision"] : []),
      ...(m.supportsReasoning ? ["reasoning"] : []),
      ...(m.recommendedForAgents ? ["agent-ready", "coding"] : []),
      ...(m.isFree ? ["free-tier", "1m-free-daily"] : []),
    ];

    const hasUsdPricing = m.pricing.usd.prompt > 0 && m.pricing.usd.completion > 0;
    const hasInrPricing = m.pricing.inr.prompt > 0 && m.pricing.inr.completion > 0;
    const pricingStatus =
      hasUsdPricing && hasInrPricing ? "approved" : "pricing_pending";

    return {
      id: m.slug,
      canonicalModelId: m.slug,
      name: m.name,
      provider: m.family.toLowerCase(),
      category: m.category as ModelCategory,
      categoryLabel: m.categoryLabel,
      description: m.description,
      status: "production",
      contextWindow: m.contextWindow,
      maxOutputTokens: m.maxOutputTokens,
      pricingTier: isCoding
        ? "code"
        : isReasoning
          ? "reason"
          : m.category === "fast"
            ? "flash"
            : "standard",
      isFree: m.isFree,
      pricingStatus,
      customerPricingUsd: {
        inputPerMillion: m.pricing.usd.prompt,
        outputPerMillion: m.pricing.usd.completion,
        cachedInputPerMillion: m.pricing.usd.cachedPrompt,
      },
      customerPricingInr: {
        inputPerMillion: m.pricing.inr.prompt,
        outputPerMillion: m.pricing.inr.completion,
        cachedInputPerMillion: m.pricing.inr.cachedPrompt,
      },
      capabilities,
      behavior,
      routingPolicy,
      rank: index + 1,
      popularity: 0,
      rating: 0,
      tags,
    };
  });
}
