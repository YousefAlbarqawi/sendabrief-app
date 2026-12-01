"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { getPlanLimits } from "@/lib/plan-gates";
import { getMemberContext } from "@/lib/get-member-context";
import { sendEmail } from "@/lib/resend";
import { inviteEmail } from "@/emails/invite";
import type { PlanTier } from "@/types/supabase";
import { userLabel } from "@/lib/display-name";

export interface InviteMemberResult {
  success?: boolean;
  inviteUrl?: string;
  error?: string;
}

function adminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

export async function inviteMember(
  email: string,
  role: "member" | "manager" = "member"
): Promise<InviteMemberResult> {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Not authenticated." };

  const trimmedEmail = email.trim().toLowerCase();
  if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    return { error: "Please enter a valid email address." };
  }

  // Can't invite yourself
  if (trimmedEmail === user.email?.toLowerCase()) {
    return { error: "You can't invite yourself." };
  }

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const { data: workspace, error: wsError } = await supabase
    .from("workspaces")
    .select("id, name, owner_id, plan")
    .eq("id", workspaceId as string)
    .single();
  if (wsError || !workspace) return { error: "Could not load workspace." };

  const ctx = await getMemberContext(workspaceId as string, user.id);
  if (!ctx?.isOwnerOrAdmin) {
    return { error: "Only the workspace owner or a Manager can invite members." };
  }
  if (role === "manager" && ctx.role !== "owner") {
    return { error: "Only the workspace owner can invite someone as a Manager." };
  }

  // Plan seat limits only apply to regular members. Managers and Editors are
  // unlimited/free.
  if (role !== "manager") {
    const limits = getPlanLimits(workspace.plan as PlanTier);
    if (limits.maxMembers !== "unlimited") {
      if (limits.maxMembers <= 1) {
        return { error: "Inviting team members is available on the Sendabrief Pro plan." };
      }
      const { count, error: countError } = await supabase
        .from("workspace_members")
        .select("id", { count: "exact", head: true })
        .eq("workspace_id", workspaceId as string)
        .not("role", "in", "(manager,editor)");
      if (countError) return { error: "Could not check member count." };
      if ((count ?? 0) >= limits.maxMembers) {
        return { error: `Your plan allows up to ${limits.maxMembers} members. Upgrade to add more.` };
      }
    }
  }

  // Check if email is already a member via admin client (auth.users lookup)
  const admin = adminClient();
  const { data: { users } } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const existingUser = users.find((u) => u.email?.toLowerCase() === trimmedEmail);
  if (existingUser) {
    const { data: existingMember } = await supabase
      .from("workspace_members")
      .select("id")
      .eq("workspace_id", workspaceId as string)
      .eq("user_id", existingUser.id)
      .maybeSingle();
    if (existingMember) {
      return { error: "This person is already a member of your workspace." };
    }
  }

  // Reuse pending invite if one exists, otherwise create new
  const { data: existingInvite } = await supabase
    .from("invitations")
    .select("id, token")
    .eq("workspace_id", workspaceId as string)
    .eq("email", trimmedEmail)
    .is("accepted_at", null)
    .gte("expires_at", new Date().toISOString())
    .maybeSingle();

  let invite: { token: string };

  if (existingInvite) {
    await supabase
      .from("invitations")
      .update({ role })
      .eq("id", existingInvite.id);
    invite = { token: existingInvite.token };
  } else {
    const { data: newInvite, error: insertError } = await supabase
      .from("invitations")
      .insert({ workspace_id: workspaceId as string, email: trimmedEmail, role })
      .select("token")
      .single();
    if (insertError || !newInvite) {
      console.error("invite insert error:", insertError);
      return { error: insertError?.message ?? "Failed to create invitation." };
    }
    invite = newInvite;
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://sendabrief.com";
  const inviteUrl = `${siteUrl}/invite/${invite.token}`;
  const inviterLabel = userLabel(user) || "your colleague";

  const emailResult = await sendEmail({
    to: trimmedEmail,
    subject: `${inviterLabel} invited you to ${workspace.name} on Sendabrief`,
    html: inviteEmail({ inviteUrl, inviterLabel, workspaceName: workspace.name }),
  });

  if (!emailResult.ok) {
    console.error("Invite email failed:", emailResult.error);
    // Return success with the URL so the owner can share it manually
    return { success: true, inviteUrl, error: `Email failed to send - share this link manually: ${inviteUrl}` };
  }

  return { success: true, inviteUrl };
}
