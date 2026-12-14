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

const ANTHROPIC_VERSION = "2023-06-01";

function convertOpenAiContentPartToAnthropic(part: unknown): Record<string, unknown> {
  if (typeof part === "string") {
    return { type: "text", text: part };
  }
  if (!part || typeof part !== "object") {
    return { type: "text", text: String(part ?? "") };
  }
  const p = part as Record<string, unknown>;
  if (p.type === "text") {
    return { type: "text", text: typeof p.text === "string" ? p.text : "" };
  }
  if (p.type === "image" && p.source && typeof p.source === "object") {
    return { type: "image", source: p.source };
  }
  if (p.type === "image_url" || p.image_url !== undefined) {
    const rawUrl =
      typeof p.image_url === "string"
        ? p.image_url
        : p.image_url && typeof p.image_url === "object"
          ? (p.image_url as { url?: unknown }).url
          : undefined;
    if (typeof rawUrl === "string") {
      const dataMatch = rawUrl.match(
        /^data:([a-zA-Z0-9.+_-]+\/[a-zA-Z0-9.+_-]+)(?:;[^,]*)?;base64,([\s\S]+)$/i,
      );
      if (dataMatch) {
        return {
          type: "image",
          source: {
            type: "base64",
            media_type: dataMatch[1],
            data: dataMatch[2].replace(/\s+/g, ""),
          },
        };
      }
      if (/^https?:\/\//i.test(rawUrl)) {
        return {
          type: "image",
          source: {
            type: "url",
            url: rawUrl,
          },
        };
      }
    }
    return { type: "text", text: "[unsupported image_url]" };
  }
  if (typeof p.text === "string") {
    return { type: "text", text: p.text };
  }
  return p;
}

function parseToolArgumentsForAnthropic(
  rawArgs: unknown,
  toolName: string,
  toolId: string,
): Record<string, unknown> {
  if (rawArgs === undefined || rawArgs === null) return {};
  if (typeof rawArgs === "string") {
    if (!rawArgs.trim()) return {};
    try {
      const parsed = JSON.parse(rawArgs);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
      return { value: parsed };
    } catch (err) {
      console.warn(
        `[AnthropicAdapter] Invalid JSON arguments for tool_use ${toolName || "unknown"} (${toolId || "unknown"}): ${(err as Error).message}`,
      );
      return {
        _raw: rawArgs,
        _parseError: (err as Error).message,
      };
    }
  }
  if (typeof rawArgs === "object" && !Array.isArray(rawArgs)) {
    return rawArgs as Record<string, unknown>;
  }
  return { value: rawArgs };
}

/** Anthropic Messages API adapter — normalizes to ProRouter's OpenAI-style interface. */
export class AnthropicAdapter implements ProviderAdapter {
  readonly type = "anthropic";
  readonly providerSlug: string;
  private readonly baseUrl: string;
  private readonly apiKey?: string;
  private readonly timeoutMs: number;
  private readonly streamIdleTimeoutMs: number;

  constructor(config: AdapterConfig) {
    this.providerSlug = config.providerSlug;
    this.baseUrl = config.endpointUrl.replace(/\/+$/, "");
    this.apiKey = config.apiKey;
    this.timeoutMs = config.timeoutMs ?? 60000;
    this.streamIdleTimeoutMs = config.streamIdleTimeoutMs ?? this.timeoutMs;
  }

  private headers(): Record<string, string> {
    const h: Record<string, string> = {
      "content-type": "application/json",
      "anthropic-version": ANTHROPIC_VERSION,
    };
    if (this.apiKey) h["x-api-key"] = this.apiKey;
    return h;
  }

  /** Convert OpenAI-style messages into Anthropic's system/messages shape. */
  private splitMessages(messages: ChatMessage[]): { system?: string; messages: unknown[] } {
    let system: string | undefined;
    const rawOut: Array<{ role: string; content: unknown }> = [];

    for (const m of messages) {
      if (m.role === "system" || m.role === "developer") {
        const text = typeof m.content === "string" ? m.content : "";
        system = system ? `${system}\n\n${text}` : text;
        continue;
      }

      if (m.role === "tool") {
        const toolUseId = (m as any).tool_call_id || "call_unknown";
        const contentStr = typeof m.content === "string" ? m.content : JSON.stringify(m.content ?? {});
        rawOut.push({
          role: "user",
          content: [
            {
              type: "tool_result",
              tool_use_id: toolUseId,
              content: contentStr,
              ...((m as any).is_error ? { is_error: true } : {}),
            },
          ],
        });
        continue;
      }

      if (m.role === "assistant") {
        const toolCalls = (m as any).tool_calls;
        if (Array.isArray(toolCalls) && toolCalls.length > 0) {
          const blocks: unknown[] = [];
          const text = typeof m.content === "string" ? m.content.trim() : "";
          if (text) {
            blocks.push({ type: "text", text });
          }
          for (const tc of toolCalls) {
            const toolId = tc.id || "toolu_unknown";
            const toolName = tc.function?.name || "tool";
            const inputObj = parseToolArgumentsForAnthropic(tc.function?.arguments, toolName, toolId);
            blocks.push({
              type: "tool_use",
              id: toolId,
              name: toolName,
              input: inputObj,
            });
          }
          rawOut.push({ role: "assistant", content: blocks });
          continue;
        }

        const text =
          typeof m.content === "string"
            ? m.content
            : Array.isArray(m.content)
              ? m.content.map((p) => (typeof p === "string" ? p : p.text ?? "")).join("")
              : "";
        rawOut.push({ role: "assistant", content: text });
        continue;
      }

      // User messages
      if (Array.isArray(m.content)) {
        rawOut.push({
          role: "user",
          content: m.content.map((part) => convertOpenAiContentPartToAnthropic(part)),
        });
      } else {
        const text = typeof m.content === "string" ? m.content : "";
        rawOut.push({ role: "user", content: text });
      }
    }

    // Merge consecutive messages with the same role (e.g. multiple tool results in user role)
    const out: Array<{ role: string; content: unknown }> = [];
    for (const msg of rawOut) {
      const prev = out[out.length - 1];
      if (prev && prev.role === msg.role) {
        if (Array.isArray(prev.content) && Array.isArray(msg.content)) {
          prev.content = [...prev.content, ...msg.content];
        } else if (Array.isArray(prev.content) && typeof msg.content === "string") {
          prev.content = [...prev.content, { type: "text", text: msg.content }];
        } else if (typeof prev.content === "string" && Array.isArray(msg.content)) {
          prev.content = [{ type: "text", text: prev.content }, ...msg.content];
        } else if (typeof prev.content === "string" && typeof msg.content === "string") {
          prev.content = `${prev.content}\n\n${msg.content}`;
        }
      } else {
        out.push({ ...msg });
      }
    }

    return { system, messages: out };
  }

  private buildBody(params: AdapterChatParams): Record<string, unknown> {
    const { system, messages } = this.splitMessages(params.messages);
    const body: Record<string, unknown> = {
      model: params.model,
      messages,
      max_tokens: params.maxTokens ?? 4096,
      stream: params.stream,
    };
    if (system) body.system = system;
    if (params.temperature !== undefined) body.temperature = params.temperature;
    if (params.topP !== undefined) body.top_p = params.topP;
    if (params.stop !== undefined) body.stop_sequences = params.stop;

    if (Array.isArray(params.tools) && params.tools.length > 0) {
      body.tools = params.tools.map((t: any) => ({
        name: t.function?.name || t.name,
        description: t.function?.description || t.description || "",
        input_schema: t.function?.parameters || t.input_schema || { type: "object", properties: {} },
      }));

      if (params.toolChoice) {
        if (params.toolChoice === "auto") {
          body.tool_choice = { type: "auto" };
        } else if (params.toolChoice === "required") {
          body.tool_choice = { type: "any" };
        } else if (
          params.toolChoice === "none" ||
          (typeof params.toolChoice === "object" && (params.toolChoice as any).type === "none")
        ) {
          body.tool_choice = { type: "none" };
        } else if (typeof params.toolChoice === "object" && (params.toolChoice as any).function?.name) {
          body.tool_choice = { type: "tool", name: (params.toolChoice as any).function.name };
        } else if (
          typeof params.toolChoice === "object" &&
          (params.toolChoice as any).type === "tool" &&
          (params.toolChoice as any).name
        ) {
          body.tool_choice = { type: "tool", name: (params.toolChoice as any).name };
        }
      }
    }

    return body;
  }

  private async fail(res: Response): Promise<never> {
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
    throw new ProviderError(
      this.providerSlug,
      res.status === 429 ? "rate_limited" : res.status >= 500 ? "server_error" : "request_rejected",
      sanitizeUpstreamErrorMessage(detail, res.status),
      res.status,
      res.status === 429 ||
        res.status >= 500 ||
        res.status === 400 ||
        res.status === 401 ||
        res.status === 402 ||
        res.status === 403 ||
        res.status === 404 ||
        res.status === 408,
    );
  }

  private static mapStopReason(reason: string | undefined): string {
    if (reason === "tool_use") return "tool_calls";
    if (reason === "max_tokens") return "length";
    if (reason === "refusal") return "content_filter";
    if (reason === "pause_turn") return "pause_turn";
    return "stop";
  }

  private static resolveFinishReason(reason: string, hasToolCalls: boolean): string {
    if (reason === "length" || reason === "content_filter" || reason === "pause_turn") return reason;
    if (hasToolCalls || reason === "tool_calls") return "tool_calls";
    return reason === "stop" ? "stop" : reason;
  }

  async chat(params: AdapterChatParams, signal?: AbortSignal): Promise<ChatResult> {
    if (signal?.aborted) {
      throw new ProviderError(this.providerSlug, "client_aborted", "Client aborted request", 499, false);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    const onAbort = () => controller.abort();
    signal?.addEventListener("abort", onAbort, { once: true });
    try {
      const res = await fetch(`${this.baseUrl}/messages`, {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify({ ...this.buildBody(params), stream: false }),
        signal: controller.signal,
      });
      if (!res.ok) await this.fail(res);
      const json = (await res.json()) as {
        id?: string;
        content?: Array<{ type: string; text?: string; thinking?: string; id?: string; name?: string; input?: unknown }>;
        stop_reason?: string;
        usage?: { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number };
      };
      const text = (json.content ?? []).filter((b) => b.type === "text").map((b) => b.text ?? "").join("");
      const thinkingText = (json.content ?? [])
        .filter((b) => b.type === "thinking")
        .map((b) => b.thinking ?? "")
        .join("");
      const toolCalls: ToolCall[] = (json.content ?? [])
        .filter((b) => b.type === "tool_use")
        .map((b) => ({
          id: b.id ?? generateId("toolu"),
          type: "function" as const,
          function: {
            name: b.name ?? "",
            arguments: typeof b.input === "string" ? b.input : JSON.stringify(b.input ?? {}),
          },
        }));
      const estimated = estimateUsage({
        messages: params.messages,
        completion: text,
        reasoning: thinkingText || undefined,
      });
      const cachedTokens = json.usage?.cache_read_input_tokens ?? 0;
      const usage: Usage = {
        prompt_tokens: json.usage?.input_tokens ?? estimated.prompt_tokens,
        completion_tokens: json.usage?.output_tokens ?? estimated.completion_tokens,
        total_tokens: 0,
        ...(cachedTokens > 0 ? { prompt_tokens_details: { cached_tokens: cachedTokens } } : {}),
      };
      usage.total_tokens = usage.prompt_tokens + usage.completion_tokens;
      const usageSource: UsageSource = json.usage ? "upstream" : "estimated";
      return {
        content: text,
        ...(thinkingText ? { reasoningContent: thinkingText } : {}),
        toolCalls,
        finishReason: json.stop_reason
          ? AnthropicAdapter.mapStopReason(json.stop_reason)
          : toolCalls.length > 0
            ? "tool_calls"
            : "stop",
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
    try {
      const res = await fetch(`${this.baseUrl}/messages`, {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify(this.buildBody({ ...params, stream: true })),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) await this.fail(res);
      if (!res.body) throw new ProviderError(this.providerSlug, "empty_body", "Empty streaming response", 502);
      yield { type: "start", upstreamRequestId: res.headers.get("x-request-id") ?? undefined };
      let inputTokens = 0;
      let outputTokens = 0;
      let cachedTokens = 0;
      let finishReason = "stop";
      let sawUsage = false;
      let sawToolUse = false;
      // Map Anthropic content_block index (which includes thinking/text blocks)
      // to sequential OpenAI tool_calls index (0, 1, 2...).
      const toolBlockIndexMap = new Map<number, number>();
      let nextToolCallIndex = 0;
      for await (const data of parseSse(res.body, {
        idleTimeoutMs: this.streamIdleTimeoutMs,
        signal: controller.signal,
        onIdleTimeout: () => controller.abort(),
      })) {
        let event: Record<string, unknown>;
        try {
          event = JSON.parse(data);
        } catch {
          continue;
        }
        const type = String(event.type ?? "");
        if (type === "message_start") {
          const msg = event.message as { usage?: { input_tokens?: number; cache_read_input_tokens?: number } } | undefined;
          inputTokens = msg?.usage?.input_tokens ?? 0;
          cachedTokens = msg?.usage?.cache_read_input_tokens ?? 0;
          if (typeof msg?.usage?.input_tokens === "number") sawUsage = true;
        } else if (type === "content_block_start") {
          const block = event.content_block as
            | { type?: string; id?: string; name?: string; input?: unknown; text?: string; thinking?: string }
            | undefined;
          if (block?.type === "thinking" && block.thinking) {
            yield { type: "reasoning_delta", text: block.thinking };
          } else if (block?.type === "text" && block.text) {
            yield { type: "delta", text: block.text };
          } else if (block?.type === "tool_use") {
            sawToolUse = true;
            const blockIdx = typeof event.index === "number" ? event.index : nextToolCallIndex;
            const tcIdx = nextToolCallIndex++;
            toolBlockIndexMap.set(blockIdx, tcIdx);
            const hasInitialInput =
              block.input && typeof block.input === "object" && Object.keys(block.input as Record<string, unknown>).length > 0;
            yield {
              type: "tool_call_delta",
              index: tcIdx,
              id: block.id ?? generateId("toolu"),
              name: block.name,
              arguments: hasInitialInput ? JSON.stringify(block.input) : "",
            };
          }
        } else if (type === "content_block_delta") {
          const delta = event.delta as { type?: string; text?: string; thinking?: string; partial_json?: string } | undefined;
          if (delta?.type === "text_delta" && delta.text) yield { type: "delta", text: delta.text };
          if (delta?.type === "thinking_delta" && delta.thinking) yield { type: "reasoning_delta", text: delta.thinking };
          if (delta?.type === "input_json_delta" && typeof delta.partial_json === "string") {
            const blockIdx = typeof event.index === "number" ? event.index : 0;
            const tcIdx = toolBlockIndexMap.get(blockIdx) ?? 0;
            yield {
              type: "tool_call_delta",
              index: tcIdx,
              arguments: delta.partial_json,
            };
          }
        } else if (type === "message_delta") {
          const delta = event.delta as { stop_reason?: string } | undefined;
          if (delta?.stop_reason) finishReason = AnthropicAdapter.mapStopReason(delta.stop_reason);
          const usage = event.usage as { output_tokens?: number } | undefined;
          if (typeof usage?.output_tokens === "number") {
            outputTokens = usage.output_tokens;
            sawUsage = true;
          }
        } else if (type === "error") {
          const err = event.error as { message?: string } | undefined;
          throw new ProviderError(
            this.providerSlug,
            "stream_error",
            sanitizeUpstreamErrorMessage(err?.message ?? "Anthropic stream error"),
            502,
            true,
          );
        } else if (type === "message_stop") {
          break;
        }
      }
      if (sawUsage) {
        yield {
          type: "usage",
          usage: {
            prompt_tokens: inputTokens,
            completion_tokens: outputTokens,
            total_tokens: inputTokens + outputTokens,
            ...(cachedTokens > 0 ? { prompt_tokens_details: { cached_tokens: cachedTokens } } : {}),
          },
          usageSource: "upstream",
        };
      }
      yield {
        type: "done",
        finishReason: AnthropicAdapter.resolveFinishReason(finishReason, sawToolUse),
      };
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
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const onAbort = () => controller.abort();
    signal?.addEventListener("abort", onAbort, { once: true });
    try {
      const res = await fetch(`${this.baseUrl}/models`, { headers: this.headers(), signal: controller.signal });
      const latencyMs = Date.now() - start;
      if (res.ok) return { available: true, latencyMs };
      if (res.status === 401) return { available: false, latencyMs, message: "Invalid API key" };
      if (res.status === 404) return { available: false, latencyMs, message: "Endpoint or models path not found" };
      return { available: false, latencyMs, message: `HTTP ${res.status}` };
    } catch (err) {
      return { available: false, latencyMs: Date.now() - start, message: sanitizeUpstreamErrorMessage((err as Error).message) };
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    }
  }
}