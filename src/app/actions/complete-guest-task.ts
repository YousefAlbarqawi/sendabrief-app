"use server";

import { getAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { sendEmail } from "@/lib/resend";
import { guestTaskCompletedEmail } from "@/emails/guest-task-completed";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface CompleteGuestTaskResult {
  success?: boolean;
  error?: string;
}

export async function completeGuestTask(token: string): Promise<CompleteGuestTaskResult> {
  if (!UUID_RE.test(token)) {
    return { error: "This task link is invalid or has been revoked." };
  }

  const anonClient = await createClient();
  const { data: tokenRow, error: tokenError } = await anonClient
    .from("guest_task_assignments")
    .select("id, guest_member_id, sop_id, created_by, completed_at")
    .eq("token", token)
    .is("revoked_at", null)
    .single();

  if (tokenError || !tokenRow) {
    return { error: "This task link is invalid or has been revoked." };
  }

  const admin = getAdminClient();

  const { data: guest } = await admin
    .from("guest_members")
    .select("name, email, access_expires_at, removed_at")
    .eq("id", tokenRow.guest_member_id)
    .single();
  if (!guest || guest.removed_at || new Date(guest.access_expires_at) < new Date()) {
    return { error: "This task link has expired." };
  }

  const { error } = await admin
    .from("guest_task_assignments")
    .update({ completed_at: new Date().toISOString() })
    .eq("id", tokenRow.id);

  if (error) return { error: "Failed to mark task as complete." };

  // Only on the first completion: re-clicking should not re-notify.
  if (!tokenRow.completed_at) {
    void notifyAssigner(tokenRow.created_by, tokenRow.sop_id, guest.name, guest.email);
  }

  return { success: true };
}

/**
 * Tells whoever assigned the task that it is done.
 *
 * Fire-and-forget: the guest's completion is already recorded, and a mail
 * failure must not surface to them as a failed action they cannot fix.
 */
async function notifyAssigner(
  assignerId: string | null,
  sopId: string,
  guestName: string | null,
  guestEmail: string
): Promise<void> {
  if (!assignerId) return;
  try {
    const admin = getAdminClient();
    const [{ data: sop }, { data: assigner }] = await Promise.all([
      admin.from("sops").select("id, title").eq("id", sopId).maybeSingle(),
      admin.auth.admin.getUserById(assignerId),
    ]);

    const email = assigner?.user?.email;
    if (!sop || !email) return;

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://sendabrief.com";
    const guestLabel = guestName ? `${guestName} (${guestEmail})` : guestEmail;

    await sendEmail({
      to: email,
      subject: `${guestLabel} completed "${sop.title}" on Sendabrief`,
      html: guestTaskCompletedEmail({
        guestLabel,
        sopTitle: sop.title,
        sopUrl: `${siteUrl}/dashboard/sops/${sop.id}`,
      }),
    });
  } catch (err) {
    console.error("[complete-guest-task] assigner notification failed", err);
  }
}
