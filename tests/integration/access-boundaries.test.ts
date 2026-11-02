import { describe, it, expect, beforeEach, afterEach } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import type { Db } from "@/server/db/client";
import { createTestDb } from "../support/db";
import * as authService from "@/server/services/auth";
import * as workspaceService from "@/server/services/workspaces";
import * as collectionService from "@/server/services/collections";
import * as envService from "@/server/services/environments";
import { AppError } from "@/server/errors";

describe("integration / cross-workspace access boundaries & RBAC", () => {
  let db: Db;
  let client: PGlite;

  beforeEach(async () => {
    const res = await createTestDb();
    db = res.db;
    client = res.client;
  });

  afterEach(async () => {
    await client.close();
  });

  it("strictly enforces workspace isolation: User A cannot read or mutate User B's resources", async () => {
    // 1. Create User A and Workspace A
    const userA = await authService.signup(db, { email: "user.a@example.com", password: "Password123!" }, "127.0.0.1");
    const wsA = await workspaceService.createWorkspace({ db, actor: userA.actor }, { name: "Workspace Alpha" });

    // 2. Create User B and Workspace B
    const userB = await authService.signup(db, { email: "user.b@example.com", password: "Password123!" }, "127.0.0.1");
    const wsB = await workspaceService.createWorkspace({ db, actor: userB.actor }, { name: "Workspace Beta" });

    // 3. User A creates a collection and secret in Workspace A
    const colA = await collectionService.createCollection({ db, actor: userA.actor }, wsA.id, {
      name: "Alpha API",
      description: "Confidential endpoints",
    });
    await envService.setSecret({ db, actor: userA.actor }, wsA.id, {
      name: "ALPHA_SECRET",
      value: "super-secret-alpha-999",
    });

    // 4. User B attempts to access Workspace A: must be rejected with NOT_FOUND (prevent enumeration)
    await expect(
      workspaceService.getWorkspace({ db, actor: userB.actor }, wsA.id)
    ).rejects.toThrowError(AppError);

    // 5. User B attempts to create a request in Workspace A's collection
    await expect(
      collectionService.createRequest({ db, actor: userB.actor }, wsA.id, {
        collectionId: colA.id,
        name: "Unauthorized Request",
        method: "GET",
        url: "https://example.com",
      })
    ).rejects.toThrowError(AppError);

    // 6. User B attempts to list secrets in Workspace A
    await expect(
      envService.listSecrets({ db, actor: userB.actor }, wsA.id)
    ).rejects.toThrowError(AppError);

    // 7. User A attempts to link a request in Workspace A to a collection belonging to Workspace B
    const colB = await collectionService.createCollection({ db, actor: userB.actor }, wsB.id, {
      name: "Beta API",
      description: "Beta endpoints",
    });

    await expect(
      collectionService.createRequest({ db, actor: userA.actor }, wsA.id, {
        collectionId: colB.id,
        name: "Cross Workspace Request",
        method: "GET",
        url: "https://example.com",
      })
    ).rejects.toThrowError(AppError);
  });

  it("enforces RBAC permissions: Viewer role cannot write or run", async () => {
    // 1. Owner creates workspace
    const owner = await authService.signup(db, { email: "owner@example.com", password: "Password123!" }, "127.0.0.1");
    const ws = await workspaceService.createWorkspace({ db, actor: owner.actor }, { name: "Team Workspace" });

    // 2. Add collaborator as viewer
    const viewer = await authService.signup(db, { email: "viewer@example.com", password: "Password123!" }, "127.0.0.1");
    await workspaceService.addMember({ db, actor: owner.actor }, ws.id, {
      email: "viewer@example.com",
      role: "viewer",
    });

    // 3. Viewer can read workspace tree
    const tree = await workspaceService.getWorkspace({ db, actor: viewer.actor }, ws.id);
    expect(tree.role).toBe("viewer");

    // 4. Viewer cannot create collections (write permission required)
    await expect(
      collectionService.createCollection({ db, actor: viewer.actor }, ws.id, {
        name: "Viewer Collection",
        description: "Should fail",
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    // 5. Viewer cannot manage secrets
    await expect(
      envService.setSecret({ db, actor: viewer.actor }, ws.id, {
        name: "VIEWER_SECRET",
        value: "fail-value",
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
