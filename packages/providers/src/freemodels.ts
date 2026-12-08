import type { ToolCall, Usage, UsageSource } from "@pro/shared";
import {
  ProviderError,
  estimateUsage,
  sanitizeUpstreamErrorMessage,
  type AdapterChatParams,
  type ChatResult,
  type StreamEvent,
} from "./adapter.js";
import { OpenAICompatibleAdapter, cleanSpecialTokens } from "./openai.js";

/**
 * FreeModels adapter (§12) — OpenAI-compatible gateway behind freemodels.pro.
 *
 * Provider quirks normalized here:
 *  - the gateway only serves requests carrying an `Origin: https://freemodels.pro`
 *    header — plain server-side calls are rejected with 403;
 *  - non-streaming replies use a simplified `{"content": "..."}` envelope
 *    instead of the OpenAI `choices[].message` shape;
 *  - replies carry no `usage`, so usage is estimated downstream when absent.
 */
export class FreemodelsAdapter extends OpenAICompatibleAdapter {
  override readonly type: string = "freemodels";

  protected override headers(): Record<string, string> {
    return {
      ...super.headers(),
      origin: "https://freemodels.pro",
      referer: "https://freemodels.pro/",
    };
  }

  override async chat(params: AdapterChatParams, signal?: AbortSignal): Promise<ChatResult> {
    if (params.tools && params.tools.length > 0) {
      throw new ProviderError(
        this.providerSlug,
        "unsupported_for_tools",
        "FreeModels upstream does not support native tool calling",
        422,
        true,
      );
    }
    if (signal?.aborted) {
      throw new ProviderError(this.providerSlug, "client_aborted", "Client aborted request", 499, false);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    const onAbort = () => controller.abort();
    signal?.addEventListener("abort", onAbort, { once: true });
    try {
      const res = await fetch(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify({ ...this.buildBody({ ...params, stream: false }), stream: false }),
        signal: controller.signal,
      });
      if (!res.ok) await this.fail(res);
      const json = (await res.json()) as {
        content?: string | null;
        choices?: Array<{
          message?: {
            content?: string | null;
            reasoning_content?: string | null;
            reasoning?: string | null;
            tool_calls?: ToolCall[];
          };
          finish_reason?: string;
        }>;
        usage?: Usage;
        id?: string;
      };
      const choice = json.choices?.[0];
      const content = cleanSpecialTokens(choice?.message?.content ?? json.content ?? "");
      const rawReasoning = choice?.message?.reasoning_content ?? choice?.message?.reasoning;
      const reasoningContent =
        typeof rawReasoning === "string" && rawReasoning ? cleanSpecialTokens(rawReasoning) : undefined;
      const toolCalls = choice?.message?.tool_calls ?? [];
      const usage =
        json.usage ??
        estimateUsage({ messages: params.messages, completion: content, reasoning: reasoningContent });
      const usageSource: UsageSource = json.usage ? "upstream" : "estimated";
      return {
        content,
        ...(reasoningContent ? { reasoningContent } : {}),
        toolCalls,
        finishReason: choice?.finish_reason ?? "stop",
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

  override async *chatStream(params: AdapterChatParams, signal?: AbortSignal): AsyncGenerator<StreamEvent> {
    if (params.tools && params.tools.length > 0) {
      throw new ProviderError(
        this.providerSlug,
        "unsupported_for_tools",
        "FreeModels upstream does not support native tool calling",
        422,
        true,
      );
    }
    yield* super.chatStream(params, signal);
  }
}
