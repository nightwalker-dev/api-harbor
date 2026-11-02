import { apiHandler, readJsonBody } from "@/server/http/handler";
import * as collectionService from "@/server/services/collections";

export const GET = apiHandler(async (_req, ctx, params) => {
  const wsId = String(params.wsId);
  const reqId = String(params.reqId);
  return collectionService.getRequest(ctx, wsId, reqId);
});

export const PATCH = apiHandler(async (req, ctx, params) => {
  const wsId = String(params.wsId);
  const reqId = String(params.reqId);
  const body = await readJsonBody(req);
  return collectionService.updateRequest(ctx, wsId, reqId, body);
});

export const DELETE = apiHandler(async (_req, ctx, params) => {
  const wsId = String(params.wsId);
  const reqId = String(params.reqId);
  await collectionService.deleteRequest(ctx, wsId, reqId);
  return { ok: true };
});
