"use server";

/**
 * Mark as Read - SOP acknowledgement
 *
 * Upserts a row in sop_acknowledgements for the current user + sop_id,
 * capturing the SOP's current content_version at time of confirmation.
 *
 * Called when a user clicks "Mark as read" on the SOP detail page.
 * Uses ON CONFLICT DO UPDATE so repeated clicks simply refresh the timestamp.
 */

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getWorkspace } from "@/app/actions/get-workspace";
import { getPlanLimits } from "@/lib/plan-gates";
import { dispatchWebhookEvent } from "@/lib/webhooks";

export interface AcknowledgeSopResult {
  acknowledgedAt?: string;
  contentVersion?: number;
  error?: string;
}

export async function acknowledgeSop(
  sopId: string
): Promise<AcknowledgeSopResult> {
  // Plan gate - acknowledgements are a Sendabrief Pro feature
  const { workspace } = await getWorkspace();
  if (!getPlanLimits(workspace?.plan ?? "free").sopAnalytics) {
    return { error: "Mark as Read is available on the Sendabrief Pro plan." };
  }

  const supabase = await createClient();

  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  // Read the SOP's current content_version - what we're acknowledging
  const { data: sop, error: sopErr } = await supabase
    .from("sops")
    .select("content_version")
    .eq("id", sopId)
    .eq("workspace_id", workspaceId as string)
    .single();

  if (sopErr || !sop) return { error: "SOP not found." };

  const now = new Date().toISOString();

  // Upsert - unique constraint on (sop_id, user_id)
  const { error: upsertErr } = await supabase
    .from("sop_acknowledgements")
    .upsert(
      {
        sop_id: sopId,
        workspace_id: workspaceId as string,
        user_id: user.id,
        acknowledged_at: now,
        content_version: sop.content_version,
      },
      { onConflict: "sop_id,user_id" }
    );

  if (upsertErr) return { error: "Failed to save acknowledgement." };

  void dispatchWebhookEvent(workspaceId as string, "sop.acknowledged", {
    sop_id: sopId,
    user_id: user.id,
    content_version: sop.content_version,
  });

  return { acknowledgedAt: now, contentVersion: sop.content_version };
}
