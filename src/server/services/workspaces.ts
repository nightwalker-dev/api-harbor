import "server-only";
import { z } from "zod";
import { MemberInput, WorkspaceInput } from "@/domain/model";
import { authorize } from "../authz";
import { AppError, notFound } from "../errors";
import * as repo from "../repos/workspaces";
import { parse, requireActor, type Ctx } from "./context";

export async function listMyWorkspaces(ctx: Ctx) {
  const actor = requireActor(ctx);
  return repo.listWorkspacesForUser(ctx.db, actor.userId);
}

export async function createWorkspace(ctx: Ctx, raw: unknown) {
  const actor = requireActor(ctx);
  const input = parse(WorkspaceInput, raw);
  const existing = await repo.listWorkspacesForUser(ctx.db, actor.userId);
  if (existing.length >= 25) throw new AppError("VALIDATION", "Workspace limit reached (25).");
  return repo.insertWorkspace(ctx.db, input.name, actor.userId);
}

export async function getWorkspace(ctx: Ctx, workspaceId: string) {
  const role = await authorize(ctx.db, ctx.actor, workspaceId, "read");
  const tree = await repo.getWorkspaceTree(ctx.db, workspaceId);
  if (!tree) throw notFound("Workspace");
  return { ...tree, role };
}

export async function listMembers(ctx: Ctx, workspaceId: string) {
  await authorize(ctx.db, ctx.actor, workspaceId, "read");
  return repo.listMembers(ctx.db, workspaceId);
}

export async function addMember(ctx: Ctx, workspaceId: string, raw: unknown) {
  await authorize(ctx.db, ctx.actor, workspaceId, "manage");
  const input = parse(MemberInput, raw);
  const user = await repo.findUserByEmail(ctx.db, input.email.toLowerCase());
  // The invitee must already have an account (no email delivery in this release).
  if (!user) throw new AppError("NOT_FOUND", "No account with that email. Ask them to sign up first.");
  if (user.id === ctx.actor!.userId) throw new AppError("VALIDATION", "You are already the owner.");
  await repo.upsertMembership(ctx.db, workspaceId, user.id, input.role);
  return repo.listMembers(ctx.db, workspaceId);
}

export async function removeMember(ctx: Ctx, workspaceId: string, rawUserId: unknown) {
  await authorize(ctx.db, ctx.actor, workspaceId, "manage");
  const userId = parse(z.uuid(), rawUserId);
  if (userId === ctx.actor!.userId) throw new AppError("VALIDATION", "Owners cannot remove themselves.");
  await repo.deleteMembership(ctx.db, workspaceId, userId);
  return repo.listMembers(ctx.db, workspaceId);
}
