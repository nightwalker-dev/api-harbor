import YAML from "yaml";
import { HTTP_METHODS, LIMITS, type Assertion, type HttpMethod, type KeyValue, type RequestUpdate } from "./model";

/**
 * OpenAPI 3.0/3.1 import & export (pragmatic subset).
 * Input is untrusted: size-capped, alias-capped YAML, bounded $ref resolution, no remote refs.
 */

export interface ImportedCollection {
  name: string;
  description: string;
  baseUrl: string | null;
  requests: RequestUpdate[];
  warnings: string[];
}

export class OpenApiError extends Error {}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

export function parseDocument(text: string): Obj {
  if (text.length > LIMITS.openApiBytesMax) throw new OpenApiError("Document too large");
  let doc: unknown;
  const trimmed = text.trimStart();
  try {
    doc = trimmed.startsWith("{")
      ? JSON.parse(text)
      : YAML.parse(text, { maxAliasCount: 50, prettyErrors: false, uniqueKeys: true });
  } catch {
    throw new OpenApiError("Could not parse document as JSON or YAML");
  }
  if (!isObj(doc)) throw new OpenApiError("Document must be an object");
  if (typeof doc.openapi !== "string" || !/^3\.[01]\./.test(doc.openapi)) {
    throw new OpenApiError("Only OpenAPI 3.0.x and 3.1.x documents are supported");
  }
  if (!isObj(doc.paths)) throw new OpenApiError("Document has no paths");
  return doc;
}

const MAX_REF_DEPTH = 20;

function resolveRef(doc: Obj, ref: string): unknown {
  if (!ref.startsWith("#/")) return undefined; // remote refs are never fetched
  let cur: unknown = doc;
  for (const raw of ref.slice(2).split("/")) {
    const key = raw.replace(/~1/g, "/").replace(/~0/g, "~");
    if (!isObj(cur) || !Object.hasOwn(cur, key)) return undefined;
    cur = cur[key];
  }
  return cur;
}

/** Inline local $refs and convert OpenAPI 3.0 `nullable` into JSON Schema. */
export function normalizeSchema(doc: Obj, schema: unknown, depth = 0, seen: string[] = []): unknown {
  if (depth > MAX_REF_DEPTH) return {};
  if (Array.isArray(schema)) return schema.map((s) => normalizeSchema(doc, s, depth + 1, seen));
  if (!isObj(schema)) return schema;
  if (typeof schema.$ref === "string") {
    const ref = schema.$ref;
    if (seen.includes(ref)) return {}; // cycle: accept anything at that point
    const target = resolveRef(doc, ref);
    return target === undefined ? {} : normalizeSchema(doc, target, depth + 1, [...seen, ref]);
  }
  const out: Obj = {};
  for (const [k, v] of Object.entries(schema)) {
    if (k === "example" || k === "examples" || k === "xml" || k === "externalDocs") continue;
    out[k] = normalizeSchema(doc, v, depth + 1, seen);
  }
  if (out.nullable === true) {
    delete out.nullable;
    if (typeof out.type === "string") out.type = [out.type, "null"];
  }
  return out;
}

function deref(doc: Obj, v: unknown): unknown {
  let cur = v;
  for (let i = 0; i < 5 && isObj(cur) && typeof cur.$ref === "string"; i++) cur = resolveRef(doc, cur.$ref);
  return cur;
}

function exampleFor(doc: Obj, media: Obj | undefined): string | null {
  if (!media) return null;
  if (media.example !== undefined) return JSON.stringify(media.example, null, 2);
  if (isObj(media.examples)) {
    const first = deref(doc, Object.values(media.examples)[0]);
    if (isObj(first) && first.value !== undefined) return JSON.stringify(first.value, null, 2);
  }
  const schema = deref(doc, media.schema);
  if (isObj(schema) && schema.example !== undefined) return JSON.stringify(schema.example, null, 2);
  return null;
}

export function importOpenApi(text: string): ImportedCollection {
  const doc = parseDocument(text);
  const info = isObj(doc.info) ? doc.info : {};
  const warnings: string[] = [];
  const servers = Array.isArray(doc.servers) ? doc.servers : [];
  const firstServer = isObj(servers[0]) && typeof servers[0].url === "string" ? servers[0].url : null;
  const securitySchemes = isObj(doc.components) && isObj(doc.components.securitySchemes) ? doc.components.securitySchemes : {};
  const requests: RequestUpdate[] = [];

  for (const [path, rawItem] of Object.entries(doc.paths as Obj)) {
    const item = deref(doc, rawItem);
    if (!isObj(item)) continue;
    const sharedParams = Array.isArray(item.parameters) ? item.parameters : [];
    for (const [method, rawOp] of Object.entries(item)) {
      const upper = method.toUpperCase() as HttpMethod;
      if (!HTTP_METHODS.includes(upper)) continue;
      if (requests.length >= LIMITS.openApiOperationsMax) {
        warnings.push(`Stopped after ${LIMITS.openApiOperationsMax} operations`);
        break;
      }
      const op = isObj(rawOp) ? rawOp : {};
      const name = String(op.operationId ?? op.summary ?? `${upper} ${path}`).slice(0, LIMITS.nameMax);
      const params = [...sharedParams, ...(Array.isArray(op.parameters) ? op.parameters : [])]
        .map((p) => deref(doc, p))
        .filter(isObj);
      const query: KeyValue[] = [];
      const headers: KeyValue[] = [];
      for (const p of params) {
        if (typeof p.name !== "string") continue;
        const example = p.example !== undefined ? String(p.example) : "";
        if (p.in === "query") query.push({ key: p.name, value: example, enabled: p.required === true });
        if (p.in === "header" && !/^(authorization|cookie)$/i.test(p.name)) {
          headers.push({ key: p.name, value: example, enabled: p.required === true });
        }
      }
      const urlPath = path.replace(/\{([A-Za-z_][A-Za-z0-9_.-]{0,63})\}/g, "{{$1}}");

      const reqBody = deref(doc, op.requestBody);
      const jsonMedia = isObj(reqBody) && isObj(reqBody.content) ? (reqBody.content["application/json"] as Obj | undefined) : undefined;
      const bodyExample = exampleFor(doc, isObj(jsonMedia) ? jsonMedia : undefined);

      const assertions: Assertion[] = [];
      let responseSchema: Obj | null = null;
      const responses = isObj(op.responses) ? op.responses : {};
      const success = Object.keys(responses).find((c) => /^2\d\d$/.test(c));
      if (success) {
        assertions.push({ type: "status", op: "eq", value: Number(success) });
        const resp = deref(doc, responses[success]);
        const media = isObj(resp) && isObj(resp.content) ? resp.content["application/json"] : undefined;
        if (isObj(media) && media.schema !== undefined) {
          const normalized = normalizeSchema(doc, media.schema);
          if (isObj(normalized) && JSON.stringify(normalized).length <= LIMITS.schemaBytesMax) {
            responseSchema = normalized;
            assertions.push({ type: "schema" });
          } else {
            warnings.push(`${name}: response schema skipped (too large)`);
          }
        }
      }

      // Auth: map to a secret *reference*; values are never part of the document.
      const security = Array.isArray(op.security) ? op.security : Array.isArray(doc.security) ? doc.security : [];
      let auth: RequestUpdate["auth"] = { type: "none" };
      const schemeName = isObj(security[0]) ? Object.keys(security[0])[0] : undefined;
      const scheme = schemeName ? deref(doc, securitySchemes[schemeName]) : undefined;
      if (isObj(scheme)) {
        const ref = (schemeName ?? "API_TOKEN").replace(/[^A-Za-z0-9_]/g, "_").replace(/^[^A-Za-z]/, "S").slice(0, 64).toUpperCase();
        if (scheme.type === "http" && scheme.scheme === "bearer") auth = { type: "bearer", secretRef: ref };
        else if (scheme.type === "http" && scheme.scheme === "basic") auth = { type: "basic", username: "", secretRef: ref };
        else if (scheme.type === "apiKey" && scheme.in === "header" && typeof scheme.name === "string") {
          auth = { type: "apiKey", headerName: scheme.name, secretRef: ref };
        } else warnings.push(`${name}: security scheme "${schemeName}" not mapped`);
      }

      requests.push({
        name,
        method: upper,
        url: `{{baseUrl}}${urlPath}`,
        headers,
        query,
        body: bodyExample && upper !== "GET" && upper !== "HEAD" ? { mode: "json", content: bodyExample } : { mode: "none", content: "" },
        auth,
        assertions,
        responseSchema,
      });
    }
  }

  return {
    name: String(info.title ?? "Imported API").slice(0, LIMITS.nameMax) || "Imported API",
    description: typeof info.description === "string" ? info.description.slice(0, 2000) : "",
    baseUrl: firstServer,
    requests,
    warnings,
  };
}

export interface ExportableRequest {
  name: string;
  method: string;
  url: string;
  headers: KeyValue[];
  query: KeyValue[];
  body: { mode: string; content: string };
  auth: RequestUpdate["auth"];
  assertions: Assertion[];
  responseSchema: Obj | null;
}

function operationId(name: string, used: Set<string>): string {
  const base = name.replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "operation";
  let id = base;
  for (let i = 2; used.has(id); i++) id = `${base}_${i}`;
  used.add(id);
  return id;
}

export function exportOpenApi(
  collection: { name: string; description: string },
  requests: ExportableRequest[],
  opts: { baseUrl?: string; format: "json" | "yaml" },
): string {
  const paths: Obj = {};
  const schemes: Obj = {};
  const usedIds = new Set<string>();
  for (const r of requests) {
    let pathPart = r.url.replace(/^\{\{\s*baseUrl\s*\}\}/, "");
    try {
      if (/^https?:\/\//.test(pathPart)) pathPart = new URL(pathPart).pathname;
    } catch {
      /* keep raw */
    }
    pathPart = pathPart.split("?")[0] || "/";
    if (!pathPart.startsWith("/")) pathPart = `/${pathPart}`;
    const pathParams: string[] = [];
    const oasPath = pathPart.replace(/\{\{\s*([A-Za-z_][A-Za-z0-9_.-]*)\s*\}\}/g, (_m, n: string) => {
      pathParams.push(n);
      return `{${n}}`;
    });

    const parameters: Obj[] = [
      ...pathParams.map((n) => ({ name: n, in: "path", required: true, schema: { type: "string" } })),
      ...r.query.map((q) => ({ name: q.key, in: "query", required: q.enabled, schema: { type: "string" } })),
      ...r.headers
        .filter((h) => !/^(authorization|cookie|content-type)$/i.test(h.key))
        .map((h) => ({ name: h.key, in: "header", required: h.enabled, schema: { type: "string" } })),
    ];

    const statusAssertion = r.assertions.find((a) => a.type === "status" && a.op === "eq");
    const code = statusAssertion && statusAssertion.type === "status" ? String(statusAssertion.value) : "200";
    const op: Obj = {
      operationId: operationId(r.name, usedIds),
      summary: r.name,
      responses: {
        [code]: {
          description: "Expected response",
          ...(r.responseSchema ? { content: { "application/json": { schema: r.responseSchema } } } : {}),
        },
      },
    };
    if (parameters.length) op.parameters = parameters;
    if (r.body.mode === "json" && r.body.content.trim()) {
      let example: unknown;
      try {
        example = JSON.parse(r.body.content);
      } catch {
        example = undefined;
      }
      op.requestBody = { content: { "application/json": example === undefined ? { schema: {} } : { example } } };
    }
    if (r.auth.type !== "none") {
      const schemeName = r.auth.secretRef;
      schemes[schemeName] =
        r.auth.type === "bearer"
          ? { type: "http", scheme: "bearer" }
          : r.auth.type === "basic"
            ? { type: "http", scheme: "basic" }
            : { type: "apiKey", in: "header", name: r.auth.headerName };
      op.security = [{ [schemeName]: [] }];
    }
    const pathItem = (paths[oasPath] ??= {}) as Obj;
    pathItem[r.method.toLowerCase()] = op;
  }

  const doc: Obj = {
    openapi: "3.1.0",
    info: { title: collection.name, version: "1.0.0", ...(collection.description ? { description: collection.description } : {}) },
    servers: [{ url: opts.baseUrl && /^https?:\/\//.test(opts.baseUrl) ? opts.baseUrl : "/" }],
    paths,
    ...(Object.keys(schemes).length ? { components: { securitySchemes: schemes } } : {}),
  };
  return opts.format === "yaml" ? YAML.stringify(doc) : JSON.stringify(doc, null, 2);
}
