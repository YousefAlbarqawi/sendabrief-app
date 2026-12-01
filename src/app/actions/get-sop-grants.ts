"use server";

import { createClient } from "@/lib/supabase/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getPlanLimits } from "@/lib/plan-gates";
import type { SopGrantRole } from "@/types/supabase";

export interface SopGrantRow {
  userId: string;
  role: SopGrantRole;
  addedAt: string;
}

export interface GetSopGrantsResult {
  grants?: SopGrantRow[];
  error?: string;
}

export async function getSopGrants(sopId: string): Promise<GetSopGrantsResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Workspace not found." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx?.isOwnerOrAdmin) {
    return { error: "Only the workspace owner or a manager can view individual access." };
  }

  const admin = getAdminClient();
  const { data: workspaceRow } = await admin
    .from("workspaces")
    .select("plan")
    .eq("id", workspaceId)
    .single();
  if (!getPlanLimits(workspaceRow?.plan ?? "free").sopGrants) {
    return { error: "Per-SOP access grants are available on the Sendabrief Pro plan." };
  }

  const { data: sop } = await admin
    .from("sops")
    .select("id, workspace_id")
    .eq("id", sopId)
    .maybeSingle();

  if (!sop || sop.workspace_id !== workspaceId) {
    return { error: "SOP not found." };
  }

  const { data, error } = await admin
    .from("sop_grants")
    .select("user_id, role, added_at")
    .eq("sop_id", sopId)
    .order("added_at", { ascending: true });

  if (error) {
    console.error("[get-sop-grants]", error);
    return { error: "Failed to load access list." };
  }

  return {
    grants: (data ?? []).map((row) => ({
      userId: row.user_id,
      role: row.role,
      addedAt: row.added_at,
    })),
  };
}
