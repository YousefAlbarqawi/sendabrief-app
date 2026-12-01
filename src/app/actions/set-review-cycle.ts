"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getAdminClient } from "@/lib/supabase/admin";
import { computeReviewDueAt } from "@/lib/review-cadence";
import type { ReviewCadence } from "@/types/supabase";

export interface SetReviewCycleResult {
  reviewDueAt?: string | null;
  error?: string;
}

/** Sets a SOP's review cadence and assigned verifier - who is responsible for
 *  periodically re-confirming the content is still accurate, independent of
 *  whether anyone has edited or read it (Guru's "verification" mechanic). */
export async function setReviewCycle(
  sopId: string,
  cadence: ReviewCadence,
  verifierId: string | null
): Promise<SetReviewCycleResult> {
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
    return { error: "Only the workspace owner or an admin can set a review cycle." };
  }

  const admin = getAdminClient();

  // No plan check: review cycles are available on Free as well as Pro. See the
  // comment on `free.reviewCycles` in plan-gates.ts for why.

  const { data: sop } = await admin
    .from("sops")
    .select("id, workspace_id, verified_at")
    .eq("id", sopId)
    .maybeSingle();
  if (!sop || sop.workspace_id !== workspaceId) return { error: "SOP not found." };

  if (verifierId) {
    const { data: member } = await admin
      .from("workspace_members")
      .select("user_id")
      .eq("workspace_id", workspaceId)
      .eq("user_id", verifierId)
      .maybeSingle();
    if (!member) return { error: "Assigned verifier must be a member of this workspace." };
  }

  const reviewDueAt = computeReviewDueAt(sop.verified_at, cadence);

  const { error } = await admin
    .from("sops")
    .update({
      review_cadence: cadence,
      assigned_verifier_id: verifierId,
      review_due_at: reviewDueAt,
    })
    .eq("id", sopId);

  if (error) return { error: "Failed to update review cycle." };
  return { reviewDueAt };
}
