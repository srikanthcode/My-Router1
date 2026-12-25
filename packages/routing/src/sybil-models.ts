import { SYBIL_RAW_MODELS } from "@pro/shared";
import type { BackendModel, CapabilityProfile } from "./types.js";

export function buildSybilBackendModels(
  defaultCapsFactory: (o?: Partial<CapabilityProfile>) => CapabilityProfile,
): Record<string, BackendModel> {
  const out: Record<string, BackendModel> = {};
  for (const [upstreamId, displayName, _family, ctx, tags] of SYBIL_RAW_MODELS) {
    const id = `sybil/${upstreamId}`;
    const hasR = tags.includes("r");
    const hasV = tags.includes("v");
    const hasT = tags.includes("t");
    const hasC = tags.includes("c");
    out[id] = {
      id,
      name: `${displayName} (Sybil)`,
      provider: "sybil",
      upstreamModelId: upstreamId,
      tier: ctx >= 262144 ? "powerful" : "fast",
      contextWindow: ctx,
      maxOutputTokens: Math.min(32768, Math.max(4096, Math.floor(ctx / 4))),
      capabilities: defaultCapsFactory({
        reasoning: hasR ? "supported" : "unknown",
        coding: hasC ? "supported" : "unknown",
        tool_calling: hasT ? "supported" : "unknown",
        function_calling: hasT ? "supported" : "unknown",
        vision: hasV ? "supported" : "unsupported",
        image_understanding: hasV ? "supported" : "unsupported",
        long_context: ctx >= 200000 ? "supported" : "unknown",
        low_latency: "supported",
      }),
      verified: true,
      healthStatus: "active",
      isFree: true,
      costPaisePerMillion: { input: 0, output: 0 },
      supportsNativeTools: hasT,
      supportsStreamingTools: hasT,
      supportsVision: hasV,
      supportsReasoning: hasR,
    };
  }
  return out;
}
