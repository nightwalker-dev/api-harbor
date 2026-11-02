import { z } from "zod";

/** Shared, framework-free input contracts. Used by server validation and client forms. */

export const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"] as const;
export type HttpMethod = (typeof HTTP_METHODS)[number];

export const LIMITS = {
  nameMax: 120,
  urlMax: 2048,
  kvMax: 50,
  envVarsMax: 100,
  bodyMax: 256_000,
  assertionsMax: 30,
  schemaBytesMax: 64_000,
  secretValueMax: 8_000,
  openApiBytesMax: 1_000_000,
  openApiOperationsMax: 200,
  collectionRunMax: 50,
} as const;

export const Name = z.string().trim().min(1, "Required").max(LIMITS.nameMax);
export const Id = z.uuid();

export const SecretName = z
  .string()
  .regex(/^[A-Za-z][A-Za-z0-9_]{0,63}$/, "Use letters, digits and _ (start with a letter, max 64)");

export const VarName = z
  .string()
  .regex(/^[A-Za-z_][A-Za-z0-9_.-]{0,63}$/, "Use letters, digits, _ . - (max 64)");

export const HeaderName = z.string().regex(/^[!#$%&'*+.^_`|~0-9A-Za-z-]{1,100}$/, "Invalid header name");

export const KeyValue = z.object({
  key: z.string().trim().min(1).max(200),
  value: z.string().max(4000),
  enabled: z.boolean().default(true),
});
export type KeyValue = z.infer<typeof KeyValue>;

export const EnvVar = z.object({ key: VarName, value: z.string().max(4000) });
export type EnvVar = z.infer<typeof EnvVar>;

export const AuthConfig = z.discriminatedUnion("type", [
  z.object({ type: z.literal("none") }),
  z.object({ type: z.literal("bearer"), secretRef: SecretName }),
  z.object({ type: z.literal("basic"), username: z.string().max(200), secretRef: SecretName }),
  z.object({ type: z.literal("apiKey"), headerName: HeaderName, secretRef: SecretName }),
]);
export type AuthConfig = z.infer<typeof AuthConfig>;

export const RequestBody = z.object({
  mode: z.enum(["none", "json", "text"]),
  content: z.string().max(LIMITS.bodyMax),
});
export type RequestBody = z.infer<typeof RequestBody>;

export const JSON_PATH_RE = /^\$((\.[A-Za-z_][\w-]*)|(\[\d+\]))*$/;

export const Assertion = z.discriminatedUnion("type", [
  z.object({ type: z.literal("status"), op: z.enum(["eq", "neq", "lt", "gte"]), value: z.number().int().min(100).max(599) }),
  z.object({ type: z.literal("latency"), op: z.literal("lt"), value: z.number().int().positive().max(60_000) }),
  z.object({
    type: z.literal("header"),
    name: HeaderName,
    op: z.enum(["exists", "eq", "contains"]),
    value: z.string().max(1000).optional(),
  }),
  z.object({
    type: z.literal("jsonPath"),
    path: z.string().max(200).regex(JSON_PATH_RE, "Use paths like $.data[0].id"),
    op: z.enum(["exists", "eq", "contains", "type"]),
    value: z.string().max(1000).optional(),
  }),
  z.object({ type: z.literal("schema") }),
]);
export type Assertion = z.infer<typeof Assertion>;

export const JsonSchemaObject = z
  .record(z.string(), z.unknown())
  .refine((s) => JSON.stringify(s).length <= LIMITS.schemaBytesMax, "Schema too large");

export const RequestInput = z.object({
  collectionId: Id,
  name: Name,
  method: z.enum(HTTP_METHODS),
  url: z.string().trim().min(1, "URL required").max(LIMITS.urlMax),
  headers: z.array(KeyValue).max(LIMITS.kvMax).default([]),
  query: z.array(KeyValue).max(LIMITS.kvMax).default([]),
  body: RequestBody.default({ mode: "none", content: "" }),
  auth: AuthConfig.default({ type: "none" }),
  assertions: z.array(Assertion).max(LIMITS.assertionsMax).default([]),
  responseSchema: JsonSchemaObject.nullable().default(null),
});
export type RequestInput = z.infer<typeof RequestInput>;

export const RequestUpdate = RequestInput.omit({ collectionId: true });
export type RequestUpdate = z.infer<typeof RequestUpdate>;

export const CollectionInput = z.object({ name: Name, description: z.string().max(2000).default("") });
export const WorkspaceInput = z.object({ name: Name });
export const EnvironmentInput = z.object({
  name: Name,
  variables: z
    .array(EnvVar)
    .max(LIMITS.envVarsMax)
    .default([])
    .refine((vs) => new Set(vs.map((v) => v.key)).size === vs.length, "Duplicate variable names"),
});
export const SecretInput = z.object({
  name: SecretName,
  value: z.string().min(4, "Secrets must be at least 4 characters").max(LIMITS.secretValueMax),
});
export const MemberInput = z.object({ email: z.email().max(254), role: z.enum(["editor", "viewer"]) });
export const SignupInput = z.object({
  email: z.email().max(254).transform((e) => e.toLowerCase()),
  password: z.string().min(10, "Use at least 10 characters").max(200),
});
export const LoginInput = z.object({
  email: z.email().max(254).transform((e) => e.toLowerCase()),
  password: z.string().min(1).max(200),
});
export const RunInput = z
  .object({
    requestId: Id.optional(),
    collectionId: Id.optional(),
    environmentId: Id.nullable().optional(),
  })
  .refine((v) => Boolean(v.requestId) !== Boolean(v.collectionId), "Provide exactly one of requestId or collectionId");
export const OpenApiImportInput = z.object({
  text: z.string().min(1).max(LIMITS.openApiBytesMax),
  collectionName: Name.optional(),
});

export type Role = "owner" | "editor" | "viewer";
