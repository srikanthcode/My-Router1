import type { Currency } from "./money.js";

export type UserRole = "user" | "admin" | "support";
export type ModelStatus = "active" | "coming_soon" | "disabled" | "archived";
export type ModelType = "chat" | "completion" | "embedding" | "image" | "audio";
export type ProviderStatus = "active" | "degraded" | "disabled" | "unknown";
export type Modality = "text" | "image" | "audio" | "video";
/** Whether token counts came from the upstream provider, our estimator, or nothing. */
export type UsageSource = "upstream" | "estimated" | "none";

export interface ModelPricing {
  /** Integer minor units (paise) per 1M input tokens. */
  inputPerMillion: number;
  /** Integer minor units (paise) per 1M output tokens. */
  outputPerMillion: number;
  /** Optional cached-input price per 1M tokens. */
  cachedInputPerMillion?: number;
  currency: Currency;
}

export interface ModelCapabilities {
  modalities: Modality[];
  streaming: boolean;
  toolCalls: boolean;
  structuredOutputs: boolean;
  reasoning: boolean;
  vision: boolean;
  imageGeneration: boolean;
  audio: boolean;
  jsonMode: boolean;
}

export interface ModelDto {
  id: string;
  slug: string;
  name: string;
  description: string;
  providerName: string;
  providerSlug: string;
  type: ModelType;
  status: ModelStatus;
  isFree: boolean;
  pricing: ModelPricing;
  /** Retail pricing tier slug, when the model uses tier-based pricing. */
  pricingTier?: string | null;
  /** Human-readable pricing tier name. */
  pricingTierName?: string | null;
  capabilities: ModelCapabilities;
  contextWindow: number;
  maxOutputTokens: number;
  rank: number;
  popularity: number;
  rating: number;
  latencyMs: number | null;
  throughputTps: number | null;
  uptimePercent: number | null;
  available: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProviderDto {
  id: string;
  slug: string;
  name: string;
  region: string;
  status: ProviderStatus;
  modelCount: number;
  uptimePercent: number | null;
  avgLatencyMs: number | null;
  throughputTps: number | null;
  priority: number;
  supportedCapabilities: string[];
  retentionPolicy: string;
  description: string;
}

export interface ChatMessage {
  role: "system" | "developer" | "user" | "assistant" | "tool";
  content: string | null | Array<ChatContentPart>;
  name?: string;
  tool_call_id?: string;
  tool_calls?: ToolCall[];
}

export interface ChatContentPart {
  type: "text" | "image_url" | "input_audio";
  text?: string;
  image_url?: { url: string };
  input_audio?: { data: string; format: string };
}

export interface ToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

export interface ChatCompletionRequest {
  model: string;
  messages: ChatMessage[];
  stream?: boolean;
  temperature?: number;
  top_p?: number;
  max_tokens?: number;
  max_completion_tokens?: number;
  stop?: string | string[];
  tools?: unknown[];
  tool_choice?: unknown;
  response_format?: unknown;
  seed?: number;
  presence_penalty?: number;
  frequency_penalty?: number;
  user?: string;
}

export interface Usage {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  prompt_tokens_details?: {
    cached_tokens?: number;
  };
  completion_tokens_details?: {
    reasoning_tokens?: number;
  };
}

export interface ApiErrorBody {
  error: { code: string; message: string; request_id: string; details?: unknown };
}

// ── Phase 3 Canonical Gateway Protocol Representations ──
export interface CanonicalContentBlock {
  type: "text" | "image" | "tool_use" | "tool_result" | "thinking";
  text?: string;
  imageUrl?: string;
  id?: string;
  name?: string;
  input?: Record<string, unknown>;
  toolUseId?: string;
  isError?: boolean;
}

export interface CanonicalToolDefinition {
  name: string;
  description?: string;
  parameters: Record<string, unknown>;
}

export interface CanonicalToolCall {
  id: string;
  name: string;
  arguments: string;
}

export interface CanonicalToolResult {
  toolCallId: string;
  content: string;
  isError?: boolean;
}

export interface CanonicalMessage {
  role: "system" | "developer" | "user" | "assistant" | "tool";
  content: string | CanonicalContentBlock[];
  toolCalls?: CanonicalToolCall[];
  toolCallId?: string;
}

export interface ProviderCapabilities {
  streaming: boolean;
  nativeTools: boolean;
  streamingTools: boolean;
  parallelTools: boolean;
  vision: boolean;
  reasoning: boolean;
  jsonMode: boolean;
  anthropicNative: boolean;
}

export interface CanonicalRequest {
  protocol: "openai_chat" | "openai_responses" | "anthropic_messages";
  model: string;
  messages: CanonicalMessage[];
  tools?: CanonicalToolDefinition[];
  toolChoice?: unknown;
  parallelToolCalls?: boolean;
  stream: boolean;
  temperature?: number;
  topP?: number;
  maxTokens?: number;
  stop?: string | string[];
  responseFormat?: unknown;
}

export type CanonicalUsage = Usage;

export type CanonicalStreamEvent =
  | { type: "delta"; text: string }
  | { type: "reasoning_delta"; text: string }
  | { type: "tool_call_delta"; index: number; id?: string; name?: string; arguments?: string }
  | { type: "usage"; usage: CanonicalUsage; usageSource: UsageSource }
  | { type: "done"; finishReason: string };

export interface ResolvedModel {
  requestedModel: string;
  resolvedSlug: string;
  backendId: string;
  providerSlug: string;
  upstreamModelId: string;
}

export interface RoutingDecision {
  resolvedModel: ResolvedModel;
  fallbackChain: ResolvedModel[];
  capabilities: ProviderCapabilities;
}

export interface ProviderHealth {
  providerSlug: string;
  available: boolean;
  failureCount: number;
  cooldownUntil: number;
  lastLatencyMs?: number;
}

export interface InferenceError {
  providerSlug: string;
  code: string;
  message: string;
  httpStatus: number;
  retryable: boolean;
}