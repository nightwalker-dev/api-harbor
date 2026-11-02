import { apiHandler } from "@/server/http/handler";
import * as envService from "@/server/services/environments";

export const DELETE = apiHandler(async (_req, ctx, params) => {
  const wsId = String(params.wsId);
  const name = String(params.name);
  await envService.deleteSecret(ctx, wsId, name);
  return { ok: true };
});
