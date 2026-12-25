import type { ModelSummary } from "./server-api";

type RawTuple = readonly [string, string, string, number, number, number, number, string, string];

const FREEAI_CATALOG_TUPLES: readonly RawTuple[] = [
  ["auto", "Free.ai Auto (Qwen4 35B)", "Qwen", 32768, 16384, 0, 0, "svtc", "General chat on Free.ai engine with automatic Qwen4 35B routing and vision support."],
  ["auto-coding", "Auto Coding", "Qwen", 32768, 16384, 0, 0, "stc", "Code generation and agentic engineering variant routed via ProRouter unified API."],
  ["auto-reasoning", "Auto Reasoning (Thinking)", "Qwen", 32768, 16384, 0, 0, "rst", "Step-by-step reasoning and thinking mode on Qwen4 35B routed via ProRouter unified API."],
  ["auto-fast", "Auto Fast", "Qwen", 32768, 16384, 0, 0, "st", "Low-latency fast inference variant on Qwen4 35B routed via ProRouter unified API."],
  ["auto-chat", "Auto Chat", "Qwen", 32768, 16384, 0, 0, "st", "General conversational chat variant on Qwen4 35B routed via ProRouter unified API."],
  ["qwen7b", "Qwen 7B", "Qwen", 32768, 16384, 0, 0, "st", "Lightweight high-throughput Qwen variant routed via ProRouter unified API."],
  ["qwen3-8b", "Qwen3 8B", "Qwen", 32768, 16384, 0, 0, "st", "Compact Qwen3 8B model routed via ProRouter unified API."],
  ["qwen-coder", "Qwen Coder", "Qwen", 32768, 16384, 0, 0, "stc", "Specialized Qwen coding model routed via ProRouter unified API."],
  ["qwen3-coder", "Qwen3 Coder", "Qwen", 32768, 16384, 0, 0, "stc", "Qwen3 coding & tool-calling model routed via ProRouter unified API."],
  ["mistral", "Mistral (Free.ai Engine)", "Mistral", 32768, 16384, 0, 0, "st", "Mistral-compatible conversational endpoint routed via ProRouter unified API."],
  ["qwen-vl", "Qwen VL", "Qwen", 32768, 16384, 0, 0, "vts", "Multimodal vision-language Qwen model routed via ProRouter unified API."],
  ["qwen25-vl", "Qwen 2.5 VL", "Qwen", 32768, 16384, 0, 0, "vts", "Qwen 2.5 Vision-Language model routed via ProRouter unified API."],
  ["deepseek-r1", "DeepSeek R1", "DeepSeek", 32768, 16384, 0, 0, "rst", "Step-by-step reasoning DeepSeek R1 variant routed via ProRouter unified API."],
  ["deepseek-r1-7b", "DeepSeek R1 7B", "DeepSeek", 32768, 16384, 0, 0, "rst", "Compact 7B step-by-step reasoning DeepSeek R1 variant routed via ProRouter unified API."],
];

export const FREEAI_FRONTEND_MODELS: ModelSummary[] = FREEAI_CATALOG_TUPLES.map(
  ([upstreamId, name, family, ctx, maxOut, inPaise, outPaise, tags, desc], idx) => {
    const slug = upstreamId.trim().toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
    const hasR = tags.includes("r");
    const hasV = tags.includes("v");
    const hasT = tags.includes("t");
    const hasC = tags.includes("c");
    const hasS = tags.includes("s");
    return {
      id: slug,
      slug,
      canonicalModelId: upstreamId,
      name,
      category: hasV ? "vision" : hasC ? "coding" : hasR ? "reasoning" : "fast",
      categoryLabel: hasV ? "Vision & Multimodal" : hasC ? "Coding & Agentic" : "General & Reasoning",
      description: desc,
      providerName: family,
      providerSlug: family.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      type: "chat",
      status: "active",
      isFree: false,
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
      rank: 1850 + idx,
      popularity: Math.max(250, 1800 - idx * 10),
      rating: 90,
      latencyMs: 280,
      available: true,
    };
  },
);
