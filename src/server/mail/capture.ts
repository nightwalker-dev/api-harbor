import "server-only";
import { desc } from "drizzle-orm";
import type { Db } from "../db/client";
import { emailInbox } from "../db/schema";

export interface MailHogContact {
  Relays: null;
  Mailbox: string;
  Domain: string;
  Params: string;
}

export interface MailHogMessage {
  ID: string;
  From: MailHogContact;
  To: MailHogContact[];
  Content: {
    Headers: Record<string, string[]>;
    Body: string;
    Size: number;
  };
  Created: string;
  Raw: {
    From: string;
    To: string[];
    Data: string;
  };
}

export interface MailHogListResponse {
  total: number;
  count: number;
  start: number;
  items: MailHogMessage[];
}

function parseContact(addr: string): MailHogContact {
  const parts = addr.split("@");
  return {
    Relays: null,
    Mailbox: parts[0] || "unknown",
    Domain: parts[1] || "harbor.dev",
    Params: "",
  };
}

/**
 * Intercept and capture an outbound message from any system component or MCP.
 */
export async function captureOutboundMail(
  db: Db,
  options: {
    from?: string;
    to: string;
    subject: string;
    body: string;
    code?: string;
    mcpSource?: string;
    metadata?: Record<string, unknown>;
  },
): Promise<{ id: string; capturedAt: Date }> {
  const toAddr = options.to.toLowerCase().trim();
  const subject = options.mcpSource ? `[${options.mcpSource}] ${options.subject}` : options.subject;

  const [row] = await db
    .insert(emailInbox)
    .values({
      toEmail: toAddr,
      subject,
      bodyText: options.body,
      code: options.code || null,
    })
    .returning({ id: emailInbox.id, createdAt: emailInbox.createdAt });

  return {
    id: row!.id,
    capturedAt: row!.createdAt,
  };
}

/**
 * MailHog v2 API compatibility format.
 * Returns intercepted emails in standard MailHog JSON structure for debugging tools.
 */
export async function getMailHogMessages(db: Db): Promise<MailHogListResponse> {
  const rows = await db
    .select()
    .from(emailInbox)
    .orderBy(desc(emailInbox.createdAt))
    .limit(100);

  const items: MailHogMessage[] = rows.map((r) => {
    const rawData = `From: no-reply@harbor.dev\r\nTo: ${r.toEmail}\r\nSubject: ${r.subject}\r\nDate: ${r.createdAt.toUTCString()}\r\n\r\n${r.bodyText}`;
    return {
      ID: r.id,
      From: parseContact("no-reply@harbor.dev"),
      To: [parseContact(r.toEmail)],
      Content: {
        Headers: {
          From: ["no-reply@harbor.dev"],
          To: [r.toEmail],
          Subject: [r.subject],
          Date: [r.createdAt.toISOString()],
          "Content-Type": ["text/plain; charset=utf-8"],
          ...(r.code ? { "X-Verification-Code": [r.code] } : {}),
        },
        Body: r.bodyText,
        Size: Buffer.byteLength(r.bodyText, "utf8"),
      },
      Created: r.createdAt.toISOString(),
      Raw: {
        From: "no-reply@harbor.dev",
        To: [r.toEmail],
        Data: rawData,
      },
    };
  });

  return {
    total: items.length,
    count: items.length,
    start: 0,
    items,
  };
}

/**
 * Clear captured messages (MailHog v2 DELETE compatibility).
 */
export async function clearCapturedMessages(db: Db): Promise<void> {
  await db.delete(emailInbox);
}
