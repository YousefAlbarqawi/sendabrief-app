"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getAdminClient } from "@/lib/supabase/admin";
import { canApproveSop } from "@/lib/sop-permissions";
import type { SopDraft } from "@/features/sop-generator/types";
import type { SopGrantRole } from "@/types/supabase";
import { userLabel } from "@/lib/display-name";

export interface SopDraftDetail {
  id: string;
  /** True when this draft creates a brand-new SOP rather than editing one. */
  isNewSop: boolean;
  /** Display label for the submitter: their name, or their email prefix. */
  submittedByLabel: string;
  submittedAt: string;
  /** True when the current viewer is also the person who submitted this draft — they can't approve their own submission (see approve-sop-draft.ts). */
  isSubmitter: boolean;
  proposed: SopDraft;
  /** The live SOP's current content, for diffing. Null for a new-SOP draft. */
  live: SopDraft | null;
}

export interface GetSopDraftResult {
  draft?: SopDraftDetail;
  error?: string;
}

/** Full draft content (+ the live SOP it would replace, if any) for the review page. */
export async function getSopDraft(draftId: string): Promise<GetSopDraftResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return { error: "You must be signed in." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx) return { error: "Could not determine workspace." };

  const admin = getAdminClient();

  const { data: draftRow, error: draftError } = await admin
    .from("sop_drafts")
    .select("*")
    .eq("id", draftId)
    .eq("workspace_id", workspaceId)
    .single();

  if (draftError || !draftRow) return { error: "Draft not found." };

  const sopTeamIds: string[] = [];
  let grantRole: SopGrantRole | null = null;
  if (draftRow.sop_id !== null) {
    const [{ data: sopTeams }, { data: grantRow }] = await Promise.all([
      admin.from("team_sops").select("team_id").eq("sop_id", draftRow.sop_id),
      admin.from("sop_grants").select("role").eq("sop_id", draftRow.sop_id).eq("user_id", user.id).maybeSingle(),
    ]);
    sopTeamIds.push(...(sopTeams ?? []).map((row) => row.team_id));
    grantRole = grantRow?.role ?? null;
  }

  if (!canApproveSop(ctx, sopTeamIds, grantRole)) {
    return { error: "You don't have permission to review this draft." };
  }

  const proposed: SopDraft = {
    title: draftRow.title,
    trigger: draftRow.trigger,
    steps: draftRow.steps,
    roles: draftRow.roles,
    notes: draftRow.notes,
    definitions: draftRow.definitions,
    inputType: draftRow.input_type,
    rawContent: "",
    unattachedMedia: draftRow.unattached_media,
  };

  let live: SopDraft | null = null;
  if (draftRow.sop_id !== null) {
    const { data: sopRow } = await admin
      .from("sops")
      .select("*")
      .eq("id", draftRow.sop_id)
      .maybeSingle();
    if (sopRow) {
      live = {
        title: sopRow.title,
        trigger: sopRow.trigger,
        steps: sopRow.steps,
        roles: sopRow.roles,
        notes: sopRow.notes,
        definitions: sopRow.definitions,
        inputType: sopRow.input_type,
        rawContent: "",
        unattachedMedia: sopRow.unattached_media,
      };
    }
  }

  const { data: { user: submitter } } = draftRow.submitted_by
    ? await admin.auth.admin.getUserById(draftRow.submitted_by)
    : { data: { user: null } };

  return {
    draft: {
      id: draftRow.id,
      isNewSop: draftRow.sop_id === null,
      submittedByLabel: userLabel(submitter),
      submittedAt: draftRow.submitted_at,
      isSubmitter: draftRow.submitted_by === user.id,
      proposed,
      live,
    },
  };
}
