import { NextResponse, type NextRequest } from "next/server";
import { apiHandler, readJsonBody } from "@/server/http/handler";
import * as authService from "@/server/services/auth";

export const POST = apiHandler(async (req: NextRequest, ctx) => {
  const body = await readJsonBody(req);
  const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";
  const result = await authService.registerPendingUser(ctx.db, body, clientIp);
  return NextResponse.json({
    data: {
      ok: true,
      requiresVerification: true,
      email: result.email,
      message: "Verification code dispatched. Enter the code to activate your account.",
    },
  }, { status: 201 });
});
