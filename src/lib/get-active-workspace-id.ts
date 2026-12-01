import { cookies } from "next/headers";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Returns the workspace ID the user is currently working in.
 * Checks the active_workspace_id cookie first (set when switching workspaces),
 * validates membership via admin client to bypass RLS, then falls back to
 * the my_workspace_id() RPC which returns the original workspace.
 */
export async function getActiveWorkspaceId(
  supabase: SupabaseClient,
  userId: string
): Promise<string | null> {
  const cookieStore = await cookies();
  const activeId = cookieStore.get("active_workspace_id")?.value ?? null;

  if (activeId) {
    const admin = createAdminClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );
    const { data: membership } = await admin
      .from("workspace_members")
      .select("workspace_id")
      .eq("workspace_id", activeId)
      .eq("user_id", userId)
      .single();

    if (membership) return activeId;
    // Cookie is stale - fall through to RPC
  }

  const { data: workspaceId, error } = await supabase.rpc("my_workspace_id");
  if (error || !workspaceId) return null;
  return workspaceId as string;
}
