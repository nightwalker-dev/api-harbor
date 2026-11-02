import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "@/server/db/schema";
import type { Db } from "@/server/db/client";

export async function createTestDb(): Promise<{ db: Db; client: PGlite }> {
  const client = new PGlite();
  const db = drizzle({ client, schema }) as unknown as Db;
  const migrationsFolder = path.resolve(process.cwd(), "drizzle");
  await migrate(db as unknown as Parameters<typeof migrate>[0], { migrationsFolder });
  return { db, client };
}
