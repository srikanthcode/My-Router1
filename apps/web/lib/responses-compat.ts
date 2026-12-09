/**
 * Lightweight OpenAI Responses API (/v1/responses) normalizer & SSE transformer
 * for the Next.js edge/builtin gateway when proxying isn't active.
 */

export function normalizeWebResponsesPayload(payload: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...payload };

  if (!Array.isArray(out.messages)) {
    const converted: Array<Record<string, unknown>> = [];
    if (typeof out.instructions === "string" && out.instructions.trim()) {
      converted.push({ role: "system", content: out.instructions.trim() });
    }
    if (typeof out.input === "string") {
      converted.push({ role: "user", content: out.input });
    } else if (Array.isArray(out.input)) {
      let pendingCalls: Array<Record<string, unknown>> = [];
      const flushCalls = () => {
        if (pendingCalls.length > 0) {
          converted.push({ role: "assistant", content: null, tool_calls: pendingCalls });
          pendingCalls = [];
        }
      };

      for (const item of out.input as any[]) {
        if (!item || typeof item !== "object") {
          flushCalls();
          converted.push({ role: "user", content: String(item ?? "") });
          continue;
        }
        if (item.type === "function_call") {
          const callId = item.call_id || item.id || `call_${Math.random().toString(36).slice(2, 10)}`;
          pendingCalls.push({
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
          flushCalls();
          const outStr = typeof item.output === "string" ? item.output : JSON.stringify(item.output ?? "");
          converted.push({
            role: "tool",
            tool_call_id: String(item.call_id || item.id || "call_unknown"),
            content: outStr,
          });
          continue;
        }
        flushCalls();
        if (item.role && item.content !== undefined) {
          converted.push({ role: String(item.role), content: item.content });
        } else if (item.type === "message") {
          converted.push({ role: String(item.role || "user"), content: item.content ?? "" });
        } else if (typeof item.text === "string") {
          converted.push({ role: "user", content: item.text });
        } else {
          converted.push({ role: "user", content: JSON.stringify(item) });
        }
      }
      flushCalls();
    }
    out.messages = converted;
  }

  if (Array.isArray(out.tools) && out.tools.length > 0) {
    out.tools = out.tools.map((t: any) => {
      if (t && typeof t === "object" && t.type === "function" && !t.function && t.name) {
        return {
          type: "function",
          function: {
            name: t.name,
            description: t.description ?? "",
            parameters: t.parameters ?? { type: "object", properties: {} },
          },
        };
      }
      return t;
    });
  }

  if (out.tool_choice && typeof out.tool_choice === "object") {
    const tc = out.tool_choice as Record<string, unknown>;
    if (tc.type === "function" && typeof tc.name === "string" && !tc.function) {
      out.tool_choice = { type: "function", function: { name: tc.name } };
    }
  }

  if (typeof out.max_output_tokens === "number" && out.max_tokens === undefined && out.max_completion_tokens === undefined) {
    out.max_completion_tokens = out.max_output_tokens;
  }

  return out;
}

/**
 * Wrap a ReadableStream<Uint8Array> containing Chat Completions SSE lines into
 * full OpenAI Responses SSE event stream.
 */
export function wrapChatSseAsResponsesSse(
  chatStream: ReadableStream<Uint8Array>,
  requestedModel: string,
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const responseId = `resp_${Math.random().toString(36).slice(2, 12)}`;
  const msgItemId = `msg_${Math.random().toString(36).slice(2, 10)}`;
  const createdAt = Math.floor(Date.now() / 1000);

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (event: string, data: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify({ type: event, ...data })}\n\n`));
      };

      const baseResp = {
        id: responseId,
        object: "response",
        created_at: createdAt,
        model: requestedModel,
        status: "in_progress",
        output: [],
      };
      emit("response.created", { response: baseResp });
      emit("response.in_progress", { response: baseResp });

      let buffer = "";
      let messageAdded = false;
      let messageOutputIndex = 0;
      let fullText = "";
      let nextOutputIndex = 0;
      const toolItems = new Map<number, { outputIndex: number; itemId: string; callId: string; name: string; arguments: string }>();
      let finalUsage: Record<string, unknown> | null = null;
      let failed = false;

      const handleLine = (line: string) => {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) return;
        const raw = trimmed.slice(5).trim();
        if (!raw || raw === "[DONE]") return;
        let chunk: Record<string, any>;
        try {
          chunk = JSON.parse(raw);
        } catch {
          return;
        }
        if (chunk.error) {
          failed = true;
          emit("response.failed", { response: { ...baseResp, status: "failed", error: chunk.error } });
          return;
        }
        if (chunk.usage) finalUsage = chunk.usage;
        const delta = chunk.choices?.[0]?.delta;
        if (!delta) return;

        if (typeof delta.content === "string" && delta.content.length > 0) {
          if (!messageAdded) {
            messageAdded = true;
            messageOutputIndex = nextOutputIndex++;
            emit("response.output_item.added", {
              output_index: messageOutputIndex,
              item: { id: msgItemId, type: "message", status: "in_progress", role: "assistant", content: [] },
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
            const idx = typeof tc.index === "number" ? tc.index : 0;
            let st = toolItems.get(idx);
            if (!st) {
              const outIdx = nextOutputIndex++;
              st = {
                outputIndex: outIdx,
                itemId: `fc_${Math.random().toString(36).slice(2, 10)}`,
                callId: tc.id || `call_${idx}_${Math.random().toString(36).slice(2, 8)}`,
                name: tc.function?.name || "tool",
                arguments: "",
              };
              toolItems.set(idx, st);
              emit("response.output_item.added", {
                output_index: outIdx,
                item: { id: st.itemId, call_id: st.callId, type: "function_call", name: st.name, arguments: "", status: "in_progress" },
              });
            }
            if (typeof tc.function?.arguments === "string" && tc.function.arguments.length > 0) {
              st.arguments += tc.function.arguments;
              emit("response.function_call_arguments.delta", {
                item_id: st.itemId,
                output_index: st.outputIndex,
                delta: tc.function.arguments,
              });
            }
          }
        }
      };

      const reader = chatStream.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            handleLine(line);
            if (failed) break;
          }
          if (failed) {
            await reader.cancel().catch(() => {});
            break;
          }
        }
        if (!failed && buffer.trim()) handleLine(buffer);

        if (!failed) {
          const output: Array<Record<string, unknown>> = [];
          if (messageAdded) {
            emit("response.output_text.done", { item_id: msgItemId, output_index: messageOutputIndex, content_index: 0, text: fullText });
            emit("response.content_part.done", {
              item_id: msgItemId,
              output_index: messageOutputIndex,
              content_index: 0,
              part: { type: "output_text", text: fullText, annotations: [] },
            });
            const msgItem = {
              id: msgItemId,
              type: "message",
              status: "completed",
              role: "assistant",
              content: [{ type: "output_text", text: fullText, annotations: [] }],
            };
            emit("response.output_item.done", { output_index: messageOutputIndex, item: msgItem });
            output.push(msgItem);
          }
          for (const st of toolItems.values()) {
            const argsFinal = st.arguments || "{}";
            emit("response.function_call_arguments.done", { item_id: st.itemId, output_index: st.outputIndex, arguments: argsFinal });
            const fcItem = { id: st.itemId, call_id: st.callId, type: "function_call", name: st.name, arguments: argsFinal, status: "completed" };
            emit("response.output_item.done", { output_index: st.outputIndex, item: fcItem });
            output.push(fcItem);
          }

          const pt = Number(finalUsage?.prompt_tokens ?? 0);
          const ct = Number(finalUsage?.completion_tokens ?? 0);
          emit("response.completed", {
            response: {
              id: responseId,
              object: "response",
              created_at: createdAt,
              model: requestedModel,
              status: "completed",
              output,
              output_text: fullText,
              usage: { input_tokens: pt, output_tokens: ct, total_tokens: pt + ct, prompt_tokens: pt, completion_tokens: ct },
            },
          });
        }
      } catch (err) {
        if (!failed) {
          failed = true;
          emit("response.failed", {
            response: {
              ...baseResp,
              status: "failed",
              error: {
                message: err instanceof Error ? err.message : "Responses stream interrupted",
                type: "api_error",
              },
            },
          });
        }
        await reader.cancel().catch(() => {});
      } finally {
        try {
          reader.releaseLock();
        } catch {
          /* ignore */
        }
        try {
          controller.close();
        } catch {
          /* ignore */
        }
      }
    },
  });
}
