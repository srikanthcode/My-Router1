import { buildApp } from "./app.js";
import { env } from "@pro/shared";
import { getDb, providers, runMigrations, seedDatabase, setDbMigrationStatus } from "@pro/database";
import { runHealthCheck } from "./routes/admin.js";
import { runRazorpayRecoveryBatch } from "./lib/razorpay-reconciler.js";

try {
  const app = await buildApp();
  await app.listen({ port: env.apiPort, host: "0.0.0.0" });
  console.log(`[prorouter] API listening on http://0.0.0.0:${env.apiPort}`);

  // Run migrations and seed database in background without blocking port detection
  console.log("[prorouter] Initializing database & migrations...");
  runMigrations().then(async () => {
    setDbMigrationStatus("ok", null);
    console.log("[prorouter] Migrations completed successfully.");
    try {
      await seedDatabase(false);
      console.log("[prorouter] Catalog seeded successfully.");

      // Populate initial provider health telemetry for unchecked providers so /status shows live metrics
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
          if (recoveryBusy) return;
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
        const timer = setInterval(triggerSweep, 60_000);
        timer.unref?.();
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
  }).catch((err: any) => {
    const causeMsg = err?.cause?.message || err?.message || String(err);
    const causeCode = err?.cause?.code || err?.code || "unknown";
    setDbMigrationStatus("error", `${causeCode}: ${causeMsg}`.slice(0, 300));
    console.warn(`[prorouter] Migrations non-fatal warning (${causeCode}):`, causeMsg);
  });
} catch (err) {
  console.error("[prorouter] Failed to start API:", err);
  process.exit(1);
}
