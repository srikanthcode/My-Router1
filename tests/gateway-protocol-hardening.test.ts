import { describe, expect, it, vi } from "vitest";
import { OpenAICompatibleAdapter, cleanToolArgumentArtifacts, resolveFinishReason } from "@pro/providers";

function sseResponseFromChunks(chunks: string[]): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      for (const c of chunks) controller.enqueue(encoder.encode(c));
      controller.close();
    },
  });
  return new Response(stream, {
    status: 200,
    headers: { "content-type": "text/event-stream; charset=utf-8" },
  });
}

describe("Gateway Protocol & Coding-Agent Hardening", () => {
  it("preserves <|endoftext|>, Unicode, Tamil, backslashes, regex, and JSON inside tool arguments", () => {
    const complexPayload = JSON.stringify({
      content: "<|endoftext|>\\nconst re = /\\\\d+/;\\n// தமிழ் உரை\\n<|im_start|>test",
    });
    expect(cleanToolArgumentArtifacts(complexPayload)).toBe(complexPayload);
  });

  it("keeps tool call IDs stable even when a late conflicting ID arrives in chunk 2", async () => {
    const sse = [
      'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"name":"write_file","arguments":"{\\"path\\":"}}]}}]}\n\n',
      'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call_late_conflict_999","function":{"arguments":"\\"a.ts\\"}"}}]}}]}\n\n',
      'data: {"choices":[{"delta":{},"finish_reason":"tool_calls"}]}\n\n',
      "data: [DONE]\n\n",
    ];
    vi.stubGlobal("fetch", vi.fn(async () => sseResponseFromChunks(sse)));
    try {
      const adapter = new OpenAICompatibleAdapter({
        providerSlug: "ovh-kepler",
        endpointUrl: "https://example.test/v1",
      });
      const events = [];
      for await (const ev of adapter.chatStream({
        model: "Qwen3.5-397B-A17B",
        messages: [{ role: "user", content: "write" }],
        tools: [{ type: "function", function: { name: "write_file", parameters: { type: "object" } } }],
      })) {
        events.push(ev);
      }
      const toolDeltas = events.filter((e): e is Extract<typeof e, { type: "tool_call_delta" }> => e.type === "tool_call_delta");
      expect(toolDeltas).toHaveLength(2);
      expect(toolDeltas[0].id).toBeTruthy();
      expect(toolDeltas[1].id).toBeUndefined();
      expect(toolDeltas.map((d) => d.arguments ?? "").join("")).toBe('{"path":"a.ts"}');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("reconstructs identical tool arguments regardless of arbitrary TCP/SSE chunk splits", async () => {
    const fullSse =
      'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call_1","function":{"name":"write_file","arguments":"{\\"content\\":\\"<|endoftext|> தமிழ் 🚀 \\\\\\\\n\\"}"}}]}}]}\n\n' +
      'data: {"choices":[{"delta":{},"finish_reason":"tool_calls"}]}\n\n' +
      "data: [DONE]\n\n";

    const fullBytes = new TextEncoder().encode(fullSse);

    for (const chunkSize of [1, 3, 7, 19]) {
      const stream = new ReadableStream({
        start(controller) {
          for (let i = 0; i < fullBytes.length; i += chunkSize) {
            controller.enqueue(fullBytes.slice(i, i + chunkSize));
          }
          controller.close();
        },
      });
      vi.stubGlobal(
        "fetch",
        vi.fn(
          async () =>
            new Response(stream, {
              status: 200,
              headers: { "content-type": "text/event-stream; charset=utf-8" },
            }),
        ),
      );
      try {
        const adapter = new OpenAICompatibleAdapter({
          providerSlug: "ovh-kepler",
          endpointUrl: "https://example.test/v1",
        });
        let args = "";
        for await (const ev of adapter.chatStream({
          model: "Qwen3.5-397B-A17B",
          messages: [{ role: "user", content: "write" }],
          tools: [{ type: "function", function: { name: "write_file", parameters: { type: "object" } } }],
        })) {
          if (ev.type === "tool_call_delta" && ev.arguments) args += ev.arguments;
        }
        const parsed = JSON.parse(args) as { content: string };
        expect(parsed.content).toBe("<|endoftext|> தமிழ் 🚀 \\n");
      } finally {
        vi.unstubAllGlobals();
      }
    }
  });

  it("never masks length/content_filter as tool_calls and fails on interrupted tool streams", async () => {
    expect(resolveFinishReason("length", true)).toBe("length");
    expect(resolveFinishReason("content_filter", true)).toBe("content_filter");

    const interrupted = [
      'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call_1","function":{"name":"write_file","arguments":"{\\"path\\":\\""}}]}}]}\n\n',
    ];
    vi.stubGlobal("fetch", vi.fn(async () => sseResponseFromChunks(interrupted)));
    try {
      const adapter = new OpenAICompatibleAdapter({
        providerSlug: "ovh-kepler",
        endpointUrl: "https://example.test/v1",
      });
      await expect(async () => {
        for await (const _ev of adapter.chatStream({
          model: "Qwen3.5-397B-A17B",
          messages: [{ role: "user", content: "write" }],
        })) {
          // consume
        }
      }).rejects.toThrow(/terminated before emitting finish_reason/i);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
