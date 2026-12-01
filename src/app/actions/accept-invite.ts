"use server";

import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { userLabel } from "@/lib/display-name";
import { getPlanLimits } from "@/lib/plan-gates";
import type { PlanTier } from "@/types/supabase";

export interface InviteInfo {
  workspaceId: string;
  workspaceName: string;
  teamName?: string;
  /** The inviter's name, or their email prefix when they have none. */
  inviterLabel?: string;
  inviteeName?: string;
  email: string;
  expiresAt: string;
  alreadyAccepted: boolean;
  expired: boolean;
}

export interface LookupInviteResult {
  invite?: InviteInfo;
  error?: string;
}

export interface AcceptInviteResult {
  workspaceId?: string;
  error?: string;
}

function adminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

export async function lookupInvite(token: string): Promise<LookupInviteResult> {
  const admin = adminClient();

  // Use admin to bypass RLS - token is a secret URL, safe to expose invite info
  const { data: invite, error } = await admin
    .from("invitations")
    .select("id, workspace_id, email, expires_at, accepted_at, team_id, invitee_name")
    .eq("token", token)
    .maybeSingle();

  if (error || !invite) return { error: "Invitation not found or has expired." };

  const alreadyAccepted = !!invite.accepted_at;
  const expired = new Date(invite.expires_at) < new Date();

  // Get workspace name
  const { data: workspace } = await admin
    .from("workspaces")
    .select("name, owner_id")
    .eq("id", invite.workspace_id)
    .single();

  let inviterLabel: string | undefined;
  if (workspace?.owner_id) {
    const { data: { user: owner } } = await admin.auth.admin.getUserById(workspace.owner_id);
    inviterLabel = userLabel(owner) || undefined;
  }

  let teamName: string | undefined;
  if (invite.team_id) {
    const { data: team } = await admin
      .from("teams")
      .select("name")
      .eq("id", invite.team_id)
      .maybeSingle();
    teamName = team?.name;
  }

  return {
    invite: {
      workspaceId: invite.workspace_id,
      workspaceName: workspace?.name ?? "a workspace",
      teamName,
      inviterLabel,
      inviteeName: invite.invitee_name ?? undefined,
      email: invite.email,
      expiresAt: invite.expires_at,
      alreadyAccepted,
      expired,
    },
  };
}

export async function acceptInvite(token: string): Promise<AcceptInviteResult> {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "You must be logged in to accept this invitation." };

  const admin = adminClient();

  const { data: invite, error: inviteError } = await admin
    .from("invitations")
    .select("id, workspace_id, email, expires_at, accepted_at, team_id, role")
    .eq("token", token)
    .maybeSingle();

  if (inviteError || !invite) return { error: "Invitation not found." };
  if (invite.accepted_at) return { error: "This invitation has already been accepted." };
  if (new Date(invite.expires_at) < new Date()) return { error: "This invitation has expired." };
  if (user.email?.toLowerCase() !== invite.email.toLowerCase()) {
    return { error: `This invitation was sent to ${invite.email}. Please sign in with that email address.` };
  }

  // Check not already a member
  const { data: existing } = await admin
    .from("workspace_members")
    .select("id")
    .eq("workspace_id", invite.workspace_id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!existing) {
    // Seat limit is re-checked at acceptance, not just at send: an invite sent
    // while the workspace was on Pro is still redeemable days later, after a
    // downgrade, and would otherwise push a Free workspace past its 1 seat.
    const { data: workspaceRow } = await admin
      .from("workspaces")
      .select("plan")
      .eq("id", invite.workspace_id)
      .maybeSingle();
    const maxMembers = getPlanLimits((workspaceRow?.plan ?? "free") as PlanTier).maxMembers;
    if (maxMembers !== "unlimited") {
      const { count } = await admin
        .from("workspace_members")
        .select("id", { count: "exact", head: true })
        .eq("workspace_id", invite.workspace_id);
      if ((count ?? 0) >= maxMembers) {
        return {
          error:
            "This workspace has no seats left on its current plan. Ask the workspace owner to upgrade, then open this invitation again.",
        };
      }
    }

    // Every invite starts locked down for API and client-sharing access -
    // the owner/Manager grants those per member explicitly from the Members
    // tab, rather than any newly invited member getting them by default.
    // (Owner/Manager roles bypass these flags entirely via isOwnerOrAdmin in
    // getMemberContext, so this only actually restricts "member"/"editor".)
    const { error: insertError } = await admin
      .from("workspace_members")
      .insert({
        workspace_id: invite.workspace_id,
        user_id: user.id,
        role: invite.role,
        can_use_api: false,
        can_share_with_clients: false,
      });
    if (insertError) return { error: "Failed to join workspace." };
  }

  // If this invite targeted a specific team, add the user to it too.
  if (invite.team_id) {
    await admin
      .from("team_members")
      .insert({ team_id: invite.team_id, user_id: user.id })
      .then(({ error: teamError }) => {
        // Ignore "already on this team" (23505); any other error is non-fatal here
        // since workspace membership already succeeded.
        if (teamError && teamError.code !== "23505") {
          console.error("Failed to add invited user to team:", teamError);
        }
      });
  }

  // Delete the user's previous workspace so my_workspace_id() resolves to
  // the invited workspace. We always delete it - the UI warns the user
  // upfront if it has SOPs, so by the time acceptInvite is called they
  // have explicitly confirmed.
  const { data: ownedWorkspace } = await admin
    .from("workspaces")
    .select("id")
    .eq("owner_id", user.id)
    .neq("id", invite.workspace_id)
    .maybeSingle();

  if (ownedWorkspace) {
    await admin.from("workspaces").delete().eq("id", ownedWorkspace.id);
  }

  // Mark invitation as accepted
  await admin
    .from("invitations")
    .update({ accepted_at: new Date().toISOString() })
    .eq("id", invite.id);

  // Switch the user into the invited workspace immediately so they don't
  // land in their own (possibly retained) workspace after redirect.
  const cookieStore = await cookies();
  cookieStore.set("active_workspace_id", invite.workspace_id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365, // 1 year
  });

  return { workspaceId: invite.workspace_id };
}
