"use server";

import { createClient } from "@/lib/supabase/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getPlanLimits } from "@/lib/plan-gates";
import type { Database } from "@/types/supabase";

export type SopVersionRow =
  Database["public"]["Tables"]["sop_versions"]["Row"];

export interface GetSopVersionsResult {
  versions?: SopVersionRow[];
  error?: string;
}

export async function getSopVersions(
  sopId: string
): Promise<GetSopVersionsResult> {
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

  const admin = getAdminClient();
  const { data: workspaceRow } = await admin
    .from("workspaces")
    .select("plan")
    .eq("id", workspaceId)
    .single();
  if (!getPlanLimits(workspaceRow?.plan ?? "free").versionHistory) {
    return { error: "Version history is available on the Sendabrief Pro plan." };
  }

  const { data, error: fetchError } = await supabase
    .from("sop_versions")
    .select("*")
    .eq("sop_id", sopId)
    .eq("workspace_id", workspaceId as string)
    .order("version_number", { ascending: false });

  if (fetchError) {
    return { error: "Failed to load version history." };
  }

  return { versions: data ?? [] };
}
