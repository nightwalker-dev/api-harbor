import fs from "node:fs";
import path from "node:path";

function loadEnv(): { databaseUrl?: string; pgliteDir: string } {
  let databaseUrl = process.env.DATABASE_URL;
  let pgliteDir = process.env.PGLITE_DIR || ".data/pglite";

  const envFile = path.resolve(process.cwd(), ".env.local");
  if (fs.existsSync(envFile)) {
    const lines = fs.readFileSync(envFile, "utf8").split("\n");
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const idx = trimmed.indexOf("=");
      if (idx !== -1) {
        const key = trimmed.slice(0, idx).trim();
        const val = trimmed.slice(idx + 1).trim();
        if (key === "DATABASE_URL" && val) databaseUrl = val;
        if (key === "PGLITE_DIR" && val) pgliteDir = val;
      }
    }
  }

  return { databaseUrl, pgliteDir };
}

async function main() {
  const env = loadEnv();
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
    const pgliteFullPath = path.resolve(env.pgliteDir);
    fs.mkdirSync(pgliteFullPath, { recursive: true });
    const { PGlite } = await import("@electric-sql/pglite");
    const { drizzle } = await import("drizzle-orm/pglite");
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    const client = new PGlite(pgliteFullPath);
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
