import "server-only";
import { z } from "zod";
import { CollectionInput, Id, OpenApiImportInput, RequestInput, RequestUpdate } from "@/domain/model";
import { compileSchema } from "@/domain/schema";
import { OpenApiError, exportOpenApi, importOpenApi } from "@/domain/openapi";
import { authorize } from "../authz";
import { AppError, notFound } from "../errors";
import { RATE_LIMITS, rateLimit } from "../rate-limit";
import * as repo from "../repos/collections";
import * as envRepo from "../repos/environments";
import { parse, type Ctx } from "./context";

function assertSchemaCompiles(schema: Record<string, unknown> | null) {
  if (!schema) return;
  const c = compileSchema(schema);
  if (!c.ok) throw new AppError("VALIDATION", "Response schema is not a valid JSON Schema.", [{ path: "responseSchema", message: c.error }]);
}

export async function createCollection(ctx: Ctx, workspaceId: string, raw: unknown) {
  await authorize(ctx.db, ctx.actor, workspaceId, "write");
  return repo.insertCollection(ctx.db, workspaceId, parse(CollectionInput, raw));
}

export async function updateCollection(ctx: Ctx, workspaceId: string, id: string, raw: unknown) {
  await authorize(ctx.db, ctx.actor, workspaceId, "write");
  const row = await repo.updateCollectionRow(ctx.db, workspaceId, parse(Id, id), parse(CollectionInput, raw));
  if (!row) throw notFound("Collection");
  return row;
}

export async function deleteCollection(ctx: Ctx, workspaceId: string, id: string) {
  await authorize(ctx.db, ctx.actor, workspaceId, "write");
  if (!(await repo.deleteCollectionRow(ctx.db, workspaceId, parse(Id, id)))) throw notFound("Collection");
}

export async function createRequest(ctx: Ctx, workspaceId: string, raw: unknown) {
  await authorize(ctx.db, ctx.actor, workspaceId, "write");
  const input = parse(RequestInput, raw);
  // Boundary: the target collection must belong to this workspace.
  if (!(await repo.findCollection(ctx.db, workspaceId, input.collectionId))) throw notFound("Collection");
  assertSchemaCompiles(input.responseSchema);
  const { collectionId, ...rest } = input;
  const [row] = await repo.insertRequests(ctx.db, workspaceId, collectionId, [rest]);
  return row!;
}

export async function getRequest(ctx: Ctx, workspaceId: string, id: string) {
  await authorize(ctx.db, ctx.actor, workspaceId, "read");
  const row = await repo.findRequest(ctx.db, workspaceId, parse(Id, id));
  if (!row) throw notFound("Request");
  return row;
}

export async function updateRequest(ctx: Ctx, workspaceId: string, id: string, raw: unknown) {
  await authorize(ctx.db, ctx.actor, workspaceId, "write");
  const input = parse(RequestUpdate, raw);
  assertSchemaCompiles(input.responseSchema);
  const row = await repo.updateRequestRow(ctx.db, workspaceId, parse(Id, id), input);
  if (!row) throw notFound("Request");
  return row;
}

export async function deleteRequest(ctx: Ctx, workspaceId: string, id: string) {
  await authorize(ctx.db, ctx.actor, workspaceId, "write");
  if (!(await repo.deleteRequestRow(ctx.db, workspaceId, parse(Id, id)))) throw notFound("Request");
}

export async function importOpenApiDocument(ctx: Ctx, workspaceId: string, raw: unknown) {
  await authorize(ctx.db, ctx.actor, workspaceId, "write");
  await rateLimit(ctx.db, `import:${ctx.actor!.userId}`, RATE_LIMITS.import);
  const input = parse(OpenApiImportInput, raw);
  let imported;
  try {
    imported = importOpenApi(input.text);
  } catch (e) {
    if (e instanceof OpenApiError) throw new AppError("VALIDATION", e.message);
    throw new AppError("VALIDATION", "Could not import that document.");
  }
  // Re-validate every generated request against the same contract as manual edits.
  const items = imported.requests.map((r) => RequestUpdate.safeParse(r)).flatMap((r) => (r.success ? [r.data] : []));
  const skipped = imported.requests.length - items.length;
  const valid = items.filter((r) => !r.responseSchema || compileSchema(r.responseSchema).ok);
  const warnings = [...imported.warnings];
  if (skipped) warnings.push(`${skipped} operation(s) skipped: they did not pass validation`);
  if (valid.length < items.length) warnings.push(`${items.length - valid.length} operation(s) skipped: invalid response schema`);

  const result = await ctx.db.transaction(async (tx) => {
    const collection = await repo.insertCollection(tx as typeof ctx.db, workspaceId, {
      name: input.collectionName ?? imported.name,
      description: imported.description,
    });
    const rows = await repo.insertRequests(tx as typeof ctx.db, workspaceId, collection.id, valid);
    return { collection, count: rows.length };
  });
  return { ...result, baseUrl: imported.baseUrl, warnings };
}

export const ExportQuery = z.object({
  collectionId: Id,
  format: z.enum(["json", "yaml"]).default("yaml"),
  environmentId: Id.optional(),
});

export async function exportCollection(ctx: Ctx, workspaceId: string, raw: unknown) {
  await authorize(ctx.db, ctx.actor, workspaceId, "read");
  const q = parse(ExportQuery, raw);
  const collection = await repo.findCollection(ctx.db, workspaceId, q.collectionId);
  if (!collection) throw notFound("Collection");
  const reqs = await repo.listCollectionRequests(ctx.db, workspaceId, collection.id);
  let baseUrl: string | undefined;
  if (q.environmentId) {
    const env = await envRepo.findEnvironment(ctx.db, workspaceId, q.environmentId);
    if (!env) throw notFound("Environment");
    baseUrl = env.variables.find((v) => v.key === "baseUrl")?.value;
  }
  const body = exportOpenApi(collection, reqs, { baseUrl, format: q.format });
  return { body, filename: `${collection.name.replace(/[^A-Za-z0-9_-]+/g, "-").slice(0, 60) || "collection"}.openapi.${q.format}`, format: q.format };
}
