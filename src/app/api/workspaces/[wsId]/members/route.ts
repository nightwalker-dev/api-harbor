import { apiHandler, readJsonBody } from "@/server/http/handler";
import * as workspaceService from "@/server/services/workspaces";

export const GET = apiHandler(async (_req, ctx, params) => {
  const wsId = String(params.wsId);
  return workspaceService.listMembers(ctx, wsId);
});

export const POST = apiHandler(async (req, ctx, params) => {
  const wsId = String(params.wsId);
  const body = await readJsonBody(req);
  return workspaceService.addMember(ctx, wsId, body);
});

export const DELETE = apiHandler(async (req, ctx, params) => {
  const wsId = String(params.wsId);
  const userId = ctx.searchParams.get("userId");
  return workspaceService.removeMember(ctx, wsId, userId);
});
