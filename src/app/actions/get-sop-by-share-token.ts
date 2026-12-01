"use server";

import { createClient } from "@/lib/supabase/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { getPlanLimits } from "@/lib/plan-gates";
import { resolveStepsWithLinks } from "@/lib/resolve-sop-content-links";
import type { SopStep, SopDefinition, InputType, PlanTier } from "@/types/supabase";
import type { SharedSopTranslation } from "@/lib/shared-sop-translation";

export interface SharedSopRow {
  id: string;
  title: string;
  trigger: string | null;
  steps: SopStep[];
  roles: string[];
  notes: string | null;
  definitions: SopDefinition[];
  input_type: InputType;
  unattached_media: string[];
  created_at: string;
  updated_at: string;
  translations: SharedSopTranslation[];
}

interface GetSharedSopResult {
  sop?: SharedSopRow;
  /**
   * Whether the owning workspace's plan still includes embeds. The /embed
   * route checks this rather than trusting the token: share links are a Free
   * feature, embedding the same token in an iframe is not, so a Free
   * workspace's own share token must not render as an embed.
   */
  embedsAllowed?: boolean;
  error?: string;
}

/**
 * Which public surface is asking. Only affects where SOP links inside the
 * content point: a share link sends the reader to the target's own share
 * page, an embed keeps them inside the iframe.
 */
export type SharedSopSurface = "share" | "embed";

export async function getSopByShareToken(
  token: string,
  surface: SharedSopSurface = "share"
): Promise<GetSharedSopResult> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("sops")
    .select("id, workspace_id, title, trigger, steps, roles, notes, definitions, input_type, unattached_media, created_at, updated_at")
    .eq("share_token", token)
    .single();

  if (error || !data) {
    return { error: "SOP not found." };
  }

  // Plan is read with the admin client: this runs for signed-out visitors, and
  // the anon role can't select from workspaces.
  const { data: workspaceRow } = await getAdminClient()
    .from("workspaces")
    .select("plan")
    .eq("id", data.workspace_id)
    .maybeSingle();
  const limits = getPlanLimits((workspaceRow?.plan ?? "free") as PlanTier);

  // Published translations are readable by the anon client thanks to the
  // "public can view published translations for shared sops" RLS policy
  // (only applies when the SOP itself has a non-null share_token, which is
  // already guaranteed here). Withheld on a plan without translations, so a
  // workspace that downgrades stops serving translated copies publicly.
  const { data: translations } = limits.translations
    ? await supabase
        .from("sop_translations")
        .select("locale, title, trigger, steps, roles, notes, definitions")
        .eq("sop_id", data.id)
        .eq("status", "published")
    : { data: [] };

  // A SOP link inside this content only resolves if its target carries its
  // own share token. Anything else renders as plain text: auto-publishing a
  // linked SOP would put a document the owner never shared on the internet.
  const steps = await resolveStepsWithLinks(data.steps as SopStep[], {
    kind: surface,
    workspaceId: data.workspace_id,
  });

  // workspace_id is read for the plan lookup above but deliberately not
  // returned: this payload is rendered for signed-out visitors.
  const sopRow: Record<string, unknown> = { ...data, steps };
  delete sopRow.workspace_id;

  return {
    sop: { ...(sopRow as unknown as Omit<SharedSopRow, "translations">), translations: translations ?? [] },
    embedsAllowed: limits.embeds,
  };
}
