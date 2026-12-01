"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getAdminClient } from "@/lib/supabase/admin";
import { getMemberContext } from "@/lib/get-member-context";
import { getPlanLimits } from "@/lib/plan-gates";

export interface UpdateGuestAccessExpiryResult {
  success?: boolean;
  error?: string;
}

export async function updateGuestAccessExpiry(
  guestId: string,
  accessExpiresAt: string
): Promise<UpdateGuestAccessExpiryResult> {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx?.isOwnerOrAdmin) {
    return { error: "Only the workspace owner or a Manager can change guest access." };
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

  const { error } = await admin
    .from("guest_members")
    .update({ access_expires_at: accessExpiresAt })
    .eq("id", guestId);

  if (error) return { error: "Failed to update guest access." };

  return { success: true };
}
