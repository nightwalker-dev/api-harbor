import "server-only";
import { and, asc, eq } from "drizzle-orm";
import type { EnvVar } from "@/domain/model";
import type { Db } from "../db/client";
import { environments, secrets } from "../db/schema";
import { decryptSecret, encryptSecret } from "../crypto";

export type EnvironmentRow = typeof environments.$inferSelect;

export async function listEnvironments(db: Db, workspaceId: string): Promise<EnvironmentRow[]> {
  return db.select().from(environments).where(eq(environments.workspaceId, workspaceId)).orderBy(asc(environments.name));
}

export async function findEnvironment(db: Db, workspaceId: string, id: string): Promise<EnvironmentRow | null> {
  const [row] = await db
    .select()
    .from(environments)
    .where(and(eq(environments.workspaceId, workspaceId), eq(environments.id, id)));
  return row ?? null;
}

export async function insertEnvironment(db: Db, workspaceId: string, input: { name: string; variables: EnvVar[] }) {
  const [row] = await db.insert(environments).values({ workspaceId, ...input }).returning();
  return row!;
}

export async function updateEnvironmentRow(db: Db, workspaceId: string, id: string, input: { name: string; variables: EnvVar[] }) {
  const [row] = await db
    .update(environments)
    .set({ ...input, updatedAt: new Date() })
    .where(and(eq(environments.workspaceId, workspaceId), eq(environments.id, id)))
    .returning();
  return row ?? null;
}

export async function deleteEnvironmentRow(db: Db, workspaceId: string, id: string): Promise<boolean> {
  const rows = await db
    .delete(environments)
    .where(and(eq(environments.workspaceId, workspaceId), eq(environments.id, id)))
    .returning({ id: environments.id });
  return rows.length > 0;
}

// ---- secrets: values are write-only from the client's perspective ----

export interface SecretMeta {
  name: string;
  updatedAt: Date;
}

export async function listSecretMeta(db: Db, workspaceId: string): Promise<SecretMeta[]> {
  return db
    .select({ name: secrets.name, updatedAt: secrets.updatedAt })
    .from(secrets)
    .where(eq(secrets.workspaceId, workspaceId))
    .orderBy(asc(secrets.name));
}

export async function upsertSecret(db: Db, workspaceId: string, name: string, value: string): Promise<SecretMeta> {
  const ciphertext = encryptSecret(value, workspaceId);
  const [row] = await db
    .insert(secrets)
    .values({ workspaceId, name, ciphertext })
    .onConflictDoUpdate({ target: [secrets.workspaceId, secrets.name], set: { ciphertext, updatedAt: new Date() } })
    .returning({ name: secrets.name, updatedAt: secrets.updatedAt });
  return row!;
}

export async function deleteSecretRow(db: Db, workspaceId: string, name: string): Promise<boolean> {
  const rows = await db
    .delete(secrets)
    .where(and(eq(secrets.workspaceId, workspaceId), eq(secrets.name, name)))
    .returning({ id: secrets.id });
  return rows.length > 0;
}

/** Server-only: decrypted values for the runner. Never return this from an API. */
export async function loadSecretValues(db: Db, workspaceId: string): Promise<Record<string, string>> {
  const rows = await db.select({ name: secrets.name, ciphertext: secrets.ciphertext }).from(secrets).where(eq(secrets.workspaceId, workspaceId));
  const out: Record<string, string> = Object.create(null);
  for (const r of rows) out[r.name] = decryptSecret(r.ciphertext, workspaceId);
  return out;
}
