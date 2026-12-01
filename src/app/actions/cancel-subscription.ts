"use server";

import { createClient } from "@supabase/supabase-js";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { createClient as createServerClient } from "@/lib/supabase/server";

function adminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

export interface CancelSubscriptionResult {
  success: boolean;
  endsAt?: string | null;
  /** True when Pro access was revoked immediately (cancelled mid-trial, never charged) rather than kept until endsAt. */
  immediate?: boolean;
  error?: string;
}

/**
 * Cancels the Lemon Squeezy subscription for the current workspace.
 * Lemon Squeezy will fire a `subscription_cancelled` webhook which sets
 * `plan_expires_at` in the DB. This action also optimistically updates the
 * local workspace row so the UI reflects the cancellation immediately.
 *
 * Cancelling mid-trial revokes Pro access right away instead of granting the
 * remaining trial days - no charge was ever taken, so there's no "period
 * already paid for" to honor, and this matches Stripe's own default
 * cancellation behavior (immediate unless configured otherwise). A genuine
 * paid-period cancellation still keeps access through the period paid for.
 */
export async function cancelSubscription(): Promise<CancelSubscriptionResult> {
  const supabase = await createServerClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return { success: false, error: "Not authenticated" };
  }

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) {
    return { success: false, error: "No active workspace" };
  }

  // Fetch the workspace to get subscription ID and verify ownership
  const db = adminClient();
  const { data: workspace, error: wsError } = await db
    .from("workspaces")
    .select("lemonsqueezy_subscription_id, plan, owner_id, trial_ends_at")
    .eq("id", workspaceId)
    .single();

  if (wsError || !workspace) {
    return { success: false, error: "Workspace not found" };
  }

  if (workspace.owner_id !== user.id) {
    return { success: false, error: "Only the workspace owner can cancel the subscription" };
  }

  if (!workspace.lemonsqueezy_subscription_id) {
    return { success: false, error: "No active subscription found" };
  }

  if (workspace.plan === "free") {
    return { success: false, error: "No paid subscription to cancel" };
  }

  const wasStillOnTrial = workspace.trial_ends_at
    ? new Date(workspace.trial_ends_at) > new Date()
    : false;
  console.log(
    `[cancel-subscription] workspace=${workspaceId} trial_ends_at=${workspace.trial_ends_at ?? "null"} wasStillOnTrial=${wasStillOnTrial}`
  );

  const testMode = process.env.LS_TEST_MODE === "1";
  const apiKey = testMode
    ? (process.env.LS_API_KEY_TEST ?? process.env.LS_API_KEY)
    : process.env.LS_API_KEY;

  if (!apiKey) {
    console.error("[cancel-subscription] LS_API_KEY not configured");
    return { success: false, error: "Billing API not configured" };
  }

  // Call Lemon Squeezy REST API to cancel
  const lsResponse = await fetch(
    `https://api.lemonsqueezy.com/v1/subscriptions/${workspace.lemonsqueezy_subscription_id}`,
    {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/vnd.api+json",
        "Content-Type": "application/vnd.api+json",
      },
    }
  );

  if (!lsResponse.ok) {
    let detail = lsResponse.statusText;
    try {
      const body = await lsResponse.json() as { errors?: Array<{ detail?: string }> };
      detail = body.errors?.[0]?.detail ?? detail;
    } catch {
      // ignore JSON parse errors
    }
    console.error("[cancel-subscription] LS API error:", lsResponse.status, detail);
    return { success: false, error: `Cancellation failed: ${detail}` };
  }

  // Parse ends_at from the LS response
  let endsAt: string | null = null;
  try {
    const body = await lsResponse.json() as {
      data?: { attributes?: { ends_at?: string | null } };
    };
    endsAt = body.data?.attributes?.ends_at ?? null;
  } catch {
    // non-fatal - webhook will update DB anyway
  }

  // Optimistically update the DB so the UI reflects the cancellation
  // immediately. The webhook will also fire and confirm this write.
  if (wasStillOnTrial) {
    // lemonsqueezy_subscription_id is cleared, not left in place: a dead
    // subscription id on a free-plan workspace makes hasSub (billing UI),
    // this same guard above, and changeSubscriptionPlan() all believe
    // there's a live subscription to act on - sending the next upgrade
    // attempt into a "No paid subscription to change" dead end instead of
    // a fresh checkout.
    await db
      .from("workspaces")
      .update({ plan: "free", plan_expires_at: null, trial_ends_at: null, lemonsqueezy_subscription_id: null })
      .eq("id", workspaceId);
  } else if (endsAt) {
    await db
      .from("workspaces")
      .update({ plan_expires_at: endsAt })
      .eq("id", workspaceId);
  }

  return { success: true, endsAt: wasStillOnTrial ? null : endsAt, immediate: wasStillOnTrial };
}
