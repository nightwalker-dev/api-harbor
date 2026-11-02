import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import type { RequestUpdate } from "@/domain/model";
import type { Db } from "../db/client";
import { collections, requests } from "../db/schema";

export type CollectionRow = typeof collections.$inferSelect;
export type RequestRow = typeof requests.$inferSelect;

// ---- collections (always scoped by workspaceId) ----

export async function findCollection(db: Db, workspaceId: string, id: string): Promise<CollectionRow | null> {
  const [row] = await db
    .select()
    .from(collections)
    .where(and(eq(collections.workspaceId, workspaceId), eq(collections.id, id)));
  return row ?? null;
}

export async function insertCollection(db: Db, workspaceId: string, input: { name: string; description: string }) {
  const [row] = await db.insert(collections).values({ workspaceId, ...input }).returning();
  return row!;
}

export async function updateCollectionRow(db: Db, workspaceId: string, id: string, input: { name: string; description: string }) {
  const [row] = await db
    .update(collections)
    .set({ ...input, updatedAt: new Date() })
    .where(and(eq(collections.workspaceId, workspaceId), eq(collections.id, id)))
    .returning();
  return row ?? null;
}

export async function deleteCollectionRow(db: Db, workspaceId: string, id: string): Promise<boolean> {
  const rows = await db
    .delete(collections)
    .where(and(eq(collections.workspaceId, workspaceId), eq(collections.id, id)))
    .returning({ id: collections.id });
  return rows.length > 0;
}

// ---- requests ----

export async function findRequest(db: Db, workspaceId: string, id: string): Promise<RequestRow | null> {
  const [row] = await db
    .select()
    .from(requests)
    .where(and(eq(requests.workspaceId, workspaceId), eq(requests.id, id)));
  return row ?? null;
}

export async function listCollectionRequests(db: Db, workspaceId: string, collectionId: string): Promise<RequestRow[]> {
  return db
    .select()
    .from(requests)
    .where(and(eq(requests.workspaceId, workspaceId), eq(requests.collectionId, collectionId)))
    .orderBy(asc(requests.sortOrder), asc(requests.createdAt));
}

export async function insertRequests(db: Db, workspaceId: string, collectionId: string, items: RequestUpdate[]): Promise<RequestRow[]> {
  if (items.length === 0) return [];
  const [{ max } = { max: -1 }] = await db
    .select({ max: sql<number>`coalesce(max(${requests.sortOrder}), -1)`.mapWith(Number) })
    .from(requests)
    .where(eq(requests.collectionId, collectionId));
  return db
    .insert(requests)
    .values(items.map((it, i) => ({ ...it, workspaceId, collectionId, sortOrder: max + 1 + i })))
    .returning();
}

export async function updateRequestRow(db: Db, workspaceId: string, id: string, input: RequestUpdate) {
  const [row] = await db
    .update(requests)
    .set({ ...input, updatedAt: new Date() })
    .where(and(eq(requests.workspaceId, workspaceId), eq(requests.id, id)))
    .returning();
  return row ?? null;
}

export async function deleteRequestRow(db: Db, workspaceId: string, id: string): Promise<boolean> {
  const rows = await db
    .delete(requests)
    .where(and(eq(requests.workspaceId, workspaceId), eq(requests.id, id)))
    .returning({ id: requests.id });
  return rows.length > 0;
}
