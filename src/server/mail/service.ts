import "server-only";
import { randomInt, createHash } from "node:crypto";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import type { Db } from "../db/client";
import { emailInbox, emailVerifications } from "../db/schema";
import { AppError } from "../errors";
import { captureOutboundMail } from "./capture";

export interface MailDeliveryResult {
  messageId: string;
  capturedCode: string;
  sentAt: Date;
}

export function hashCode(code: string): string {
  return createHash("sha256").update(code.trim()).digest("hex");
}

export async function sendVerificationOtp(db: Db, email: string): Promise<MailDeliveryResult> {
  const normalizedEmail = email.toLowerCase().trim();

  // Rate-limiting check: at most 1 code every 30 seconds in prod (3 seconds in dev) per email
  const throttleMs = process.env.NODE_ENV === "production" ? 30 * 1000 : 3 * 1000;
  const throttleThreshold = new Date(Date.now() - throttleMs);
  const [recent] = await db
    .select({ id: emailVerifications.id })
    .from(emailVerifications)
    .where(
      and(
        eq(emailVerifications.email, normalizedEmail),
        gt(emailVerifications.createdAt, throttleThreshold),
      ),
    )
    .limit(1);

  if (recent) {
    const waitSec = Math.ceil(throttleMs / 1000);
    throw new AppError("RATE_LIMITED", `Please wait ${waitSec} seconds before requesting another code.`);
  }

  // Generate cryptographically secure 6-digit numerical OTP
  const code = String(randomInt(100000, 999999));
  const codeHash = hashCode(code);
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

  // Invalidate any older active codes for this email
  await db
    .delete(emailVerifications)
    .where(
      and(
        eq(emailVerifications.email, normalizedEmail),
        isNull(emailVerifications.verifiedAt),
      ),
    );

  // Insert into email_verifications table
  await db.insert(emailVerifications).values({
    email: normalizedEmail,
    codeHash,
    attempts: 0,
    expiresAt,
  });

  // Capture in email_inbox table for development, testing & verification audit
  const subject = "Your API Harbor Verification Code: " + code;
  const bodyText = `Welcome to API Harbor!

Your 6-digit verification code is: ${code}

This code will expire in 10 minutes. If you did not request this, please ignore this email.

— The API Harbor Team`;

  const capture = await captureOutboundMail(db, {
    to: normalizedEmail,
    subject,
    body: bodyText,
    code,
    mcpSource: "Auth:2FA",
  });

  return {
    messageId: capture.id,
    capturedCode: code,
    sentAt: capture.capturedAt,
  };
}

export async function verifyOtpCode(db: Db, email: string, inputCode: string): Promise<boolean> {
  const normalizedEmail = email.toLowerCase().trim();
  const cleanCode = inputCode.trim();

  const [record] = await db
    .select()
    .from(emailVerifications)
    .where(
      and(
        eq(emailVerifications.email, normalizedEmail),
        isNull(emailVerifications.verifiedAt),
      ),
    )
    .orderBy(desc(emailVerifications.createdAt))
    .limit(1);

  if (!record) {
    throw new AppError("VALIDATION", "No active verification code found for this email. Please request a new code.");
  }

  if (record.attempts >= 5) {
    throw new AppError("FORBIDDEN", "Too many failed attempts. This code has been locked. Please request a new code.");
  }

  if (new Date() > record.expiresAt) {
    throw new AppError("VALIDATION", "Verification code has expired. Please request a new code.");
  }

  // Increment attempts counter
  await db
    .update(emailVerifications)
    .set({ attempts: record.attempts + 1 })
    .where(eq(emailVerifications.id, record.id));

  const expectedHash = hashCode(cleanCode);
  if (expectedHash !== record.codeHash) {
    const remaining = 4 - record.attempts;
    throw new AppError(
      "VALIDATION",
      `Incorrect code. ${remaining > 0 ? `${remaining} attempts remaining.` : "Code locked."}`,
    );
  }

  // Mark as verified
  await db
    .update(emailVerifications)
    .set({ verifiedAt: new Date() })
    .where(eq(emailVerifications.id, record.id));

  return true;
}

export async function getCapturedInbox(db: Db, emailFilter?: string) {
  if (emailFilter) {
    return db
      .select()
      .from(emailInbox)
      .where(eq(emailInbox.toEmail, emailFilter.toLowerCase().trim()))
      .orderBy(desc(emailInbox.createdAt))
      .limit(20);
  }
  return db
    .select()
    .from(emailInbox)
    .orderBy(desc(emailInbox.createdAt))
    .limit(20);
}
