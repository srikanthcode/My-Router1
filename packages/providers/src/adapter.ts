import type { ChatCompletionRequest, ChatMessage, ToolCall, Usage, UsageSource } from "@pro/shared";

/** Normalized upstream failure — adapters never leak provider-specific errors. */
export class ProviderError extends Error {
  readonly code: string;
  readonly httpStatus: number;
  readonly retryable: boolean;
  readonly providerSlug: string;

  constructor(
    providerSlug: string,
    code: string,
    message: string,
    httpStatus: number,
    retryable?: boolean,
  ) {
    super(message);
    this.name = "ProviderError";
    this.providerSlug = providerSlug;
    this.code = code;
    this.httpStatus = httpStatus;
    // Any credential/upstream/model rejection on a specific provider should let
    // the router rotate keys and fail over to healthy alternative providers.
    this.retryable =
      retryable ??
      (httpStatus === 429 ||
        httpStatus >= 500 ||
        httpStatus === 0 ||
        httpStatus === 400 ||
        httpStatus === 401 ||
        httpStatus === 402 ||
        httpStatus === 403 ||
        httpStatus === 404 ||
        httpStatus === 408);
  }
}

export interface ChatResult {
  content: string;
  reasoningContent?: string;
  toolCalls: ToolCall[];
  finishReason: string;
  usage: Usage;
  usageSource: UsageSource;
  upstreamRequestId?: string;
}

export type StreamEvent =
  | { type: "start"; upstreamRequestId?: string }
  | { type: "delta"; text: string }
  | { type: "tool_call_delta"; index: number; id?: string; name?: string; arguments?: string }
  | { type: "reasoning_delta"; text: string }
  | { type: "usage"; usage: Usage; usageSource: UsageSource }
  | { type: "done"; finishReason: string };

export interface AdapterChatParams {
  model: string;
  messages: ChatMessage[];
  stream: boolean;
  temperature?: number;
  topP?: number;
  maxTokens?: number;
  stop?: string[];
  tools?: unknown[];
  toolChoice?: unknown;
  parallelToolCalls?: boolean;
  responseFormat?: unknown;
  seed?: number;
  includeUsage?: boolean;
  omitStreamOptions?: boolean;
  raw?: ChatCompletionRequest;
}

export interface HealthResult {
  available: boolean;
  latencyMs: number;
  message?: string;
}

/**
 * The contract every provider integration must implement (§12).
 * Adding a provider = implementing this interface, nothing else.
 */
export interface ProviderAdapter {
  readonly type: string;
  readonly providerSlug: string;
  chat(params: AdapterChatParams, signal?: AbortSignal): Promise<ChatResult>;
  chatStream(params: AdapterChatParams, signal?: AbortSignal): AsyncGenerator<StreamEvent>;
  listModels(signal?: AbortSignal): Promise<string[]>;
  healthCheck(signal?: AbortSignal): Promise<HealthResult>;
}

export interface AdapterConfig {
  providerSlug: string;
  endpointUrl: string;
  apiKey?: string;
  timeoutMs?: number;
  streamIdleTimeoutMs?: number;
}

export class StreamIdleTimeoutError extends Error {
  constructor(message = "Upstream SSE stream idle timeout") {
    super(message);
    this.name = "StreamIdleTimeoutError";
  }
}

/**
 * Sanitize upstream error text before storing or surfacing:
 * - Strips huge HTML error bodies (preserving concise <title> if present)
 * - Redacts API keys, bearer tokens, and credential query params
 * - Caps length cleanly
 */
export function sanitizeUpstreamErrorMessage(raw: string, status?: number): string {
  const fallback = status ? `Upstream returned HTTP ${status}` : "Upstream error";
  if (!raw || !raw.trim()) return fallback;

  let text = raw.trim();

  // Strip HTML error pages (e.g. Cloudflare / nginx 502/504 pages)
  if (/^\s*</.test(text) && /<(?:!doctype|html|head|body|title|h1|script|style)\b/i.test(text)) {
    const titleMatch = text.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch?.[1]?.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
    text = title
      ? `${status ? `HTTP ${status}: ` : ""}${title}`
      : `${fallback} (HTML error page)`;
  }

  // Redact secrets, bearer tokens, and credential parameters
  text = text
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, "Bearer [REDACTED]")
    .replace(/(?:sk-ant-|sk-proj-|sk-or-|sk-|gsk_|nbh_|rqsty-|AIza)[A-Za-z0-9._~+/=-]{8,}/g, "[REDACTED_KEY]")
    .replace(/([?&](?:api_?key|key|token|secret|auth|password)=)[^&\s"']+/gi, "$1[REDACTED]")
    .replace(/((?:authorization|x-api-key|api[-_]?key)\s*[:=]\s*["']?)[^\s"',;]+/gi, "$1[REDACTED]")
    .replace(/\s+/g, " ")
    .trim();

  if (!text) return fallback;
  return text.length > 300 ? `${text.slice(0, 297)}...` : text;
}

/** Rough token estimate used ONLY when upstream returns no usage data. */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}

export function estimateUsage(params: { messages: ChatMessage[]; completion: string; reasoning?: string }): Usage {
  let prompt = 0;
  for (const m of params.messages) {
    if (typeof m.content === "string") prompt += estimateTokens(m.content);
    else if (Array.isArray(m.content))
      for (const part of m.content) if (part.text) prompt += estimateTokens(part.text);
    if (m.name) prompt += estimateTokens(m.name);
  }
  const completion = estimateTokens(params.completion) + (params.reasoning ? estimateTokens(params.reasoning) : 0);
  return { prompt_tokens: prompt, completion_tokens: completion, total_tokens: prompt + completion };
}

export interface ParseSseOptions {
  idleTimeoutMs?: number;
  signal?: AbortSignal;
  onIdleTimeout?: () => void;
}

/** Parse a fetch Response body as SSE, yielding `data:` payload strings with optional per-chunk idle timeout and AbortSignal cancellation. */
export async function* parseSse(
  body: ReadableStream<Uint8Array>,
  options: ParseSseOptions = {},
): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const drain = function* (flush: boolean): Generator<string> {
    const lines = (buffer + (flush ? decoder.decode() : "")).split(/\r?\n/);
    buffer = flush ? "" : lines.pop() ?? "";
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data) yield data;
    }
  };

  const readNextChunk = (): Promise<Awaited<ReturnType<typeof reader.read>>> => {
    const { idleTimeoutMs, signal, onIdleTimeout } = options;
    if (signal?.aborted) {
      return Promise.reject(new DOMException("Aborted", "AbortError"));
    }
    if (!idleTimeoutMs && !signal) {
      return reader.read();
    }
    return new Promise<Awaited<ReturnType<typeof reader.read>>>((resolve, reject) => {
      let settled = false;
      let timer: ReturnType<typeof setTimeout> | undefined;

      const cleanup = () => {
        if (timer !== undefined) clearTimeout(timer);
        signal?.removeEventListener("abort", onAbort);
      };

      const onAbort = () => {
        if (settled) return;
        settled = true;
        cleanup();
        void reader.cancel().catch(() => {});
        reject(new DOMException("Aborted", "AbortError"));
      };

      if (signal) {
        signal.addEventListener("abort", onAbort, { once: true });
      }

      if (idleTimeoutMs && idleTimeoutMs > 0) {
        timer = setTimeout(() => {
          if (settled) return;
          settled = true;
          cleanup();
          onIdleTimeout?.();
          void reader.cancel().catch(() => {});
          reject(new StreamIdleTimeoutError(`Stream idle for ${idleTimeoutMs}ms`));
        }, idleTimeoutMs);
      }

      reader.read().then(
        (res) => {
          if (settled) return;
          settled = true;
          cleanup();
          resolve(res);
        },
        (err) => {
          if (settled) return;
          settled = true;
          cleanup();
          reject(err);
        },
      );
    });
  };

  try {
    while (true) {
      const { done, value } = await readNextChunk();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      yield* drain(false);
    }
    yield* drain(true);
  } finally {
    try {
      await reader.cancel();
    } catch {
      /* body already closed */
    }
    reader.releaseLock();
  }
}