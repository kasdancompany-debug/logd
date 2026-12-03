import path from "node:path";
import * as schema from "./schema";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";

export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;

const MIGRATIONS = path.join(process.cwd(), "drizzle");

// Kept on globalThis so every bundle in the process (pages, actions, route handlers,
// and dev hot reloads) shares one connection — two PGlite instances on one folder would corrupt it.
const g = globalThis as unknown as { __logdDb?: Promise<DB> };

/**
 * Production: set DATABASE_URL (Supabase / Neon / any Postgres). Migrations run at deploy time.
 * Local: no setup at all — an embedded Postgres (PGlite) lives in ./.data and migrates itself.
 */
export function getDb(): Promise<DB> {
  if (!g.__logdDb) {
    g.__logdDb = connect().catch((e) => {
      g.__logdDb = undefined; // don't cache a failed connection — retry on the next request
      throw e;
    });
  }
  return g.__logdDb;
}

async function connect(): Promise<DB> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const postgres = (await import("postgres")).default;
    // prepare:false keeps us compatible with Supabase's transaction pooler.
    const client = postgres(url, { prepare: false, max: 5 });
    return drizzle(client, { schema }) as unknown as DB;
  }
  if (process.env.VERCEL) {
    throw new Error("DATABASE_URL is not set. See README → Deploying.");
  }
  return createLocalDb(path.join(process.cwd(), ".data", "pglite"));
}

/** Embedded Postgres. Pass no dir for an in-memory database (used by tests). */
export async function createLocalDb(dataDir?: string): Promise<DB> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  if (dataDir) (await import("node:fs")).mkdirSync(dataDir, { recursive: true });
  const client = dataDir ? new PGlite(dataDir) : new PGlite();
  const db = drizzle({ client, schema });
  await migrate(db, { migrationsFolder: MIGRATIONS });
  return db as unknown as DB;
}

/** Tests swap in an isolated in-memory database. */
export function setDbForTests(db: DB) {
  g.__logdDb = Promise.resolve(db);
}

export { schema };
