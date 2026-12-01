"use server";

import { randomUUID } from "crypto";
import { createClient } from "@/lib/supabase/server";
import { getAuthedUser } from "@/lib/require-auth";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext, getVisibleSopIds } from "@/lib/get-member-context";
import { getAdminClient } from "@/lib/supabase/admin";
import { getPlanLimits } from "@/lib/plan-gates";

export interface ShareLinkedSopsResult {
  /** How many SOPs were given a share link by this call. */
  shared?: number;
  error?: string;
}

/**
 * Issues share links for SOPs that the SOP being shared links to.
 *
 * Deliberately an explicit action rather than something that happens when a
 * share link is created: publishing one procedure must never quietly publish
 * the others it mentions. The author is shown exactly which SOPs this covers
 * and presses the button themselves.
 *
 * Already-shared SOPs keep their existing token, so a token nobody meant to
 * rotate is never rotated (that would break links already handed out).
 */
export async function shareLinkedSops(sopIds: string[]): Promise<ShareLinkedSopsResult> {
  if (sopIds.length === 0) return { shared: 0 };

  const supabase = await createClient();

  const user = await getAuthedUser();
  if (!user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx?.canShareWithClients) {
    return { error: "You don't have permission to share these SOPs." };
  }

  const admin = getAdminClient();
  const { data: workspaceRow } = await admin
    .from("workspaces")
    .select("plan")
    .eq("id", workspaceId)
    .single();
  if (!getPlanLimits(workspaceRow?.plan ?? "free").shareLinks) {
    return { error: "Share links are not available on this plan." };
  }

  // Same visibility rule as sharing one SOP: a team-scoped member cannot
  // publish a SOP they cannot open, even by way of a link from one they can.
  const visibleSopIds = await getVisibleSopIds(ctx);
  const requested =
    visibleSopIds === null ? sopIds : sopIds.filter((id) => visibleSopIds.includes(id));
  if (requested.length === 0) return { shared: 0 };

  const { data: rows } = await admin
    .from("sops")
    .select("id, share_token")
    .eq("workspace_id", workspaceId)
    .in("id", requested);

  const needsToken = (rows ?? []).filter((row) => !row.share_token);
  if (needsToken.length === 0) return { shared: 0 };

  for (const row of needsToken) {
    const { error } = await admin
      .from("sops")
      .update({ share_token: randomUUID() })
      .eq("id", row.id)
      .eq("workspace_id", workspaceId);
    if (error) {
      console.error("[share-linked-sops]", error);
      return { error: "Could not share every linked SOP. Please try again." };
    }
  }

  return { shared: needsToken.length };
}
