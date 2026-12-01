"use server";

import { createClient } from "@/lib/supabase/server";
import { getAuthedUser } from "@/lib/require-auth";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext, getVisibleSopIds } from "@/lib/get-member-context";
import { getAdminClient } from "@/lib/supabase/admin";
import { getPlanLimits } from "@/lib/plan-gates";

export interface LinkableSop {
  id: string;
  title: string;
  updatedAt: string;
}

export interface SearchLinkableSopsResult {
  sops?: LinkableSop[];
  error?: string;
}

const RESULT_LIMIT = 12;

/**
 * SOPs the current user may link to from the SOP they are editing.
 *
 * Deliberately not a client-side filter over an already-loaded library list:
 * a team-scoped member must not be offered a SOP they cannot open, and the
 * authoritative visibility rule lives on the server (getVisibleSopIds).
 * Excludes the SOP being edited so a SOP can never link to itself.
 */
export async function searchLinkableSops(
  query: string,
  excludeSopId: string | null
): Promise<SearchLinkableSopsResult> {
  const supabase = await createClient();

  const user = await getAuthedUser();
  if (!user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const { data: workspaceRow } = await getAdminClient()
    .from("workspaces")
    .select("plan")
    .eq("id", workspaceId)
    .single();
  if (!getPlanLimits(workspaceRow?.plan ?? "free").sopLinks) {
    return { error: "Linking SOPs is available on the Sendabrief Pro plan." };
  }

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx) return { error: "Could not determine workspace." };

  const visibleSopIds = await getVisibleSopIds(ctx);
  if (visibleSopIds !== null && visibleSopIds.length === 0) return { sops: [] };

  let request = supabase
    .from("sops")
    .select("id, title, updated_at")
    .eq("workspace_id", workspaceId)
    .order("updated_at", { ascending: false })
    .limit(RESULT_LIMIT);

  const trimmed = query.trim();
  if (trimmed) {
    // Escape the LIKE wildcards a user can type, otherwise "%" matches
    // everything and reads as the search being broken.
    request = request.ilike("title", `%${trimmed.replace(/[%_]/g, "\\$&")}%`);
  }
  if (visibleSopIds !== null) request = request.in("id", visibleSopIds);
  if (excludeSopId) request = request.neq("id", excludeSopId);

  const { data, error } = await request;
  if (error) return { error: "Could not load SOPs." };

  return {
    sops: (data ?? []).map((row) => ({
      id: row.id,
      title: row.title,
      updatedAt: row.updated_at,
    })),
  };
}
