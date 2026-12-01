import type { ChatMessage, ToolCall, Usage, UsageSource } from "@pro/shared";
import {
  ProviderError,
  type AdapterChatParams,
  type AdapterConfig,
  type ChatResult,
  type HealthResult,
  type ProviderAdapter,
  type StreamEvent,
  estimateUsage,
  parseSse,
} from "./adapter.js";

/** Removes residual upstream markup tags and channel tokens (such as DeepSeek DSML or channel tokens) */
export function cleanSpecialTokens(text: string): string {
  if (!text) return text;
  return text
    .replace(/(?:assistant)?<[｜|]channel[｜|]>[a-zA-Z0-9_-]*/gi, "")
    .replace(/<[｜|][\s\S]*?[｜|]>/g, "")
    .replace(/<\/?(?:｜|\|)[^>]*>/g, "")
    .replace(/<\|channel\|>[a-zA-Z0-9_-]*/gi, "");
}

/** Checks whether a tool name is a leaked channel token rather than an actual tool */
export function isChannelTokenToolCall(name?: string): boolean {
  if (!name) return false;
  return /^(?:assistant)?<[｜|]channel[｜|]>/i.test(name) || /<\|channel\|>/i.test(name) || name.trim() === "final";
}

/** OpenAI-compatible adapter — works for OpenAI, Groq, Mistral, Ollama, OpenRouter, etc. */
export class OpenAICompatibleAdapter implements ProviderAdapter {
  readonly type: string = "openai";
  readonly providerSlug: string;
  protected readonly baseUrl: string;
  protected readonly apiKey?: string;
  protected readonly timeoutMs: number;

  constructor(config: AdapterConfig) {
    this.providerSlug = config.providerSlug;
    this.baseUrl = config.endpointUrl.replace(/\/+$/, "");
    this.apiKey = config.apiKey;
    this.timeoutMs = config.timeoutMs ?? 60000;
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
      detail.slice(0, 500) || `Upstream returned HTTP ${res.status}`,
      res.status,
      retryable,
    );
  }

  async chat(params: AdapterChatParams, signal?: AbortSignal): Promise<ChatResult> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    const onAbort = () => controller.abort();
    signal?.addEventListener("abort", onAbort);
    try {
      const res = await fetch(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify({ ...this.buildBody(params), stream: false }),
        signal: controller.signal,
      });
      if (!res.ok) await this.fail(res);
      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string | null; tool_calls?: ToolCall[] }; finish_reason?: string }>;
        usage?: Usage;
        id?: string;
      };
      const choice = json.choices?.[0];
      const content = cleanSpecialTokens(choice?.message?.content ?? "");
      const rawToolCalls = choice?.message?.tool_calls ?? [];
      const toolCalls = rawToolCalls
        .filter((tc) => !isChannelTokenToolCall(tc.function?.name))
        .map((tc, idx) => {
          const rawArgs = tc.function?.arguments as unknown;
          const normalizedArgs =
            typeof rawArgs === "string"
              ? cleanSpecialTokens(rawArgs)
              : rawArgs !== undefined && rawArgs !== null
                ? JSON.stringify(rawArgs)
                : "{}";
          return {
            ...tc,
            id: tc.id || `call_${idx}_${Date.now().toString(36)}`,
            type: "function" as const,
            function: {
              ...tc.function,
              name: tc.function?.name ? cleanSpecialTokens(tc.function.name) : tc.function?.name,
              arguments: normalizedArgs,
            },
          };
        });
      const usage = json.usage ?? estimateUsage({ messages: params.messages, completion: content });
      const usageSource: UsageSource = json.usage ? "upstream" : "estimated";
      return {
        content,
        toolCalls,
        finishReason: toolCalls.length > 0 ? "tool_calls" : (choice?.finish_reason ?? "stop"),
        usage,
        usageSource,
        upstreamRequestId: json.id,
      };
    } catch (err) {
      if (err instanceof ProviderError) throw err;
      const aborted = err instanceof Error && err.name === "AbortError";
      throw new ProviderError(
        this.providerSlug,
        aborted ? "timeout" : "network_error",
        aborted ? "Provider timed out" : `Network error: ${(err as Error).message}`,
        0,
        true,
      );
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    }
  }

  async *chatStream(params: AdapterChatParams, signal?: AbortSignal): AsyncGenerator<StreamEvent> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    const onAbort = () => controller.abort();
    signal?.addEventListener("abort", onAbort);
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
      let fallbackToolIndex = 0;
      for await (const data of parseSse(res.body)) {
        if (data === "[DONE]") break;
        let chunk: {
          choices?: Array<{
            delta?: {
              content?: string | null;
              reasoning?: string;
              tool_calls?: Array<{ index?: number; id?: string; function?: { name?: string; arguments?: unknown } }>;
            };
            finish_reason?: string | null;
          }>;
          usage?: Usage;
        };
        try {
          chunk = JSON.parse(data);
        } catch {
          continue;
        }
        if (chunk.usage) usage = chunk.usage;
        const choice = chunk.choices?.[0];
        if (!choice) continue;
        if (choice.finish_reason) finishReason = choice.finish_reason;
        const delta = choice.delta;
        const reasoning = delta?.reasoning ?? (delta as { reasoning_content?: string })?.reasoning_content;
        if (reasoning) yield { type: "reasoning_delta", text: reasoning };
        if (delta?.content) {
          const cleanedContent = cleanSpecialTokens(delta.content);
          if (cleanedContent) yield { type: "delta", text: cleanedContent };
        }
        for (const tc of delta?.tool_calls ?? []) {
          const rawName = tc.function?.name;
          if (rawName && isChannelTokenToolCall(rawName)) {
            continue;
          }
          sawToolCalls = true;
          const tcIndex = typeof tc.index === "number" ? tc.index : fallbackToolIndex;
          if (typeof tc.index !== "number" && tc.id) {
            fallbackToolIndex++;
          }
          let emitId = tc.id;
          if (!seenToolIndices.has(tcIndex)) {
            const assigned = tc.id || `call_${tcIndex}_${Date.now().toString(36)}`;
            seenToolIndices.set(tcIndex, assigned);
            emitId = assigned;
          }
          const cleanedName = rawName !== undefined ? cleanSpecialTokens(rawName) : undefined;
          const rawArgs = tc.function?.arguments;
          const argsStr =
            typeof rawArgs === "string"
              ? cleanSpecialTokens(rawArgs)
              : rawArgs !== undefined && rawArgs !== null
                ? JSON.stringify(rawArgs)
                : undefined;
          // Forward function arguments preserving incremental deltas cleanly without corrupting JSON
          yield { type: "tool_call_delta", index: tcIndex, id: emitId, name: cleanedName, arguments: argsStr };
        }
      }
      if (usage) yield { type: "usage", usage, usageSource: "upstream" };
      yield { type: "done", finishReason: sawToolCalls ? "tool_calls" : finishReason };
    } catch (err) {
      if (err instanceof ProviderError) throw err;
      const aborted = err instanceof Error && err.name === "AbortError";
      throw new ProviderError(
        this.providerSlug,
        aborted ? "timeout" : "network_error",
        aborted ? "Provider timed out while streaming" : `Network error: ${(err as Error).message}`,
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
      if (res.status === 404) return { available: true, latencyMs, message: "Endpoint reachable (no /models)" };
      return { available: false, latencyMs, message: `HTTP ${res.status}` };
    } catch (err) {
      return { available: false, latencyMs: Date.now() - start, message: (err as Error).message };
    }
  }
}