"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getAdminClient } from "@/lib/supabase/admin";
import { getPlanLimits } from "@/lib/plan-gates";
import { userLabel } from "@/lib/display-name";

export interface DueForReviewRow {
  id: string;
  title: string;
  reviewDueAt: string;
  assignedVerifierId: string | null;
  /** Display label for the verifier: their name, or their email prefix. */
  assignedVerifierLabel: string | null;
}

export interface GetDueForReviewResult {
  sops?: DueForReviewRow[];
  error?: string;
}

/** SOPs whose scheduled review is overdue - workspace-wide for an owner/admin,
 *  or just this member's own assignments otherwise. Mirrors Guru's
 *  "unverified Cards" report. Pass `onlyMine` to force "assigned to me" even
 *  for an owner/admin - being a workspace admin and being the person
 *  personally on the hook to verify a SOP are independent. */
export async function getDueForReview(opts?: { onlyMine?: boolean }): Promise<GetDueForReviewResult> {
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
  if (!getPlanLimits(workspaceRow?.plan ?? "free").reviewCycles) {
    return { sops: [] };
  }

  let query = admin
    .from("sops")
    .select("id, title, review_due_at, assigned_verifier_id")
    .eq("workspace_id", workspaceId)
    .not("review_due_at", "is", null)
    .lte("review_due_at", new Date().toISOString())
    .order("review_due_at", { ascending: true });

  if (opts?.onlyMine || !ctx.isOwnerOrAdmin) {
    query = query.eq("assigned_verifier_id", user.id);
  }

  const { data, error } = await query;
  if (error) return { error: "Failed to load review queue." };

  const verifierIds = Array.from(
    new Set((data ?? []).map((s) => s.assigned_verifier_id).filter((id): id is string => !!id))
  );

  const emailById = new Map<string, string>();
  if (verifierIds.length > 0) {
    const { data: { users } } = await admin.auth.admin.listUsers({ perPage: 1000 });
    for (const u of users) {
      if (verifierIds.includes(u.id) && u.email) emailById.set(u.id, userLabel(u));
    }
  }

  return {
    sops: (data ?? []).map((s) => ({
      id: s.id,
      title: s.title,
      reviewDueAt: s.review_due_at as string,
      assignedVerifierId: s.assigned_verifier_id,
      assignedVerifierLabel: s.assigned_verifier_id ? emailById.get(s.assigned_verifier_id) ?? null : null,
    })),
  };
}
