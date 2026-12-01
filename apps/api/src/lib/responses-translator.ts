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
 * Convert buffered Chat Completions SSE payload into full OpenAI Responses SSE event stream.
 * Ensures clients consuming /v1/responses with stream: true receive protocol-compliant
 * response.created, response.output_item.added, response.output_text.delta,
 * response.function_call_arguments.delta, and response.completed events.
 */
export function convertChatSseBufferToResponsesSse(
  chatSseText: string,
  requestedModel: string,
): string {
  const responseId = `resp_${randomBytes(10).toString("hex")}`;
  const msgItemId = `msg_${randomBytes(8).toString("hex")}`;
  const createdAt = Math.floor(Date.now() / 1000);
  const lines: string[] = [];

  const emit = (event: string, data: Record<string, unknown>) => {
    lines.push(`event: ${event}\ndata: ${JSON.stringify({ type: event, ...data })}\n\n`);
  };

  const baseResponse = {
    id: responseId,
    object: "response",
    created_at: createdAt,
    model: requestedModel,
    status: "in_progress",
    output: [] as Array<Record<string, unknown>>,
  };

  emit("response.created", { response: baseResponse });
  emit("response.in_progress", { response: baseResponse });

  let messageAdded = false;
  let messageOutputIndex = 0;
  let fullText = "";
  let nextOutputIndex = 0;
  const toolItems = new Map<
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
  let finalUsage: Record<string, unknown> | null = null;
  let streamError: Record<string, unknown> | null = null;

  for (const rawLine of chatSseText.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed.startsWith("data:")) continue;
    const payload = trimmed.slice(5).trim();
    if (!payload || payload === "[DONE]") continue;

    let chunk: Record<string, any>;
    try {
      chunk = JSON.parse(payload);
    } catch {
      continue;
    }

    if (chunk.error) {
      streamError = chunk.error;
      continue;
    }

    if (chunk.usage) {
      finalUsage = chunk.usage;
    }

    const choice = chunk.choices?.[0];
    const delta = choice?.delta;
    if (!delta) continue;

    if (typeof delta.content === "string" && delta.content.length > 0) {
      if (!messageAdded) {
        messageAdded = true;
        messageOutputIndex = nextOutputIndex++;
        emit("response.output_item.added", {
          output_index: messageOutputIndex,
          item: {
            id: msgItemId,
            type: "message",
            status: "in_progress",
            role: "assistant",
            content: [],
          },
        });
        emit("response.content_part.added", {
          item_id: msgItemId,
          output_index: messageOutputIndex,
          content_index: 0,
          part: { type: "output_text", text: "", annotations: [] },
        });
      }
      fullText += delta.content;
      emit("response.output_text.delta", {
        item_id: msgItemId,
        output_index: messageOutputIndex,
        content_index: 0,
        delta: delta.content,
      });
    }

    if (Array.isArray(delta.tool_calls)) {
      for (const tc of delta.tool_calls) {
        const tcIdx = typeof tc.index === "number" ? tc.index : 0;
        let state = toolItems.get(tcIdx);
        if (!state) {
          const itemId = `fc_${randomBytes(8).toString("hex")}`;
          const callId = tc.id || `call_${tcIdx}_${randomBytes(4).toString("hex")}`;
          const fnName = tc.function?.name || "tool";
          const outIdx = nextOutputIndex++;
          state = {
            outputIndex: outIdx,
            itemId,
            callId,
            name: fnName,
            arguments: "",
            done: false,
          };
          toolItems.set(tcIdx, state);
          emit("response.output_item.added", {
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
          emit("response.function_call_arguments.delta", {
            item_id: state.itemId,
            output_index: state.outputIndex,
            delta: tc.function.arguments,
          });
        }
      }
    }
  }

  if (streamError) {
    emit("response.failed", {
      response: {
        ...baseResponse,
        status: "failed",
        error: streamError,
      },
    });
    return lines.join("");
  }

  const finalOutput: Array<Record<string, unknown>> = [];

  if (messageAdded) {
    emit("response.output_text.done", {
      item_id: msgItemId,
      output_index: messageOutputIndex,
      content_index: 0,
      text: fullText,
    });
    emit("response.content_part.done", {
      item_id: msgItemId,
      output_index: messageOutputIndex,
      content_index: 0,
      part: { type: "output_text", text: fullText, annotations: [] },
    });
    const completedMsg = {
      id: msgItemId,
      type: "message",
      status: "completed",
      role: "assistant",
      content: [{ type: "output_text", text: fullText, annotations: [] }],
    };
    emit("response.output_item.done", {
      output_index: messageOutputIndex,
      item: completedMsg,
    });
    finalOutput.push(completedMsg);
  }

  for (const state of toolItems.values()) {
    const argsFinal = state.arguments || "{}";
    emit("response.function_call_arguments.done", {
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
      status: "completed",
    };
    emit("response.output_item.done", {
      output_index: state.outputIndex,
      item: completedCall,
    });
    finalOutput.push(completedCall);
  }

  const promptTokens = Number(finalUsage?.prompt_tokens ?? 0);
  const completionTokens = Number(finalUsage?.completion_tokens ?? 0);
  const totalTokens = Number(finalUsage?.total_tokens ?? promptTokens + completionTokens);

  emit("response.completed", {
    response: {
      id: responseId,
      object: "response",
      created_at: createdAt,
      model: requestedModel,
      status: "completed",
      output: finalOutput,
      output_text: fullText,
      usage: {
        input_tokens: promptTokens,
        output_tokens: completionTokens,
        total_tokens: totalTokens,
        prompt_tokens: promptTokens,
        completion_tokens: completionTokens,
      },
    },
  });

  return lines.join("");
}

export function buildNonStreamingResponseObject(
  chatJson: Record<string, any>,
  fallbackId: string,
): Record<string, unknown> {
  const msg = chatJson?.choices?.[0]?.message || {};
  const outputText = typeof msg.content === "string" ? msg.content : "";
  const outputItems: any[] = [];
  if (outputText) {
    outputItems.push({
      id: "msg_" + String(chatJson.id || fallbackId).replace(/^req_/, ""),
      type: "message",
      status: "completed",
      role: msg.role || "assistant",
      content: [{ type: "output_text", text: outputText, annotations: [] }],
    });
  }
  if (Array.isArray(msg.tool_calls)) {
    for (const tc of msg.tool_calls) {
      outputItems.push({
        id: tc.id || `call_${randomBytes(4).toString("hex")}`,
        call_id: tc.id || `call_${randomBytes(4).toString("hex")}`,
        type: "function_call",
        name: tc.function?.name || "tool",
        arguments: tc.function?.arguments || "{}",
        status: "completed",
      });
    }
  }
  const usage = chatJson.usage || {};
  const promptTokens = usage.prompt_tokens || 0;
  const completionTokens = usage.completion_tokens || 0;
  return {
    ...chatJson,
    id: "resp_" + String(chatJson.id || fallbackId).replace(/^req_/, ""),
    object: "response",
    status: "completed",
    output: outputItems,
    output_text: outputText,
    usage: {
      total_tokens: usage.total_tokens || promptTokens + completionTokens,
      input_tokens: promptTokens,
      output_tokens: completionTokens,
      prompt_tokens: promptTokens,
      completion_tokens: completionTokens,
    },
  };
}
