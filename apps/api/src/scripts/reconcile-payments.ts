import { closeDb, runMigrations } from "@pro/database";
import { env } from "@pro/shared";
import { runRazorpayRecoveryBatch } from "../lib/razorpay-reconciler.js";

/**
 * Unattended payment recovery worker for Render Cron Jobs (`dist/reconcile-payments.mjs`).
 * Queries Razorpay for pending orders in bounded batches with PostgreSQL-persisted
 * backoff & rate-limit awareness, and never initiates a second customer debit.
 */
async function main() {
  if (!env.razorpayKeyId || !env.razorpayKeySecret) {
    console.log("[reconciler] Razorpay API credentials not configured; exiting cleanly.");
    return;
  }

  if (process.env.SKIP_STARTUP_MIGRATIONS === "true" || (env.isProd && process.env.RUN_RECONCILE_MIGRATIONS !== "true")) {
    console.log("[reconciler] Skipping startup migrations on cron tick.");
  } else {
    console.log("[reconciler] Ensuring PostgreSQL schema migrations are up to date...");
    await runMigrations();
  }

  const summary = await runRazorpayRecoveryBatch({
    limit: Number(process.env.RAZORPAY_RECONCILE_BATCH_SIZE || 25),
  });

  console.log("[reconciler] Recovery pass finished:", JSON.stringify(summary));
}

try {
  await main();
  await closeDb();
  process.exit(0);
} catch (err) {
  console.error("[reconciler] Fatal recovery error:", err);
  await closeDb().catch(() => {});
  process.exit(1);
}
