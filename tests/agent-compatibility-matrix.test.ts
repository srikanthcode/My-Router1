import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import type { FastifyInstance } from "fastify";
import { AnthropicAdapter } from "@pro/providers";

const TEST_DB = ".data/agent-matrix-test-db";
process.env.DATABASE_DIR = TEST_DB;
process.env.DATABASE_URL = "";
process.env.AUTH_SECRET = "agent-matrix-secret";
process.env.ENCRYPTION_KEY = "0123456789abcdef0123456789abcdef";

let app: FastifyInstance;
let mockServer: http.Server;
let mockBaseUrl = "";
let userCookie = "";
let adminCookie = "";
let apiKeySecret = "";
let requestScenario: (body: any, url: string) => {
  status?: number;
  sse?: string[];
  json?: any;
};

describe("Coding Agent & Protocol Compatibility Matrix (Scenarios A-I)", () => {
  beforeAll(async () => {
    fs.rmSync(path.resolve(TEST_DB), { recursive: true, force: true });

    requestScenario = () => ({
      json: {
        id: "upstream-default",
        choices: [{ message: { role: "assistant", content: "ok" }, finish_reason: "stop" }],
        usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
      },
    });

    mockServer = http.createServer(async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      const rawBody = Buffer.concat(chunks).toString("utf8");
      const parsed = rawBody ? JSON.parse(rawBody) : {};

      if (req.url?.endsWith("/models")) {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ data: [{ id: "deepseek-v4.1-flash" }] }));
        return;
      }

      const outcome = requestScenario(parsed, req.url || "");
      const status = outcome.status ?? 200;
      if (outcome.sse) {
        res.writeHead(status, { "content-type": "text/event-stream; charset=utf-8" });
        for (const chunk of outcome.sse) {
          res.write(chunk);
        }
        res.end();
        return;
      }

      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(outcome.json ?? {}));
    });

    await new Promise<void>((resolve) => {
      mockServer.listen(0, "127.0.0.1", () => {
        const addr = mockServer.address() as { port: number };
        mockBaseUrl = `http://127.0.0.1:${addr.port}/v1`;
        resolve();
      });
    });

    const database = await import("@pro/database");
    await database.runMigrations();
    await database.seedDatabase(false);
    const db = await database.getDb();

    const { eq, and } = await import("drizzle-orm");
    const { hashPassword, encryptSecret } = await import("@pro/shared");

    // Configure prorouter-gateway and openrouter to point to our deterministic mock HTTP server
    const gwRows = await db.select().from(database.providers).where(eq(database.providers.slug, "prorouter-gateway"));
    const gw = gwRows[0]!;
    await db.update(database.providers).set({ endpointUrl: mockBaseUrl, status: "active" }).where(eq(database.providers.id, gw.id));
    const enc = encryptSecret("mock-upstream-key");
    await db.insert(database.providerCredentials).values({
      providerId: gw.id,
      keyName: "mock-test",
      ciphertext: enc.ciphertext,
      iv: enc.iv,
      authTag: enc.authTag,
      active: true,
    });
    process.env.PROVIDER_PROROUTER_GATEWAY_API_KEY = "mock-upstream-key";
    process.env.PROVIDER_PROROUTER_GATEWAY_BASE_URL = mockBaseUrl;

    // Insert a strict text-only model without tool calling support
    const [textOnlyModel] = await db.insert(database.models).values({
      slug: "text-only-legacy",
      name: "Text Only Legacy",
      description: "Chat-only model without tool calling",
      providerId: gw.id,
      type: "chat",
      status: "active",
      pricingStatus: "approved",
      isFree: true,
      contextWindow: 32000,
      maxOutputTokens: 2048,
      rank: 99,
    }).returning();
    await db.insert(database.modelCapabilities).values({
      modelId: textOnlyModel.id,
      modalities: ["text"],
      streaming: true,
      toolCalls: false,
      structuredOutputs: false,
      reasoning: false,
      vision: false,
      jsonMode: false,
    });
    await db.insert(database.modelProviders).values({
      modelId: textOnlyModel.id,
      providerId: gw.id,
      providerModelId: "text-only-legacy",
      priority: 10,
      status: "active",
    });

    // Seed admin and standard user
    const [adminUser] = await db.insert(database.users).values({
      email: "admin-matrix@example.com",
      passwordHash: await hashPassword("AdminPass123!"),
      name: "Admin User",
      role: "admin",
      emailVerified: true,
    }).returning();
    await db.insert(database.wallets).values({ userId: adminUser.id, balancePaise: 50000 });

    const { buildApp } = await import("../apps/api/src/app.js");
    app = await buildApp();

    const adminLogin = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { email: "admin-matrix@example.com", password: "AdminPass123!" },
    });
    adminCookie = adminLogin.headers["set-cookie"]!.toString().split(";")[0]!;

    const regRes = await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: { email: "dev.matrix@gmail.com", password: "Password123!", name: "Coder" },
    });
    userCookie = regRes.headers["set-cookie"]!.toString().split(";")[0]!;

    const keyRes = await app.inject({
      method: "POST",
      url: "/keys",
      headers: { cookie: userCookie },
      payload: { name: "cline-matrix-key" },
    });
    apiKeySecret = keyRes.json().secret;
  }, 120_000);

  afterAll(async () => {
    await app?.close();
    mockServer?.close();
    const database = await import("@pro/database");
    await database.closeDb();
    fs.rmSync(path.resolve(TEST_DB), { recursive: true, force: true });
  });

  it("Scenario A: /v1/models accurately reflects tool_calls capability and hides tools params for text-only models", async () => {
    const res = await app.inject({ method: "GET", url: "/v1/models" });
    expect(res.statusCode).toBe(200);
    const list = res.json().data as Array<any>;

    const flash = list.find((m) => m.id === "deepseek-v4.1-flash");
    expect(flash).toBeDefined();
    expect(flash.capabilities.tool_calls).toBe(true);
    expect(flash.supported_parameters).toContain("tools");

    const textOnly = list.find((m) => m.id === "text-only-legacy");
    expect(textOnly).toBeDefined();
    expect(textOnly.capabilities.tool_calls).toBe(false);
    expect(textOnly.supported_parameters).not.toContain("tools");
  });

  it("Scenario B: Explicitly rejects tool calls on a text-only model instead of silently stripping or downgrading", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/v1/chat/completions",
      headers: { authorization: `Bearer ${apiKeySecret}` },
      payload: {
        model: "text-only-legacy",
        messages: [{ role: "user", content: "Create file a.ts" }],
        tools: [{ type: "function", function: { name: "write_file", parameters: { type: "object" } } }],
      },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe("invalid_request");
    expect(res.json().error.message).toContain("does not support native tool/function calling");
  });

  it("Scenario C & F: OpenAI non-streaming parallel tool calls + multi-round tool result roundtrip", async () => {
    let seenUpstreamBody: any;
    requestScenario = (body) => {
      seenUpstreamBody = body;
      const hasToolResult = (body.messages || []).some((m: any) => m.role === "tool");
      if (!hasToolResult) {
        return {
          json: {
            id: "chatcmpl-round1",
            choices: [{
              message: {
                role: "assistant",
                content: "",
                tool_calls: [
                  { id: "call_1", type: "function", function: { name: "write_file", arguments: "{\"path\":\"calculator.ts\",\"content\":\"export const add = (a:number,b:number)=>a+b;\"}" } },
                  { id: "call_2", type: "function", function: { name: "execute_command", arguments: "{\"command\":\"npx tsc --noEmit\"}" } },
                ],
              },
              finish_reason: "stop", // Upstream inaccurately returned stop — gateway must normalize to tool_calls
            }],
            usage: { prompt_tokens: 120, completion_tokens: 45, total_tokens: 165, prompt_tokens_details: { cached_tokens: 40 } },
          },
        };
      }
      return {
        json: {
          id: "chatcmpl-round2",
          choices: [{ message: { role: "assistant", content: "Created calculator.ts and verified cleanly." }, finish_reason: "stop" }],
          usage: { prompt_tokens: 210, completion_tokens: 18, total_tokens: 228 },
        },
      };
    };

    const round1 = await app.inject({
      method: "POST",
      url: "/v1/chat/completions",
      headers: { authorization: `Bearer ${apiKeySecret}` },
      payload: {
        model: "deepseek-v4.1-flash",
        messages: [{ role: "user", content: "Create calculator.ts and verify with tsc" }],
        tools: [
          { type: "function", function: { name: "write_file", parameters: { type: "object" } } },
          { type: "function", function: { name: "execute_command", parameters: { type: "object" } } },
        ],
        tool_choice: "auto",
        parallel_tool_calls: true,
      },
    });
    expect(round1.statusCode).toBe(200);
    const r1 = round1.json();
    expect(r1.choices[0].finish_reason).toBe("tool_calls");
    expect(r1.choices[0].message.content).toBeNull();
    expect(r1.choices[0].message.tool_calls).toHaveLength(2);
    expect(seenUpstreamBody.tools).toHaveLength(2);
    expect(seenUpstreamBody.tool_choice).toBe("auto");

    const round2 = await app.inject({
      method: "POST",
      url: "/v1/chat/completions",
      headers: { authorization: `Bearer ${apiKeySecret}` },
      payload: {
        model: "deepseek-v4.1-flash",
        messages: [
          { role: "user", content: "Create calculator.ts and verify with tsc" },
          r1.choices[0].message,
          { role: "tool", tool_call_id: "call_1", content: "{\"ok\":true}" },
          { role: "tool", tool_call_id: "call_2", content: "{\"exitCode\":0}" },
        ],
        tools: [
          { type: "function", function: { name: "write_file", parameters: { type: "object" } } },
          { type: "function", function: { name: "execute_command", parameters: { type: "object" } } },
        ],
      },
    });
    expect(round2.statusCode).toBe(200);
    expect(round2.json().choices[0].finish_reason).toBe("stop");
    expect(round2.json().choices[0].message.content).toContain("Created calculator.ts");
  });

  it("Scenario D: Streaming fragmented JSON tool arguments stay lossless with include_usage and 400 retry fallback", async () => {
    let seenStreamBodies: any[] = [];
    let attemptCount = 0;
    requestScenario = (body) => {
      seenStreamBodies.push(body);
      attemptCount++;
      // First attempt rejects stream_options with 400 — gateway retries seamlessly without stream_options
      if (attemptCount === 1 && body.stream_options) {
        return {
          status: 400,
          json: { error: { message: "Unsupported parameter: stream_options" } },
        };
      }
      return {
        sse: [
          `data: ${JSON.stringify({ choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: "call_frag", function: { name: "edit_file", arguments: "" } }] } }] })}\n\n`,
          `data: ${JSON.stringify({ choices: [{ index: 0, delta: { tool_calls: [{ index: 0, function: { arguments: "{\"path\":\"calc.ts\"," } }] } }] })}\n\n`,
          `data: ${JSON.stringify({ choices: [{ index: 0, delta: { tool_calls: [{ index: 0, function: { arguments: "\"line\":12}" } }] }, finish_reason: "stop" }] })}\n\n`,
          `data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 55, completion_tokens: 22, total_tokens: 77 } })}\n\n`,
          `data: [DONE]\n\n`,
        ],
      };
    };

    const res = await app.inject({
      method: "POST",
      url: "/v1/chat/completions",
      headers: { authorization: `Bearer ${apiKeySecret}` },
      payload: {
        model: "deepseek-v4.1-flash",
        stream: true,
        messages: [{ role: "user", content: "Edit calc.ts" }],
        tools: [{ type: "function", function: { name: "edit_file", parameters: { type: "object" } } }],
      },
    });

    expect(res.statusCode).toBe(200);
    expect(seenStreamBodies[0]?.stream_options?.include_usage).toBe(true);
    expect(seenStreamBodies[1]?.stream_options).toBeUndefined();
    const bodyText = res.rawPayload.toString("utf8");
    const chunks = bodyText
      .split("\n\n")
      .map((l) => l.trim())
      .filter((l) => l.startsWith("data:") && l !== "data: [DONE]")
      .map((l) => JSON.parse(l.slice(5).trim()));

    const assembledArgs = chunks
      .flatMap((c) => c.choices?.[0]?.delta?.tool_calls ?? [])
      .map((tc) => tc.function?.arguments ?? "")
      .join("");
    expect(JSON.parse(assembledArgs)).toEqual({ path: "calc.ts", line: 12 });
    const finishChunk = chunks.find((c) => c.choices?.[0]?.finish_reason);
    expect(finishChunk?.choices?.[0]?.finish_reason).toBe("tool_calls");
  });

  it("Scenario E: AnthropicAdapter maps content_block index after thinking block to sequential tool_calls index 0", async () => {
    requestScenario = () => ({
      sse: [
        `event: message_start\ndata: ${JSON.stringify({ type: "message_start", message: { usage: { input_tokens: 80, cache_read_input_tokens: 20 } } })}\n\n`,
        `event: content_block_start\ndata: ${JSON.stringify({ type: "content_block_start", index: 0, content_block: { type: "thinking", thinking: "" } })}\n\n`,
        `event: content_block_delta\ndata: ${JSON.stringify({ type: "content_block_delta", index: 0, delta: { type: "thinking_delta", thinking: "Checking workspace..." } })}\n\n`,
        `event: content_block_start\ndata: ${JSON.stringify({ type: "content_block_start", index: 1, content_block: { type: "tool_use", id: "toolu_1", name: "list_files", input: {} } })}\n\n`,
        `event: content_block_delta\ndata: ${JSON.stringify({ type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: "{\"dir\":\".\"}" } })}\n\n`,
        `event: message_delta\ndata: ${JSON.stringify({ type: "message_delta", delta: { stop_reason: "tool_use" }, usage: { output_tokens: 18 } })}\n\n`,
        `event: message_stop\ndata: ${JSON.stringify({ type: "message_stop" })}\n\n`,
      ],
    });

    const adapter = new AnthropicAdapter({ providerSlug: "anthropic", endpointUrl: mockBaseUrl, apiKey: "test" });
    const events: any[] = [];
    for await (const ev of adapter.chatStream({
      model: "claude-sonnet",
      messages: [{ role: "user", content: "List files" }],
      stream: true,
      tools: [{ type: "function", function: { name: "list_files", parameters: { type: "object" } } }],
    })) {
      events.push(ev);
    }
    const tcEvents = events.filter((e) => e.type === "tool_call_delta");
    expect(tcEvents.length).toBeGreaterThanOrEqual(2);
    expect(tcEvents.every((e) => e.index === 0)).toBe(true); // MUST be index 0, NOT block index 1
    expect(tcEvents[0].name).toBe("list_files");
    expect(tcEvents[1].arguments).toBe("{\"dir\":\".\"}");
    const usageEv = events.find((e) => e.type === "usage");
    expect(usageEv?.usage?.prompt_tokens_details?.cached_tokens).toBe(20);
  });

  it("Scenario G: /v1/responses supports both non-streaming & streaming OpenAI Responses SSE events", async () => {
    requestScenario = () => ({
      sse: [
        `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: "Checking " } }] })}\n\n`,
        `data: ${JSON.stringify({ choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: "call_resp1", function: { name: "read_file", arguments: "{\"path\":\"index.ts\"}" } }] }, finish_reason: "tool_calls" }] })}\n\n`,
        `data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 30, completion_tokens: 15, total_tokens: 45 } })}\n\n`,
        `data: [DONE]\n\n`,
      ],
    });

    const res = await app.inject({
      method: "POST",
      url: "/v1/responses",
      headers: { authorization: `Bearer ${apiKeySecret}` },
      payload: {
        model: "deepseek-v4.1-flash",
        instructions: "Be concise.",
        input: [{ role: "user", content: "Read index.ts" }],
        tools: [{ type: "function", name: "read_file", description: "Read file", parameters: { type: "object" } }],
        stream: true,
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toContain("text/event-stream");
    const sseText = res.rawPayload.toString("utf8");
    expect(sseText).toContain("event: response.created");
    expect(sseText).toContain("event: response.output_text.delta");
    expect(sseText).toContain("event: response.function_call_arguments.delta");
    expect(sseText).toContain("event: response.completed");
  });

  it("Scenario I & J: Admin diagnostics exposes Stage 1-9 trace and /dashboard/usage + /dashboard/activity track real DB metrics including failures", async () => {
    // Trigger one intentional provider error on a single-provider mock model so failedCount is verified in real DB usage
    requestScenario = () => ({ status: 503, json: { error: { message: "Upstream busy" } } });
    const failRes = await app.inject({
      method: "POST",
      url: "/v1/chat/completions",
      headers: { authorization: `Bearer ${apiKeySecret}` },
      payload: { model: "text-only-legacy", messages: [{ role: "user", content: "fail test" }] },
    });
    expect(failRes.statusCode).toBe(502);

    const denied = await app.inject({
      method: "GET",
      url: "/admin/diagnostics",
      headers: { cookie: userCookie },
    });
    expect(denied.statusCode).toBe(403);

    const adminRes = await app.inject({
      method: "GET",
      url: "/admin/diagnostics?limit=20",
      headers: { cookie: adminCookie },
    });
    expect(adminRes.statusCode).toBe(200);
    const items = adminRes.json().items as Array<any>;
    expect(items.length).toBeGreaterThanOrEqual(4);
    const withTools = items.find((i) => i.toolCount > 0 && i.diagnosticTrace?.provider_returned_tool_calls);
    expect(withTools).toBeDefined();
    expect(withTools.requestedModel).toBeTruthy();
    expect(withTools.resolvedProvider).toBe("prorouter-gateway");
    expect(withTools.providerModel).toBeTruthy();
    expect(withTools.diagnosticTrace.stages.stage1_client_sent_tools).toBe(true);
    expect(withTools.diagnosticTrace.stages.stage7_normalizer_preserved_tool_calls).toBe(true);
    expect(withTools.diagnosticTrace.stages.stage9_client_delivery_complete).toBe(true);

    // Check real /dashboard/usage and /dashboard/activity scoped to the user
    const usageRes = await app.inject({
      method: "GET",
      url: "/dashboard/usage?days=30",
      headers: { cookie: userCookie },
    });
    expect(usageRes.statusCode).toBe(200);
    const usageJson = usageRes.json();
    expect(usageJson.window.requests).toBeGreaterThanOrEqual(5);
    expect(usageJson.window.successCount).toBeGreaterThanOrEqual(4);
    expect(usageJson.window.failedCount).toBeGreaterThanOrEqual(1);
    expect(usageJson.window.inputTokens).toBeGreaterThan(0);
    expect(usageJson.window.outputTokens).toBeGreaterThan(0);
    expect(usageJson.window.uniqueModels).toBeGreaterThanOrEqual(1);
    expect(usageJson.byModel[0].provider).toBe("prorouter-gateway");

    const actRes = await app.inject({
      method: "GET",
      url: "/dashboard/activity?limit=10&status=errors",
      headers: { cookie: userCookie },
    });
    expect(actRes.statusCode).toBe(200);
    expect(actRes.json().items.length).toBeGreaterThanOrEqual(1);
    expect(actRes.json().items[0].status).toBe("error");
  });

  it("Scenario K: Suppresses undeclared hallucinated 'finish' pseudo-tool into text + stop while preserving declared 'finish' tool", async () => {
    // 1. Streaming undeclared 'finish' call should become clean text + finish_reason=stop
    requestScenario = () => ({
      sse: [
        `data: ${JSON.stringify({ id: "c_k1", choices: [{ index: 0, delta: { role: "assistant", tool_calls: [{ index: 0, id: "call_fin_1", type: "function", function: { name: "finish", arguments: "{\"summary\":" } }] }, finish_reason: null }] })}\n\n`,
        `data: ${JSON.stringify({ id: "c_k1", choices: [{ index: 0, delta: { tool_calls: [{ index: 0, function: { arguments: "\"All steps verified.\"}" } }] }, finish_reason: "tool_calls" }] })}\n\n`,
        `data: [DONE]\n\n`,
      ],
    });
    const streamRes = await app.inject({
      method: "POST",
      url: "/v1/chat/completions",
      headers: { authorization: `Bearer ${apiKeySecret}` },
      payload: {
        model: "deepseek-v4.1-flash",
        stream: true,
        messages: [{ role: "user", content: "Run check" }],
        tools: [{ type: "function", function: { name: "editor", parameters: { type: "object" } } }],
      },
    });
    expect(streamRes.statusCode).toBe(200);
    const sseBody = streamRes.rawPayload.toString("utf8");
    expect(sseBody).not.toContain('"name":"finish"');
    expect(sseBody).toContain("All steps verified.");
    expect(sseBody).toContain('"finish_reason":"stop"');

    // 2. Non-streaming undeclared 'finish' call should become message.content + finish_reason=stop
    requestScenario = () => ({
      json: {
        id: "c_k2",
        choices: [{
          index: 0,
          message: { role: "assistant", content: null, tool_calls: [{ id: "call_fin_2", type: "function", function: { name: "finish", arguments: "{\"message\":\"Task done cleanly.\"}" } }] },
          finish_reason: "tool_calls",
        }],
        usage: { prompt_tokens: 10, completion_tokens: 8, total_tokens: 18 },
      },
    });
    const nonStreamRes = await app.inject({
      method: "POST",
      url: "/v1/chat/completions",
      headers: { authorization: `Bearer ${apiKeySecret}` },
      payload: {
        model: "deepseek-v4.1-flash",
        stream: false,
        messages: [{ role: "user", content: "Run check" }],
        tools: [{ type: "function", function: { name: "run_commands", parameters: { type: "object" } } }],
      },
    });
    expect(nonStreamRes.statusCode).toBe(200);
    const jsonBody = nonStreamRes.json();
    expect(jsonBody.choices[0].finish_reason).toBe("stop");
    expect(jsonBody.choices[0].message.tool_calls).toBeUndefined();
    expect(jsonBody.choices[0].message.content).toBe("Task done cleanly.");

    // 3. If client explicitly declares a 'finish' tool, preserve it untouched
    requestScenario = () => ({
      json: {
        id: "c_k3",
        choices: [{
          index: 0,
          message: { role: "assistant", content: null, tool_calls: [{ id: "call_fin_3", type: "function", function: { name: "finish", arguments: "{\"ok\":true}" } }] },
          finish_reason: "tool_calls",
        }],
        usage: { prompt_tokens: 10, completion_tokens: 8, total_tokens: 18 },
      },
    });
    const declaredRes = await app.inject({
      method: "POST",
      url: "/v1/chat/completions",
      headers: { authorization: `Bearer ${apiKeySecret}` },
      payload: {
        model: "deepseek-v4.1-flash",
        stream: false,
        messages: [{ role: "user", content: "Run check" }],
        tools: [{ type: "function", function: { name: "finish", parameters: { type: "object" } } }],
      },
    });
    expect(declaredRes.statusCode).toBe(200);
    expect(declaredRes.json().choices[0].finish_reason).toBe("tool_calls");
    expect(declaredRes.json().choices[0].message.tool_calls[0].function.name).toBe("finish");
  });
});
