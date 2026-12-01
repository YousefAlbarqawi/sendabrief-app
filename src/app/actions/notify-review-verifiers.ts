"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/resend";
import { reviewDueEmail } from "@/emails/review-due";

export interface NotifyReviewVerifiersResult {
  notified?: number;
  error?: string;
}

/** On-demand digest: emails every assigned verifier with their overdue SOPs
 *  in one message, grouped per person - the same batching Guru's daily Slack
 *  digest uses to avoid one ping per Card.
 *
 *  This is the manual "send it now" path. The automatic one is section 4 of
 *  `src/app/api/cron/lifecycle/route.ts`, which mails the same digest weekly
 *  without an owner having to ask. Both are kept: an owner who has just fixed
 *  a batch of SOPs should not have to wait until Monday to chase the
 *  verifiers. Note that the two do not share an idempotency key, so pressing
 *  the button in the same week as an automatic send will deliver twice, which
 *  is the intended behaviour for an explicit action. */
export async function notifyReviewVerifiers(): Promise<NotifyReviewVerifiersResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx?.isOwnerOrAdmin) {
    return { error: "Only the workspace owner or an admin can send review reminders." };
  }

  const admin = getAdminClient();

  // No plan check: review cycles are available on Free as well as Pro. See the
  // comment on `free.reviewCycles` in plan-gates.ts for why.

  const { data: overdue, error } = await admin
    .from("sops")
    .select("id, title, assigned_verifier_id")
    .eq("workspace_id", workspaceId)
    .not("review_due_at", "is", null)
    .not("assigned_verifier_id", "is", null)
    .lte("review_due_at", new Date().toISOString());

  if (error) return { error: "Failed to load the review queue." };
  if (!overdue || overdue.length === 0) return { notified: 0 };

  const verifierIds = Array.from(new Set(overdue.map((s) => s.assigned_verifier_id as string)));
  const { data: { users } } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const emailById = new Map(users.filter((u) => verifierIds.includes(u.id)).map((u) => [u.id, u.email]));

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://sendabrief.com";
  const byVerifier = new Map<string, { title: string; url: string }[]>();
  for (const sop of overdue) {
    const verifierId = sop.assigned_verifier_id as string;
    const list = byVerifier.get(verifierId) ?? [];
    list.push({ title: sop.title, url: `${siteUrl}/dashboard/sops/${sop.id}` });
    byVerifier.set(verifierId, list);
  }

  let notified = 0;
  for (const [verifierId, sops] of Array.from(byVerifier.entries())) {
    const email = emailById.get(verifierId);
    if (!email) continue;
    const result = await sendEmail({
      to: email,
      subject: `${sops.length} SOP${sops.length === 1 ? "" : "s"} due for your review on Sendabrief`,
      html: reviewDueEmail({ sops, libraryUrl: `${siteUrl}/dashboard/sops` }),
    });
    if (result.ok) notified += 1;
  }

  return { notified };
}
