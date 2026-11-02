import "server-only";
import { headers } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { getDb, type Db } from "../db/client";
import { AppError } from "../errors";
import { resolveSession, type Actor } from "../auth/session";
import { SESSION_COOKIE } from "../auth/current";

export interface RequestContext {
  db: Db;
  actor: Actor | null;
  correlationId: string;
  searchParams: URLSearchParams;
}

export type ApiHandler<T = unknown> = (
  req: NextRequest,
  ctx: RequestContext,
  params: Record<string, string | string[]>
) => Promise<T>;

function checkOrigin(req: NextRequest): boolean {
  // Safe methods do not mutate state
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") {
    return true;
  }
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (!origin || !host) {
    // If browser omitted origin (e.g. some same-origin requests or direct tests), check fetch metadata if present
    const secFetchSite = req.headers.get("sec-fetch-site");
    if (secFetchSite === "cross-site") return false;
    return true;
  }
  try {
    const originUrl = new URL(origin);
    return originUrl.host === host;
  } catch {
    return false;
  }
}

export function apiHandler<T>(handler: ApiHandler<T>) {
  return async (req: NextRequest, props?: { params?: Promise<Record<string, string | string[]>> | Record<string, string | string[]> }) => {
    const correlationId = randomUUID();
    const reqHeaders = await headers();
    void reqHeaders;

    // Origin verification against CSRF for state-modifying requests
    if (!checkOrigin(req)) {
      return NextResponse.json(
        {
          error: {
            code: "BAD_ORIGIN",
            message: "Cross-origin request rejected.",
            correlationId,
          },
        },
        { status: 403 }
      );
    }

    try {
      const db = await getDb();
      const token = req.cookies.get(SESSION_COOKIE)?.value;
      const actor = await resolveSession(db, token);
      const url = new URL(req.url);
      const rawParams = props?.params ? (props.params instanceof Promise ? await props.params : props.params) : {};

      const data = await handler(
        req,
        {
          db,
          actor,
          correlationId,
          searchParams: url.searchParams,
        },
        rawParams
      );

      if (data instanceof NextResponse) {
        data.headers.set("x-correlation-id", correlationId);
        return data;
      }

      const res = NextResponse.json({ data, correlationId }, { status: 200 });
      res.headers.set("x-correlation-id", correlationId);
      return res;
    } catch (err) {
      if (err instanceof AppError) {
        const res = NextResponse.json(
          {
            error: {
              code: err.code,
              message: err.message,
              issues: err.issues,
              correlationId,
            },
          },
          { status: err.status }
        );
        if (err.retryAfterSec) {
          res.headers.set("Retry-After", String(err.retryAfterSec));
        }
        res.headers.set("x-correlation-id", correlationId);
        return res;
      }

      // Safe error masking for unexpected exceptions
      console.error(`[Unhandled Error] [${correlationId}]`, err);
      const res = NextResponse.json(
        {
          error: {
            code: "INTERNAL",
            message: "Something went wrong.",
            correlationId,
          },
        },
        { status: 500 }
      );
      res.headers.set("x-correlation-id", correlationId);
      return res;
    }
  };
}

export async function readJsonBody(req: NextRequest, maxBytes = 512_000): Promise<unknown> {
  const contentLength = req.headers.get("content-length");
  if (contentLength && Number(contentLength) > maxBytes) {
    throw new AppError("PAYLOAD_TOO_LARGE", `Payload exceeded limit of ${maxBytes} bytes`);
  }
  const text = await req.text();
  if (text.length > maxBytes) {
    throw new AppError("PAYLOAD_TOO_LARGE", `Payload exceeded limit of ${maxBytes} bytes`);
  }
  if (!text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new AppError("VALIDATION", "Invalid JSON payload in request body");
  }
}
