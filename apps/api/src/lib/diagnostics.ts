import type { UsageSource } from "@pro/shared";

export interface RequestDiagnosticTraceInput {
  requestId: string;
  endpoint: string;
  toolsReceived: boolean;
  toolsForwarded: boolean;
  providerReturnedToolCalls: boolean;
  toolCallsPreserved: boolean;
  streaming: boolean;
  usageSource: UsageSource;
  toolCount: number;
  toolChoice?: unknown;
  resolvedProvider: string;
  providerModel?: string;
  retryCount: number;
  completed: boolean;
}

/**
 * Safe Stage 1-9 protocol diagnostic trace for debugging tool-calling and
 * streaming behavior without logging raw tool arguments, prompts, or secrets.
 */
export function buildRequestDiagnosticTrace(input: RequestDiagnosticTraceInput): Record<string, unknown> {
  const toolChoiceLabel =
    typeof input.toolChoice === "string"
      ? input.toolChoice
      : input.toolChoice && typeof input.toolChoice === "object"
        ? String((input.toolChoice as { type?: string }).type || "object")
        : null;

  return {
    request_id: input.requestId,
    endpoint: input.endpoint,
    tools_received: input.toolsReceived,
    tools_forwarded: input.toolsForwarded,
    provider_returned_tool_calls: input.providerReturnedToolCalls,
    tool_calls_preserved: input.toolCallsPreserved,
    client_streaming: input.streaming,
    usage_recorded: input.usageSource !== "none",
    usage_source: input.usageSource,
    tool_count: input.toolCount,
    tool_choice: toolChoiceLabel,
    resolved_provider: input.resolvedProvider,
    provider_model: input.providerModel ?? null,
    retry_count: input.retryCount,
    stages: {
      stage1_client_sent_tools: input.toolsReceived,
      stage2_gateway_received_tools: input.toolsReceived,
      stage3_backend_validated_tools: input.toolsReceived,
      stage4_adapter_forwarded_tools: input.toolsForwarded,
      stage5_upstream_accepted_tools: input.toolsForwarded && input.completed,
      stage6_upstream_returned_tool_calls: input.providerReturnedToolCalls,
      stage7_normalizer_preserved_tool_calls: input.toolCallsPreserved,
      stage8_stream_preserved_tool_deltas: input.streaming ? input.toolCallsPreserved : null,
      stage9_client_delivery_complete: input.completed,
    },
  };
}
