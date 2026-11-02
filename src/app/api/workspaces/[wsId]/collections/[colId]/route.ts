import { apiHandler, readJsonBody } from "@/server/http/handler";
import * as collectionService from "@/server/services/collections";

export const PATCH = apiHandler(async (req, ctx, params) => {
  const wsId = String(params.wsId);
  const colId = String(params.colId);
  const body = await readJsonBody(req);
  return collectionService.updateCollection(ctx, wsId, colId, body);
});

export const DELETE = apiHandler(async (_req, ctx, params) => {
  const wsId = String(params.wsId);
  const colId = String(params.colId);
  await collectionService.deleteCollection(ctx, wsId, colId);
  return { ok: true };
});
