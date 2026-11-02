import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { Assertion, AuthConfig, EnvVar, KeyValue, RequestBody } from "@/domain/model";
import type { AssertionResult } from "@/domain/assertions";

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const createdAt = () => ts("created_at").notNull().defaultNow();
const updatedAt = () => ts("updated_at").notNull().defaultNow();

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  createdAt: createdAt(),
});

export const sessions = pgTable(
  "sessions",
  {
    /** sha256(token) — raw tokens are never stored */
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: ts("expires_at").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const workspaces = pgTable("workspaces", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
});

export const memberships = pgTable(
  "memberships",
  {
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["owner", "editor", "viewer"] }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.workspaceId, t.userId] }), index("memberships_user_idx").on(t.userId)],
);

export const collections = pgTable(
  "collections",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("collections_ws_idx").on(t.workspaceId)],
);

export const requests = pgTable(
  "requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    collectionId: uuid("collection_id")
      .notNull()
      .references(() => collections.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    method: text("method").notNull(),
    url: text("url").notNull(),
    headers: jsonb("headers").$type<KeyValue[]>().notNull().default(sql`'[]'::jsonb`),
    query: jsonb("query").$type<KeyValue[]>().notNull().default(sql`'[]'::jsonb`),
    body: jsonb("body").$type<RequestBody>().notNull().default(sql`'{"mode":"none","content":""}'::jsonb`),
    auth: jsonb("auth").$type<AuthConfig>().notNull().default(sql`'{"type":"none"}'::jsonb`),
    assertions: jsonb("assertions").$type<Assertion[]>().notNull().default(sql`'[]'::jsonb`),
    responseSchema: jsonb("response_schema").$type<Record<string, unknown> | null>(),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("requests_ws_idx").on(t.workspaceId), index("requests_collection_idx").on(t.collectionId)],
);

export const environments = pgTable(
  "environments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    variables: jsonb("variables").$type<EnvVar[]>().notNull().default(sql`'[]'::jsonb`),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("environments_ws_name_uq").on(t.workspaceId, t.name)],
);

export const secrets = pgTable(
  "secrets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** AES-256-GCM envelope: v1.<iv>.<tag>.<ciphertext> (base64url) */
    ciphertext: text("ciphertext").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("secrets_ws_name_uq").on(t.workspaceId, t.name)],
);

export const testRuns = pgTable(
  "test_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["request", "collection"] }).notNull(),
    collectionId: uuid("collection_id").references(() => collections.id, { onDelete: "set null" }),
    requestId: uuid("request_id").references(() => requests.id, { onDelete: "set null" }),
    environmentId: uuid("environment_id").references(() => environments.id, { onDelete: "set null" }),
    label: text("label").notNull(),
    environmentName: text("environment_name"),
    triggeredBy: uuid("triggered_by").references(() => users.id, { onDelete: "set null" }),
    status: text("status", { enum: ["passed", "failed", "error"] }).notNull(),
    total: integer("total").notNull(),
    passed: integer("passed").notNull(),
    failed: integer("failed").notNull(),
    errored: integer("errored").notNull(),
    durationMs: integer("duration_ms").notNull(),
    startedAt: ts("started_at").notNull(),
    finishedAt: ts("finished_at").notNull(),
  },
  (t) => [index("test_runs_ws_idx").on(t.workspaceId, t.startedAt)],
);

export interface Evidence {
  request: { method: string; url: string; headers: Array<[string, string]>; body: string | null; bodyTruncated: boolean };
  response: {
    status: number;
    statusText: string;
    headers: Array<[string, string]>;
    body: string;
    bodyTruncated: boolean;
    sizeBytes: number;
  } | null;
}

export const runResults = pgTable(
  "run_results",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: uuid("run_id")
      .notNull()
      .references(() => testRuns.id, { onDelete: "cascade" }),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    requestId: uuid("request_id").references(() => requests.id, { onDelete: "set null" }),
    environmentId: uuid("environment_id").references(() => environments.id, { onDelete: "set null" }),
    requestName: text("request_name").notNull(),
    method: text("method").notNull(),
    url: text("url").notNull(),
    status: integer("status"),
    durationMs: integer("duration_ms").notNull(),
    ok: boolean("ok").notNull(),
    errorClass: text("error_class"),
    errorMessage: text("error_message"),
    assertionResults: jsonb("assertion_results").$type<AssertionResult[]>().notNull(),
    evidence: jsonb("evidence").$type<Evidence>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("run_results_run_idx").on(t.runId),
    index("run_results_history_idx").on(t.workspaceId, t.requestId, t.createdAt),
  ],
);

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  windowStart: ts("window_start").notNull(),
});

export const emailVerifications = pgTable(
  "email_verifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    codeHash: text("code_hash").notNull(),
    attempts: integer("attempts").default(0).notNull(),
    expiresAt: ts("expires_at").notNull(),
    verifiedAt: ts("verified_at"),
    createdAt: createdAt(),
  },
  (t) => [index("email_verifications_email_idx").on(t.email)],
);

export const emailInbox = pgTable(
  "email_inbox",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    toEmail: text("to_email").notNull(),
    subject: text("subject").notNull(),
    bodyText: text("body_text").notNull(),
    code: text("code"),
    createdAt: createdAt(),
  },
  (t) => [index("email_inbox_email_idx").on(t.toEmail)],
);
