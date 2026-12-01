"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";

export interface SopDraftStatusRow {
  id: string;
  submittedAt: string;
}

export interface GetSopDraftStatusResult {
  pendingDraft?: SopDraftStatusRow | null;
  error?: string;
}

/** The caller's own pending draft for this SOP, if any - used to show a "Submitted for review" banner. */
export async function getSopDraftStatus(sopId: string): Promise<GetSopDraftStatusResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const { data } = await supabase
    .from("sop_drafts")
    .select("id, submitted_at")
    .eq("sop_id", sopId)
    .eq("workspace_id", workspaceId)
    .eq("submitted_by", user.id)
    .eq("status", "pending")
    .order("submitted_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  return { pendingDraft: data ? { id: data.id, submittedAt: data.submitted_at } : null };
}
