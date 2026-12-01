"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getAdminClient } from "@/lib/supabase/admin";
import { canApproveSop } from "@/lib/sop-permissions";
import { userLabel } from "@/lib/display-name";

export interface PendingDraftRow {
  id: string;
  /** Null for a draft that creates a brand-new SOP rather than editing one. */
  sopId: string | null;
  sopTitle: string;
  /** Display label for the submitter: their name, or their email prefix. */
  submittedByLabel: string;
  submittedAt: string;
}

export interface GetPendingDraftsResult {
  drafts?: PendingDraftRow[];
  error?: string;
}

/** Pending drafts the caller is allowed to approve or reject. */
export async function getPendingDrafts(): Promise<GetPendingDraftsResult> {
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

  const { data: pending } = await admin
    .from("sop_drafts")
    .select("id, sop_id, title, submitted_by, submitted_at")
    .eq("workspace_id", workspaceId)
    .eq("status", "pending")
    .order("submitted_at", { ascending: true });

  if (!pending || pending.length === 0) return { drafts: [] };

  const sopIds = Array.from(
    new Set(pending.map((row) => row.sop_id).filter((id): id is string => id !== null))
  );
  const [{ data: teamSopRows }, { data: grantRows }] = await Promise.all([
    admin.from("team_sops").select("sop_id, team_id").in("sop_id", sopIds),
    admin.from("sop_grants").select("sop_id, role").eq("user_id", user.id).in("sop_id", sopIds),
  ]);
  const teamIdsBySop = new Map<string, string[]>();
  for (const row of teamSopRows ?? []) {
    const existing = teamIdsBySop.get(row.sop_id) ?? [];
    existing.push(row.team_id);
    teamIdsBySop.set(row.sop_id, existing);
  }
  const grantRoleBySop = new Map((grantRows ?? []).map((row) => [row.sop_id, row.role]));

  const visible = pending.filter((row) =>
    canApproveSop(
      ctx,
      row.sop_id ? teamIdsBySop.get(row.sop_id) ?? [] : [],
      row.sop_id ? grantRoleBySop.get(row.sop_id) ?? null : null
    )
  );
  if (visible.length === 0) return { drafts: [] };

  const { data: sopRows } =
    sopIds.length > 0 ? await admin.from("sops").select("id, title").in("id", sopIds) : { data: [] };
  const titleById = new Map((sopRows ?? []).map((s) => [s.id, s.title]));

  const { data: { users } } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const labelById = new Map(users.map((u) => [u.id, userLabel(u)]));

  const drafts: PendingDraftRow[] = visible.map((row) => ({
    id: row.id,
    sopId: row.sop_id,
    sopTitle: row.sop_id ? titleById.get(row.sop_id) ?? "Untitled" : row.title,
    submittedByLabel: row.submitted_by ? (labelById.get(row.submitted_by) ?? "") : "",
    submittedAt: row.submitted_at,
  }));

  return { drafts };
}
