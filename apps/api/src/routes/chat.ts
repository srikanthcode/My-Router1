import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { and, desc, eq, gt, sql } from "drizzle-orm";
import { apiKeys, getDb, modelProviders, models, plans, promotionalActivations, providers, requestAttempts, requests, subscriptions } from "@pro/database";
import { ApiError, requestCost, env, formatMoney, type ChatMessage, type Usage, type UsageSource, applyPersonaToMessages, sanitizeModelOutput, resolvePromotionalCanonicalId, isDailyFreeEligible, resolveDailyFreeEligibleId } from "@pro/shared";
import { estimateTokens, isChannelTokenToolCall, cleanSpecialTokens } from "@pro/providers";
import { routeRequest, ModelProfileRegistry, ModelBehaviorEngine, CodingIntentDetector, isAgentOrStructuredRequest } from "@pro/routing";
import { getActiveAstra } from "../lib/auth.js";
import { authenticateRequest, enforceRateLimits } from "../lib/request-auth.js";
import { consumeFreeQuota } from "../lib/freequota.js";
import { reserveDailyFreeTokens, settleDailyFreeTokens, releaseDailyFreeTokens, resolveConfiguredFreeModelSlug } from "../lib/daily-entitlement.js";
import {
  isModelEligibleForReferralTokens,
  releasePromotionalTokens,
  reservePromotionalTokens,
  settlePromotionalTokens,
} from "../lib/referral.js";
import {
  getActiveSubscriptionState,
  isModelCoveredByPlan,
  isModelCoveredByProUnlimited,
  checkProFairUse,
  reserveSubscriptionAllowance,
  settleSubscriptionAllowance,
  releaseSubscriptionAllowance,
} from "../lib/subscription.js";
import { convertResponsesPayloadToChat, ChatSseToResponsesTranslator, buildNonStreamingResponseObject } from "../lib/responses-translator.js";
import { acquireSlot, probeQueue, releaseSlot, type QueueStatus } from "../lib/queue.js";
import { assertAffordable, debitWallet, reserveBalance, settleReservation, releaseReservation, enforceSpendLimitsBeforeRequest } from "../lib/wallet.js";
import { eventHub } from "../lib/events.js";
import { extractHints, executeChat, hydrateCandidates, loadModelContext, resolveAutoModel, resolveModelInput, streamChat } from "../lib/pipeline.js";
import { getFlag, getNumber } from "../lib/settings.js";
import { getUsdToInrRate, resolveEffectivePricing } from "../lib/pricing.js";
import { getModelDetail, listModels } from "../lib/catalog.js";
import { buildRequestDiagnosticTrace } from "../lib/diagnostics.js";
import { extractDeclaredToolNames, extractTextFromSuppressedToolArgs, filterNonStreamingToolCalls, isUndeclaredPseudoTool } from "../lib/tool-guard.js";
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

function countMessageTokens(messages: ChatMessage[]): number {
  let chars = 0;
  for (const m of messages) {
    if (typeof m.content === "string") chars += m.content.length;
    else if (Array.isArray(m.content)) for (const p of m.content) if (p.text) chars += p.text.length;
    chars += 8;
  }
  return Math.max(1, Math.ceil(chars / 4));
}

function newRequestId(): string {
  return `req_${randomBytes(12).toString("hex")}`;
}

export async function chatRoutes(app: FastifyInstance) {
  // ── OpenAI-compatible model discovery ───────────────────────────────
  // Do not return a hard-coded five-model list here: coding clients call this
  // endpoint to populate their model selector. Returning an incomplete list
  // made configured models appear unavailable, while the old detail endpoint
  // misleadingly returned Pro Router Nova for every unknown model ID.
  app.get("/v1/models", async (_request, reply) => {
    const catalog = await listModels({ limit: 200, sort: "popularity" });
    const data = catalog.items.map((model) => {
      const caps = model.capabilities;
      const toolCalling = Boolean(caps?.toolCalls);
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
        id: model.slug,
        object: "model" as const,
        created: Math.floor(new Date(model.createdAt).getTime() / 1000) || Math.floor(Date.now() / 1000),
        owned_by: model.providerSlug || "prorouter",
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
        reply.header("Access-Control-Allow-Origin", "*");
        return reply.send({
          id: profile.id,
          object: "model",
          created: Math.floor(Date.now() / 1000),
          owned_by: "openai",
          name: profile.name,
          context_window: profile.contextWindow,
          context_length: profile.contextWindow,
          max_output_tokens: profile.maxOutputTokens,
          max_completion_tokens: profile.maxOutputTokens,
          supported_parameters: [
            "tools",
            "tool_choice",
            "temperature",
            "top_p",
            "max_tokens",
            "max_completion_tokens",
            "stream",
            "response_format",
          ],
          capabilities: {
            streaming: profile.capabilities.streaming === "supported",
            tool_calls: profile.capabilities.tool_calling === "supported",
            vision: profile.capabilities.vision === "supported",
            reasoning: profile.capabilities.reasoning === "supported",
            json_mode: true,
          },
        });
      }
      return reply.code(404).send({
        error: { message: `The model '${id}' does not exist or is not configured.`, type: "invalid_request_error", code: "model_not_found" },
      });
    }
    const model = detail.model;
    const caps = model.capabilities as unknown as Record<string, unknown> | undefined;
    const toolCalling = caps?.tool_calling !== false && caps?.tools !== false;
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
        "tools",
        "tool_choice",
        "temperature",
        "top_p",
        "max_tokens",
        "max_completion_tokens",
        "stream",
        "response_format",
      ],
      capabilities: {
        tool_calls: toolCalling,
        streaming: true,
        reasoning: Boolean(caps?.reasoning),
        vision: Boolean(caps?.vision),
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

    const candidates = await hydrateCandidates(ctx.model.id, resolved.forcedProvider, {
      tools: requiresTools,
      reasoning: Boolean(ctx.caps?.reasoning),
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

    const configuredFreeModelSlug = await resolveConfiguredFreeModelSlug(slug);
    const coveredByProUnlimited =
      subState.isProUnlimited && isModelCoveredByProUnlimited(slug, subState.eligibleModels);
    const coveredByMeteredPlan =
      !coveredByProUnlimited &&
      subState.hasMeteredAllowance &&
      Boolean(subState.allowance?.allowanceId) &&
      isModelCoveredByPlan(slug, subState.eligibleModels);

    let freeTokensReserved = 0;
    let promoTokensReserved = 0;
    let allowanceIdUsed: string | null = null;
    let allowanceReservedPaise = 0;
    let hasReservation = false;
    let fairUseFlagged = false;
    let isFree = Boolean(ctx.model.isFree);
    const eligibleForReferralTokens =
      !coveredByProUnlimited && (await isModelEligibleForReferralTokens(slug, Boolean(ctx.model.isFree)));

    const inputTokens = countMessageTokens(messages);
    const maxOut = Math.min(body.max_tokens ?? body.max_completion_tokens ?? 4096, ctx.model.maxOutputTokens);
    const estimatedTotalTokens = inputTokens + maxOut;

    if (coveredByMeteredPlan && subState.allowance) {
      const feePercent = await getNumber("PLATFORM_FEE_PERCENT", 0);
      const estPaise = Math.max(
        1,
        requestCost({
          inputTokens,
          outputTokens: maxOut,
          inputPricePerMillion: effectivePricing.pricing.inputPerMillion,
          outputPricePerMillion: effectivePricing.pricing.outputPerMillion,
          cachedInputPricePerMillion: effectivePricing.pricing.cachedInputPerMillion,
          platformFeePercent: feePercent,
        }),
      );
      const allowRes = await reserveSubscriptionAllowance({
        allowanceId: subState.allowance.allowanceId,
        userId: auth.user.id,
        requestId,
        amountPaise: estPaise,
      });
      allowanceIdUsed = subState.allowance.allowanceId;
      allowanceReservedPaise = allowRes.reservedPaise;

      if (allowRes.spilloverPaise > 0) {
        if (!subState.allowWalletOverage) {
          if (allowanceReservedPaise > 0) {
            await releaseSubscriptionAllowance({ allowanceId: allowanceIdUsed, userId: auth.user.id, requestId }).catch(() => { });
            allowanceReservedPaise = 0;
          }
          throw new ApiError(
            "insufficient_balance",
            `Your ${subState.planName} monthly allowance (${formatMoney(subState.allowance.budgetPaise)}) is exhausted (${formatMoney(subState.allowance.remainingPaise)} remaining). Authorize wallet overage in Dashboard → Subscriptions or recharge your wallet to continue.`,
          );
        }
        try {
          await enforceSpendLimitsBeforeRequest({ userId: auth.user.id, apiKey: auth.apiKey, estimatedPaise: allowRes.spilloverPaise });
          await reserveBalance({ userId: auth.user.id, requestId, amountPaise: allowRes.spilloverPaise });
          hasReservation = true;
        } catch (resErr) {
          if (allowanceReservedPaise > 0) {
            await releaseSubscriptionAllowance({ allowanceId: allowanceIdUsed, userId: auth.user.id, requestId }).catch(() => { });
            allowanceReservedPaise = 0;
          }
          throw resErr;
        }
      }
      isFree = false;
    } else if (coveredByProUnlimited) {
      const fairUse = await checkProFairUse({
        userId: auth.user.id,
        fairUse: subState.fairUsePolicy,
        estimatedInputTokens: inputTokens,
        requestedMaxTokens: maxOut,
      });
      fairUseFlagged = fairUse.fairUseFlagged;
      isFree = true;
    } else if (configuredFreeModelSlug) {
      const freeRes = await reserveDailyFreeTokens({
        userId: auth.user.id,
        modelSlug: configuredFreeModelSlug,
        estimatedTokens: estimatedTotalTokens,
      });
      freeTokensReserved = freeRes.reservedTokens;

      let remainingTokens = freeRes.spilloverTokens;
      if (remainingTokens > 0 && eligibleForReferralTokens) {
        const promoRes = await reservePromotionalTokens({
          userId: auth.user.id,
          estimatedTokens: remainingTokens,
        });
        promoTokensReserved = promoRes.reservedTokens;
        remainingTokens = promoRes.spilloverTokens;
      }

      if (remainingTokens > 0) {
        const spilloverRatio = remainingTokens / Math.max(1, estimatedTotalTokens);
        const feePercent = await getNumber("PLATFORM_FEE_PERCENT", 0);
        const totalEstimated = requestCost({
          inputTokens,
          outputTokens: maxOut,
          inputPricePerMillion: effectivePricing.pricing.inputPerMillion,
          outputPricePerMillion: effectivePricing.pricing.outputPerMillion,
          cachedInputPricePerMillion: effectivePricing.pricing.cachedInputPerMillion,
          platformFeePercent: feePercent,
        });
        const spilloverCost = Math.ceil(totalEstimated * spilloverRatio);
        try {
          await enforceSpendLimitsBeforeRequest({ userId: auth.user.id, apiKey: auth.apiKey, estimatedPaise: spilloverCost });
          await reserveBalance({ userId: auth.user.id, requestId, amountPaise: spilloverCost });
          hasReservation = true;
        } catch (resErr) {
          await releaseDailyFreeTokens({
            userId: auth.user.id,
            modelSlug: configuredFreeModelSlug,
            reservedTokens: freeTokensReserved,
          });
          freeTokensReserved = 0;
          if (promoTokensReserved > 0) {
            await releasePromotionalTokens({ userId: auth.user.id, reservedTokens: promoTokensReserved });
            promoTokensReserved = 0;
          }
          if (resErr instanceof ApiError && resErr.code === "insufficient_balance") {
            throw new ApiError(
              "free_quota_exceeded",
              `Daily free quota (${freeRes.dailyLimit.toLocaleString()} tokens/day across your selected free models, currently '${configuredFreeModelSlug}') exhausted for this account. Resets daily at 00:00 IST (${freeRes.timezone}). Upgrade your plan or recharge your wallet (from ₹1) to continue.`,
              { retryAfter: 3600 },
            );
          }
          throw resErr;
        }
        isFree = false;
      } else {
        isFree = true;
      }
    } else if (isFree) {
      const modelLimitsRow = ctx.limits;
      const quota = await consumeFreeQuota(auth.user.id, {
        perMinute: plan.freeRpm,
        perHour: (modelLimitsRow?.perHour ?? 30) * plan.freeRpm,
        perDay: (modelLimitsRow?.perDay ?? 200) * plan.freeRpm,
      });
      if (!quota.allowed) {
        throw new ApiError("free_quota_exceeded", `Free ${quota.window} quota reached (${quota.limit}). Upgrade your plan or add wallet credits to continue.`, { retryAfter: quota.retryAfterSec });
      }
    } else {
      let remainingTokensToBill = estimatedTotalTokens;
      if (eligibleForReferralTokens) {
        const promoRes = await reservePromotionalTokens({
          userId: auth.user.id,
          estimatedTokens: estimatedTotalTokens,
        });
        promoTokensReserved = promoRes.reservedTokens;
        remainingTokensToBill = promoRes.spilloverTokens;
      }

      if (remainingTokensToBill > 0) {
        // Paid model (or partial spillover beyond promotional tokens): enforce limits + reserve balance before upstream dispatch
        const spilloverRatio = remainingTokensToBill / Math.max(1, estimatedTotalTokens);
        const feePercent = await getNumber("PLATFORM_FEE_PERCENT", 0);
        const totalEstimated = requestCost({
          inputTokens,
          outputTokens: maxOut,
          inputPricePerMillion: effectivePricing.pricing.inputPerMillion,
          outputPricePerMillion: effectivePricing.pricing.outputPerMillion,
          cachedInputPricePerMillion: effectivePricing.pricing.cachedInputPerMillion,
          platformFeePercent: feePercent,
        });
        const estimated = Math.ceil(totalEstimated * spilloverRatio);
        try {
          await enforceSpendLimitsBeforeRequest({ userId: auth.user.id, apiKey: auth.apiKey, estimatedPaise: estimated });
          await reserveBalance({ userId: auth.user.id, requestId, amountPaise: estimated });
          hasReservation = true;
        } catch (err) {
          if (promoTokensReserved > 0) {
            await releasePromotionalTokens({ userId: auth.user.id, reservedTokens: promoTokensReserved });
            promoTokensReserved = 0;
          }
          throw err;
        }
        isFree = false;
      } else {
        isFree = true;
      }
    }

    const stream = body.stream === true;
    let queueWaitMs = 0;
    let acquired = false;
    let acquiredKey = "";
    let slotServiceStart = 0;
    let sseStarted = false;

    eventHub.publish(auth.user.id, "usage.request.started", {
      requestId,
      model: slug,
      stream,
    });

    // Routing (§11)
    const decision = routeRequest(candidates, {
      planSlug: plan.slug,
      fallbackEnabled,
      preferFree: isFree,
      requiresTools,
    });
    if (!decision) {
      if (freeTokensReserved > 0) await releaseDailyFreeTokens({ userId: auth.user.id, modelSlug: configuredFreeModelSlug ?? slug, reservedTokens: freeTokensReserved }).catch(() => { });
      if (promoTokensReserved > 0) await releasePromotionalTokens({ userId: auth.user.id, reservedTokens: promoTokensReserved }).catch(() => { });
      if (allowanceIdUsed && allowanceReservedPaise > 0) await releaseSubscriptionAllowance({ allowanceId: allowanceIdUsed, userId: auth.user.id, requestId }).catch(() => { });
      if (hasReservation) await releaseReservation({ userId: auth.user.id, requestId }).catch(() => { });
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
    let effectiveMessages = messages as unknown as ChatMessage[];
    if (!isAgentRequest && !hasClientSystemPrompt && isCodingTask) {
      const intent = CodingIntentDetector.detectIntent(messages as unknown as ChatMessage[]);
      const directive = CodingIntentDetector.buildCodingDirective(intent);
      effectiveMessages = [
        { role: "system", content: directive } as ChatMessage,
        ...messages as unknown as ChatMessage[],
      ];
    }

    const adapterParams = {
      model: decision.primary.upstreamModelId,
      // Pass client messages verbatim (with coding directive when client system prompt is absent)
      messages: effectiveMessages,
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

    let billingSource: "free_tier" | "promotional_tokens" | "subscription_allowance" | "wallet_overage" | "wallet" =
      promoTokensReserved > 0 ? "promotional_tokens" : isFree ? "free_tier" : "wallet";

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
      const billEstimated = usageSource === "estimated" ? await getFlag("BILL_ESTIMATED_USAGE", false) : false;
      let cost = 0;
      const totalActualTokens = usage.total_tokens || (usage.prompt_tokens + usage.completion_tokens);

      if (params.errorCode) {
        // Failed request: release free tokens, subscription allowance, and wallet reservations
        if (freeTokensReserved > 0) {
          await releaseDailyFreeTokens({
            userId: auth.user.id,
            modelSlug: configuredFreeModelSlug ?? slug,
            reservedTokens: freeTokensReserved,
          }).catch(() => { });
          freeTokensReserved = 0;
        }
        if (promoTokensReserved > 0) {
          await releasePromotionalTokens({
            userId: auth.user.id,
            reservedTokens: promoTokensReserved,
          }).catch(() => { });
          promoTokensReserved = 0;
        }
        if (allowanceIdUsed && allowanceReservedPaise > 0) {
          await releaseSubscriptionAllowance({
            allowanceId: allowanceIdUsed,
            userId: auth.user.id,
            requestId,
          }).catch(() => { });
          allowanceReservedPaise = 0;
        }
        if (hasReservation) {
          await releaseReservation({ userId: auth.user.id, requestId }).catch(() => { });
          hasReservation = false;
        }
      } else {
        let spilloverPaidTokens = coveredByProUnlimited ? 0 : totalActualTokens;
        const cachedIn = usage.prompt_tokens_details?.cached_tokens ?? 0;
        const reasoningOut = usage.completion_tokens_details?.reasoning_tokens ?? 0;

        if (allowanceIdUsed && coveredByMeteredPlan && (usage.prompt_tokens > 0 || usage.completion_tokens > 0) && (usageSource === "upstream" || billEstimated)) {
          const feePercent = await getNumber("PLATFORM_FEE_PERCENT", 0);
          const actualPlanCost = requestCost({
            inputTokens: usage.prompt_tokens,
            outputTokens: usage.completion_tokens,
            cachedInputTokens: cachedIn,
            reasoningTokens: reasoningOut,
            inputPricePerMillion: effectivePricing.pricing.inputPerMillion,
            outputPricePerMillion: effectivePricing.pricing.outputPerMillion,
            cachedInputPricePerMillion: effectivePricing.pricing.cachedInputPerMillion,
            platformFeePercent: feePercent,
          });
          const allowSettle = await settleSubscriptionAllowance({
            allowanceId: allowanceIdUsed,
            userId: auth.user.id,
            requestId,
            actualAmountPaise: actualPlanCost,
            tokensUsed: totalActualTokens,
          });
          let walletDeducted = 0;
          if (allowSettle.spilloverPaidPaise > 0 && subState.allowWalletOverage) {
            if (hasReservation) {
              const s = await settleReservation({
                userId: auth.user.id,
                requestId,
                actualAmountPaise: allowSettle.spilloverPaidPaise,
                reference: requestId,
                metadata: { model: slug, provider: params.providerSlug, overageFor: subState.planSlug },
              });
              walletDeducted = s.deductedPaise;
              hasReservation = false;
            } else {
              const d = await debitWallet({
                userId: auth.user.id,
                amountPaise: allowSettle.spilloverPaidPaise,
                reference: requestId,
                idempotencyKey: `usage:${requestId}`,
                metadata: { model: slug, provider: params.providerSlug, overageFor: subState.planSlug },
              });
              walletDeducted = d.deductedPaise;
            }
          } else if (hasReservation) {
            await releaseReservation({ userId: auth.user.id, requestId }).catch(() => { });
            hasReservation = false;
          }
          cost = allowSettle.allowanceDeductedPaise + walletDeducted;
          billingSource = walletDeducted > 0 ? "wallet_overage" : "subscription_allowance";
        } else {
          if (allowanceIdUsed && allowanceReservedPaise > 0) {
            await releaseSubscriptionAllowance({ allowanceId: allowanceIdUsed, userId: auth.user.id, requestId }).catch(() => { });
          }

          if (freeTokensReserved > 0) {
            const settlement = await settleDailyFreeTokens({
              userId: auth.user.id,
              modelSlug: configuredFreeModelSlug ?? slug,
              reservedTokens: freeTokensReserved,
              actualTokens: totalActualTokens,
              inputTokens: usage.prompt_tokens,
              outputTokens: usage.completion_tokens,
            });
            spilloverPaidTokens = settlement.spilloverPaidTokens;
            if (spilloverPaidTokens === 0) {
              isFree = true;
            }
          }

          if (promoTokensReserved > 0 && spilloverPaidTokens > 0) {
            const promoSettle = await settlePromotionalTokens({
              userId: auth.user.id,
              requestId,
              reservedTokens: promoTokensReserved,
              actualTokens: spilloverPaidTokens,
              modelSlug: slug,
              providerSlug: params.providerSlug,
            });
            spilloverPaidTokens = promoSettle.spilloverPaidTokens;
            if (promoSettle.promoTokensSettled > 0 && spilloverPaidTokens === 0) {
              isFree = true;
              billingSource = "promotional_tokens";
            } else if (promoSettle.promoTokensSettled > 0) {
              billingSource = "wallet";
            }
          } else if (promoTokensReserved > 0 && spilloverPaidTokens === 0) {
            await releasePromotionalTokens({ userId: auth.user.id, reservedTokens: promoTokensReserved }).catch(() => { });
          }

          if (spilloverPaidTokens > 0 && !isFree && (usage.prompt_tokens > 0 || usage.completion_tokens > 0) && (usageSource === "upstream" || billEstimated)) {
            const feePercent = await getNumber("PLATFORM_FEE_PERCENT", 0);
            const paidRatio = spilloverPaidTokens / Math.max(1, totalActualTokens);
            const paidInput = Math.round(usage.prompt_tokens * paidRatio);
            const paidOutput = Math.round(usage.completion_tokens * paidRatio);
            const paidCached = Math.round(cachedIn * paidRatio);
            const paidReasoning = Math.round(reasoningOut * paidRatio);

            cost = requestCost({
              inputTokens: paidInput,
              outputTokens: paidOutput,
              cachedInputTokens: paidCached,
              reasoningTokens: paidReasoning,
              inputPricePerMillion: effectivePricing.pricing.inputPerMillion,
              outputPricePerMillion: effectivePricing.pricing.outputPerMillion,
              cachedInputPricePerMillion: effectivePricing.pricing.cachedInputPerMillion,
              platformFeePercent: feePercent,
            });

            if (hasReservation) {
              const settlement = await settleReservation({
                userId: auth.user.id,
                requestId,
                actualAmountPaise: cost,
                reference: requestId,
                metadata: { model: slug, provider: params.providerSlug },
              });
              cost = settlement.deductedPaise;
              hasReservation = false;
            } else {
              const debit = await debitWallet({
                userId: auth.user.id,
                amountPaise: cost,
                reference: requestId,
                idempotencyKey: `usage:${requestId}`,
                metadata: { model: slug, provider: params.providerSlug },
              });
              cost = debit.deductedPaise;
            }
          } else if (hasReservation) {
            await releaseReservation({ userId: auth.user.id, requestId }).catch(() => { });
            hasReservation = false;
          }
        }
      }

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
        providerModel: params.providerModelId ?? decision.primary.upstreamModelId,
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
          providerModel: params.providerModelId ?? decision.primary.upstreamModelId,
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
        // Queue for free models
        if (isFree) {
          const concurrency = ctx.limits?.concurrency ?? plan.concurrency;
          const slot = await acquireSlot(slug, concurrency, plan.queuePriority);
          acquired = true;
          acquiredKey = slug;
          queueWaitMs = slot.queueWaitMs;
          slotServiceStart = Date.now();
        }
        const result = await executeChat(decision, adapterParams, request.signal);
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
          const profile = ModelProfileRegistry.get(slug);
          let base = isAgentRequest
            ? result.content
            : sanitizeModelOutput(result.content, ctx.model.name);
          if (!base && extractedText) base = extractedText;
          if (profile) base = ModelBehaviorEngine.sanitizeOutput(base, profile);
          return base;
        })();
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
              tool_calls: hasToolCalls ? guardedToolCalls : undefined,
            }, finish_reason: normalizedFinishReason
          }],
          usage: result.usage,
          uno: {
            request_id: requestId,
            provider: result.providerSlug,
            route: decision.trace,
            queue_wait_ms: queueWaitMs,
            cost_paise: cost,
            is_free: isFree,
            billing_source: billingSource,
            usage_source: result.usageSource,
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
      if (isFree) {
        const status = probeQueue(slug, plan.queuePriority);
        if (emitQueueEvents) {
          write({ uno_queue: { model: slug, ...status, message: status.ready ? "Ready — instant response" : "Provider capacity limited" } });
        }
        const concurrency = ctx.limits?.concurrency ?? plan.concurrency;
        const slot = await acquireSlot(slug, concurrency, plan.queuePriority, (s: QueueStatus) => {
          if (emitQueueEvents) {
            write({ uno_queue: { model: slug, ...s, message: s.ready ? "Ready — instant response" : "Provider capacity limited" } });
          }
        });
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
      let providerSlug = decision.primary.providerSlug;
      let outcomeProviderId: string | null = null;
      let outcomeProviderModelId: string | undefined;
      let outcomeRetryCount = 0;
      // Keep long reasoning/tool-planning streams alive while the provider is
      // thinking. SSE comments are protocol-safe and are ignored by clients.
      const heartbeatTimer = setInterval(() => {
        if (!res.destroyed && !res.writableEnded) res.write(": keep-alive\n\n");
      }, 15_000);

      try {
        const outcome = await (async () => {
          const iterator = streamChat(decision, adapterParams, undefined, request.signal);
          while (true) {
            const step = await iterator.next();
            if (step.done) return step.value;
            const ev = step.value;
            if (ev.type === "start") {
              // Standard initial connection event
            } else if (ev.type === "delta") {
              if (ttftMs === null) ttftMs = Date.now() - startedAt;
              ensureRoleAnnouncement();
              const profile = ModelProfileRegistry.get(slug);
              let sanitizedText = isAgentRequest ? ev.text : sanitizeModelOutput(ev.text, ctx.model.name);
              if (profile) sanitizedText = ModelBehaviorEngine.sanitizeOutput(sanitizedText, profile);
              contentSoFar += sanitizedText;
              write(oaiChunk({ content: sanitizedText }));
            } else if (ev.type === "reasoning_delta") {
              ensureRoleAnnouncement();
              const profile = ModelProfileRegistry.get(slug);
              let sanitizedReasoning = isAgentRequest ? ev.text : sanitizeModelOutput(ev.text, ctx.model.name);
              if (profile) sanitizedReasoning = ModelBehaviorEngine.sanitizeOutput(sanitizedReasoning, profile);
              write(oaiChunk({ reasoning_content: sanitizedReasoning }));
            } else if (ev.type === "tool_call_delta") {
              if (ev.name !== undefined && isChannelTokenToolCall(ev.name)) {
                continue;
              }
              hasUpstreamToolCalls = true;
              const tcIdx = typeof ev.index === "number" ? ev.index : 0;
              if (ev.name !== undefined && isUndeclaredPseudoTool(cleanSpecialTokens(ev.name), declaredToolNames)) {
                blockedToolIndices.set(tcIdx, { name: cleanSpecialTokens(ev.name), args: ev.arguments ? cleanSpecialTokens(ev.arguments) : "" });
                continue;
              }
              const blocked = blockedToolIndices.get(tcIdx);
              if (blocked) {
                if (ev.arguments !== undefined) blocked.args += cleanSpecialTokens(ev.arguments);
                continue;
              }
              if (ttftMs === null) ttftMs = Date.now() - startedAt;
              ensureRoleAnnouncement();
              // Build tool_call delta preserving exact OpenAI SSE schema.
              // Only include fields that are actually present so agents can
              // distinguish name-initialization chunks from argument chunks.
              const tcFunc: Record<string, string> = {};
              if (ev.name !== undefined) {
                tcFunc.name = cleanSpecialTokens(ev.name);
                toolPayloadSoFar += tcFunc.name;
              }
              if (ev.arguments !== undefined) {
                tcFunc.arguments = cleanSpecialTokens(ev.arguments);
                toolPayloadSoFar += tcFunc.arguments;
              }
              const tcEntry: Record<string, unknown> = { index: ev.index, function: tcFunc };
              if (ev.id !== undefined) {
                tcEntry.id = ev.id;
                tcEntry.type = "function";
              }
              write(oaiChunk({ tool_calls: [tcEntry] }));
              hasSeenToolCalls = true;
            } else if (ev.type === "usage") {
              usage = ev.usage;
              usageSource = ev.usageSource;
            } else if (ev.type === "done") {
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
        const aborted = request.signal.aborted;
        const message = aborted
          ? "Client disconnected"
          : err instanceof ApiError
            ? err.message
            : "Upstream provider error.";
        if (!aborted) {
          write({ error: { code: "provider_error", message, request_id: requestId } });
        }
        await finalize({ usage, usageSource, providerId: decision.primary.providerId, providerSlug, retryCount, ttftMs, errorCode: aborted ? "client_aborted" : err instanceof ApiError ? err.code : "provider_error", errorMessage: message, httpStatus: aborted ? 499 : 502, status: "error" }).catch(() => undefined);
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
        const promptEst = countMessageTokens(messages);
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
        providerId: outcomeProviderId ?? decision.primary.providerId,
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
      write({ id: chunkId, object: "chat.completion.chunk", created, model: body.model || slug, choices: [], usage, uno: { request_id: requestId, provider: providerSlug, cost_paise: cost, is_free: isFree, queue_wait_ms: queueWaitMs, route: decision.trace, usage_source: usageSource } });
      res.write("data: [DONE]\n\n");
      res.end();
      return;
    } catch (err) {
      const retryCount = await recordFailedAttempts(err);
      const aborted = request.signal.aborted;
      const apiErr = err instanceof ApiError
        ? err
        : new ApiError("provider_error", aborted ? "Client disconnected" : "Upstream provider error.");
      if (sseStarted) {
        try {
          reply.raw.write(`data: ${JSON.stringify({ error: apiErr.toBody(requestId).error })}\n\n`);
          reply.raw.write("data: [DONE]\n\n");
          reply.raw.end();
        } catch {
          /* connection already gone */
        }
        await finalize({ usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 }, providerId: decision.primary.providerId, providerSlug: decision.primary.providerSlug, retryCount, ttftMs: null, errorCode: apiErr.code, errorMessage: apiErr.message, httpStatus: apiErr.status, status: "error" }).catch(() => undefined);
        return;
      }
      await finalize({ usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 }, providerId: decision.primary.providerId, providerSlug: decision.primary.providerSlug, retryCount, ttftMs: null, errorCode: apiErr.code, errorMessage: apiErr.message, httpStatus: apiErr.status, status: "error" }).catch(() => undefined);
      throw apiErr;
    } finally {
      if (hasReservation) {
        await releaseReservation({ userId: auth.user.id, requestId }).catch(() => { });
      }
      if (acquired) releaseSlot(acquiredKey, slotServiceStart ? Date.now() - slotServiceStart : 0);
    }
  };

  app.post("/v1/chat/completions", handleChatCompletions);
  // Bare /chat/completions (without /v1 prefix) for Claude Code and Cursor compatibility.
  // Registered directly (not via app.inject) so SSE streams incrementally.
  app.post("/chat/completions", handleChatCompletions);

  const forwardableHeaders = (raw: unknown): Record<string, string> => {
    const out: Record<string, string> = {};
    if (!raw || typeof raw !== "object") return out;
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      const lk = k.toLowerCase();
      if (lk === "content-length" || lk === "transfer-encoding" || lk === "host") continue;
      if (typeof v === "string") out[lk] = v;
    }
    return out;
  };

  // ── OpenAI Responses API (/v1/responses & /responses) for Codex & SDKs ──
  const handleResponses = async (request: FastifyRequest, reply: FastifyReply) => {
    const rawBody = (request.body && typeof request.body === "object"
      ? { ...(request.body as Record<string, unknown>) }
      : {}) as Record<string, unknown>;
    const normalizedPayload = convertResponsesPayloadToChat(rawBody);
    const requestedModel = String(normalizedPayload.model || "deepseek-v4.1-flash");

    if (normalizedPayload.stream !== true) {
      const res = await app.inject({
        method: "POST",
        url: "/v1/chat/completions",
        headers: {
          ...forwardableHeaders(request.headers),
          "x-prorouter-endpoint": "/v1/responses",
        },
        payload: normalizedPayload,
      });
      reply.code(res.statusCode);
      for (const [k, v] of Object.entries(res.headers)) {
        const lk = k.toLowerCase();
        if (v !== undefined && lk !== "content-length" && lk !== "transfer-encoding") {
          reply.header(k, v as string);
        }
      }
      if (res.statusCode >= 400) {
        return reply.send(res.rawPayload);
      }
      try {
        const chatJson = JSON.parse(res.rawPayload.toString("utf8")) as Record<string, any>;
        return reply.send(buildNonStreamingResponseObject(chatJson, newRequestId()));
      } catch {
        return reply.send(res.rawPayload);
      }
    }

    // Streaming: run the canonical chat handler in-process with a translating
    // sink so Responses clients receive deltas token-by-token instead of a
    // buffered blob at the end.
    const syntheticRequest = Object.create(request) as FastifyRequest;
    syntheticRequest.body = normalizedPayload;
    Object.defineProperty(syntheticRequest, "method", { value: "POST", configurable: true });
    syntheticRequest.headers = {
      ...request.headers,
      "x-prorouter-endpoint": "/v1/responses",
    };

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
      on() { return sink; },
      once() { return sink; },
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
  };
  app.post("/v1/responses", handleResponses);
  app.post("/responses", handleResponses);
}

