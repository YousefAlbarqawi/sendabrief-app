"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getAdminClient } from "@/lib/supabase/admin";
import { canApproveSop } from "@/lib/sop-permissions";
import { getPlanLimits } from "@/lib/plan-gates";
import type { SopDefinition, SopGrantRole, SopStep } from "@/types/supabase";

export interface ApproveSopTranslationEdits {
  title: string;
  trigger: string | null;
  steps: SopStep[];
  roles: string[];
  notes: string | null;
  definitions: SopDefinition[];
}

export interface ApproveSopTranslationResult {
  success?: boolean;
  error?: string;
}

export async function approveSopTranslation(
  translationId: string,
  edited?: ApproveSopTranslationEdits
): Promise<ApproveSopTranslationResult> {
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

  // Publishing a translation is the same Pro feature translateSop gates.
  // deleteSopTranslation stays ungated so a downgraded workspace can still
  // take its old translations down.
  const { data: workspaceRow } = await supabase
    .from("workspaces")
    .select("plan")
    .eq("id", workspaceId)
    .maybeSingle();
  if (!getPlanLimits(workspaceRow?.plan ?? "free").translations) {
    return { error: "SOP translation is available on the Sendabrief Pro plan." };
  }

  const { data: translation, error: fetchError } = await supabase
    .from("sop_translations")
    .select("*")
    .eq("id", translationId)
    .eq("workspace_id", workspaceId)
    .single();

  if (fetchError || !translation) return { error: "Translation not found." };

  const [{ data: sopTeams }, { data: grantRow }] = await Promise.all([
    supabase.from("team_sops").select("team_id").eq("sop_id", translation.sop_id),
    supabase.from("sop_grants").select("role").eq("sop_id", translation.sop_id).eq("user_id", user.id).maybeSingle(),
  ]);
  const sopTeamIds = (sopTeams ?? []).map((row) => row.team_id);
  const grantRole = (grantRow?.role ?? null) as SopGrantRole | null;

  if (!canApproveSop(ctx, sopTeamIds, grantRole)) {
    return { error: "You don't have permission to approve this translation." };
  }

  const content = edited ?? {
    title: translation.title,
    trigger: translation.trigger,
    steps: translation.steps,
    roles: translation.roles,
    notes: translation.notes,
    definitions: translation.definitions,
  };

  // sop_translations has no authenticated-write RLS policy by design (only
  // the service-role client can mutate it) — mirrors sop_drafts' approval
  // path, see approve-sop-draft.ts.
  const { error: updateError } = await getAdminClient()
    .from("sop_translations")
    .update({
      title: content.title,
      trigger: content.trigger,
      steps: content.steps,
      roles: content.roles,
      notes: content.notes,
      definitions: content.definitions,
      status: "published",
      reviewed_by: user.id,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", translationId);

  if (updateError) return { error: "Failed to publish translation." };

  return { success: true };
}
