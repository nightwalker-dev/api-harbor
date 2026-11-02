import "server-only";
import { cookies } from "next/headers";
import { getDb } from "../db/client";
import { resolveSession, type Actor } from "./session";

export const SESSION_COOKIE = process.env.NODE_ENV === "production" ? "__Host-ah_session" : "ah_session";

export function sessionCookieOptions(expires: Date) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    expires,
  };
}

/** For server components / pages. */
export async function getCurrentActor(): Promise<Actor | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const db = await getDb();
  return resolveSession(db, token);
}
