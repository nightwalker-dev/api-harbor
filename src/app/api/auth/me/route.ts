import { apiHandler } from "@/server/http/handler";

export const GET = apiHandler(async (_req, ctx) => {
  return { user: ctx.actor };
});
