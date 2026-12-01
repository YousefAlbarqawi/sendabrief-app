"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getAdminClient } from "@/lib/supabase/admin";
import { getPlanLimits } from "@/lib/plan-gates";

export interface SopTaskRow {
  id: string;
  guestMemberId: string;
  guestEmail: string;
  guestName: string | null;
  createdAt: string;
  completedAt: string | null;
  revokedAt: string | null;
}

export interface GetSopTasksResult {
  tasks?: SopTaskRow[];
  error?: string;
}

/** Guest task assignments for a single SOP, so a "Assign as Task" picker can show who's already assigned. */
export async function getSopTasks(sopId: string): Promise<GetSopTasksResult> {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const admin = getAdminClient();

  const { data: workspaceRow } = await admin
    .from("workspaces")
    .select("plan")
    .eq("id", workspaceId)
    .single();
  if (!getPlanLimits(workspaceRow?.plan ?? "free").guestTasks) {
    return { error: "Guest task assignments are available on the Sendabrief Pro plan." };
  }

  const { data: rows, error } = await admin
    .from("guest_task_assignments")
    .select("id, guest_member_id, created_at, completed_at, revoked_at, guest_members(name, email)")
    .eq("sop_id", sopId)
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: false });

  if (error) return { error: "Failed to load tasks." };

  const tasks: SopTaskRow[] = (rows ?? [])
    .filter((row): row is typeof row & { guest_members: { name: string | null; email: string } } => !!row.guest_members)
    .map((row) => ({
      id: row.id,
      guestMemberId: row.guest_member_id,
      guestEmail: row.guest_members.email,
      guestName: row.guest_members.name,
      createdAt: row.created_at,
      completedAt: row.completed_at,
      revokedAt: row.revoked_at,
    }));

  return { tasks };
}
