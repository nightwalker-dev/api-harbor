import "server-only";
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { runResults, testRuns } from "../db/schema";

export type TestRunRow = typeof testRuns.$inferSelect;
export type RunResultRow = typeof runResults.$inferSelect;
export type NewRunResult = Omit<typeof runResults.$inferInsert, "runId" | "workspaceId" | "id" | "createdAt">;

export async function insertRun(
  db: Db,
  run: Omit<typeof testRuns.$inferInsert, "id">,
  results: NewRunResult[],
): Promise<{ run: TestRunRow; results: RunResultRow[] }> {
  return db.transaction(async (tx) => {
    const [r] = await tx.insert(testRuns).values(run).returning();
    const rows = results.length
      ? await tx
          .insert(runResults)
          .values(results.map((x) => ({ ...x, runId: r!.id, workspaceId: run.workspaceId })))
          .returning()
      : [];
    return { run: r!, results: rows };
  });
}

export async function listRuns(db: Db, workspaceId: string, limit: number): Promise<TestRunRow[]> {
  return db.select().from(testRuns).where(eq(testRuns.workspaceId, workspaceId)).orderBy(desc(testRuns.startedAt)).limit(limit);
}

export async function findRun(db: Db, workspaceId: string, runId: string) {
  const [run] = await db
    .select()
    .from(testRuns)
    .where(and(eq(testRuns.workspaceId, workspaceId), eq(testRuns.id, runId)));
  if (!run) return null;
  const results = await db
    .select()
    .from(runResults)
    .where(and(eq(runResults.workspaceId, workspaceId), eq(runResults.runId, runId)))
    .orderBy(runResults.createdAt);
  return { run, results };
}

export async function listRequestHistory(db: Db, workspaceId: string, requestId: string, environmentId: string | null, limit: number) {
  const conds = [eq(runResults.workspaceId, workspaceId), eq(runResults.requestId, requestId)];
  if (environmentId) conds.push(eq(runResults.environmentId, environmentId));
  return db
    .select({
      id: runResults.id,
      runId: runResults.runId,
      createdAt: runResults.createdAt,
      durationMs: runResults.durationMs,
      status: runResults.status,
      ok: runResults.ok,
      errorClass: runResults.errorClass,
    })
    .from(runResults)
    .where(and(...conds))
    .orderBy(desc(runResults.createdAt))
    .limit(limit);
}

export async function findRunResult(db: Db, workspaceId: string, resultId: string): Promise<RunResultRow | null> {
  const [row] = await db
    .select()
    .from(runResults)
    .where(and(eq(runResults.workspaceId, workspaceId), eq(runResults.id, resultId)));
  return row ?? null;
}
