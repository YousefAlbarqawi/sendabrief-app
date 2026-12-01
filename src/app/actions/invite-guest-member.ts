"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getAdminClient } from "@/lib/supabase/admin";
import { getMemberContext } from "@/lib/get-member-context";
import { getPlanLimits } from "@/lib/plan-gates";

export interface InviteGuestMemberResult {
  guestId?: string;
  error?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Creates a guest placeholder - no login, no invitation email sent (matches
 * SweetProcess: guests only ever hear from us when a task is assigned to
 * them). accessDays defaults to 14, same as SweetProcess's default.
 */
export async function inviteGuestMember(
  email: string,
  name?: string,
  accessDays = 14
): Promise<InviteGuestMemberResult> {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Not authenticated." };

  const trimmedEmail = email.trim().toLowerCase();
  if (!trimmedEmail || !EMAIL_RE.test(trimmedEmail)) {
    return { error: "Please enter a valid email address." };
  }

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx?.isOwnerOrAdmin) {
    return { error: "Only the workspace owner or a Manager can add guests." };
  }

  const admin = getAdminClient();

  const { data: workspaceRow } = await admin
    .from("workspaces")
    .select("plan")
    .eq("id", workspaceId)
    .single();
  if (!getPlanLimits(workspaceRow?.plan ?? "free").guestTasks) {
    return { error: "Guest task assignments are available on the Sendabrief Pro plan." };
  }

  const accessExpiresAt = new Date(Date.now() + accessDays * 24 * 60 * 60 * 1000).toISOString();

  const { data: inserted, error } = await admin
    .from("guest_members")
    .insert({
      workspace_id: workspaceId,
      name: name?.trim() || null,
      email: trimmedEmail,
      access_expires_at: accessExpiresAt,
      created_by: user.id,
    })
    .select("id")
    .single();

  if (error || !inserted) return { error: "Failed to add guest." };

  return { guestId: inserted.id };
}
