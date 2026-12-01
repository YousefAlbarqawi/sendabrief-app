"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getAdminClient } from "@/lib/supabase/admin";
import { getPlanLimits } from "@/lib/plan-gates";

export interface SetSopRequireReviewResult {
  requireReview?: boolean;
  error?: string;
}

/**
 * Toggles whether every edit to this SOP must go through review — including
 * edits from people who'd otherwise bypass review entirely (Owner/Manager,
 * or a team Manager for this SOP). Existing role-based bypass stays the
 * default everywhere else; this is an opt-in, per-SOP override for
 * particularly sensitive procedures.
 */
export async function setSopRequireReview(
  sopId: string,
  requireReview: boolean
): Promise<SetSopRequireReviewResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx?.isOwnerOrAdmin) {
    return { error: "Only the workspace owner or a manager can change this setting." };
  }

  const admin = getAdminClient();

  const { data: workspaceRow } = await admin
    .from("workspaces")
    .select("plan")
    .eq("id", workspaceId)
    .single();
  // Gated on draftApproval, not reviewCycles. This flag forces edits through
  // the approval queue, which is the draft-approval feature and still Pro;
  // review cycles are a different mechanic (periodic re-verification) and
  // moved to Free on 2026-08-15. The two were previously sharing a gate, so
  // ungating review cycles would otherwise have handed Free the approval
  // workflow by accident.
  if (!getPlanLimits(workspaceRow?.plan ?? "free").draftApproval) {
    return { error: "Requiring review before edits go live is available on the Sendabrief Pro plan." };
  }

  const { data: sop } = await admin
    .from("sops")
    .select("id, workspace_id")
    .eq("id", sopId)
    .maybeSingle();
  if (!sop || sop.workspace_id !== workspaceId) return { error: "SOP not found." };

  const { error } = await admin
    .from("sops")
    .update({ require_review: requireReview })
    .eq("id", sopId);

  if (error) return { error: "Failed to update review setting." };
  return { requireReview };
}
