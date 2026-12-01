"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getAdminClient } from "@/lib/supabase/admin";
import { applySopCreate } from "@/lib/apply-sop-update";
import { getPlanLimits } from "@/lib/plan-gates";
import { computeReviewDueAt } from "@/lib/review-cadence";
import type { PlanTier, ReviewCadence } from "@/types/supabase";
import type { SopDraft } from "@/features/sop-generator/types";
import { stripJsonbUnsafe } from "@/lib/jsonb-safe";

export interface SaveSopResult {
  id?: string;
  /** Set instead of `id` when the caller (an Editor) can't approve their own
   *  new-SOP creation — the draft is pending review instead of live. */
  draftId?: string;
  /**
   * True when this is the workspace's first ever SOP.
   *
   * Resolved here rather than in each of the five input pages so activation
   * is measured identically whichever way the SOP was made, and so the
   * first-run experience cannot be reached twice. Read from
   * `total_sops_created`, which is a lifetime counter that never decrements,
   * so deleting the first SOP and making another does not re-trigger it.
   */
  isFirstSop?: boolean;
  error?: string;
}

/** The review schedule chosen in the creation flow. Null means none was set. */
export interface SaveSopReview {
  readonly cadence: ReviewCadence;
  readonly verifierId: string | null;
}

export async function saveSop(
  draft: SopDraft,
  review: SaveSopReview | null = null
): Promise<SaveSopResult> {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "You must be signed in to save a SOP." };
  }

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);

  if (!workspaceId) {
    return { error: "Could not determine your workspace. Please try again." };
  }

  // Only Owner/Manager/Editor can create new SOPs - see SopCreationGate for
  // the same check at the route level. Enforced here too since server
  // actions are reachable directly, not just through the gated routes.
  const creatorCtx = await getMemberContext(workspaceId, user.id);
  if (!creatorCtx?.isAccountWideViewer) {
    return { error: "Only the workspace owner, a Manager, or an Editor can create new SOPs." };
  }

  // The "sops" RLS insert policy checks workspace_id against my_workspace_id()
  // (the user's first-joined workspace), which can differ from their active
  // workspace after a workspace switch - same gap documented in
  // supabase/migrations/024_procedure_teams.sql. Insert via the admin client
  // so saving into the active (possibly switched-to) workspace isn't blocked.
  const admin = getAdminClient();

  // Read before the insert, since applySopCreate increments the counter.
  const { data: countRow } = await admin
    .from("workspaces")
    .select("total_sops_created, plan")
    .eq("id", workspaceId)
    .maybeSingle();
  const totalCreated = countRow?.total_sops_created ?? 0;
  const isFirstSop = totalCreated === 0;

  // Lifetime SOP cap. Enforced here as well as in SopCreationGate, since this
  // action is reachable directly - hiding the create button is not a gate.
  // Counted from total_sops_created (never decrements), so deleting old SOPs
  // does not buy back headroom.
  const limits = getPlanLimits((countRow?.plan ?? "free") as PlanTier);
  if (limits.maxSops !== "unlimited" && totalCreated >= limits.maxSops) {
    return {
      error: `Your plan includes up to ${limits.maxSops} SOPs. Upgrade to Sendabrief Pro to create more.`,
    };
  }

  // Owner/Manager can already approve, so their new SOP goes live instantly.
  // An Editor can create but not approve, so their SOP is held as a
  // "new SOP" draft (sop_drafts row with a null sop_id) for an
  // Owner/Manager to review - see approve-sop-draft.ts.
  if (!creatorCtx.isOwnerOrAdmin) {
    // Holding the SOP for review is the draft approval workflow, which is a
    // Pro feature. A workspace only reaches this branch with a second member,
    // which the Free seat limit already rules out - except after a downgrade,
    // where the existing members stay.
    if (!limits.draftApproval) {
      return {
        error: "Draft approval is available on the Sendabrief Pro plan.",
      };
    }

    const { data: inserted, error: insertError } = await admin
      .from("sop_drafts")
      // Sanitised like every other draft write. See src/lib/jsonb-safe.ts.
      .insert(
        stripJsonbUnsafe({
          sop_id: null,
          workspace_id: workspaceId,
          title: draft.title,
          trigger: draft.trigger,
          steps: draft.steps,
          roles: draft.roles,
          notes: draft.notes,
          definitions: draft.definitions,
          input_type: draft.inputType,
          unattached_media: draft.unattachedMedia ?? [],
          submitted_by: user.id,
        })
      )
      .select("id")
      .single();

    if (insertError || !inserted) return { error: "Failed to submit SOP for review." };
    // Not activation: nothing is live in the library yet, it is queued for
    // someone else to approve. Reporting this as a first SOP would count a
    // pending review as delivered value.
    return { draftId: inserted.id };
  }

  const result = await applySopCreate(admin, workspaceId, draft);
  if (result.error || !result.id) return { error: result.error };
  const newSopId = result.id;

  // Review schedule chosen at creation. Applied here rather than through
  // setReviewCycle because that action is owner/admin-only, while any Editor
  // can create a SOP and should be able to put it on a schedule; the plan gate
  // and the membership check below are the parts that actually matter and are
  // repeated verbatim.
  //
  // Failures are deliberately not surfaced. The SOP itself is saved by this
  // point, and refusing to return its id because a cadence could not be
  // written would lose the user's work over a secondary setting.
  if (review && review.cadence !== "none" && limits.reviewCycles) {
    let verifierId: string | null = review.verifierId ?? user.id;

    if (verifierId) {
      const { data: member } = await admin
        .from("workspace_members")
        .select("user_id")
        .eq("workspace_id", workspaceId)
        .eq("user_id", verifierId)
        .maybeSingle();
      // A verifier who is not in this workspace is dropped rather than
      // rejected: the schedule is still worth having, it just has nobody
      // attached, which is the same state as leaving the picker empty.
      if (!member) verifierId = verifierId === user.id ? user.id : null;
    }

    await admin
      .from("sops")
      .update({
        review_cadence: review.cadence,
        assigned_verifier_id: verifierId,
        // Counted from now, not from a verified_at that a brand new SOP does
        // not have yet.
        review_due_at: computeReviewDueAt(new Date().toISOString(), review.cadence),
      })
      .eq("id", newSopId)
      .eq("workspace_id", workspaceId);
  }

  // Team-scoped creators (invited to a specific team, not owner/admin) need
  // their own new SOP linked to their team's team_sops, otherwise it would
  // immediately disappear from their own scoped view.
  if (creatorCtx.isTeamScoped && creatorCtx.teamIds.length > 0) {
    await admin
      .from("team_sops")
      .insert(creatorCtx.teamIds.map((teamId) => ({ team_id: teamId, sop_id: newSopId })));
  }

  return { id: newSopId, isFirstSop };
}
