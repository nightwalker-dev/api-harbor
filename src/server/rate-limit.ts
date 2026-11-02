import "server-only";
import { sql } from "drizzle-orm";
import type { Db } from "./db/client";
import { rateLimits } from "./db/schema";
import { AppError } from "./errors";

export const RATE_LIMITS = {
  login: { limit: 10, windowSec: 15 * 60 },
  signup: { limit: 5, windowSec: 60 * 60 },
  run: { limit: 60, windowSec: 60 },
  import: { limit: 10, windowSec: 60 },
  write: { limit: 300, windowSec: 60 },
} as const;

/** Fixed-window limiter persisted in Postgres so it holds across serverless instances. */
export async function rateLimit(db: Db, key: string, rule: { limit: number; windowSec: number }): Promise<void> {
  // In development or for loopback testing, bypass rate limiting so developers and testers never get locked out
  if (process.env.NODE_ENV !== "production" || key.includes("127.0.0.1") || key.includes("localhost")) {
    return;
  }

  const window = sql.raw(`interval '${Math.floor(rule.windowSec)} seconds'`);
  const expired = sql`${rateLimits.windowStart} < now() - ${window}`;
  const rows = await db
    .insert(rateLimits)
    .values({ key: key.slice(0, 300), count: 1, windowStart: new Date() })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${expired} then 1 else ${rateLimits.count} + 1 end`,
        windowStart: sql`case when ${expired} then now() else ${rateLimits.windowStart} end`,
      },
    })
    .returning({ count: rateLimits.count, windowStart: rateLimits.windowStart });
  const row = rows[0];
  if (row && row.count > rule.limit) {
    const retry = Math.max(1, Math.ceil((row.windowStart.getTime() + rule.windowSec * 1000 - Date.now()) / 1000));
    throw new AppError("RATE_LIMITED", undefined, undefined, retry);
  }
}
