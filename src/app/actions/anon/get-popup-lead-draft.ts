"use server";

import { getAdminClient } from "@/lib/supabase/admin";
import type { SopDraft } from "@/features/sop-generator/types";

/**
 * Resolves the `?draft=<id>` token in the popup's "link back" email
 * (see capture-popup-lead.ts) to the actual draft, so opening that link
 * restores the SOP on any device — not just the browser that generated it
 * and still has it in localStorage.
 *
 * `id` is a popup_leads uuid, effectively an unguessable bearer token: RLS
 * revokes all anon/authenticated grants on that table (migration 057), so
 * this lookup only works through the service-role client here. There's no
 * further ownership check because the id itself is the credential, the same
 * trust model as an emailed magic link.
 *
 * A week-old cap matches the local draft's own expiry in try-engagement.ts,
 * so a very old email link doesn't dangle expecting a draft that would have
 * expired anyway had it stayed local.
 */
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getPopupLeadDraft(id: string): Promise<{ draft?: SopDraft }> {
  if (!UUID_RE.test(id)) return {};

  const admin = getAdminClient();
  const { data, error } = await admin
    .from("popup_leads")
    .select("draft, created_at")
    .eq("id", id)
    .maybeSingle();

  if (error || !data?.draft) return {};
  if (Date.now() - new Date(data.created_at).getTime() > MAX_AGE_MS) return {};

  return { draft: data.draft as unknown as SopDraft };
}
