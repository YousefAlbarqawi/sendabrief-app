"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { canEditSop } from "@/lib/sop-permissions";
import { getAdminClient } from "@/lib/supabase/admin";
import { getPlanLimits } from "@/lib/plan-gates";

export interface AddTagToSopResult {
  tagId?: string;
  tagName?: string;
  error?: string;
}

/** Attaches a tag to a SOP, creating the tag in the workspace if it doesn't already exist. */
export async function addTagToSop(sopId: string, rawName: string): Promise<AddTagToSopResult> {
  const name = rawName.trim();
  if (!name) return { error: "Tag name can't be empty." };
  if (name.length > 40) return { error: "Tag name is too long." };

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx) return { error: "Could not determine workspace." };

  const admin = getAdminClient();

  const { data: workspaceRow } = await admin
    .from("workspaces")
    .select("plan")
    .eq("id", workspaceId)
    .single();
  if (!getPlanLimits(workspaceRow?.plan ?? "free").tagsAndFolders) {
    return { error: "Tags are available on the Sendabrief Pro plan." };
  }

  const { data: sop } = await admin
    .from("sops")
    .select("id, workspace_id")
    .eq("id", sopId)
    .maybeSingle();
  if (!sop || sop.workspace_id !== workspaceId) return { error: "SOP not found." };

  const [{ data: sopTeams }, { data: grantRow }] = await Promise.all([
    admin.from("team_sops").select("team_id").eq("sop_id", sopId),
    admin.from("sop_grants").select("role").eq("sop_id", sopId).eq("user_id", user.id).maybeSingle(),
  ]);
  const sopTeamIds = (sopTeams ?? []).map((row) => row.team_id);
  if (!canEditSop(ctx, sopTeamIds, grantRow?.role ?? null)) {
    return { error: "You don't have permission to tag this SOP." };
  }

  // Case-insensitive match against existing tags so "Onboarding" and "onboarding" don't fork.
  const { data: existingTags } = await admin
    .from("tags")
    .select("id, name")
    .eq("workspace_id", workspaceId);
  const existing = (existingTags ?? []).find(
    (t) => t.name.toLowerCase() === name.toLowerCase()
  );

  let tagId: string;
  let tagName: string;
  if (existing) {
    tagId = existing.id;
    tagName = existing.name;
  } else {
    const { data: created, error: createError } = await admin
      .from("tags")
      .insert({ workspace_id: workspaceId, name, created_by: user.id })
      .select("id, name")
      .single();
    if (createError || !created) return { error: "Failed to create tag." };
    tagId = created.id;
    tagName = created.name;
  }

  const { error: attachError } = await admin
    .from("sop_tags")
    .insert({ sop_id: sopId, tag_id: tagId });

  if (attachError && attachError.code !== "23505") {
    return { error: "Failed to attach tag." };
  }

  return { tagId, tagName };
}
