/** Redaction for persisted evidence. Secrets must never be stored or displayed. */

export const SENSITIVE_HEADERS = new Set([
  "authorization",
  "proxy-authorization",
  "cookie",
  "set-cookie",
  "x-api-key",
  "x-auth-token",
  "x-csrf-token",
  "x-amz-security-token",
]);

const SENSITIVE_QUERY = /^(access_token|token|api_key|apikey|key|secret|password|pwd|client_secret|signature|sig)$/i;

export const REDACTED = "•••[redacted]";
export const EVIDENCE_BODY_MAX = 64 * 1024;

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Replace every occurrence of any known secret value. Longest first so overlapping values redact fully. */
export function redactText(text: string, secretValues: Iterable<string>): string {
  const values = [...new Set(secretValues)].filter((v) => v.length >= 4).sort((a, b) => b.length - a.length);
  if (values.length === 0) return text;
  const re = new RegExp(values.map(escapeRegExp).join("|"), "g");
  return text.replace(re, REDACTED);
}

export function redactHeaders(
  headers: ReadonlyArray<readonly [string, string]>,
  secretValues: Iterable<string>,
  extraSensitive: Iterable<string> = [],
): Array<[string, string]> {
  const sensitive = new Set([...SENSITIVE_HEADERS, ...[...extraSensitive].map((h) => h.toLowerCase())]);
  const values = [...secretValues];
  return headers.map(([k, v]) => [k, sensitive.has(k.toLowerCase()) ? REDACTED : redactText(v, values)]);
}

export function redactUrl(rawUrl: string, secretValues: Iterable<string>): string {
  const values = [...secretValues];
  try {
    const u = new URL(rawUrl);
    if (u.username) u.username = "redacted";
    if (u.password) u.password = "redacted";
    for (const key of [...u.searchParams.keys()]) {
      if (SENSITIVE_QUERY.test(key)) u.searchParams.set(key, "redacted");
    }
    return redactText(u.toString(), values);
  } catch {
    return redactText(rawUrl, values);
  }
}

export function truncate(text: string, max = EVIDENCE_BODY_MAX): { text: string; truncated: boolean } {
  if (text.length <= max) return { text, truncated: false };
  return { text: text.slice(0, max), truncated: true };
}
