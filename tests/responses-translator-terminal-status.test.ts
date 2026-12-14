import { describe, expect, it } from "vitest";
import {
  buildNonStreamingResponseObject,
  ChatSseToResponsesTranslator,
} from "../apps/api/src/lib/responses-translator.js";

function parseEvents(text: string): Array<{ event: string; data: any }> {
  const events: Array<{ event: string; data: any }> = [];
  for (const block of text.split("\n\n")) {
    const lines = block.split("\n");
    const eventLine = lines.find((line) => line.startsWith("event: "));
    const dataLine = lines.find((line) => line.startsWith("data: "));
    if (!eventLine || !dataLine) continue;
    events.push({
      event: eventLine.slice("event: ".length),
      data: JSON.parse(dataLine.slice("data: ".length)),
    });
  }
  return events;
}

function sse(payload: Record<string, unknown>): string {
  return `data: ${JSON.stringify(payload)}\n\n`;
}

describe("Responses translator terminal statuses", () => {
  it("streams response.incomplete with truncated tool arguments preserved on length", () => {
    const chunks: string[] = [];
    const translator = new ChatSseToResponsesTranslator((chunk) => chunks.push(chunk), "gpt-test");
    translator.push(
      sse({
        choices: [
          {
            delta: {
              tool_calls: [
                { index: 0, id: "call_1", function: { name: "edit_file", arguments: '{"path":"a' } },
              ],
            },
          },
        ],
      }),
    );
    translator.push(
      sse({
        choices: [{ delta: {}, finish_reason: "length" }],
        usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
      }),
    );
    translator.push("data: [DONE]\n\n");
    translator.finish();

    const events = parseEvents(chunks.join(""));
    expect(events.some((e) => e.event === "response.completed")).toBe(false);
    const terminal = events.find((e) => e.event === "response.incomplete");
    expect(terminal).toBeDefined();
    expect(terminal!.data.response.status).toBe("incomplete");
    expect(terminal!.data.response.incomplete_details).toEqual({ reason: "max_output_tokens" });
    expect(terminal!.data.response.usage).toEqual({ input_tokens: 10, output_tokens: 5, total_tokens: 15 });
    const call = terminal!.data.response.output.find((item: any) => item.type === "function_call");
    expect(call.status).toBe("incomplete");
    expect(call.arguments).toBe('{"path":"a');
  });

  it("streams response.incomplete with content_filter reason and incomplete message item", () => {
    const chunks: string[] = [];
    const translator = new ChatSseToResponsesTranslator((chunk) => chunks.push(chunk), "gpt-test");
    translator.push(sse({ choices: [{ delta: { content: "partial answer" } }] }));
    translator.push(sse({ choices: [{ delta: {}, finish_reason: "content_filter" }] }));
    translator.push("data: [DONE]\n\n");
    translator.finish();

    const events = parseEvents(chunks.join(""));
    expect(events.some((e) => e.event === "response.completed")).toBe(false);
    const terminal = events.find((e) => e.event === "response.incomplete");
    expect(terminal).toBeDefined();
    expect(terminal!.data.response.incomplete_details).toEqual({ reason: "content_filter" });
    const message = terminal!.data.response.output.find((item: any) => item.type === "message");
    expect(message.status).toBe("incomplete");
    expect(message.content[0].text).toBe("partial answer");
  });

  it("still streams response.completed for normal stops", () => {
    const chunks: string[] = [];
    const translator = new ChatSseToResponsesTranslator((chunk) => chunks.push(chunk), "gpt-test");
    translator.push(sse({ choices: [{ delta: { content: "done" } }] }));
    translator.push(sse({ choices: [{ delta: {}, finish_reason: "stop" }] }));
    translator.finish();

    const events = parseEvents(chunks.join(""));
    expect(events.some((e) => e.event === "response.incomplete")).toBe(false);
    const terminal = events.find((e) => e.event === "response.completed");
    expect(terminal).toBeDefined();
    expect(terminal!.data.response.status).toBe("completed");
    expect(terminal!.data.response.incomplete_details).toBeUndefined();
  });

  it("builds non-streaming incomplete response objects without leaking chat fields", () => {
    const response = buildNonStreamingResponseObject(
      {
        id: "chatcmpl-1",
        created: 123,
        model: "served-model",
        choices: [
          {
            finish_reason: "length",
            message: {
              content: "partial",
              tool_calls: [{ id: "call_9", function: { name: "edit_file", arguments: '{"a":1' } }],
            },
          },
        ],
        usage: {
          prompt_tokens: 3,
          completion_tokens: 4,
          total_tokens: 7,
          prompt_tokens_details: { cached_tokens: 2 },
          completion_tokens_details: { reasoning_tokens: 1 },
        },
      },
      "req_fallback",
    );

    expect(response.id).toBe("resp_chatcmpl-1");
    expect(response.status).toBe("incomplete");
    expect(response.incomplete_details).toEqual({ reason: "max_output_tokens" });
    expect(response.model).toBe("served-model");
    expect(response.choices).toBeUndefined();
    expect(response.object).toBe("response");
    expect(response.usage).toEqual({
      total_tokens: 7,
      input_tokens: 3,
      output_tokens: 4,
      input_tokens_details: { cached_tokens: 2 },
      output_tokens_details: { reasoning_tokens: 1 },
    });
    const output = response.output as any[];
    expect(output.find((item) => item.type === "message").status).toBe("incomplete");
    const call = output.find((item) => item.type === "function_call");
    expect(call.call_id).toBe("call_9");
    expect(call.arguments).toBe('{"a":1');
    expect(call.status).toBe("incomplete");
  });

  it("builds completed non-streaming tool calls with stable call ids", () => {
    const response = buildNonStreamingResponseObject(
      {
        id: "chatcmpl-2",
        created: 456,
        model: "served-model",
        choices: [
          {
            finish_reason: "tool_calls",
            message: {
              content: "",
              tool_calls: [{ id: "call_ok", function: { name: "read_file", arguments: '{"path":"."}' } }],
            },
          },
        ],
        usage: { prompt_tokens: 1, completion_tokens: 2, total_tokens: 3 },
      },
      "req_fallback",
    );

    expect(response.status).toBe("completed");
    expect(response.incomplete_details).toBeUndefined();
    const call = (response.output as any[]).find((item) => item.type === "function_call");
    expect(call.call_id).toBe("call_ok");
    expect(call.arguments).toBe('{"path":"."}');
    expect(call.status).toBe("completed");
  });
});
