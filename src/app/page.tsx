import { redirect } from "next/navigation";
import { getCurrentActor } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { listWorkspacesForUser } from "@/server/repos/workspaces";
import WorkspaceSelectorClient from "./workspace-selector-client";

export default async function HomePage() {
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }

  const db = await getDb();
  const workspaces = await listWorkspacesForUser(db, actor.userId);

  if (workspaces.length > 0) {
    redirect(`/workspaces/${workspaces[0]!.id}`);
  }

  return <WorkspaceSelectorClient userEmail={actor.email} />;
}
