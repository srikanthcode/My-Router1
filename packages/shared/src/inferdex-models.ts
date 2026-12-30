export const INFERDEX_DEFAULT_BASE_URL = "https://inferdex.dev/v1";

export type InferdexRawTuple = readonly [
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

export const INFERDEX_RAW_MODELS: readonly InferdexRawTuple[] = [
  [
    "inferdex/deepseek-v4.1-flash-1214-batch:free",
    "DeepSeek V4.1 Flash 1214 Batch (Free)",
    "DeepSeek",
    200000,
    65536,
    0,
    0,
    "rvts",
    "DeepSeek V4.1 Flash 1214 Batch via Inferdex — 200K context, 65K output, reasoning_content, tool calling, and vision. Unlimited usage for 7 days.",
  ],
  [
    "inferdex/deepseek-v4.1-flash-1214-flex:free",
    "DeepSeek V4.1 Flash 1214 Flex (Free)",
    "DeepSeek",
    1000000,
    32000,
    0,
    0,
    "rts",
    "DeepSeek V4.1 Flash 1214 Flex via Inferdex — 1M context, 32K output, reasoning_content, and tool calling. Unlimited usage for 7 days.",
  ],
  [
    "inferdex/muse-ember-1.1:free",
    "Muse Ember 1.1 (Free)",
    "Muse",
    1048570,
    65536,
    0,
    0,
    "rvs",
    "Muse Ember 1.1 Free via Inferdex — ~1M context, 65K output, internal reasoning, and vision support. Unlimited usage for 7 days.",
  ],
  [
    "inferdex/muse-ember-1.1",
    "Muse Ember 1.1",
    "Muse",
    1048570,
    65536,
    0,
    0,
    "rvs",
    "Muse Ember 1.1 via Inferdex — ~1M context, 65K output, internal reasoning, and vision support. Unlimited usage for 7 days.",
  ],
] as const;

export function toInferdexSlug(upstreamId: string): string {
  return upstreamId.trim().toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
}

export function resolveInferdexFallbackModels(modelSlug: string, limit = 3): string[] {
  const lower = (modelSlug || "").trim().toLowerCase();
  const candidates: string[] = [];
  if (/vision|\bvl\b|omni|image|muse/.test(lower)) {
    candidates.push(
      "inferdex/deepseek-v4.1-flash-1214-batch:free",
      "inferdex/muse-ember-1.1:free",
      "inferdex/muse-ember-1.1",
    );
  } else if (/code|coder|tool|agent/.test(lower)) {
    candidates.push(
      "inferdex/deepseek-v4.1-flash-1214-batch:free",
      "inferdex/deepseek-v4.1-flash-1214-flex:free",
    );
  } else {
    candidates.push(
      "inferdex/deepseek-v4.1-flash-1214-batch:free",
      "inferdex/deepseek-v4.1-flash-1214-flex:free",
      "inferdex/muse-ember-1.1:free",
    );
  }
  return candidates.slice(0, Math.max(1, limit));
}

export function buildInferdexDatabaseSpecs(existingSlugs: ReadonlySet<string>) {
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

  INFERDEX_RAW_MODELS.forEach(([upstreamId, displayName, family, ctx, maxOut, inPaise, outPaise, tags, desc], idx) => {
    const slug = toInferdexSlug(upstreamId);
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
      isFree: true,
      contextWindow: ctx,
      maxOutputTokens: maxOut,
      input: inPaise,
      output: outPaise,
      toolCalls: hasT,
      reasoning: hasR,
      vision: hasV,
      structured: hasS || hasT,
      rank: 25 + idx,
      popularity: 9600 - idx * 20,
      links: [{ provider: "inferdex", providerModelId: upstreamId, priority: 10 }],
    });
  });

  return specs;
}
