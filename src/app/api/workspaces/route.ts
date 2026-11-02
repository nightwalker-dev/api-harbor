import { apiHandler, readJsonBody } from "@/server/http/handler";
import * as workspaceService from "@/server/services/workspaces";

export const GET = apiHandler(async (_req, ctx) => {
  return workspaceService.listMyWorkspaces(ctx);
});

export const POST = apiHandler(async (req, ctx) => {
  const body = await readJsonBody(req);
  return workspaceService.createWorkspace(ctx, body);
});
