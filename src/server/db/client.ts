import "server-only";
import path from "node:path";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";
import { getEnv } from "../env";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

const globalForDb = globalThis as unknown as { __harborDb?: Promise<Db> };

export const MIGRATIONS_DIR = path.join(process.cwd(), "drizzle");

async function connect(): Promise<Db> {
  const env = getEnv();
  if (env.databaseUrl) {
    // Neon (primary persistence). Migrations are applied explicitly via `npm run db:migrate`.
    const { Pool } = await import("@neondatabase/serverless");
    const { drizzle } = await import("drizzle-orm/neon-serverless");
    const pool = new Pool({ connectionString: env.databaseUrl, max: 5 });
    return drizzle({ client: pool, schema }) as unknown as Db;
  }
  // Local development only (refused in production by getEnv()).
  const fs = await import("node:fs");
  const fullPath = path.resolve(env.pgliteDir);
  fs.mkdirSync(fullPath, { recursive: true });
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const client = new PGlite(fullPath);
  const db = drizzle({ client, schema });
  await migrate(db, { migrationsFolder: MIGRATIONS_DIR });
  return db as unknown as Db;
}

export function getDb(): Promise<Db> {
  if (!globalForDb.__harborDb) {
    globalForDb.__harborDb = connect().catch((e) => {
      globalForDb.__harborDb = undefined;
      throw e;
    });
  }
  return globalForDb.__harborDb;
}
