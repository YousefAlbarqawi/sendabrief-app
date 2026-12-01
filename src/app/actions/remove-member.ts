"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";

export interface RemoveMemberResult {
  success?: boolean;
  error?: string;
}

export async function removeMember(memberId: string): Promise<RemoveMemberResult> {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx?.isOwnerOrAdmin) {
    return { error: "Only the workspace owner or an admin can remove members." };
  }

  // Fetch the member to remove
  const { data: member } = await supabase
    .from("workspace_members")
    .select("user_id, role")
    .eq("id", memberId)
    .eq("workspace_id", workspaceId as string)
    .single();
  if (!member) return { error: "Member not found." };
  if (member.role === "owner") return { error: "Cannot remove the workspace owner." };

  const { error: deleteError } = await supabase
    .from("workspace_members")
    .delete()
    .eq("id", memberId)
    .eq("workspace_id", workspaceId as string);

  if (deleteError) return { error: "Failed to remove member." };
  return { success: true };
}

export async function cancelInvite(inviteId: string): Promise<RemoveMemberResult> {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx?.isOwnerOrAdmin) {
    return { error: "Only the workspace owner or an admin can cancel invitations." };
  }

  const { error: deleteError } = await supabase
    .from("invitations")
    .delete()
    .eq("id", inviteId)
    .eq("workspace_id", workspaceId as string);

  if (deleteError) return { error: "Failed to cancel invitation." };
  return { success: true };
}
