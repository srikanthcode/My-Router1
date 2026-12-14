import { randomBytes } from "node:crypto";
import type { ChatCompletionRequest } from "@pro/shared";

/**
 * Normalizes OpenAI Responses API (/v1/responses) request payload into
 * canonical Chat Completions payload.
 */
export function convertResponsesPayloadToChat(rawBody: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...rawBody };

  if (!Array.isArray(out.messages)) {
    const converted: Array<Record<string, unknown>> = [];
    if (typeof out.instructions === "string" && out.instructions.trim()) {
      converted.push({ role: "system", content: out.instructions.trim() });
    }

    if (typeof out.input === "string") {
      converted.push({ role: "user", content: out.input });
    } else if (Array.isArray(out.input)) {
      let pendingAssistantToolCalls: Array<Record<string, unknown>> = [];
      const flushPendingToolCalls = () => {
        if (pendingAssistantToolCalls.length > 0) {
          converted.push({
            role: "assistant",
            content: null,
            tool_calls: pendingAssistantToolCalls,
          });
          pendingAssistantToolCalls = [];
        }
      };

      for (const item of out.input as any[]) {
        if (!item || typeof item !== "object") {
          flushPendingToolCalls();
          converted.push({ role: "user", content: String(item ?? "") });
          continue;
        }

        if (item.type === "reasoning") {
          // Reasoning items are assistant-side thinking traces from prior turns;
          // do not coerce them into user messages or break pending tool_calls grouping.
          continue;
        }

        if (item.type === "function_call") {
          const callId = item.call_id || item.id || `call_${randomBytes(6).toString("hex")}`;
          pendingAssistantToolCalls.push({
            id: callId,
            type: "function",
            function: {
              name: String(item.name || "tool"),
              arguments: typeof item.arguments === "string" ? item.arguments : JSON.stringify(item.arguments ?? {}),
            },
          });
          continue;
        }

        if (item.type === "function_call_output") {
          flushPendingToolCalls();
          const outputStr =
            typeof item.output === "string"
              ? item.output
              : item.output !== undefined
                ? JSON.stringify(item.output)
                : "";
          converted.push({
            role: "tool",
            tool_call_id: String(item.call_id || item.id || "call_unknown"),
            content: outputStr,
          });
          continue;
        }

        flushPendingToolCalls();
        if (item.role && item.content !== undefined) {
          const normalizedContent = Array.isArray(item.content)
            ? item.content.map((p: any) => {
                if (p?.type === "input_text") return { type: "text", text: p.text ?? "" };
                if (p?.type === "output_text") return { type: "text", text: p.text ?? "" };
                if (p?.type === "input_image" && p.image_url) {
                  return {
                    type: "image_url",
                    image_url: typeof p.image_url === "string" ? { url: p.image_url } : p.image_url,
                  };
                }
                return p;
              })
            : item.content;
          converted.push({ role: String(item.role), content: normalizedContent });
        } else if (item.type === "message") {
          converted.push({ role: String(item.role || "user"), content: item.content ?? "" });
        } else if (typeof item.text === "string") {
          converted.push({ role: "user", content: item.text });
        } else {
          converted.push({ role: "user", content: JSON.stringify(item) });
        }
      }
      flushPendingToolCalls();
    }

    out.messages = converted;
  }

  // Normalize flat Responses API tools ({ type: "function", name, description, parameters })
  // into standard OpenAI Chat Completions tools ({ type: "function", function: { ... } }).
  if (Array.isArray(out.tools) && out.tools.length > 0) {
    out.tools = out.tools.map((t: any) => {
      if (t && typeof t === "object" && t.type === "function" && !t.function && t.name) {
        return {
          type: "function",
          function: {
            name: t.name,
            description: t.description ?? "",
            parameters: t.parameters ?? { type: "object", properties: {} },
            ...(t.strict !== undefined ? { strict: t.strict } : {}),
          },
        };
      }
      return t;
    });
  }

  // Normalize Responses API tool_choice ({ type: "function", name }) -> ({ type: "function", function: { name } })
  if (out.tool_choice && typeof out.tool_choice === "object") {
    const tc = out.tool_choice as Record<string, unknown>;
    if (tc.type === "function" && typeof tc.name === "string" && !tc.function) {
      out.tool_choice = { type: "function", function: { name: tc.name } };
    }
  }

  // Normalize max_output_tokens -> max_completion_tokens
  if (typeof out.max_output_tokens === "number" && out.max_tokens === undefined && out.max_completion_tokens === undefined) {
    out.max_completion_tokens = out.max_output_tokens;
  }

  return out as Partial<ChatCompletionRequest> & Record<string, unknown>;
}

/**
 * Incrementally converts a Chat Completions SSE byte stream into a
 * protocol-compliant OpenAI Responses SSE event stream. Emits
 * response.created/in_progress on construction, deltas as chunks arrive,
 * and the completion (or failure) sequence on finish().
 */
export class ChatSseToResponsesTranslator {
  private readonly responseId = `resp_${randomBytes(10).toString("hex")}`;
  private readonly msgItemId = `msg_${randomBytes(8).toString("hex")}`;
  private readonly createdAt = Math.floor(Date.now() / 1000);
  private readonly baseResponse: Record<string, unknown>;
  private buffer = "";
  private reasoningAdded = false;
  private readonly reasoningItemId = `rs_${randomBytes(8).toString("hex")}`;
  private reasoningOutputIndex = 0;
  private fullReasoning = "";
  private messageAdded = false;
  private messageOutputIndex = 0;
  private fullText = "";
  private nextOutputIndex = 0;
  private readonly toolItems = new Map<
    number,
    {
      outputIndex: number;
      itemId: string;
      callId: string;
      name: string;
      arguments: string;
      done: boolean;
    }
  >();
  private finalUsage: Record<string, unknown> | null = null;
  private finishReason: string | null = null;
  private streamError: Record<string, unknown> | null = null;
  private finished = false;

  constructor(
    private readonly write: (chunk: string) => void,
    private readonly requestedModel: string,
  ) {
    this.baseResponse = {
      id: this.responseId,
      object: "response",
      created_at: this.createdAt,
      model: requestedModel,
      status: "in_progress",
      output: [] as Array<Record<string, unknown>>,
    };
    this.emit("response.created", { response: this.baseResponse });
    this.emit("response.in_progress", { response: this.baseResponse });
  }

  private emit(event: string, data: Record<string, unknown>) {
    this.write(`event: ${event}\ndata: ${JSON.stringify({ type: event, ...data })}\n\n`);
  }

  /** Feed raw SSE text; partial lines are buffered across calls. */
  push(text: string) {
    if (this.finished) return;
    this.buffer += text;
    let newlineIndex: number;
    while ((newlineIndex = this.buffer.indexOf("\n")) >= 0) {
      const line = this.buffer.slice(0, newlineIndex);
      this.buffer = this.buffer.slice(newlineIndex + 1);
      this.processLine(line);
    }
  }

  private processLine(rawLine: string) {
    const trimmed = rawLine.trim();
    if (!trimmed.startsWith("data:")) return;
    const payload = trimmed.slice(5).trim();
    if (!payload || payload === "[DONE]") return;

    let chunk: Record<string, any>;
    try {
      chunk = JSON.parse(payload);
    } catch {
      return;
    }

    if (chunk.error) {
      this.streamError = chunk.error;
      return;
    }

    if (chunk.usage) {
      this.finalUsage = chunk.usage;
    }

    const choice = chunk.choices?.[0];
    if (choice && typeof choice.finish_reason === "string") {
      this.finishReason = choice.finish_reason;
    }
    const delta = choice?.delta;
    if (!delta) return;

    const reasoningDelta =
      typeof delta.reasoning_content === "string"
        ? delta.reasoning_content
        : typeof delta.reasoning === "string"
          ? delta.reasoning
          : "";
    if (reasoningDelta.length > 0) {
      if (!this.reasoningAdded) {
        this.reasoningAdded = true;
        this.reasoningOutputIndex = this.nextOutputIndex++;
        this.emit("response.output_item.added", {
          output_index: this.reasoningOutputIndex,
          item: {
            id: this.reasoningItemId,
            type: "reasoning",
            status: "in_progress",
            summary: [],
          },
        });
        this.emit("response.reasoning_summary_part.added", {
          item_id: this.reasoningItemId,
          output_index: this.reasoningOutputIndex,
          summary_index: 0,
          part: { type: "summary_text", text: "" },
        });
      }
      this.fullReasoning += reasoningDelta;
      this.emit("response.reasoning_summary_text.delta", {
        item_id: this.reasoningItemId,
        output_index: this.reasoningOutputIndex,
        summary_index: 0,
        delta: reasoningDelta,
      });
    }

    if (typeof delta.content === "string" && delta.content.length > 0) {
      if (!this.messageAdded) {
        this.messageAdded = true;
        this.messageOutputIndex = this.nextOutputIndex++;
        this.emit("response.output_item.added", {
          output_index: this.messageOutputIndex,
          item: {
            id: this.msgItemId,
            type: "message",
            status: "in_progress",
            role: "assistant",
            content: [],
          },
        });
        this.emit("response.content_part.added", {
          item_id: this.msgItemId,
          output_index: this.messageOutputIndex,
          content_index: 0,
          part: { type: "output_text", text: "", annotations: [] },
        });
      }
      this.fullText += delta.content;
      this.emit("response.output_text.delta", {
        item_id: this.msgItemId,
        output_index: this.messageOutputIndex,
        content_index: 0,
        delta: delta.content,
      });
    }

    if (Array.isArray(delta.tool_calls)) {
      for (const tc of delta.tool_calls) {
        const tcIdx = typeof tc.index === "number" ? tc.index : 0;
        let state = this.toolItems.get(tcIdx);
        if (!state) {
          const itemId = `fc_${randomBytes(8).toString("hex")}`;
          const callId = tc.id || `call_${tcIdx}_${randomBytes(4).toString("hex")}`;
          const fnName = tc.function?.name || "tool";
          const outIdx = this.nextOutputIndex++;
          state = {
            outputIndex: outIdx,
            itemId,
            callId,
            name: fnName,
            arguments: "",
            done: false,
          };
          this.toolItems.set(tcIdx, state);
          this.emit("response.output_item.added", {
            output_index: outIdx,
            item: {
              id: itemId,
              call_id: callId,
              type: "function_call",
              name: fnName,
              arguments: "",
              status: "in_progress",
            },
          });
        } else if (tc.function?.name && state.name === "tool") {
          state.name = tc.function.name;
        }

        if (typeof tc.function?.arguments === "string" && tc.function.arguments.length > 0) {
          state.arguments += tc.function.arguments;
          this.emit("response.function_call_arguments.delta", {
            item_id: state.itemId,
            output_index: state.outputIndex,
            delta: tc.function.arguments,
          });
        }
      }
    }
  }

  /** Flush any partial line and emit the terminal Responses events. */
  finish() {
    if (this.finished) return;
    this.finished = true;
    if (this.buffer) {
      const line = this.buffer;
      this.buffer = "";
      this.processLine(line);
    }

    if (this.streamError) {
      this.emit("response.failed", {
        response: {
          ...this.baseResponse,
          status: "failed",
          error: this.streamError,
        },
      });
      return;
    }

    const incomplete = this.finishReason === "length" || this.finishReason === "content_filter";
    const incompleteReason =
      this.finishReason === "length" ? "max_output_tokens" : this.finishReason === "content_filter" ? "content_filter" : null;
    const itemStatus = incomplete ? "incomplete" : "completed";
    const orderedOutput: Array<{ index: number; item: Record<string, unknown> }> = [];

    if (this.reasoningAdded) {
      this.emit("response.reasoning_summary_text.done", {
        item_id: this.reasoningItemId,
        output_index: this.reasoningOutputIndex,
        summary_index: 0,
        text: this.fullReasoning,
      });
      this.emit("response.reasoning_summary_part.done", {
        item_id: this.reasoningItemId,
        output_index: this.reasoningOutputIndex,
        summary_index: 0,
        part: { type: "summary_text", text: this.fullReasoning },
      });
      const completedReasoning = {
        id: this.reasoningItemId,
        type: "reasoning",
        status: itemStatus,
        summary: [{ type: "summary_text", text: this.fullReasoning }],
      };
      this.emit("response.output_item.done", {
        output_index: this.reasoningOutputIndex,
        item: completedReasoning,
      });
      orderedOutput.push({ index: this.reasoningOutputIndex, item: completedReasoning });
    }

    if (this.messageAdded) {
      this.emit("response.output_text.done", {
        item_id: this.msgItemId,
        output_index: this.messageOutputIndex,
        content_index: 0,
        text: this.fullText,
      });
      this.emit("response.content_part.done", {
        item_id: this.msgItemId,
        output_index: this.messageOutputIndex,
        content_index: 0,
        part: { type: "output_text", text: this.fullText, annotations: [] },
      });
      const completedMsg = {
        id: this.msgItemId,
        type: "message",
        status: itemStatus,
        role: "assistant",
        content: [{ type: "output_text", text: this.fullText, annotations: [] }],
      };
      this.emit("response.output_item.done", {
        output_index: this.messageOutputIndex,
        item: completedMsg,
      });
      orderedOutput.push({ index: this.messageOutputIndex, item: completedMsg });
    }

    for (const state of this.toolItems.values()) {
      const argsFinal = incomplete ? state.arguments : state.arguments || "{}";
      this.emit("response.function_call_arguments.done", {
        item_id: state.itemId,
        output_index: state.outputIndex,
        arguments: argsFinal,
      });
      const completedCall = {
        id: state.itemId,
        call_id: state.callId,
        type: "function_call",
        name: state.name,
        arguments: argsFinal,
        status: itemStatus,
      };
      this.emit("response.output_item.done", {
        output_index: state.outputIndex,
        item: completedCall,
      });
      orderedOutput.push({ index: state.outputIndex, item: completedCall });
    }

    orderedOutput.sort((a, b) => a.index - b.index);
    const finalOutput = orderedOutput.map((o) => o.item);

    const promptTokens = Number(this.finalUsage?.prompt_tokens ?? 0);
    const completionTokens = Number(this.finalUsage?.completion_tokens ?? 0);
    const totalTokens = Number(this.finalUsage?.total_tokens ?? promptTokens + completionTokens);
    const usage: Record<string, unknown> = {
      input_tokens: promptTokens,
      output_tokens: completionTokens,
      total_tokens: totalTokens,
    };
    const promptDetails = this.finalUsage?.prompt_tokens_details;
    if (promptDetails && typeof promptDetails === "object") {
      usage.input_tokens_details = {
        cached_tokens: Number((promptDetails as Record<string, unknown>).cached_tokens ?? 0),
      };
    }
    const completionDetails = this.finalUsage?.completion_tokens_details;
    if (completionDetails && typeof completionDetails === "object") {
      usage.output_tokens_details = {
        reasoning_tokens: Number((completionDetails as Record<string, unknown>).reasoning_tokens ?? 0),
      };
    }

    this.emit(incomplete ? "response.incomplete" : "response.completed", {
      response: {
        id: this.responseId,
        object: "response",
        created_at: this.createdAt,
        model: this.requestedModel,
        status: incomplete ? "incomplete" : "completed",
        output: finalOutput,
        output_text: this.fullText,
        ...(incompleteReason ? { incomplete_details: { reason: incompleteReason } } : {}),
        usage,
      },
    });
  }
}

/**
 * Convert buffered Chat Completions SSE payload into full OpenAI Responses SSE event stream.
 * Kept for callers that already hold a complete buffer.
 */
export function convertChatSseBufferToResponsesSse(
  chatSseText: string,
  requestedModel: string,
): string {
  let out = "";
  const translator = new ChatSseToResponsesTranslator((chunk) => {
    out += chunk;
  }, requestedModel);
  translator.push(chatSseText);
  translator.finish();
  return out;
}

export function buildNonStreamingResponseObject(
  chatJson: Record<string, any>,
  fallbackId: string,
): Record<string, unknown> {
  const choice = chatJson?.choices?.[0] || {};
  const msg = choice?.message || {};
  const outputText = typeof msg.content === "string" ? msg.content : "";
  const reasoningText =
    typeof msg.reasoning_content === "string"
      ? msg.reasoning_content
      : typeof msg.reasoning === "string"
        ? msg.reasoning
        : "";
  const finishReason = typeof choice?.finish_reason === "string" ? choice.finish_reason : "stop";
  const incomplete = finishReason === "length" || finishReason === "content_filter";
  const incompleteReason =
    finishReason === "length" ? "max_output_tokens" : finishReason === "content_filter" ? "content_filter" : null;
  const itemStatus = incomplete ? "incomplete" : "completed";
  const baseId = String(chatJson?.id || fallbackId)
    .replace(/^req_/, "")
    .replace(/^resp_/, "");
  const outputItems: any[] = [];
  if (reasoningText) {
    outputItems.push({
      id: `rs_${baseId}`,
      type: "reasoning",
      status: itemStatus,
      summary: [{ type: "summary_text", text: reasoningText }],
    });
  }
  if (outputText) {
    outputItems.push({
      id: `msg_${baseId}`,
      type: "message",
      status: itemStatus,
      role: msg.role || "assistant",
      content: [{ type: "output_text", text: outputText, annotations: [] }],
    });
  }
  if (Array.isArray(msg.tool_calls)) {
    for (const tc of msg.tool_calls) {
      const callId = tc?.id || `call_${randomBytes(8).toString("hex")}`;
      const rawArgs = tc?.function?.arguments;
      const args = typeof rawArgs === "string" ? rawArgs : rawArgs ? JSON.stringify(rawArgs) : "{}";
      outputItems.push({
        id: `fc_${randomBytes(8).toString("hex")}`,
        call_id: callId,
        type: "function_call",
        name: tc?.function?.name || "tool",
        arguments: args,
        status: itemStatus,
      });
    }
  }
  const usageRaw = chatJson?.usage || {};
  const promptTokens = Number(usageRaw.prompt_tokens ?? 0);
  const completionTokens = Number(usageRaw.completion_tokens ?? 0);
  const totalTokens = Number(usageRaw.total_tokens ?? promptTokens + completionTokens);
  const usage: Record<string, unknown> = {
    total_tokens: totalTokens,
    input_tokens: promptTokens,
    output_tokens: completionTokens,
  };
  if (usageRaw.prompt_tokens_details && typeof usageRaw.prompt_tokens_details === "object") {
    usage.input_tokens_details = {
      cached_tokens: Number(usageRaw.prompt_tokens_details.cached_tokens ?? 0),
    };
  }
  if (usageRaw.completion_tokens_details && typeof usageRaw.completion_tokens_details === "object") {
    usage.output_tokens_details = {
      reasoning_tokens: Number(usageRaw.completion_tokens_details.reasoning_tokens ?? 0),
    };
  }
  const response: Record<string, unknown> = {
    id: `resp_${baseId}`,
    object: "response",
    created_at: Number(chatJson?.created) || Math.floor(Date.now() / 1000),
    model: typeof chatJson?.model === "string" ? chatJson.model : "",
    status: incomplete ? "incomplete" : "completed",
    output: outputItems,
    output_text: outputText,
    usage,
  };
  if (incompleteReason) {
    response.incomplete_details = { reason: incompleteReason };
  }
  return response;
}
