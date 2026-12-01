import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { NoWorkspaceClient } from "./NoWorkspaceClient";

export const metadata = { title: "Account Access Removed" };

export default async function NoWorkspacePage(): Promise<JSX.Element> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  // If they actually have a workspace, send them to dashboard
  const { data: workspaceId } = await supabase.rpc("my_workspace_id");
  if (workspaceId) redirect("/dashboard");

  return <NoWorkspaceClient />;
}
