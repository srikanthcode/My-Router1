import { resolveGrexlabsPrimaryModel } from "./grexlabs-fallback.js";

export const FREEAI_DEFAULT_BASE_URL = "https://api.free.ai/v1";

export type FreeAiRawTuple = readonly [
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

export const FREEAI_RAW_MODELS: readonly FreeAiRawTuple[] = [
  [
    "auto",
    "Free.ai Auto (Qwen4 35B)",
    "Qwen",
    32768,
    16384,
    0,
    0,
    "svtc",
    "General chat on Free.ai engine with automatic Qwen4 35B routing and vision support.",
  ],
  [
    "auto-coding",
    "Auto Coding",
    "Qwen",
    32768,
    16384,
    0,
    0,
    "stc",
    "Code generation and agentic engineering variant routed via ProRouter unified API.",
  ],
  [
    "auto-reasoning",
    "Auto Reasoning (Thinking)",
    "Qwen",
    32768,
    16384,
    0,
    0,
    "rst",
    "Step-by-step reasoning and thinking mode on Qwen4 35B routed via ProRouter unified API.",
  ],
  [
    "auto-fast",
    "Auto Fast",
    "Qwen",
    32768,
    16384,
    0,
    0,
    "st",
    "Low-latency fast inference variant on Qwen4 35B routed via ProRouter unified API.",
  ],
  [
    "auto-chat",
    "Auto Chat",
    "Qwen",
    32768,
    16384,
    0,
    0,
    "st",
    "General conversational chat variant on Qwen4 35B routed via ProRouter unified API.",
  ],
  [
    "qwen7b",
    "Qwen 7B",
    "Qwen",
    32768,
    16384,
    0,
    0,
    "st",
    "Lightweight high-throughput Qwen variant routed via ProRouter unified API.",
  ],
  [
    "qwen3-8b",
    "Qwen3 8B",
    "Qwen",
    32768,
    16384,
    0,
    0,
    "st",
    "Compact Qwen3 8B model routed via ProRouter unified API.",
  ],
  [
    "qwen-coder",
    "Qwen Coder",
    "Qwen",
    32768,
    16384,
    0,
    0,
    "stc",
    "Specialized Qwen coding model routed via ProRouter unified API.",
  ],
  [
    "qwen3-coder",
    "Qwen3 Coder",
    "Qwen",
    32768,
    16384,
    0,
    0,
    "stc",
    "Qwen3 coding & tool-calling model routed via ProRouter unified API.",
  ],
  [
    "mistral",
    "Mistral (Free.ai Engine)",
    "Mistral",
    32768,
    16384,
    0,
    0,
    "st",
    "Mistral-compatible conversational endpoint routed via ProRouter unified API.",
  ],
  [
    "qwen-vl",
    "Qwen VL",
    "Qwen",
    32768,
    16384,
    0,
    0,
    "vts",
    "Multimodal vision-language Qwen model routed via ProRouter unified API.",
  ],
  [
    "qwen25-vl",
    "Qwen 2.5 VL",
    "Qwen",
    32768,
    16384,
    0,
    0,
    "vts",
    "Qwen 2.5 Vision-Language model routed via ProRouter unified API.",
  ],
  [
    "deepseek-r1",
    "DeepSeek R1",
    "DeepSeek",
    32768,
    16384,
    0,
    0,
    "rst",
    "Step-by-step reasoning DeepSeek R1 variant routed via ProRouter unified API.",
  ],
  [
    "deepseek-r1-7b",
    "DeepSeek R1 7B",
    "DeepSeek",
    32768,
    16384,
    0,
    0,
    "rst",
    "Compact 7B step-by-step reasoning DeepSeek R1 variant routed via ProRouter unified API.",
  ],
] as const;

export function toFreeAiSlug(upstreamId: string): string {
  return upstreamId.trim().toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
}

export function resolveFreeAiFallbackModels(modelSlug: string, limit = 3): string[] {
  const lower = (modelSlug || "").trim().toLowerCase();
  const candidates: string[] = [];
  if (/vision|\bvl\b|omni|image/.test(lower)) {
    candidates.push("qwen-vl", "qwen25-vl", "auto");
  } else if (/code|coder|devstral|codex|swe/.test(lower)) {
    candidates.push("auto-coding", "qwen-coder", "qwen3-coder");
  } else if (/deepseek-r1|reason|thinking|\bo1\b|\bo3\b|\bo4\b/.test(lower)) {
    candidates.push("auto-reasoning", "deepseek-r1", "deepseek-r1-7b");
  } else if (/mistral/.test(lower)) {
    candidates.push("mistral", "auto", "auto-chat");
  } else if (/flash|mini|nano|fast|lite/.test(lower)) {
    candidates.push("auto-fast", "qwen7b", "auto");
  } else {
    candidates.push("auto", "auto-chat", "auto-coding");
  }
  const deduped: string[] = [];
  for (const c of candidates) {
    if (!deduped.includes(c)) deduped.push(c);
    if (deduped.length >= Math.max(1, limit)) break;
  }
  return deduped;
}

export function buildFreeAiDatabaseSpecs(existingSlugs: ReadonlySet<string>) {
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

  FREEAI_RAW_MODELS.forEach(([upstreamId, displayName, family, ctx, maxOut, inPaise, outPaise, tags, desc], idx) => {
    const slug = toFreeAiSlug(upstreamId);
    if (seen.has(slug)) return;
    seen.add(slug);
    const hasR = tags.includes("r");
    const hasV = tags.includes("v");
    const hasT = tags.includes("t");
    const hasS = tags.includes("s");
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
      structured: hasS || hasT,
      rank: 1850 + idx,
      popularity: Math.max(250, 1800 - idx * 10),
      links: [
        { provider: "freeai", providerModelId: upstreamId, priority: 17 },
        { provider: "grexlabs", providerModelId: resolveGrexlabsPrimaryModel(slug), priority: 26 },
      ],
    });
  });

  return specs;
}
