import { and, eq, sql } from "drizzle-orm";
import { dailyFreeTokenUsage, getDb } from "@pro/database";
import {
  DAILY_FREE_ALLOWANCE_TOKENS,
  DAILY_FREE_ELIGIBLE_MODELS,
  getNextUtcResetTime,
  getTodayUtcKey,
  resolveDailyFreeEligibleId,
} from "@pro/shared";
import { getNumber, getSetting } from "./settings.js";

export async function getDailyAllowanceLimit(): Promise<number> {
  return await getNumber("DAILY_FREE_TOKENS_ENTITLEMENT", DAILY_FREE_ALLOWANCE_TOKENS);
}

export async function getConfiguredFreeModels(): Promise<string[]> {
  const raw = await getSetting<unknown>("DAILY_FREE_ELIGIBLE_MODELS", [...DAILY_FREE_ELIGIBLE_MODELS]);
  if (Array.isArray(raw)) {
    const cleaned = raw.map((s) => String(s).trim().toLowerCase()).filter(Boolean);
    if (cleaned.length > 0) return cleaned;
  }
  if (typeof raw === "string") {
    const cleaned = raw.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    if (cleaned.length > 0) return cleaned;
  }
  return [...DAILY_FREE_ELIGIBLE_MODELS];
}

export async function resolveConfiguredFreeModelSlug(identifier: string): Promise<string | null> {
  const configured = await getConfiguredFreeModels();
  return resolveDailyFreeEligibleId(identifier, configured);
}

export interface DailyModelQuotaStatus {
  modelSlug: string;
  dailyLimit: number;
  inputTokens: number;
  outputTokens: number;
  tokensConsumed: number;
  tokensReserved: number;
  tokensRemaining: number;
  dayKey: string;
  nextResetAt: string;
}

export interface DailyQuotaStatus {
  dailyLimit: number;
  tokensConsumed: number;
  tokensReserved: number;
  tokensRemaining: number;
  dayKey: string;
  nextResetAt: string;
  perModel: DailyModelQuotaStatus[];
}

/**
 * Reads current daily quota status for the user (overall + per-model breakdown)
 * across all user API keys without making reservations.
 */
export async function getDailyFreeQuota(userId: string, modelSlug?: string): Promise<DailyQuotaStatus> {
  const db = await getDb();
  const dayKey = getTodayUtcKey();
  const dailyLimit = await getDailyAllowanceLimit();
  const configuredModels = modelSlug ? [modelSlug] : await getConfiguredFreeModels();

  const rows = await db
    .select()
    .from(dailyFreeTokenUsage)
    .where(and(eq(dailyFreeTokenUsage.userId, userId), eq(dailyFreeTokenUsage.dayKey, dayKey)));

  const rowMap = new Map(rows.map((r) => [r.modelSlug.toLowerCase(), r]));
  const nextResetAt = getNextUtcResetTime().toISOString();

  const perModel: DailyModelQuotaStatus[] = configuredModels.map((slug) => {
    const row = rowMap.get(slug.toLowerCase());
    const consumed = row?.tokensConsumed ?? 0;
    const reserved = row?.tokensReserved ?? 0;
    return {
      modelSlug: slug,
      dailyLimit,
      inputTokens: row?.inputTokens ?? 0,
      outputTokens: row?.outputTokens ?? 0,
      tokensConsumed: consumed,
      tokensReserved: reserved,
      tokensRemaining: Math.max(0, dailyLimit - consumed - reserved),
      dayKey,
      nextResetAt,
    };
  });

  const primarySlug = (modelSlug || configuredModels[0] || "deepseek-v4.1-flash").toLowerCase();
  const primary = perModel.find((m) => m.modelSlug.toLowerCase() === primarySlug) ?? perModel[0]!;

  return {
    dailyLimit: primary.dailyLimit,
    tokensConsumed: primary.tokensConsumed,
    tokensReserved: primary.tokensReserved,
    tokensRemaining: primary.tokensRemaining,
    dayKey,
    nextResetAt,
    perModel,
  };
}

/**
 * Atomically reserve free tokens from the user's per-model daily quota pool.
 * Uses a DB transaction with row lock (FOR UPDATE) so concurrent requests and
 * multiple API keys belonging to the same user cannot race past the daily cap.
 */
export async function reserveDailyFreeTokens(params: {
  userId: string;
  modelSlug?: string;
  estimatedTokens: number;
}): Promise<{
  modelSlug: string;
  reservedTokens: number;
  spilloverTokens: number;
  tokensRemaining: number;
  dailyLimit: number;
}> {
  const db = await getDb();
  const dayKey = getTodayUtcKey();
  const dailyLimit = await getDailyAllowanceLimit();
  const modelSlug = (params.modelSlug || "deepseek-v4.1-flash").trim().toLowerCase();

  return await db.transaction(async (tx: any) => {
    await tx.execute(sql`
      INSERT INTO daily_free_token_usage (user_id, model_slug, day_key, input_tokens, output_tokens, tokens_consumed, tokens_reserved, updated_at)
      VALUES (${params.userId}, ${modelSlug}, ${dayKey}, 0, 0, 0, 0, now())
      ON CONFLICT (user_id, model_slug, day_key) DO NOTHING
    `);

    const lockedRows = await tx
      .select({
        consumed: dailyFreeTokenUsage.tokensConsumed,
        reserved: dailyFreeTokenUsage.tokensReserved,
      })
      .from(dailyFreeTokenUsage)
      .where(
        and(
          eq(dailyFreeTokenUsage.userId, params.userId),
          eq(dailyFreeTokenUsage.modelSlug, modelSlug),
          eq(dailyFreeTokenUsage.dayKey, dayKey),
        ),
      )
      .for("update");

    const consumedBefore = lockedRows[0]?.consumed ?? 0;
    const reservedBefore = lockedRows[0]?.reserved ?? 0;
    const remainingBefore = Math.max(0, dailyLimit - consumedBefore - reservedBefore);
    const actualToReserve = Math.min(remainingBefore, Math.max(0, params.estimatedTokens));

    if (actualToReserve > 0) {
      await tx.execute(sql`
        UPDATE daily_free_token_usage
        SET
          tokens_reserved = tokens_reserved + ${actualToReserve},
          updated_at = now()
        WHERE user_id = ${params.userId}
          AND model_slug = ${modelSlug}
          AND day_key = ${dayKey}
      `);
    }

    return {
      modelSlug,
      reservedTokens: actualToReserve,
      spilloverTokens: Math.max(0, params.estimatedTokens - actualToReserve),
      tokensRemaining: Math.max(0, remainingBefore - actualToReserve),
      dailyLimit,
    };
  });
}

/**
 * Settles a reservation against actual token usage from the upstream provider.
 * Tracks input, output, and total tokens atomically inside a transaction.
 */
export async function settleDailyFreeTokens(params: {
  userId: string;
  modelSlug?: string;
  reservedTokens: number;
  actualTokens: number;
  inputTokens?: number;
  outputTokens?: number;
}): Promise<{
  freeTokensSettled: number;
  spilloverPaidTokens: number;
}> {
  const db = await getDb();
  const dayKey = getTodayUtcKey();
  const modelSlug = (params.modelSlug || "deepseek-v4.1-flash").trim().toLowerCase();

  const freeTokensSettled = Math.min(params.reservedTokens, Math.max(0, params.actualTokens));
  const spilloverPaidTokens = Math.max(0, params.actualTokens - freeTokensSettled);
  const ratio = params.actualTokens > 0 ? freeTokensSettled / params.actualTokens : 0;
  const freeInput = Math.round((params.inputTokens ?? 0) * ratio);
  const freeOutput = Math.round((params.outputTokens ?? 0) * ratio);

  await db.execute(sql`
    UPDATE daily_free_token_usage
    SET
      input_tokens = input_tokens + ${freeInput},
      output_tokens = output_tokens + ${freeOutput},
      tokens_consumed = tokens_consumed + ${freeTokensSettled},
      tokens_reserved = GREATEST(tokens_reserved - ${params.reservedTokens}, 0),
      updated_at = now()
    WHERE user_id = ${params.userId}
      AND model_slug = ${modelSlug}
      AND day_key = ${dayKey}
  `);

  return {
    freeTokensSettled,
    spilloverPaidTokens,
  };
}

/**
 * Releases reserved free tokens when a request fails or aborts before completion.
 */
export async function releaseDailyFreeTokens(params: {
  userId: string;
  modelSlug?: string;
  reservedTokens: number;
}): Promise<void> {
  if (params.reservedTokens <= 0) return;
  const db = await getDb();
  const dayKey = getTodayUtcKey();
  const modelSlug = (params.modelSlug || "deepseek-v4.1-flash").trim().toLowerCase();

  await db.execute(sql`
    UPDATE daily_free_token_usage
    SET
      tokens_reserved = GREATEST(tokens_reserved - ${params.reservedTokens}, 0),
      updated_at = now()
    WHERE user_id = ${params.userId}
      AND model_slug = ${modelSlug}
      AND day_key = ${dayKey}
  `).catch(() => {});
}
