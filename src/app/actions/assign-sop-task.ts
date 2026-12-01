"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getAdminClient } from "@/lib/supabase/admin";

type AdminClient = ReturnType<typeof getAdminClient>;
import { getMemberContext } from "@/lib/get-member-context";
import { getPlanLimits } from "@/lib/plan-gates";
import { sendEmail } from "@/lib/resend";
import { guestTaskAssignmentEmail } from "@/emails/guest-task-assignment";
import { userLabel } from "@/lib/display-name";

export interface AssignSopTaskResult {
  success?: boolean;
  /** Present when a brand-new guest was created as part of this call, so the caller can add them to any local guest list without a refetch. */
  guest?: { id: string; name: string | null; email: string; accessExpiresAt: string };
  error?: string;
}

interface GuestForEmail {
  id: string;
  name: string | null;
  email: string;
}

async function createTaskAndSendEmail(
  admin: AdminClient,
  workspaceId: string,
  sopId: string,
  sopTitle: string,
  guest: GuestForEmail,
  assignerId: string,
  assignerLabel: string
): Promise<AssignSopTaskResult> {
  const { data: inserted, error: insertError } = await admin
    .from("guest_task_assignments")
    .insert({
      guest_member_id: guest.id,
      sop_id: sopId,
      workspace_id: workspaceId,
      created_by: assignerId,
    })
    .select("token")
    .single();

  if (insertError || !inserted) return { error: "Failed to assign task." };

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://sendabrief.com";
  const taskUrl = `${siteUrl}/task/${inserted.token}`;

  const emailResult = await sendEmail({
    to: guest.email,
    subject: `${assignerLabel} assigned you a task on Sendabrief`,
    html: guestTaskAssignmentEmail({
      taskUrl,
      assignerLabel,
      guestName: guest.name ?? undefined,
      sopTitle,
    }),
  });

  if (!emailResult.ok) {
    console.error("Guest task assignment email failed:", emailResult.error);
    return { success: true, error: `Task created, but the email failed to send. Share this link manually: ${taskUrl}` };
  }

  return { success: true };
}

/** Assign a task to a guest that's already in the Guests list. */
export async function assignSopTask(sopId: string, guestMemberId: string): Promise<AssignSopTaskResult> {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx?.isOwnerOrAdmin) return { error: "Only the workspace owner or a Manager can assign tasks." };

  const admin = getAdminClient();

  const { data: workspaceRow } = await admin
    .from("workspaces")
    .select("plan")
    .eq("id", workspaceId)
    .single();
  if (!getPlanLimits(workspaceRow?.plan ?? "free").guestTasks) {
    return { error: "Guest task assignments are available on the Sendabrief Pro plan." };
  }

  const { data: sop } = await admin
    .from("sops")
    .select("id, title")
    .eq("id", sopId)
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (!sop) return { error: "Procedure not found." };

  const { data: guest } = await admin
    .from("guest_members")
    .select("id, name, email, workspace_id, removed_at")
    .eq("id", guestMemberId)
    .maybeSingle();
  if (!guest || guest.workspace_id !== workspaceId || guest.removed_at) return { error: "Guest not found." };

  return createTaskAndSendEmail(admin, workspaceId, sopId, sop.title, guest, user.id, userLabel(user) || "your colleague");
}

/**
 * Assign a task to someone who isn't in the Guests list yet - creates the
 * guest record and sends the task email in one step, so you don't have to
 * add them on the Guests tab first and then come back here.
 */
export async function assignSopTaskToNewGuest(
  sopId: string,
  email: string,
  name?: string,
  accessDays = 14
): Promise<AssignSopTaskResult> {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Not authenticated." };

  const trimmedEmail = email.trim().toLowerCase();
  if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    return { error: "Please enter a valid email address." };
  }

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx?.isOwnerOrAdmin) return { error: "Only the workspace owner or a Manager can assign tasks." };

  const admin = getAdminClient();

  const { data: workspaceRow } = await admin
    .from("workspaces")
    .select("plan")
    .eq("id", workspaceId)
    .single();
  if (!getPlanLimits(workspaceRow?.plan ?? "free").guestTasks) {
    return { error: "Guest task assignments are available on the Sendabrief Pro plan." };
  }

  const { data: sop } = await admin
    .from("sops")
    .select("id, title")
    .eq("id", sopId)
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (!sop) return { error: "Procedure not found." };

  // Reuse an existing guest with this email instead of creating a duplicate.
  const { data: existingGuest } = await admin
    .from("guest_members")
    .select("id, name, email, access_expires_at")
    .eq("workspace_id", workspaceId)
    .eq("email", trimmedEmail)
    .is("removed_at", null)
    .maybeSingle();

  let guest: GuestForEmail & { accessExpiresAt: string };

  if (existingGuest) {
    guest = { id: existingGuest.id, name: existingGuest.name, email: existingGuest.email, accessExpiresAt: existingGuest.access_expires_at };
  } else {
    const accessExpiresAt = new Date(Date.now() + accessDays * 24 * 60 * 60 * 1000).toISOString();
    const { data: inserted, error: insertError } = await admin
      .from("guest_members")
      .insert({
        workspace_id: workspaceId,
        name: name?.trim() || null,
        email: trimmedEmail,
        access_expires_at: accessExpiresAt,
        created_by: user.id,
      })
      .select("id, name, email, access_expires_at")
      .single();
    if (insertError || !inserted) return { error: "Failed to add guest." };
    guest = { id: inserted.id, name: inserted.name, email: inserted.email, accessExpiresAt: inserted.access_expires_at };
  }

  const result = await createTaskAndSendEmail(
    admin,
    workspaceId,
    sopId,
    sop.title,
    guest,
    user.id,
    userLabel(user) || "your colleague"
  );

  if (result.error && !result.success) return result;

  return { ...result, guest: { id: guest.id, name: guest.name, email: guest.email, accessExpiresAt: guest.accessExpiresAt } };
}

/**
 * Assigns several SOPs to a guest in one call, for the "the SOP you just
 * assigned links to these, assign them too" flow.
 *
 * Sends one task email per SOP rather than a digest: each task is separately
 * completable and separately revocable, and a single email listing several
 * links would leave the guest guessing which one they were meant to finish.
 * Failures are reported per SOP rather than aborting: a guest with three of
 * four tasks is a better outcome than one with none.
 */
export async function assignSopTasksBulk(
  sopIds: string[],
  guestMemberId: string
): Promise<AssignSopTaskResult & { assigned?: number }> {
  if (sopIds.length === 0) return { success: true, assigned: 0 };

  let assigned = 0;
  let lastError: string | undefined;
  for (const sopId of sopIds) {
    const result = await assignSopTask(sopId, guestMemberId);
    if (result.error && !result.success) lastError = result.error;
    else assigned += 1;
  }

  if (assigned === 0) return { error: lastError ?? "Failed to assign the linked procedures." };
  return { success: true, assigned, error: lastError };
}
