import { describe, it, expect } from "vitest";
import { performance } from "node:perf_hooks";
import { encryptSecret, decryptSecret } from "@/server/crypto";
import { interpolate, newTracker } from "@/domain/interpolate";
import { compileSchema } from "@/domain/schema";
import { evaluateAssertions } from "@/domain/assertions";
import { redactHeaders, redactText, redactUrl } from "@/domain/redact";
import { PGlite } from "@electric-sql/pglite";

interface BenchMetric {
  name: string;
  iterations: number;
  opsPerSec: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
}

function calcStats(latencies: number[]): { p50: number; p95: number; p99: number } {
  latencies.sort((a, b) => a - b);
  return {
    p50: Number((latencies[Math.floor(latencies.length * 0.5)] ?? 0).toFixed(4)),
    p95: Number((latencies[Math.floor(latencies.length * 0.95)] ?? 0).toFixed(4)),
    p99: Number((latencies[Math.floor(latencies.length * 0.99)] ?? 0).toFixed(4)),
  };
}

describe("reproducible benchmarks / system throughput & latency evaluation", () => {
  const metrics: BenchMetric[] = [];
  const workspaceId = "11111111-2222-3333-4444-555555555555";
  const masterKey = Buffer.alloc(32, 0x42);

  it("evaluates AES-256-GCM authenticated encryption throughput", () => {
    const N = 5000;
    const latencies: number[] = [];
    const t0 = performance.now();
    for (let i = 0; i < N; i++) {
      const s0 = performance.now();
      const enc = encryptSecret("sk_live_very_secret_stripe_token_99999", workspaceId, masterKey);
      const dec = decryptSecret(enc, workspaceId, masterKey);
      expect(dec).toBe("sk_live_very_secret_stripe_token_99999");
      latencies.push(performance.now() - s0);
    }
    const totalMs = performance.now() - t0;
    const { p50, p95, p99 } = calcStats(latencies);
    metrics.push({
      name: "AES-256-GCM Encrypt + Decrypt",
      iterations: N,
      opsPerSec: Math.round((N / totalMs) * 1000),
      p50Ms: p50,
      p95Ms: p95,
      p99Ms: p99,
    });
  });

  it("evaluates variable & secret interpolation throughput", () => {
    const N = 10000;
    const latencies: number[] = [];
    const context = {
      vars: {
        baseUrl: "https://api.payments.harbor.dev/v2",
        tenant: "acme-corp",
        resourceId: "cust_998877",
      },
      secrets: {
        API_KEY: "harbor_secret_token_abcdef",
      },
    };
    const template = "{{baseUrl}}/tenants/{{tenant}}/customers/{{resourceId}}?auth={{secret:API_KEY}}";

    const t0 = performance.now();
    for (let i = 0; i < N; i++) {
      const s0 = performance.now();
      const tracker = newTracker();
      const res = interpolate(template, context, tracker);
      expect(res).toContain("cust_998877");
      latencies.push(performance.now() - s0);
    }
    const totalMs = performance.now() - t0;
    const { p50, p95, p99 } = calcStats(latencies);
    metrics.push({
      name: "Domain Variable Interpolation",
      iterations: N,
      opsPerSec: Math.round((N / totalMs) * 1000),
      p50Ms: p50,
      p95Ms: p95,
      p99Ms: p99,
    });
  });

  it("evaluates Ajv JSON Schema compilation and payload validation", () => {
    const N = 5000;
    const latencies: number[] = [];
    const schema = {
      type: "object",
      required: ["status", "data"],
      properties: {
        status: { type: "string", enum: ["success", "pending"] },
        data: {
          type: "array",
          items: {
            type: "object",
            required: ["id", "amount"],
            properties: { id: { type: "string" }, amount: { type: "number" } },
          },
        },
      },
    };
    const payload = {
      status: "success",
      data: [{ id: "tx_01", amount: 149.5 }, { id: "tx_02", amount: 89.0 }],
    };

    const compiled = compileSchema(schema);
    expect(compiled.ok).toBe(true);
    if (!compiled.ok) return;

    const t0 = performance.now();
    for (let i = 0; i < N; i++) {
      const s0 = performance.now();
      const r = compiled.validate(payload);
      expect(r.valid).toBe(true);
      latencies.push(performance.now() - s0);
    }
    const totalMs = performance.now() - t0;
    const { p50, p95, p99 } = calcStats(latencies);
    metrics.push({
      name: "Ajv Schema Contract Validation",
      iterations: N,
      opsPerSec: Math.round((N / totalMs) * 1000),
      p50Ms: p50,
      p95Ms: p95,
      p99Ms: p99,
    });
  });

  it("evaluates assertion evaluation engine throughput", () => {
    const N = 10000;
    const latencies: number[] = [];
    const assertion = {
      type: "jsonPath" as const,
      path: "$.data.user.role",
      op: "eq" as const,
      value: "admin",
    };
    const response = {
      status: 200,
      headers: { "content-type": "application/json" },
      bodyText: JSON.stringify({ data: { user: { id: "u_123", role: "admin", active: true } } }),
      durationMs: 42,
    };

    const t0 = performance.now();
    for (let i = 0; i < N; i++) {
      const s0 = performance.now();
      const results = evaluateAssertions([assertion], response);
      expect(results[0]?.passed).toBe(true);
      latencies.push(performance.now() - s0);
    }
    const totalMs = performance.now() - t0;
    const { p50, p95, p99 } = calcStats(latencies);
    metrics.push({
      name: "JSONPath & Status Assertions",
      iterations: N,
      opsPerSec: Math.round((N / totalMs) * 1000),
      p50Ms: p50,
      p95Ms: p95,
      p99Ms: p99,
    });
  });

  it("evaluates redaction and evidence sanitization throughput", () => {
    const N = 5000;
    const latencies: number[] = [];
    const url = "https://api.harbor.dev/v1/auth?token=bearer_secret_123";
    const headers: Array<[string, string]> = [
      ["authorization", "Bearer super_secret_jwt_token_here"],
      ["x-api-key", "prod_live_key_998877"],
      ["content-type", "application/json"],
    ];
    const body = JSON.stringify({ password: "SuperSecretPassword123!", card: "4111111111111111" });
    const secretsToRedact = ["super_secret_jwt_token_here", "prod_live_key_998877", "SuperSecretPassword123!"];

    const t0 = performance.now();
    for (let i = 0; i < N; i++) {
      const s0 = performance.now();
      redactUrl(url, secretsToRedact);
      redactHeaders(headers, secretsToRedact);
      redactText(body, secretsToRedact);
      latencies.push(performance.now() - s0);
    }
    const totalMs = performance.now() - t0;
    const { p50, p95, p99 } = calcStats(latencies);
    metrics.push({
      name: "Evidence Redaction Engine",
      iterations: N,
      opsPerSec: Math.round((N / totalMs) * 1000),
      p50Ms: p50,
      p95Ms: p95,
      p99Ms: p99,
    });
  });

  it("evaluates PGlite transaction and indexed read throughput", async () => {
    const pg = new PGlite();
    await pg.query("CREATE TABLE bench_perf (id serial primary key, key text, payload jsonb);");
    const N = 1000;
    const latencies: number[] = [];
    const t0 = performance.now();
    for (let i = 0; i < N; i++) {
      const s0 = performance.now();
      await pg.query("INSERT INTO bench_perf (key, payload) VALUES ($1, $2);", [
        `key_${i}`,
        JSON.stringify({ index: i, timestamp: Date.now() }),
      ]);
      const res = await pg.query("SELECT * FROM bench_perf WHERE key = $1;", [`key_${i}`]);
      expect(res.rows.length).toBe(1);
      latencies.push(performance.now() - s0);
    }
    const totalMs = performance.now() - t0;
    await pg.close();
    const { p50, p95, p99 } = calcStats(latencies);
    metrics.push({
      name: "PGlite In-Memory DB (Insert + Read)",
      iterations: N,
      opsPerSec: Math.round((N / totalMs) * 1000),
      p50Ms: p50,
      p95Ms: p95,
      p99Ms: p99,
    });

    // Print final reproducible results table
    console.log("\n=========================================================================================");
    console.log("               API HARBOR REPRODUCIBLE BENCHMARK EVALUATION RESULTS                      ");
    console.log("=========================================================================================");
    console.log("| Subsystem / Operation | Iterations | Throughput (ops/s) | p50 (ms) | p95 (ms) | p99 (ms) |");
    console.log("|---|---|---|---|---|---|");
    for (const m of metrics) {
      console.log(
        `| **${m.name}** | ${m.iterations.toLocaleString()} | **${m.opsPerSec.toLocaleString()} ops/s** | ${m.p50Ms} ms | ${m.p95Ms} ms | ${m.p99Ms} ms |`
      );
    }
    console.log("=========================================================================================\n");
  });
});
