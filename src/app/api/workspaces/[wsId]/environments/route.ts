import { apiHandler, readJsonBody } from "@/server/http/handler";
import * as envService from "@/server/services/environments";

export const GET = apiHandler(async (_req, ctx, params) => {
  const wsId = String(params.wsId);
  return envService.listEnvironments(ctx, wsId);
});

export const POST = apiHandler(async (req, ctx, params) => {
  const wsId = String(params.wsId);
  const body = await readJsonBody(req);
  return envService.createEnvironment(ctx, wsId, body);
});
