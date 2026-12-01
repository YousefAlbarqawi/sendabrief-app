"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getAdminClient } from "@/lib/supabase/admin";
import { getMemberContext } from "@/lib/get-member-context";
import { getPlanLimits } from "@/lib/plan-gates";

export interface GuestMemberRow {
  id: string;
  name: string | null;
  email: string;
  accessExpiresAt: string;
  createdAt: string;
  taskCount: number;
}

export interface GetGuestMembersResult {
  guests?: GuestMemberRow[];
  error?: string;
}

export async function getGuestMembers(): Promise<GetGuestMembersResult> {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx?.isOwnerOrAdmin) return { error: "Only the workspace owner or a Manager can view guests." };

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
    .from("guest_members")
    .select("id, name, email, access_expires_at, created_at")
    .eq("workspace_id", workspaceId)
    .is("removed_at", null)
    .order("created_at", { ascending: false });

  if (error) return { error: "Failed to load guests." };

  const guestIds = (rows ?? []).map((r) => r.id);
  const taskCounts = new Map<string, number>();
  if (guestIds.length > 0) {
    const { data: taskRows } = await admin
      .from("guest_task_assignments")
      .select("guest_member_id")
      .in("guest_member_id", guestIds)
      .is("revoked_at", null);
    for (const row of taskRows ?? []) {
      taskCounts.set(row.guest_member_id, (taskCounts.get(row.guest_member_id) ?? 0) + 1);
    }
  }

  const guests: GuestMemberRow[] = (rows ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    accessExpiresAt: row.access_expires_at,
    createdAt: row.created_at,
    taskCount: taskCounts.get(row.id) ?? 0,
  }));

  return { guests };
}
