import "server-only";
import { eq } from "drizzle-orm";
import { LoginInput, SignupInput } from "@/domain/model";
import type { Db } from "../db/client";
import { users } from "../db/schema";
import { AppError, isUniqueViolation } from "../errors";
import { RATE_LIMITS, rateLimit } from "../rate-limit";
import { DUMMY_HASH, createSession, hashPassword, verifyPassword, type Actor } from "../auth/session";
import { parse } from "./context";

export interface AuthResult {
  actor: Actor;
  token: string;
  expiresAt: Date;
}

export async function signup(db: Db, raw: unknown, clientKey: string): Promise<AuthResult> {
  await rateLimit(db, `signup:${clientKey}`, RATE_LIMITS.signup);
  const input = parse(SignupInput, raw);
  const passwordHash = await hashPassword(input.password);
  let user: { id: string; email: string } | undefined;
  try {
    [user] = await db.insert(users).values({ email: input.email, passwordHash }).returning({ id: users.id, email: users.email });
  } catch (e) {
    if (isUniqueViolation(e)) throw new AppError("CONFLICT", "An account with that email already exists.");
    throw e;
  }
  const session = await createSession(db, user!.id);
  return { actor: { userId: user!.id, email: user!.email }, ...session };
}

const INVALID = "Email or password is incorrect.";

export async function login(db: Db, raw: unknown, clientKey: string): Promise<AuthResult> {
  await rateLimit(db, `login:${clientKey}`, RATE_LIMITS.login);
  const input = parse(LoginInput, raw);
  await rateLimit(db, `login-email:${input.email}`, RATE_LIMITS.login);
  const [user] = await db.select().from(users).where(eq(users.email, input.email)).limit(1);
  // Always run scrypt so response time does not reveal whether the account exists.
  const ok = await verifyPassword(input.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) throw new AppError("UNAUTHENTICATED", INVALID);
  const session = await createSession(db, user.id);
  return { actor: { userId: user.id, email: user.email }, ...session };
}
