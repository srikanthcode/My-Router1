/**
 * Shared verified Sybil AI Hub model definitions (116 chat/reasoning/vision/coding models).
 * Tuple format:
 * [upstreamId, displayName, family, contextWindow, tags]
 * tags: r = reasoning, v = vision, t = tool_calls, c = coding, u = uncensored
 */
export type SybilRawTuple = readonly [string, string, string, number, string];

export const SYBIL_RAW_MODELS: readonly SybilRawTuple[] = [
  ["Qwen/Qwen3-8B", "Qwen3 8B", "Alibaba", 40960, "rt"],
  ["zai-org/GLM-5.3-Flash", "GLM 5.3 Flash", "Z.ai", 262144, "rc"],
  ["deepseek-ai/DeepSeek-V4.1-Flash-1017", "DeepSeek V4.1 Flash 1017", "DeepSeek", 262144, "rtc"],
  ["deepseek-ai/DeepSeek-V4.1-Flash-1214", "DeepSeek V4.1 Flash 1214", "DeepSeek", 262144, "rtc"],
  ["MiniMaxAI/MiniMax-M3.1-Flash", "MiniMax M3.1 Flash", "MiniMax", 524288, "rc"],
  ["nvidia/NVIDIA-Nemotron-3.5-Super-VL-120B-A12B-BF16", "Nemotron 3.5 Super VL", "NVIDIA", 1048576, "rv"],
  ["deepseek-ai/DeepSeek-V4-Flash-0731", "DeepSeek V4 Flash 0731", "DeepSeek", 262144, "rtc"],
  ["deepseek-ai/DeepSeek-V4-Flash", "DeepSeek V4 Flash", "DeepSeek", 262144, "rtc"],
  ["XiaomiMiMo/MiMo-V2.6-Flash-RL", "MiMo V2.6 Flash RL", "MiMo", 524288, "rc"],
  ["nvidia/NVIDIA-Nemotron-3.5-Lightning-30B-A3B-BF16", "Nemotron 3.5 Lightning 30B", "NVIDIA", 262144, "rt"],
  ["Qwen/Qwen3.8-27B-FP8", "Qwen3.8 27B", "Alibaba", 262144, "rvc"],
  ["google/gemma-4-26B-A4B-it", "Gemma 4 26B A4B", "Google", 262144, "v"],
  ["Qwen/Qwen3.6-35B-A3B-FP8", "Qwen3.6 35B A3B", "Alibaba", 262144, "rc"],
  ["google/gemma-4-31B-it", "Gemma 4 31B", "Google", 262144, "v"],
  ["mistralai/Mistral-Nemo-Instruct-2407", "Mistral Nemo Instruct", "Mistral", 131072, ""],
  ["openai/gpt-oss-120b", "gpt-oss 120B", "OpenAI", 131072, "rt"],
  ["openai/gpt-oss-20b", "gpt-oss 20B", "OpenAI", 131072, "rt"],
  ["RecursiveSI/flint", "Flint", "RecursiveSI", 131072, "rc"],
  ["nvidia/Nemotron-3-Nano-Omni-30B-A3B-Reasoning-FP8", "Nemotron 3 Nano Omni 30B", "NVIDIA", 262144, "rv"],
  ["CohereLabs/North-Mini-Code-1.0-fp8", "North Mini Code 1.0", "Cohere", 500000, "c"],
  ["Qwen/Qwen3.5-35B-A3B-FP8", "Qwen3.5 35B A3B", "Alibaba", 262144, "rc"],
  ["Qwen/Qwen3.5-9B", "Qwen3.5 9B", "Alibaba", 262144, "r"],
  ["mrfakename/GLM-5.3-Flash-abliterated", "GLM 5.3 Flash Abliterated", "Z.ai", 262144, "rcu"],
  ["mrfakename/DeepSeek-V4.1-Flash-1017-abliterated", "DeepSeek V4.1 Flash 1017 Abliterated", "DeepSeek", 262144, "rtcu"],
  ["Qwen/Qwen3-30B-A3B-Instruct-2507-FP8", "Qwen3 30B A3B Instruct 2507", "Alibaba", 262144, "c"],
  ["Qwen/Qwen3.5-27B-FP8", "Qwen3.5 27B", "Alibaba", 262144, "rvc"],
  ["Qwen/Qwen3.6-27B-FP8", "Qwen3.6 27B", "Alibaba", 262144, "rvc"],
  ["Qwen/Qwen3-32B-FP8", "Qwen3 32B", "Alibaba", 40960, "r"],
  ["Qwen/Qwen3-Coder-Next-FP8", "Qwen3 Coder Next", "Alibaba", 262144, "c"],
  ["meta-models/Muse-Glimmer-30B", "Muse Glimmer 30B", "Meta", 131072, "rvc"],
  ["grafanalabs/o11y-1-flash-fp8", "O11y-1 Flash", "Grafana Labs", 262144, "vt"],
  ["sybil/north-alpha-1", "North Alpha 1", "Sybil", 262144, "r"],
  ["RecursiveSI/flint-v1.1", "Flint v1.1", "RecursiveSI", 131072, "rtc"],
  ["zai-org/GLM-4.7-Flash", "GLM-4.7-Flash", "Z.ai", 202752, "rtc"],
  ["Qwen/Qwen3-Coder-30B-A3B-Instruct", "Qwen3 Coder 30B A3B", "Alibaba", 262144, "tc"],
  ["openai/gpt-oss-safeguard-20b", "gpt-oss-safeguard 20B", "OpenAI", 131072, "r"],
  ["nvidia/NVIDIA-Nemotron-3-Nano-30B-A3B-BF16", "Nemotron 3 Nano 30B A3B", "NVIDIA", 262144, "rt"],
  ["Qwen/Qwen3-Next-80B-A3B-Instruct-FP8", "Qwen3 Next 80B A3B Instruct", "Alibaba", 262144, "t"],
  ["Qwen/Qwen3-14B", "Qwen3 14B", "Alibaba", 40960, "rt"],
  ["ibm-granite/granite-4.2-8b", "Granite 4.2 8B", "IBM", 131072, "rt"],
  ["Sao10K/L3-8B-Lunaris-v1", "L3 8B Lunaris v1", "Sao10K", 8192, ""],
  ["microsoft/phi-4", "Phi-4", "Microsoft", 16384, ""],
  ["nvidia/Nemotron-Labs-Cascade-3-30B-A3B", "Nemotron Labs Cascade 3 30B A3B", "NVIDIA", 262144, "rt"],
  ["Qwen/Qwen2.5-Coder-32B-Instruct", "Qwen2.5 Coder 32B", "Alibaba", 32768, "c"],
  ["HuggingFaceSwarms/SmolSwarm-9B", "SmolSwarm 9B", "HuggingFace", 262144, "rtc"],
  ["Nanbeige/Nanbeige4.3-3B", "Nanbeige 4.3 3B", "Nanbeige", 262144, "rt"],
  ["Qwen/Qwen3-Next-80B-A3B-Thinking-FP8", "Qwen3 Next 80B A3B Thinking", "Alibaba", 262144, "rt"],
  ["meta-models/Muse-Glimmer-1.5-30B", "Muse Glimmer 1.5 30B", "Meta", 131072, "rvt"],
  ["Qwen/Qwen3-VL-30B-A3B-Instruct-FP8", "Qwen3 VL 30B A3B Instruct", "Alibaba", 262144, "vt"],
  ["Qwen/Qwen3-VL-8B-Instruct", "Qwen3 VL 8B Instruct", "Alibaba", 262144, "vt"],
  ["RadixArk/DaisyRose-27B", "DaisyRose 27B", "RadixArk", 262144, "rvt"],
  ["ByteDance-Seed/UI-TARS-1.5-7B", "UI-TARS 1.5 7B", "ByteDance", 128000, "vc"],
  ["Qwen/Qwen3.5-4B", "Qwen3.5 4B", "Alibaba", 262144, "rvt"],
  ["google/gemma-4-E4B-it", "Gemma 4 E4B", "Google", 131072, "rvt"],
  ["google/gemma-4-E2B-it", "Gemma 4 E2B", "Google", 131072, "rvt"],
  ["Qwen/Qwen3.5-2B", "Qwen3.5 2B", "Alibaba", 262144, "vt"],
  ["PaddlePaddle/PaddleOCR-VL-1.8", "PaddleOCR-VL 1.8", "PaddlePaddle", 131072, "v"],
  ["Qwen/Qwen3-VL-32B-Instruct-FP8", "Qwen3 VL 32B Instruct", "Alibaba", 131072, "vt"],
  ["zai-org/GLM-4.6V-Flash", "GLM-4.6V-Flash", "Z.ai", 131072, "rvt"],
  ["ServiceNow-AI/Apriel-Agent-26B-A4B-Preview", "Apriel Agent 26B A4B Preview", "ServiceNow", 262144, "rvtc"],
  ["nvidia/NVIDIA-Nemotron-3.5-Bolt-E4B-BF16", "NVIDIA Nemotron 3.5 Bolt E4B", "NVIDIA", 65536, "rvt"],
  ["Qwen/Qwen2.5-Coder-7B-Instruct", "Qwen2.5-Coder-7B-Instruct", "Alibaba", 32768, "tc"],
  ["Qwen/Qwen3-VL-2B-Instruct", "Qwen3-VL-2B-Instruct", "Alibaba", 131072, "vt"],
  ["ibm-granite/granite-4.2-3b", "Granite 4.2 3B", "IBM", 131072, "rt"],
  ["dphn/Dolphin-Mistral-24B-Venice-Edition", "Dolphin-Mistral-24B-Venice-Edition", "dphn", 131072, "vt"],
  ["dots-studio/dots.ocr", "dots.ocr", "dots-studio", 131072, "v"],
  ["microsoft/Phi-4-mini-instruct", "Phi-4-mini-instruct", "Microsoft", 131072, ""],
  ["DavidAU/Qwen3.6-27B-Fable-Fusion-711-Uncensored-Heretic-NM-DAU-MTP", "Qwen3.6 27B Fable Fusion", "DavidAU", 262144, "rvtu"],
  ["DavidAU/Qwen3.8-27B-TURBO-Fable-Cold-Fusion-735-882-Heretic-Uncensored-NM-DAU", "Qwen3.8 27B Turbo Fable Cold Fusion", "DavidAU", 262144, "rvtu"],
  ["Qwen/Qwen3-VL-4B-Instruct", "Qwen3-VL-4B-Instruct", "Alibaba", 131072, "vt"],
  ["huihui-ai/Huihui-Qwen3.8-27B-abliterated", "Huihui-Qwen3.8-27B-abliterated", "huihui-ai", 262144, "rvtu"],
  ["deepseek-ai/DeepSeek-R1-0528-Qwen3-8B", "DeepSeek-R1-0528-Qwen3-8B", "DeepSeek", 131072, "rt"],
  ["Qwen/Qwen2-VL-7B-Instruct", "Qwen2-VL-7B-Instruct", "Alibaba", 32768, "v"],
  ["ibm-granite/granite-4.2-30b", "Granite 4.2 30B", "IBM", 65536, "rt"],
  ["ornith-ai/Ornith-1.5-9B", "Ornith-1.5-9B", "ornith-ai", 262144, "rvt"],
  ["Qwen/Qwen2.5-7B-Instruct", "Qwen2.5-7B-Instruct", "Alibaba", 32768, "t"],
  ["ornith-ai/Ornith-1.5-35B-A3B", "Ornith-1.5-35B-A3B", "ornith-ai", 262144, "rvt"],
  ["openbmb/MiniCPM5-2B", "MiniCPM5-2B", "OpenBMB", 131072, "rt"],
  ["Qwen/Qwen3-30B-A3B", "Qwen3-30B-A3B", "Alibaba", 40960, "rt"],
  ["deepseek-ai/DeepSeek-R1-Distill-Qwen-7B", "DeepSeek-R1-Distill-Qwen-7B", "DeepSeek", 131072, "r"],
  ["PaddlePaddle/PaddleOCR-VL-1.6", "PaddleOCR-VL-1.6", "PaddlePaddle", 131072, "v"],
  ["Qwen/Qwen3-4B", "Qwen3-4B", "Alibaba", 40960, "rt"],
  ["Qwen/Qwen3-4B-Instruct-2507", "Qwen3-4B-Instruct-2507", "Alibaba", 131072, "t"],
  ["Qwen/Qwen2.5-0.5B-Instruct", "Qwen2.5-0.5B-Instruct", "Alibaba", 32768, "t"],
  ["Qwen/Qwen2.5-Coder-14B-Instruct", "Qwen2.5-Coder-14B-Instruct", "Alibaba", 32768, "tc"],
  ["huihui-ai/Huihui-Ornith-1.5-35B-A3B-abliterated", "Huihui-Ornith-1.5-35B-A3B-abliterated", "huihui-ai", 262144, "rvtu"],
  ["PaddlePaddle/PaddleOCR-VL", "PaddleOCR-VL", "PaddlePaddle", 131072, "v"],
  ["Qwen/QwQ-32B", "QwQ-32B", "Alibaba", 40960, "rt"],
  ["XHToken/Spark-X2.6-4B", "Spark-X2.6-4B", "XHToken", 262144, "rt"],
  ["Qwen/Qwen3-0.6B", "Qwen3-0.6B", "Alibaba", 40960, "rt"],
  ["XiaomiMiMo/MiMo-V2.6-Distill-Qwen-9B", "MiMo-V2.6-Distill-Qwen-9B", "MiMo", 262144, "rvt"],
  ["DavidAU/Qwen3.5-9B-The-Defiant-Fable-Uncensored-Heretic-NEO-IMATRIX-MAX-MTP", "Qwen3.5-9B Defiant Fable", "DavidAU", 262144, "rvtu"],
  ["empero-ai/Qwen3.8-4B-Distill", "Qwen3.8-4B-Distill", "empero-ai", 262144, "rvt"],
  ["allenai/DR-Tulu2-4B", "DR-Tulu2-4B", "AllenAI", 262144, "rvt"],
  ["openbmb/MiniCPM5-1B", "MiniCPM5-1B", "OpenBMB", 131072, "rt"],
  ["zai-org/GLM-4.5-Air-FP8", "GLM-4.5-Air-FP8", "Z.ai", 65536, "rt"],
  ["google/gemma-4-12B-it", "Gemma 4 12B IT", "Google", 262144, "rvt"],
  ["nvidia/NVIDIA-Nemotron-3.5-Bolt-E2B-BF16", "NVIDIA Nemotron 3.5 Bolt E2B", "NVIDIA", 131072, "rvt"],
  ["internlm/Sage-Evolve-35B", "Sage-Evolve-35B", "InternLM", 262144, "rvt"],
  ["empero-ai/Qwen3.8-9B-Distill", "Qwen3.8-9B-Distill", "empero-ai", 262144, "rvt"],
  ["Qwen/Qwen2.5-72B-Instruct", "Qwen2.5-72B-Instruct", "Alibaba", 32768, "t"],
  ["Qwen/Qwen2.5-VL-7B-Instruct", "Qwen2.5-VL-7B-Instruct", "Alibaba", 128000, "vt"],
  ["IFM/K2-Horizon-7B", "K2-Horizon-7B", "IFM", 131072, "rt"],
  ["Qwen/Qwen2.5-32B-Instruct", "Qwen2.5-32B-Instruct", "Alibaba", 32768, "t"],
  ["deepseek-ai/DeepSeek-R1-Distill-Qwen-1.5B", "DeepSeek-R1-Distill-Qwen-1.5B", "DeepSeek", 131072, "r"],
  ["Qwen/Qwen2.5-3B-Instruct", "Qwen2.5-3B-Instruct", "Alibaba", 32768, "t"],
  ["ornith-ai/Ornith-1.0-9B", "Ornith-1.0-9B", "ornith-ai", 262144, "rvt"],
  ["deepseek-ai/DeepSeek-R1-Distill-Llama-8B", "DeepSeek-R1-Distill-Llama-8B", "DeepSeek", 131072, "r"],
  ["meta-llama/Llama-3.2-3B-Instruct", "Llama-3.2-3B-Instruct", "Meta", 131072, "t"],
  ["ibm-granite/granite-4.0-1b", "Granite 4.0 1B", "IBM", 131072, "t"],
  ["google/gemma-3-12b-it", "Gemma 3 12B IT", "Google", 131072, "v"],
  ["google/gemma-3-27b-it", "Gemma 3 27B IT", "Google", 131072, "v"],
  ["empero-ai/Qwythos-9B-Claude-Mythos-5-1M", "Qwythos-9B-Claude-Mythos-5-1M", "empero-ai", 262144, "rvt"],
  ["mistralai/Mistral-7B-Instruct-v0.2", "Mistral-7B-Instruct-v0.2", "Mistral", 32768, ""],
  ["meta-llama/Llama-3.1-8B-Instruct", "Llama-3.1-8B-Instruct", "Meta", 131072, "t"],
  ["third-intelligence/edama-petit-0.1-31b-a3b", "edama-petit-0.1-31b-a3b", "Third Intelligence", 262144, "rt"],
] as const;

export const SYBIL_EXISTING_MODEL_LINKS: Record<string, string> = {
  "deepseek-ai/DeepSeek-V4.1-Flash-1214": "deepseek-v4.1-flash-1214-free",
  "deepseek-ai/DeepSeek-V4.1-Flash-1017": "deepseek-v4.1-flash",
  "zai-org/GLM-5.3-Flash": "glm-5.3-flash",
  "MiniMaxAI/MiniMax-M3.1-Flash": "minimax-m3.1-flash",
  "nvidia/NVIDIA-Nemotron-3.5-Super-VL-120B-A12B-BF16": "nemotron-3.5-super-vl",
  "nvidia/NVIDIA-Nemotron-3.5-Lightning-30B-A3B-BF16": "nemotron-3.5-lightning",
  "Qwen/Qwen3.8-27B-FP8": "qwen3.8-27b",
  "google/gemma-4-31B-it": "gemma-4-31b-it",
  "openai/gpt-oss-120b": "gpt-oss-120b",
  "openai/gpt-oss-20b": "gpt-oss-20b",
  "nvidia/Nemotron-3-Nano-Omni-30B-A3B-Reasoning-FP8": "nemotron-3-nano-omni-30b",
  "Qwen/Qwen3.6-27B-FP8": "qwen3.6-27b",
};

export function toSybilSlug(upstreamId: string): string {
  const base = upstreamId.includes("/") ? upstreamId.split("/").slice(1).join("-") : upstreamId;
  return base.toLowerCase();
}

export function buildSybilDatabaseSpecs(): Array<{
  slug: string;
  canonicalId: string;
  name: string;
  description: string;
  isFree: boolean;
  contextWindow: number;
  maxOutputTokens: number;
  input: number;
  output: number;
  toolCalls: boolean;
  reasoning: boolean;
  vision: boolean;
  structured: boolean;
  rank: number;
  popularity: number;
  links: Array<{ provider: string; providerModelId: string; priority: number }>;
}> {
  const existingTargetSlugs = new Set([
    "deepseek-v4.1-flash-1214-free",
    "deepseek-v4.1-flash",
    "glm-5.3-flash",
    "minimax-m3.1-flash",
    "qwen3.8-27b",
    "gpt-oss-120b",
    "gpt-oss-20b",
    "qwen3.6-27b",
    "qwen2.5-1.5b-instruct",
    "claude-haiku-5.5",
    "gpt-6-luna",
    "mimo-v2.6-flash",
    "mistral-small-3.2",
    "kimi-k3.1-pro",
    "kimi-k3",
    "glm-5.4",
    "glm-5.3",
    "qwen4-max",
    "qwen4-35b-a3b",
    "qwen3.7-plus",
    "qwen3.7-flash",
    "minimax-m4",
    "step-5",
    "gpt-6.2-sol",
    "claude-sonnet-5.5",
    "claude-opus-5.5",
    "gemini-4-carbon",
  ]);
  const seen = new Set<string>(existingTargetSlugs);
  const specs: ReturnType<typeof buildSybilDatabaseSpecs> = [];

  SYBIL_RAW_MODELS.forEach(([upstreamId, displayName, family, ctx, tags], idx) => {
    const slug = toSybilSlug(upstreamId);
    if (seen.has(slug)) return;
    seen.add(slug);

    const hasR = tags.includes("r");
    const hasV = tags.includes("v");
    const hasT = tags.includes("t");
    const hasU = tags.includes("u");
    specs.push({
      slug,
      canonicalId: upstreamId,
      name: displayName,
      description: `${displayName} by ${family} with ${Math.round(ctx / 1000)}K context${hasU ? " (uncensored)" : ""}. Available via ProRouter PAYG and the ₹100 5-Day All-Models Unlimited Pass.`,
      isFree: false,
      contextWindow: ctx,
      maxOutputTokens: Math.min(32768, Math.max(4096, Math.floor(ctx / 4))),
      input: 900,
      output: 2700,
      toolCalls: hasT,
      reasoning: hasR,
      vision: hasV,
      structured: true,
      rank: 30 + idx,
      popularity: Math.max(40, 88 - Math.floor(idx / 3)),
      links: [{ provider: "sybil", providerModelId: upstreamId, priority: 10 }],
    });
  });

  return specs;
}
