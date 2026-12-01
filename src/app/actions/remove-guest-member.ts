"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getAdminClient } from "@/lib/supabase/admin";
import { getMemberContext } from "@/lib/get-member-context";
import { getPlanLimits } from "@/lib/plan-gates";

export interface RemoveGuestMemberResult {
  success?: boolean;
  error?: string;
}

/** Removing a guest revokes all their in-flight tasks too, same as SweetProcess. */
export async function removeGuestMember(guestId: string): Promise<RemoveGuestMemberResult> {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx?.isOwnerOrAdmin) {
    return { error: "Only the workspace owner or a Manager can remove guests." };
  }

  const admin = getAdminClient();

  const { data: workspaceRow } = await admin
    .from("workspaces")
    .select("plan")
    .eq("id", workspaceId)
    .single();
  if (!getPlanLimits(workspaceRow?.plan ?? "free").guestTasks) {
    return { error: "Guest task assignments are available on the Sendabrief Pro plan." };
  }

  const { data: guest } = await admin
    .from("guest_members")
    .select("workspace_id")
    .eq("id", guestId)
    .maybeSingle();
  if (!guest || guest.workspace_id !== workspaceId) return { error: "Guest not found." };

  const now = new Date().toISOString();
  await admin
    .from("guest_task_assignments")
    .update({ revoked_at: now })
    .eq("guest_member_id", guestId)
    .is("revoked_at", null);

  const { error } = await admin
    .from("guest_members")
    .update({ removed_at: now })
    .eq("id", guestId);

  if (error) return { error: "Failed to remove guest." };

  return { success: true };
}
