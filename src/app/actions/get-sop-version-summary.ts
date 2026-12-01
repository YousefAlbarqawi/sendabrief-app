"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";

export interface SopVersionStub {
  id: string;
  versionNumber: number;
  createdAt: string;
}

export interface GetSopVersionSummaryResult {
  versions?: SopVersionStub[];
  error?: string;
}

/**
 * Metadata for a SOP's saved versions: how many there are and when each was
 * taken. No titles, no steps, no content of any kind.
 *
 * Deliberately not plan-gated, unlike getSopVersions. Snapshots are written on
 * every edit regardless of plan (see applySopUpdate), so a Free workspace
 * silently accumulates history it cannot open. This action is what lets the
 * version panel tell a Free user that history exists and is waiting for them,
 * rather than showing a bare upgrade card for a feature they have no evidence
 * they would use. Restoring, reading, and diffing all stay Pro-gated in
 * getSopVersions and restoreSopVersion.
 *
 * Keep this returning identifiers and timestamps only. Adding any content
 * field here would hand Free users the paid feature through the back door.
 */
export async function getSopVersionSummary(
  sopId: string
): Promise<GetSopVersionSummaryResult> {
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

  const { data, error: fetchError } = await supabase
    .from("sop_versions")
    .select("id, version_number, created_at")
    .eq("sop_id", sopId)
    .eq("workspace_id", workspaceId as string)
    .order("version_number", { ascending: false });

  if (fetchError) {
    return { error: "Failed to load version history." };
  }

  return {
    versions: (data ?? []).map((row) => ({
      id: row.id,
      versionNumber: row.version_number,
      createdAt: row.created_at,
    })),
  };
}
