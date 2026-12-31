import { buildApp } from "./app.js";
import { env } from "@pro/shared";
import { closeDb, getDb, models, providers, runMigrations, seedDatabase, setDbMigrationStatus } from "@pro/database";
import { sql } from "drizzle-orm";
import { runHealthCheck } from "./routes/admin.js";
import { runRazorpayRecoveryBatch } from "./lib/razorpay-reconciler.js";
import { eventHub } from "./lib/events.js";

let sweepTimer: NodeJS.Timeout | null = null;
let shuttingDown = false;

try {
  // Run migrations and seed database BEFORE listening so /health reports ready only when schema is current.
  console.log("[prorouter] Initializing database & migrations...");
  try {
    await runMigrations();
    setDbMigrationStatus("ok", null);
    console.log("[prorouter] Migrations completed successfully.");
  } catch (err: any) {
    const causeMsg = err?.cause?.message || err?.message || String(err);
    const causeCode = err?.cause?.code || err?.code || "unknown";
    setDbMigrationStatus("error", `${causeCode}: ${causeMsg}`.slice(0, 300));
    console.error(`[prorouter] Fatal migration failure (${causeCode}):`, causeMsg);
    process.exit(1);
  }

  const app = await buildApp();
  await app.listen({ port: env.apiPort, host: "0.0.0.0" });
  console.log(`[prorouter] API listening on http://0.0.0.0:${env.apiPort}`);

  // Seed in background AFTER binding port so Render never hits port-scan timeout.
  // Skip full re-seed when catalog is already populated (saves thousands of SQL ops
  // per restart on metered PostgreSQL plans like Prisma Postgres 200K ops/month).
  void (async () => {
    try {
      const db = await getDb();
      const forceSeed = process.env.FORCE_SEED === "true";
      let shouldSeed = forceSeed;
      if (!shouldSeed) {
        const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(models);
        shouldSeed = Number(count ?? 0) === 0;
        if (!shouldSeed) {
          console.log(`[prorouter] Catalog already populated (${count} models); skipping startup seed to conserve SQL ops.`);
        }
      }
      if (shouldSeed) {
        await seedDatabase(false);
        console.log("[prorouter] Catalog seeded successfully.");
      }
    } catch (e: any) {
      const msg = e?.cause?.message || e?.message || String(e);
      console.warn("[prorouter] Seed notice:", msg);
    } finally {
      if (typeof (globalThis as { gc?: () => void }).gc === "function") {
        (globalThis as { gc: () => void }).gc();
      }
      const m = process.memoryUsage();
      console.log(`[prorouter] Memory RSS=${Math.round(m.rss / 1048576)}MB heapUsed=${Math.round(m.heapUsed / 1048576)}MB ext=${Math.round(m.external / 1048576)}MB`);
    }
  })();

  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[prorouter] Received ${signal}; shutting down gracefully...`);
    if (sweepTimer) {
      clearInterval(sweepTimer);
      sweepTimer = null;
    }
    const forceExitTimer = setTimeout(() => {
      console.warn("[prorouter] Forced shutdown timeout reached.");
      process.exit(1);
    }, 10_000);
    forceExitTimer.unref?.();

    try {
      eventHub.close();
      await app.close();
      await closeDb();
      clearTimeout(forceExitTimer);
      console.log("[prorouter] Shutdown complete.");
      process.exit(0);
    } catch (err) {
      console.error("[prorouter] Error during shutdown:", err);
      process.exit(1);
    }
  };

  process.once("SIGTERM", () => void shutdown("SIGTERM"));
  process.once("SIGINT", () => void shutdown("SIGINT"));

  // Populate initial provider health telemetry & start background reconciliation sweep
  if (!process.env.VITEST) {
    const db = await getDb();
    const providerRows = await db.select().from(providers);
    void Promise.allSettled(
      providerRows
        .filter((p) => !p.lastHealthAt && p.status !== "disabled")
        .map((p) => runHealthCheck(p.id).catch(() => null)),
    ).then(() => {
      console.log("[prorouter] Initial provider health checks finished.");
    });

    // In-process recovery sweep while web service is awake (Render Cron handles idle periods)
    let recoveryBusy = false;
    const triggerSweep = () => {
      if (recoveryBusy || shuttingDown) return;
      recoveryBusy = true;
      void runRazorpayRecoveryBatch({ limit: 10 })
        .then((res) => {
          if (res.scanned > 0) {
            console.log("[prorouter] Payment reconciliation sweep:", JSON.stringify(res));
          }
        })
        .catch((err) => {
          console.warn("[prorouter] Payment reconciliation warning:", err?.message || err);
        })
        .finally(() => {
          recoveryBusy = false;
        });
    };
    triggerSweep();
    sweepTimer = setInterval(triggerSweep, 60_000);
    sweepTimer.unref?.();
  }
} catch (err) {
  console.error("[prorouter] Failed to start API:", err);
  process.exit(1);
}
