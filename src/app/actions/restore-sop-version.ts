"use server";

import { createClient } from "@/lib/supabase/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { canApproveSop } from "@/lib/sop-permissions";
import { dispatchWebhookEvent } from "@/lib/webhooks";
import { getPlanLimits } from "@/lib/plan-gates";
import type { Database } from "@/types/supabase";
import type { SopDraft } from "@/features/sop-generator/types";

type SopVersionInsert =
  Database["public"]["Tables"]["sop_versions"]["Insert"];

export interface RestoreSopVersionResult {
  /** The restored draft so the caller can update UI without a full page reload */
  draft?: SopDraft;
  error?: string;
}

export async function restoreSopVersion(
  sopId: string,
  versionId: string
): Promise<RestoreSopVersionResult> {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "You must be signed in." };
  }

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);

  if (!workspaceId) {
    return { error: "Could not determine workspace." };
  }

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx) {
    return { error: "Could not determine workspace." };
  }

  const [{ data: sopTeams }, { data: grantRow }] = await Promise.all([
    supabase.from("team_sops").select("team_id").eq("sop_id", sopId),
    supabase.from("sop_grants").select("role").eq("sop_id", sopId).eq("user_id", user.id).maybeSingle(),
  ]);
  const sopTeamIds = (sopTeams ?? []).map((row) => row.team_id);

  if (!canApproveSop(ctx, sopTeamIds, grantRow?.role ?? null)) {
    return { error: "You don't have permission to restore a previous version." };
  }

  const admin = getAdminClient();
  const { data: workspaceRow } = await admin
    .from("workspaces")
    .select("plan")
    .eq("id", workspaceId)
    .single();
  if (!getPlanLimits(workspaceRow?.plan ?? "free").versionHistory) {
    return { error: "Version history is available on the Sendabrief Pro plan." };
  }

  // Fetch the target version snapshot
  const { data: version, error: versionError } = await supabase
    .from("sop_versions")
    .select("*")
    .eq("id", versionId)
    .eq("sop_id", sopId)
    .eq("workspace_id", workspaceId as string)
    .single();

  if (versionError || !version) {
    return { error: "Version not found." };
  }

  // Fetch the current live SOP to snapshot it before overwriting
  const { data: current, error: currentError } = await supabase
    .from("sops")
    .select("*")
    .eq("id", sopId)
    .eq("workspace_id", workspaceId as string)
    .single();

  if (currentError || !current) {
    return { error: "SOP not found." };
  }

  // Count existing versions to assign next version number
  const { count, error: countError } = await supabase
    .from("sop_versions")
    .select("id", { count: "exact", head: true })
    .eq("sop_id", sopId);

  if (countError) {
    return { error: "Could not read version history." };
  }

  const nextVersion = (count ?? 0) + 1;

  // Snapshot the current live SOP state before restoring
  const snapshot: SopVersionInsert = {
    sop_id: sopId,
    workspace_id: workspaceId as string,
    version_number: nextVersion,
    title: current.title,
    trigger: current.trigger,
    steps: current.steps,
    roles: current.roles,
    notes: current.notes,
    definitions: current.definitions,
    unattached_media: current.unattached_media,
    created_by: user.id,
  };

  const { error: snapshotError } = await supabase
    .from("sop_versions")
    .insert(snapshot);

  if (snapshotError) {
    return { error: "Failed to save current version before restoring." };
  }

  // Apply the historical version to the live SOP
  const { error: updateError } = await supabase
    .from("sops")
    .update({
      title: version.title,
      trigger: version.trigger,
      steps: version.steps,
      roles: version.roles,
      notes: version.notes,
      definitions: version.definitions,
      unattached_media: version.unattached_media,
    })
    .eq("id", sopId)
    .eq("workspace_id", workspaceId as string);

  if (updateError) {
    return { error: "Failed to restore version." };
  }

  void dispatchWebhookEvent(workspaceId as string, "sop.updated", {
    id: sopId,
    title: version.title,
    trigger: version.trigger,
    steps: version.steps,
    roles: version.roles,
    notes: version.notes,
    definitions: version.definitions,
    input_type: current.input_type,
    created_at: current.created_at,
    updated_at: new Date().toISOString(),
  });

  const draft: SopDraft = {
    title: version.title,
    trigger: version.trigger,
    steps: version.steps,
    roles: version.roles,
    notes: version.notes,
    definitions: version.definitions,
    inputType: current.input_type,
    rawContent: "",
    unattachedMedia: version.unattached_media,
  };

  return { draft };
}
