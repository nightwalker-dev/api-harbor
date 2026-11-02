import "server-only";
import { and, eq } from "drizzle-orm";
import type { Role } from "@/domain/model";
import type { Db } from "./db/client";
import { memberships } from "./db/schema";
import { AppError } from "./errors";
import type { Actor } from "./auth/session";

export type Action = "read" | "write" | "run" | "manage";

const PERMISSIONS: Record<Role, ReadonlySet<Action>> = {
  owner: new Set(["read", "write", "run", "manage"]),
  editor: new Set(["read", "write", "run"]),
  viewer: new Set(["read"]),
};

export function can(role: Role, action: Action): boolean {
  return PERMISSIONS[role].has(action);
}

/**
 * Single authorization gate. Non-members get NOT_FOUND (no workspace enumeration);
 * members lacking the permission get FORBIDDEN.
 */
export async function authorize(db: Db, actor: Actor | null, workspaceId: string, action: Action): Promise<Role> {
  if (!actor) throw new AppError("UNAUTHENTICATED");
  if (!/^[0-9a-f-]{36}$/i.test(workspaceId)) throw new AppError("NOT_FOUND", "Workspace not found.");
  const rows = await db
    .select({ role: memberships.role })
    .from(memberships)
    .where(and(eq(memberships.workspaceId, workspaceId), eq(memberships.userId, actor.userId)))
    .limit(1);
  const role = rows[0]?.role;
  if (!role) throw new AppError("NOT_FOUND", "Workspace not found.");
  if (!can(role, action)) throw new AppError("FORBIDDEN");
  return role;
}
