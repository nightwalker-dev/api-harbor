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

  // Create staging & production demo environments
  const stagingEnv = await envRepo.insertEnvironment(ctx.db, ws.id, {
    name: "Staging (Synthetic)",
    variables: [
      { key: "baseUrl", value: "https://httpbin.org" },
      { key: "apiVersion", value: "v1" },
    ],
  });

  // Create a secret
  await envRepo.upsertSecret(
    ctx.db,
    ws.id,
    "DEMO_AUTH_TOKEN",
    "synthetic-jwt-token-9876543210-harbor-secret"
  );

  // Create collections
  const col = await colRepo.insertCollection(ctx.db, ws.id, {
    name: "Core API (Synthetic demo)",
    description: "Synthetic demo collection for testing contracts and headers.",
  });

  // Create requests in this collection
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

  return {
    workspaceId: ws.id,
    stagingEnvId: stagingEnv.id,
  };
});
