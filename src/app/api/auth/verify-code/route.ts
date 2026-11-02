import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { apiHandler, readJsonBody } from "@/server/http/handler";
import { verifyOtpCode } from "@/server/mail/service";
import { users } from "@/server/db/schema";
import { createSession } from "@/server/auth/session";
import { SESSION_COOKIE, sessionCookieOptions } from "@/server/auth/current";
import { z } from "zod";

const Schema = z.object({
  email: z.string().email(),
  code: z.string().min(4).max(12),
});

export const POST = apiHandler(async (req: NextRequest, ctx) => {
  const body = await readJsonBody(req);
  const parsed = Schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: { message: "Email and verification code are required" } }, { status: 400 });
  }

  const email = parsed.data.email.toLowerCase().trim();
  const code = parsed.data.code.trim();

  // Verify the OTP code
  await verifyOtpCode(ctx.db, email, code);

  // Find or create the verified user account
  let [user] = await ctx.db.select().from(users).where(eq(users.email, email)).limit(1);

  if (!user) {
    [user] = await ctx.db
      .insert(users)
      .values({
        email,
        passwordHash: "verified_email_account",
        emailVerified: true,
      })
      .returning();
  } else if (!user.emailVerified) {
    await ctx.db
      .update(users)
      .set({ emailVerified: true })
      .where(eq(users.id, user.id));
  }

  // Issue verified session cookie
  const session = await createSession(ctx.db, user!.id);
  const res = NextResponse.json({
    data: {
      ok: true,
      user: { userId: user!.id, email: user!.email },
    },
  }, { status: 200 });

  res.cookies.set(SESSION_COOKIE, session.token, sessionCookieOptions(session.expiresAt));
  return res;
});
