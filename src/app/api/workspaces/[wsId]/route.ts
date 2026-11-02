import { apiHandler } from "@/server/http/handler";
import * as workspaceService from "@/server/services/workspaces";

export const GET = apiHandler(async (_req, ctx, params) => {
  const wsId = String(params.wsId);
  return workspaceService.getWorkspace(ctx, wsId);
});
