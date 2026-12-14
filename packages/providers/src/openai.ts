import type { ChatMessage, ToolCall, Usage, UsageSource } from "@pro/shared";
import { generateId } from "./ids.js";
import {
  ProviderError,
  StreamIdleTimeoutError,
  type AdapterChatParams,
  type AdapterConfig,
  type ChatResult,
  type HealthResult,
  type ProviderAdapter,
  type StreamEvent,
  estimateUsage,
  parseSse,
  sanitizeUpstreamErrorMessage,
} from "./adapter.js";

const KNOWN_SPECIAL_TOKENS_RE =
  /<[｜|](?:im_start|im_end|endoftext|end_of_text|eot_id|start_header_id|end_header_id|begin▁of▁sentence|end▁of▁sentence|begin_of_text|tool_calls?_section_(?:begin|end)|tool_call_(?:begin|end|argument_begin|argument_end)|assistant|system|user|thought|channel|pad|unk|bos|eos)[｜|]>/gi;

/** Removes residual upstream markup tags and channel tokens (such as DeepSeek DSML or channel tokens) without corrupting valid `<|...|>` in code or tool arguments. */
export function cleanSpecialTokens(text: string): string {
  if (!text) return text;
  return text
    .replace(/(?:assistant)?<[｜|]channel[｜|]>[a-zA-Z0-9_-]*/gi, "")
    .replace(/<\/?[｜|]DSML[｜|][^>\r\n]*>/gi, "")
    .replace(/<\/?｜[^｜\r\n<>]{1,64}｜>/g, "")
    .replace(/<\/?｜[^>\r\n]*>/g, "")
    .replace(KNOWN_SPECIAL_TOKENS_RE, "");
}

/**
 * Removes only leaked transport wrappers from tool arguments. Unlike
 * cleanSpecialTokens(), this deliberately preserves other special-token-like
 * text because it may be legitimate code or JSON string content.
 */
export function cleanToolArgumentArtifacts(text: string): string {
  if (!text) return text;
  return text
    .replace(/(?:assistant)?<[｜|]channel[｜|]>[a-zA-Z0-9_-]*/gi, "")
    .replace(/<\/?[｜|]DSML[｜|][^>\r\n]*>/gi, "");
}

function normalizeToolArguments(
  providerSlug: string,
  toolName: string,
  rawArgs: unknown,
  allowTruncated = false,
): string {
  if (rawArgs === undefined || rawArgs === null) return "{}";
  if (typeof rawArgs !== "string") return JSON.stringify(rawArgs);
  const cleaned = cleanToolArgumentArtifacts(rawArgs);
  if (cleaned.trim() === "") return "{}";
  // A max-token or content-filtered response can legitimately end mid-JSON.
  // Preserve the fragment instead of fabricating valid arguments or hiding truncation.
  if (allowTruncated) return cleaned;
  try {
    JSON.parse(cleaned);
  } catch {
    throw new ProviderError(
      providerSlug,
      "invalid_tool_arguments",
      `Tool "${toolName}" returned malformed JSON arguments`,
      502,
      true,
    );
  }
  return cleaned;
}

/** Returns an honest finish reason; never masks truncation or content filtering because tools are present. */
export function resolveFinishReason(reason: string | null | undefined, hasToolCalls: boolean): string {
  if (reason === "length" || reason === "content_filter") return reason;
  if (hasToolCalls) return "tool_calls";
  if (reason === "tool_calls") return "stop";
  return reason || "stop";
}

export interface ChannelTokenCheckOptions {
  declaredToolNames?: ReadonlySet<string> | readonly string[];
}

/** Checks whether a tool name is a leaked channel token rather than an actual declared tool. */
export function isChannelTokenToolCall(
  name?: string,
  optionsOrDeclared?: ChannelTokenCheckOptions | ReadonlySet<string> | readonly string[],
): boolean {
  if (!name) return false;
  const trimmed = name.trim();
  if (/^(?:assistant)?<[｜|]channel[｜|]>/i.test(trimmed) || /<\|channel\|>/i.test(trimmed)) {
    return true;
  }
  if (trimmed === "final") {
    let declared: ReadonlySet<string> | readonly string[] | undefined;
    if (optionsOrDeclared instanceof Set || Array.isArray(optionsOrDeclared)) {
      declared = optionsOrDeclared;
    } else if (optionsOrDeclared && typeof optionsOrDeclared === "object") {
      declared = (optionsOrDeclared as ChannelTokenCheckOptions).declaredToolNames;
    }
    if (declared) {
      const isDeclared = Array.isArray(declared) ? declared.includes("final") : (declared as ReadonlySet<string>).has("final");
      if (isDeclared) return false;
    }
    return true;
  }
  return false;
}

function collectDeclaredToolNames(tools?: unknown[]): Set<string> {
  const names = new Set<string>();
  if (!Array.isArray(tools)) return names;
  for (const t of tools) {
    if (!t || typeof t !== "object") continue;
    const obj = t as { name?: unknown; function?: { name?: unknown } };
    const name = typeof obj.function?.name === "string" ? obj.function.name : typeof obj.name === "string" ? obj.name : undefined;
    if (name) names.add(name.trim());
  }
  return names;
}

/** OpenAI-compatible adapter — works for OpenAI, Groq, Mistral, Ollama, OpenRouter, etc. */
export class OpenAICompatibleAdapter implements ProviderAdapter {
  readonly type: string = "openai";
  readonly providerSlug: string;
  protected readonly baseUrl: string;
  protected readonly apiKey?: string;
  protected readonly timeoutMs: number;
  protected readonly streamIdleTimeoutMs: number;

  constructor(config: AdapterConfig) {
    this.providerSlug = config.providerSlug;
    this.baseUrl = config.endpointUrl.replace(/\/+$/, "");
    this.apiKey = config.apiKey;
    this.timeoutMs = config.timeoutMs ?? 60000;
    this.streamIdleTimeoutMs = config.streamIdleTimeoutMs ?? this.timeoutMs;
  }

  protected headers(): Record<string, string> {
    const h: Record<string, string> = { "content-type": "application/json" };
    if (this.apiKey) h.authorization = `Bearer ${this.apiKey}`;
    return h;
  }

  protected buildBody(params: AdapterChatParams): Record<string, unknown> {
    // Start from the client's original request. Rebuilding a reduced payload here
    // used to silently discard fields used by coding clients/providers (for
    // example max_completion_tokens, reasoning_effort, presence_penalty,
    // frequency_penalty, logprobs, n, metadata and provider-specific options).
    // Preserve unknown fields and only replace the fields that this adapter
    // intentionally normalizes.
    const raw = params.raw as (Record<string, unknown> | undefined);
    const body: Record<string, unknown> = raw ? { ...raw } : {};

    body.model = params.model;
    body.messages = params.messages satisfies ChatMessage[];
    body.stream = params.stream;

    // Request upstream usage in streaming mode only when explicitly requested
    // by the pipeline (and never when omitStreamOptions retry stripped it).
    if (
      params.includeUsage === true &&
      params.stream === true &&
      !params.omitStreamOptions &&
      raw?.stream_options === undefined &&
      this.providerSlug !== "ollama" &&
      this.providerSlug !== "freemodels"
    ) {
      body.stream_options = { include_usage: true };
    } else if (params.omitStreamOptions) {
      delete body.stream_options;
    }
    if (params.temperature !== undefined) body.temperature = params.temperature;
    if (params.topP !== undefined) body.top_p = params.topP;
    // Do not turn max_completion_tokens into max_tokens. Several current
    // OpenAI-compatible models accept only the former; preserve the exact
    // parameter supplied by the client. For callers using the legacy field,
    // keep max_tokens as-is.
    if (raw?.max_completion_tokens === undefined && raw?.max_tokens === undefined && params.maxTokens !== undefined) {
      body.max_tokens = params.maxTokens;
    }
    if (params.stop !== undefined && raw?.stop === undefined) body.stop = params.stop;
    if (params.tools !== undefined) body.tools = params.tools;
    if (params.toolChoice !== undefined) body.tool_choice = params.toolChoice;
    if (params.parallelToolCalls !== undefined) body.parallel_tool_calls = params.parallelToolCalls;
    if (params.responseFormat !== undefined) body.response_format = params.responseFormat;
    if (params.seed !== undefined) body.seed = params.seed;
    return body;
  }

  protected async fail(res: Response): Promise<never> {
    let detail = "";
    try {
      const text = await res.text();
      try {
        const json = JSON.parse(text);
        detail = json?.error?.message ?? text;
      } catch {
        detail = text;
      }
    } catch {
      /* ignore */
    }
    // 400/401/402/403/404/408 mean *this provider/key/model* cannot serve the
    // request — rotating credentials or falling back to another provider can still succeed.
    const retryable =
      res.status === 429 ||
      res.status >= 500 ||
      res.status === 400 ||
      res.status === 401 ||
      res.status === 402 ||
      res.status === 403 ||
      res.status === 404 ||
      res.status === 408;
    throw new ProviderError(
      this.providerSlug,
      res.status === 429 ? "rate_limited" : res.status >= 500 ? "server_error" : "request_rejected",
      sanitizeUpstreamErrorMessage(detail, res.status),
      res.status,
      retryable,
    );
  }

  async chat(params: AdapterChatParams, signal?: AbortSignal): Promise<ChatResult> {
    if (signal?.aborted) {
      throw new ProviderError(this.providerSlug, "client_aborted", "Client aborted request", 499, false);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    const onAbort = () => controller.abort();
    signal?.addEventListener("abort", onAbort, { once: true });
    const declaredToolNames = collectDeclaredToolNames(params.tools);
    try {
      const res = await fetch(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify({ ...this.buildBody(params), stream: false }),
        signal: controller.signal,
      });
      if (!res.ok) await this.fail(res);
      const json = (await res.json()) as {
        choices?: Array<{
          message?: {
            content?: string | null;
            reasoning_content?: string | null;
            reasoning?: string | null;
            thinking?: string | null;
            tool_calls?: ToolCall[];
          };
          finish_reason?: string;
        }>;
        error?: { message?: string; type?: string; code?: string };
        usage?: Usage;
        id?: string;
      };
      if (json.error && !json.choices?.length) {
        throw new ProviderError(
          this.providerSlug,
          "upstream_error",
          sanitizeUpstreamErrorMessage(json.error.message ?? "Upstream returned an error payload", 502),
          502,
          true,
        );
      }
      const choice = json.choices?.[0];
      const content = cleanSpecialTokens(choice?.message?.content ?? "");
      const rawReasoning =
        choice?.message?.reasoning_content ?? choice?.message?.reasoning ?? choice?.message?.thinking;
      const reasoningContent =
        typeof rawReasoning === "string" && rawReasoning ? cleanSpecialTokens(rawReasoning) : undefined;
      const rawToolCalls = choice?.message?.tool_calls ?? [];
      const allowTruncatedArguments =
        choice?.finish_reason === "length" || choice?.finish_reason === "content_filter";
      const toolCalls = rawToolCalls
        .filter((tc) => !isChannelTokenToolCall(tc.function?.name, { declaredToolNames }))
        .map((tc) => {
          const name = tc.function?.name ? cleanSpecialTokens(tc.function.name) : tc.function?.name;
          return {
            ...tc,
            id: tc.id || generateId("call"),
            type: "function" as const,
            function: {
              ...tc.function,
              name,
              arguments: normalizeToolArguments(
                this.providerSlug,
                name ?? "unknown",
                tc.function?.arguments,
                allowTruncatedArguments,
              ),
            },
          };
        });
      const usage =
        json.usage ??
        estimateUsage({ messages: params.messages, completion: content, reasoning: reasoningContent });
      const usageSource: UsageSource = json.usage ? "upstream" : "estimated";
      return {
        content,
        ...(reasoningContent ? { reasoningContent } : {}),
        toolCalls,
        finishReason: resolveFinishReason(choice?.finish_reason, toolCalls.length > 0),
        usage,
        usageSource,
        upstreamRequestId: json.id,
      };
    } catch (err) {
      if (err instanceof ProviderError) throw err;
      if (signal?.aborted) {
        throw new ProviderError(this.providerSlug, "client_aborted", "Client aborted request", 499, false);
      }
      const aborted = err instanceof Error && err.name === "AbortError";
      throw new ProviderError(
        this.providerSlug,
        aborted ? "timeout" : "network_error",
        aborted ? "Provider timed out" : `Network error: ${sanitizeUpstreamErrorMessage((err as Error).message)}`,
        0,
        true,
      );
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    }
  }

  async *chatStream(params: AdapterChatParams, signal?: AbortSignal): AsyncGenerator<StreamEvent> {
    if (signal?.aborted) {
      throw new ProviderError(this.providerSlug, "client_aborted", "Client aborted request", 499, false);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    const onAbort = () => controller.abort();
    signal?.addEventListener("abort", onAbort, { once: true });
    const declaredToolNames = collectDeclaredToolNames(params.tools);
    try {
      const res = await fetch(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify(this.buildBody({ ...params, stream: true })),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) await this.fail(res);
      if (!res.body) throw new ProviderError(this.providerSlug, "empty_body", "Empty streaming response", 502);
      yield { type: "start", upstreamRequestId: res.headers.get("x-request-id") ?? undefined };
      let usage: Usage | null = null;
      let finishReason = "stop";
      let sawToolCalls = false;
      const seenToolIndices = new Map<number, string>();
      const suppressedToolIndices = new Set<number>();
      const assembledToolArgs = new Map<number, string>();
      const fallbackIdToIndex = new Map<string, number>();
      let nextFallbackToolIndex = 0;
      let activeFallbackToolIndex: number | null = null;
      let sawDone = false;
      let sawFinishReason = false;
      for await (const data of parseSse(res.body, {
        idleTimeoutMs: this.streamIdleTimeoutMs,
        signal: controller.signal,
        onIdleTimeout: () => controller.abort(),
      })) {
        if (data === "[DONE]") {
          sawDone = true;
          break;
        }
        let chunk: {
          choices?: Array<{
            delta?: {
              content?: string | null;
              reasoning?: string;
              reasoning_content?: string;
              thinking?: string;
              tool_calls?: Array<{ index?: number; id?: string; function?: { name?: string; arguments?: unknown } }>;
            };
            finish_reason?: string | null;
          }>;
          error?: { message?: string; type?: string; code?: string };
          usage?: Usage;
        };
        try {
          chunk = JSON.parse(data);
        } catch {
          continue;
        }
        if (chunk.error) {
          throw new ProviderError(
            this.providerSlug,
            "upstream_error",
            sanitizeUpstreamErrorMessage(chunk.error.message ?? "Upstream returned an error payload", 502),
            502,
            true,
          );
        }
        if (chunk.usage) usage = chunk.usage;
        const choice = chunk.choices?.[0];
        if (!choice) continue;
        if (choice.finish_reason) {
          finishReason = choice.finish_reason;
          sawFinishReason = true;
        }
        const delta = choice.delta;
        const reasoning = delta?.reasoning ?? delta?.reasoning_content ?? delta?.thinking;
        if (reasoning) yield { type: "reasoning_delta", text: reasoning };
        if (delta?.content) {
          const cleanedContent = cleanSpecialTokens(delta.content);
          if (cleanedContent) yield { type: "delta", text: cleanedContent };
        }
        for (const tc of delta?.tool_calls ?? []) {
          if (typeof tc.index === "number" && suppressedToolIndices.has(tc.index)) {
            continue;
          }
          const rawName = tc.function?.name;
          if (rawName && isChannelTokenToolCall(rawName, { declaredToolNames })) {
            if (typeof tc.index === "number") suppressedToolIndices.add(tc.index);
            continue;
          }
          sawToolCalls = true;
          let tcIndex: number;
          if (typeof tc.index === "number") {
            tcIndex = tc.index;
            nextFallbackToolIndex = Math.max(nextFallbackToolIndex, tcIndex + 1);
            activeFallbackToolIndex = tcIndex;
            if (tc.id) fallbackIdToIndex.set(tc.id, tcIndex);
          } else if (tc.id) {
            const existingIdx = fallbackIdToIndex.get(tc.id);
            if (existingIdx !== undefined) {
              tcIndex = existingIdx;
            } else {
              tcIndex = nextFallbackToolIndex++;
              fallbackIdToIndex.set(tc.id, tcIndex);
            }
            activeFallbackToolIndex = tcIndex;
          } else {
            if (activeFallbackToolIndex === null) {
              activeFallbackToolIndex = nextFallbackToolIndex++;
            }
            tcIndex = activeFallbackToolIndex;
          }
          let emitId: string | undefined;
          if (!seenToolIndices.has(tcIndex)) {
            const assigned = tc.id || generateId("call");
            seenToolIndices.set(tcIndex, assigned);
            emitId = assigned;
          }
          const cleanedName = rawName !== undefined ? cleanSpecialTokens(rawName) : undefined;
          const rawArgs = tc.function?.arguments;
          const argsStr =
            typeof rawArgs === "string"
              ? cleanToolArgumentArtifacts(rawArgs)
              : rawArgs !== undefined && rawArgs !== null
                ? JSON.stringify(rawArgs)
                : undefined;
          if (typeof argsStr === "string") {
            assembledToolArgs.set(tcIndex, (assembledToolArgs.get(tcIndex) ?? "") + argsStr);
          }
          // Forward cleaned fragments unchanged so clients can stream-assemble arguments.
          yield { type: "tool_call_delta", index: tcIndex, id: emitId, name: cleanedName, arguments: argsStr };
        }
      }
      if (!sawDone && !sawFinishReason && (sawToolCalls || assembledToolArgs.size > 0)) {
        throw new ProviderError(
          this.providerSlug,
          "stream_interrupted",
          "Upstream stream terminated before emitting finish_reason or [DONE]",
          502,
          true,
        );
      }
      if (finishReason !== "length" && finishReason !== "content_filter") {
        for (const [index, args] of assembledToolArgs) {
          if (!args.trim()) continue;
          try {
            JSON.parse(args);
          } catch {
            throw new ProviderError(
              this.providerSlug,
              "invalid_tool_arguments",
              `Tool call ${index} returned malformed JSON arguments`,
              502,
              true,
            );
          }
        }
      }
      if (usage) yield { type: "usage", usage, usageSource: "upstream" };
      yield { type: "done", finishReason: resolveFinishReason(finishReason, sawToolCalls) };
    } catch (err) {
      if (err instanceof ProviderError) throw err;
      if (signal?.aborted) {
        throw new ProviderError(this.providerSlug, "client_aborted", "Client aborted request", 499, false);
      }
      const isTimeout = err instanceof StreamIdleTimeoutError || (err instanceof Error && err.name === "AbortError");
      throw new ProviderError(
        this.providerSlug,
        isTimeout ? "timeout" : "network_error",
        isTimeout
          ? "Provider timed out while streaming"
          : `Network error: ${sanitizeUpstreamErrorMessage((err as Error).message)}`,
        0,
        true,
      );
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    }
  }

  async listModels(signal?: AbortSignal): Promise<string[]> {
    try {
      const res = await fetch(`${this.baseUrl}/models`, { headers: this.headers(), signal });
      if (!res.ok) return [];
      const json = (await res.json()) as { data?: Array<{ id: string }> };
      return (json.data ?? []).map((m) => m.id);
    } catch {
      return [];
    }
  }

  async healthCheck(signal?: AbortSignal): Promise<HealthResult> {
    const start = Date.now();
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(`${this.baseUrl}/models`, {
        headers: this.headers(),
        signal: signal ?? controller.signal,
      });
      clearTimeout(timer);
      const latencyMs = Date.now() - start;
      if (res.ok) return { available: true, latencyMs };
      if (res.status === 401 || res.status === 403) return { available: false, latencyMs, message: "Invalid or missing API key" };
      if (res.status === 404) return { available: false, latencyMs, message: "Endpoint or models path not found" };
      return { available: false, latencyMs, message: `HTTP ${res.status}` };
    } catch (err) {
      return { available: false, latencyMs: Date.now() - start, message: (err as Error).message };
    }
  }
}