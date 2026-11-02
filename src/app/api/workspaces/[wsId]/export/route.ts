import { NextResponse } from "next/server";
import { apiHandler } from "@/server/http/handler";
import * as collectionService from "@/server/services/collections";

export const GET = apiHandler(async (_req, ctx, params) => {
  const wsId = String(params.wsId);
  const collectionId = ctx.searchParams.get("collectionId");
  const format = ctx.searchParams.get("format") || "yaml";
  const environmentId = ctx.searchParams.get("environmentId") || undefined;

  const result = await collectionService.exportCollection(ctx, wsId, {
    collectionId,
    format,
    environmentId,
  });

  const contentType = result.format === "yaml" ? "application/yaml" : "application/json";
  return new NextResponse(result.body, {
    status: 200,
    headers: {
      "Content-Type": `${contentType}; charset=utf-8`,
      "Content-Disposition": `attachment; filename="${result.filename}"`,
    },
  });
});
