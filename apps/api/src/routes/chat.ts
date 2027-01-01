import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { and, desc, eq, gt, sql } from "drizzle-orm";
import { apiKeys, getDb, modelProviders, models, plans, promotionalActivations, providers, requestAttempts, requests, subscriptions } from "@pro/database";
import { ApiError, env, type ChatMessage, type Usage, type UsageSource, sanitizeModelOutput } from "@pro/shared";
import { estimateTokens, isChannelTokenToolCall, cleanSpecialTokens, cleanToolArgumentArtifacts } from "@pro/providers";
import { routeRequest, ModelProfileRegistry, ModelBehaviorEngine, CodingIntentDetector, isAgentOrStructuredRequest } from "@pro/routing";
import { getActiveAstra } from "../lib/auth.js";
import { authenticateRequest, enforceRateLimits } from "../lib/request-auth.js";
import { getActiveSubscriptionState } from "../lib/subscription.js";
import { countMessageTokens, releaseGatewayReservations, reserveGatewayBilling, settleGatewayBilling } from "../lib/gateway-billing.js";
import { convertResponsesPayloadToChat, ChatSseToResponsesTranslator, buildNonStreamingResponseObject } from "../lib/responses-translator.js";
import { acquireSlot, probeQueue, releaseSlot, type QueueStatus } from "../lib/queue.js";
import { eventHub } from "../lib/events.js";
import { extractHints, executeChat, hydrateCandidates, loadModelContext, resolveAutoModel, resolveModelInput, streamChat } from "../lib/pipeline.js";
import { getFlag } from "../lib/settings.js";
import { getUsdToInrRate, resolveEffectivePricing } from "../lib/pricing.js";
import { getModelDetail, listModels } from "../lib/catalog.js";
import { buildRequestDiagnosticTrace } from "../lib/diagnostics.js";
import { extractDeclaredToolNames, extractTextFromSuppressedToolArgs, filterNonStreamingToolCalls, isUndeclaredPseudoTool } from "../lib/tool-guard.js";
import { getOrchestratorRuntimeStats, orchestrateBeforeExecution, validateExecutionOutput, type OrchestrationMode } from "../lib/qwen-orchestrator.js";
import { randomBytes } from "node:crypto";

const bodySchema = z.looseObject({
  model: z.string().min(1),
  messages: z.array(z.looseObject({ role: z.string() })).min(1).max(500),
  stream: z.boolean().optional(),
  stream_options: z.unknown().optional(),
  temperature: z.number().min(0).max(2).optional(),
  top_p: z.number().min(0).max(1).optional(),
  max_tokens: z.number().int().positive().optional(),
  max_completion_tokens: z.number().int().positive().optional(),
  stop: z.union([z.string(), z.array(z.string())]).optional(),
  tools: z.array(z.unknown()).optional(),
  tool_choice: z.unknown().optional(),
  functions: z.array(z.unknown()).optional(),
  function_call: z.unknown().optional(),
  parallel_tool_calls: z.boolean().optional(),
  response_format: z.unknown().optional(),
  seed: z.number().optional(),
  user: z.string().optional(),
  frequency_penalty: z.number().optional(),
  presence_penalty: z.number().optional(),
  logit_bias: z.unknown().optional(),
  logprobs: z.boolean().optional(),
  top_logprobs: z.number().int().optional(),
  n: z.number().int().positive().optional(),
});

interface PlanInfo {
  slug: string;
  name: string;
  freeRpm: number;
  freeRph: number;
  freeRpd: number;
  concurrency: number;
  queuePriority: number;
}

function newRequestId(): string {
  return `req_${randomBytes(12).toString("hex")}`;
}

export async function chatRoutes(app: FastifyInstance) {
  // ── Central Backend Orchestrator Status (secret-free) ────────────────
  app.get("/v1/orchestration/status", async (_request, reply) => {
    reply.header("Access-Control-Allow-Origin", "*");
    return reply.send(getOrchestratorRuntimeStats());
  });

  // ── OpenAI-compatible model discovery ───────────────────────────────
  // Do not return a hard-coded five-model list here: coding clients call this
  // endpoint to populate their model selector. Returning an incomplete list
  // made configured models appear unavailable, while the old detail endpoint
  // Expose ProRouter-branded IDs in /v1/models so coding agents see the exact IDs shown on the UI.
  // Legacy slugs remain accepted via MODEL_ALIASES in pipeline.ts.
  const PUBLIC_V1_MODEL_IDS: Record<string, string> = {
    "deepseek-v4.1-flash-1214-batch-free": "prorouter/deepseek-v4.1-flash-1214-batch:free",
    "deepseek-v4.1-flash-1214-flex-free": "prorouter/deepseek-v4.1-flash-1214-flex:free",
    "muse-ember-1.1-free": "prorouter/muse-ember-1.1:free",
  };

  // misleadingly returned Pro Router Nova for every unknown model ID.
  app.get("/v1/models", async (_request, reply) => {
    const catalog = await listModels({ limit: 1000, sort: "popularity" });
    const data = catalog.items.map((model) => {
      const caps = model.capabilities;
      const toolCalling = Boolean(caps?.toolCalls);
      const publicId = PUBLIC_V1_MODEL_IDS[model.slug] ?? model.slug;
      const isBranded = Boolean(PUBLIC_V1_MODEL_IDS[model.slug]);
      const supportedParams = [
        ...(toolCalling ? ["tools", "tool_choice", "parallel_tool_calls"] : []),
        "temperature",
        "top_p",
        "max_tokens",
        "max_completion_tokens",
        "stream",
        "response_format",
      ];
      return {
        id: publicId,
        object: "model" as const,
        created: Math.floor(new Date(model.createdAt).getTime() / 1000) || Math.floor(Date.now() / 1000),
        owned_by: isBranded ? "prorouter" : (model.providerSlug || "prorouter"),
        name: model.name,
        context_window: model.contextWindow || 128000,
        context_length: model.contextWindow || 128000,
        max_output_tokens: model.maxOutputTokens || 16384,
        max_completion_tokens: model.maxOutputTokens || 16384,
        supported_parameters: supportedParams,
        capabilities: {
          tool_calls: toolCalling,
          function_calling: toolCalling,
          streaming: Boolean(caps?.streaming ?? true),
          reasoning: Boolean(caps?.reasoning),
          vision: Boolean(caps?.vision),
          structured_outputs: Boolean(caps?.structuredOutputs),
        },
      };
    });
    // Pin the 3 flagship ProRouter-branded unlimited models to the top for coding agents.
    data.sort((a, b) => {
      const aPin = a.id.startsWith("prorouter/") ? 0 : 1;
      const bPin = b.id.startsWith("prorouter/") ? 0 : 1;
      return aPin - bPin;
    });
    reply.header("Access-Control-Allow-Origin", "*");
    return reply.send({ object: "list", data });
  });

  app.get("/v1/models/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    let detail = await getModelDetail(id);
    let resolvedSlug = id;
    if (!detail) {
      const resolved = await resolveModelInput(id);
      resolvedSlug = resolved.slug;
      detail = await getModelDetail(resolved.slug);
    }
    if (!detail) {
      const profile = ModelProfileRegistry.get(id) || ModelProfileRegistry.get(resolvedSlug);
      if (profile) {
        const toolCalling = profile.capabilities.tool_calling === "supported";
        reply.header("Access-Control-Allow-Origin", "*");
        return reply.send({
          id: profile.id,
          object: "model",
          created: Math.floor(Date.now() / 1000),
          owned_by: profile.provider || "prorouter",
          name: profile.name,
          context_window: profile.contextWindow,
          context_length: profile.contextWindow,
          max_output_tokens: profile.maxOutputTokens,
          max_completion_tokens: profile.maxOutputTokens,
          supported_parameters: [
            ...(toolCalling ? ["tools", "tool_choice", "parallel_tool_calls"] : []),
            "temperature",
            "top_p",
            "max_tokens",
            "max_completion_tokens",
            "stream",
            "response_format",
          ],
          capabilities: {
            streaming: profile.capabilities.streaming === "supported",
            tool_calls: toolCalling,
            function_calling: toolCalling,
            vision: profile.capabilities.vision === "supported",
            reasoning: profile.capabilities.reasoning === "supported",
            structured_outputs: profile.capabilities.json_structured === "supported",
            json_mode: true,
          },
        });
      }
      return reply.code(404).send({
        error: { message: `The model '${id}' does not exist or is not configured.`, type: "invalid_request_error", code: "model_not_found" },
      });
    }
    const model = detail.model;
    const caps = model.capabilities;
    const toolCalling = Boolean(caps?.toolCalls);
    reply.header("Access-Control-Allow-Origin", "*");
    return reply.send({
      id: model.slug,
      object: "model",
      created: Math.floor(new Date(model.createdAt).getTime() / 1000) || Math.floor(Date.now() / 1000),
      owned_by: model.providerSlug || "prorouter",
      name: model.name,
      context_window: model.contextWindow,
      context_length: model.contextWindow,
      max_output_tokens: model.maxOutputTokens,
      max_completion_tokens: model.maxOutputTokens,
      supported_parameters: [
        ...(toolCalling ? ["tools", "tool_choice", "parallel_tool_calls"] : []),
        "temperature",
        "top_p",
        "max_tokens",
        "max_completion_tokens",
        "stream",
        "response_format",
      ],
      capabilities: {
        tool_calls: toolCalling,
        function_calling: toolCalling,
        streaming: Boolean(caps?.streaming ?? true),
        reasoning: Boolean(caps?.reasoning),
        vision: Boolean(caps?.vision),
        structured_outputs: Boolean(caps?.structuredOutputs),
      },
    });
  });

  // ── Chat completions (§13) ──────────────────────────────────────────
  const handleChatCompletions = async (request: FastifyRequest, reply: FastifyReply) => {
    const requestId = (request as { requestId?: string }).requestId || newRequestId();
    reply.header("x-request-id", requestId);
    const startedAt = Date.now();

    const auth = await authenticateRequest(request);
    enforceRateLimits(request, auth);

    const body = bodySchema.parse(request.body);
    const messages = body.messages as unknown as ChatMessage[];

    const effectiveTools = body.tools || (body.functions ? (body.functions as any[]).map((f: any) => ({
      type: "function",
      function: f,
    })) : undefined);
    const effectiveToolChoice = body.tool_choice || (body.function_call ? (
      typeof body.function_call === "string" ? body.function_call : { type: "function", function: body.function_call }
    ) : undefined);
    const requiresTools = Boolean(effectiveTools && effectiveTools.length > 0);
    const declaredToolNames = extractDeclaredToolNames(effectiveTools as unknown[] | undefined);

    // Resolve model (direct, provider-forced, or uno/auto)
    const resolved = await resolveModelInput(body.model);
    let slug = resolved.slug;
    if (resolved.auto) {
      const hints = extractHints(messages);
      hints.preferFree = true;
      if (requiresTools) {
        hints.wantsCoding = true;
      }
      const autoSlug = await resolveAutoModel(hints);
      if (!autoSlug) throw new ApiError("provider_unavailable", "No models are currently available for auto routing.");
      slug = autoSlug;
    }
    const ctx = await loadModelContext(slug);
    if (!ctx) throw new ApiError("model_not_found", `Model '${body.model}' not found.`);
    if (ctx.model.status === "coming_soon") throw new ApiError("provider_unavailable", `'${ctx.model.name}' is coming soon and not yet available.`);
    if (ctx.model.status !== "active") throw new ApiError("model_not_found", `Model '${slug}' is not available.`);

    // Pricing status lifecycle: models with pricing_pending block customer usage
    const pricingStatus = ctx.pricingStatus || "approved";
    if (pricingStatus === "pricing_pending") {
      if (auth.user.role !== "admin") {
        throw new ApiError(
          "pricing_pending",
          `Pricing pending administrative review for model '${ctx.model.name}'. Customer usage is locked until admin approval.`
        );
      }
    }

    const effectivePricing = resolveEffectivePricing(ctx.model, ctx.pricing, ctx.tier, await getUsdToInrRate());

    // GPT Astra requires an active entitlement (§49)
    const requiresAstra = slug === "uno-gpt-astra" || (ctx.model.metadata as { requiresAstra?: boolean })?.requiresAstra === true;
    if (requiresAstra && (await getFlag("astra_promotion", true))) {
      const astra = await getActiveAstra(auth.user.id);
      if (!astra) throw new ApiError("astra_entitlement_required", "GPT Astra requires an active 7-day access entitlement. Redeem an Astra code to continue.");
    }

    // API key model restrictions (§15)
    if (auth.apiKey?.allowedModels?.length && !auth.apiKey.allowedModels.includes(slug)) {
      throw new ApiError("forbidden", "This API key is not permitted to use the requested model.");
    }

    // Capability validation: reject requests requiring native tool calling on text-only models
    // instead of silently stripping tools or downgrading to text-only completion.
    if (requiresTools && ctx.caps && !ctx.caps.toolCalls) {
      throw new ApiError(
        "invalid_request",
        `Model '${ctx.model.name}' (${slug}) does not support native tool/function calling. Select a tool-capable model such as 'deepseek-v4.1-flash' or 'qwen3.8-27b'.`,
      );
    }

    const requiresVision = (body.messages || []).some((m) => {
      const content = (m as { content?: unknown })?.content;
      return (
        Array.isArray(content) &&
        content.some((p: { type?: string; image_url?: unknown }) => p?.type === "image_url" || Boolean(p?.image_url))
      );
    });
    const candidates = await hydrateCandidates(ctx.model.id, resolved.forcedProvider, {
      tools: requiresTools,
      reasoning: Boolean(ctx.caps?.reasoning),
      vision: requiresVision,
    });
    if (candidates.length === 0) {
      if (requiresTools) {
        throw new ApiError("provider_unavailable", `No configured upstream provider for '${ctx.model.name}' is marked as supporting native tool calls. Configure a tool-capable provider/model binding; this request will not be downgraded to text-only chat.`);
      }
      throw new ApiError("provider_unavailable", `No providers are configured for '${ctx.model.name}'.`);
    }

    const subState = await getActiveSubscriptionState(auth.user.id);
    const plan: PlanInfo = {
      slug: subState.planSlug,
      name: subState.planName,
      freeRpm: subState.freeRpm,
      freeRph: subState.freeRph,
      freeRpd: subState.freeRpd,
      concurrency: subState.concurrency,
      queuePriority: subState.queuePriority,
    };
    const fallbackEnabled = await getFlag("provider_fallback", true);
    const inputTokens = countMessageTokens(messages, effectiveTools);
    const maxOut = Math.min(body.max_tokens ?? body.max_completion_tokens ?? 4096, ctx.model.maxOutputTokens);
    const billing = await reserveGatewayBilling({
      userId: auth.user.id,
      apiKey: auth.apiKey,
      requestId,
      slug,
      modelIsFree: Boolean(ctx.model.isFree),
      modelLimitsRow: ctx.limits,
      subState,
      effectivePricing,
      inputTokens,
      maxOut,
    });
    const isFree = billing.isFree;
    const fairUseFlagged = billing.fairUseFlagged;

    const stream = body.stream === true;
    let queueWaitMs = 0;
    let acquired = false;
    let acquiredKey = "";
    let slotServiceStart = 0;
    let sseStarted = false;

    const abortController = new AbortController();
    const abortRequest = () => {
      if (!abortController.signal.aborted) abortController.abort();
    };
    if (request.signal?.aborted) abortRequest();
    else request.signal?.addEventListener("abort", abortRequest, { once: true });
    const onResClose = () => {
      if (!reply.raw?.writableEnded) abortRequest();
    };
    if (typeof reply.raw?.on === "function") {
      reply.raw.on("close", onResClose);
    }

    let decision: ReturnType<typeof routeRequest> = null;
    try {
      eventHub.publish(auth.user.id, "usage.request.started", {
        requestId,
        model: slug,
        stream,
      });

      // Routing (§11)
      decision = routeRequest(candidates, {
        planSlug: plan.slug,
        fallbackEnabled,
        preferFree: isFree,
        requiresTools,
      });
      if (!decision) {
        await releaseGatewayReservations(billing);
        throw new ApiError("provider_unavailable", `All providers for '${ctx.model.name}' are currently unhealthy. Please retry shortly.`);
      }

      const isAgentRequest =
        requiresTools ||
        isAgentOrStructuredRequest(request, request.body as Record<string, unknown>);
      const hasClientSystemPrompt = (messages as unknown as ChatMessage[]).some(
        (m) => m?.role === "system" && typeof m?.content === "string" && m.content.trim().length > 0
      );
      const isGreetingTurn = !isAgentRequest && CodingIntentDetector.isGreetingInput(messages as unknown as ChatMessage[]);
      const isCodingTask = !isAgentRequest && !isGreetingTurn && CodingIntentDetector.isCodingIntent(messages as unknown as ChatMessage[]);
      const resolvedProfile = ModelProfileRegistry.get(slug);
      const identityConfig = ModelBehaviorEngine.resolveIdentityConfig({
        publicModelId: body.model || slug,
        publicDisplayName: ctx.model.name,
        profile: resolvedProfile,
        upstreamProvider: decision.primary.providerSlug,
        upstreamModelId: decision.primary.upstreamModelId,
        fallbackModelId: decision.fallbackChain?.[0]?.upstreamModelId,
      });
      let effectiveMessages = messages as unknown as ChatMessage[];
      if (!isAgentRequest) {
        effectiveMessages = ModelBehaviorEngine.applyBehaviorToMessages(
          effectiveMessages,
          identityConfig,
          {
            applyIdentityPrompt: true,
            isAgentRequest: false,
            isCodingTask,
            hasClientSystemPrompt,
            upstreamProvider: decision.primary.providerSlug,
            upstreamModelId: decision.primary.upstreamModelId,
            fallbackModelId: decision.fallbackChain?.[0]?.upstreamModelId,
          },
        ) as unknown as ChatMessage[];
      }

      const rawOrchMode =
        (typeof request.headers["x-prorouter-orchestration-mode"] === "string"
          ? request.headers["x-prorouter-orchestration-mode"]
          : typeof (request.body as Record<string, unknown> | undefined)?.orchestration_mode === "string"
            ? String((request.body as Record<string, unknown>).orchestration_mode)
            : undefined)?.trim().toLowerCase();
      const requestedOrchMode: OrchestrationMode | undefined =
        rawOrchMode === "direct" || rawOrchMode === "orchestrated" || rawOrchMode === "hybrid"
          ? rawOrchMode
          : undefined;

      const orchestrationPlan = await orchestrateBeforeExecution({
        selectedModel: body.model || slug,
        executionModel: slug,
        messages: effectiveMessages,
        requiresTools,
        requestedMode: requestedOrchMode,
        signal: abortController.signal,
      });
      reply.header("x-prorouter-execution-mode", orchestrationPlan.metadata.orchestration_status);
      if (orchestrationPlan.metadata.orchestrator_model) {
        reply.header("x-prorouter-orchestrator-model", orchestrationPlan.metadata.orchestrator_model);
      }

      const adapterParams = {
        model: decision.primary.upstreamModelId,
        // Pass client messages (with optional backend orchestration guidance when orchestrated)
        messages: orchestrationPlan.messages,
        stream,
        temperature: body.temperature,
        topP: body.top_p,
        maxTokens: body.max_tokens ?? body.max_completion_tokens,
        stop: Array.isArray(body.stop) ? body.stop : body.stop ? [body.stop] : undefined,
        tools: effectiveTools,
        toolChoice: effectiveToolChoice,
        parallelToolCalls: (body as any).parallel_tool_calls,
        responseFormat: body.response_format,
        seed: body.seed,
        raw: (request.body && typeof request.body === "object" ? request.body : body) as never,
      };

      const endpointLabel =
        typeof request.headers["x-prorouter-endpoint"] === "string"
          ? request.headers["x-prorouter-endpoint"]
          : "/v1/chat/completions";

      // Insert the request record up-front so attempts & diagnostics can reference it.
      const db = await getDb();
      await db.insert(requests).values({
        id: requestId,
        userId: auth.user.id,
        apiKeyId: auth.apiKey?.id ?? null,
        modelId: ctx.model.id,
        providerId: decision.primary.providerId,
        requestedModel: body.model,
        providerModel: decision.primary.upstreamModelId,
        endpoint: endpointLabel,
        requestMethod: request.method,
        toolCount: effectiveTools?.length ?? 0,
        fairUseFlagged,
        diagnosticTrace: buildRequestDiagnosticTrace({
          requestId,
          endpoint: endpointLabel,
          toolsReceived: requiresTools,
          toolsForwarded: Boolean(adapterParams.tools && adapterParams.tools.length > 0),
          providerReturnedToolCalls: false,
          toolCallsPreserved: false,
          streaming: stream,
          usageSource: "none",
          toolCount: effectiveTools?.length ?? 0,
          toolChoice: effectiveToolChoice,
          resolvedProvider: decision.primary.providerSlug,
          providerModel: decision.primary.upstreamModelId,
          retryCount: 0,
          completed: false,
        }),
        status: "queued",
        route: resolved.auto ? "auto" : resolved.forcedProvider ? "direct" : "direct",
        streaming: stream,
        isFree,
        usageSource: "none",
        ip: request.ip,
      });

      const activeDecision = decision;

      const finalize = async (params: {
        usage: Usage;
        usageSource?: UsageSource;
        providerId: string;
        providerSlug: string;
        providerModelId?: string;
        retryCount?: number;
        providerReturnedToolCalls?: boolean;
        toolCallsPreserved?: boolean;
        ttftMs: number | null;
        errorCode?: string;
        errorMessage?: string;
        httpStatus?: number;
        status?: "success" | "error";
      }) => {
        const usage = params.usage;
        const usageSource = params.usageSource ?? "none";
        const { costPaise: cost } = await settleGatewayBilling(billing, {
          usage,
          usageSource,
          providerSlug: params.providerSlug,
          errorCode: params.errorCode,
        });

        await db.update(requests).set({
          status: params.status ?? (params.errorCode ? "error" : "success"),
          httpStatus: params.httpStatus ?? (params.errorCode ? 502 : 200),
          latencyMs: Date.now() - startedAt,
          ttftMs: params.ttftMs,
          queueWaitMs,
          inputTokens: usage.prompt_tokens,
          outputTokens: usage.completion_tokens,
          totalTokens: usage.total_tokens,
          cachedTokens: usage.prompt_tokens_details?.cached_tokens ?? 0,
          reasoningTokens: usage.completion_tokens_details?.reasoning_tokens ?? 0,
          providerModel: params.providerModelId ?? activeDecision.primary.upstreamModelId,
          retryCount: params.retryCount ?? 0,
          completedAt: new Date(),
          diagnosticTrace: buildRequestDiagnosticTrace({
            requestId,
            endpoint: endpointLabel,
            toolsReceived: requiresTools,
            toolsForwarded: Boolean(adapterParams.tools && adapterParams.tools.length > 0),
            providerReturnedToolCalls: Boolean(params.providerReturnedToolCalls),
            toolCallsPreserved: Boolean(params.toolCallsPreserved),
            streaming: stream,
            usageSource,
            toolCount: effectiveTools?.length ?? 0,
            toolChoice: effectiveToolChoice,
            resolvedProvider: params.providerSlug,
            providerModel: params.providerModelId ?? activeDecision.primary.upstreamModelId,
            retryCount: params.retryCount ?? 0,
            completed: !params.errorCode,
          }),
          costPaise: cost,
          usageSource,
          errorCode: params.errorCode ?? null,
          errorMessage: params.errorMessage ?? null,
          providerId: params.providerId,
        }).where(eq(requests.id, requestId));
        if (auth.apiKey && auth.apiKey.id !== "admin-master-key") {
          await db.update(apiKeys).set({ requestCount: sql`${apiKeys.requestCount} + 1`, spendPaise: sql`${apiKeys.spendPaise} + ${cost}`, lastUsedAt: new Date() }).where(eq(apiKeys.id, auth.apiKey.id)).catch(() => { });
        }

        if (params.errorCode) {
          eventHub.publish(auth.user.id, "usage.request.failed", {
            requestId,
            model: slug,
            error: params.errorMessage || params.errorCode,
          });
        } else {
          eventHub.publish(auth.user.id, "usage.request.completed", {
            requestId,
            model: slug,
            totalTokens: usage.total_tokens,
            inputTokens: usage.prompt_tokens,
            outputTokens: usage.completion_tokens,
            costPaise: cost,
            latencyMs: Date.now() - startedAt,
            ttftMs: params.ttftMs,
          });
        }

        return cost;
      };

      const recordFailedAttempts = async (err: unknown): Promise<number> => {
        const failedAttempts = (err as { attempts?: Array<{ providerId: string; providerModelId?: string; status: string; httpStatus: number | null; latencyMs: number; retryReason?: string | null; error: string | null }> })?.attempts ?? [];
        for (const [i, a] of failedAttempts.entries()) {
          await db.insert(requestAttempts).values({
            requestId,
            providerId: a.providerId,
            providerModelId: a.providerModelId ?? null,
            attempt: i + 1,
            status: a.status,
            httpStatus: a.httpStatus,
            latencyMs: a.latencyMs,
            retryReason: a.retryReason ?? null,
            error: a.error,
          }).catch(() => undefined);
        }
        return Math.max(0, failedAttempts.length - 1);
      };

      try {
        if (!stream) {
          // Queue for free models — scale shared model pool so 15+ concurrent users
          // hitting the same model execute in parallel with isolated request contexts
          // (key rotation spreads load across upstream keys/providers).
          if (billing.isFree) {
            const perPlanConcurrency = ctx.limits?.concurrency ?? plan.concurrency;
            const envPoolFloor = Number(process.env.GATEWAY_MODEL_CONCURRENCY || 24);
            const poolConcurrency = Math.max(
              perPlanConcurrency,
              Number.isFinite(envPoolFloor) && envPoolFloor > 0 ? Math.floor(envPoolFloor) : 24,
            );
            const slot = await acquireSlot(slug, poolConcurrency, plan.queuePriority, undefined, abortController.signal);
            acquired = true;
            acquiredKey = slug;
            queueWaitMs = slot.queueWaitMs;
            slotServiceStart = Date.now();
          }
          const result = await executeChat(activeDecision, adapterParams, abortController.signal);
          for (const [i, a] of result.attempts.entries()) {
            await db.insert(requestAttempts).values({
              requestId,
              providerId: a.providerId,
              providerModelId: a.providerModelId ?? null,
              attempt: i + 1,
              status: a.status,
              httpStatus: a.httpStatus,
              latencyMs: a.latencyMs,
              retryReason: a.retryReason ?? null,
              error: a.error,
            });
          }
          const { kept: guardedToolCalls, extractedText } = filterNonStreamingToolCalls(
            (result.toolCalls || []) as Array<{ function?: { name?: string; arguments?: unknown } }>,
            declaredToolNames,
          );
          const hasToolCalls = guardedToolCalls.length > 0;
          const cost = await finalize({
            usage: result.usage,
            usageSource: result.usageSource,
            providerId: result.providerId,
            providerSlug: result.providerSlug,
            providerModelId: result.providerModelId,
            retryCount: Math.max(0, result.attempts.length - 1),
            providerReturnedToolCalls: result.toolCalls.length > 0,
            toolCallsPreserved: hasToolCalls,
            ttftMs: null,
          });
          reply.header("x-prorouter-usage-source", result.usageSource);
          const created = Math.floor(Date.now() / 1000);
          // Normalize finish_reason: if upstream said "stop" but tool calls present, correct it;
          // if an undeclared pseudo-tool like "finish" was suppressed leaving 0 calls, report "stop".
          const normalizedFinishReason = (result.finishReason === "stop" && hasToolCalls)
            ? "tool_calls"
            : (result.finishReason === "tool_calls" && !hasToolCalls)
              ? "stop"
              : result.finishReason;
          const sanitizedContent = (() => {
            let base = isAgentRequest
              ? result.content
              : sanitizeModelOutput(result.content, ctx.model.name);
            if (!base && extractedText) base = extractedText;
            if (!isAgentRequest) base = ModelBehaviorEngine.sanitizeOutput(base, identityConfig);
            return base;
          })();
          if (orchestrationPlan.metadata.orchestration_status === "orchestrated" && !hasToolCalls && sanitizedContent) {
            await validateExecutionOutput({
              userMessages: effectiveMessages,
              candidateOutput: sanitizedContent,
              executionModel: slug,
              signal: abortController.signal,
            }).catch(() => undefined);
          }
          app.log.info({
            tag: "coding_agent_telemetry",
            requestId,
            model: body.model,
            resolvedSlug: slug,
            stream: false,
            requiresTools,
            toolCount: effectiveTools?.length ?? 0,
            providerSlug: result.providerSlug,
            finishReason: normalizedFinishReason,
            latencyMs: Date.now() - startedAt,
          });
          return reply.send({
            id: requestId,
            object: "chat.completion",
            created,
            model: body.model || slug,
            choices: [{
              index: 0, message: {
                role: "assistant",
                // When tool calls are present and content is empty, set content to null
                // (not "") to match OpenAI spec — agents check for null to detect pure tool responses
                content: hasToolCalls && !sanitizedContent ? null : (sanitizedContent || null),
                ...(result.reasoningContent ? { reasoning_content: result.reasoningContent } : {}),
                tool_calls: hasToolCalls ? guardedToolCalls : undefined,
              }, finish_reason: normalizedFinishReason
            }],
            usage: result.usage,
            uno: {
              request_id: requestId,
              provider: result.providerSlug,
              route: activeDecision.trace,
              queue_wait_ms: queueWaitMs,
              cost_paise: cost,
              is_free: billing.isFree,
              billing_source: billing.billingSource,
              usage_source: result.usageSource,
              orchestration: orchestrationPlan.metadata,
            },
          });
        }

        // ── SSE streaming (§14) ─────────────────────────────────────────
        reply.hijack();
        sseStarted = true;
        const res = reply.raw;
        res.writeHead(200, {
          "content-type": "text/event-stream; charset=utf-8",
          "cache-control": "no-cache, no-transform",
          connection: "keep-alive",
          "x-request-id": requestId,
          "x-accel-buffering": "no",
        });
        const write = (payload: unknown) => res.write(`data: ${JSON.stringify(payload)}\n\n`);
        const chunkId = `chatcmpl-${requestId.slice(4)}`;
        const created = Math.floor(Date.now() / 1000);
        const oaiChunk = (delta: Record<string, unknown>, finish: string | null = null) => ({
          id: chunkId, object: "chat.completion.chunk", created, model: body.model || slug,
          choices: [{ index: 0, delta, finish_reason: finish }],
        });

        // Real queue status events (§59) — only emit non-standard uno_queue JSON
        // chunks when calling from the web dashboard without client API keys or tools.
        // Emitting non-standard chunks into coding agent tool streams breaks client SSE parsers.
        const emitQueueEvents = !effectiveTools?.length && !auth.apiKey;
        if (billing.isFree) {
          const status = probeQueue(slug, plan.queuePriority);
          if (emitQueueEvents) {
            write({ uno_queue: { model: slug, ...status, message: status.ready ? "Ready — instant response" : "Provider capacity limited" } });
          }
          const perPlanConcurrency = ctx.limits?.concurrency ?? plan.concurrency;
          const envPoolFloor = Number(process.env.GATEWAY_MODEL_CONCURRENCY || 24);
          const poolConcurrency = Math.max(
            perPlanConcurrency,
            Number.isFinite(envPoolFloor) && envPoolFloor > 0 ? Math.floor(envPoolFloor) : 24,
          );
          const slot = await acquireSlot(slug, poolConcurrency, plan.queuePriority, (s: QueueStatus) => {
            if (emitQueueEvents) {
              write({ uno_queue: { model: slug, ...s, message: s.ready ? "Ready — instant response" : "Provider capacity limited" } });
            }
          }, abortController.signal);
          acquired = true;
          acquiredKey = slug;
          queueWaitMs = slot.queueWaitMs;
          slotServiceStart = Date.now();
          if (emitQueueEvents) {
            write({ uno_queue: { model: slug, position: 0, ready: true, estimatedWaitMs: 0, waitedMs: queueWaitMs, message: "Ready — starting response" } });
          }
        }

        // Do not emit any synthetic assistant chunk before the upstream produces
        // a real content/reasoning/tool delta; keep socket alive via SSE comments.
        let sentRoleAnnouncement = false;
        const ensureRoleAnnouncement = () => {
          if (!sentRoleAnnouncement) {
            sentRoleAnnouncement = true;
            write(oaiChunk({ role: "assistant" }));
          }
        };
        let usage: Usage = { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 };
        let usageSource: UsageSource = "none";
        let ttftMs: number | null = null;
        let contentSoFar = "";
        let toolPayloadSoFar = "";
        let finishReason = "stop";
        let hasSeenToolCalls = false;
        let hasUpstreamToolCalls = false;
        const blockedToolIndices = new Map<number, { name: string; args: string }>();
        const channelBlockedIndices = new Set<number>();
        const knownToolIndices = new Set<number>();
        const pendingToolStarts = new Map<number, { id?: string; chunks: string[] }>();
        let providerSlug = activeDecision.primary.providerSlug;
        let outcomeProviderId: string | null = null;
        let outcomeProviderModelId: string | undefined;
        let outcomeRetryCount = 0;
        // Keep long reasoning/tool-planning streams alive while the provider is
        // thinking. SSE comments are protocol-safe and are ignored by clients.
        const heartbeatTimer = setInterval(() => {
          if (!res.destroyed && !res.writableEnded) res.write(": keep-alive\n\n");
        }, 15_000);

        const flushToolStart = (
          tcIdx: number,
          toolName: string,
          id?: string,
          bufferedArgs: string[] = [],
          currentArgs?: string,
        ) => {
          if (ttftMs === null) ttftMs = Date.now() - startedAt;
          ensureRoleAnnouncement();
          hasSeenToolCalls = true;
          toolPayloadSoFar += toolName;

          const tcFunc: Record<string, string> = { name: toolName };
          if (bufferedArgs.length === 0 && currentArgs !== undefined) {
            tcFunc.arguments = currentArgs;
            toolPayloadSoFar += currentArgs;
          }
          const tcEntry: Record<string, unknown> = { index: tcIdx, function: tcFunc };
          if (id !== undefined) {
            tcEntry.id = id;
            tcEntry.type = "function";
          }
          write(oaiChunk({ tool_calls: [tcEntry] }));

          if (bufferedArgs.length > 0) {
            const combined = bufferedArgs.join("") + (currentArgs ?? "");
            if (combined) {
              toolPayloadSoFar += combined;
              write(oaiChunk({ tool_calls: [{ index: tcIdx, function: { arguments: combined } }] }));
            }
          }
        };

        try {
          const outcome = await (async () => {
            const iterator = streamChat(activeDecision, adapterParams, undefined, abortController.signal);
            while (true) {
              const step = await iterator.next();
              if (step.done) return step.value;
              const ev = step.value;
              if (ev.type === "start") {
                // Standard initial connection event
              } else if (ev.type === "delta") {
                if (ttftMs === null) ttftMs = Date.now() - startedAt;
                ensureRoleAnnouncement();
                let sanitizedText = isAgentRequest ? ev.text : sanitizeModelOutput(ev.text, ctx.model.name);
                if (!isAgentRequest) sanitizedText = ModelBehaviorEngine.sanitizeOutput(sanitizedText, identityConfig);
                contentSoFar += sanitizedText;
                write(oaiChunk({ content: sanitizedText }));
              } else if (ev.type === "reasoning_delta") {
                ensureRoleAnnouncement();
                let sanitizedReasoning = isAgentRequest ? ev.text : sanitizeModelOutput(ev.text, ctx.model.name);
                if (!isAgentRequest) sanitizedReasoning = ModelBehaviorEngine.sanitizeOutput(sanitizedReasoning, identityConfig);
                write(oaiChunk({ reasoning_content: sanitizedReasoning }));
              } else if (ev.type === "tool_call_delta") {
                const tcIdx = typeof ev.index === "number" ? ev.index : 0;
                const cleanedArgs = ev.arguments !== undefined ? cleanToolArgumentArtifacts(ev.arguments) : undefined;

                if (ev.name !== undefined) {
                  const cleanedName = cleanSpecialTokens(ev.name);
                  if (
                    isChannelTokenToolCall(ev.name, { declaredToolNames }) ||
                    isChannelTokenToolCall(cleanedName, { declaredToolNames })
                  ) {
                    channelBlockedIndices.add(tcIdx);
                    pendingToolStarts.delete(tcIdx);
                    continue;
                  }
                  hasUpstreamToolCalls = true;
                  if (isUndeclaredPseudoTool(cleanedName, declaredToolNames)) {
                    const pending = pendingToolStarts.get(tcIdx);
                    pendingToolStarts.delete(tcIdx);
                    const prevArgs = pending ? pending.chunks.join("") : "";
                    blockedToolIndices.set(tcIdx, { name: cleanedName, args: prevArgs + (cleanedArgs ?? "") });
                    continue;
                  }
                  knownToolIndices.add(tcIdx);
                  const pending = pendingToolStarts.get(tcIdx);
                  pendingToolStarts.delete(tcIdx);
                  flushToolStart(tcIdx, cleanedName, pending?.id ?? ev.id, pending?.chunks ?? [], cleanedArgs);
                } else {
                  if (channelBlockedIndices.has(tcIdx)) {
                    continue;
                  }
                  const blocked = blockedToolIndices.get(tcIdx);
                  if (blocked) {
                    if (cleanedArgs !== undefined) blocked.args += cleanedArgs;
                    continue;
                  }
                  if (knownToolIndices.has(tcIdx)) {
                    hasUpstreamToolCalls = true;
                    const tcFunc: Record<string, string> = {};
                    if (cleanedArgs !== undefined) {
                      tcFunc.arguments = cleanedArgs;
                      toolPayloadSoFar += cleanedArgs;
                    }
                    const tcEntry: Record<string, unknown> = { index: tcIdx, function: tcFunc };
                    if (ev.id !== undefined) {
                      tcEntry.id = ev.id;
                      tcEntry.type = "function";
                    }
                    write(oaiChunk({ tool_calls: [tcEntry] }));
                    hasSeenToolCalls = true;
                  } else {
                    // Buffer chunk 1 until ev.name arrives so blocked pseudo-tools or channel tokens never leak ev.id
                    hasUpstreamToolCalls = true;
                    let pending = pendingToolStarts.get(tcIdx);
                    if (!pending) {
                      pending = { id: ev.id, chunks: [] };
                      pendingToolStarts.set(tcIdx, pending);
                    } else if (ev.id && !pending.id) {
                      pending.id = ev.id;
                    }
                    if (cleanedArgs !== undefined) {
                      pending.chunks.push(cleanedArgs);
                    }
                  }
                }
              } else if (ev.type === "usage") {
                usage = ev.usage;
                usageSource = ev.usageSource;
              } else if (ev.type === "done") {
                for (const [pendingIdx, pending] of pendingToolStarts.entries()) {
                  knownToolIndices.add(pendingIdx);
                  flushToolStart(pendingIdx, "tool", pending.id, pending.chunks);
                }
                pendingToolStarts.clear();
                // Normalize finish_reason: if the upstream model said "stop" but
                // tool call deltas were streamed, the actual reason is "tool_calls";
                // if only suppressed pseudo-tools appeared, normalize to "stop".
                finishReason = (ev.finishReason === "stop" && hasSeenToolCalls)
                  ? "tool_calls"
                  : (ev.finishReason === "tool_calls" && !hasSeenToolCalls)
                    ? "stop"
                    : ev.finishReason;
              }
            }
          })();
          clearInterval(heartbeatTimer);
          providerSlug = outcome.providerSlug;
          outcomeProviderId = outcome.providerId;
          outcomeProviderModelId = outcome.providerModelId;
          outcomeRetryCount = Math.max(0, outcome.attempts.length - 1);
          usage = outcome.usage;
          usageSource = outcome.usageSource;
          // Final normalize: upstream may report "stop" even after tool calls,
          // or "tool_calls" when all calls were suppressed pseudo-tools.
          finishReason = (outcome.finishReason === "stop" && hasSeenToolCalls)
            ? "tool_calls"
            : (outcome.finishReason === "tool_calls" && !hasSeenToolCalls)
              ? "stop"
              : outcome.finishReason;
          for (const [i, a] of outcome.attempts.entries()) {
            await db.insert(requestAttempts).values({
              requestId,
              providerId: a.providerId,
              providerModelId: a.providerModelId ?? null,
              attempt: i + 1,
              status: a.status,
              httpStatus: a.httpStatus,
              latencyMs: a.latencyMs,
              retryReason: a.retryReason ?? null,
              error: a.error,
            });
          }
        } catch (err) {
          clearInterval(heartbeatTimer);
          const retryCount = await recordFailedAttempts(err);
          const aborted = abortController.signal.aborted;
          const message = aborted
            ? "Client disconnected"
            : err instanceof Error && err.message
              ? err.message
              : "Upstream provider error.";
          if (!aborted) {
            write({ error: { code: "provider_error", message, request_id: requestId } });
          }
          await finalize({ usage, usageSource, providerId: activeDecision.primary.providerId, providerSlug, retryCount, ttftMs, errorCode: aborted ? "client_aborted" : err instanceof ApiError ? err.code : "provider_error", errorMessage: message, httpStatus: aborted ? 499 : 502, status: "error" }).catch(() => undefined);
          res.end();
          return;
        }

        ensureRoleAnnouncement();
        if (!contentSoFar && blockedToolIndices.size > 0) {
          for (const blocked of blockedToolIndices.values()) {
            const extracted = extractTextFromSuppressedToolArgs(blocked.args);
            if (extracted) {
              if (ttftMs === null) ttftMs = Date.now() - startedAt;
              contentSoFar += extracted;
              write(oaiChunk({ content: extracted }));
              break;
            }
          }
        }
        write(oaiChunk({}, finishReason));
        if (usage.total_tokens === 0) {
          const completionEst = Math.max(1, estimateTokens(contentSoFar + toolPayloadSoFar));
          const promptEst = countMessageTokens(messages, effectiveTools);
          usage = {
            prompt_tokens: promptEst,
            completion_tokens: completionEst,
            total_tokens: promptEst + completionEst,
          };
          usageSource = "estimated";
        }
        const cost = await finalize({
          usage,
          usageSource,
          providerId: outcomeProviderId ?? activeDecision.primary.providerId,
          providerSlug,
          providerModelId: outcomeProviderModelId,
          retryCount: outcomeRetryCount,
          providerReturnedToolCalls: hasUpstreamToolCalls,
          toolCallsPreserved: hasSeenToolCalls,
          ttftMs,
        });
        app.log.info({
          tag: "coding_agent_telemetry",
          requestId,
          model: body.model,
          resolvedSlug: slug,
          stream: true,
          requiresTools,
          toolCount: effectiveTools?.length ?? 0,
          providerSlug,
          finishReason,
          latencyMs: Date.now() - startedAt,
        });
        const includeUnoMetadata = !isAgentRequest && !requiresTools && !auth.apiKey;
        write({
          id: chunkId,
          object: "chat.completion.chunk",
          created,
          model: body.model || slug,
          choices: [],
          usage,
          ...(includeUnoMetadata
            ? {
              uno: {
                request_id: requestId,
                provider: providerSlug,
                cost_paise: cost,
                is_free: billing.isFree,
                queue_wait_ms: queueWaitMs,
                route: activeDecision.trace,
                usage_source: usageSource,
                orchestration: orchestrationPlan.metadata,
              },
            }
            : {}),
        });
        res.write("data: [DONE]\n\n");
        res.end();
        return;
      } catch (err) {
        const retryCount = await recordFailedAttempts(err);
        const aborted = abortController.signal.aborted;
        const apiErr = err instanceof ApiError
          ? err
          : new ApiError("provider_error", aborted ? "Client disconnected" : (err instanceof Error && err.message ? err.message : "Upstream provider error."));
        if (sseStarted) {
          try {
            reply.raw.write(`data: ${JSON.stringify({ error: apiErr.toBody(requestId).error })}\n\n`);
            reply.raw.write(`data: ${JSON.stringify({
              id: `chatcmpl-${requestId}`,
              object: "chat.completion.chunk",
              created: Math.floor(Date.now() / 1000),
              model: body.model || slug,
              choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
            })}\n\n`);
            reply.raw.write("data: [DONE]\n\n");
            reply.raw.end();
          } catch {
            /* connection already gone */
          }
          if (decision) {
            await finalize({ usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 }, providerId: decision.primary.providerId, providerSlug: decision.primary.providerSlug, retryCount, ttftMs: null, errorCode: apiErr.code, errorMessage: apiErr.message, httpStatus: apiErr.status, status: "error" }).catch(() => undefined);
          } else {
            await releaseGatewayReservations(billing);
          }
          return;
        }
        if (decision) {
          await finalize({ usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 }, providerId: decision.primary.providerId, providerSlug: decision.primary.providerSlug, retryCount, ttftMs: null, errorCode: apiErr.code, errorMessage: apiErr.message, httpStatus: apiErr.status, status: "error" }).catch(() => undefined);
        } else {
          await releaseGatewayReservations(billing);
        }
        throw apiErr;
      }
    } finally {
      request.signal?.removeEventListener("abort", abortRequest);
      if (typeof reply.raw?.off === "function") {
        reply.raw.off("close", onResClose);
      } else if (typeof reply.raw?.removeListener === "function") {
        reply.raw.removeListener("close", onResClose);
      }
      await releaseGatewayReservations(billing);
      if (acquired) releaseSlot(acquiredKey, slotServiceStart ? Date.now() - slotServiceStart : 0);
    }
  };

  app.post("/v1/chat/completions", handleChatCompletions);
  // Bare /chat/completions (without /v1 prefix) for Claude Code and Cursor compatibility.
  // Registered directly (not via app.inject) so SSE streams incrementally.
  app.post("/chat/completions", handleChatCompletions);

  // ── OpenAI Responses API (/v1/responses & /responses) for Codex & SDKs ──
  const handleResponses = async (request: FastifyRequest, reply: FastifyReply) => {
    const rawBody = (request.body && typeof request.body === "object"
      ? { ...(request.body as Record<string, unknown>) }
      : {}) as Record<string, unknown>;

    if (typeof rawBody.previous_response_id === "string" && rawBody.previous_response_id.trim()) {
      throw new ApiError(
        "invalid_request",
        "Stateful 'previous_response_id' continuation is not supported on this stateless gateway; pass prior conversation items in 'input' instead.",
      );
    }

    const normalizedPayload = convertResponsesPayloadToChat(rawBody);
    if (!Array.isArray(normalizedPayload.messages) || normalizedPayload.messages.length === 0) {
      throw new ApiError(
        "invalid_request",
        "Request must include a non-empty 'input' or 'messages' array.",
      );
    }
    if (!normalizedPayload.model) {
      throw new ApiError("invalid_request", "Missing required 'model' parameter.");
    }
    const requestedModel = String(normalizedPayload.model);

    const respAbort = new AbortController();
    const abortResp = () => {
      if (!respAbort.signal.aborted) respAbort.abort();
    };
    if (request.signal?.aborted) abortResp();
    else request.signal?.addEventListener("abort", abortResp, { once: true });
    const onRespClose = () => {
      if (!reply.raw?.writableEnded) abortResp();
    };
    if (typeof reply.raw?.on === "function") {
      reply.raw.on("close", onRespClose);
    }

    const syntheticRequest = Object.create(request) as FastifyRequest;
    syntheticRequest.body = normalizedPayload;
    Object.defineProperty(syntheticRequest, "method", { value: "POST", configurable: true });
    Object.defineProperty(syntheticRequest, "signal", { value: respAbort.signal, configurable: true });
    syntheticRequest.headers = {
      ...request.headers,
      "x-prorouter-endpoint": "/v1/responses",
    };

    try {
      if (normalizedPayload.stream !== true) {
        let statusCode = 200;
        let sentPayload: unknown = undefined;
        const capturedHeaders: Record<string, string> = {};
        const nonStreamReply = {
          header(name: string, value: unknown) {
            capturedHeaders[name.toLowerCase()] = String(value);
            return nonStreamReply;
          },
          code(status: number) {
            statusCode = status;
            return nonStreamReply;
          },
          send(payload: unknown) {
            sentPayload = payload;
            return nonStreamReply;
          },
          raw: reply.raw,
        };

        await handleChatCompletions(syntheticRequest, nonStreamReply as unknown as FastifyReply);

        for (const [k, v] of Object.entries(capturedHeaders)) {
          if (k !== "content-length" && k !== "transfer-encoding") {
            reply.header(k, v);
          }
        }
        reply.code(statusCode);
        if (statusCode >= 400 || !sentPayload || typeof sentPayload !== "object") {
          return reply.send(sentPayload);
        }
        return reply.send(buildNonStreamingResponseObject(sentPayload as Record<string, any>, newRequestId()));
      }

      // Streaming: run the canonical chat handler in-process with a translating
      // sink so Responses clients receive deltas token-by-token instead of a
      // buffered blob at the end.
      const recordedHeaders: Record<string, string> = {};
      let translator: ChatSseToResponsesTranslator | null = null;
      let started = false;

      const start = (headers: Record<string, string | number>) => {
        if (started) return;
        started = true;
        reply.hijack();
        for (const [k, v] of Object.entries(recordedHeaders)) reply.raw.setHeader(k, v);
        reply.raw.writeHead(200, headers);
        translator = new ChatSseToResponsesTranslator((chunk) => reply.raw.write(chunk), requestedModel);
      };

      const sink = {
        destroyed: false,
        writableEnded: false,
        writeHead(_status: number, headers: Record<string, string | number>) {
          start(headers);
          return sink;
        },
        write(chunk: string | Buffer) {
          if (!started) start({ "content-type": "text/event-stream; charset=utf-8" });
          translator?.push(typeof chunk === "string" ? chunk : chunk.toString("utf8"));
          return true;
        },
        end() {
          if (!started) start({ "content-type": "text/event-stream; charset=utf-8" });
          if (!sink.writableEnded) {
            sink.writableEnded = true;
            translator?.finish();
            reply.raw.end();
          }
          return sink;
        },
        on(event: string, listener: (...args: any[]) => void) {
          if (event === "close" && typeof reply.raw?.on === "function") reply.raw.on("close", listener);
          return sink;
        },
        once(event: string, listener: (...args: any[]) => void) {
          if (event === "close" && typeof reply.raw?.once === "function") reply.raw.once("close", listener);
          return sink;
        },
        off(event: string, listener: (...args: any[]) => void) {
          if (event === "close" && typeof reply.raw?.off === "function") reply.raw.off("close", listener);
          return sink;
        },
        removeListener(event: string, listener: (...args: any[]) => void) {
          if (event === "close" && typeof reply.raw?.removeListener === "function") reply.raw.removeListener("close", listener);
          return sink;
        },
        emit() { return false; },
      };

      const fakeReply = {
        header(name: string, value: unknown) {
          recordedHeaders[name] = String(value);
          return fakeReply;
        },
        hijack() { /* real hijack happens in start() */ },
        raw: sink,
        code() { return fakeReply; },
        send() { return fakeReply; },
      };

      try {
        await handleChatCompletions(syntheticRequest, fakeReply as unknown as FastifyReply);
      } catch (err) {
        if (!started) throw err;
        try {
          sink.end();
        } catch {
          /* connection already gone */
        }
        return;
      }
      if (!started) {
        start({ "content-type": "text/event-stream; charset=utf-8" });
        sink.end();
      }
    } finally {
      request.signal?.removeEventListener("abort", abortResp);
      if (typeof reply.raw?.off === "function") {
        reply.raw.off("close", onRespClose);
      } else if (typeof reply.raw?.removeListener === "function") {
        reply.raw.removeListener("close", onRespClose);
      }
    }
  };
  app.post("/v1/responses", handleResponses);
  app.post("/responses", handleResponses);
}

