import type { Assertion } from "./model";

export interface ResponseSnapshot {
  status: number;
  /** lower-cased header names */
  headers: Record<string, string>;
  bodyText: string;
  durationMs: number;
}

export interface AssertionResult {
  index: number;
  label: string;
  passed: boolean;
  message: string;
}

export type SchemaValidator = (data: unknown) => { valid: boolean; errors: string[] };

export function describeAssertion(a: Assertion): string {
  switch (a.type) {
    case "status":
      return `status ${a.op} ${a.value}`;
    case "latency":
      return `latency < ${a.value}ms`;
    case "header":
      return `header ${a.name} ${a.op}${a.op === "exists" ? "" : ` "${a.value ?? ""}"`}`;
    case "jsonPath":
      return `${a.path} ${a.op}${a.op === "exists" ? "" : ` "${a.value ?? ""}"`}`;
    case "schema":
      return "body matches response schema";
  }
}

export function getJsonPath(root: unknown, path: string): { found: boolean; value: unknown } {
  const tokens = path.slice(1).match(/\.[A-Za-z_][\w-]*|\[\d+\]/g) ?? [];
  let cur: unknown = root;
  for (const t of tokens) {
    if (t.startsWith(".")) {
      const key = t.slice(1);
      if (typeof cur !== "object" || cur === null || Array.isArray(cur) || !Object.hasOwn(cur, key)) {
        return { found: false, value: undefined };
      }
      cur = (cur as Record<string, unknown>)[key];
    } else {
      const idx = Number(t.slice(1, -1));
      if (!Array.isArray(cur) || idx >= cur.length) return { found: false, value: undefined };
      cur = cur[idx];
    }
  }
  return { found: true, value: cur };
}

function typeOf(v: unknown): string {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  return typeof v;
}

function stringify(v: unknown): string {
  return typeof v === "string" ? v : JSON.stringify(v);
}

function compare(actual: number, op: "eq" | "neq" | "lt" | "gte", expected: number): boolean {
  switch (op) {
    case "eq":
      return actual === expected;
    case "neq":
      return actual !== expected;
    case "lt":
      return actual < expected;
    case "gte":
      return actual >= expected;
  }
}

export function evaluateAssertions(
  assertions: Assertion[],
  res: ResponseSnapshot,
  schemaValidator?: SchemaValidator | null,
): AssertionResult[] {
  let parsed: { ok: true; value: unknown } | { ok: false } | undefined;
  const json = () => {
    if (!parsed) {
      try {
        parsed = { ok: true, value: JSON.parse(res.bodyText) };
      } catch {
        parsed = { ok: false };
      }
    }
    return parsed;
  };

  return assertions.map((a, index) => {
    const label = describeAssertion(a);
    const r = (passed: boolean, message: string): AssertionResult => ({ index, label, passed, message });
    switch (a.type) {
      case "status":
        return r(compare(res.status, a.op, a.value), `got ${res.status}`);
      case "latency":
        return r(res.durationMs < a.value, `took ${res.durationMs}ms`);
      case "header": {
        const actual = res.headers[a.name.toLowerCase()];
        if (a.op === "exists") return r(actual !== undefined, actual !== undefined ? "present" : "missing");
        if (actual === undefined) return r(false, "missing");
        const ok = a.op === "eq" ? actual === (a.value ?? "") : actual.includes(a.value ?? "");
        return r(ok, `got "${actual.slice(0, 120)}"`);
      }
      case "jsonPath": {
        const body = json();
        if (!body.ok) return r(false, "response body is not JSON");
        const { found, value } = getJsonPath(body.value, a.path);
        if (a.op === "exists") return r(found, found ? "present" : "missing");
        if (!found) return r(false, "missing");
        if (a.op === "type") return r(typeOf(value) === a.value, `type is ${typeOf(value)}`);
        if (a.op === "eq") return r(stringify(value) === (a.value ?? ""), `got ${stringify(value).slice(0, 120)}`);
        const ok = Array.isArray(value)
          ? value.some((v) => stringify(v) === a.value)
          : stringify(value).includes(a.value ?? "");
        return r(ok, `got ${stringify(value).slice(0, 120)}`);
      }
      case "schema": {
        if (!schemaValidator) return r(false, "no response schema defined");
        const body = json();
        if (!body.ok) return r(false, "response body is not JSON");
        const { valid, errors } = schemaValidator(body.value);
        return r(valid, valid ? "valid" : errors.join("; ").slice(0, 500));
      }
    }
  });
}
