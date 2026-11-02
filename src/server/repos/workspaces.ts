import "server-only";
import { and, asc, eq } from "drizzle-orm";
import type { Role } from "@/domain/model";
import type { Db } from "../db/client";
import { collections, environments, memberships, requests, secrets, users, workspaces } from "../db/schema";

export interface WorkspaceSummary {
  id: string;
  name: string;
  role: Role;
  createdAt: Date;
}

export async function listWorkspacesForUser(db: Db, userId: string): Promise<WorkspaceSummary[]> {
  return db
    .select({ id: workspaces.id, name: workspaces.name, role: memberships.role, createdAt: workspaces.createdAt })
    .from(memberships)
    .innerJoin(workspaces, eq(workspaces.id, memberships.workspaceId))
    .where(eq(memberships.userId, userId))
    .orderBy(asc(workspaces.createdAt));
}

export async function insertWorkspace(db: Db, name: string, ownerId: string): Promise<{ id: string; name: string }> {
  return db.transaction(async (tx) => {
    const [ws] = await tx.insert(workspaces).values({ name, createdBy: ownerId }).returning({ id: workspaces.id, name: workspaces.name });
    await tx.insert(memberships).values({ workspaceId: ws!.id, userId: ownerId, role: "owner" });
    return ws!;
  });
}

export interface WorkspaceTree {
  workspace: { id: string; name: string };
  collections: Array<{
    id: string;
    name: string;
    description: string;
    requests: Array<{ id: string; name: string; method: string }>;
  }>;
  environments: Array<{ id: string; name: string }>;
  secretNames: string[];
}

export async function getWorkspaceTree(db: Db, workspaceId: string): Promise<WorkspaceTree | null> {
  const [ws] = await db.select({ id: workspaces.id, name: workspaces.name }).from(workspaces).where(eq(workspaces.id, workspaceId));
  if (!ws) return null;
  const [cols, reqs, envs, secs] = await Promise.all([
    db
      .select({ id: collections.id, name: collections.name, description: collections.description })
      .from(collections)
      .where(eq(collections.workspaceId, workspaceId))
      .orderBy(asc(collections.createdAt)),
    db
      .select({ id: requests.id, name: requests.name, method: requests.method, collectionId: requests.collectionId })
      .from(requests)
      .where(eq(requests.workspaceId, workspaceId))
      .orderBy(asc(requests.sortOrder), asc(requests.createdAt)),
    db
      .select({ id: environments.id, name: environments.name })
      .from(environments)
      .where(eq(environments.workspaceId, workspaceId))
      .orderBy(asc(environments.name)),
    db.select({ name: secrets.name }).from(secrets).where(eq(secrets.workspaceId, workspaceId)).orderBy(asc(secrets.name)),
  ]);
  return {
    workspace: ws,
    collections: cols.map((c) => ({
      ...c,
      requests: reqs.filter((r) => r.collectionId === c.id).map(({ id, name, method }) => ({ id, name, method })),
    })),
    environments: envs,
    secretNames: secs.map((s) => s.name),
  };
}

export async function listMembers(db: Db, workspaceId: string) {
  return db
    .select({ userId: users.id, email: users.email, role: memberships.role })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(eq(memberships.workspaceId, workspaceId))
    .orderBy(asc(memberships.createdAt));
}

export async function findUserByEmail(db: Db, email: string) {
  const [u] = await db.select({ id: users.id, email: users.email }).from(users).where(eq(users.email, email));
  return u ?? null;
}

export async function upsertMembership(db: Db, workspaceId: string, userId: string, role: Role) {
  await db
    .insert(memberships)
    .values({ workspaceId, userId, role })
    .onConflictDoUpdate({ target: [memberships.workspaceId, memberships.userId], set: { role } });
}

export async function deleteMembership(db: Db, workspaceId: string, userId: string) {
  await db.delete(memberships).where(and(eq(memberships.workspaceId, workspaceId), eq(memberships.userId, userId)));
}
