import { NextResponse, type NextRequest } from "next/server";
import { apiHandler, readJsonBody } from "@/server/http/handler";
import { captureOutboundMail } from "@/server/mail/capture";
import { z } from "zod";

const Schema = z.object({
  to: z.string().email(),
  subject: z.string().min(1),
  body: z.string().min(1),
  mcpSource: z.string().default("MCP:Agent"),
  code: z.string().optional(),
});

export const POST = apiHandler(async (req: NextRequest, ctx) => {
  const body = await readJsonBody(req);
  const parsed = Schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: { message: "Invalid MCP mail payload" } }, { status: 400 });
  }

  const result = await captureOutboundMail(ctx.db, parsed.data);
  return {
    ok: true,
    message: "MCP outbound email captured successfully",
    id: result.id,
    capturedAt: result.capturedAt,
  };
});
