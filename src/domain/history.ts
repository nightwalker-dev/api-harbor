export interface HistoryPoint {
  createdAt: string;
  durationMs: number;
  status: number | null;
  ok: boolean;
  errorClass: string | null;
}

export interface HistoryStats {
  count: number;
  passRate: number | null;
  errorRate: number | null;
  p50: number | null;
  p95: number | null;
  max: number | null;
  errorsByClass: Record<string, number>;
}

function percentile(sorted: number[], p: number): number | null {
  if (sorted.length === 0) return null;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx]!;
}

/** Stats over real persisted runs only. Transport errors are excluded from latency percentiles. */
export function computeHistoryStats(points: HistoryPoint[]): HistoryStats {
  const count = points.length;
  const latencies = points.filter((p) => p.errorClass === null).map((p) => p.durationMs).sort((a, b) => a - b);
  const errorsByClass: Record<string, number> = {};
  let errors = 0;
  for (const p of points) {
    const isError = p.errorClass !== null || (p.status !== null && p.status >= 500);
    if (isError) {
      errors++;
      const key = p.errorClass ?? `HTTP_${p.status}`;
      errorsByClass[key] = (errorsByClass[key] ?? 0) + 1;
    }
  }
  return {
    count,
    passRate: count ? points.filter((p) => p.ok).length / count : null,
    errorRate: count ? errors / count : null,
    p50: percentile(latencies, 50),
    p95: percentile(latencies, 95),
    max: latencies.length ? latencies[latencies.length - 1]! : null,
    errorsByClass,
  };
}
