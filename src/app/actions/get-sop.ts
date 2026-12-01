"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext, getVisibleSopIds } from "@/lib/get-member-context";
import type { Database } from "@/types/supabase";

export type SopRow = Database["public"]["Tables"]["sops"]["Row"];

export interface GetSopResult {
  sop?: SopRow;
  error?: string;
}

export async function getSop(id: string): Promise<GetSopResult> {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "Not authenticated." };
  }

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) {
    return { error: "Could not determine workspace." };
  }

  const memberCtx = await getMemberContext(workspaceId, user.id);
  if (!memberCtx) {
    return { error: "Could not determine workspace." };
  }
  const visibleSopIds = await getVisibleSopIds(memberCtx);
  if (visibleSopIds !== null && !visibleSopIds.includes(id)) {
    return { error: "SOP not found." };
  }

  const { data, error: fetchError } = await supabase
    .from("sops")
    .select("*")
    .eq("id", id)
    .eq("workspace_id", workspaceId)
    .single();

  if (fetchError || !data) {
    return { error: "SOP not found." };
  }

  return { sop: data };
}
