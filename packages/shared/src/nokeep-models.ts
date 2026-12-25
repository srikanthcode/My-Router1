export const NOKEEP_DEFAULT_BASE_URL = "https://nokeep.ai/v1";

export type NokeepRawTuple = readonly [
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

export const NOKEEP_RAW_MODELS: readonly NokeepRawTuple[] = [
  [
    "deepseek-v4.1-flash-1214-uncensored",
    "DeepSeek V4.1 Flash 1214 Uncensored",
    "DeepSeek",
    1000000,
    131072,
    4365,
    16975,
    "rvtsu",
    "Uncensored DeepSeek V4.1 Flash 1214 with 1M context, vision, reasoning, and tool calling routed via ProRouter unified API.",
  ],
  [
    "glm-5.3-flash-uncensored",
    "GLM 5.3 Flash Uncensored",
    "Zhipu AI",
    1000000,
    131072,
    1940,
    6305,
    "rvtsu",
    "Uncensored GLM 5.3 Flash with 1M context, vision, reasoning, and tool calling routed via ProRouter unified API.",
  ],
  [
    "qwen4-35b-a3b-uncensored",
    "Qwen4 35B Uncensored",
    "Qwen",
    262144,
    32768,
    1455,
    4365,
    "rvtsuc",
    "Uncensored Qwen4 35B-A3B with 262K context, vision, reasoning, and tool calling routed via ProRouter unified API.",
  ],
  [
    "glistening-gem-31b-v2.2",
    "Glistening Gem 31B v2.2 (Uncensored)",
    "Google",
    65536,
    16384,
    1940,
    5820,
    "vsu",
    "Uncensored Glistening Gem 31B v2.2 multimodal community tune with 65K context routed via ProRouter unified API.",
  ],
  [
    "chroma",
    "Chroma (Uncensored Image)",
    "WaveSpeed",
    131072,
    32768,
    2910,
    8730,
    "viu",
    "Uncensored Chroma high-detail image generation model routed via ProRouter unified API.",
  ],
  [
    "z-image-turbo",
    "Z-Image Turbo (Uncensored Image)",
    "Zhipu AI",
    131072,
    32768,
    2910,
    8730,
    "viu",
    "Uncensored Z-Image Turbo fast image generation model routed via ProRouter unified API.",
  ],
  [
    "wai-illustrious",
    "WAI Illustrious (Uncensored Image)",
    "Open Weights",
    131072,
    32768,
    2910,
    8730,
    "viu",
    "Uncensored WAI Illustrious image generation model routed via ProRouter unified API.",
  ],
  [
    "krea-2-turbo",
    "Krea 2 Turbo (Uncensored Image)",
    "Open Weights",
    131072,
    32768,
    7760,
    11640,
    "viu",
    "Uncensored Krea 2 Turbo multi-aspect image generation model routed via ProRouter unified API.",
  ],
  [
    "minimax-h3-max-turbo",
    "MiniMax H3 Max Turbo (Video)",
    "MiniMax",
    131072,
    32768,
    4365,
    13580,
    "vmu",
    "Uncensored MiniMax H3 Max Turbo video and audio generation model routed via ProRouter unified API.",
  ],
  [
    "minimax-h3-max",
    "MiniMax H3 Max (Video)",
    "MiniMax",
    131072,
    32768,
    8730,
    27160,
    "vmu",
    "Uncensored MiniMax H3 Max flagship video and audio generation model routed via ProRouter unified API.",
  ],
] as const;

const NOKEEP_EXACT_SET = new Set(NOKEEP_RAW_MODELS.map(([id]) => id.toLowerCase()));

const UNCENSORED_SLUG_RX =
  /(uncensor|abliterat|heretic|antislop|darkidol|dark-gemistry|chimerax|darksoul|shadowsiren|assguard|unshackled|dolphin|venice-edition|mythalion|fimbulvetr|euryale|rocinante|glistening-gem)/i;

export function toNokeepSlug(upstreamId: string): string {
  return upstreamId.trim().toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
}

export function isUncensoredModelSlug(slug: string): boolean {
  const lower = (slug || "").trim().toLowerCase();
  return NOKEEP_EXACT_SET.has(lower) || UNCENSORED_SLUG_RX.test(lower);
}

/**
 * Uncensored models from NoKeep ONLY back uncensored AI models (or exact NoKeep
 * image/video slugs) — never standard/censored chat models.
 */
export function resolveNokeepUncensoredFallback(slug: string): string | null {
  const lower = (slug || "").trim().toLowerCase();
  if (NOKEEP_EXACT_SET.has(lower)) return lower;
  if (!UNCENSORED_SLUG_RX.test(lower)) return null;
  if (/glm/.test(lower)) return "glm-5.3-flash-uncensored";
  if (/qwen|qwq/.test(lower)) return "qwen4-35b-a3b-uncensored";
  if (/gemma|gemini/.test(lower)) return "glistening-gem-31b-v2.2";
  return "deepseek-v4.1-flash-1214-uncensored";
}

export function buildNokeepDatabaseSpecs(existingSlugs: ReadonlySet<string>) {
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
    imageGeneration: boolean;
    structured: boolean;
    rank: number;
    popularity: number;
    links: Array<{ provider: string; providerModelId: string; priority: number }>;
  }> = [];

  NOKEEP_RAW_MODELS.forEach(([upstreamId, displayName, family, ctx, maxOut, inPaise, outPaise, tags, desc], idx) => {
    const slug = toNokeepSlug(upstreamId);
    if (seen.has(slug)) return;
    seen.add(slug);
    const hasR = tags.includes("r");
    const hasV = tags.includes("v");
    const hasT = tags.includes("t");
    const hasS = tags.includes("s");
    const hasImg = tags.includes("i");
    specs.push({
      slug,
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
      imageGeneration: hasImg,
      structured: hasS || hasT,
      rank: 1900 + idx,
      popularity: Math.max(300, 1850 - idx * 10),
      links: [{ provider: "nokeep", providerModelId: upstreamId, priority: 18 }],
    });
  });

  return specs;
}
