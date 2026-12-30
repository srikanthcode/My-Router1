import {
  ApiError,
  formatMoney,
  isActive7DayUnlimitedModel,
  requestCost,
  type ChatMessage,
  type Usage,
  type UsageSource,
} from "@pro/shared";
import type { apiKeys, modelLimits } from "@pro/database";
import { consumeFreeQuota } from "./freequota.js";
import {
  releaseDailyFreeTokens,
  reserveDailyFreeTokens,
  resolveConfiguredFreeModelSlug,
  settleDailyFreeTokens,
} from "./daily-entitlement.js";
import {
  isModelEligibleForReferralTokens,
  releasePromotionalTokens,
  reservePromotionalTokens,
  settlePromotionalTokens,
} from "./referral.js";
import {
  checkProFairUse,
  isModelCoveredByPlan,
  isModelCoveredByProUnlimited,
  releaseSubscriptionAllowance,
  reserveSubscriptionAllowance,
  settleSubscriptionAllowance,
  type ActiveSubscriptionInfo,
} from "./subscription.js";
import {
  debitWallet,
  enforceSpendLimitsBeforeRequest,
  releaseReservation,
  reserveBalance,
  settleReservation,
} from "./wallet.js";
import { getFlag, getNumber } from "./settings.js";
import type { EffectivePricing } from "./pricing.js";

export type GatewayBillingSource =
  | "free_tier"
  | "promotional_tokens"
  | "subscription_allowance"
  | "wallet_overage"
  | "wallet";

export interface GatewayBillingState {
  userId: string;
  requestId: string;
  slug: string;
  configuredFreeModelSlug: string | null;
  coveredByProUnlimited: boolean;
  coveredByMeteredPlan: boolean;
  subState: ActiveSubscriptionInfo;
  effectivePricing: EffectivePricing;
  isFree: boolean;
  fairUseFlagged: boolean;
  freeTokensReserved: number;
  promoTokensReserved: number;
  allowanceIdUsed: string | null;
  allowanceReservedPaise: number;
  hasReservation: boolean;
  billingSource: GatewayBillingSource;
}

/**
 * Estimate token count for chat messages plus optional tool schemas and tool_calls.
 * Used for pre-request reservations, /v1/messages/count_tokens, and fallback usage estimation.
 */
export function countMessageTokens(messages: ChatMessage[], tools?: unknown[]): number {
  let chars = 0;
  for (const m of messages) {
    if (typeof m.content === "string") {
      chars += m.content.length;
    } else if (Array.isArray(m.content)) {
      for (const p of m.content as Array<{ text?: string; image_url?: { url?: string } }>) {
        if (p?.text) chars += p.text.length;
        else if (p?.image_url?.url) chars += 340; // ~85 tokens per image attachment
      }
    }
    if (Array.isArray(m.tool_calls) && m.tool_calls.length > 0) {
      chars += JSON.stringify(m.tool_calls).length;
    }
    if (m.name) chars += m.name.length;
    if (m.tool_call_id) chars += m.tool_call_id.length;
    chars += 8;
  }
  if (Array.isArray(tools) && tools.length > 0) {
    chars += JSON.stringify(tools).length;
  }
  return Math.max(1, Math.ceil(chars / 4));
}

export async function reserveGatewayBilling(params: {
  userId: string;
  apiKey: (typeof apiKeys.$inferSelect) | null;
  requestId: string;
  slug: string;
  modelIsFree: boolean;
  modelLimitsRow: typeof modelLimits.$inferSelect | null;
  subState: ActiveSubscriptionInfo;
  effectivePricing: EffectivePricing;
  inputTokens: number;
  maxOut: number;
}): Promise<GatewayBillingState> {
  const {
    userId,
    apiKey,
    requestId,
    slug,
    modelIsFree,
    modelLimitsRow,
    subState,
    effectivePricing,
    inputTokens,
    maxOut,
  } = params;

  const isUnlimited7DayPromo = isActive7DayUnlimitedModel(slug);
  const configuredFreeModelSlug = isUnlimited7DayPromo ? null : await resolveConfiguredFreeModelSlug(slug);
  const coveredByProUnlimited =
    isUnlimited7DayPromo ||
    (subState.isProUnlimited && isModelCoveredByProUnlimited(slug, subState.eligibleModels, subState.planSlug));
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
  let isFree = Boolean(modelIsFree);

  const eligibleForReferralTokens =
    !coveredByProUnlimited && (await isModelEligibleForReferralTokens(slug, Boolean(modelIsFree)));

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
      userId,
      requestId,
      amountPaise: estPaise,
    });
    allowanceIdUsed = subState.allowance.allowanceId;
    allowanceReservedPaise = allowRes.reservedPaise;

    if (allowRes.spilloverPaise > 0) {
      if (!subState.allowWalletOverage) {
        if (allowanceReservedPaise > 0) {
          await releaseSubscriptionAllowance({ allowanceId: allowanceIdUsed, userId, requestId }).catch(() => {});
          allowanceReservedPaise = 0;
        }
        throw new ApiError(
          "insufficient_balance",
          `Your ${subState.planName} monthly allowance (${formatMoney(subState.allowance.budgetPaise)}) is exhausted (${formatMoney(subState.allowance.remainingPaise)} remaining). Authorize wallet overage in Dashboard → Subscriptions or recharge your wallet to continue.`,
        );
      }
      try {
        await enforceSpendLimitsBeforeRequest({ userId, apiKey, estimatedPaise: allowRes.spilloverPaise });
        await reserveBalance({ userId, requestId, amountPaise: allowRes.spilloverPaise });
        hasReservation = true;
      } catch (resErr) {
        if (allowanceReservedPaise > 0) {
          await releaseSubscriptionAllowance({ allowanceId: allowanceIdUsed, userId, requestId }).catch(() => {});
          allowanceReservedPaise = 0;
        }
        throw resErr;
      }
    }
    isFree = false;
  } else if (isUnlimited7DayPromo) {
    isFree = true;
  } else if (coveredByProUnlimited) {
    const fairUse = await checkProFairUse({
      userId,
      fairUse: subState.fairUsePolicy,
      estimatedInputTokens: inputTokens,
      requestedMaxTokens: maxOut,
    });
    fairUseFlagged = fairUse.fairUseFlagged;
    isFree = true;
  } else if (configuredFreeModelSlug) {
    const freeRes = await reserveDailyFreeTokens({
      userId,
      modelSlug: configuredFreeModelSlug,
      estimatedTokens: estimatedTotalTokens,
    });
    freeTokensReserved = freeRes.reservedTokens;

    let remainingTokens = freeRes.spilloverTokens;
    if (remainingTokens > 0 && eligibleForReferralTokens) {
      const promoRes = await reservePromotionalTokens({
        userId,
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
        await enforceSpendLimitsBeforeRequest({ userId, apiKey, estimatedPaise: spilloverCost });
        await reserveBalance({ userId, requestId, amountPaise: spilloverCost });
        hasReservation = true;
      } catch (resErr) {
        await releaseDailyFreeTokens({
          userId,
          modelSlug: configuredFreeModelSlug,
          reservedTokens: freeTokensReserved,
        });
        freeTokensReserved = 0;
        if (promoTokensReserved > 0) {
          await releasePromotionalTokens({ userId, reservedTokens: promoTokensReserved });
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
    const quota = await consumeFreeQuota(userId, {
      perMinute: subState.freeRpm,
      perHour: (modelLimitsRow?.perHour ?? 30) * subState.freeRpm,
      perDay: (modelLimitsRow?.perDay ?? 200) * subState.freeRpm,
    });
    if (!quota.allowed) {
      throw new ApiError(
        "free_quota_exceeded",
        `Free ${quota.window} quota reached (${quota.limit}). Upgrade your plan or add wallet credits to continue.`,
        { retryAfter: quota.retryAfterSec },
      );
    }
  } else {
    let remainingTokensToBill = estimatedTotalTokens;
    if (eligibleForReferralTokens) {
      const promoRes = await reservePromotionalTokens({
        userId,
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
        await enforceSpendLimitsBeforeRequest({ userId, apiKey, estimatedPaise: estimated });
        await reserveBalance({ userId, requestId, amountPaise: estimated });
        hasReservation = true;
      } catch (err) {
        if (promoTokensReserved > 0) {
          await releasePromotionalTokens({ userId, reservedTokens: promoTokensReserved });
          promoTokensReserved = 0;
        }
        throw err;
      }
      isFree = false;
    } else {
      isFree = true;
    }
  }

  const billingSource: GatewayBillingSource =
    coveredByMeteredPlan || coveredByProUnlimited
      ? "subscription_allowance"
      : promoTokensReserved > 0
        ? "promotional_tokens"
        : isFree
          ? "free_tier"
          : "wallet";

  return {
    userId,
    requestId,
    slug,
    configuredFreeModelSlug,
    coveredByProUnlimited,
    coveredByMeteredPlan,
    subState,
    effectivePricing,
    isFree,
    fairUseFlagged,
    freeTokensReserved,
    promoTokensReserved,
    allowanceIdUsed,
    allowanceReservedPaise,
    hasReservation,
    billingSource,
  };
}

export async function releaseGatewayReservations(state: GatewayBillingState): Promise<void> {
  if (state.freeTokensReserved > 0) {
    await releaseDailyFreeTokens({
      userId: state.userId,
      modelSlug: state.configuredFreeModelSlug ?? state.slug,
      reservedTokens: state.freeTokensReserved,
    }).catch(() => {});
    state.freeTokensReserved = 0;
  }
  if (state.promoTokensReserved > 0) {
    await releasePromotionalTokens({
      userId: state.userId,
      reservedTokens: state.promoTokensReserved,
    }).catch(() => {});
    state.promoTokensReserved = 0;
  }
  if (state.allowanceIdUsed && state.allowanceReservedPaise > 0) {
    await releaseSubscriptionAllowance({
      allowanceId: state.allowanceIdUsed,
      userId: state.userId,
      requestId: state.requestId,
    }).catch(() => {});
    state.allowanceReservedPaise = 0;
  }
  if (state.hasReservation) {
    await releaseReservation({
      userId: state.userId,
      requestId: state.requestId,
    }).catch(() => {});
    state.hasReservation = false;
  }
}

export async function settleGatewayBilling(
  state: GatewayBillingState,
  params: {
    usage: Usage;
    usageSource: UsageSource;
    providerSlug: string;
    errorCode?: string;
  },
): Promise<{ costPaise: number }> {
  const { usage, usageSource, providerSlug, errorCode } = params;
  if (errorCode) {
    await releaseGatewayReservations(state);
    return { costPaise: 0 };
  }

  const billEstimated = usageSource === "estimated" ? await getFlag("BILL_ESTIMATED_USAGE", false) : false;
  const totalActualTokens = usage.total_tokens || (usage.prompt_tokens + usage.completion_tokens);
  const cachedIn = usage.prompt_tokens_details?.cached_tokens ?? 0;
  const reasoningOut = usage.completion_tokens_details?.reasoning_tokens ?? 0;
  let cost = 0;
  let spilloverPaidTokens = state.coveredByProUnlimited ? 0 : totalActualTokens;

  if (
    state.allowanceIdUsed &&
    state.coveredByMeteredPlan &&
    (usage.prompt_tokens > 0 || usage.completion_tokens > 0) &&
    (usageSource === "upstream" || billEstimated)
  ) {
    const feePercent = await getNumber("PLATFORM_FEE_PERCENT", 0);
    const actualPlanCost = requestCost({
      inputTokens: usage.prompt_tokens,
      outputTokens: usage.completion_tokens,
      cachedInputTokens: cachedIn,
      reasoningTokens: reasoningOut,
      inputPricePerMillion: state.effectivePricing.pricing.inputPerMillion,
      outputPricePerMillion: state.effectivePricing.pricing.outputPerMillion,
      cachedInputPricePerMillion: state.effectivePricing.pricing.cachedInputPerMillion,
      platformFeePercent: feePercent,
    });
    const allowSettle = await settleSubscriptionAllowance({
      allowanceId: state.allowanceIdUsed,
      userId: state.userId,
      requestId: state.requestId,
      actualAmountPaise: actualPlanCost,
      tokensUsed: totalActualTokens,
    });
    state.allowanceReservedPaise = 0;

    let walletDeducted = 0;
    if (allowSettle.spilloverPaidPaise > 0 && state.subState.allowWalletOverage) {
      if (state.hasReservation) {
        const s = await settleReservation({
          userId: state.userId,
          requestId: state.requestId,
          actualAmountPaise: allowSettle.spilloverPaidPaise,
          reference: state.requestId,
          metadata: { model: state.slug, provider: providerSlug, overageFor: state.subState.planSlug },
        });
        walletDeducted = s.deductedPaise;
        state.hasReservation = false;
      } else {
        const d = await debitWallet({
          userId: state.userId,
          amountPaise: allowSettle.spilloverPaidPaise,
          reference: state.requestId,
          idempotencyKey: `usage:${state.requestId}`,
          metadata: { model: state.slug, provider: providerSlug, overageFor: state.subState.planSlug },
        });
        walletDeducted = d.deductedPaise;
      }
    } else if (state.hasReservation) {
      await releaseReservation({ userId: state.userId, requestId: state.requestId }).catch(() => {});
      state.hasReservation = false;
    }

    cost = allowSettle.allowanceDeductedPaise + walletDeducted;
    state.billingSource = walletDeducted > 0 ? "wallet_overage" : "subscription_allowance";
    return { costPaise: cost };
  }

  if (state.allowanceIdUsed && state.allowanceReservedPaise > 0) {
    await releaseSubscriptionAllowance({
      allowanceId: state.allowanceIdUsed,
      userId: state.userId,
      requestId: state.requestId,
    }).catch(() => {});
    state.allowanceReservedPaise = 0;
  }

  if (state.freeTokensReserved > 0) {
    const settlement = await settleDailyFreeTokens({
      userId: state.userId,
      modelSlug: state.configuredFreeModelSlug ?? state.slug,
      reservedTokens: state.freeTokensReserved,
      actualTokens: totalActualTokens,
      inputTokens: usage.prompt_tokens,
      outputTokens: usage.completion_tokens,
    });
    state.freeTokensReserved = 0;
    spilloverPaidTokens = settlement.spilloverPaidTokens;
    if (spilloverPaidTokens === 0) {
      state.isFree = true;
    }
  }

  if (state.promoTokensReserved > 0 && spilloverPaidTokens > 0) {
    const promoSettle = await settlePromotionalTokens({
      userId: state.userId,
      requestId: state.requestId,
      reservedTokens: state.promoTokensReserved,
      actualTokens: spilloverPaidTokens,
      modelSlug: state.slug,
      providerSlug,
    });
    state.promoTokensReserved = 0;
    spilloverPaidTokens = promoSettle.spilloverPaidTokens;
    if (promoSettle.promoTokensSettled > 0 && spilloverPaidTokens === 0) {
      state.isFree = true;
      state.billingSource = "promotional_tokens";
    } else if (promoSettle.promoTokensSettled > 0) {
      state.billingSource = "wallet";
    }
  } else if (state.promoTokensReserved > 0 && spilloverPaidTokens === 0) {
    await releasePromotionalTokens({
      userId: state.userId,
      reservedTokens: state.promoTokensReserved,
    }).catch(() => {});
    state.promoTokensReserved = 0;
  }

  if (
    spilloverPaidTokens > 0 &&
    !state.isFree &&
    (usage.prompt_tokens > 0 || usage.completion_tokens > 0) &&
    (usageSource === "upstream" || billEstimated)
  ) {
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
      inputPricePerMillion: state.effectivePricing.pricing.inputPerMillion,
      outputPricePerMillion: state.effectivePricing.pricing.outputPerMillion,
      cachedInputPricePerMillion: state.effectivePricing.pricing.cachedInputPerMillion,
      platformFeePercent: feePercent,
    });

    if (state.hasReservation) {
      const settlement = await settleReservation({
        userId: state.userId,
        requestId: state.requestId,
        actualAmountPaise: cost,
        reference: state.requestId,
        metadata: { model: state.slug, provider: providerSlug },
      });
      cost = settlement.deductedPaise;
      state.hasReservation = false;
    } else {
      const debit = await debitWallet({
        userId: state.userId,
        amountPaise: cost,
        reference: state.requestId,
        idempotencyKey: `usage:${state.requestId}`,
        metadata: { model: state.slug, provider: providerSlug },
      });
      cost = debit.deductedPaise;
    }
  } else if (state.hasReservation) {
    await releaseReservation({ userId: state.userId, requestId: state.requestId }).catch(() => {});
    state.hasReservation = false;
  }

  return { costPaise: cost };
}
