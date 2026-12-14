import { afterEach, describe, expect, it, vi } from "vitest";
import { OpenAICompatibleAdapter } from "../packages/providers/src/openai";
import { AnthropicAdapter } from "../packages/providers/src/anthropic";
import { ProviderError } from "../packages/providers/src/adapter";

function sseStream(parts: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const part of parts) controller.enqueue(encoder.encode(part));
      controller.close();
    },
  });
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("OpenAI adapter hardening", () => {
  it("rejects HTTP 200 bodies that only contain an error object", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ error: { message: "model overloaded" } })));
    const adapter = new OpenAICompatibleAdapter({
      providerSlug: "openai",
      endpointUrl: "https://example.test/v1",
      apiKey: "k",
    });
    const error = await adapter.chat({ model: "m", messages: [], stream: false }).catch((e) => e);
    expect(error).toBeInstanceOf(ProviderError);
    expect(error.code).toBe("upstream_error");
    expect(error.httpStatus).toBe(502);
    expect(error.retryable).toBe(true);
  });

  it("turns an upstream stream error chunk into a retryable ProviderError", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(sseStream([`data: ${JSON.stringify({ error: { message: "upstream exploded" } })}\n\n`]), {
          status: 200,
          headers: { "content-type": "text/event-stream" },
        }),
      ),
    );
    const adapter = new OpenAICompatibleAdapter({
      providerSlug: "openai",
      endpointUrl: "https://example.test/v1",
      apiKey: "k",
    });
    const drain = async () => {
      for await (const _event of adapter.chatStream({
        model: "m",
        messages: [{ role: "user", content: "hi" }],
        stream: true,
      })) {
        // drain
      }
    };
    const error = await drain().catch((e) => e);
    expect(error).toBeInstanceOf(ProviderError);
    expect(error.code).toBe("upstream_error");
    expect(error.httpStatus).toBe(502);
    expect(error.retryable).toBe(true);
  });

  it("rejects malformed assembled tool arguments on a normal finish", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          sseStream([
            `data: ${JSON.stringify({
              choices: [{ delta: { tool_calls: [{ index: 0, id: "call_1", function: { name: "read_file", arguments: '{"path":' } }] } }],
            })}\n\n`,
            `data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: "tool_calls" }] })}\n\n`,
            "data: [DONE]\n\n",
          ]),
          { status: 200, headers: { "content-type": "text/event-stream" } },
        ),
      ),
    );
    const adapter = new OpenAICompatibleAdapter({
      providerSlug: "openai",
      endpointUrl: "https://example.test/v1",
      apiKey: "k",
    });
    const drain = async () => {
      for await (const _event of adapter.chatStream({
        model: "m",
        messages: [{ role: "user", content: "hi" }],
        stream: true,
      })) {
        // drain
      }
    };
    const error = await drain().catch((e) => e);
    expect(error).toBeInstanceOf(ProviderError);
    expect(error.code).toBe("invalid_tool_arguments");
    expect(error.httpStatus).toBe(502);
  });

  it("does not reject truncated tool arguments when the model hit max output", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          sseStream([
            `data: ${JSON.stringify({
              choices: [{ delta: { tool_calls: [{ index: 0, id: "call_1", function: { name: "read_file", arguments: '{"path":' } }] } }],
            })}\n\n`,
            `data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: "length" }] })}\n\n`,
            "data: [DONE]\n\n",
          ]),
          { status: 200, headers: { "content-type": "text/event-stream" } },
        ),
      ),
    );
    const adapter = new OpenAICompatibleAdapter({
      providerSlug: "openai",
      endpointUrl: "https://example.test/v1",
      apiKey: "k",
    });
    const events = [];
    for await (const event of adapter.chatStream({
      model: "m",
      messages: [{ role: "user", content: "hi" }],
      stream: true,
    })) {
      events.push(event);
    }
    expect(events[events.length - 1]).toEqual({ type: "done", finishReason: "length" });
    const toolDelta = events.find((event) => event.type === "tool_call_delta") as any;
    expect(toolDelta.arguments).toBe('{"path":');
  });

  it("preserves length on a non-streaming result with tool calls", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({
          id: "req_1",
          choices: [
            {
              message: { content: null, tool_calls: [{ id: "call_1", function: { name: "read_file", arguments: '{"path":"a' } }] },
              finish_reason: "length",
            },
          ],
        }),
      ),
    );
    const adapter = new OpenAICompatibleAdapter({
      providerSlug: "openai",
      endpointUrl: "https://example.test/v1",
      apiKey: "k",
    });
    const result = await adapter.chat({ model: "m", messages: [], stream: false });
    expect(result.finishReason).toBe("length");
    expect(result.toolCalls[0].function.arguments).toBe('{"path":"a');
  });

  it("reports a missing models path as unavailable instead of healthy", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ error: { message: "not found" } }, 404)));
    const adapter = new OpenAICompatibleAdapter({
      providerSlug: "openai",
      endpointUrl: "https://example.test/v1",
      apiKey: "k",
    });
    const health = await adapter.healthCheck();
    expect(health.available).toBe(false);
    expect(health.message).toContain("not found");
  });
});

describe("Anthropic adapter hardening", () => {
  it("maps refusal and pause_turn stop reasons without collapsing them", async () => {
    const cases: Array<[string, string]> = [
      ["max_tokens", "length"],
      ["refusal", "content_filter"],
      ["pause_turn", "pause_turn"],
    ];
    const adapter = new AnthropicAdapter({
      providerSlug: "anthropic",
      endpointUrl: "https://example.test/v1",
      apiKey: "k",
    });
    for (const [stopReason, expected] of cases) {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () =>
          jsonResponse({
            id: "msg_1",
            content: [{ type: "text", text: "partial" }],
            stop_reason: stopReason,
            usage: { input_tokens: 1, output_tokens: 1 },
          }),
        ),
      );
      const result = await adapter.chat({ model: "m", messages: [], stream: false });
      expect(result.finishReason).toBe(expected);
    }
  });

  it("maps a refusal stream stop to content_filter", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          sseStream([
            "event: message_start\ndata: {\"type\":\"message_start\",\"message\":{\"usage\":{\"input_tokens\":1}}}\n\n",
            "event: message_delta\ndata: {\"type\":\"message_delta\",\"delta\":{\"stop_reason\":\"refusal\"},\"usage\":{\"output_tokens\":0}}\n\n",
            "event: message_stop\ndata: {\"type\":\"message_stop\"}\n\n",
          ]),
          { status: 200, headers: { "content-type": "text/event-stream" } },
        ),
      ),
    );
    const adapter = new AnthropicAdapter({
      providerSlug: "anthropic",
      endpointUrl: "https://example.test/v1",
      apiKey: "k",
    });
    const events = [];
    for await (const event of adapter.chatStream({
      model: "m",
      messages: [{ role: "user", content: "hi" }],
      stream: true,
    })) {
      events.push(event);
    }
    expect(events[events.length - 1]).toEqual({ type: "done", finishReason: "content_filter" });
  });

  it("reports a missing models path as unavailable instead of healthy", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ error: { message: "not found" } }, 404)));
    const adapter = new AnthropicAdapter({
      providerSlug: "anthropic",
      endpointUrl: "https://example.test/v1",
      apiKey: "k",
    });
    const health = await adapter.healthCheck();
    expect(health.available).toBe(false);
    expect(health.message).toContain("not found");
  });
});
