import type {
  FrontendModelProfile,
  CapabilityProfile,
  ProfileBehavior,
  RoutingPolicy,
  ModelCategory,
} from "./types.js";
import { getUsdToInrRate, usdToPaise } from "@pro/shared";
import { CURATED_MODELS } from "./model-alias-registry.js";

function caps(overrides: Partial<CapabilityProfile> = {}): CapabilityProfile {
  return {
    general_intelligence: "supported",
    reasoning: "supported",
    deep_reasoning: "unknown",
    mathematics: "unknown",
    coding: "unknown",
    agentic_coding: "unknown",
    tool_calling: "supported",
    function_calling: "supported",
    vision: "unsupported",
    image_understanding: "unsupported",
    document_understanding: "unknown",
    multilingual: "supported",
    tamil_language: "unknown",
    long_context: "unknown",
    json_structured: "supported",
    streaming: "supported",
    low_latency: "supported",
    complex_analysis: "unknown",
    research: "unknown",
    planning: "unknown",
    instruction_following: "supported",
    ...overrides,
  };
}

function resolveConsolidatedPolicy(m: (typeof CURATED_MODELS)[number]): RoutingPolicy {
  const isCoding = m.category === "coding";
  const isVision = m.category === "vision" || Boolean(m.supportsVision);
  const isReasoning = m.category === "reasoning";
  const isFast = m.category === "fast";

  if (isCoding || m.recommendedForAgents) {
    return {
      primaryBackend:
        m.slug.includes("flash") || m.slug.includes("20b")
          ? "ovh-kepler/DeepSeek-V4.1-Flash-1017"
          : "ovh-kepler/Qwen3.5-397B-A17B",
      secondaryBackend: "ovh-kepler/gpt-oss-120b",
      finalFallback: "aihorde/koboldcpp/debug-Gemma-4-E2B-it-ARA-Abliterated.i1",
      requiredCapabilities: m.supportsNativeTools ? ["tool_calling"] : [],
    };
  }
  if (isVision) {
    return {
      primaryBackend: "ovh-kepler/Qwen2.5-VL-72B-Instruct",
      secondaryBackend: "ovh-kepler/DeepSeek-V4.1-Flash-1017",
      finalFallback: "blockrun/nvidia/nemotron-3.5-lightning",
      requiredCapabilities: ["vision"],
    };
  }
  if (isReasoning) {
    return {
      primaryBackend: "ovh-kepler/Qwen3.5-397B-A17B",
      secondaryBackend: "blockrun/nvidia/nemotron-3-ultra-550b",
      finalFallback: "ovh-kepler/gpt-oss-120b",
      requiredCapabilities: ["reasoning"],
    };
  }
  if (isFast) {
    return {
      primaryBackend: "ovh-kepler/DeepSeek-V4.1-Flash-1017",
      secondaryBackend: "ovh-kepler/gpt-oss-20b",
      finalFallback: "blockrun/nvidia/nemotron-3.5-bolt",
      requiredCapabilities: [],
    };
  }
  const primary = m.slug.includes("qwen3.8")
    ? "ovh-kepler/Qwen3.8-27B"
    : m.slug.includes("mistral")
      ? "ovh-kepler/Mistral-Small-3.2-24B-Instruct-2506"
      : "ovh-kepler/Meta-Llama-3_3-70B-Instruct";
  return {
    primaryBackend: primary,
    secondaryBackend: "ovh-kepler/Qwen3.8-27B",
    finalFallback: "blockrun/nvidia/nemotron-3.5-lightning",
    requiredCapabilities: [],
  };
}

export function generateProfiles(usdToInrRate = getUsdToInrRate()): FrontendModelProfile[] {
  return CURATED_MODELS.map((m) => {
    const isCoding = m.category === "coding";
    const isReasoning = m.category === "reasoning";
    const isVision = m.category === "vision";

    const behavior: ProfileBehavior = {
      reasoning_style: isReasoning ? "step_by_step" : "structured",
      answer_style: isCoding ? "code_first" : "clear_and_precise",
      verbosity: "adaptive",
      instruction_following: "strict",
      tool_usage: m.supportsNativeTools ? "always" : "never",
      formatting: isCoding ? "code_focused" : "chat_assistant",
      uncertainty_handling: "transparent",
    };

    const routingPolicy: RoutingPolicy = resolveConsolidatedPolicy(m);

    const capabilities = caps({
      coding: isCoding ? "supported" : "unknown",
      agentic_coding: isCoding && m.supportsNativeTools ? "supported" : "unknown",
      tool_calling: m.supportsNativeTools ? "supported" : "unsupported",
      function_calling: m.supportsNativeTools ? "supported" : "unsupported",
      vision: m.supportsVision ? "supported" : "unsupported",
      image_understanding: m.supportsVision ? "supported" : "unsupported",
      reasoning: m.supportsReasoning ? "supported" : "unknown",
      deep_reasoning: isReasoning ? "supported" : "unknown",
      long_context: m.contextWindow >= 200000 ? "supported" : "unknown",
      streaming: m.supportsStreamingTools ? "supported" : "supported",
      low_latency: m.category === "fast" ? "supported" : "unknown",
    });

    const tags = [
      m.category,
      m.family.toLowerCase(),
      ...(m.recommendedForAgents ? ["agent-ready", "tools", "coding"] : []),
      ...(m.isFree ? ["free-tier", "1m-free-daily"] : []),
    ];

    const hasUsdPricing = m.pricing.usd.prompt > 0 || m.pricing.usd.completion > 0;
    const hasInrPricing = m.pricing.inr.prompt > 0 || m.pricing.inr.completion > 0;
    const pricingStatus = m.isFree || hasUsdPricing || hasInrPricing ? "approved" : "pricing_pending";

    const inputInr = m.pricing.usd.prompt > 0 ? usdToPaise(m.pricing.usd.prompt, usdToInrRate) : m.pricing.inr.prompt;
    const outputInr = m.pricing.usd.completion > 0 ? usdToPaise(m.pricing.usd.completion, usdToInrRate) : m.pricing.inr.completion;
    const cachedInr =
      m.pricing.usd.cachedPrompt !== undefined && m.pricing.usd.cachedPrompt > 0
        ? usdToPaise(m.pricing.usd.cachedPrompt, usdToInrRate)
        : m.pricing.inr.cachedPrompt;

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
      pricingTier: isCoding ? "code" : isReasoning ? "reason" : m.category === "fast" ? "flash" : "standard",
      isFree: m.isFree,
      pricingStatus,
      customerPricingUsd: {
        inputPerMillion: m.pricing.usd.prompt,
        outputPerMillion: m.pricing.usd.completion,
        cachedInputPerMillion: m.pricing.usd.cachedPrompt,
      },
      customerPricingInr: {
        inputPerMillion: inputInr,
        outputPerMillion: outputInr,
        cachedInputPerMillion: cachedInr,
      },
      upstreamCostUsd: {
        inputPerMillion: Number((m.pricing.usd.prompt * 0.7).toFixed(4)),
        outputPerMillion: Number((m.pricing.usd.completion * 0.7).toFixed(4)),
        cachedInputPerMillion: m.pricing.usd.cachedPrompt ? Number((m.pricing.usd.cachedPrompt * 0.7).toFixed(4)) : undefined,
      },
      capabilities,
      behavior,
      routingPolicy,
      rank: m.recommendedForAgents ? 1 : 10,
      popularity: m.isFree ? 10000 : 9000,
      rating: 98,
      tags,
    };
  });
}
