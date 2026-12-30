import type { ModelSummary } from "./server-api";

type RawTuple = readonly [string, string, string, number, number, number, number, string, string];

const INFERDEX_CATALOG_TUPLES: readonly RawTuple[] = [
  [
    "prorouter/deepseek-v4.1-flash-1214-batch:free",
    "DeepSeek V4.1 Flash 1214 Batch (Free)",
    "DeepSeek",
    200000,
    65536,
    0,
    0,
    "rvts",
    "DeepSeek V4.1 Flash 1214 Batch via ProRouter unified API — 200K context, 65K output, reasoning, tool calling, and vision. Unlimited free usage for 7 days.",
  ],
  [
    "prorouter/deepseek-v4.1-flash-1214-flex:free",
    "DeepSeek V4.1 Flash 1214 Flex (Free)",
    "DeepSeek",
    1000000,
    32000,
    0,
    0,
    "rts",
    "DeepSeek V4.1 Flash 1214 Flex via ProRouter unified API — 1M context, 32K output, reasoning, and tool calling. Unlimited free usage for 7 days.",
  ],
  [
    "prorouter/muse-ember-1.1:free",
    "ProRouter Muse Ember 1.1 (Free)",
    "ProRouter",
    1048570,
    65536,
    0,
    0,
    "rvs",
    "ProRouter Muse Ember 1.1 Free — ~1M context, 65K output, internal reasoning, and vision support. Unlimited free usage for 7 days.",
  ],
  [
    "prorouter/muse-ember-1.1",
    "ProRouter Muse Ember 1.1",
    "ProRouter",
    1048570,
    65536,
    0,
    0,
    "rvs",
    "ProRouter Muse Ember 1.1 — ~1M context, 65K output, internal reasoning, and vision support. Unlimited free usage for 7 days.",
  ],
];

export const INFERDEX_FRONTEND_MODELS: ModelSummary[] = INFERDEX_CATALOG_TUPLES.map(
  ([publicCanonicalId, name, family, ctx, maxOut, inPaise, outPaise, tags, desc], idx) => {
    const slug = publicCanonicalId
      .trim()
      .replace(/^prorouter\//i, "")
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, "-");
    const hasR = tags.includes("r");
    const hasV = tags.includes("v");
    const hasT = tags.includes("t");
    const hasS = tags.includes("s");
    return {
      id: slug,
      slug,
      canonicalModelId: publicCanonicalId,
      name,
      category: hasV ? "vision" : hasR ? "reasoning" : "fast",
      categoryLabel: hasV ? "Vision & Multimodal" : "Reasoning & Chat",
      description: desc,
      providerName: family,
      providerSlug: family.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      type: "chat",
      status: "active",
      isFree: true,
      pricingStatus: "approved",
      pricing: { inputPerMillion: inPaise, outputPerMillion: outPaise, cachedInputPerMillion: 0, currency: "INR" },
      capabilities: {
        modalities: hasV ? ["text", "image"] : ["text"],
        streaming: true,
        toolCalls: hasT,
        structuredOutputs: hasS || hasT,
        reasoning: hasR,
        vision: hasV,
        imageGeneration: false,
        audio: false,
        jsonMode: true,
      },
      contextWindow: ctx,
      maxOutputTokens: maxOut,
      rank: 25 + idx,
      popularity: 9600 - idx * 20,
      rating: 95,
      latencyMs: 250,
      available: true,
    };
  },
);
