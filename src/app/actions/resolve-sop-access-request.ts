"use server";

import { createClient } from "@/lib/supabase/server";
import { getAuthedUser } from "@/lib/require-auth";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getAdminClient } from "@/lib/supabase/admin";
import { getPlanLimits } from "@/lib/plan-gates";

export interface ResolveSopAccessRequestResult {
  success?: true;
  error?: string;
}

/**
 * Approves or denies one access request. Owner/manager only, matching who can
 * grant per-SOP access in the first place (grant-sop-access.ts).
 *
 * Approving writes the sop_grants row itself rather than calling that action:
 * the grant here is always read_only, and it goes to the person named on the
 * request rather than to whoever the caller picks. Someone who asked to read
 * a linked procedure did not ask to edit it.
 */
export async function resolveSopAccessRequest(
  requestId: string,
  decision: "approved" | "denied"
): Promise<ResolveSopAccessRequestResult> {
  const supabase = await createClient();

  const user = await getAuthedUser();
  if (!user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx?.isOwnerOrAdmin) {
    return { error: "Only the workspace owner or a manager can decide access requests." };
  }

  const admin = getAdminClient();
  const { data: request } = await admin
    .from("sop_access_requests")
    .select("id, sop_id, user_id, workspace_id, status")
    .eq("id", requestId)
    .maybeSingle();

  if (!request || request.workspace_id !== workspaceId) {
    return { error: "Request not found." };
  }
  if (request.status !== "pending") {
    return { error: "That request has already been decided." };
  }

  if (decision === "approved") {
    const { data: workspaceRow } = await admin
      .from("workspaces")
      .select("plan")
      .eq("id", workspaceId)
      .single();
    if (!getPlanLimits(workspaceRow?.plan ?? "free").sopGrants) {
      return { error: "Per-SOP access grants are available on the Sendabrief Pro plan." };
    }

    const { error: grantError } = await admin.from("sop_grants").upsert(
      { sop_id: request.sop_id, user_id: request.user_id, role: "read_only", granted_by: user.id },
      { onConflict: "sop_id,user_id" }
    );
    if (grantError) {
      console.error("[resolve-sop-access-request] grant", grantError);
      return { error: "Could not grant access. Please try again." };
    }
  }

  const { error: updateError } = await admin
    .from("sop_access_requests")
    .update({
      status: decision,
      resolved_at: new Date().toISOString(),
      resolved_by: user.id,
    })
    .eq("id", requestId);

  if (updateError) {
    console.error("[resolve-sop-access-request] update", updateError);
    return { error: "Could not update the request. Please try again." };
  }

  return { success: true };
}
