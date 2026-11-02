import { redirect } from "next/navigation";
import { getCurrentActor } from "@/server/auth/current";
import { getDb } from "@/server/db/client";
import { listWorkspacesForUser } from "@/server/repos/workspaces";
import * as workspaceService from "@/server/services/workspaces";
import WorkbenchClient from "./workbench-client";

export default async function WorkspacePage(props: { params: Promise<{ wsId: string }> }) {
  const { wsId } = await props.params;
  const actor = await getCurrentActor();
  if (!actor) {
    redirect("/login");
  }

  const db = await getDb();
  let initialTree;
  try {
    initialTree = await workspaceService.getWorkspace({ db, actor }, wsId);
  } catch {
    redirect("/");
  }

  const allWorkspaces = await listWorkspacesForUser(db, actor.userId);

  return (
    <WorkbenchClient
      userEmail={actor.email}
      allWorkspaces={allWorkspaces}
      initialTree={initialTree}
    />
  );
}
