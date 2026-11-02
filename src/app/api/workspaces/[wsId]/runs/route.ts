import { apiHandler, readJsonBody } from "@/server/http/handler";
import * as runService from "@/server/services/runs";

export const GET = apiHandler(async (_req, ctx, params) => {
  const wsId = String(params.wsId);
  const limit = Number(ctx.searchParams.get("limit")) || 50;
  return runService.listRuns(ctx, wsId, limit);
});

export const POST = apiHandler(async (req, ctx, params) => {
  const wsId = String(params.wsId);
  const body = await readJsonBody(req);
  return runService.startRun(ctx, wsId, body);
});
