import { describe, it, expect, beforeEach, afterEach } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import type { Db } from "@/server/db/client";
import { createTestDb } from "../support/db";
import * as authService from "@/server/services/auth";
import * as workspaceService from "@/server/services/workspaces";
import * as collectionService from "@/server/services/collections";
import * as envService from "@/server/services/environments";
import * as runService from "@/server/services/runs";
import type { ExecResult } from "@/server/runner/executor";
import type { PreparedRequest } from "@/domain/prepare";
import { REDACTED } from "@/domain/redact";

describe("integration / primary user journey", () => {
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

  it("completes full primary journey with database persistence and secret redaction", async () => {
    // 1. User signs up
    const auth = await authService.signup(db, { email: "lead.engineer@harbor.dev", password: "Password123!" }, "127.0.0.1");
    const ctx = { db, actor: auth.actor };

    // 2. Creates workspace
    const ws = await workspaceService.createWorkspace(ctx, { name: "Billing Microservice" });

    // 3. Creates environment with baseUrl
    const env = await envService.createEnvironment(ctx, ws.id, {
      name: "Staging",
      variables: [{ key: "baseUrl", value: "https://mock.billing.dev" }],
    });

    // 4. Sets encrypted workspace secret
    await envService.setSecret(ctx, ws.id, {
      name: "PAYMENT_API_KEY",
      value: "sk_live_998877665544332211",
    });

    // 5. Creates collection and request with assertions & auth secret reference
    const col = await collectionService.createCollection(ctx, ws.id, {
      name: "Charges API",
      description: "Charge processing and refunds",
    });

    const req = await collectionService.createRequest(ctx, ws.id, {
      collectionId: col.id,
      name: "Process Credit Card Charge",
      method: "POST",
      url: "{{baseUrl}}/v1/charges",
      headers: [{ key: "Content-Type", value: "application/json", enabled: true }],
      query: [{ key: "currency", value: "usd", enabled: true }],
      body: {
        mode: "json",
        content: JSON.stringify({ amount: 4900, customerId: "cus_123" }),
      },
      auth: { type: "bearer", secretRef: "PAYMENT_API_KEY" },
      assertions: [
        { type: "status", op: "eq", value: 200 },
        { type: "latency", op: "lt", value: 500 },
        { type: "jsonPath", path: "$.id", op: "exists" },
        { type: "schema" },
      ],
      responseSchema: {
        type: "object",
        properties: {
          id: { type: "string" },
          status: { type: "string" },
        },
        required: ["id", "status"],
      },
    });

    // 6. Execute request with simulated transport
    const mockTransport = async (prepared: PreparedRequest): Promise<ExecResult> => {
      // Invariant check: The outbound transport DID receive the real secret
      const authHeader = prepared.headers.find(([k]) => k.toLowerCase() === "authorization");
      expect(authHeader?.[1]).toBe("Bearer sk_live_998877665544332211");

      return {
        ok: true,
        status: 200,
        statusText: "OK",
        headers: [
          ["Content-Type", "application/json"],
          ["X-Request-Id", "req_abc123"],
        ],
        bodyText: JSON.stringify({ id: "ch_999", status: "succeeded" }),
        bodyTruncated: false,
        sizeBytes: 36,
        durationMs: 85,
      };
    };

    const runResult = await runService.startRun(ctx, ws.id, {
      requestId: req.id,
      environmentId: env.id,
    }, { transport: mockTransport, allowPrivate: true });

    expect(runResult.run.status).toBe("passed");
    expect(runResult.run.total).toBe(1);
    expect(runResult.run.passed).toBe(1);

    // 7. Verify persisted run result & REDACTED evidence
    const savedResult = runResult.results[0]!;
    expect(savedResult.ok).toBe(true);
    expect(savedResult.assertionResults.every((a) => a.passed)).toBe(true);

    // Check request evidence: Authorization header MUST be redacted
    const authEvidence = savedResult.evidence.request.headers.find(([k]) => k.toLowerCase() === "authorization");
    expect(authEvidence?.[1]).toBe(REDACTED);
    expect(JSON.stringify(savedResult.evidence)).not.toContain("sk_live_998877665544332211");

    // 8. Verify history stats are computed from real runs
    const history = await runService.getRequestHistory(ctx, ws.id, { requestId: req.id });
    expect(history.stats.count).toBe(1);
    expect(history.stats.passRate).toBe(1);
    expect(history.stats.p50).toBe(85);

    // 9. Export collection to OpenAPI 3.1
    const exported = await collectionService.exportCollection(ctx, ws.id, {
      collectionId: col.id,
      format: "yaml",
      environmentId: env.id,
    });

    expect(exported.body).toContain("openapi: 3.1.0");
    expect(exported.body).toContain("https://mock.billing.dev");
    expect(exported.body).toContain("/v1/charges");
  });
});
