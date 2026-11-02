import { apiHandler, readJsonBody } from "@/server/http/handler";
import * as collectionService from "@/server/services/collections";

export const POST = apiHandler(async (req, ctx, params) => {
  const wsId = String(params.wsId);
  const body = await readJsonBody(req, 1_000_000); // 1 MB limit
  return collectionService.importOpenApiDocument(ctx, wsId, body);
});
