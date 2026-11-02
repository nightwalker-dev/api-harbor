import "server-only";
import type { z } from "zod";
import type { Db } from "../db/client";
import type { Actor } from "../auth/session";
import { AppError, validationError } from "../errors";

export interface Ctx {
  db: Db;
  actor: Actor | null;
}

export function parse<S extends z.ZodType>(schema: S, input: unknown): z.infer<S> {
  const r = schema.safeParse(input);
  if (!r.success) throw validationError(r.error);
  return r.data;
}

export function requireActor(ctx: Ctx): Actor {
  if (!ctx.actor) throw new AppError("UNAUTHENTICATED");
  return ctx.actor;
}
