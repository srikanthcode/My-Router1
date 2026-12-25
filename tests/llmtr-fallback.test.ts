import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import {
  BEATAPI_DEFAULT_BASE_URL,
  BEATAPI_RAW_MODELS,
  LLMTR_DEFAULT_BASE_URL,
  LLMTR_RAW_MODELS,
  NOKEEP_DEFAULT_BASE_URL,
  NOKEEP_RAW_MODELS,
  ROUTEWAY_DEFAULT_BASE_URL,
  ROUTEWAY_RAW_MODELS,
  UNRESTRICTABLE_DEFAULT_BASE_URL,
  UNRESTRICTABLE_RAW_MODELS,
  VLMRUN_DEFAULT_BASE_URL,
  VLMRUN_RAW_MODELS,
  isUncensoredModelSlug,
  isUnlimited100PassEligibleSlug,
  resolveNokeepUncensoredFallback,
} from "@pro/shared";

const TEST_DB = ".data/llmtr-fallback-test-db";
process.env.DATABASE_DIR = TEST_DB;
process.env.DATABASE_URL = "";
process.env.AUTH_SECRET = "llmtr-fallback-secret-32-chars-min";
process.env.ENCRYPTION_KEY = "abcdef0123456789abcdef0123456789";

let llmtrServer: http.Server;
let llmtrBaseUrl = "";
const receivedBodies: Array<{ model: string; auth?: string }> = [];

describe("LLMTR 435-Model Catalog & Fallback Provider Integration", () => {
  beforeAll(async () => {
    fs.rmSync(path.resolve(TEST_DB), { recursive: true, force: true });

    llmtrServer = http.createServer(async (req, res) => {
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
          id: "chatcmpl-llmtr-mock",
          model: parsed.model,
          choices: [{ message: { role: "assistant", content: `LLMTR fallback ok (${parsed.model})` }, finish_reason: "stop" }],
          usage: { prompt_tokens: 10, completion_tokens: 8, total_tokens: 18 },
        }),
      );
    });

    await new Promise<void>((resolve) => {
      llmtrServer.listen(0, "127.0.0.1", () => {
        const addr = llmtrServer.address() as { port: number };
        llmtrBaseUrl = `http://127.0.0.1:${addr.port}/v1`;
        process.env.PROVIDER_LLMTR_BASE_URL = llmtrBaseUrl;
        process.env.PROVIDER_LLMTR_API_KEY = "llmtr_test_key_123";
        resolve();
      });
    });

    const database = await import("@pro/database");
    await database.runMigrations();
    await database.seedDatabase(false);
  }, 300_000);

  afterAll(async () => {
    llmtrServer?.close();
    const database = await import("@pro/database");
    await database.closeDb();
    fs.rmSync(path.resolve(TEST_DB), { recursive: true, force: true });
    delete process.env.PROVIDER_LLMTR_BASE_URL;
    delete process.env.PROVIDER_LLMTR_API_KEY;
  });

  it("loads all 435 LLMTR models and keeps ₹100 pass scoped away from LLMTR-only additions", () => {
    expect(LLMTR_DEFAULT_BASE_URL).toBe("https://llmtr.com/v1");
    expect(LLMTR_RAW_MODELS.length).toBe(435);
    expect(isUnlimited100PassEligibleSlug("deepseek-v4.1-flash")).toBe(true);
    expect(isUnlimited100PassEligibleSlug("deepseek-flash")).toBe(false);
    expect(isUnlimited100PassEligibleSlug("glm-5-turbo")).toBe(false);
  });

  it("seeds active llmtr provider, adds missing LLMTR models, and attaches fallback links to existing models", async () => {
    const database = await import("@pro/database");
    const { eq, and } = await import("drizzle-orm");
    const db = await database.getDb();

    const [llmtrProv] = await db.select().from(database.providers).where(eq(database.providers.slug, "llmtr"));
    expect(llmtrProv).toBeDefined();
    expect(llmtrProv!.status).toBe("active");

    // Existing ProRouter model (`gpt-6-luna`) receives `llmtr` as a fallback route behind primary
    const [lunaModel] = await db.select().from(database.models).where(eq(database.models.slug, "gpt-6-luna"));
    expect(lunaModel).toBeDefined();
    const [lunaLlmtrLink] = await db
      .select()
      .from(database.modelProviders)
      .where(and(eq(database.modelProviders.modelId, lunaModel!.id), eq(database.modelProviders.providerId, llmtrProv!.id)));
    expect(lunaLlmtrLink).toBeDefined();
    expect(lunaLlmtrLink!.providerModelId).toBe("openai/gpt-6-luna");
    expect(lunaLlmtrLink!.priority).toBeGreaterThanOrEqual(19);

    // Missing LLMTR models are seeded as active catalog entries
    const [flashModel] = await db.select().from(database.models).where(eq(database.models.slug, "deepseek-flash"));
    expect(flashModel).toBeDefined();
    expect(flashModel!.status).toBe("active");
  });

  it("falls back to llmtr when primary provider fails on an overlapping model", async () => {
    const pipeline = await import("../apps/api/src/lib/pipeline.js");
    const database = await import("@pro/database");
    const { eq } = await import("drizzle-orm");
    const db = await database.getDb();

    const [llmtrProv] = await db.select().from(database.providers).where(eq(database.providers.slug, "llmtr"));
    const [brokenProv] = await db.select().from(database.providers).where(eq(database.providers.slug, "cantrustai"));

    receivedBodies.length = 0;
    const result = await pipeline.executeChat(
      {
        modelSlug: "gpt-6-luna",
        primary: {
          providerId: brokenProv!.id,
          providerSlug: "cantrustai",
          upstreamModelId: "gpt-6-luna",
          priority: 1,
          timeoutMs: 1000,
        },
        fallbackChain: [
          {
            providerId: llmtrProv!.id,
            providerSlug: "llmtr",
            upstreamModelId: "openai/gpt-6-luna",
            priority: 19,
            timeoutMs: 5000,
          },
        ],
        reason: "test_fallback_to_llmtr",
      } as any,
      {
        model: "gpt-6-luna",
        messages: [{ role: "user", content: "hi" }],
        maxTokens: 32,
      },
    );

    expect(result.providerSlug).toBe("llmtr");
    expect(result.providerModelId).toBe("openai/gpt-6-luna");
    expect(result.content).toContain("LLMTR fallback ok (openai/gpt-6-luna)");
    expect(receivedBodies[0]?.model).toBe("openai/gpt-6-luna");
    expect(receivedBodies[0]?.auth).toBe("Bearer llmtr_test_key_123");
  });

  it("loads all 34 VLM Run models, attaches fallback links, seeds new VLM models, and routes via /v1/openai/chat/completions", async () => {
    expect(VLMRUN_DEFAULT_BASE_URL).toBe("https://gateway.vlm.run/v1/openai");
    expect(VLMRUN_RAW_MODELS.length).toBe(34);
    expect(isUnlimited100PassEligibleSlug("lightonocr-3-4b")).toBe(false);

    const database = await import("@pro/database");
    const { eq, and } = await import("drizzle-orm");
    const db = await database.getDb();

    const [vlmProv] = await db.select().from(database.providers).where(eq(database.providers.slug, "vlmrun"));
    expect(vlmProv).toBeDefined();
    expect(vlmProv!.status).toBe("active");

    const [qwen4Model] = await db.select().from(database.models).where(eq(database.models.slug, "qwen4-35b-a3b"));
    expect(qwen4Model).toBeDefined();
    const [qwen4VlmLink] = await db
      .select()
      .from(database.modelProviders)
      .where(and(eq(database.modelProviders.modelId, qwen4Model!.id), eq(database.modelProviders.providerId, vlmProv!.id)));
    expect(qwen4VlmLink).toBeDefined();
    expect(qwen4VlmLink!.providerModelId).toBe("qwen/qwen4-35b-a3b");

    const [ocrModel] = await db.select().from(database.models).where(eq(database.models.slug, "lightonocr-3-4b"));
    expect(ocrModel).toBeDefined();
    expect(ocrModel!.status).toBe("active");

    const pipeline = await import("../apps/api/src/lib/pipeline.js");
    const [brokenProv] = await db.select().from(database.providers).where(eq(database.providers.slug, "cantrustai"));
    const prevBase = process.env.PROVIDER_VLMRUN_BASE_URL;
    process.env.PROVIDER_VLMRUN_BASE_URL = llmtrBaseUrl;
    receivedBodies.length = 0;

    try {
      const res = await pipeline.executeChat(
        {
          modelSlug: "qwen4-35b-a3b",
          primary: {
            providerId: brokenProv!.id,
            providerSlug: "cantrustai",
            upstreamModelId: "qwen4-35b-a3b",
            priority: 1,
            timeoutMs: 1000,
          },
          fallbackChain: [
            {
              providerId: vlmProv!.id,
              providerSlug: "vlmrun",
              upstreamModelId: "qwen/qwen4-35b-a3b",
              priority: 21,
              timeoutMs: 5000,
            },
          ],
          reason: "test_fallback_to_vlmrun",
        } as any,
        {
          model: "qwen4-35b-a3b",
          messages: [{ role: "user", content: "hi" }],
          maxTokens: 32,
        },
      );
      expect(res.providerSlug).toBe("vlmrun");
      expect(res.providerModelId).toBe("qwen/qwen4-35b-a3b");
      expect(receivedBodies[0]?.model).toBe("qwen/qwen4-35b-a3b");
    } finally {
      if (prevBase === undefined) delete process.env.PROVIDER_VLMRUN_BASE_URL;
      else process.env.PROVIDER_VLMRUN_BASE_URL = prevBase;
    }
  });

  it("seeds BeatAPI 62-model catalog, keeps new additions excluded from the 100-INR pass, and falls back with Bearer auth", async () => {
    expect(BEATAPI_DEFAULT_BASE_URL).toBe("https://api.beatapi.io/v1");
    expect(BEATAPI_RAW_MODELS).toHaveLength(62);
    expect(isUnlimited100PassEligibleSlug("kimi-k3.2-flash")).toBe(false);

    const database = await import("@pro/database");
    const pipeline = await import("../apps/api/src/lib/pipeline.js");
    const { eq, and } = await import("drizzle-orm");
    const db = await database.getDb();

    const [beatapiProvider] = await db.select().from(database.providers).where(eq(database.providers.slug, "beatapi"));
    expect(beatapiProvider).toBeDefined();
    expect(beatapiProvider!.status).toBe("active");

    const [opusModel] = await db.select().from(database.models).where(eq(database.models.slug, "claude-opus-5.5"));
    expect(opusModel).toBeDefined();
    const [beatapiFallback] = await db
      .select()
      .from(database.modelProviders)
      .where(and(eq(database.modelProviders.modelId, opusModel!.id), eq(database.modelProviders.providerId, beatapiProvider!.id)));
    expect(beatapiFallback).toBeDefined();
    expect(beatapiFallback!.providerModelId).toBe("claude-opus-5-5");

    const [kimiFlash] = await db.select().from(database.models).where(eq(database.models.slug, "kimi-k3.2-flash"));
    expect(kimiFlash).toBeDefined();
    expect(kimiFlash!.status).toBe("active");

    const [brokenProv] = await db.select().from(database.providers).where(eq(database.providers.slug, "cantrustai"));

    const prevBase = process.env.PROVIDER_BEATAPI_BASE_URL;
    const prevKey = process.env.PROVIDER_BEATAPI_API_KEY;
    process.env.PROVIDER_BEATAPI_BASE_URL = llmtrBaseUrl;
    process.env.PROVIDER_BEATAPI_API_KEY = "beat_test_key_123";
    receivedBodies.length = 0;

    try {
      const res = await pipeline.executeChat(
        {
          modelSlug: "claude-opus-5.5",
          primary: {
            providerId: brokenProv!.id,
            providerSlug: "cantrustai",
            upstreamModelId: "claude-opus-5.5",
            priority: 1,
            timeoutMs: 1000,
          },
          fallbackChain: [
            {
              providerId: beatapiProvider!.id,
              providerSlug: "beatapi",
              upstreamModelId: "claude-opus-5-5",
              priority: 75,
              timeoutMs: 5000,
            },
          ],
          reason: "test_fallback_to_beatapi",
        } as any,
        {
          model: "claude-opus-5.5",
          messages: [{ role: "user", content: "ping beatapi fallback" }],
          maxTokens: 32,
        },
      );

      expect(res.providerSlug).toBe("beatapi");
      expect(res.providerModelId).toBe("claude-opus-5-5");
      expect(receivedBodies[0]?.model).toBe("claude-opus-5-5");
      expect(receivedBodies[0]?.auth).toBe("Bearer beat_test_key_123");
    } finally {
      if (prevBase === undefined) delete process.env.PROVIDER_BEATAPI_BASE_URL;
      else process.env.PROVIDER_BEATAPI_BASE_URL = prevBase;
      if (prevKey === undefined) delete process.env.PROVIDER_BEATAPI_API_KEY;
      else process.env.PROVIDER_BEATAPI_API_KEY = prevKey;
    }
  });

  it("seeds Routeway AI 192-model catalog, excludes new additions from the 100-INR pass, and falls back with Bearer auth", async () => {
    expect(ROUTEWAY_DEFAULT_BASE_URL).toBe("https://api.routeway.ai/v1");
    expect(ROUTEWAY_RAW_MODELS).toHaveLength(192);
    expect(isUnlimited100PassEligibleSlug("sarvam-105b")).toBe(false);

    const database = await import("@pro/database");
    const pipeline = await import("../apps/api/src/lib/pipeline.js");
    const { eq, and } = await import("drizzle-orm");
    const db = await database.getDb();

    const [routewayProvider] = await db.select().from(database.providers).where(eq(database.providers.slug, "routeway"));
    expect(routewayProvider).toBeDefined();
    expect(routewayProvider!.status).toBe("active");

    const [minimaxM4] = await db.select().from(database.models).where(eq(database.models.slug, "minimax-m4"));
    expect(minimaxM4).toBeDefined();
    const [routewayFallback] = await db
      .select()
      .from(database.modelProviders)
      .where(and(eq(database.modelProviders.modelId, minimaxM4!.id), eq(database.modelProviders.providerId, routewayProvider!.id)));
    expect(routewayFallback).toBeDefined();
    expect(routewayFallback!.providerModelId).toBe("minimax-m4");

    const [sarvam105b] = await db.select().from(database.models).where(eq(database.models.slug, "sarvam-105b"));
    expect(sarvam105b).toBeDefined();
    expect(sarvam105b!.status).toBe("active");

    const [brokenProv] = await db.select().from(database.providers).where(eq(database.providers.slug, "cantrustai"));

    const prevBase = process.env.PROVIDER_ROUTEWAY_BASE_URL;
    const prevKey = process.env.PROVIDER_ROUTEWAY_API_KEY;
    process.env.PROVIDER_ROUTEWAY_BASE_URL = llmtrBaseUrl;
    process.env.PROVIDER_ROUTEWAY_API_KEY = "rw_test_key_456";
    receivedBodies.length = 0;

    try {
      const res = await pipeline.executeChat(
        {
          modelSlug: "minimax-m4",
          primary: {
            providerId: brokenProv!.id,
            providerSlug: "cantrustai",
            upstreamModelId: "minimax-m4",
            priority: 1,
            timeoutMs: 1000,
          },
          fallbackChain: [
            {
              providerId: routewayProvider!.id,
              providerSlug: "routeway",
              upstreamModelId: "minimax-m4",
              priority: 75,
              timeoutMs: 5000,
            },
          ],
          reason: "test_fallback_to_routeway",
        } as any,
        {
          model: "minimax-m4",
          messages: [{ role: "user", content: "ping routeway fallback" }],
          maxTokens: 32,
        },
      );

      expect(res.providerSlug).toBe("routeway");
      expect(res.providerModelId).toBe("minimax-m4");
      expect(receivedBodies[0]?.model).toBe("minimax-m4");
      expect(receivedBodies[0]?.auth).toBe("Bearer rw_test_key_456");
    } finally {
      if (prevBase === undefined) delete process.env.PROVIDER_ROUTEWAY_BASE_URL;
      else process.env.PROVIDER_ROUTEWAY_BASE_URL = prevBase;
      if (prevKey === undefined) delete process.env.PROVIDER_ROUTEWAY_API_KEY;
      else process.env.PROVIDER_ROUTEWAY_API_KEY = prevKey;
    }
  });

  it("seeds Unrestrictable 524-model uncensored & frontier catalog, excludes new additions from the 100-INR pass, and falls back with Bearer auth", async () => {
    expect(UNRESTRICTABLE_DEFAULT_BASE_URL).toBe("https://api.unrestrictable.ai/v1");
    expect(UNRESTRICTABLE_RAW_MODELS).toHaveLength(524);
    expect(isUnlimited100PassEligibleSlug("claude-opus-5.5-uncensored")).toBe(false);

    const database = await import("@pro/database");
    const pipeline = await import("../apps/api/src/lib/pipeline.js");
    const { eq, and } = await import("drizzle-orm");
    const db = await database.getDb();

    const [urProvider] = await db.select().from(database.providers).where(eq(database.providers.slug, "unrestrictable"));
    expect(urProvider).toBeDefined();
    expect(urProvider!.status).toBe("active");

    const [deepseekFlash] = await db.select().from(database.models).where(eq(database.models.slug, "deepseek-v4.1-flash"));
    expect(deepseekFlash).toBeDefined();
    const [urFallback] = await db
      .select()
      .from(database.modelProviders)
      .where(and(eq(database.modelProviders.modelId, deepseekFlash!.id), eq(database.modelProviders.providerId, urProvider!.id)));
    expect(urFallback).toBeDefined();

    const [uncensoredOpus] = await db.select().from(database.models).where(eq(database.models.slug, "claude-opus-5.5-uncensored"));
    expect(uncensoredOpus).toBeDefined();
    expect(uncensoredOpus!.status).toBe("active");

    const [brokenProv] = await db.select().from(database.providers).where(eq(database.providers.slug, "cantrustai"));

    const prevBase = process.env.PROVIDER_UNRESTRICTABLE_BASE_URL;
    const prevKey = process.env.PROVIDER_UNRESTRICTABLE_API_KEY;
    process.env.PROVIDER_UNRESTRICTABLE_BASE_URL = llmtrBaseUrl;
    process.env.PROVIDER_UNRESTRICTABLE_API_KEY = "ur_test_key_789";
    receivedBodies.length = 0;

    try {
      const res = await pipeline.executeChat(
        {
          modelSlug: "claude-opus-5.5-uncensored",
          primary: {
            providerId: brokenProv!.id,
            providerSlug: "cantrustai",
            upstreamModelId: "claude-opus-5.5-uncensored",
            priority: 1,
            timeoutMs: 1000,
          },
          fallbackChain: [
            {
              providerId: urProvider!.id,
              providerSlug: "unrestrictable",
              upstreamModelId: "claude-opus-5.5-uncensored",
              priority: 75,
              timeoutMs: 5000,
            },
          ],
          reason: "test_fallback_to_unrestrictable",
        } as any,
        {
          model: "claude-opus-5.5-uncensored",
          messages: [{ role: "user", content: "ping unrestrictable fallback" }],
          maxTokens: 32,
        },
      );

      expect(res.providerSlug).toBe("unrestrictable");
      expect(res.providerModelId).toBe("claude-opus-5.5-uncensored");
      expect(receivedBodies[0]?.model).toBe("claude-opus-5.5-uncensored");
      expect(receivedBodies[0]?.auth).toBe("Bearer ur_test_key_789");
    } finally {
      if (prevBase === undefined) delete process.env.PROVIDER_UNRESTRICTABLE_BASE_URL;
      else process.env.PROVIDER_UNRESTRICTABLE_BASE_URL = prevBase;
      if (prevKey === undefined) delete process.env.PROVIDER_UNRESTRICTABLE_API_KEY;
      else process.env.PROVIDER_UNRESTRICTABLE_API_KEY = prevKey;
    }
  });

  it("seeds NoKeep 10-model uncensored pool, restricts fallback strictly to uncensored models, and blocks nokeep on normal models", async () => {
    expect(NOKEEP_DEFAULT_BASE_URL).toBe("https://nokeep.ai/v1");
    expect(NOKEEP_RAW_MODELS).toHaveLength(10);
    expect(isUnlimited100PassEligibleSlug("glistening-gem-31b-v2.2")).toBe(false);
    expect(resolveNokeepUncensoredFallback("deepseek-v4.1-flash")).toBeNull();
    expect(resolveNokeepUncensoredFallback("claude-sonnet-5.5")).toBeNull();
    expect(resolveNokeepUncensoredFallback("glm-5.3-flash-uncensored")).toBe("glm-5.3-flash-uncensored");
    expect(isUncensoredModelSlug("deepseek-v4.1-flash")).toBe(false);
    expect(isUncensoredModelSlug("glm-5.3-flash-uncensored")).toBe(true);

    const database = await import("@pro/database");
    const pipeline = await import("../apps/api/src/lib/pipeline.js");
    const { eq, and } = await import("drizzle-orm");
    const db = await database.getDb();

    const [nkProvider] = await db.select().from(database.providers).where(eq(database.providers.slug, "nokeep"));
    expect(nkProvider).toBeDefined();
    expect(nkProvider!.status).toBe("active");

    // Normal models must NOT have a nokeep fallback link
    const [normalModel] = await db.select().from(database.models).where(eq(database.models.slug, "deepseek-v4.1-flash"));
    const [normalNkLink] = await db
      .select()
      .from(database.modelProviders)
      .where(and(eq(database.modelProviders.modelId, normalModel!.id), eq(database.modelProviders.providerId, nkProvider!.id)));
    expect(normalNkLink).toBeUndefined();

    // Uncensored models DO receive nokeep fallback link and new NoKeep models are seeded active
    const [glisteningGem] = await db.select().from(database.models).where(eq(database.models.slug, "glistening-gem-31b-v2.2"));
    expect(glisteningGem?.status).toBe("active");
    const [glmUncensored] = await db.select().from(database.models).where(eq(database.models.slug, "glm-5.3-flash-uncensored"));
    const [glmNkLink] = await db
      .select()
      .from(database.modelProviders)
      .where(and(eq(database.modelProviders.modelId, glmUncensored!.id), eq(database.modelProviders.providerId, nkProvider!.id)));
    expect(glmNkLink?.providerModelId).toBe("glm-5.3-flash-uncensored");

    const [brokenProv] = await db.select().from(database.providers).where(eq(database.providers.slug, "cantrustai"));
    const prevBase = process.env.PROVIDER_NOKEEP_BASE_URL;
    process.env.PROVIDER_NOKEEP_BASE_URL = llmtrBaseUrl;
    const prevKey = process.env.PROVIDER_NOKEEP_API_KEY;
    process.env.PROVIDER_NOKEEP_API_KEY = "sk-nokeep-test-999";
    receivedBodies.length = 0;

    try {
      // Uncensored model routes to nokeep fallback
      const res = await pipeline.executeChat(
        {
          modelSlug: "glm-5.3-flash-uncensored",
          primary: {
            providerId: brokenProv!.id,
            providerSlug: "cantrustai",
            upstreamModelId: "glm-5.3-flash-uncensored",
            priority: 1,
            timeoutMs: 1000,
          },
          fallbackChain: [
            {
              providerId: nkProvider!.id,
              providerSlug: "nokeep",
              upstreamModelId: "glm-5.3-flash-uncensored",
              priority: 75,
              timeoutMs: 5000,
            },
          ],
          reason: "test_fallback_to_nokeep_uncensored",
        } as any,
        {
          model: "glm-5.3-flash-uncensored",
          messages: [{ role: "user", content: "ping nokeep" }],
          maxTokens: 32,
        },
      );
      expect(res.providerSlug).toBe("nokeep");
      expect(res.providerModelId).toBe("glm-5.3-flash-uncensored");
      expect(receivedBodies[0]?.auth).toBe("Bearer sk-nokeep-test-999");

      // Normal model must skip nokeep even if passed in a manual fallbackChain
      await expect(
        pipeline.executeChat(
          {
            modelSlug: "deepseek-v4.1-flash",
            primary: {
              providerId: nkProvider!.id,
              providerSlug: "nokeep",
              upstreamModelId: "deepseek-v4.1-flash-1214-uncensored",
              priority: 75,
              timeoutMs: 5000,
            },
            fallbackChain: [],
            reason: "test_block_nokeep_on_normal_model",
          } as any,
          {
            model: "deepseek-v4.1-flash",
            messages: [{ role: "user", content: "should not hit nokeep" }],
            maxTokens: 32,
          },
        ),
      ).rejects.toThrow();
    } finally {
      if (prevBase === undefined) delete process.env.PROVIDER_NOKEEP_BASE_URL;
      else process.env.PROVIDER_NOKEEP_BASE_URL = prevBase;
      if (prevKey === undefined) delete process.env.PROVIDER_NOKEEP_API_KEY;
      else process.env.PROVIDER_NOKEEP_API_KEY = prevKey;
    }
  });
});
