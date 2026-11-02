import path from "node:path";
import { getEnv } from "../src/server/env";

async function main() {
  const env = getEnv();
  const migrationsFolder = path.resolve(process.cwd(), "drizzle");

  if (env.databaseUrl) {
    console.log("Applying migrations to Neon database (DATABASE_URL)...");
    const { Pool } = await import("@neondatabase/serverless");
    const { drizzle } = await import("drizzle-orm/neon-serverless");
    const { migrate } = await import("drizzle-orm/neon-serverless/migrator");
    const pool = new Pool({ connectionString: env.databaseUrl });
    const db = drizzle({ client: pool });
    await migrate(db, { migrationsFolder });
    await pool.end();
    console.log("✓ Migrations applied successfully to Neon.");
  } else {
    console.log(`Applying migrations to local PGlite (${env.pgliteDir})...`);
    const { PGlite } = await import("@electric-sql/pglite");
    const { drizzle } = await import("drizzle-orm/pglite");
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    const client = new PGlite(path.resolve(env.pgliteDir));
    const db = drizzle({ client });
    await migrate(db, { migrationsFolder });
    await client.close();
    console.log("✓ Migrations applied successfully to PGlite.");
  }
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
