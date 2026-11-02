import { apiHandler } from "@/server/http/handler";
import * as workspaceRepo from "@/server/repos/workspaces";
import * as colRepo from "@/server/repos/collections";
import * as envRepo from "@/server/repos/environments";
import { requireActor } from "@/server/services/context";

export const POST = apiHandler(async (_req, ctx) => {
  const actor = requireActor(ctx);

  // Invariant per AGENTS.md and PRD:
  // "Any demo seed must be labelled 'Synthetic demo' in name and UI."
  const ws = await workspaceRepo.insertWorkspace(
    ctx.db,
    "Synthetic demo workspace",
    actor.userId
  );

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://api-harbor-demo.supabase.co";
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.dummy_anon_key_for_testing";

  // Create staging & cloud environments
  const stagingEnv = await envRepo.insertEnvironment(ctx.db, ws.id, {
    name: "Staging (Synthetic)",
    variables: [
      { key: "baseUrl", value: "https://httpbin.org" },
      { key: "supabaseUrl", value: supabaseUrl },
      { key: "firebaseUrl", value: "https://identitytoolkit.googleapis.com/v1" },
      { key: "apiVersion", value: "v1" },
    ],
  });

  // Create secrets
  await envRepo.upsertSecret(
    ctx.db,
    ws.id,
    "DEMO_AUTH_TOKEN",
    "synthetic-jwt-token-9876543210-harbor-secret"
  );
  await envRepo.upsertSecret(
    ctx.db,
    ws.id,
    "SUPABASE_ANON_KEY",
    supabaseKey
  );

  // 1. Core API Collection
  const col = await colRepo.insertCollection(ctx.db, ws.id, {
    name: "Core API (Synthetic demo)",
    description: "Synthetic demo collection for testing contracts and headers.",
  });

  await colRepo.insertRequests(ctx.db, ws.id, col.id, [
    {
      name: "Get User Profile",
      method: "GET",
      url: "{{baseUrl}}/get?userId=123",
      headers: [{ key: "Accept", value: "application/json", enabled: true }],
      query: [{ key: "format", value: "full", enabled: true }],
      body: { mode: "none", content: "" },
      auth: { type: "bearer", secretRef: "DEMO_AUTH_TOKEN" },
      assertions: [
        { type: "status", op: "eq", value: 200 },
        { type: "latency", op: "lt", value: 3000 },
        { type: "jsonPath", path: "$.args.userId", op: "eq", value: "123" },
      ],
      responseSchema: {
        type: "object",
        properties: {
          args: { type: "object" },
          headers: { type: "object" },
          origin: { type: "string" },
          url: { type: "string" },
        },
        required: ["args", "url"],
      },
    },
    {
      name: "Create Record",
      method: "POST",
      url: "{{baseUrl}}/post",
      headers: [
        { key: "Content-Type", value: "application/json", enabled: true },
        { key: "X-Client", value: "APIHarbor", enabled: true },
      ],
      query: [],
      body: {
        mode: "json",
        content: JSON.stringify({ title: "Harbor Vessel", capacity: 42 }, null, 2),
      },
      auth: { type: "bearer", secretRef: "DEMO_AUTH_TOKEN" },
      assertions: [
        { type: "status", op: "eq", value: 200 },
        { type: "jsonPath", path: "$.json.title", op: "eq", value: "Harbor Vessel" },
      ],
      responseSchema: null,
    },
  ]);

  // 2. Supabase Cloud Collection
  const supaCol = await colRepo.insertCollection(ctx.db, ws.id, {
    name: "Supabase Cloud API (Synthetic demo)",
    description: "PostgREST endpoints for Supabase database tables with automated assertions.",
  });

  await colRepo.insertRequests(ctx.db, ws.id, supaCol.id, [
    {
      name: "List Workspaces (Supabase REST)",
      method: "GET",
      url: "{{supabaseUrl}}/rest/v1/workspaces?select=*",
      headers: [
        { key: "apikey", value: "{{secret:SUPABASE_ANON_KEY}}", enabled: true },
        { key: "Authorization", value: "Bearer {{secret:SUPABASE_ANON_KEY}}", enabled: true },
      ],
      query: [],
      body: { mode: "none", content: "" },
      auth: { type: "apiKey", headerName: "apikey", secretRef: "SUPABASE_ANON_KEY" },
      assertions: [
        { type: "status", op: "eq", value: 200 },
        { type: "latency", op: "lt", value: 2000 },
      ],
      responseSchema: {
        type: "array",
      },
    },
    {
      name: "Check Rate Limits (Supabase REST)",
      method: "GET",
      url: "{{supabaseUrl}}/rest/v1/rate_limits?select=*",
      headers: [
        { key: "apikey", value: "{{secret:SUPABASE_ANON_KEY}}", enabled: true },
      ],
      query: [],
      body: { mode: "none", content: "" },
      auth: { type: "apiKey", headerName: "apikey", secretRef: "SUPABASE_ANON_KEY" },
      assertions: [
        { type: "status", op: "eq", value: 200 },
      ],
      responseSchema: null,
    },
  ]);

  return {
    workspaceId: ws.id,
    stagingEnvId: stagingEnv.id,
  };
});
