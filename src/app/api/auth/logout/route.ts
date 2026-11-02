import { NextResponse, type NextRequest } from "next/server";
import { apiHandler } from "@/server/http/handler";
import { destroySession } from "@/server/auth/session";
import { SESSION_COOKIE } from "@/server/auth/current";

export const POST = apiHandler(async (req: NextRequest, ctx) => {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (token) {
    await destroySession(ctx.db, token);
  }
  const res = NextResponse.json({ data: { ok: true } }, { status: 200 });
  res.cookies.delete(SESSION_COOKIE);
  return res;
});
