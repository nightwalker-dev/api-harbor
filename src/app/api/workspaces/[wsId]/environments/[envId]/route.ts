import { apiHandler, readJsonBody } from "@/server/http/handler";
import * as envService from "@/server/services/environments";

export const PATCH = apiHandler(async (req, ctx, params) => {
  const wsId = String(params.wsId);
  const envId = String(params.envId);
  const body = await readJsonBody(req);
  return envService.updateEnvironment(ctx, wsId, envId, body);
});

export const DELETE = apiHandler(async (_req, ctx, params) => {
  const wsId = String(params.wsId);
  const envId = String(params.envId);
  await envService.deleteEnvironment(ctx, wsId, envId);
  return { ok: true };
});
