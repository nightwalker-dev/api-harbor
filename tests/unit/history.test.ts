import { describe, it, expect } from "vitest";
import { computeHistoryStats, type HistoryPoint } from "@/domain/history";

describe("domain / history", () => {
  it("computes stats, percentiles and error class breakdown", () => {
    const points: HistoryPoint[] = [
      { createdAt: "2026-11-01T10:00:00Z", durationMs: 100, status: 200, ok: true, errorClass: null },
      { createdAt: "2026-11-01T10:01:00Z", durationMs: 200, status: 200, ok: true, errorClass: null },
      { createdAt: "2026-11-01T10:02:00Z", durationMs: 300, status: 200, ok: true, errorClass: null },
      { createdAt: "2026-11-01T10:03:00Z", durationMs: 500, status: 500, ok: false, errorClass: null },
      { createdAt: "2026-11-01T10:04:00Z", durationMs: 0, status: null, ok: false, errorClass: "TIMEOUT" },
    ];

    const stats = computeHistoryStats(points);

    expect(stats.count).toBe(5);
    expect(stats.passRate).toBe(0.6); // 3 out of 5 passed
    expect(stats.p50).toBe(200);
    expect(stats.errorsByClass).toEqual({
      HTTP_500: 1,
      TIMEOUT: 1,
    });
  });

  it("handles empty history points gracefully", () => {
    const stats = computeHistoryStats([]);
    expect(stats.count).toBe(0);
    expect(stats.passRate).toBeNull();
    expect(stats.p50).toBeNull();
  });
});
