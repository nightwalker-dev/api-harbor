import { apiHandler } from "@/server/http/handler";
import * as runService from "@/server/services/runs";

export const GET = apiHandler(async (_req, ctx, params) => {
  const wsId = String(params.wsId);
  const requestId = ctx.searchParams.get("requestId");
  const environmentId = ctx.searchParams.get("environmentId") || undefined;
  const limit = ctx.searchParams.get("limit") || undefined;
  return runService.getRequestHistory(ctx, wsId, { requestId, environmentId, limit });
});
