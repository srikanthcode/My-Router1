import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import {
  GREXLABS_DEFAULT_BASE_URL,
  KEYLESS_LLM_DEFAULT_BASE_URL,
  resolveGrexlabsFallbackModels,
  resolveGrexlabsPrimaryModel,
  resolveKeylessLlmFallbackModels,
} from "@pro/shared";

const TEST_DB = ".data/grexlabs-fallback-test-db";
process.env.DATABASE_DIR = TEST_DB;
process.env.DATABASE_URL = "";
process.env.AUTH_SECRET = "grexlabs-fallback-secret-32-chars-min";
process.env.ENCRYPTION_KEY = "abcdef0123456789abcdef0123456789";

let grexServer: http.Server;
let grexBaseUrl = "";
const receivedBodies: Array<{ model: string; auth?: string }> = [];

describe("GrexLabs Keyless Free-Pool Fallback Integration", () => {
  beforeAll(async () => {
    fs.rmSync(path.resolve(TEST_DB), { recursive: true, force: true });

    grexServer = http.createServer(async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
      receivedBodies.push({
        model: String(parsed.model || ""),
        auth: typeof req.headers.authorization === "string" ? req.headers.authorization : undefined,
      });
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          id: "chatcmpl-grexlabs-mock",
          model: parsed.model,
          choices: [{ message: { role: "assistant", content: `GrexLabs fallback ok (${parsed.model})` }, finish_reason: "stop" }],
          usage: { prompt_tokens: 12, completion_tokens: 8, total_tokens: 20 },
        }),
      );
    });

    await new Promise<void>((resolve) => {
      grexServer.listen(0, "127.0.0.1", () => {
        const addr = grexServer.address() as { port: number };
        grexBaseUrl = `http://127.0.0.1:${addr.port}/v1`;
        process.env.PROVIDER_GREXLABS_BASE_URL = grexBaseUrl;
        delete process.env.PROVIDER_GREXLABS_API_KEY;
        resolve();
      });
    });

    const database = await import("@pro/database");
    await database.runMigrations();
    await database.seedDatabase(false);
  }, 120_000);

  afterAll(async () => {
    grexServer?.close();
    const database = await import("@pro/database");
    await database.closeDb();
    fs.rmSync(path.resolve(TEST_DB), { recursive: true, force: true });
    delete process.env.PROVIDER_GREXLABS_BASE_URL;
  });

  it("maps ProRouter model slugs to matched GrexLabs :free fallback models ending in auto:free", () => {
    expect(GREXLABS_DEFAULT_BASE_URL).toBe("https://www.grexlabs.in/api/v1");
    expect(resolveGrexlabsFallbackModels("deepseek-v4.1-flash")).toEqual([
      "deepseek/deepseek-v4:free",
      "deepseek/deepseek-r2:free",
      "auto:free",
    ]);
    expect(resolveGrexlabsFallbackModels("kimi-k3.1-pro")).toEqual([
      "moonshotai/kimi-k4:free",
      "auto:free",
      "zhipu/glm-5.3:free",
    ]);
    expect(resolveGrexlabsFallbackModels("glm-5.3-flash")).toEqual([
      "zhipu/glm-5.3:free",
      "auto:free",
      "moonshotai/kimi-k4:free",
    ]);
    expect(resolveGrexlabsFallbackModels("gemma-4-31b-it")).toEqual([
      "google/gemma-4-31b-it:free",
      "google/gemma-4-26b-a4b-it:free",
      "auto:free",
    ]);
    expect(resolveGrexlabsPrimaryModel("gpt-6.2-sol")).toBe("auto:free");
    expect(resolveGrexlabsFallbackModels("gpt-6.2-sol", { requiresTools: true })[0]).toBe("zhipu/glm-5.3:free");
    expect(KEYLESS_LLM_DEFAULT_BASE_URL).toBe("https://keyless-llm.nafimods.workers.dev/v1");
    expect(resolveKeylessLlmFallbackModels("deepseek-v4.1-flash")).toEqual([
      "deepai-deepseek",
      "kilo/kilo-auto/free",
      "or-free",
    ]);
    expect(resolveKeylessLlmFallbackModels("nemotron-3.5-lightning")).toEqual([
      "nemotron-lightning",
      "nemotron-ultra",
      "kilo/kilo-auto/free",
    ]);
  });

  it("executes keyless-llm Worker fallback cleanly without an API key when primary fails", async () => {
    const pipeline = await import("../apps/api/src/lib/pipeline.js");
    const database = await import("@pro/database");
    const { eq } = await import("drizzle-orm");
    const db = await database.getDb();

    const [klProv] = await db.select().from(database.providers).where(eq(database.providers.slug, "keyless-llm"));
    const [brokenProv] = await db.select().from(database.providers).where(eq(database.providers.slug, "cantrustai"));
    expect(klProv).toBeDefined();
    expect(klProv!.status).toBe("active");

    const prevBase = process.env.PROVIDER_KEYLESS_LLM_BASE_URL;
    process.env.PROVIDER_KEYLESS_LLM_BASE_URL = grexBaseUrl;
    receivedBodies.length = 0;
    try {
      const result = await pipeline.executeChat(
        {
          modelSlug: "deepseek-v4.1-flash",
          primary: {
            providerId: brokenProv!.id,
            providerSlug: "cantrustai",
            upstreamModelId: "deepseek/deepseek-v4.1-flash",
            priority: 1,
            timeoutMs: 1000,
          },
          fallbackChain: [
            {
              providerId: klProv!.id,
              providerSlug: "keyless-llm",
              upstreamModelId: "deepai-deepseek",
              priority: 23,
              timeoutMs: 5000,
            },
          ],
          reason: "test_fallback_to_keyless_llm",
        } as any,
        {
          model: "deepseek/deepseek-v4.1-flash",
          messages: [{ role: "user", content: "hi" }],
          maxTokens: 32,
        },
      );
      expect(result.providerSlug).toBe("keyless-llm");
      expect(result.providerModelId).toBe("deepai-deepseek");
      expect(receivedBodies[0]?.model).toBe("deepai-deepseek");
      expect(receivedBodies[0]?.auth).toBeUndefined();
    } finally {
      if (prevBase === undefined) delete process.env.PROVIDER_KEYLESS_LLM_BASE_URL;
      else process.env.PROVIDER_KEYLESS_LLM_BASE_URL = prevBase;
    }
  });

  it("seeds active grexlabs provider and attaches keyless fallback routes behind primary providers", async () => {
    const database = await import("@pro/database");
    const { eq, and } = await import("drizzle-orm");
    const db = await database.getDb();

    const [grexProv] = await db.select().from(database.providers).where(eq(database.providers.slug, "grexlabs"));
    expect(grexProv).toBeDefined();
    expect(grexProv!.status).toBe("active");

    const [dsModel] = await db.select().from(database.models).where(eq(database.models.slug, "deepseek-v4.1-flash"));
    expect(dsModel).toBeDefined();
    const [dsGrexLink] = await db
      .select()
      .from(database.modelProviders)
      .where(and(eq(database.modelProviders.modelId, dsModel!.id), eq(database.modelProviders.providerId, grexProv!.id)));
    expect(dsGrexLink).toBeDefined();
    expect(dsGrexLink!.providerModelId).toBe("deepseek/deepseek-v4:free");
    expect(dsGrexLink!.priority).toBeGreaterThanOrEqual(20);
  });

  it("executes keyless GrexLabs fallback transparently when primary providers fail", async () => {
    const pipeline = await import("../apps/api/src/lib/pipeline.js");
    const database = await import("@pro/database");
    const { eq } = await import("drizzle-orm");
    const db = await database.getDb();

    const [grexProv] = await db.select().from(database.providers).where(eq(database.providers.slug, "grexlabs"));
    const [brokenProv] = await db.select().from(database.providers).where(eq(database.providers.slug, "cantrustai"));

    receivedBodies.length = 0;
    const result = await pipeline.executeChat(
      {
        modelSlug: "glm-5.3-flash",
        primary: {
          providerId: brokenProv!.id,
          providerSlug: "cantrustai",
          upstreamModelId: "z-ai/glm-5.3-flash",
          priority: 1,
          timeoutMs: 1000,
        },
        fallbackChain: [
          {
            providerId: grexProv!.id,
            providerSlug: "grexlabs",
            upstreamModelId: "zhipu/glm-5.3:free",
            priority: 22,
            timeoutMs: 5000,
          },
        ],
        reason: "test_fallback_to_grexlabs",
      } as any,
      {
        model: "z-ai/glm-5.3-flash",
        messages: [{ role: "user", content: "hi" }],
        maxTokens: 32,
      },
    );

    expect(result.providerSlug).toBe("grexlabs");
    expect(result.providerModelId).toBe("zhipu/glm-5.3:free");
    expect(result.content).toContain("GrexLabs fallback ok (zhipu/glm-5.3:free)");
    expect(receivedBodies[0]?.model).toBe("zhipu/glm-5.3:free");
    expect(receivedBodies[0]?.auth).toBeUndefined();
  });
});
