import "server-only";
import { EnvironmentInput, Id, SecretInput, SecretName } from "@/domain/model";
import { authorize } from "../authz";
import { AppError, isUniqueViolation, notFound } from "../errors";
import * as repo from "../repos/environments";
import { parse, type Ctx } from "./context";

function conflictAsName<T>(p: Promise<T>): Promise<T> {
  return p.catch((e) => {
    if (isUniqueViolation(e)) throw new AppError("CONFLICT", "An environment with that name already exists.");
    throw e;
  });
}

export async function listEnvironments(ctx: Ctx, workspaceId: string) {
  await authorize(ctx.db, ctx.actor, workspaceId, "read");
  return repo.listEnvironments(ctx.db, workspaceId);
}

export async function createEnvironment(ctx: Ctx, workspaceId: string, raw: unknown) {
  await authorize(ctx.db, ctx.actor, workspaceId, "write");
  return conflictAsName(repo.insertEnvironment(ctx.db, workspaceId, parse(EnvironmentInput, raw)));
}

export async function updateEnvironment(ctx: Ctx, workspaceId: string, id: string, raw: unknown) {
  await authorize(ctx.db, ctx.actor, workspaceId, "write");
  const row = await conflictAsName(repo.updateEnvironmentRow(ctx.db, workspaceId, parse(Id, id), parse(EnvironmentInput, raw)));
  if (!row) throw notFound("Environment");
  return row;
}

export async function deleteEnvironment(ctx: Ctx, workspaceId: string, id: string) {
  await authorize(ctx.db, ctx.actor, workspaceId, "write");
  if (!(await repo.deleteEnvironmentRow(ctx.db, workspaceId, parse(Id, id)))) throw notFound("Environment");
}

/** Returns names + timestamps only. Secret values are never readable via the API. */
export async function listSecrets(ctx: Ctx, workspaceId: string) {
  await authorize(ctx.db, ctx.actor, workspaceId, "read");
  return repo.listSecretMeta(ctx.db, workspaceId);
}

export async function setSecret(ctx: Ctx, workspaceId: string, raw: unknown) {
  // Managing credentials is owner-only.
  await authorize(ctx.db, ctx.actor, workspaceId, "manage");
  const input = parse(SecretInput, raw);
  return repo.upsertSecret(ctx.db, workspaceId, input.name, input.value);
}

export async function deleteSecret(ctx: Ctx, workspaceId: string, name: string) {
  await authorize(ctx.db, ctx.actor, workspaceId, "manage");
  if (!(await repo.deleteSecretRow(ctx.db, workspaceId, parse(SecretName, name)))) throw notFound("Secret");
}
