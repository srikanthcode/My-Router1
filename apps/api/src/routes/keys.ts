import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { and, desc, eq, isNull } from "drizzle-orm";
import { apiKeys, auditLogs, getDb, users } from "@pro/database";
import { ApiError, generateApiKey } from "@pro/shared";
import { requireSessionUser } from "../lib/auth.js";
import { checkRateLimit } from "../lib/ratelimit.js";
import { getNumber } from "../lib/settings.js";

const createSchema = z.object({
  name: z.string().min(1).max(64),
  expiresInDays: z.number().int().min(1).max(3650).nullable().optional(),
  spendingLimitPaise: z.number().int().min(0).nullable().optional(),
  allowedModels: z.array(z.string()).max(50).nullable().optional(),
});

const keyIdParamsSchema = z.object({
  id: z.string().uuid(),
});

function keyDto(k: typeof apiKeys.$inferSelect) {
  return {
    id: k.id,
    name: k.name,
    prefix: k.prefix,
    createdAt: k.createdAt.toISOString(),
    expiresAt: k.expiresAt?.toISOString() ?? null,
    revokedAt: k.revokedAt?.toISOString() ?? null,
    lastUsedAt: k.lastUsedAt?.toISOString() ?? null,
    requestCount: k.requestCount,
    spendPaise: k.spendPaise,
    spendingLimitPaise: k.spendingLimitPaise,
    allowedModels: k.allowedModels,
  };
}

export async function keyRoutes(app: FastifyInstance) {
  app.get("/keys", async (request) => {
    const user = await requireSessionUser(request);
    const rl = checkRateLimit(`user:${user.id}:keys:list`, 60, 60);
    if (!rl.allowed) throw new ApiError("rate_limit_exceeded", "Too many key requests. Try again shortly.", { retryAfter: rl.retryAfterSec });
    const db = await getDb();
    const rows = await db.select().from(apiKeys).where(eq(apiKeys.userId, user.id)).orderBy(desc(apiKeys.createdAt));
    return { items: rows.map(keyDto) };
  });

  app.post("/keys", async (request, reply) => {
    const user = await requireSessionUser(request);
    const rl = checkRateLimit(`user:${user.id}:keys:mutate`, 20, 60);
    if (!rl.allowed) throw new ApiError("rate_limit_exceeded", "Too many key creation attempts. Try again shortly.", { retryAfter: rl.retryAfterSec });
    const body = createSchema.parse(request.body ?? {});
    const maxKeys = await getNumber("MAX_API_KEYS", 20);
    const gen = generateApiKey();
    const expiresAt = body.expiresInDays ? new Date(Date.now() + body.expiresInDays * 86400_000) : null;
    const db = await getDb();
    const created = await db.transaction(async (tx) => {
      // Lock the user row to serialize concurrent API key creation against MAX_API_KEYS.
      await tx.select({ id: users.id }).from(users).where(eq(users.id, user.id)).for("update");
      const activeKeys = await tx
        .select({ id: apiKeys.id })
        .from(apiKeys)
        .where(and(eq(apiKeys.userId, user.id), isNull(apiKeys.revokedAt)));
      if (activeKeys.length >= maxKeys) {
        throw new ApiError("invalid_request", `You have reached the maximum of ${maxKeys} API keys. Revoke one to continue.`);
      }
      const rows = await tx
        .insert(apiKeys)
        .values({
          userId: user.id,
          name: body.name,
          prefix: gen.prefix,
          keyHash: gen.hash,
          expiresAt,
          spendingLimitPaise: body.spendingLimitPaise ?? null,
          allowedModels: body.allowedModels ?? null,
        })
        .returning();
      await tx.insert(auditLogs).values({
        actorUserId: user.id,
        action: "apikey.create",
        targetType: "api_key",
        targetId: rows[0]!.id,
        metadata: { name: body.name },
      });
      return rows[0]!;
    });
    return reply.status(201).send({ key: keyDto(created), secret: gen.key });
  });

  app.post("/keys/:id/rotate", async (request, reply) => {
    const user = await requireSessionUser(request);
    const rl = checkRateLimit(`user:${user.id}:keys:mutate`, 20, 60);
    if (!rl.allowed) throw new ApiError("rate_limit_exceeded", "Too many key rotation attempts. Try again shortly.", { retryAfter: rl.retryAfterSec });
    const { id } = keyIdParamsSchema.parse(request.params);
    const db = await getDb();
    const rows = await db.select().from(apiKeys).where(eq(apiKeys.id, id));
    const row = rows[0];
    if (!row || row.userId !== user.id) throw new ApiError("not_found", "API key not found.");
    if (row.revokedAt) {
      throw new ApiError("invalid_request", "Cannot rotate a revoked API key. Create a new key instead.");
    }
    const gen = generateApiKey();
    const updated = await db
      .update(apiKeys)
      .set({ keyHash: gen.hash, prefix: gen.prefix })
      .where(and(eq(apiKeys.id, id), eq(apiKeys.userId, user.id), isNull(apiKeys.revokedAt)))
      .returning();
    if (!updated[0]) throw new ApiError("invalid_request", "Cannot rotate a revoked API key.");
    await db.insert(auditLogs).values({ actorUserId: user.id, action: "apikey.rotate", targetType: "api_key", targetId: id });
    return reply.send({ key: keyDto(updated[0]), secret: gen.key });
  });

  app.delete("/keys/:id", async (request, reply) => {
    const user = await requireSessionUser(request);
    const rl = checkRateLimit(`user:${user.id}:keys:mutate`, 20, 60);
    if (!rl.allowed) throw new ApiError("rate_limit_exceeded", "Too many key revocation attempts. Try again shortly.", { retryAfter: rl.retryAfterSec });
    const { id } = keyIdParamsSchema.parse(request.params);
    const db = await getDb();
    const rows = await db.select().from(apiKeys).where(eq(apiKeys.id, id));
    const row = rows[0];
    if (!row || row.userId !== user.id) throw new ApiError("not_found", "API key not found.");
    await db.update(apiKeys).set({ revokedAt: new Date() }).where(and(eq(apiKeys.id, id), eq(apiKeys.userId, user.id)));
    await db.insert(auditLogs).values({ actorUserId: user.id, action: "apikey.revoke", targetType: "api_key", targetId: id });
    return reply.send({ ok: true });
  });
}