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

export interface BulkInviteEntry {
  email: string;
  name?: string;
}

export interface BulkInviteRowResult {
  email: string;
  success: boolean;
  addedDirectly?: boolean;
  error?: string;
}

export interface BulkInviteTeamMemberResult {
  results?: BulkInviteRowResult[];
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

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function bulkInviteTeamMember(
  teamId: string,
  entries: BulkInviteEntry[],
  subject?: string,
  message?: string
): Promise<BulkInviteTeamMemberResult> {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Not authenticated." };

  if (entries.length === 0) return { error: "No emails to invite." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx?.isOwnerOrAdmin) return { error: "Only the workspace owner or a Manager can invite team members." };

  const admin = adminClient();

  const { data: team } = await admin
    .from("teams")
    .select("id, name, workspace_id")
    .eq("id", teamId)
    .single();
  if (!team || team.workspace_id !== workspaceId) return { error: "Team not found." };

  const { data: workspace } = await admin
    .from("workspaces")
    .select("id, name, plan")
    .eq("id", workspaceId as string)
    .single();
  if (!workspace) return { error: "Could not load workspace." };

  // Fetch once for the whole batch instead of once per row.
  const { data: { users } } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const usersByEmail = new Map(users.map((u) => [u.email?.toLowerCase(), u]));

  let runningSeatCount: number | null = null;
  const maxMembers = getPlanLimits(workspace.plan as PlanTier).maxMembers;
  if (maxMembers !== "unlimited") {
    const { count } = await admin
      .from("workspace_members")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", workspaceId as string)
      .not("role", "in", "(manager,editor)");
    runningSeatCount = count ?? 0;
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://sendabrief.com";
  const inviterLabel = userLabel(user) || "your colleague";
  const finalSubject = subject?.trim() || `${inviterLabel} added you to ${team.name} on Sendabrief`;
  const finalMessage = message?.trim() || DEFAULT_MESSAGE;

  const results: BulkInviteRowResult[] = [];

  for (const entry of entries) {
    const trimmedEmail = entry.email.trim().toLowerCase();
    const name = entry.name?.trim() || null;

    if (!trimmedEmail || !EMAIL_RE.test(trimmedEmail)) {
      results.push({ email: entry.email, success: false, error: "Invalid email address." });
      continue;
    }
    if (trimmedEmail === user.email?.toLowerCase()) {
      results.push({ email: trimmedEmail, success: false, error: "You can't invite yourself." });
      continue;
    }

    const existingUser = usersByEmail.get(trimmedEmail);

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
          .insert({ team_id: teamId, user_id: existingUser.id });
        if (teamInsertError) {
          results.push({
            email: trimmedEmail,
            success: false,
            error: teamInsertError.code === "23505" ? "Already on this team." : "Failed to add to team.",
          });
        } else {
          results.push({ email: trimmedEmail, success: true, addedDirectly: true });
        }
        continue;
      }
    }

    if (runningSeatCount !== null && maxMembers !== "unlimited") {
      if (runningSeatCount >= maxMembers) {
        results.push({
          email: trimmedEmail,
          success: false,
          error: `Your plan allows up to ${maxMembers} members. Upgrade to add more.`,
        });
        continue;
      }
    }

    const { data: existingInvite } = await admin
      .from("invitations")
      .select("id, token")
      .eq("workspace_id", workspaceId as string)
      .eq("email", trimmedEmail)
      .is("accepted_at", null)
      .gte("expires_at", new Date().toISOString())
      .maybeSingle();

    let invite: { token: string } | null = null;

    if (existingInvite) {
      const { data: updated } = await admin
        .from("invitations")
        .update({ team_id: teamId, invitee_name: name, role: "member" })
        .eq("id", existingInvite.id)
        .select("token")
        .single();
      invite = updated;
    } else {
      const { data: newInvite } = await admin
        .from("invitations")
        .insert({
          workspace_id: workspaceId as string,
          email: trimmedEmail,
          team_id: teamId,
          invitee_name: name,
          role: "member",
        })
        .select("token")
        .single();
      invite = newInvite;
    }

    if (!invite) {
      results.push({ email: trimmedEmail, success: false, error: "Failed to create invitation." });
      continue;
    }

    if (runningSeatCount !== null) runningSeatCount += 1;

    const inviteUrl = `${siteUrl}/invite/${invite.token}`;
    const emailResult = await sendEmail({
      to: trimmedEmail,
      subject: finalSubject,
      html: teamInviteEmail({
        inviteUrl,
        inviterLabel,
        inviteeName: name ?? undefined,
        teamName: team.name,
        message: finalMessage,
      }),
    });

    if (!emailResult.ok) {
      results.push({ email: trimmedEmail, success: true, error: "Invite created, but the email failed to send." });
    } else {
      results.push({ email: trimmedEmail, success: true });
    }
  }

  return { results };
}
