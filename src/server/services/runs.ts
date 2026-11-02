import "server-only";
import { z } from "zod";
import { evaluateAssertions, type AssertionResult } from "@/domain/assertions";
import { computeHistoryStats } from "@/domain/history";
import { Id, LIMITS, RunInput } from "@/domain/model";
import { prepareRequest } from "@/domain/prepare";
import { redactHeaders, redactText, redactUrl, truncate } from "@/domain/redact";
import { compileSchema } from "@/domain/schema";
import { authorize } from "../authz";
import type { Evidence } from "../db/schema";
import { getEnv } from "../env";
import { AppError, notFound } from "../errors";
import { RATE_LIMITS, rateLimit } from "../rate-limit";
import * as colRepo from "../repos/collections";
import * as envRepo from "../repos/environments";
import * as runRepo from "../repos/runs";
import { executeHttp, type Transport } from "../runner/executor";
import { parse, type Ctx } from "./context";

export interface RunDeps {
  transport?: Transport;
  allowPrivate?: boolean;
}

async function executeOne(
  req: colRepo.RequestRow,
  vars: Record<string, string>,
  secretValues: Record<string, string>,
  environmentId: string | null,
  transport: Transport,
  allowPrivate: boolean,
): Promise<runRepo.NewRunResult> {
  const base = { requestId: req.id, environmentId, requestName: req.name, method: req.method };
  const prepared = prepareRequest(req, { vars, secrets: secretValues });
  // Redact every value of every secret in this workspace, not just the ones this request used.
  const allSecrets = Object.values(secretValues);

  if (!prepared.ok) {
    const secretsUsed = [...allSecrets, ...prepared.secretValues];
    return {
      ...base,
      url: redactUrl(req.url, secretsUsed),
      status: null,
      durationMs: 0,
      ok: false,
      errorClass: prepared.errorClass,
      errorMessage: redactText(prepared.message, secretsUsed),
      assertionResults: [],
      evidence: { request: { method: req.method, url: redactUrl(req.url, secretsUsed), headers: [], body: null, bodyTruncated: false }, response: null },
    };
  }

  const secretsUsed = [...allSecrets, ...prepared.secretValues];
  const p = prepared.request;
  const reqBody = p.body !== undefined ? truncate(redactText(p.body, secretsUsed)) : null;
  const requestEvidence: Evidence["request"] = {
    method: p.method,
    url: redactUrl(p.url, secretsUsed),
    headers: redactHeaders(p.headers, secretsUsed, prepared.sensitiveHeaders),
    body: reqBody?.text ?? null,
    bodyTruncated: reqBody?.truncated ?? false,
  };

  const res = await transport(p, { allowPrivate });
  if (!res.ok) {
    return {
      ...base,
      url: requestEvidence.url,
      status: null,
      durationMs: res.durationMs,
      ok: false,
      errorClass: res.errorClass,
      errorMessage: redactText(res.message, secretsUsed),
      assertionResults: [],
      evidence: { request: requestEvidence, response: null },
    };
  }

  const headerMap: Record<string, string> = {};
  for (const [k, v] of res.headers) {
    const key = k.toLowerCase();
    headerMap[key] = headerMap[key] ? `${headerMap[key]}, ${v}` : v;
  }
  const compiled = req.responseSchema ? compileSchema(req.responseSchema) : null;
  const validator = compiled && compiled.ok ? compiled.validate : null;
  const assertionResults: AssertionResult[] = evaluateAssertions(
    req.assertions,
    { status: res.status, headers: headerMap, bodyText: res.bodyText, durationMs: res.durationMs },
    validator,
  ).map((a) => ({ ...a, message: redactText(a.message, secretsUsed) }));
  const ok = assertionResults.length > 0 ? assertionResults.every((a) => a.passed) : res.status < 400;
  const resBody = truncate(redactText(res.bodyText, secretsUsed));

  return {
    ...base,
    url: requestEvidence.url,
    status: res.status,
    durationMs: res.durationMs,
    ok,
    errorClass: null,
    errorMessage: res.bodyTruncated ? "Response exceeded size cap and was truncated" : null,
    assertionResults,
    evidence: {
      request: requestEvidence,
      response: {
        status: res.status,
        statusText: res.statusText,
        headers: redactHeaders(res.headers, secretsUsed),
        body: resBody.text,
        bodyTruncated: resBody.truncated || res.bodyTruncated,
        sizeBytes: res.sizeBytes,
      },
    },
  };
}

export async function startRun(ctx: Ctx, workspaceId: string, raw: unknown, deps: RunDeps = {}) {
  await authorize(ctx.db, ctx.actor, workspaceId, "run");
  const input = parse(RunInput, raw);
  await rateLimit(ctx.db, `run:${ctx.actor!.userId}`, RATE_LIMITS.run);

  const env = input.environmentId ? await envRepo.findEnvironment(ctx.db, workspaceId, input.environmentId) : null;
  if (input.environmentId && !env) throw notFound("Environment");

  let targets: colRepo.RequestRow[];
  let label: string;
  if (input.requestId) {
    const r = await colRepo.findRequest(ctx.db, workspaceId, input.requestId);
    if (!r) throw notFound("Request");
    targets = [r];
    label = r.name;
  } else {
    const c = await colRepo.findCollection(ctx.db, workspaceId, input.collectionId!);
    if (!c) throw notFound("Collection");
    targets = (await colRepo.listCollectionRequests(ctx.db, workspaceId, c.id)).slice(0, LIMITS.collectionRunMax);
    if (targets.length === 0) throw new AppError("VALIDATION", "This collection has no requests to run.");
    label = c.name;
  }

  const secretValues = await envRepo.loadSecretValues(ctx.db, workspaceId);
  const vars: Record<string, string> = Object.create(null);
  for (const v of env?.variables ?? []) vars[v.key] = v.value;
  const transport = deps.transport ?? executeHttp;
  const allowPrivate = deps.allowPrivate ?? getEnv().allowPrivateTargets;

  const startedAt = new Date();
  const results: runRepo.NewRunResult[] = [];
  for (const t of targets) results.push(await executeOne(t, vars, secretValues, env?.id ?? null, transport, allowPrivate));
  const finishedAt = new Date();

  const errored = results.filter((r) => r.errorClass).length;
  const passed = results.filter((r) => r.ok).length;
  const failed = results.length - passed - errored;
  return runRepo.insertRun(
    ctx.db,
    {
      workspaceId,
      kind: input.requestId ? "request" : "collection",
      requestId: input.requestId ?? null,
      collectionId: input.collectionId ?? targets[0]?.collectionId ?? null,
      environmentId: env?.id ?? null,
      environmentName: env?.name ?? null,
      label,
      triggeredBy: ctx.actor!.userId,
      status: errored ? "error" : failed ? "failed" : "passed",
      total: results.length,
      passed,
      failed,
      errored,
      durationMs: finishedAt.getTime() - startedAt.getTime(),
      startedAt,
      finishedAt,
    },
    results,
  );
}

export async function listRuns(ctx: Ctx, workspaceId: string, limit = 50) {
  await authorize(ctx.db, ctx.actor, workspaceId, "read");
  return runRepo.listRuns(ctx.db, workspaceId, Math.min(Math.max(1, limit), 200));
}

export async function getRun(ctx: Ctx, workspaceId: string, runId: string) {
  await authorize(ctx.db, ctx.actor, workspaceId, "read");
  const found = await runRepo.findRun(ctx.db, workspaceId, parse(Id, runId));
  if (!found) throw notFound("Run");
  return found;
}

export const HistoryQuery = z.object({
  requestId: Id,
  environmentId: Id.optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

export async function getRequestHistory(ctx: Ctx, workspaceId: string, raw: unknown) {
  await authorize(ctx.db, ctx.actor, workspaceId, "read");
  const q = parse(HistoryQuery, raw);
  const rows = await runRepo.listRequestHistory(ctx.db, workspaceId, q.requestId, q.environmentId ?? null, q.limit);
  const points = rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
  return { points, stats: computeHistoryStats(points) };
}

export async function getRunResult(ctx: Ctx, workspaceId: string, resultId: string) {
  await authorize(ctx.db, ctx.actor, workspaceId, "read");
  const row = await runRepo.findRunResult(ctx.db, workspaceId, parse(Id, resultId));
  if (!row) throw notFound("Result");
  return row;
}
