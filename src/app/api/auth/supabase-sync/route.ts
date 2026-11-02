import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { apiHandler, readJsonBody } from "@/server/http/handler";
import { users } from "@/server/db/schema";
import { createSession } from "@/server/auth/session";
import { SESSION_COOKIE, sessionCookieOptions } from "@/server/auth/current";
import { z } from "zod";

const SupabaseSyncInput = z.object({
  email: z.string().email(),
  supabaseUserId: z.string().optional(),
});

export const POST = apiHandler(async (req: NextRequest, ctx) => {
  const body = await readJsonBody(req);
  const parsed = SupabaseSyncInput.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const email = parsed.data.email.toLowerCase();

  // Find or create the user record in database
  let [user] = await ctx.db.select().from(users).where(eq(users.email, email)).limit(1);

  if (!user) {
    [user] = await ctx.db
      .insert(users)
      .values({
        email,
        passwordHash: "supabase_managed_auth",
      })
      .returning();
  }

  // Create local session for the verified user
  const session = await createSession(ctx.db, user!.id);
  const res = NextResponse.json({ data: { user: { userId: user!.id, email: user!.email } } }, { status: 200 });
  res.cookies.set(SESSION_COOKIE, session.token, sessionCookieOptions(session.expiresAt));
  return res;
});
