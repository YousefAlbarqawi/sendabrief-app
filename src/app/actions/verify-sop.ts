"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { computeReviewDueAt } from "@/lib/review-cadence";

export interface VerifySopResult {
  verifiedAt?: string;
  error?: string;
}

export async function verifySop(sopId: string): Promise<VerifySopResult> {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "You must be signed in to do that." };
  }

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) {
    return { error: "Could not determine workspace." };
  }

  // Deliberately not plan-gated: "mark as current" is a Free-tier action.
  // What is Pro is the *scheduled* review cycle around it - setting a cadence
  // (setReviewCycle), the due-for-review queue (getDueForReview), and the
  // verifier reminders (notifyReviewVerifiers) - all of which are gated in
  // their own actions. review_due_at only becomes meaningful once a cadence
  // is set, which a Free workspace cannot do.
  const { data: sop } = await supabase
    .from("sops")
    .select("review_cadence, assigned_verifier_id")
    .eq("id", sopId)
    .eq("workspace_id", workspaceId as string)
    .maybeSingle();
  if (!sop) return { error: "SOP not found." };

  // A SOP with an assigned verifier restricts verification to that person
  // (or an account-wide admin) - matches Guru's "verification requires
  // elevated access" mechanic. SOPs with no assigned verifier keep the
  // existing permissive behavior so this doesn't regress unconfigured SOPs.
  if (sop.assigned_verifier_id) {
    const ctx = await getMemberContext(workspaceId, user.id);
    const isAssignedVerifier = sop.assigned_verifier_id === user.id;
    if (!isAssignedVerifier && !ctx?.isOwnerOrAdmin) {
      return { error: "Only the assigned verifier or an admin can mark this SOP as current." };
    }
  }

  const now = new Date().toISOString();
  const reviewDueAt = computeReviewDueAt(now, sop.review_cadence);

  const { error: updateError } = await supabase
    .from("sops")
    .update({ verified_at: now, review_due_at: reviewDueAt })
    .eq("id", sopId)
    .eq("workspace_id", workspaceId as string);

  if (updateError) {
    return { error: "Failed to mark SOP as current. Please try again." };
  }

  return { verifiedAt: now };
}
