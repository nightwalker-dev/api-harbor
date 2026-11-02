import "server-only";
import { eq } from "drizzle-orm";
import { LoginInput, SignupInput } from "@/domain/model";
import type { Db } from "../db/client";
import { users } from "../db/schema";
import { AppError, isUniqueViolation } from "../errors";
import { RATE_LIMITS, rateLimit } from "../rate-limit";
import { DUMMY_HASH, createSession, hashPassword, verifyPassword, type Actor } from "../auth/session";
import { sendVerificationOtp } from "../mail/service";
import { parse } from "./context";

export interface AuthResult {
  actor: Actor;
  token: string;
  expiresAt: Date;
}

export async function registerPendingUser(
  db: Db,
  raw: unknown,
  clientKey: string,
): Promise<{ email: string }> {
  await rateLimit(db, `signup:${clientKey}`, RATE_LIMITS.signup);
  const input = parse(SignupInput, raw);
  const passwordHash = await hashPassword(input.password);

  const [existing] = await db.select().from(users).where(eq(users.email, input.email)).limit(1);
  if (existing) {
    if (existing.emailVerified) {
      throw new AppError("CONFLICT", "An account with that email already exists. Please sign in.");
    }
    // Update password hash for pending unverified user
    await db
      .update(users)
      .set({ passwordHash })
      .where(eq(users.id, existing.id));
  } else {
    try {
      await db.insert(users).values({
        email: input.email,
        passwordHash,
        emailVerified: false,
      });
    } catch (e) {
      if (isUniqueViolation(e)) {
        throw new AppError("CONFLICT", "An account with that email already exists.");
      }
      throw e;
    }
  }

  // Cryptographically dispatch verification code to user
  await sendVerificationOtp(db, input.email);
  return { email: input.email };
}

export async function signup(
  db: Db,
  raw: unknown,
  clientKey: string,
  options: { autoVerify?: boolean } = { autoVerify: true },
): Promise<AuthResult> {
  await rateLimit(db, `signup:${clientKey}`, RATE_LIMITS.signup);
  const input = parse(SignupInput, raw);
  const passwordHash = await hashPassword(input.password);
  let user: { id: string; email: string } | undefined;
  try {
    [user] = await db
      .insert(users)
      .values({ email: input.email, passwordHash, emailVerified: options.autoVerify ?? true })
      .returning({ id: users.id, email: users.email });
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
  if (!user.emailVerified) {
    await sendVerificationOtp(db, user.email);
    throw new AppError("FORBIDDEN", "Email address has not been verified. A fresh verification code has been dispatched.");
  }
  const session = await createSession(db, user.id);
  return { actor: { userId: user.id, email: user.email }, ...session };
}
