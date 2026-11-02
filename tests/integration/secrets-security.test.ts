import { describe, it, expect, beforeEach, afterEach } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import type { Db } from "@/server/db/client";
import { createTestDb } from "../support/db";
import * as authService from "@/server/services/auth";
import * as workspaceService from "@/server/services/workspaces";
import * as envService from "@/server/services/environments";
import * as collectionService from "@/server/services/collections";
import * as runService from "@/server/services/runs";
import type { ExecResult } from "@/server/runner/executor";
import { REDACTED } from "@/domain/redact";

describe("integration / secret security invariants", () => {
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

  it("never returns raw secret values in secret metadata listing", async () => {
    const user = await authService.signup(db, { email: "dev@harbor.dev", password: "Password123!" }, "127.0.0.1");
    const ws = await workspaceService.createWorkspace({ db, actor: user.actor }, { name: "Security Check" });

    await envService.setSecret({ db, actor: user.actor }, ws.id, {
      name: "TOP_SECRET_TOKEN",
      value: "unredacted_raw_secret_value_12345",
    });

    const secrets = await envService.listSecrets({ db, actor: user.actor }, ws.id);
    expect(secrets.length).toBe(1);
    expect(secrets[0]?.name).toBe("TOP_SECRET_TOKEN");
    // Verify ciphertext / plaintext properties do not exist on the returned metadata
    const firstSecret = secrets[0] as unknown as Record<string, unknown>;
    expect(firstSecret.value).toBeUndefined();
    expect(firstSecret.ciphertext).toBeUndefined();
    expect(JSON.stringify(secrets)).not.toContain("unredacted_raw_secret_value_12345");
  });

  it("redacts secret values from error messages and response bodies in evidence", async () => {
    const user = await authService.signup(db, { email: "dev2@harbor.dev", password: "Password123!" }, "127.0.0.1");
    const ws = await workspaceService.createWorkspace({ db, actor: user.actor }, { name: "Redaction Check" });

    const secretVal = "my_leaky_secret_phrase_xyz";
    await envService.setSecret({ db, actor: user.actor }, ws.id, {
      name: "LEAKY_SECRET",
      value: secretVal,
    });

    const col = await collectionService.createCollection({ db, actor: user.actor }, ws.id, {
      name: "Test Col",
      description: "",
    });

    const req = await collectionService.createRequest({ db, actor: user.actor }, ws.id, {
      collectionId: col.id,
      name: "Echo Request",
      method: "POST",
      url: "https://example.com/echo",
      headers: [],
      query: [],
      body: { mode: "text", content: "Sending {{secret:LEAKY_SECRET}}" },
      auth: { type: "none" },
      assertions: [],
      responseSchema: null,
    });

    // Remote server echoes back the secret in response body & error header
    const mockTransport = async (): Promise<ExecResult> => ({
      ok: true,
      status: 500,
      statusText: "Internal Error",
      headers: [
        ["Content-Type", "text/plain"],
        ["X-Debug-Info", `Failed with token ${secretVal}`],
      ],
      bodyText: `Server error: secret ${secretVal} was rejected by upstream`,
      bodyTruncated: false,
      sizeBytes: 60,
      durationMs: 40,
    });

    const runResult = await runService.startRun(
      { db, actor: user.actor },
      ws.id,
      { requestId: req.id },
      { transport: mockTransport, allowPrivate: true }
    );

    const evidence = runResult.results[0]!.evidence;
    const evidenceStr = JSON.stringify(evidence);

    // Invariant: Secret value MUST NOT exist anywhere in evidence JSON
    expect(evidenceStr).not.toContain(secretVal);
    expect(evidence.response?.body).toContain(`Server error: secret ${REDACTED} was rejected by upstream`);
    expect(evidence.response?.headers.find(([k]) => k === "X-Debug-Info")?.[1]).toContain(REDACTED);
  });
});
