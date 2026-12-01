"use server";

import { createClient } from "@/lib/supabase/server";
import { getAuthedUser } from "@/lib/require-auth";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext, getVisibleSopIds } from "@/lib/get-member-context";
import { getAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/resend";
import { sopAccessRequestEmail } from "@/emails/sop-access-request";
import { displayName } from "@/lib/display-name";

export interface RequestSopAccessResult {
  /** True whether the request was created now or was already pending. */
  requested?: true;
  error?: string;
}

/**
 * Asks the workspace owner/managers for read access to one SOP.
 *
 * Only reachable from a SOP link the requester hit inside a SOP they can
 * already open, which is the only place they learn such a SOP exists. It
 * creates a queue row and notifies; it never grants anything by itself.
 */
export async function requestSopAccess(sopId: string): Promise<RequestSopAccessResult> {
  const supabase = await createClient();

  const user = await getAuthedUser();
  if (!user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx) return { error: "Could not determine workspace." };

  const admin = getAdminClient();
  const { data: sop } = await admin
    .from("sops")
    .select("id, title, workspace_id")
    .eq("id", sopId)
    .maybeSingle();

  if (!sop || sop.workspace_id !== workspaceId) {
    return { error: "SOP not found." };
  }

  // Someone who can already open it has nothing to request. Answering
  // "you already have access" is also the honest response to a stale page.
  const visibleSopIds = await getVisibleSopIds(ctx);
  if (visibleSopIds === null || visibleSopIds.includes(sopId)) {
    return { error: "You already have access to this SOP." };
  }

  const { error: insertError } = await admin.from("sop_access_requests").insert({
    workspace_id: workspaceId,
    sop_id: sopId,
    user_id: user.id,
  });

  // A second ask while one is open hits the partial unique index. That is the
  // intended outcome, not a failure to report: the request already stands.
  const alreadyPending = insertError?.code === "23505";
  if (insertError && !alreadyPending) {
    console.error("[request-sop-access]", insertError);
    return { error: "Could not send the request. Please try again." };
  }
  if (alreadyPending) return { requested: true };

  void notifyApprovers(workspaceId, sop.title, user.id);

  return { requested: true };
}

/**
 * Emails the owner and managers. Fire-and-forget: a mail failure must not
 * turn a recorded request into an error the member sees, since the request
 * is in the queue either way.
 */
async function notifyApprovers(
  workspaceId: string,
  sopTitle: string,
  requesterId: string
): Promise<void> {
  try {
    const admin = getAdminClient();
    const { data: approvers } = await admin
      .from("workspace_members")
      .select("user_id, role")
      .eq("workspace_id", workspaceId)
      .in("role", ["owner", "manager"]);

    const approverIds = (approvers ?? []).map((row) => row.user_id);
    if (approverIds.length === 0) return;

    const {
      data: { users },
    } = await admin.auth.admin.listUsers({ perPage: 1000 });

    const requester = users.find((u) => u.id === requesterId);
    const requesterName = displayName(
      (requester?.user_metadata?.full_name as string | undefined) ?? null,
      requester?.email
    );

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://sendabrief.com";
    const recipients = users
      .filter((u) => approverIds.includes(u.id) && u.email)
      .map((u) => u.email as string);
    if (recipients.length === 0) return;

    await sendEmail({
      to: recipients,
      subject: `${requesterName} requested access to a SOP on Sendabrief`,
      html: sopAccessRequestEmail({
        requesterName,
        sopTitle,
        reviewUrl: `${siteUrl}/dashboard/team`,
      }),
    });
  } catch (error) {
    console.error("[request-sop-access] notify failed", error);
  }
}
