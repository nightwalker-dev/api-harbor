import { apiHandler } from "@/server/http/handler";
import * as runService from "@/server/services/runs";

export const GET = apiHandler(async (_req, ctx, params) => {
  const wsId = String(params.wsId);
  const runId = String(params.runId);
  return runService.getRun(ctx, wsId, runId);
});
