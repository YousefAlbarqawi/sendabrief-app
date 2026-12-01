"use server";

import { createClient } from "@/lib/supabase/server";
import type { SopDraft } from "@/features/sop-generator/types";

export interface UpdateSopResult {
  error?: string;
}

export async function updateSop(
  id: string,
  draft: SopDraft
): Promise<UpdateSopResult> {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "You must be signed in to update a SOP." };
  }

  const { data: workspaceId, error: rpcError } = await supabase.rpc(
    "my_workspace_id"
  );

  if (rpcError || !workspaceId) {
    return { error: "Could not determine your workspace." };
  }

  const { error: updateError } = await supabase
    .from("sops")
    .update({
      title: draft.title,
      trigger: draft.trigger,
      steps: draft.steps,
      roles: draft.roles,
      notes: draft.notes,
      definitions: draft.definitions,
      input_type: draft.inputType,
      unattached_media: draft.unattachedMedia ?? [],
    })
    .eq("id", id)
    .eq("workspace_id", workspaceId as string);

  if (updateError) {
    return { error: "Failed to update SOP. Please try again." };
  }

  return {};
}
