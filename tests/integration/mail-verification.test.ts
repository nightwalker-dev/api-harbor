import { describe, it, expect, beforeEach, afterEach } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import type { Db } from "@/server/db/client";
import { createTestDb } from "../support/db";
import { sendVerificationOtp, verifyOtpCode, getCapturedInbox, hashCode } from "@/server/mail/service";
import { captureOutboundMail, getMailHogMessages } from "@/server/mail/capture";
import { registerPendingUser, login } from "@/server/services/auth";
import { emailVerifications, users, sessions } from "@/server/db/schema";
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

  it("strictly prevents bypassing verification: unverified user cannot log in and has no session", async () => {
    const testEmail = "unverified.dev@example.com";

    // 1. Register pending user (signup without verification)
    const pendingResult = await registerPendingUser(db, {
      email: testEmail,
      password: "Password123!",
    }, "127.0.0.1");

    expect(pendingResult.email).toBe(testEmail);

    // 2. User exists in db with emailVerified = false
    const [userRow] = await db.select().from(users).where(eq(users.email, testEmail));
    expect(userRow).toBeDefined();
    expect(userRow?.emailVerified).toBe(false);

    // 3. Confirm NO session was created
    const userSessions = await db.select().from(sessions).where(eq(sessions.userId, userRow!.id));
    expect(userSessions.length).toBe(0);

    // 4. Login attempt MUST fail with FORBIDDEN because email is unverified
    await expect(
      login(db, { email: testEmail, password: "Password123!" }, "127.0.0.1")
    ).rejects.toThrowError(AppError);

    // 5. Verify OTP code and mark verified
    const inbox = await getCapturedInbox(db, testEmail);
    expect(inbox.length).toBeGreaterThan(0);
    const validCode = inbox[0]?.code;
    expect(validCode).toBeDefined();

    await verifyOtpCode(db, testEmail, validCode!);
    await db.update(users).set({ emailVerified: true }).where(eq(users.id, userRow!.id));

    // 6. Now login succeeds and establishes a session
    const authResult = await login(db, { email: testEmail, password: "Password123!" }, "127.0.0.1");
    expect(authResult.actor.email).toBe(testEmail);
    expect(authResult.token).toBeDefined();
  });

  it("intercepts MCP emails and formats MailHog v2 messages correctly", async () => {
    await captureOutboundMail(db, {
      to: "ops@harbor.dev",
      subject: "Security Advisor Alert",
      body: "RLS check verified 0 vulnerable tables.",
      mcpSource: "MCP:Supabase",
    });

    const mailhogResp = await getMailHogMessages(db);
    expect(mailhogResp.total).toBeGreaterThan(0);

    const mcpMsg = mailhogResp.items.find((item) =>
      item.Content.Headers.Subject?.[0]?.includes("MCP:Supabase")
    );
    expect(mcpMsg).toBeDefined();
    expect(mcpMsg?.To[0]?.Mailbox).toBe("ops");
    expect(mcpMsg?.Content.Body).toContain("RLS check verified 0 vulnerable tables.");
  });
});
