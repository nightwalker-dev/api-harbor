import "server-only";
import { z } from "zod";

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  DATABASE_URL: z
    .string()
    .optional()
    .transform((v) => (v ? v : undefined))
    .refine((v) => v === undefined || /^postgres(ql)?:\/\//.test(v), "DATABASE_URL must be a postgres:// URL"),
  PGLITE_DIR: z.string().default(".data/pglite"),
  SECRETS_KEY: z
    .string({ error: "SECRETS_KEY is required (run `npm run setup`)" })
    .refine((v) => Buffer.from(v, "base64").length === 32, "SECRETS_KEY must be 32 bytes, base64-encoded"),
  ALLOW_PRIVATE_TARGETS: z.enum(["true", "false"]).default("false"),
});

export interface ServerEnv {
  nodeEnv: "development" | "production" | "test";
  databaseUrl: string | undefined;
  pgliteDir: string;
  secretsKey: Buffer;
  allowPrivateTargets: boolean;
}

let cached: ServerEnv | undefined;

/** Lazily validated so `next build` does not require runtime secrets. */
export function getEnv(): ServerEnv {
  if (cached) return cached;
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid server environment: ${msg}`);
  }
  const e = parsed.data;
  if (e.NODE_ENV === "production" && !e.DATABASE_URL) {
    throw new Error("Invalid server environment: DATABASE_URL (Neon) is required in production");
  }
  cached = {
    nodeEnv: e.NODE_ENV,
    databaseUrl: e.DATABASE_URL,
    pgliteDir: e.PGLITE_DIR,
    secretsKey: Buffer.from(e.SECRETS_KEY, "base64"),
    // Never allowed in production regardless of flag.
    allowPrivateTargets: e.NODE_ENV !== "production" && e.ALLOW_PRIVATE_TARGETS === "true",
  };
  return cached;
}
