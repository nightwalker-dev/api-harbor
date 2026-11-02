import { interpolate, newTracker, type InterpolationContext } from "./interpolate";
import type { AuthConfig, KeyValue, RequestBody } from "./model";

export interface RequestDefinition {
  method: string;
  url: string;
  headers: KeyValue[];
  query: KeyValue[];
  body: RequestBody;
  auth: AuthConfig;
}

export interface PreparedRequest {
  method: string;
  url: string;
  headers: Array<[string, string]>;
  body?: string;
}

export type PrepareResult =
  | { ok: true; request: PreparedRequest; secretValues: string[]; sensitiveHeaders: string[] }
  | { ok: false; errorClass: "UNRESOLVED_REFERENCE" | "INVALID_REQUEST"; message: string; secretValues: string[] };

/** Resolve templates, auth and query into a concrete HTTP request. Pure; no I/O. */
export function prepareRequest(def: RequestDefinition, ctx: InterpolationContext): PrepareResult {
  const t = newTracker();
  const sensitiveHeaders: string[] = [];
  const url = interpolate(def.url, ctx, t);
  const headers: Array<[string, string]> = def.headers
    .filter((h) => h.enabled)
    .map((h) => [interpolate(h.key, ctx, t), interpolate(h.value, ctx, t)]);
  const query = def.query.filter((q) => q.enabled).map((q) => [interpolate(q.key, ctx, t), interpolate(q.value, ctx, t)] as const);
  let body = def.body.mode === "none" ? undefined : interpolate(def.body.content, ctx, t);

  const secret = (name: string) => interpolate(`{{secret:${name}}}`, ctx, t);
  switch (def.auth.type) {
    case "bearer":
      headers.push(["Authorization", `Bearer ${secret(def.auth.secretRef)}`]);
      break;
    case "basic": {
      const token = Buffer.from(`${def.auth.username}:${secret(def.auth.secretRef)}`).toString("base64");
      t.usedSecretValues.add(token);
      headers.push(["Authorization", `Basic ${token}`]);
      break;
    }
    case "apiKey":
      headers.push([def.auth.headerName, secret(def.auth.secretRef)]);
      sensitiveHeaders.push(def.auth.headerName);
      break;
    case "none":
      break;
  }

  const secretValues = [...t.usedSecretValues];
  if (t.missing.size > 0) {
    return {
      ok: false,
      errorClass: "UNRESOLVED_REFERENCE",
      message: `Unresolved reference(s): ${[...t.missing].map((m) => `{{${m}}}`).join(", ")}`,
      secretValues,
    };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    return { ok: false, errorClass: "INVALID_REQUEST", message: "URL is not valid after resolving variables", secretValues };
  }
  if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
    return { ok: false, errorClass: "INVALID_REQUEST", message: "Only http and https URLs are supported", secretValues };
  }
  for (const [k, v] of query) parsedUrl.searchParams.append(k, v);

  const hasHeader = (name: string) => headers.some(([k]) => k.toLowerCase() === name);
  if (def.body.mode === "json" && body !== undefined) {
    try {
      JSON.parse(body);
    } catch {
      return { ok: false, errorClass: "INVALID_REQUEST", message: "Body is not valid JSON", secretValues };
    }
    if (!hasHeader("content-type")) headers.push(["Content-Type", "application/json"]);
  }
  if (def.body.mode === "text" && body !== undefined && !hasHeader("content-type")) {
    headers.push(["Content-Type", "text/plain; charset=utf-8"]);
  }
  if (def.method === "GET" || def.method === "HEAD") body = undefined;

  return {
    ok: true,
    request: { method: def.method, url: parsedUrl.toString(), headers, body },
    secretValues,
    sensitiveHeaders,
  };
}
