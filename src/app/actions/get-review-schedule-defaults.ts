"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getAdminClient } from "@/lib/supabase/admin";
import { getPlanLimits } from "@/lib/plan-gates";
import { userLabel } from "@/lib/display-name";

export interface ReviewScheduleMember {
  readonly id: string;
  readonly label: string;
}

export interface ReviewScheduleDefaults {
  /** False on Free: the field renders locked rather than hidden. */
  available: boolean;
  /** Defaults to the creator, per the rule that every SOP has an owner. */
  currentUserId: string | null;
  /** Everyone who could be made the verifier, creator first. */
  members: ReviewScheduleMember[];
  error?: string;
}

const EMPTY: ReviewScheduleDefaults = { available: false, currentUserId: null, members: [] };

/**
 * Powers the review-schedule field in the SOP creation flow.
 *
 * Read-only, and deliberately separate from `getMembers`: that action returns
 * roles, invites, and permission flags for the settings screen, none of which
 * this field needs, and it is gated to owners/admins. Any member who can
 * create a SOP needs to be able to pick a verifier for it.
 */
export async function getReviewScheduleDefaults(): Promise<ReviewScheduleDefaults> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return EMPTY;

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return EMPTY;

  const admin = getAdminClient();

  const { data: workspaceRow } = await admin
    .from("workspaces")
    .select("plan")
    .eq("id", workspaceId)
    .maybeSingle();

  const available = getPlanLimits(workspaceRow?.plan ?? "free").reviewCycles;

  const { data: memberRows } = await admin
    .from("workspace_members")
    .select("user_id")
    .eq("workspace_id", workspaceId);

  const ids = (memberRows ?? []).map((m) => m.user_id as string);
  // The creator must always be selectable even if the membership row is
  // missing for any reason, since they are the default verifier.
  if (!ids.includes(user.id)) ids.push(user.id);

  const { data: authList } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const byId = new Map((authList?.users ?? []).map((u) => [u.id, u]));

  const members: ReviewScheduleMember[] = ids
    .map((id) => ({
      id,
      label: id === user.id ? "You" : userLabel(byId.get(id)),
    }))
    // Creator first: they are the default, so they should be the first option.
    .sort((a, b) => (a.id === user.id ? -1 : b.id === user.id ? 1 : a.label.localeCompare(b.label)));

  return { available, currentUserId: user.id, members };
}
