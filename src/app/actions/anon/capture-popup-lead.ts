"use server";

import { getAdminClient } from "@/lib/supabase/admin";
import { hashIp } from "@/lib/anon-guard";
import { headers } from "next/headers";
import { sendEmail } from "@/lib/resend";
import { popupLeadEmail } from "@/emails/popup-lead";
import type { SopDraft } from "@/features/sop-generator/types";
import { stripJsonbUnsafe } from "@/lib/jsonb-safe";

/**
 * Stores an email captured by the /try exit-intent / scroll-trigger popup.
 *
 * No account exists yet, so this is deliberately the same shape as the rest
 * of src/app/actions/anon: rate-limited per IP via the shared
 * claim_anonymous_generation RPC (a prefixed bucket, no new function needed),
 * written only by the service-role client, and no personal data goes into
 * analytics (see src/lib/analytics.ts) — only the coarse variant/trigger
 * labels, which are what this table stores too.
 *
 * The draft snapshot is what makes the "link back to this draft" email
 * promise true on any device: without it, the link only worked if the
 * visitor's own browser still had the draft in localStorage (see
 * src/lib/try-engagement.ts). The row's own id doubles as the unguessable
 * token in that link — see get-popup-lead-draft.ts.
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Generous: a shared office network submitting this popup repeatedly is still plausible. */
const POPUP_LEAD_DAILY_LIMIT = 20;

function clientIp(): string {
  const h = headers();
  const forwarded = h.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return h.get("x-real-ip")?.trim() || "unknown";
}

export async function capturePopupLead(
  email: string,
  variant: string,
  trigger: "exit_intent" | "scroll",
  draft: SopDraft | null
): Promise<{ ok: boolean; error?: string; code?: string }> {
  const trimmed = email.trim();
  if (!EMAIL_RE.test(trimmed)) {
    return { ok: false, error: "Enter a valid email address." };
  }

  const ipHash = hashIp(clientIp());
  const admin = getAdminClient();

  const { data, error: rpcError } = await admin.rpc("claim_anonymous_generation", {
    p_ip_hash: `popup:${ipHash}`,
  });
  if (rpcError || typeof data !== "number") {
    console.error("[capture-popup-lead] rate limit check failed", rpcError);
    return { ok: false, error: "Couldn't save that right now. Please try again shortly." };
  }
  if (data > POPUP_LEAD_DAILY_LIMIT) {
    return { ok: false, error: "Too many attempts from this network today." };
  }

  const { data: inserted, error } = await admin
    .from("popup_leads")
    .insert({
      email: trimmed,
      variant,
      trigger,
      ip_hash: ipHash,
      // Same hazard as parkAnonDraft's insert: this is the visitor's own
      // generated draft, and a NUL anywhere in it takes the lead row down with
      // it. Losing the email is worse here than there, because the popup is
      // the fallback for someone who already could not save.
      draft: draft ? (stripJsonbUnsafe(draft) as unknown as Record<string, unknown>) : null,
    })
    .select("id")
    .single();

  if (error || !inserted) {
    console.error("[capture-popup-lead] insert failed", error);
    return {
      ok: false,
      error: "Couldn't save that right now. Please try again shortly.",
      // SQLSTATE only, for the same reason parkAnonDraft returns one: on
      // 2026-08-25 this insert failed four times and left no trace anywhere a
      // person would look.
      ...(error?.code ? { code: error.code } : {}),
    };
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://sendabrief.com";
  // The lead row's own id is the token: unguessable (uuid), and only ever
  // resolves a draft via get-popup-lead-draft.ts's service-role lookup — see
  // that file for why this is safe without a separate secret column.
  const link = draft ? `${siteUrl}/try?draft=${inserted.id}` : `${siteUrl}/try`;

  // Fire-and-forget: a slow or failed send must not block the "success" stage
  // the popup already committed to showing (see auth.ts's welcome email for
  // the same pattern).
  sendEmail({
    to: trimmed,
    subject: "Your link back to Sendabrief",
    html: popupLeadEmail(link),
  }).catch((err) => console.error("[capture-popup-lead] email error:", err));

  return { ok: true };
}
