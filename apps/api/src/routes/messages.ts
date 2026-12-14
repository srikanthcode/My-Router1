import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import {
  ApiError,
  type ChatMessage,
  type Usage,
  type UsageSource,
  sanitizeModelOutput,
} from "@pro/shared";
import { cleanSpecialTokens, cleanToolArgumentArtifacts, estimateTokens, isChannelTokenToolCall } from "@pro/providers";
import { authenticateRequest, enforceRateLimits } from "../lib/request-auth.js";
import {
  loadModelContext,
  hydrateCandidates,
  executeChat,
  streamChat,
  resolveModelInput,
} from "../lib/pipeline.js";
import {
  routeRequest,
  ModelProfileRegistry,
  ModelBehaviorEngine,
  isAgentOrStructuredRequest,
} from "@pro/routing";
import { acquireSlot, releaseSlot } from "../lib/queue.js";
import { getActiveSubscriptionState } from "../lib/subscription.js";
import {
  countMessageTokens,
  releaseGatewayReservations,
  reserveGatewayBilling,
  settleGatewayBilling,
} from "../lib/gateway-billing.js";
import { getDb } from "@pro/database";
import { requests, requestAttempts, apiKeys } from "@pro/database";
import { eq, sql } from "drizzle-orm";
import { eventHub } from "../lib/events.js";
import { getFlag } from "../lib/settings.js";
import { getUsdToInrRate, resolveEffectivePricing } from "../lib/pricing.js";
import { buildRequestDiagnosticTrace } from "../lib/diagnostics.js";
import { extractDeclaredToolNames, extractTextFromSuppressedToolArgs, filterNonStreamingToolCalls, isUndeclaredPseudoTool } from "../lib/tool-guard.js";
import { randomBytes } from "node:crypto";

const anthropicBodySchema = z.looseObject({
  model: z.string().min(1),
  messages: z.array(z.unknown()).min(1).max(500),
  system: z.union([z.string(), z.array(z.unknown())]).optional(),
  max_tokens: z.number().int().positive().optional(),
  stream: z.boolean().optional(),
  temperature: z.number().min(0).max(2).optional(),
  top_p: z.number().min(0).max(1).optional(),
  stop_sequences: z.array(z.string()).optional(),
  tools: z.array(z.unknown()).optional(),
  tool_choice: z.unknown().optional(),
});

function newRequestId(): string {
  return `req_${randomBytes(12).toString("hex")}`;
}

export function convertAnthropicToolsToOpenAI(tools?: unknown[]): unknown[] | undefined {
  if (!Array.isArray(tools) || tools.length === 0) return undefined;
  return tools.map((t: any) => {
    if (t?.type === "function" && t?.function) return t;
    return {
      type: "function",
      function: {
        name: t.name,
        description: t.description,
        parameters: t.input_schema || { type: "object", properties: {} },
      },
    };
  });
}

export function convertAnthropicToolChoiceToOpenAI(choice?: unknown): unknown {
  if (!choice) return undefined;
  if (typeof choice === "string") return choice;
  const c = choice as { type?: string; name?: string };
  if (c.type === "auto") return "auto";
  if (c.type === "any") return "required";
  if (c.type === "tool" && c.name) {
    return { type: "function", function: { name: c.name } };
  }
  return choice;
}

export function convertAnthropicMessagesToCanonical(
  messages: unknown[],
  system?: unknown
): ChatMessage[] {
  const result: ChatMessage[] = [];

  let systemText = "";
  if (typeof system === "string") {
    systemText = system;
  } else if (Array.isArray(system)) {
    systemText = system
      .map((s: any) => (typeof s === "string" ? s : s?.text || ""))
      .filter(Boolean)
      .join("\n");
  }
  if (systemText.trim()) {
    result.push({ role: "system", content: systemText.trim() });
  }

  for (const m of messages as any[]) {
    const rawRole = m?.role === "assistant" ? "assistant" : "user";
    const rawContent = m?.content;

    if (typeof rawContent === "string") {
      result.push({ role: rawRole, content: rawContent });
      continue;
    }

    if (Array.isArray(rawContent)) {
      let accumulatedText = "";
      const contentParts: Array<{ type: string;[key: string]: unknown }> = [];
      let hasMediaBlock = false;
      const toolCalls: any[] = [];

      for (const block of rawContent) {
        if (!block || typeof block !== "object") continue;
        if (block.type === "text" && typeof block.text === "string") {
          accumulatedText += (accumulatedText ? "\n" : "") + block.text;
          contentParts.push({ type: "text", text: block.text });
        } else if (block.type === "image" && block.source) {
          hasMediaBlock = true;
          const url =
            block.source.type === "url"
              ? block.source.url
              : block.source.data
                ? `data:${block.source.media_type || "image/png"};base64,${block.source.data}`
                : "";
          if (url) contentParts.push({ type: "image_url", image_url: { url } });
        } else if (block.type === "tool_use") {
          toolCalls.push({
            id: block.id || `toolu_${randomBytes(8).toString("hex")}`,
            type: "function",
            function: {
              name: block.name,
              arguments: typeof block.input === "string" ? block.input : JSON.stringify(block.input || {}),
            },
          });
        } else if (block.type === "tool_result") {
          const content = typeof block.content === "string"
            ? block.content
            : Array.isArray(block.content)
              ? block.content.map((c: any) => (typeof c === "string" ? c : c?.text || "")).join("\n")
              : JSON.stringify(block.content || "");
          result.push({
            role: "tool",
            tool_call_id: block.tool_use_id,
            content,
            ...(typeof block.is_error === "boolean" ? { is_error: block.is_error } : {}),
          } as any);
        }
      }

      if (rawRole === "assistant") {
        if (toolCalls.length > 0 || accumulatedText) {
          result.push({
            role: "assistant",
            content: accumulatedText || null,
            tool_calls: toolCalls.length > 0 ? toolCalls : undefined,
          } as any);
        }
      } else if (hasMediaBlock || accumulatedText) {
        result.push({ role: "user", content: hasMediaBlock ? (contentParts as any) : accumulatedText });
      }
    }
  }

  return result;
}

export const messagesRoutes: FastifyPluginAsync = async (app) => {
  // ── Anthropic Token Counting ─────────────────────────────────────────
  const handleCountTokens = async (request: FastifyRequest, reply: FastifyReply) => {
    const auth = await authenticateRequest(request);
    enforceRateLimits(request, auth);
    const body = anthropicBodySchema.parse(request.body);
    const canonical = convertAnthropicMessagesToCanonical(body.messages, body.system);
    const convertedTools = convertAnthropicToolsToOpenAI(body.tools);
    const inputTokens = countMessageTokens(canonical, convertedTools);
    reply.header("Access-Control-Allow-Origin", "*");
    return reply.send({ input_tokens: inputTokens });
  };

  // ── Anthropic Messages Endpoint ──────────────────────────────────────
  const handleMessages = async (request: FastifyRequest, reply: FastifyReply) => {
    const requestId = (request as { requestId?: string }).requestId || newRequestId();
    reply.header("x-request-id", requestId);
    reply.header("Access-Control-Allow-Origin", "*");
    const startedAt = Date.now();

    const auth = await authenticateRequest(request);
    enforceRateLimits(request, auth);

    const body = anthropicBodySchema.parse(request.body);
    const canonicalMessages = convertAnthropicMessagesToCanonical(body.messages, body.system);
    const convertedTools = convertAnthropicToolsToOpenAI(body.tools);
    const convertedToolChoice = convertAnthropicToolChoiceToOpenAI(body.tool_choice);

    const resolved = await resolveModelInput(body.model);
    let slug = resolved.slug;
    if (resolved.auto) {
      slug = "claude-sonnet";
    }

    const ctx = await loadModelContext(slug);
    if (!ctx) throw new ApiError("model_not_found", `Model '${body.model}' not found.`);
    if (ctx.model.status !== "active") throw new ApiError("model_not_found", `Model '${slug}' is not available.`);

    const pricingStatus = ctx.pricingStatus || "approved";
    if (pricingStatus === "pricing_pending" && auth.user.role !== "admin") {
      throw new ApiError(
        "pricing_pending",
        `Pricing pending administrative review for model '${ctx.model.name}'.`
      );
    }

    const effectivePricing = resolveEffectivePricing(ctx.model, ctx.pricing, ctx.tier, await getUsdToInrRate());

    if (auth.apiKey?.allowedModels?.length && !auth.apiKey.allowedModels.includes(slug)) {
      throw new ApiError("forbidden", "This API key is not permitted to use the requested model.");
    }

    const requiresTools = Boolean(convertedTools && convertedTools.length > 0);
    const declaredToolNames = extractDeclaredToolNames(convertedTools as unknown[] | undefined);
    if (requiresTools && ctx.caps && !ctx.caps.toolCalls) {
      throw new ApiError(
        "invalid_request",
        `Model '${ctx.model.name}' (${slug}) does not support native tool/function calling. Select a tool-capable model such as 'deepseek-v4.1-flash' or 'qwen3.8-27b'.`,
      );
    }

    const candidates = await hydrateCandidates(ctx.model.id, resolved.forcedProvider, {
      tools: requiresTools,
      reasoning: Boolean(ctx.caps?.reasoning),
    });

    if (candidates.length === 0) {
      if (requiresTools) {
        throw new ApiError("provider_unavailable", `No configured upstream provider for '${ctx.model.name}' is marked as supporting native tool calls.`);
      }
      throw new ApiError("provider_unavailable", `No providers are configured for '${ctx.model.name}'.`);
    }

    const db = await getDb();
    const subState = await getActiveSubscriptionState(auth.user.id);
    const plan = {
      slug: subState.planSlug,
      freeRpm: subState.freeRpm,
      concurrency: subState.concurrency,
      queuePriority: subState.queuePriority,
    };

    const fallbackEnabled = await getFlag("provider_fallback", true);
    const isAgentRequest = requiresTools || isAgentOrStructuredRequest(request, request.body as Record<string, unknown>);
    const stream = body.stream === true;

    const inputTokens = countMessageTokens(canonicalMessages, convertedTools);
    const maxOut = Math.min(body.max_tokens ?? 4096, ctx.model.maxOutputTokens);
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

      decision = routeRequest(candidates, {
        planSlug: plan.slug,
        fallbackEnabled,
        preferFree: billing.isFree,
        requiresTools,
      });
      if (!decision) {
        await releaseGatewayReservations(billing);
        throw new ApiError("provider_unavailable", `All providers for '${ctx.model.name}' are currently unhealthy.`);
      }

      const activeDecision = decision;

      const adapterParams = {
        model: activeDecision.primary.upstreamModelId,
        messages: canonicalMessages,
        stream,
        temperature: body.temperature,
        topP: body.top_p,
        maxTokens: body.max_tokens,
        stop: body.stop_sequences,
        tools: convertedTools,
        toolChoice: convertedToolChoice,
        raw: request.body as never,
      };

      await db.insert(requests).values({
        id: requestId,
        userId: auth.user.id,
        apiKeyId: auth.apiKey?.id ?? null,
        modelId: ctx.model.id,
        providerId: activeDecision.primary.providerId,
        requestedModel: body.model,
        providerModel: activeDecision.primary.upstreamModelId,
        endpoint: "/v1/messages",
        requestMethod: request.method,
        toolCount: convertedTools?.length ?? 0,
        fairUseFlagged: billing.fairUseFlagged,
        diagnosticTrace: buildRequestDiagnosticTrace({
          requestId,
          endpoint: "/v1/messages",
          toolsReceived: requiresTools,
          toolsForwarded: Boolean(convertedTools && convertedTools.length > 0),
          providerReturnedToolCalls: false,
          toolCallsPreserved: false,
          streaming: stream,
          usageSource: "none",
          toolCount: convertedTools?.length ?? 0,
          toolChoice: convertedToolChoice,
          resolvedProvider: activeDecision.primary.providerSlug,
          providerModel: activeDecision.primary.upstreamModelId,
          retryCount: 0,
          completed: false,
        }),
        status: "queued",
        route: "direct",
        streaming: stream,
        isFree: billing.isFree,
        usageSource: "none",
        ip: request.ip,
      });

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
            endpoint: "/v1/messages",
            toolsReceived: requiresTools,
            toolsForwarded: Boolean(convertedTools && convertedTools.length > 0),
            providerReturnedToolCalls: Boolean(params.providerReturnedToolCalls),
            toolCallsPreserved: Boolean(params.toolCallsPreserved),
            streaming: stream,
            usageSource,
            toolCount: convertedTools?.length ?? 0,
            toolChoice: convertedToolChoice,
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
          await db
            .update(apiKeys)
            .set({
              requestCount: sql`${apiKeys.requestCount} + 1`,
              spendPaise: sql`${apiKeys.spendPaise} + ${cost}`,
              lastUsedAt: new Date(),
            })
            .where(eq(apiKeys.id, auth.apiKey.id))
            .catch(() => {});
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

      const msgId = `msg_${requestId.replace(/^req_/, "").slice(0, 20)}`;

      // ── Non-streaming Anthropic Response ───────────────────────────────
      if (!stream) {
        if (billing.isFree) {
          const concurrency = ctx.limits?.concurrency ?? plan.concurrency;
          const slot = await acquireSlot(slug, concurrency, plan.queuePriority, undefined, abortController.signal);
          acquired = true;
          acquiredKey = slug;
          queueWaitMs = slot.queueWaitMs;
          slotServiceStart = Date.now();
        }
        let result: Awaited<ReturnType<typeof executeChat>>;
        try {
          result = await executeChat(activeDecision, adapterParams, abortController.signal);
        } catch (err) {
          const retryCount = await recordFailedAttempts(err);
          const aborted = abortController.signal.aborted;
          const message = aborted ? "Client disconnected" : err instanceof Error ? err.message : "Upstream provider error.";
          await finalize({
            usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
            usageSource: "none",
            providerId: activeDecision.primary.providerId,
            providerSlug: activeDecision.primary.providerSlug,
            retryCount,
            ttftMs: null,
            errorCode: aborted ? "client_aborted" : err instanceof ApiError ? err.code : "provider_error",
            errorMessage: message,
            httpStatus: aborted ? 499 : 502,
            status: "error",
          }).catch(() => {});
          throw err instanceof ApiError ? err : new ApiError("provider_unavailable", message);
        }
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
          }).catch(() => undefined);
        }
        const rawToolCalls = (result.toolCalls || []) as any[];
        const { kept: guardedToolCalls, extractedText } = filterNonStreamingToolCalls(rawToolCalls, declaredToolNames);
        await finalize({
          usage: result.usage,
          usageSource: result.usageSource,
          providerId: result.providerId,
          providerSlug: result.providerSlug,
          providerModelId: result.providerModelId,
          retryCount: Math.max(0, result.attempts.length - 1),
          providerReturnedToolCalls: rawToolCalls.length > 0,
          toolCallsPreserved: guardedToolCalls.length > 0,
          ttftMs: null,
        });

        const contentBlocks: any[] = [];
        if (result.reasoningContent) {
          contentBlocks.push({ type: "thinking", thinking: result.reasoningContent });
        }
        let sanitizedContent = isAgentRequest
          ? result.content
          : sanitizeModelOutput(result.content, ctx.model.name);
        if (!sanitizedContent && extractedText) sanitizedContent = extractedText;
        if (sanitizedContent) {
          contentBlocks.push({ type: "text", text: sanitizedContent });
        }
        for (const tc of guardedToolCalls) {
          let parsedInput = {};
          try {
            parsedInput = typeof tc.function?.arguments === "string" ? JSON.parse(tc.function.arguments) : (tc.function?.arguments || {});
          } catch { }
          contentBlocks.push({
            type: "tool_use",
            id: tc.id || `toolu_${randomBytes(8).toString("hex")}`,
            name: tc.function?.name || "tool",
            input: parsedInput,
          });
        }

        let stopReason = "end_turn";
        if (contentBlocks.some((b) => b.type === "tool_use") || result.finishReason === "tool_calls") {
          stopReason = "tool_use";
        } else if (result.finishReason === "length") {
          stopReason = "max_tokens";
        }

        return reply.send({
          id: msgId,
          type: "message",
          role: "assistant",
          model: body.model || slug,
          content: contentBlocks,
          stop_reason: stopReason,
          stop_sequence: null,
          usage: {
            input_tokens: result.usage.prompt_tokens,
            output_tokens: result.usage.completion_tokens,
          },
        });
      }

      // ── Streaming Anthropic SSE Response ───────────────────────────────
      reply.hijack();
      sseStarted = true;
      const res = reply.raw;
      res.writeHead(200, {
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-cache, no-transform",
        connection: "keep-alive",
        "x-request-id": requestId,
        "access-control-allow-origin": "*",
      });

      const sendEvent = (event: string, data: unknown) => {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      };

      if (billing.isFree) {
        const concurrency = ctx.limits?.concurrency ?? plan.concurrency;
        const slot = await acquireSlot(slug, concurrency, plan.queuePriority, undefined, abortController.signal);
        acquired = true;
        acquiredKey = slug;
        queueWaitMs = slot.queueWaitMs;
        slotServiceStart = Date.now();
      }

      const initialPromptTokens = countMessageTokens(canonicalMessages, convertedTools);
      let usage: Usage = { prompt_tokens: initialPromptTokens, completion_tokens: 0, total_tokens: 0 };
      let usageSource: UsageSource = "none";
      let ttftMs: number | null = null;
      let providerSlug = activeDecision.primary.providerSlug;
      let outcomeProviderId: string | null = null;
      let nextBlockIndex = 0;
      let thinkingBlockIndex: number | null = null;
      let thinkingBlockStopped = false;
      let textBlockIndex: number | null = null;
      let textBlockStopped = false;
      const toolBlocks = new Map<number, { blockIndex: number; id: string; name: string }>();
      const blockedToolIndices = new Map<number, { name: string; args: string }>();
      const channelBlockedIndices = new Set<number>();
      const pendingToolStarts = new Map<number, { id?: string; chunks: string[] }>();
      let hasSeenTools = false;
      let hasUpstreamTools = false;
      let hasStreamedText = false;
      let textSoFar = "";
      let thinkingSoFar = "";
      let toolPayloadSoFar = "";
      let stopReason = "end_turn";

      sendEvent("message_start", {
        type: "message_start",
        message: {
          id: msgId,
          type: "message",
          role: "assistant",
          model: body.model || slug,
          content: [],
          stop_reason: null,
          stop_sequence: null,
          usage: { input_tokens: initialPromptTokens, output_tokens: 1 },
        },
      });

      const closeOpenTextAndThinking = () => {
        if (thinkingBlockIndex !== null && !thinkingBlockStopped) {
          thinkingBlockStopped = true;
          sendEvent("content_block_stop", { type: "content_block_stop", index: thinkingBlockIndex });
        }
        if (textBlockIndex !== null && !textBlockStopped) {
          textBlockStopped = true;
          sendEvent("content_block_stop", { type: "content_block_stop", index: textBlockIndex });
        }
      };

      const openAndFlushToolBlock = (
        tcIndex: number,
        toolName: string,
        id?: string,
        bufferedArgs: string[] = [],
        currentArgs?: string,
      ) => {
        if (ttftMs === null) ttftMs = Date.now() - startedAt;
        hasSeenTools = true;
        stopReason = "tool_use";
        closeOpenTextAndThinking();

        const blockIndex = nextBlockIndex++;
        const resolvedName = toolName || "tool";
        const toolBlock = {
          blockIndex,
          id: id || `toolu_${randomBytes(8).toString("hex")}`,
          name: resolvedName,
        };
        toolBlocks.set(tcIndex, toolBlock);
        toolPayloadSoFar += resolvedName;

        sendEvent("content_block_start", {
          type: "content_block_start",
          index: toolBlock.blockIndex,
          content_block: {
            type: "tool_use",
            id: toolBlock.id,
            name: toolBlock.name,
            input: {},
          },
        });

        const combinedArgs = bufferedArgs.join("") + (currentArgs ?? "");
        if (combinedArgs) {
          toolPayloadSoFar += combinedArgs;
          sendEvent("content_block_delta", {
            type: "content_block_delta",
            index: toolBlock.blockIndex,
            delta: {
              type: "input_json_delta",
              partial_json: combinedArgs,
            },
          });
        }
      };

      const heartbeatTimer = setInterval(() => {
        if (!res.destroyed && !res.writableEnded) res.write(": keep-alive\n\n");
      }, 15_000);

      try {
        let outcomeProviderModelId: string | undefined;
        let outcomeRetryCount = 0;
        const iterator = streamChat(activeDecision, adapterParams, undefined, abortController.signal);
        while (true) {
          const step = await iterator.next();
          if (step.done) {
            const outcome = step.value;
            providerSlug = outcome.providerSlug;
            outcomeProviderId = outcome.providerId;
            outcomeProviderModelId = outcome.providerModelId;
            outcomeRetryCount = Math.max(0, outcome.attempts.length - 1);
            if (outcome.usage && (outcome.usage.total_tokens > 0 || outcome.usageSource !== "none")) {
              usage = outcome.usage;
              usageSource = outcome.usageSource;
            }
            if (outcome.finishReason === "length") stopReason = "max_tokens";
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
              }).catch(() => undefined);
            }
            break;
          }

          const ev = step.value;
          if (ev.type === "reasoning_delta" && ev.text) {
            if (ttftMs === null) ttftMs = Date.now() - startedAt;
            if (thinkingBlockIndex === null) {
              thinkingBlockIndex = nextBlockIndex++;
              sendEvent("content_block_start", {
                type: "content_block_start",
                index: thinkingBlockIndex,
                content_block: { type: "thinking", thinking: "" },
              });
            }
            thinkingSoFar += ev.text;
            sendEvent("content_block_delta", {
              type: "content_block_delta",
              index: thinkingBlockIndex,
              delta: { type: "thinking_delta", thinking: ev.text },
            });
          } else if (ev.type === "delta" && ev.text) {
            if (ttftMs === null) ttftMs = Date.now() - startedAt;
            if (thinkingBlockIndex !== null && !thinkingBlockStopped) {
              thinkingBlockStopped = true;
              sendEvent("content_block_stop", { type: "content_block_stop", index: thinkingBlockIndex });
            }
            if (textBlockIndex === null) {
              textBlockIndex = nextBlockIndex++;
              sendEvent("content_block_start", {
                type: "content_block_start",
                index: textBlockIndex,
                content_block: { type: "text", text: "" },
              });
            }
            const deltaText = isAgentRequest ? ev.text : sanitizeModelOutput(ev.text, ctx.model.name);
            if (deltaText) {
              hasStreamedText = true;
              textSoFar += deltaText;
              sendEvent("content_block_delta", {
                type: "content_block_delta",
                index: textBlockIndex,
                delta: { type: "text_delta", text: deltaText },
              });
            }
          } else if (ev.type === "tool_call_delta") {
            const tcIndex = typeof ev.index === "number" ? ev.index : 0;
            const cleanedArgs = ev.arguments !== undefined ? cleanToolArgumentArtifacts(ev.arguments) : undefined;

            if (ev.name !== undefined) {
              const cleanedName = cleanSpecialTokens(ev.name);
              if (
                isChannelTokenToolCall(ev.name, { declaredToolNames }) ||
                isChannelTokenToolCall(cleanedName, { declaredToolNames })
              ) {
                channelBlockedIndices.add(tcIndex);
                pendingToolStarts.delete(tcIndex);
                continue;
              }
              hasUpstreamTools = true;
              if (isUndeclaredPseudoTool(cleanedName, declaredToolNames)) {
                const pending = pendingToolStarts.get(tcIndex);
                pendingToolStarts.delete(tcIndex);
                const prevArgs = pending ? pending.chunks.join("") : "";
                blockedToolIndices.set(tcIndex, { name: cleanedName, args: prevArgs + (cleanedArgs ?? "") });
                continue;
              }
              const pending = pendingToolStarts.get(tcIndex);
              pendingToolStarts.delete(tcIndex);
              const existingBlock = toolBlocks.get(tcIndex);
              if (!existingBlock) {
                openAndFlushToolBlock(tcIndex, cleanedName, pending?.id ?? ev.id, pending?.chunks ?? [], cleanedArgs);
              } else if (cleanedArgs) {
                toolPayloadSoFar += cleanedArgs;
                sendEvent("content_block_delta", {
                  type: "content_block_delta",
                  index: existingBlock.blockIndex,
                  delta: { type: "input_json_delta", partial_json: cleanedArgs },
                });
              }
            } else {
              if (channelBlockedIndices.has(tcIndex)) {
                continue;
              }
              const blocked = blockedToolIndices.get(tcIndex);
              if (blocked) {
                if (cleanedArgs !== undefined) blocked.args += cleanedArgs;
                continue;
              }
              const existingBlock = toolBlocks.get(tcIndex);
              if (existingBlock) {
                hasUpstreamTools = true;
                if (cleanedArgs) {
                  toolPayloadSoFar += cleanedArgs;
                  sendEvent("content_block_delta", {
                    type: "content_block_delta",
                    index: existingBlock.blockIndex,
                    delta: {
                      type: "input_json_delta",
                      partial_json: cleanedArgs,
                    },
                  });
                }
              } else {
                // Buffer chunk 1 until ev.name arrives so blocked pseudo-tools / channel tokens cannot leak ev.id
                hasUpstreamTools = true;
                let pending = pendingToolStarts.get(tcIndex);
                if (!pending) {
                  pending = { id: ev.id, chunks: [] };
                  pendingToolStarts.set(tcIndex, pending);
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
          }
        }
        clearInterval(heartbeatTimer);

        for (const [pendingIdx, pending] of pendingToolStarts.entries()) {
          openAndFlushToolBlock(pendingIdx, "tool", pending.id, pending.chunks);
        }
        pendingToolStarts.clear();

        if (!hasStreamedText && blockedToolIndices.size > 0) {
          for (const blocked of blockedToolIndices.values()) {
            const extracted = extractTextFromSuppressedToolArgs(blocked.args);
            if (extracted) {
              if (textBlockIndex === null) {
                textBlockIndex = nextBlockIndex++;
                sendEvent("content_block_start", {
                  type: "content_block_start",
                  index: textBlockIndex,
                  content_block: { type: "text", text: "" },
                });
              }
              hasStreamedText = true;
              textSoFar += extracted;
              sendEvent("content_block_delta", {
                type: "content_block_delta",
                index: textBlockIndex,
                delta: { type: "text_delta", text: extracted },
              });
              break;
            }
          }
        }

        closeOpenTextAndThinking();
        for (const tb of toolBlocks.values()) {
          sendEvent("content_block_stop", { type: "content_block_stop", index: tb.blockIndex });
        }

        if (hasSeenTools) {
          stopReason = "tool_use";
        } else if (stopReason === "tool_use") {
          stopReason = "end_turn";
        }

        if (usage.total_tokens === 0 || (usage.completion_tokens === 0 && usageSource === "none")) {
          const completionEst = Math.max(1, estimateTokens(textSoFar + thinkingSoFar + toolPayloadSoFar));
          const promptEst = usage.prompt_tokens > 0 ? usage.prompt_tokens : initialPromptTokens;
          usage = {
            prompt_tokens: promptEst,
            completion_tokens: completionEst,
            total_tokens: promptEst + completionEst,
          };
          usageSource = "estimated";
        }

        sendEvent("message_delta", {
          type: "message_delta",
          delta: { stop_reason: stopReason, stop_sequence: null },
          usage: { output_tokens: Math.max(1, usage.completion_tokens) },
        });
        sendEvent("message_stop", { type: "message_stop" });

        await finalize({
          usage,
          usageSource,
          providerId: outcomeProviderId ?? activeDecision.primary.providerId,
          providerSlug,
          providerModelId: outcomeProviderModelId,
          retryCount: outcomeRetryCount,
          providerReturnedToolCalls: hasUpstreamTools,
          toolCallsPreserved: hasSeenTools,
          ttftMs,
        });
        res.end();
      } catch (err) {
        clearInterval(heartbeatTimer);
        const retryCount = await recordFailedAttempts(err);
        const aborted = abortController.signal.aborted;
        const message = aborted
          ? "Client disconnected"
          : err instanceof ApiError
            ? err.message
            : err instanceof Error
              ? err.message
              : "Upstream provider error.";
        if (!aborted) {
          try {
            sendEvent("error", { type: "error", error: { type: "api_error", message } });
          } catch {
            /* connection already gone */
          }
        }
        await finalize({
          usage,
          usageSource,
          providerId: activeDecision.primary.providerId,
          providerSlug,
          retryCount,
          ttftMs,
          errorCode: aborted ? "client_aborted" : err instanceof ApiError ? err.code : "provider_error",
          errorMessage: message,
          httpStatus: aborted ? 499 : 502,
          status: "error",
        }).catch(() => {});
        try {
          res.end();
        } catch {
          /* connection already gone */
        }
      }
    } catch (err) {
      if (!sseStarted && decision) {
        const retryCount = (err as { attempts?: unknown[] })?.attempts?.length
          ? Math.max(0, (err as { attempts: unknown[] }).attempts.length - 1)
          : 0;
        const aborted = abortController.signal.aborted;
        const message = aborted ? "Client disconnected" : err instanceof Error ? err.message : "Upstream provider error.";
        await db.update(requests).set({
          status: "error",
          httpStatus: aborted ? 499 : err instanceof ApiError ? err.status : 502,
          latencyMs: Date.now() - startedAt,
          queueWaitMs,
          retryCount,
          completedAt: new Date(),
          errorCode: aborted ? "client_aborted" : err instanceof ApiError ? err.code : "provider_error",
          errorMessage: message,
        }).where(eq(requests.id, requestId)).catch(() => undefined);
      }
      throw err;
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

  app.post("/v1/messages", handleMessages);
  // Bare /messages alias for Claude Code / SDK compatibility. Registered
  // directly (not via app.inject) so SSE streams incrementally.
  app.post("/messages", handleMessages);

  app.post("/v1/messages/count_tokens", handleCountTokens);
  app.post("/messages/count_tokens", handleCountTokens);
};
