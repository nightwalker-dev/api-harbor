import { NextResponse, type NextRequest } from "next/server";
import { apiHandler, readJsonBody } from "@/server/http/handler";
import * as authService from "@/server/services/auth";
import { SESSION_COOKIE, sessionCookieOptions } from "@/server/auth/current";

export const POST = apiHandler(async (req: NextRequest, ctx) => {
  const body = await readJsonBody(req);
  const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";
  const result = await authService.signup(ctx.db, body, clientIp);
  const res = NextResponse.json({ data: { user: result.actor } }, { status: 201 });
  res.cookies.set(SESSION_COOKIE, result.token, sessionCookieOptions(result.expiresAt));
  return res;
});
