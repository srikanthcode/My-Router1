import { and, desc, eq, gte, gt, ne, sql } from "drizzle-orm";
import { apiKeys, couponRedemptions, coupons, getDb, requests, walletReservations, wallets, walletTransactions } from "@pro/database";
import { ApiError, DAILY_QUOTA_TIMEZONE, formatMoney, getStartOfDayForTimezone, getTodayKeyForTimezone } from "@pro/shared";
import { eventHub } from "./events.js";

export interface CreditParams {
  userId: string;
  amountPaise: number;
  type: "topup" | "refund" | "promotional" | "gift" | "adjustment";
  reference?: string;
  idempotencyKey?: string;
  metadata?: Record<string, unknown>;
}

async function ensureWallet(tx: any, userId: string) {
  await tx.insert(wallets).values({ userId, balancePaise: 0 }).onConflictDoNothing({ target: wallets.userId });
}

/**
 * Execute wallet credit inside an existing DB transaction so callers can update
 * purchase/fulfillment tables atomically in the exact same transaction.
 */
export async function creditWalletInTx(
  tx: any,
  params: CreditParams,
): Promise<{ balancePaise: number; transactionId: string; deduped: boolean }> {
  if (params.amountPaise <= 0) throw new ApiError("invalid_request", "Credit amount must be positive");
  if (params.idempotencyKey) {
    const existing = await tx
      .select()
      .from(walletTransactions)
      .where(eq(walletTransactions.idempotencyKey, params.idempotencyKey));
    if (existing.length > 0) {
      const w = await tx.select().from(wallets).where(eq(wallets.userId, params.userId));
      return { balancePaise: w[0]?.balancePaise ?? 0, transactionId: existing[0].id, deduped: true };
    }
  }
  await ensureWallet(tx, params.userId);
  const [row] = await tx
    .update(wallets)
    .set({ balancePaise: sql`${wallets.balancePaise} + ${params.amountPaise}`, updatedAt: new Date() })
    .where(eq(wallets.userId, params.userId))
    .returning();
  const balance = row.balancePaise;
  const [txRow] = await tx
    .insert(walletTransactions)
    .values({
      userId: params.userId,
      type: params.type,
      amountPaise: params.amountPaise,
      balanceAfterPaise: balance,
      reference: params.reference,
      idempotencyKey: params.idempotencyKey,
      metadata: params.metadata ?? {},
    })
    .returning();
  return { balancePaise: balance, transactionId: txRow.id, deduped: false };
}

/**
 * Credit a wallet inside a DB transaction with an immutable ledger entry (§48).
 * Idempotency-Key prevents double-crediting (§55).
 * Automatically broadcasts real-time wallet updates.
 */
export async function creditWallet(
  params: CreditParams,
): Promise<{ balancePaise: number; transactionId: string; deduped: boolean }> {
  if (params.amountPaise <= 0) throw new ApiError("invalid_request", "Credit amount must be positive");
  const db = await getDb();
  let res: { balancePaise: number; transactionId: string; deduped: boolean };
  try {
    res = await db.transaction(async (tx: any) => creditWalletInTx(tx, params));
  } catch (err) {
    if (!isUniqueViolation(err) || !params.idempotencyKey) throw err;
    res = await db.transaction(async (tx: any) => creditWalletInTx(tx, params));
  }

  if (!res.deduped) {
    eventHub.publish(params.userId, "wallet.balance.updated", {
      balancePaise: res.balancePaise,
      balanceFormatted: formatMoney(res.balancePaise),
      currency: "INR",
    });
    eventHub.publish(params.userId, "ledger.entry.created", {
      type: params.type,
      amountPaise: params.amountPaise,
      balanceAfterPaise: res.balancePaise,
      reference: params.reference,
    });
  }

  return res;
}

export interface DebitParams {
  userId: string;
  amountPaise: number;
  type?: "usage" | "refund" | "adjustment";
  reference?: string;
  idempotencyKey?: string;
  metadata?: Record<string, unknown>;
  /** Balance floor held by other active reservations that this debit must not consume. */
  protectedFloorPaise?: number;
}

/**
 * Debit usage or refund clawback inside an existing transaction. The wallet row
 * is locked so the recorded deduction always matches the actual balance change.
 */
export async function debitWithinTx(
  tx: any,
  params: DebitParams,
): Promise<{
  balancePaise: number;
  deductedPaise: number;
  transactionId: string | null;
  deduped: boolean;
}> {
  const amount = Math.max(0, Math.round(params.amountPaise));
  if (amount === 0) {
    const rows = await tx.select().from(wallets).where(eq(wallets.userId, params.userId));
    return { balancePaise: rows[0]?.balancePaise ?? 0, deductedPaise: 0, transactionId: null, deduped: false };
  }
  if (params.idempotencyKey) {
    const existing = await tx
      .select()
      .from(walletTransactions)
      .where(eq(walletTransactions.idempotencyKey, params.idempotencyKey));
    if (existing.length > 0) {
      const w = await tx.select().from(wallets).where(eq(wallets.userId, params.userId));
      return {
        balancePaise: w[0]?.balancePaise ?? 0,
        deductedPaise: Math.max(0, -existing[0].amountPaise),
        transactionId: existing[0].id,
        deduped: true,
      };
    }
  }
  await ensureWallet(tx, params.userId);
  const locked = await tx
    .select()
    .from(wallets)
    .where(eq(wallets.userId, params.userId))
    .for("update");
  const oldBalance: number = locked[0]?.balancePaise ?? 0;
  const protectedFloor = Math.max(0, Math.round(params.protectedFloorPaise ?? 0));
  const spendableBalance = Math.max(0, oldBalance - protectedFloor);
  const deducted = Math.min(amount, spendableBalance);
  if (deducted === 0) {
    return { balancePaise: oldBalance, deductedPaise: 0, transactionId: null, deduped: false };
  }
  const balance = oldBalance - deducted;
  await tx
    .update(wallets)
    .set({ balancePaise: balance, updatedAt: new Date() })
    .where(eq(wallets.userId, params.userId));
  const [txRow] = await tx
    .insert(walletTransactions)
    .values({
      userId: params.userId,
      type: params.type ?? "usage",
      amountPaise: -deducted,
      balanceAfterPaise: balance,
      reference: params.reference,
      idempotencyKey: params.idempotencyKey,
      metadata: { ...(params.metadata ?? {}), requested: amount, shortfall: amount - deducted },
    })
    .returning();
  return {
    balancePaise: balance,
    deductedPaise: deducted,
    transactionId: txRow.id,
    deduped: false,
  };
}

/**
 * Debit usage from the wallet. Never overdraws: the balance is clamped at 0
 * and the ledger records the ACTUAL amount deducted.
 */
export async function debitWallet(params: DebitParams): Promise<{
  balancePaise: number;
  deductedPaise: number;
  transactionId: string | null;
  deduped: boolean;
}> {
  const db = await getDb();
  const res = await db.transaction((tx: any) => debitWithinTx(tx, params));

  if (!res.deduped && res.deductedPaise > 0) {
    eventHub.publish(params.userId, "wallet.balance.updated", {
      balancePaise: res.balancePaise,
      balanceFormatted: formatMoney(res.balancePaise),
      currency: "INR",
    });
  }

  return res;
}

export async function getBalance(userId: string): Promise<number> {
  const db = await getDb();
  const rows = await db.select().from(wallets).where(eq(wallets.userId, userId));
  return rows[0]?.balancePaise ?? 0;
}

/**
 * Returns sum of active unexpired reservations.
 */
export async function getActiveReservedPaise(userId: string): Promise<number> {
  const db = await getDb();
  const now = new Date();
  const rows = await db
    .select({ amount: walletReservations.amountPaise })
    .from(walletReservations)
    .where(
      and(
        eq(walletReservations.userId, userId),
        eq(walletReservations.status, "active"),
        gt(walletReservations.expiresAt, now),
      )
    );
  return rows.reduce((sum, r) => sum + r.amount, 0);
}

/**
 * Available balance = current wallet balance minus all active reservations.
 */
export async function getAvailableBalance(userId: string): Promise<number> {
  const [totalBalance, reserved] = await Promise.all([
    getBalance(userId),
    getActiveReservedPaise(userId),
  ]);
  return Math.max(0, totalBalance - reserved);
}

/**
 * Server-side affordability pre-check.
 */
export async function assertAffordable(userId: string, estimatedPaise: number): Promise<number> {
  const available = await getAvailableBalance(userId);
  if (available < estimatedPaise) {
    throw new ApiError("insufficient_balance", "Your ProRouter wallet balance is insufficient for this request.");
  }
  return available;
}

/**
 * Atomically reserve funds for an in-flight LLM inference request (§54).
 */
export async function reserveBalance(params: {
  userId: string;
  requestId: string;
  amountPaise: number;
  timeoutMs?: number;
}): Promise<{ reservationId: string; availablePaise: number }> {
  const db = await getDb();
  const amount = Math.max(0, Math.round(params.amountPaise));
  const timeoutMs = params.timeoutMs ?? 5 * 60 * 1000; // 5 min TTL
  const expiresAt = new Date(Date.now() + timeoutMs);

  return db.transaction(async (tx: any) => {
    await ensureWallet(tx, params.userId);
    const locked = await tx
      .select()
      .from(wallets)
      .where(eq(wallets.userId, params.userId))
      .for("update");
    const balance = locked[0]?.balancePaise ?? 0;

    const activeRows = await tx
      .select({ amount: walletReservations.amountPaise })
      .from(walletReservations)
      .where(
        and(
          eq(walletReservations.userId, params.userId),
          eq(walletReservations.status, "active"),
          gt(walletReservations.expiresAt, new Date()),
        )
      );
    const currentReserved = activeRows.reduce((sum: number, r: { amount: number }) => sum + r.amount, 0);
    const available = balance - currentReserved;

    if (available < amount) {
      throw new ApiError(
        "insufficient_balance",
        `Insufficient available balance. Available: ${formatMoney(available)}, Required: ${formatMoney(amount)}`
      );
    }

    const [res] = await tx
      .insert(walletReservations)
      .values({
        userId: params.userId,
        requestId: params.requestId,
        amountPaise: amount,
        status: "active",
        expiresAt,
      })
      .onConflictDoNothing({ target: walletReservations.requestId })
      .returning();

    if (!res) {
      const [existing] = await tx
        .select()
        .from(walletReservations)
        .where(eq(walletReservations.requestId, params.requestId));
      if (!existing) {
        throw new ApiError("invalid_request", "Could not create the wallet reservation.");
      }
      if (existing.userId !== params.userId) {
        throw new ApiError("forbidden", "This reservation belongs to another account.");
      }
      if (existing.status !== "active") {
        throw new ApiError("invalid_request", "This request id has already been settled or released.");
      }
      return { reservationId: existing.id, availablePaise: Math.max(0, available) };
    }

    eventHub.publish(params.userId, "wallet.reservation.created", {
      requestId: params.requestId,
      reservedPaise: amount,
      availablePaise: available - amount,
    });

    return { reservationId: res.id, availablePaise: available - amount };
  });
}

function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } };
  return e?.code === "23505" || e?.cause?.code === "23505";
}

/**
 * Settle a reservation upon LLM request completion.
 * The reservation is locked and checked for ownership before any money moves;
 * the ledger insert is unique-keyed so a retry can never debit twice.
 */
export async function settleReservation(params: {
  userId: string;
  requestId: string;
  actualAmountPaise: number;
  reference?: string;
  metadata?: Record<string, unknown>;
}): Promise<{ balancePaise: number; deductedPaise: number; transactionId: string | null; deduped: boolean }> {
  const db = await getDb();
  const actual = Math.max(0, Math.round(params.actualAmountPaise));
  const idempotencyKey = `usage:${params.requestId}`;

  const settle = async () =>
    db.transaction(async (tx: any) => {
      // Lock wallet row before reservation rows to keep lock order identical to reserveBalance
      await ensureWallet(tx, params.userId);
      const walletRows = await tx
        .select()
        .from(wallets)
        .where(eq(wallets.userId, params.userId))
        .for("update");
      const currentBalance: number = walletRows[0]?.balancePaise ?? 0;

      const lockedReservations = await tx
        .select()
        .from(walletReservations)
        .where(eq(walletReservations.requestId, params.requestId))
        .for("update");
      const reservation = lockedReservations[0];
      if (reservation && reservation.userId !== params.userId) {
        throw new ApiError("forbidden", "This reservation belongs to another account.");
      }

      const existingRows = await tx
        .select()
        .from(walletTransactions)
        .where(eq(walletTransactions.idempotencyKey, idempotencyKey));
      const existing = existingRows[0];

      if (existing) {
        const recordedDeducted = Math.max(0, -existing.amountPaise);
        if (reservation && reservation.status === "active") {
          await tx
            .update(walletReservations)
            .set({ status: "settled", settledPaise: recordedDeducted, updatedAt: new Date() })
            .where(
              and(
                eq(walletReservations.requestId, params.requestId),
                eq(walletReservations.userId, params.userId),
                eq(walletReservations.status, "active"),
              )
            );
        }
        return {
          balancePaise: currentBalance,
          deductedPaise: recordedDeducted,
          transactionId: existing.id,
          deduped: true,
        };
      }

      const otherActiveRows = await tx
        .select({ amount: walletReservations.amountPaise })
        .from(walletReservations)
        .where(
          and(
            eq(walletReservations.userId, params.userId),
            eq(walletReservations.status, "active"),
            gt(walletReservations.expiresAt, new Date()),
            ne(walletReservations.requestId, params.requestId),
          )
        );
      const otherReservedPaise = otherActiveRows.reduce(
        (sum: number, r: { amount: number }) => sum + Math.max(0, Number(r.amount)),
        0,
      );

      const debit = await debitWithinTx(tx, {
        userId: params.userId,
        amountPaise: actual,
        reference: params.reference ?? params.requestId,
        idempotencyKey,
        metadata: params.metadata,
        protectedFloorPaise: otherReservedPaise,
      });

      if (reservation && reservation.status === "active") {
        await tx
          .update(walletReservations)
          .set({ status: "settled", settledPaise: debit.deductedPaise, updatedAt: new Date() })
          .where(
            and(
              eq(walletReservations.requestId, params.requestId),
              eq(walletReservations.userId, params.userId),
              eq(walletReservations.status, "active"),
            )
          );
      }

      return debit;
    });

  let result: Awaited<ReturnType<typeof settle>>;
  try {
    result = await settle();
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;
    // A concurrent settle won the ledger insert; the retry observes it and
    // returns the already-recorded deduction without moving money again.
    result = await settle();
  }

  if (!result.deduped && result.deductedPaise > 0) {
    eventHub.publish(params.userId, "wallet.balance.updated", {
      balancePaise: result.balancePaise,
      balanceFormatted: formatMoney(result.balancePaise),
      currency: "INR",
    });
  }

  return result;
}

/**
 * Release an active reservation without debit (e.g. if provider fails or request aborted).
 */
export async function releaseReservation(params: { userId: string; requestId: string }): Promise<void> {
  const db = await getDb();
  const released = await db.transaction(async (tx: any) => {
    const rows = await tx
      .update(walletReservations)
      .set({
        status: "released",
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(walletReservations.requestId, params.requestId),
          eq(walletReservations.userId, params.userId),
          eq(walletReservations.status, "active"),
        )
      )
      .returning({ id: walletReservations.id });
    return rows.length > 0;
  });

  if (!released) return;

  const available = await getAvailableBalance(params.userId);
  eventHub.publish(params.userId, "wallet.reservation.released", {
    requestId: params.requestId,
    availablePaise: available,
  });
}

export interface WalletFinancialSummary {
  totalBalancePaise: number;
  reservedBalancePaise: number;
  availableBalancePaise: number;
  totalDepositsPaise: number;
  totalUsageChargesPaise: number;
  promotionalCreditsPaise: number;
  currentMonthUsagePaise: number;
  todayUsagePaise: number;
  dailySpendLimitPaise: number | null;
  monthlySpendLimitPaise: number | null;
  maxRequestCostPaise: number | null;
  lowBalanceThresholdPaise: number;
  lowBalanceWarning: boolean;
}

function getStartOfMonthForTimezone(timeZone = DAILY_QUOTA_TIMEZONE, d = new Date()): Date {
  const todayKey = getTodayKeyForTimezone(timeZone, d);
  const [yearStr, monthStr] = todayKey.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const noonDay1 = new Date(Date.UTC(year, month - 1, 1, 12, 0, 0, 0));
  return getStartOfDayForTimezone(timeZone, noonDay1);
}

export async function getWalletFinancialSummary(userId: string): Promise<WalletFinancialSummary> {
  const db = await getDb();
  const now = new Date();
  const startOfDay = getStartOfDayForTimezone(DAILY_QUOTA_TIMEZONE, now);
  const startOfMonth = getStartOfMonthForTimezone(DAILY_QUOTA_TIMEZONE, now);

  const [walletRows, reservedBalancePaise, txRows, [todayRow], [monthRow]] = await Promise.all([
    db.select().from(wallets).where(eq(wallets.userId, userId)),
    getActiveReservedPaise(userId),
    db
      .select({ type: walletTransactions.type, total: sql<number>`coalesce(sum(${walletTransactions.amountPaise}),0)::bigint` })
      .from(walletTransactions)
      .where(eq(walletTransactions.userId, userId))
      .groupBy(walletTransactions.type),
    db
      .select({ n: sql<number>`coalesce(sum(-${walletTransactions.amountPaise}),0)::bigint` })
      .from(walletTransactions)
      .where(and(eq(walletTransactions.userId, userId), eq(walletTransactions.type, "usage"), gte(walletTransactions.createdAt, startOfDay))),
    db
      .select({ n: sql<number>`coalesce(sum(-${walletTransactions.amountPaise}),0)::bigint` })
      .from(walletTransactions)
      .where(and(eq(walletTransactions.userId, userId), eq(walletTransactions.type, "usage"), gte(walletTransactions.createdAt, startOfMonth))),
  ]);

  const w = walletRows[0];
  const totalBalancePaise = Number(w?.balancePaise ?? 0);
  const availableBalancePaise = Math.max(0, totalBalancePaise - reservedBalancePaise);
  const byType = new Map(txRows.map((r) => [r.type, Number(r.total ?? 0)]));
  const totalDepositsPaise = Math.max(0, byType.get("topup") ?? 0);
  const totalUsageChargesPaise = Math.max(0, -(byType.get("usage") ?? 0));
  const promotionalCreditsPaise = Math.max(0, (byType.get("promotional") ?? 0) + (byType.get("gift") ?? 0));
  const lowBalanceThresholdPaise = Number(w?.lowBalanceThresholdPaise ?? 1000);

  return {
    totalBalancePaise,
    reservedBalancePaise,
    availableBalancePaise,
    totalDepositsPaise,
    totalUsageChargesPaise,
    promotionalCreditsPaise,
    currentMonthUsagePaise: Math.max(0, Number(monthRow?.n ?? 0)),
    todayUsagePaise: Math.max(0, Number(todayRow?.n ?? 0)),
    dailySpendLimitPaise: w?.dailySpendLimitPaise ?? null,
    monthlySpendLimitPaise: w?.monthlySpendLimitPaise ?? null,
    maxRequestCostPaise: w?.maxRequestCostPaise ?? null,
    lowBalanceThresholdPaise,
    lowBalanceWarning: availableBalancePaise <= lowBalanceThresholdPaise,
  };
}

export async function updateWalletLimits(
  userId: string,
  limits: {
    dailySpendLimitPaise?: number | null;
    monthlySpendLimitPaise?: number | null;
    maxRequestCostPaise?: number | null;
    lowBalanceThresholdPaise?: number;
  },
) {
  const db = await getDb();
  await db.insert(wallets).values({ userId, balancePaise: 0 }).onConflictDoNothing({ target: wallets.userId });
  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (limits.dailySpendLimitPaise !== undefined) patch.dailySpendLimitPaise = limits.dailySpendLimitPaise;
  if (limits.monthlySpendLimitPaise !== undefined) patch.monthlySpendLimitPaise = limits.monthlySpendLimitPaise;
  if (limits.maxRequestCostPaise !== undefined) patch.maxRequestCostPaise = limits.maxRequestCostPaise;
  if (limits.lowBalanceThresholdPaise !== undefined) patch.lowBalanceThresholdPaise = limits.lowBalanceThresholdPaise;
  await db.update(wallets).set(patch).where(eq(wallets.userId, userId));
  return await getWalletFinancialSummary(userId);
}

/**
 * Enforces max-request-cost, daily/monthly account spend caps, and per-API-key spend cap
 * BEFORE dispatching any paid upstream request.
 */
export async function enforceSpendLimitsBeforeRequest(params: {
  userId: string;
  apiKey?: typeof apiKeys.$inferSelect | null;
  estimatedPaise: number;
}): Promise<void> {
  const est = Math.max(0, Math.round(params.estimatedPaise));
  if (est <= 0) return;

  if (params.apiKey && params.apiKey.spendingLimitPaise !== null && params.apiKey.spendingLimitPaise !== undefined) {
    const keySpent = Number(params.apiKey.spendPaise ?? 0);
    if (keySpent + est > params.apiKey.spendingLimitPaise) {
      throw new ApiError(
        "forbidden",
        `API key spend limit reached (${formatMoney(keySpent)} / ${formatMoney(params.apiKey.spendingLimitPaise)}). Rotate or raise key limit in Dashboard → API Keys.`,
      );
    }
  }

  const summary = await getWalletFinancialSummary(params.userId);
  if (summary.maxRequestCostPaise !== null && est > summary.maxRequestCostPaise) {
    throw new ApiError(
      "invalid_request",
      `Estimated request cost (${formatMoney(est)}) exceeds your account maximum request limit (${formatMoney(summary.maxRequestCostPaise)}).`,
    );
  }
  const effectiveTodaySpend = summary.todayUsagePaise + summary.reservedBalancePaise;
  if (summary.dailySpendLimitPaise !== null && effectiveTodaySpend + est > summary.dailySpendLimitPaise) {
    throw new ApiError(
      "rate_limit_exceeded",
      `Daily account spend limit reached (${formatMoney(effectiveTodaySpend)} / ${formatMoney(summary.dailySpendLimitPaise)}).`,
    );
  }
  const effectiveMonthSpend = summary.currentMonthUsagePaise + summary.reservedBalancePaise;
  if (summary.monthlySpendLimitPaise !== null && effectiveMonthSpend + est > summary.monthlySpendLimitPaise) {
    throw new ApiError(
      "rate_limit_exceeded",
      `Monthly account spend limit reached (${formatMoney(effectiveMonthSpend)} / ${formatMoney(summary.monthlySpendLimitPaise)}).`,
    );
  }
}

export async function recordApiKeySpend(apiKeyId: string | null | undefined, amountPaise: number): Promise<void> {
  if (!apiKeyId || apiKeyId === "admin-master-key") return;
  const db = await getDb();
  const inc = Math.max(0, Math.round(amountPaise));
  await db
    .update(apiKeys)
    .set({
      requestCount: sql`${apiKeys.requestCount} + 1`,
      ...(inc > 0 ? { spendPaise: sql`${apiKeys.spendPaise} + ${inc}` } : {}),
      lastUsedAt: new Date(),
    })
    .where(eq(apiKeys.id, apiKeyId))
    .catch(() => { });
}

export interface EvaluatedCoupon {
  coupon: typeof coupons.$inferSelect | null;
  discountMinor: number;
  discountInrPaise: number;
  bonusMinor: number;
  bonusInrPaise: number;
  code: string | null;
}

/**
 * Unified coupon validation & currency-aware discount/bonus pricing for both
 * wallet recharges and subscription checkouts.
 */
export async function evaluateCouponForCheckout(params: {
  code?: string;
  userId: string | null;
  baseAmountMinor: number;
  currency: "INR" | "USD";
  usdToInrRate: number;
  target: "wallet" | "subscription";
}): Promise<EvaluatedCoupon> {
  const cleanCode = params.code?.trim().toUpperCase();
  if (!cleanCode) {
    return { coupon: null, discountMinor: 0, discountInrPaise: 0, bonusMinor: 0, bonusInrPaise: 0, code: null };
  }

  const db = await getDb();
  const rows = await db.select().from(coupons).where(eq(coupons.code, cleanCode));
  const c = rows[0];
  const now = new Date();
  if (!c || !c.active) {
    throw new ApiError("invalid_request", `Coupon code '${cleanCode}' is invalid or inactive.`);
  }
  if (c.startsAt && c.startsAt > now) {
    throw new ApiError("invalid_request", `Coupon '${cleanCode}' is not active yet.`);
  }
  if (c.expiresAt && c.expiresAt <= now) {
    throw new ApiError("invalid_request", `Coupon '${cleanCode}' has expired.`);
  }
  if (c.appliesTo !== "all" && c.appliesTo !== params.target) {
    throw new ApiError("invalid_request", `Coupon '${cleanCode}' is not valid for ${params.target} purchases.`);
  }
  if (c.maxUses !== null && c.usedCount >= c.maxUses) {
    throw new ApiError("invalid_request", `Coupon '${cleanCode}' has reached its redemption limit.`);
  }

  const rate = Number.isFinite(params.usdToInrRate) && params.usdToInrRate > 0 ? params.usdToInrRate : 97.0;
  const baseAmountInrPaise =
    params.currency === "USD" ? Math.round(params.baseAmountMinor * rate) : params.baseAmountMinor;
  if (baseAmountInrPaise < c.minOrderPaise) {
    throw new ApiError("invalid_request", `Coupon '${cleanCode}' requires a minimum amount of ${formatMoney(c.minOrderPaise)}.`);
  }

  if (params.userId) {
    const userUses = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(couponRedemptions)
      .where(and(eq(couponRedemptions.couponId, c.id), eq(couponRedemptions.userId, params.userId)));
    if (Number(userUses[0]?.n ?? 0) >= c.perUserLimit) {
      throw new ApiError("invalid_request", `You have already used coupon '${cleanCode}'.`);
    }
  }

  let discountMinor = 0;
  let bonusMinor = 0;
  const maxDiscountMinor = Math.max(0, params.baseAmountMinor - 100);

  if (c.discountType === "percent") {
    discountMinor = Math.max(0, Math.min(maxDiscountMinor, Math.floor((params.baseAmountMinor * c.discountValue) / 100)));
  } else if (c.discountType === "fixed_paise") {
    const converted = params.currency === "USD" ? Math.floor(c.discountValue / rate) : c.discountValue;
    discountMinor = Math.max(0, Math.min(maxDiscountMinor, converted));
  } else if (c.discountType === "bonus_paise") {
    if (params.target === "wallet") {
      bonusMinor = params.currency === "USD" ? Math.floor(c.discountValue / rate) : Math.max(0, c.discountValue);
    }
  }

  const discountInrPaise = params.currency === "USD" ? Math.round(discountMinor * rate) : discountMinor;
  const bonusInrPaise = params.currency === "USD" ? Math.round(bonusMinor * rate) : bonusMinor;

  return {
    coupon: c,
    discountMinor,
    discountInrPaise,
    bonusMinor,
    bonusInrPaise,
    code: c.code,
  };
}

/**
 * Atomically records a coupon redemption inside an existing payment fulfillment
 * transaction using a row lock (`FOR UPDATE`) on `coupons` and conflict-safe insert.
 */
export async function redeemCouponInTx(
  tx: any,
  params: {
    couponId?: string | null;
    userId: string;
    paymentId?: string | null;
    discountAppliedPaise?: number;
  },
): Promise<{ redeemed: boolean }> {
  if (!params.couponId) return { redeemed: false };

  const locked = await tx
    .select()
    .from(coupons)
    .where(eq(coupons.id, params.couponId))
    .for("update");
  const c = locked[0];
  if (!c) return { redeemed: false };

  if (params.paymentId) {
    const existingForPayment = await tx
      .select({ id: couponRedemptions.id })
      .from(couponRedemptions)
      .where(and(eq(couponRedemptions.couponId, c.id), eq(couponRedemptions.paymentId, params.paymentId)));
    if (existingForPayment.length > 0) {
      return { redeemed: false };
    }
  }

  if (c.maxUses !== null && c.usedCount >= c.maxUses) {
    return { redeemed: false };
  }

  const userUsesRows = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(couponRedemptions)
    .where(and(eq(couponRedemptions.couponId, c.id), eq(couponRedemptions.userId, params.userId)));
  if (Number(userUsesRows[0]?.n ?? 0) >= c.perUserLimit) {
    return { redeemed: false };
  }

  const inserted = await tx
    .insert(couponRedemptions)
    .values({
      couponId: c.id,
      userId: params.userId,
      paymentId: params.paymentId ?? null,
      discountAppliedPaise: Math.max(0, Math.round(params.discountAppliedPaise ?? 0)),
    })
    .onConflictDoNothing()
    .returning({ id: couponRedemptions.id });

  if (inserted.length === 0) {
    return { redeemed: false };
  }

  await tx
    .update(coupons)
    .set({ usedCount: sql`${coupons.usedCount} + 1` })
    .where(eq(coupons.id, c.id));

  return { redeemed: true };
}
