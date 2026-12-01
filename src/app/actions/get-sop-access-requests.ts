"use server";

import { createClient } from "@/lib/supabase/server";
import { getAuthedUser } from "@/lib/require-auth";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getAdminClient } from "@/lib/supabase/admin";
import { displayName } from "@/lib/display-name";

export interface SopAccessRequestRow {
  id: string;
  sopId: string;
  sopTitle: string;
  requesterId: string;
  requesterName: string;
  createdAt: string;
}

export interface GetSopAccessRequestsResult {
  requests?: SopAccessRequestRow[];
  error?: string;
}

/**
 * Pending "request access" rows for the workspace, for the owner/manager who
 * has to decide on them. Optionally narrowed to one SOP, which is how the SOP
 * detail page shows only the requests that concern the page you are on.
 */
export async function getSopAccessRequests(
  sopId?: string
): Promise<GetSopAccessRequestsResult> {
  const supabase = await createClient();

  const user = await getAuthedUser();
  if (!user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx?.isOwnerOrAdmin) {
    return { error: "Only the workspace owner or a manager can see access requests." };
  }

  const admin = getAdminClient();
  let query = admin
    .from("sop_access_requests")
    .select("id, sop_id, user_id, created_at")
    .eq("workspace_id", workspaceId)
    .eq("status", "pending")
    .order("created_at", { ascending: true });
  if (sopId) query = query.eq("sop_id", sopId);

  const { data: rows } = await query;
  if (!rows || rows.length === 0) return { requests: [] };

  const [{ data: sops }, { data: authUsers }] = await Promise.all([
    admin
      .from("sops")
      .select("id, title")
      .in("id", Array.from(new Set(rows.map((row) => row.sop_id)))),
    admin.auth.admin.listUsers({ perPage: 1000 }),
  ]);

  const titleById = new Map((sops ?? []).map((row) => [row.id, row.title]));
  const userById = new Map((authUsers?.users ?? []).map((u) => [u.id, u]));

  return {
    requests: rows.map((row) => {
      const requester = userById.get(row.user_id);
      return {
        id: row.id,
        sopId: row.sop_id,
        sopTitle: titleById.get(row.sop_id) ?? "Untitled SOP",
        requesterId: row.user_id,
        requesterName: displayName(
          (requester?.user_metadata?.full_name as string | undefined) ?? null,
          requester?.email
        ),
        createdAt: row.created_at,
      };
    }),
  };
}
