import { NextResponse } from "next/server";
import { apiHandler } from "@/server/http/handler";
import { clearCapturedMessages, getMailHogMessages } from "@/server/mail/capture";

export const GET = apiHandler(async (_req, ctx) => {
  const mailhogData = await getMailHogMessages(ctx.db);
  return NextResponse.json(mailhogData);
});

export const DELETE = apiHandler(async (_req, ctx) => {
  await clearCapturedMessages(ctx.db);
  return NextResponse.json({ ok: true, message: "Captured mail cleared" });
});
