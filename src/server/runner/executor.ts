import "server-only";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import type { PreparedRequest } from "@/domain/prepare";
import { BlockedTargetError, guardedLookup, isBlockedAddress } from "./ssrf";

export type TransportErrorClass = "BLOCKED_TARGET" | "DNS" | "TIMEOUT" | "CONNECTION" | "TOO_LARGE" | "INVALID_REQUEST";

export type ExecResult =
  | {
      ok: true;
      status: number;
      statusText: string;
      headers: Array<[string, string]>;
      bodyText: string;
      bodyTruncated: boolean;
      sizeBytes: number;
      durationMs: number;
    }
  | { ok: false; errorClass: TransportErrorClass; message: string; durationMs: number };

export interface ExecOptions {
  allowPrivate: boolean;
  timeoutMs?: number;
  maxResponseBytes?: number;
}

export type Transport = (req: PreparedRequest, opts: ExecOptions) => Promise<ExecResult>;

const HOP_BY_HOP = new Set(["host", "connection", "content-length", "transfer-encoding", "accept-encoding", "upgrade", "te"]);

/** Outbound HTTP with SSRF guard, timeout, response cap and no redirect following. */
export const executeHttp: Transport = (req, opts) => {
  const timeoutMs = opts.timeoutMs ?? 10_000;
  const maxBytes = opts.maxResponseBytes ?? 2 * 1024 * 1024;
  const started = performance.now();
  const elapsed = () => Math.round(performance.now() - started);

  return new Promise<ExecResult>((resolve) => {
    let settled = false;
    const done = (r: ExecResult) => {
      if (!settled) {
        settled = true;
        resolve(r);
      }
    };

    let url: URL;
    try {
      url = new URL(req.url);
    } catch {
      return done({ ok: false, errorClass: "INVALID_REQUEST", message: "Invalid URL", durationMs: 0 });
    }
    const hostname = url.hostname.replace(/^\[|\]$/g, "");
    // IP literals bypass DNS lookup, so check them directly.
    if (net.isIP(hostname) && !opts.allowPrivate && isBlockedAddress(hostname)) {
      return done({ ok: false, errorClass: "BLOCKED_TARGET", message: new BlockedTargetError().message, durationMs: 0 });
    }

    const headers: Record<string, string> = { "accept-encoding": "identity", "user-agent": "APIHarbor/0.1" };
    for (const [k, v] of req.headers) {
      if (!HOP_BY_HOP.has(k.toLowerCase())) headers[k] = v;
    }
    const body = req.body !== undefined ? Buffer.from(req.body, "utf8") : undefined;
    if (body) headers["content-length"] = String(body.length);

    const mod = url.protocol === "https:" ? https : http;
    const r = mod.request(
      url,
      {
        method: req.method,
        headers,
        lookup: guardedLookup(opts.allowPrivate) as unknown as net.LookupFunction,
        timeout: timeoutMs,
      },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        let truncated = false;
        res.on("data", (c: Buffer) => {
          size += c.length;
          if (size > maxBytes) {
            truncated = true;
            res.destroy();
            return;
          }
          chunks.push(c);
        });
        const finish = () =>
          done({
            ok: true,
            status: res.statusCode ?? 0,
            statusText: res.statusMessage ?? "",
            headers: Object.entries(res.headers).flatMap(([k, v]) =>
              Array.isArray(v) ? v.map((x) => [k, x] as [string, string]) : v === undefined ? [] : [[k, String(v)] as [string, string]],
            ),
            bodyText: Buffer.concat(chunks).toString("utf8"),
            bodyTruncated: truncated,
            sizeBytes: size,
            durationMs: elapsed(),
          });
        res.on("end", finish);
        res.on("close", finish);
        res.on("error", finish);
      },
    );
    const hardTimer = setTimeout(() => {
      r.destroy();
      done({ ok: false, errorClass: "TIMEOUT", message: `No complete response within ${timeoutMs}ms`, durationMs: elapsed() });
    }, timeoutMs + 500);
    r.on("timeout", () => {
      r.destroy();
      done({ ok: false, errorClass: "TIMEOUT", message: `No response within ${timeoutMs}ms`, durationMs: elapsed() });
    });
    r.on("error", (err: NodeJS.ErrnoException) => {
      if (err instanceof BlockedTargetError) {
        return done({ ok: false, errorClass: "BLOCKED_TARGET", message: err.message, durationMs: elapsed() });
      }
      const cls: TransportErrorClass = err.code === "ENOTFOUND" || err.code === "EAI_AGAIN" ? "DNS" : "CONNECTION";
      // Only expose the error code, not internal details.
      done({ ok: false, errorClass: cls, message: err.code ? `Connection failed (${err.code})` : "Connection failed", durationMs: elapsed() });
    });
    r.on("close", () => clearTimeout(hardTimer));
    if (body) r.write(body);
    r.end();
  });
};
