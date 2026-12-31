import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite, type PgliteDatabase } from "drizzle-orm/pglite";
import { drizzle as drizzleNode, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as schema from "./schema/index.js";
import { env } from "@pro/shared";

export * from "./schema/index.js";

// ── MongoDB (primary store when MONGODB_URI is set) ───────────────────
export {
  mongoConfigured,
  getMongoDb,
  pingMongo,
  closeMongo,
  withMongoTx,
  resetMongoFailure,
  getLastError as getMongoLastError,
} from "./mongo/client.js";
export { ensureIndexes } from "./mongo/indexes.js";
export { getCollections, type Collections } from "./mongo/collections.js";
export * from "./mongo/types.js";

// ── DataStore contract (dual-backend: SQL fallback + MongoDB primary) ──
export type { DataStore } from "./store/types.js";

const moduleDir = fileURLToPath(new URL("./", import.meta.url));
/** Monorepo root: packages/database/src → ../../../ */
export const repoRoot = (() => {
  if (fs.existsSync(path.join(process.cwd(), "packages", "database"))) {
    return process.cwd();
  }
  const candidate = path.resolve(moduleDir, "../../..");
  if (fs.existsSync(path.join(candidate, "packages", "database"))) {
    return candidate;
  }
  return process.cwd();
})();

export type Database = PgliteDatabase<typeof schema> | NodePgDatabase<typeof schema>;

let db: Database | null = null;
let pglite: PGlite | null = null;
let pool: Pool | null = null;
let dbMeta: { engine: "postgres" | "pglite"; target: string; migrationsStatus: "pending" | "ok" | "error"; lastError: string | null } = {
  engine: env.databaseUrl ? "postgres" : "pglite",
  target: env.databaseUrl ? (() => { try { return new URL(env.databaseUrl).hostname; } catch { return "invalid-url"; } })() : env.databaseDir,
  migrationsStatus: "pending",
  lastError: null,
};

export function getDbDiagnostics() {
  return { ...dbMeta };
}

export function setDbMigrationStatus(status: "pending" | "ok" | "error", errorMessage?: string | null) {
  dbMeta.migrationsStatus = status;
  dbMeta.lastError = errorMessage ?? null;
}

function buildPgSslConfig(connectionString: string): { rejectUnauthorized: boolean; ca?: string } | undefined {
  if (/sslmode=disable/i.test(connectionString)) return undefined;

  const rawCa = process.env.PG_SSL_CA?.trim();
  const caFile = process.env.PG_SSL_CA_FILE?.trim();
  let ca: string | undefined;
  if (rawCa) {
    ca = rawCa.includes("\\n") ? rawCa.replace(/\\n/g, "\n") : rawCa;
  } else if (caFile && fs.existsSync(caFile)) {
    ca = fs.readFileSync(caFile, "utf8");
  }

  const needsSsl =
    Boolean(ca) ||
    /\.render\.com|sslmode=require|sslmode=verify-ca|sslmode=verify-full|neon\.tech|supabase/i.test(connectionString);
  if (!needsSsl) return undefined;

  const explicitReject = process.env.PG_SSL_REJECT_UNAUTHORIZED?.trim().toLowerCase();
  let rejectUnauthorized: boolean;
  if (explicitReject === "true") {
    rejectUnauthorized = true;
  } else if (explicitReject === "false") {
    rejectUnauthorized = false;
  } else if (ca || /sslmode=verify-(?:ca|full)/i.test(connectionString)) {
    rejectUnauthorized = true;
  } else if (/\.render\.com/i.test(connectionString)) {
    // Render managed Postgres uses an internal/managed cert when no CA bundle is mounted.
    rejectUnauthorized = false;
  } else {
    rejectUnauthorized = true;
  }

  return { rejectUnauthorized, ...(ca ? { ca } : {}) };
}

/**
 * Returns the singleton database handle.
 * - DATABASE_URL set   → real PostgreSQL via node-postgres (production)
 * - DATABASE_URL empty → embedded PGlite (zero-install development, §64)
 */
export async function getDb(): Promise<Database> {
  if (db) return db;
  if (env.isProd && env.mongoUri && !env.databaseUrl) {
    throw new Error(
      "MONGODB_URI is set in production without DATABASE_URL; runtime persistence uses PostgreSQL. Configure DATABASE_URL instead of falling back to ephemeral PGlite.",
    );
  }
  if (env.databaseUrl) {
    let host = "unknown";
    try { host = new URL(env.databaseUrl).hostname; } catch { /* ignore */ }
    dbMeta.engine = "postgres";
    dbMeta.target = host;
    console.log(`[prorouter] Database engine: PostgreSQL (host=${host})`);
    const ssl = buildPgSslConfig(env.databaseUrl);
    const poolMax = Math.max(1, Number(process.env.PG_POOL_MAX) || 15);
    // Normalize sslmode=prefer|require|verify-ca -> verify-full (when uselibpqcompat is not set)
    // to preserve current strict TLS behavior and silence pg-connection-string deprecation warnings.
    let connectionString = env.databaseUrl;
    if (!/uselibpqcompat=/i.test(connectionString)) {
      connectionString = connectionString.replace(
        /([?&]sslmode=)(?:prefer|require|verify-ca)(?=&|$)/i,
        "$1verify-full",
      );
    }
    pool = new Pool({
      connectionString,
      max: poolMax,
      connectionTimeoutMillis: 10_000,
      idleTimeoutMillis: 30_000,
      statement_timeout: 30_000,
      ...(ssl ? { ssl } : {}),
    });
    pool.on("error", (err) => {
      dbMeta.lastError = err?.message || String(err);
      console.warn("[prorouter] PostgreSQL pool warning:", err?.message || err);
    });
    db = drizzleNode(pool, { schema });
  } else {
    const dir = path.isAbsolute(env.databaseDir) ? env.databaseDir : path.join(repoRoot, env.databaseDir);
    dbMeta.engine = "pglite";
    dbMeta.target = dir;
    console.log(`[prorouter] Database engine: PGlite (${dir})`);
    fs.mkdirSync(dir, { recursive: true });
    pglite = new PGlite(dir, { relaxedDurability: true });
    db = drizzlePglite(pglite, { schema });
  }
  return db;
}

export async function closeDb(): Promise<void> {
  if (pglite) await pglite.close();
  if (pool) await pool.end();
  db = null;
  pglite = null;
  pool = null;
}

function readJournalMeta(migrationsFolder: string): { count: number; latestWhen: number } | null {
  try {
    const journalPath = path.join(migrationsFolder, "meta", "_journal.json");
    if (!fs.existsSync(journalPath)) return null;
    const raw = JSON.parse(fs.readFileSync(journalPath, "utf8")) as {
      entries?: Array<{ when?: number }>;
    };
    const entries = raw.entries ?? [];
    if (entries.length === 0) return null;
    const latestWhen = entries.reduce((max, e) => Math.max(max, Number(e.when ?? 0)), 0);
    return { count: entries.length, latestWhen };
  } catch {
    return null;
  }
}

async function isPostgresSchemaCurrent(pgPool: Pool, expected: { count: number; latestWhen: number }): Promise<boolean> {
  try {
    const res = await pgPool.query<{ cnt: number; max_ts: string | number }>(
      "SELECT COUNT(*)::int AS cnt, COALESCE(MAX(created_at), 0)::bigint AS max_ts FROM drizzle.__drizzle_migrations",
    );
    const row = res.rows[0];
    if (!row) return false;
    return Number(row.cnt) >= expected.count && Number(row.max_ts) >= expected.latestWhen;
  } catch {
    return false;
  }
}

const MIGRATION_LOCK_KEY = 74190231;

/** Run pending SQL migrations from packages/database/migrations. */
export async function runMigrations(opts: { force?: boolean } = {}): Promise<void> {
  const database = await getDb();
  if (!opts.force && process.env.SKIP_STARTUP_MIGRATIONS === "true") {
    setDbMigrationStatus("ok");
    console.log("[prorouter] SKIP_STARTUP_MIGRATIONS=true — skipping startup migrations.");
    return;
  }

  const migrationsFolder = path.join(repoRoot, "packages", "database", "migrations");
  try {
    if (env.databaseUrl && pool) {
      const journalMeta = readJournalMeta(migrationsFolder);
      if (journalMeta && (await isPostgresSchemaCurrent(pool, journalMeta))) {
        setDbMigrationStatus("ok");
        return;
      }

      const lockClient = await pool.connect();
      try {
        await lockClient.query("SELECT pg_advisory_lock($1)", [MIGRATION_LOCK_KEY]);
        if (journalMeta && (await isPostgresSchemaCurrent(pool, journalMeta))) {
          setDbMigrationStatus("ok");
          return;
        }
        const { migrate } = await import("drizzle-orm/node-postgres/migrator");
        await migrate(database as NodePgDatabase<typeof schema>, { migrationsFolder });
      } finally {
        await lockClient.query("SELECT pg_advisory_unlock($1)", [MIGRATION_LOCK_KEY]).catch(() => {});
        lockClient.release();
      }
    } else {
      const { migrate } = await import("drizzle-orm/pglite/migrator");
      await migrate(database as PgliteDatabase<typeof schema>, { migrationsFolder });
    }
    setDbMigrationStatus("ok");
  } catch (err) {
    setDbMigrationStatus("error", err instanceof Error ? err.message : String(err));
    throw err;
  }
}

export { schema };
export { seedDatabase } from "./seed.js";