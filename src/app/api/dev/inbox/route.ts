import { apiHandler } from "@/server/http/handler";
import { getCapturedInbox } from "@/server/mail/service";

export const GET = apiHandler(async (_req, ctx) => {
  const email = ctx.searchParams.get("email") || undefined;
  const emails = await getCapturedInbox(ctx.db, email);
  return { emails };
});
