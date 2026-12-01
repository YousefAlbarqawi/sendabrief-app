"use server";

import { createClient } from "@/lib/supabase/server";
import { getAuthedUser } from "@/lib/require-auth";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getAdminClient } from "@/lib/supabase/admin";
import { getPlanLimits } from "@/lib/plan-gates";
import type { SopGrantRole } from "@/types/supabase";

export interface GrantSopAccessBulkResult {
  granted?: number;
  error?: string;
}

/**
 * Grants one member access to several SOPs at once. Sibling of
 * grantSopAccess, for the "the SOP you just granted links to these, grant
 * them too" flow, where doing it one call at a time would leave the person
 * half-granted if one failed.
 *
 * Defaults to read_only: the linked procedures are context for the one they
 * were actually given, and nobody asked for them to be editable.
 */
export async function grantSopAccessBulk(
  sopIds: string[],
  userId: string,
  role: SopGrantRole = "read_only"
): Promise<GrantSopAccessBulkResult> {
  if (sopIds.length === 0) return { granted: 0 };

  const supabase = await createClient();

  const user = await getAuthedUser();
  if (!user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx?.isOwnerOrAdmin) {
    return { error: "Only the workspace owner or a manager can grant SOP access." };
  }

  if (userId === user.id) {
    return { error: "You already have access to every SOP in this workspace." };
  }

  const admin = getAdminClient();

  const { data: workspaceRow } = await admin
    .from("workspaces")
    .select("plan")
    .eq("id", workspaceId)
    .single();
  if (!getPlanLimits(workspaceRow?.plan ?? "free").sopGrants) {
    return { error: "Per-SOP access grants are available on the Sendabrief Pro plan." };
  }

  const [{ data: sops }, { data: member }] = await Promise.all([
    admin.from("sops").select("id").eq("workspace_id", workspaceId).in("id", sopIds),
    admin
      .from("workspace_members")
      .select("user_id")
      .eq("workspace_id", workspaceId)
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  if (!member) return { error: "That person isn't a member of this workspace." };

  const validIds = (sops ?? []).map((row) => row.id);
  if (validIds.length === 0) return { granted: 0 };

  const { error } = await admin.from("sop_grants").upsert(
    validIds.map((sopId) => ({ sop_id: sopId, user_id: userId, role, granted_by: user.id })),
    { onConflict: "sop_id,user_id" }
  );

  if (error) {
    console.error("[grant-sop-access-bulk]", error);
    return { error: "Failed to grant access to the linked SOPs." };
  }

  return { granted: validIds.length };
}
