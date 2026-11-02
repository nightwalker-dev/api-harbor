import type { ZodError } from "zod";

export type ErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VALIDATION"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "PAYLOAD_TOO_LARGE"
  | "BAD_ORIGIN"
  | "INTERNAL";

const STATUS: Record<ErrorCode, number> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  BAD_ORIGIN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  PAYLOAD_TOO_LARGE: 413,
  VALIDATION: 422,
  RATE_LIMITED: 429,
  INTERNAL: 500,
};

const DEFAULT_MESSAGE: Record<ErrorCode, string> = {
  UNAUTHENTICATED: "Please sign in.",
  FORBIDDEN: "You do not have permission to do that.",
  BAD_ORIGIN: "Cross-origin request rejected.",
  NOT_FOUND: "Not found.",
  CONFLICT: "That conflicts with existing data.",
  PAYLOAD_TOO_LARGE: "Payload too large.",
  VALIDATION: "Some fields are invalid.",
  RATE_LIMITED: "Too many requests. Try again shortly.",
  INTERNAL: "Something went wrong.",
};

export interface FieldIssue {
  path: string;
  message: string;
}

/** Errors that are safe to show to clients. Anything else is reported as INTERNAL. */
export class AppError extends Error {
  readonly status: number;
  constructor(
    readonly code: ErrorCode,
    message?: string,
    readonly issues?: FieldIssue[],
    readonly retryAfterSec?: number,
  ) {
    super(message ?? DEFAULT_MESSAGE[code]);
    this.status = STATUS[code];
  }
}

export function validationError(err: ZodError): AppError {
  const issues = err.issues.slice(0, 20).map((i) => ({ path: i.path.join("."), message: i.message }));
  return new AppError("VALIDATION", undefined, issues);
}

export function notFound(what = "Resource"): AppError {
  return new AppError("NOT_FOUND", `${what} not found.`);
}

export function isUniqueViolation(e: unknown): boolean {
  const seen = new Set<unknown>();
  let cur: unknown = e;
  while (cur && typeof cur === "object" && !seen.has(cur)) {
    seen.add(cur);
    if ((cur as { code?: unknown }).code === "23505") return true;
    cur = (cur as { cause?: unknown }).cause;
  }
  return false;
}
