import type { ModelSummary } from "./server-api";

type RawTuple = readonly [string, string, string, number, number, number, number, string, string];

const NOKEEP_CATALOG_TUPLES: readonly RawTuple[] = [
  ["deepseek-v4.1-flash-1214-uncensored", "DeepSeek V4.1 Flash 1214 Uncensored", "DeepSeek", 1000000, 131072, 4365, 16975, "rvtsu", "Uncensored DeepSeek V4.1 Flash 1214 with 1M context, vision, reasoning, and tool calling routed via ProRouter unified API."],
  ["glm-5.3-flash-uncensored", "GLM 5.3 Flash Uncensored", "Zhipu AI", 1000000, 131072, 1940, 6305, "rvtsu", "Uncensored GLM 5.3 Flash with 1M context, vision, reasoning, and tool calling routed via ProRouter unified API."],
  ["qwen4-35b-a3b-uncensored", "Qwen4 35B Uncensored", "Qwen", 262144, 32768, 1455, 4365, "rvtsuc", "Uncensored Qwen4 35B-A3B with 262K context, vision, reasoning, and tool calling routed via ProRouter unified API."],
  ["glistening-gem-31b-v2.2", "Glistening Gem 31B v2.2 (Uncensored)", "Google", 65536, 16384, 1940, 5820, "vsu", "Uncensored Glistening Gem 31B v2.2 multimodal community tune with 65K context routed via ProRouter unified API."],
  ["chroma", "Chroma (Uncensored Image)", "WaveSpeed", 131072, 32768, 2910, 8730, "viu", "Uncensored Chroma high-detail image generation model routed via ProRouter unified API."],
  ["z-image-turbo", "Z-Image Turbo (Uncensored Image)", "Zhipu AI", 131072, 32768, 2910, 8730, "viu", "Uncensored Z-Image Turbo fast image generation model routed via ProRouter unified API."],
  ["wai-illustrious", "WAI Illustrious (Uncensored Image)", "Open Weights", 131072, 32768, 2910, 8730, "viu", "Uncensored WAI Illustrious image generation model routed via ProRouter unified API."],
  ["krea-2-turbo", "Krea 2 Turbo (Uncensored Image)", "Open Weights", 131072, 32768, 7760, 11640, "viu", "Uncensored Krea 2 Turbo multi-aspect image generation model routed via ProRouter unified API."],
  ["minimax-h3-max-turbo", "MiniMax H3 Max Turbo (Video)", "MiniMax", 131072, 32768, 4365, 13580, "vmu", "Uncensored MiniMax H3 Max Turbo video and audio generation model routed via ProRouter unified API."],
  ["minimax-h3-max", "MiniMax H3 Max (Video)", "MiniMax", 131072, 32768, 8730, 27160, "vmu", "Uncensored MiniMax H3 Max flagship video and audio generation model routed via ProRouter unified API."],
];

export const NOKEEP_FRONTEND_MODELS: ModelSummary[] = NOKEEP_CATALOG_TUPLES.map(
  ([upstreamId, name, family, ctx, maxOut, inPaise, outPaise, tags, desc], idx) => {
    const slug = upstreamId.trim().toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
    const hasR = tags.includes("r");
    const hasV = tags.includes("v");
    const hasT = tags.includes("t");
    const hasS = tags.includes("s");
    const hasImg = tags.includes("i");
    const hasVid = tags.includes("m");
    return {
      id: slug,
      slug,
      canonicalModelId: upstreamId,
      name,
      category: hasVid ? "video" : hasImg ? "image" : "uncensored",
      categoryLabel: hasVid ? "Video Generation" : hasImg ? "Image Generation" : "Uncensored",
      description: desc,
      providerName: family,
      providerSlug: family.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      type: hasVid ? "video" : hasImg ? "image" : "chat",
      status: "active",
      isFree: false,
      pricingStatus: "approved",
      pricing: { inputPerMillion: inPaise, outputPerMillion: outPaise, cachedInputPerMillion: Math.round(inPaise / 2), currency: "INR" },
      capabilities: {
        modalities: hasV ? ["text", "image"] : ["text"],
        streaming: true,
        toolCalls: hasT,
        structuredOutputs: hasS || hasT,
        reasoning: hasR,
        vision: hasV,
        imageGeneration: hasImg,
        audio: hasVid,
        jsonMode: true,
      },
      contextWindow: ctx,
      maxOutputTokens: maxOut,
      rank: 1900 + idx,
      popularity: Math.max(300, 1850 - idx * 10),
      rating: 92,
      latencyMs: 310,
      available: true,
    };
  },
);
