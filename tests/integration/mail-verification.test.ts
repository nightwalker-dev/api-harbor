import { describe, it, expect, beforeEach, afterEach } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import type { Db } from "@/server/db/client";
import { createTestDb } from "../support/db";
import { sendVerificationOtp, verifyOtpCode, getCapturedInbox, hashCode } from "@/server/mail/service";
import { emailVerifications } from "@/server/db/schema";
import { eq } from "drizzle-orm";
import { AppError } from "@/server/errors";

describe("integration / industrial mail service & verification", () => {
  let db: Db;
  let client: PGlite;

  beforeEach(async () => {
    const res = await createTestDb();
    db = res.db;
    client = res.client;
  });

  afterEach(async () => {
    await client.close();
  });

  it("generates 6-digit OTP, stores secure hash, and captures in inbox", async () => {
    const testEmail = "engineer@example.com";
    const result = await sendVerificationOtp(db, testEmail);

    expect(result.capturedCode).toMatch(/^\d{6}$/);

    // Verify code was captured in live inbox
    const inbox = await getCapturedInbox(db, testEmail);
    expect(inbox.length).toBe(1);
    expect(inbox[0]?.toEmail).toBe(testEmail);
    expect(inbox[0]?.code).toBe(result.capturedCode);

    // Verify raw code is NOT stored cleartext in email_verifications table
    const [verification] = await db
      .select({ codeHash: emailVerifications.codeHash })
      .from(emailVerifications)
      .where(eq(emailVerifications.email, testEmail));

    expect(verification?.codeHash).toBe(hashCode(result.capturedCode));
  });

  it("verifies entered code and rejects invalid attempts with attempt counting", async () => {
    const testEmail = "qa.lead@example.com";
    const { capturedCode } = await sendVerificationOtp(db, testEmail);

    // 1. Wrong code must fail
    await expect(
      verifyOtpCode(db, testEmail, "000000")
    ).rejects.toThrowError(AppError);

    // 2. Correct code must succeed
    const verified = await verifyOtpCode(db, testEmail, capturedCode);
    expect(verified).toBe(true);

    // 3. Re-using already verified code must fail
    await expect(
      verifyOtpCode(db, testEmail, capturedCode)
    ).rejects.toThrowError(AppError);
  });
});
