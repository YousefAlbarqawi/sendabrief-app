"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { getPlanLimits } from "@/lib/plan-gates";
import { getMemberContext } from "@/lib/get-member-context";
import { sendEmail } from "@/lib/resend";
import { teamInviteEmail } from "@/emails/team-invite";
import type { PlanTier } from "@/types/supabase";
import { userLabel } from "@/lib/display-name";

export interface InviteTeamMemberInput {
  teamId: string;
  email: string;
  name?: string;
  subject?: string;
  message?: string;
}

export interface InviteTeamMemberResult {
  success?: boolean;
  /** true when the person was already a workspace member and was added to the team immediately (no email invite needed). */
  addedDirectly?: boolean;
  /** present when addedDirectly is true, so the caller can update the member list without a refetch. */
  member?: { userId: string; email: string };
  inviteUrl?: string;
  invitedEmail?: string;
  error?: string;
}

function adminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

const DEFAULT_MESSAGE =
  "You are invited to join Sendabrief, a platform where you'll be able to read our policy and procedure documentation.";

export async function inviteTeamMember(input: InviteTeamMemberInput): Promise<InviteTeamMemberResult> {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Not authenticated." };

  const trimmedEmail = input.email.trim().toLowerCase();
  if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    return { error: "Please enter a valid email address." };
  }
  if (trimmedEmail === user.email?.toLowerCase()) {
    return { error: "You can't invite yourself." };
  }

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  const canManageThisTeam = ctx?.isOwnerOrAdmin || ctx?.teamRoles[input.teamId] === "manager";
  if (!canManageThisTeam) return { error: "Only a Team Manager or Manager can invite team members." };

  const admin = adminClient();

  const { data: team } = await admin
    .from("teams")
    .select("id, name, workspace_id")
    .eq("id", input.teamId)
    .single();
  if (!team || team.workspace_id !== workspaceId) return { error: "Team not found." };

  const { data: workspace } = await admin
    .from("workspaces")
    .select("id, name, plan")
    .eq("id", workspaceId as string)
    .single();
  if (!workspace) return { error: "Could not load workspace." };

  const { data: { users } } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const existingUser = users.find((u) => u.email?.toLowerCase() === trimmedEmail);

  if (existingUser) {
    const { data: existingMembership } = await admin
      .from("workspace_members")
      .select("id")
      .eq("workspace_id", workspaceId as string)
      .eq("user_id", existingUser.id)
      .maybeSingle();

    if (existingMembership) {
      const { error: teamInsertError } = await admin
        .from("team_members")
        .insert({ team_id: input.teamId, user_id: existingUser.id });
      if (teamInsertError) {
        if (teamInsertError.code === "23505") return { error: "This person is already on this team." };
        return { error: "Failed to add member to team." };
      }
      return { success: true, addedDirectly: true, member: { userId: existingUser.id, email: trimmedEmail } };
    }
  }

  const limits = getPlanLimits(workspace.plan as PlanTier);
  if (limits.maxMembers !== "unlimited") {
    if (limits.maxMembers <= 1) {
      return { error: "Inviting team members is available on the Sendabrief Pro plan." };
    }
    const { count, error: countError } = await admin
      .from("workspace_members")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", workspaceId as string)
      .not("role", "in", "(manager,editor)");
    if (countError) return { error: "Could not check member count." };
    if ((count ?? 0) >= limits.maxMembers) {
      return { error: `Your plan allows up to ${limits.maxMembers} members. Upgrade to add more.` };
    }
  }

  const name = input.name?.trim() || null;

  const { data: existingInvite } = await admin
    .from("invitations")
    .select("id, token")
    .eq("workspace_id", workspaceId as string)
    .eq("email", trimmedEmail)
    .is("accepted_at", null)
    .gte("expires_at", new Date().toISOString())
    .maybeSingle();

  let invite: { token: string };

  if (existingInvite) {
    const { data: updated, error: updateError } = await admin
      .from("invitations")
      .update({ team_id: input.teamId, invitee_name: name, role: "member" })
      .eq("id", existingInvite.id)
      .select("token")
      .single();
    if (updateError || !updated) return { error: "Failed to update invitation." };
    invite = updated;
  } else {
    const { data: newInvite, error: insertError } = await admin
      .from("invitations")
      .insert({
        workspace_id: workspaceId as string,
        email: trimmedEmail,
        team_id: input.teamId,
        invitee_name: name,
        role: "member",
      })
      .select("token")
      .single();
    if (insertError || !newInvite) {
      console.error("invite-team-member insert error:", insertError);
      return { error: insertError?.message ?? "Failed to create invitation." };
    }
    invite = newInvite;
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://sendabrief.com";
  const inviteUrl = `${siteUrl}/invite/${invite.token}`;
  const inviterLabel = userLabel(user) || "your colleague";
  const subject = input.subject?.trim() || `${inviterLabel} added you to ${team.name} on Sendabrief`;
  const message = input.message?.trim() || DEFAULT_MESSAGE;

  const emailResult = await sendEmail({
    to: trimmedEmail,
    subject,
    html: teamInviteEmail({
      inviteUrl,
      inviterLabel,
      inviteeName: name ?? undefined,
      teamName: team.name,
      message,
    }),
  });

  if (!emailResult.ok) {
    console.error("Team invite email failed:", emailResult.error);
    return {
      success: true,
      inviteUrl,
      invitedEmail: trimmedEmail,
      error: `Email failed to send - share this link manually: ${inviteUrl}`,
    };
  }

  return { success: true, inviteUrl, invitedEmail: trimmedEmail };
}
