import { NextResponse, type NextRequest } from "next/server";
import { apiHandler, readJsonBody } from "@/server/http/handler";
import { sendVerificationOtp } from "@/server/mail/service";
import { z } from "zod";

const Schema = z.object({
  email: z.string().email(),
});

export const POST = apiHandler(async (req: NextRequest, ctx) => {
  const body = await readJsonBody(req);
  const parsed = Schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: { message: "Valid email address required" } }, { status: 400 });
  }

  const result = await sendVerificationOtp(ctx.db, parsed.data.email);
  return {
    ok: true,
    message: "Verification code dispatched successfully",
    messageId: result.messageId,
  };
});
