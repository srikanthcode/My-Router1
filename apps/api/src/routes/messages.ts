import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import {
  ApiError,
  formatMoney,
  requestCost,
  type ChatMessage,
  type Usage,
  type UsageSource,
  sanitizeModelOutput,
  resolvePromotionalCanonicalId,
  isDailyFreeEligible,
} from "@pro/shared";
import { cleanSpecialTokens, isChannelTokenToolCall } from "@pro/providers";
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
  type RouteCandidate,
  ModelProfileRegistry,
  ModelBehaviorEngine,
  isAgentOrStructuredRequest,
} from "@pro/routing";
import { probeQueue, acquireSlot, type QueueStatus } from "../lib/queue.js";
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
import {
  reserveBalance,
  settleReservation,
  releaseReservation,
  debitWallet,
  enforceSpendLimitsBeforeRequest,
} from "../lib/wallet.js";
import { getDb } from "@pro/database";
import { requests, requestAttempts, apiKeys, promotionalActivations, plans, subscriptions } from "@pro/database";
import { eq, sql, and, gt } from "drizzle-orm";
import { eventHub } from "../lib/events.js";
import { getFlag, getNumber } from "../lib/settings.js";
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

function countMessageTokens(messages: ChatMessage[]): number {
  let chars = 0;
  for (const m of messages) {
    if (typeof m.content === "string") chars += m.content.length;
    else if (Array.isArray(m.content)) {
      for (const p of m.content as Array<{ text?: string }>) {
        if (p.text) chars += p.text.length;
      }
    }
    chars += 8;
  }
  return Math.max(1, Math.ceil(chars / 4));
}

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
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
          });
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
    const inputTokens = countMessageTokens(canonical);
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
    let isFree = Boolean(ctx.model.isFree);
    const eligibleForReferralTokens =
      !coveredByProUnlimited && (await isModelEligibleForReferralTokens(slug, Boolean(ctx.model.isFree)));
    const stream = body.stream === true;
    let hasReservation = false;
    let fairUseFlagged = false;

    const inputTokens = countMessageTokens(canonicalMessages);
    const maxOut = Math.min(body.max_tokens ?? 4096, ctx.model.maxOutputTokens);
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
            await releaseSubscriptionAllowance({ allowanceId: allowanceIdUsed, userId: auth.user.id, requestId }).catch(() => {});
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
            await releaseSubscriptionAllowance({ allowanceId: allowanceIdUsed, userId: auth.user.id, requestId }).catch(() => {});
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
    } else if (!isFree) {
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

    const decision = routeRequest(candidates, {
      planSlug: plan.slug,
      fallbackEnabled,
      preferFree: isFree,
      requiresTools,
    });
    if (!decision) {
      if (freeTokensReserved > 0) await releaseDailyFreeTokens({ userId: auth.user.id, reservedTokens: freeTokensReserved }).catch(() => { });
      if (promoTokensReserved > 0) await releasePromotionalTokens({ userId: auth.user.id, reservedTokens: promoTokensReserved }).catch(() => { });
      if (allowanceIdUsed && allowanceReservedPaise > 0) await releaseSubscriptionAllowance({ allowanceId: allowanceIdUsed, userId: auth.user.id, requestId }).catch(() => { });
      if (hasReservation) await releaseReservation({ userId: auth.user.id, requestId }).catch(() => { });
      throw new ApiError("provider_unavailable", `All providers for '${ctx.model.name}' are currently unhealthy.`);
    }

    const adapterParams = {
      model: decision.primary.upstreamModelId,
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
      providerId: decision.primary.providerId,
      requestedModel: body.model,
      providerModel: decision.primary.upstreamModelId,
      endpoint: "/v1/messages",
      requestMethod: request.method,
      toolCount: convertedTools?.length ?? 0,
      fairUseFlagged,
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
        resolvedProvider: decision.primary.providerSlug,
        providerModel: decision.primary.upstreamModelId,
        retryCount: 0,
        completed: false,
      }),
      status: "queued",
      route: "direct",
      streaming: stream,
      isFree,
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
    }) => {
      const usage = params.usage;
      const usageSource = params.usageSource ?? "none";
      const totalActualTokens = usage.total_tokens || (usage.prompt_tokens + usage.completion_tokens);
      let cost = 0;

      if (params.errorCode) {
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

        if (allowanceIdUsed && coveredByMeteredPlan && (usage.prompt_tokens > 0 || usage.completion_tokens > 0)) {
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
              const d = await debitWallet({ userId: auth.user.id, amountPaise: allowSettle.spilloverPaidPaise, reference: requestId, idempotencyKey: `usage:${requestId}`, metadata: { model: slug, provider: params.providerSlug } });
              walletDeducted = d.deductedPaise;
            }
          } else if (hasReservation) {
            await releaseReservation({ userId: auth.user.id, requestId }).catch(() => { });
            hasReservation = false;
          }
          cost = allowSettle.allowanceDeductedPaise + walletDeducted;
        } else {
          if (promoTokensReserved > 0) {
          await releasePromotionalTokens({
            userId: auth.user.id,
            reservedTokens: promoTokensReserved,
          }).catch(() => { });
          promoTokensReserved = 0;
        }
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
            if (spilloverPaidTokens === 0) isFree = true;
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
            if (promoSettle.promoTokensSettled > 0 && spilloverPaidTokens === 0) isFree = true;
          } else if (promoTokensReserved > 0 && spilloverPaidTokens === 0) {
            await releasePromotionalTokens({ userId: auth.user.id, reservedTokens: promoTokensReserved }).catch(() => { });
          }
          if (spilloverPaidTokens > 0 && !isFree && (usage.prompt_tokens > 0 || usage.completion_tokens > 0)) {
            const feePercent = await getNumber("PLATFORM_FEE_PERCENT", 0);
            const paidRatio = spilloverPaidTokens / Math.max(1, totalActualTokens);
            cost = requestCost({
              inputTokens: Math.round(usage.prompt_tokens * paidRatio),
              outputTokens: Math.round(usage.completion_tokens * paidRatio),
              cachedInputTokens: Math.round(cachedIn * paidRatio),
              reasoningTokens: Math.round(reasoningOut * paidRatio),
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
              const debit = await debitWallet({ userId: auth.user.id, amountPaise: cost, reference: requestId, idempotencyKey: `usage:${requestId}`, metadata: { model: slug, provider: params.providerSlug } });
              cost = debit.deductedPaise;
            }
          } else if (hasReservation) {
            await releaseReservation({ userId: auth.user.id, requestId }).catch(() => { });
            hasReservation = false;
          }
        }
      }

      await db.update(requests).set({
        status: params.errorCode ? "error" : "success",
        httpStatus: params.errorCode ? 502 : 200,
        latencyMs: Date.now() - startedAt,
        ttftMs: params.ttftMs,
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

      if (auth.apiKey) {
        await db
          .update(apiKeys)
          .set({
            requestCount: sql`${apiKeys.requestCount} + 1`,
            spendPaise: sql`${apiKeys.spendPaise} + ${cost}`,
            lastUsedAt: new Date(),
          })
          .where(eq(apiKeys.id, auth.apiKey.id));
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

    const msgId = `msg_${requestId.replace(/^req_/, "").slice(0, 20)}`;

    // ── Non-streaming Anthropic Response ───────────────────────────────
    if (!stream) {
      let result: Awaited<ReturnType<typeof executeChat>>;
      try {
        result = await executeChat(decision, adapterParams, request.signal);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Upstream provider error.";
        await finalize({
          usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
          usageSource: "none",
          providerId: decision.primary.providerId,
          providerSlug: decision.primary.providerSlug,
          ttftMs: null,
          errorCode: err instanceof ApiError ? err.code : "provider_error",
          errorMessage: message,
        }).catch(() => { });
        throw err instanceof ApiError ? err : new ApiError("provider_unavailable", message);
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

    let usage: Usage = { prompt_tokens: countMessageTokens(canonicalMessages), completion_tokens: 0, total_tokens: 0 };
    let usageSource: UsageSource = "none";
    let ttftMs: number | null = null;
    let providerSlug = decision.primary.providerSlug;
    let outcomeProviderId: string | null = null;
    let nextBlockIndex = 0;
    let thinkingBlockIndex: number | null = null;
    let thinkingBlockStopped = false;
    let textBlockIndex: number | null = null;
    let textBlockStopped = false;
    const toolBlocks = new Map<number, { blockIndex: number; id: string; name: string }>();
    const blockedToolIndices = new Map<number, { name: string; args: string }>();
    let hasSeenTools = false;
    let hasUpstreamTools = false;
    let hasStreamedText = false;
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
        usage: { input_tokens: usage.prompt_tokens, output_tokens: 1 },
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

    try {
      let outcomeProviderModelId: string | undefined;
      let outcomeRetryCount = 0;
      const iterator = streamChat(decision, adapterParams, undefined, request.signal);
      while (true) {
        const step = await iterator.next();
        if (step.done) {
          const outcome = step.value;
          providerSlug = outcome.providerSlug;
          outcomeProviderId = outcome.providerId;
          outcomeProviderModelId = outcome.providerModelId;
          outcomeRetryCount = Math.max(0, outcome.attempts.length - 1);
          if (outcome.usage) usage = outcome.usage;
          if (outcome.finishReason === "length") stopReason = "max_tokens";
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
            sendEvent("content_block_delta", {
              type: "content_block_delta",
              index: textBlockIndex,
              delta: { type: "text_delta", text: deltaText },
            });
          }
        } else if (ev.type === "tool_call_delta") {
          if (ev.name !== undefined && isChannelTokenToolCall(ev.name)) {
            continue;
          }
          hasUpstreamTools = true;
          const tcIndex = typeof ev.index === "number" ? ev.index : 0;
          if (ev.name !== undefined && isUndeclaredPseudoTool(cleanSpecialTokens(ev.name), declaredToolNames)) {
            blockedToolIndices.set(tcIndex, { name: cleanSpecialTokens(ev.name), args: ev.arguments ? cleanSpecialTokens(ev.arguments) : "" });
            continue;
          }
          const blocked = blockedToolIndices.get(tcIndex);
          if (blocked) {
            if (ev.arguments !== undefined) blocked.args += cleanSpecialTokens(ev.arguments);
            continue;
          }
          if (ttftMs === null) ttftMs = Date.now() - startedAt;
          hasSeenTools = true;
          stopReason = "tool_use";
          closeOpenTextAndThinking();

          let toolBlock = toolBlocks.get(tcIndex);
          if (!toolBlock) {
            const blockIndex = nextBlockIndex++;
            toolBlock = {
              blockIndex,
              id: ev.id || `toolu_${randomBytes(8).toString("hex")}`,
              name: cleanSpecialTokens(ev.name || "tool") || "tool",
            };
            toolBlocks.set(tcIndex, toolBlock);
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
          }

          if (ev.arguments) {
            sendEvent("content_block_delta", {
              type: "content_block_delta",
              index: toolBlock.blockIndex,
              delta: {
                type: "input_json_delta",
                partial_json: cleanSpecialTokens(ev.arguments),
              },
            });
          }
        } else if (ev.type === "usage") {
          usage = ev.usage;
          usageSource = ev.usageSource;
        }
      }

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

      sendEvent("message_delta", {
        type: "message_delta",
        delta: { stop_reason: stopReason, stop_sequence: null },
        usage: { output_tokens: Math.max(1, usage.completion_tokens) },
      });
      sendEvent("message_stop", { type: "message_stop" });

      await finalize({
        usage,
        usageSource,
        providerId: outcomeProviderId ?? decision.primary.providerId,
        providerSlug,
        providerModelId: outcomeProviderModelId,
        retryCount: outcomeRetryCount,
        providerReturnedToolCalls: hasUpstreamTools,
        toolCallsPreserved: hasSeenTools,
        ttftMs,
      });
      res.end();
    } catch (err) {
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
      const message = err instanceof Error ? err.message : "Upstream provider error.";
      sendEvent("error", { type: "error", error: { type: "api_error", message } });
      await finalize({ usage, usageSource, providerId: decision.primary.providerId, providerSlug, retryCount: Math.max(0, failedAttempts.length - 1), ttftMs, errorCode: "provider_error", errorMessage: message }).catch(() => { });
      res.end();
    }
  };

  app.post("/v1/messages", handleMessages);
  // Bare /messages alias for Claude Code / SDK compatibility. Registered
  // directly (not via app.inject) so SSE streams incrementally.
  app.post("/messages", handleMessages);

  app.post("/v1/messages/count_tokens", handleCountTokens);
  app.post("/messages/count_tokens", handleCountTokens);
};
