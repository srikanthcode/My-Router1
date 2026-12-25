import { resolveGrexlabsPrimaryModel } from "./grexlabs-fallback.js";

export const BEATAPI_DEFAULT_BASE_URL = "https://api.beatapi.io/v1";

export type BeatApiRawTuple = readonly [
  upstreamId: string,
  displayName: string,
  family: string,
  contextWindow: number,
  maxOutputTokens: number,
  inputPaisePer1M: number,
  outputPaisePer1M: number,
  tags: string,
  description: string,
];

export const BEATAPI_RAW_MODELS: readonly BeatApiRawTuple[] = [
  [
    "claude-fable-5-1",
    "Claude Fable 5 1",
    "Anthropic",
    1000000,
    65536,
    4500,
    18000,
    "rtsvc",
    "Claude Fable 5 1 by Anthropic with 1M context routed via ProRouter unified API."
  ],
  [
    "claude-fable-5-2",
    "Claude Fable 5 2",
    "Anthropic",
    1000000,
    65536,
    4500,
    18000,
    "rtsvc",
    "Claude Fable 5 2 by Anthropic with 1M context routed via ProRouter unified API."
  ],
  [
    "claude-haiku-4-5-20251001",
    "Claude Haiku 4 5 20251001",
    "Anthropic",
    1000000,
    65536,
    4500,
    18000,
    "rtsvc",
    "Claude Haiku 4 5 20251001 by Anthropic with 1M context routed via ProRouter unified API."
  ],
  [
    "claude-haiku-5-5",
    "Claude Haiku 5 5",
    "Anthropic",
    1000000,
    65536,
    4500,
    18000,
    "rtsvc",
    "Claude Haiku 5 5 by Anthropic with 1M context routed via ProRouter unified API."
  ],
  [
    "claude-opus-5",
    "Claude Opus 5",
    "Anthropic",
    1000000,
    65536,
    4500,
    18000,
    "rtsvc",
    "Claude Opus 5 by Anthropic with 1M context routed via ProRouter unified API."
  ],
  [
    "claude-opus-5-5",
    "Claude Opus 5 5",
    "Anthropic",
    1000000,
    65536,
    4500,
    18000,
    "rtsvc",
    "Claude Opus 5 5 by Anthropic with 1M context routed via ProRouter unified API."
  ],
  [
    "claude-opus-5-6",
    "Claude Opus 5 6",
    "Anthropic",
    1000000,
    65536,
    4500,
    18000,
    "rtsvc",
    "Claude Opus 5 6 by Anthropic with 1M context routed via ProRouter unified API."
  ],
  [
    "claude-sonnet-5",
    "Claude Sonnet 5",
    "Anthropic",
    1000000,
    65536,
    4500,
    18000,
    "rtsvc",
    "Claude Sonnet 5 by Anthropic with 1M context routed via ProRouter unified API."
  ],
  [
    "claude-sonnet-5-5",
    "Claude Sonnet 5 5",
    "Anthropic",
    1000000,
    65536,
    4500,
    18000,
    "rtsvc",
    "Claude Sonnet 5 5 by Anthropic with 1M context routed via ProRouter unified API."
  ],
  [
    "claude-sonnet-5-6",
    "Claude Sonnet 5 6",
    "Anthropic",
    1000000,
    65536,
    4500,
    18000,
    "rtsvc",
    "Claude Sonnet 5 6 by Anthropic with 1M context routed via ProRouter unified API."
  ],
  [
    "gpt-5.6-luna",
    "GPT 5.6 Luna",
    "OpenAI",
    262144,
    65536,
    4500,
    18000,
    "rts",
    "GPT 5.6 Luna by OpenAI with 262K context routed via ProRouter unified API."
  ],
  [
    "gpt-5.6-sol",
    "GPT 5.6 Sol",
    "OpenAI",
    262144,
    65536,
    4500,
    18000,
    "rts",
    "GPT 5.6 Sol by OpenAI with 262K context routed via ProRouter unified API."
  ],
  [
    "gpt-5.6-terra",
    "GPT 5.6 Terra",
    "OpenAI",
    262144,
    65536,
    4500,
    18000,
    "rts",
    "GPT 5.6 Terra by OpenAI with 262K context routed via ProRouter unified API."
  ],
  [
    "gpt-6-astra",
    "GPT 6 Astra",
    "OpenAI",
    1000000,
    65536,
    4500,
    18000,
    "rtsv",
    "GPT 6 Astra by OpenAI with 1M context routed via ProRouter unified API."
  ],
  [
    "gpt-6-luna",
    "GPT 6 Luna",
    "OpenAI",
    1000000,
    65536,
    4500,
    18000,
    "rtsv",
    "GPT 6 Luna by OpenAI with 1M context routed via ProRouter unified API."
  ],
  [
    "gpt-6-sol",
    "GPT 6 Sol",
    "OpenAI",
    1000000,
    65536,
    4500,
    18000,
    "rtsv",
    "GPT 6 Sol by OpenAI with 1M context routed via ProRouter unified API."
  ],
  [
    "gpt-6.1-sol",
    "GPT 6.1 Sol",
    "OpenAI",
    1000000,
    65536,
    4500,
    18000,
    "rtsv",
    "GPT 6.1 Sol by OpenAI with 1M context routed via ProRouter unified API."
  ],
  [
    "gpt-6.1-terra",
    "GPT 6.1 Terra",
    "OpenAI",
    1000000,
    65536,
    4500,
    18000,
    "rtsv",
    "GPT 6.1 Terra by OpenAI with 1M context routed via ProRouter unified API."
  ],
  [
    "gpt-6.2-astra",
    "GPT 6.2 Astra",
    "OpenAI",
    1000000,
    65536,
    4500,
    18000,
    "rtsv",
    "GPT 6.2 Astra by OpenAI with 1M context routed via ProRouter unified API."
  ],
  [
    "gpt-6.2-sol",
    "GPT 6.2 Sol",
    "OpenAI",
    1000000,
    65536,
    4500,
    18000,
    "rtsv",
    "GPT 6.2 Sol by OpenAI with 1M context routed via ProRouter unified API."
  ],
  [
    "gpt-6.3-astra",
    "GPT 6.3 Astra",
    "OpenAI",
    1000000,
    65536,
    4500,
    18000,
    "rtsv",
    "GPT 6.3 Astra by OpenAI with 1M context routed via ProRouter unified API."
  ],
  [
    "deepseek-v4-pro-0813",
    "Deepseek V4 Pro 0813",
    "DeepSeek",
    262144,
    65536,
    1200,
    3600,
    "rtsc",
    "Deepseek V4 Pro 0813 by DeepSeek with 262K context routed via ProRouter unified API."
  ],
  [
    "deepseek-v4.1-flash",
    "Deepseek V4.1 Flash",
    "DeepSeek",
    262144,
    65536,
    1200,
    3600,
    "rtsc",
    "Deepseek V4.1 Flash by DeepSeek with 262K context routed via ProRouter unified API."
  ],
  [
    "deepseek-v4-pro-0813-hc",
    "Deepseek V4 Pro 0813 HC",
    "DeepSeek",
    262144,
    65536,
    1200,
    3600,
    "rtsc",
    "Deepseek V4 Pro 0813 HC by DeepSeek with 262K context routed via ProRouter unified API."
  ],
  [
    "deepseek-v4.1-flash-hc",
    "Deepseek V4.1 Flash HC",
    "DeepSeek",
    262144,
    65536,
    1200,
    3600,
    "rtsc",
    "Deepseek V4.1 Flash HC by DeepSeek with 262K context routed via ProRouter unified API."
  ],
  [
    "deepseek-v4.1-flash-free",
    "Deepseek V4.1 Flash Free",
    "DeepSeek",
    262144,
    65536,
    1200,
    3600,
    "rtsc",
    "Deepseek V4.1 Flash Free by DeepSeek with 262K context routed via ProRouter unified API."
  ],
  [
    "glm-5.3-flash-free",
    "Glm 5.3 Flash Free",
    "Z.ai",
    262144,
    65536,
    1200,
    3600,
    "rtsc",
    "Glm 5.3 Flash Free by Z.ai with 262K context routed via ProRouter unified API."
  ],
  [
    "hy4.1-flash-free",
    "Hy4.1 Flash Free",
    "Tencent",
    262144,
    65536,
    1200,
    3600,
    "rtsv",
    "Hy4.1 Flash Free by Tencent with 262K context routed via ProRouter unified API."
  ],
  [
    "kimi-k3.2-flash-free",
    "Kimi K3.2 Flash Free",
    "Moonshot",
    1000000,
    65536,
    1200,
    3600,
    "rts",
    "Kimi K3.2 Flash Free by Moonshot with 1M context routed via ProRouter unified API."
  ],
  [
    "gemini-3.1-pro-preview",
    "Gemini 3.1 Pro Preview",
    "Google",
    1000000,
    65536,
    1200,
    3600,
    "rtsv",
    "Gemini 3.1 Pro Preview by Google with 1M context routed via ProRouter unified API."
  ],
  [
    "gemini-3.1-pro-preview-customtools",
    "Gemini 3.1 Pro Preview Customtools",
    "Google",
    1000000,
    65536,
    1200,
    3600,
    "rtsv",
    "Gemini 3.1 Pro Preview Customtools by Google with 1M context routed via ProRouter unified API."
  ],
  [
    "gemini-3.6-flash",
    "Gemini 3.6 Flash",
    "Google",
    1000000,
    65536,
    1200,
    3600,
    "rtsv",
    "Gemini 3.6 Flash by Google with 1M context routed via ProRouter unified API."
  ],
  [
    "gemini-3.7-flash",
    "Gemini 3.7 Flash",
    "Google",
    1000000,
    65536,
    1200,
    3600,
    "rtsv",
    "Gemini 3.7 Flash by Google with 1M context routed via ProRouter unified API."
  ],
  [
    "gemini-4-argon",
    "Gemini 4 Argon",
    "Google",
    1000000,
    65536,
    1200,
    3600,
    "rtsv",
    "Gemini 4 Argon by Google with 1M context routed via ProRouter unified API."
  ],
  [
    "gemini-4-carbon",
    "Gemini 4 Carbon",
    "Google",
    1000000,
    65536,
    1200,
    3600,
    "rtsv",
    "Gemini 4 Carbon by Google with 1M context routed via ProRouter unified API."
  ],
  [
    "gemini-4-neon",
    "Gemini 4 Neon",
    "Google",
    1000000,
    65536,
    1200,
    3600,
    "rtsv",
    "Gemini 4 Neon by Google with 1M context routed via ProRouter unified API."
  ],
  [
    "gemini-3.8-flash",
    "Gemini 3.8 Flash",
    "Google",
    1000000,
    65536,
    1200,
    3600,
    "rtsv",
    "Gemini 3.8 Flash by Google with 1M context routed via ProRouter unified API."
  ],
  [
    "gemini-4-hydrogen",
    "Gemini 4 Hydrogen",
    "Google",
    1000000,
    65536,
    1200,
    3600,
    "rtsv",
    "Gemini 4 Hydrogen by Google with 1M context routed via ProRouter unified API."
  ],
  [
    "gemini-helium",
    "Gemini Helium",
    "Google",
    1000000,
    65536,
    1200,
    3600,
    "rtsv",
    "Gemini Helium by Google with 1M context routed via ProRouter unified API."
  ],
  [
    "glm-5.3",
    "Glm 5.3",
    "Z.ai",
    262144,
    65536,
    1200,
    3600,
    "rtsc",
    "Glm 5.3 by Z.ai with 262K context routed via ProRouter unified API."
  ],
  [
    "glm-5.3-flash",
    "Glm 5.3 Flash",
    "Z.ai",
    262144,
    65536,
    1200,
    3600,
    "rtsc",
    "Glm 5.3 Flash by Z.ai with 262K context routed via ProRouter unified API."
  ],
  [
    "glm-5.3-flashx",
    "Glm 5.3 Flashx",
    "Z.ai",
    262144,
    65536,
    1200,
    3600,
    "rtsc",
    "Glm 5.3 Flashx by Z.ai with 262K context routed via ProRouter unified API."
  ],
  [
    "glm-5.4",
    "Glm 5.4",
    "Z.ai",
    1000000,
    65536,
    1200,
    3600,
    "rtsc",
    "Glm 5.4 by Z.ai with 1M context routed via ProRouter unified API."
  ],
  [
    "grok-4.5",
    "Grok 4.5",
    "xAI",
    262144,
    65536,
    1200,
    3600,
    "rts",
    "Grok 4.5 by xAI with 262K context routed via ProRouter unified API."
  ],
  [
    "grok-4.6",
    "Grok 4.6",
    "xAI",
    262144,
    65536,
    1200,
    3600,
    "rts",
    "Grok 4.6 by xAI with 262K context routed via ProRouter unified API."
  ],
  [
    "grok-4.7",
    "Grok 4.7",
    "xAI",
    262144,
    65536,
    1200,
    3600,
    "rts",
    "Grok 4.7 by xAI with 262K context routed via ProRouter unified API."
  ],
  [
    "hy3",
    "Hy3",
    "Tencent",
    262144,
    65536,
    1200,
    3600,
    "rtsv",
    "Hy3 by Tencent with 262K context routed via ProRouter unified API."
  ],
  [
    "hy4-preview",
    "Hy4 Preview",
    "Tencent",
    262144,
    65536,
    1200,
    3600,
    "rtsv",
    "Hy4 Preview by Tencent with 262K context routed via ProRouter unified API."
  ],
  [
    "hy4.1-flash",
    "Hy4.1 Flash",
    "Tencent",
    262144,
    65536,
    1200,
    3600,
    "rtsv",
    "Hy4.1 Flash by Tencent with 262K context routed via ProRouter unified API."
  ],
  [
    "kimi-k3",
    "Kimi K3",
    "Moonshot",
    1000000,
    65536,
    1200,
    3600,
    "rts",
    "Kimi K3 by Moonshot with 1M context routed via ProRouter unified API."
  ],
  [
    "kimi-k3.1-pro",
    "Kimi K3.1 Pro",
    "Moonshot",
    1000000,
    65536,
    1200,
    3600,
    "rts",
    "Kimi K3.1 Pro by Moonshot with 1M context routed via ProRouter unified API."
  ],
  [
    "kimi-k3.2-flash",
    "Kimi K3.2 Flash",
    "Moonshot",
    1000000,
    65536,
    1200,
    3600,
    "rts",
    "Kimi K3.2 Flash by Moonshot with 1M context routed via ProRouter unified API."
  ],
  [
    "mimo-v2.5",
    "Mimo V2.5",
    "Xiaomi",
    262144,
    65536,
    1200,
    3600,
    "rts",
    "Mimo V2.5 by Xiaomi with 262K context routed via ProRouter unified API."
  ],
  [
    "mimo-v2.6-flash",
    "Mimo V2.6 Flash",
    "Xiaomi",
    262144,
    65536,
    1200,
    3600,
    "rts",
    "Mimo V2.6 Flash by Xiaomi with 262K context routed via ProRouter unified API."
  ],
  [
    "mimo-v2.6-pro",
    "Mimo V2.6 Pro",
    "Xiaomi",
    262144,
    65536,
    1200,
    3600,
    "rts",
    "Mimo V2.6 Pro by Xiaomi with 262K context routed via ProRouter unified API."
  ],
  [
    "minimax-m3",
    "Minimax M3",
    "MiniMax",
    262144,
    65536,
    1200,
    3600,
    "rts",
    "Minimax M3 by MiniMax with 262K context routed via ProRouter unified API."
  ],
  [
    "minimax-m3.1-flash",
    "Minimax M3.1 Flash",
    "MiniMax",
    262144,
    65536,
    1200,
    3600,
    "rts",
    "Minimax M3.1 Flash by MiniMax with 262K context routed via ProRouter unified API."
  ],
  [
    "minimax-m4",
    "Minimax M4",
    "MiniMax",
    1000000,
    65536,
    1200,
    3600,
    "rts",
    "Minimax M4 by MiniMax with 1M context routed via ProRouter unified API."
  ],
  [
    "muse-wonder",
    "Muse Wonder",
    "Meta",
    262144,
    65536,
    1200,
    3600,
    "rts",
    "Muse Wonder by Meta with 262K context routed via ProRouter unified API."
  ],
  [
    "qwen3.8-flash",
    "Qwen3.8 Flash",
    "Qwen",
    262144,
    65536,
    1200,
    3600,
    "rtsc",
    "Qwen3.8 Flash by Qwen with 262K context routed via ProRouter unified API."
  ],
  [
    "qwen3.8-max",
    "Qwen3.8 Max",
    "Qwen",
    262144,
    65536,
    1200,
    3600,
    "rtsc",
    "Qwen3.8 Max by Qwen with 262K context routed via ProRouter unified API."
  ],
  [
    "qwen4-max",
    "Qwen4 Max",
    "Qwen",
    1000000,
    65536,
    1200,
    3600,
    "rtsc",
    "Qwen4 Max by Qwen with 1M context routed via ProRouter unified API."
  ]
] as const;

export function toBeatApiSlug(upstreamId: string): string {
  const clean = upstreamId.trim().toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
  return clean.replace(/-(\d+)-(\d+)(-|$)/g, "-$1.$2$3");
}

export function buildBeatApiDatabaseSpecs(existingSlugs: ReadonlySet<string>) {
  const seen = new Set<string>(Array.from(existingSlugs).map((s) => s.toLowerCase()));
  const specs: Array<{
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
  }> = [];

  BEATAPI_RAW_MODELS.forEach(([upstreamId, displayName, family, ctx, maxOut, inPaise, outPaise, tags, desc], idx) => {
    const rawLower = upstreamId.toLowerCase();
    const dotSlug = toBeatApiSlug(upstreamId);
    if (seen.has(rawLower) || seen.has(dotSlug)) return;
    seen.add(rawLower);
    seen.add(dotSlug);
    const hasR = tags.includes("r");
    const hasV = tags.includes("v");
    const hasT = tags.includes("t");
    const hasS = tags.includes("s");
    specs.push({
      slug: dotSlug,
      canonicalId: upstreamId,
      name: displayName,
      description: desc || `${displayName} by ${family} via ProRouter unified API.`,
      isFree: false,
      contextWindow: ctx,
      maxOutputTokens: maxOut,
      input: inPaise,
      output: outPaise,
      toolCalls: hasT,
      reasoning: hasR,
      vision: hasV,
      structured: hasS || hasT,
      rank: 1000 + idx,
      popularity: Math.max(400, 2200 - idx * 15),
      links: [
        { provider: "beatapi", providerModelId: upstreamId, priority: 22 },
        { provider: "grexlabs", providerModelId: resolveGrexlabsPrimaryModel(dotSlug), priority: 26 },
      ],
    });
  });

  return specs;
}
