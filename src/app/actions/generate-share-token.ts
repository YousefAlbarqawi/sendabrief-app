"use server";

import { createClient } from "@/lib/supabase/server";
import { getWorkspace } from "@/app/actions/get-workspace";
import { getMemberContext, getVisibleSopIds } from "@/lib/get-member-context";
import { getPlanLimits } from "@/lib/plan-gates";
import { randomUUID } from "crypto";
import type { PlanTier } from "@/types/supabase";

export interface GenerateShareTokenResult {
  shareToken?: string;
  error?: string;
  upgradeRequired?: true;
  requiredPlan?: PlanTier;
}

export async function generateShareToken(
  sopId: string
): Promise<GenerateShareTokenResult> {
  const workspaceResult = await getWorkspace();
  if (workspaceResult.error || !workspaceResult.workspace) {
    return { error: workspaceResult.error ?? "Could not load workspace." };
  }
  const workspace = workspaceResult.workspace;
  const plan = workspace.plan as PlanTier;
  const limits = getPlanLimits(plan);

  if (!limits.shareLinks) {
    return { error: "upgrade_required", upgradeRequired: true, requiredPlan: "pro" };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Not authenticated." };
  }

  const ctx = await getMemberContext(workspace.id, user.id);
  if (!ctx?.canShareWithClients) {
    return { error: "You don't have permission to share this SOP." };
  }

  // A SOP can only be shared if it belongs to this workspace and, for
  // team-scoped members, is visible to their team(s).
  const visibleSopIds = await getVisibleSopIds(ctx);
  if (visibleSopIds !== null && !visibleSopIds.includes(sopId)) {
    return { error: "SOP not found." };
  }

  const token = randomUUID();

  const { error } = await supabase
    .from("sops")
    .update({ share_token: token })
    .eq("id", sopId)
    .eq("workspace_id", workspace.id);

  if (error) {
    console.error("[generate-share-token] Supabase error:", error);
    return { error: `Failed to generate share link: ${error.message}` };
  }

  return { shareToken: token };
}
