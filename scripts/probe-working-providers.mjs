#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const OVH_BASE = "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1";
const BLOCKRUN_BASE = "https://blockrun.ai/api/v1";
const AIHORDE_BASE = "https://oai.aihorde.net/v1";

const OVH_SKIP = new Set([
  "nvr-tts-it-it",
  "nvr-tts-es-es",
  "nvr-tts-en-us",
  "nvr-tts-de-de",
  "whisper-large-v3",
  "whisper-large-v3-turbo",
  "bge-m3",
  "Qwen3-Embedding-8B",
  "bge-multilingual-gemma2",
  "stable-diffusion-xl-base-v10",
  "Qwen3Guard-Gen-0.6B",
  "Qwen3Guard-Gen-8B",
]);

async function postChat(base, headers, body, timeoutMs = 20000) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), timeoutMs);
  const start = Date.now();
  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: c.signal,
    });
    const text = await res.text();
    clearTimeout(t);
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      // non-json
    }
    return { status: res.status, ms: Date.now() - start, json, raw: text.slice(0, 180) };
  } catch (e) {
    clearTimeout(t);
    return { status: 0, ms: Date.now() - start, json: null, raw: e instanceof Error ? e.message : String(e) };
  }
}

async function testStream(base, headers, model, timeoutMs = 15000) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), timeoutMs);
  const start = Date.now();
  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify({ model, messages: [{ role: "user", content: "Say OK" }], max_tokens: 24, stream: true }),
      signal: c.signal,
    });
    if (!res.ok || !res.body) {
      clearTimeout(t);
      return { ok: false, status: res.status, ttftMs: null };
    }
    const reader = res.body.getReader();
    let ttftMs = null;
    let chunks = 0;
    while (true) {
      const { done } = await reader.read();
      if (done) break;
      if (ttftMs === null) ttftMs = Date.now() - start;
      chunks++;
      if (chunks >= 4) {
        await reader.cancel().catch(() => {});
        break;
      }
    }
    clearTimeout(t);
    return { ok: chunks > 0, status: res.status, ttftMs };
  } catch {
    clearTimeout(t);
    return { ok: false, status: 0, ttftMs: null };
  }
}

async function probeModel(provider, base, headers, model, maxTokens = 32, timeoutMs = 20000) {
  const chat = await postChat(
    base,
    headers,
    { model, messages: [{ role: "user", content: "Reply with only: OK" }], max_tokens: maxTokens },
    timeoutMs,
  );
  let stream = { ok: false, ttftMs: null };
  let tools = false;
  let jsonMode = false;

  if (chat.status === 200) {
    stream = await testStream(base, headers, model, timeoutMs);
    const tRes = await postChat(
      base,
      headers,
      {
        model,
        messages: [{ role: "user", content: "Call get_weather for Paris." }],
        tools: [
          {
            type: "function",
            function: {
              name: "get_weather",
              description: "Get weather",
              parameters: { type: "object", properties: { city: { type: "string" } }, required: ["city"] },
            },
          },
        ],
        tool_choice: "auto",
        max_tokens: 64,
      },
      timeoutMs,
    );
    tools =
      tRes.status === 200 &&
      Array.isArray(tRes.json?.choices?.[0]?.message?.tool_calls) &&
      tRes.json.choices[0].message.tool_calls.length > 0;

    const jRes = await postChat(
      base,
      headers,
      {
        model,
        messages: [{ role: "user", content: 'Return JSON {"ok":true}' }],
        response_format: { type: "json_object" },
        max_tokens: 32,
      },
      timeoutMs,
    );
    jsonMode = jRes.status === 200;
  }

  return {
    provider,
    model,
    status: chat.status,
    latencyMs: chat.ms,
    stream: stream.ok,
    ttftMs: stream.ttftMs,
    tools,
    jsonMode,
    usage: chat.json?.usage ?? null,
    error: chat.status !== 200 ? chat.raw : null,
  };
}

async function main() {
  const report = { generatedAt: new Date().toISOString(), providers: {} };

  // 1. OVH Kepler
  const ovhModels = (await (await fetch(`${OVH_BASE}/models`)).json()).data
    .map((x) => x.id)
    .filter((id) => !OVH_SKIP.has(id));
  const ovhResults = [];
  for (const m of ovhModels) {
    const r = await probeModel("ovh", OVH_BASE, {}, m, 32, 20000);
    ovhResults.push(r);
    console.log(`[ovh] ${m}: status=${r.status} ms=${r.latencyMs} stream=${r.stream} tools=${r.tools} json=${r.jsonMode}`);
  }
  report.providers.ovh = { baseUrl: OVH_BASE, totalListed: ovhModels.length + OVH_SKIP.size, chatTested: ovhResults.length, verified: ovhResults.filter((r) => r.status === 200).length, models: ovhResults };

  // 2. BlockRun (billing_mode: free)
  const brAll = (await (await fetch(`${BLOCKRUN_BASE}/models`)).json()).data;
  const brFree = brAll.filter((x) => x.billing_mode === "free").map((x) => x.id);
  const brResults = [];
  for (const m of brFree) {
    const r = await probeModel("blockrun", BLOCKRUN_BASE, {}, m, 24, 20000);
    brResults.push(r);
    console.log(`[blockrun] ${m}: status=${r.status} ms=${r.latencyMs} stream=${r.stream} tools=${r.tools} json=${r.jsonMode}`);
  }
  report.providers.blockrun = { baseUrl: BLOCKRUN_BASE, totalListed: brAll.length, freeTested: brResults.length, verified: brResults.filter((r) => r.status === 200).length, models: brResults };

  // 3. AI Horde (top 4 active models)
  const ahAll = (await (await fetch(`${AIHORDE_BASE}/models`, { headers: { Authorization: "Bearer 0000000000" } })).json()).data;
  const ahSample = ahAll.slice(0, 4).map((x) => x.id);
  const ahResults = [];
  for (const m of ahSample) {
    const r = await probeModel("aihorde", AIHORDE_BASE, { Authorization: "Bearer 0000000000" }, m, 24, 30000);
    ahResults.push(r);
    console.log(`[aihorde] ${m}: status=${r.status} ms=${r.latencyMs} stream=${r.stream} tools=${r.tools} json=${r.jsonMode}`);
  }
  report.providers.aihorde = { baseUrl: AIHORDE_BASE, totalListed: ahAll.length, sampleTested: ahResults.length, verified: ahResults.filter((r) => r.status === 200).length, models: ahResults };

  fs.mkdirSync(path.resolve("reports"), { recursive: true });
  fs.writeFileSync(path.resolve("reports/provider-model-audit.json"), JSON.stringify(report, null, 2));
  console.log("Saved reports/provider-model-audit.json");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
