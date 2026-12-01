"use server";

import { createClient } from "@supabase/supabase-js";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";

function adminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

export interface ChangePlanResult {
  success: boolean;
  error?: string;
}

/**
 * Changes an existing Lemon Squeezy subscription to a different variant (plan).
 * Works for both upgrades and downgrades.
 * LS handles proration automatically - upgrades charge immediately,
 * downgrades take effect at the next billing period.
 * The subscription_updated webhook will fire and update workspaces.plan in the DB.
 */
export async function changeSubscriptionPlan(
  newVariantId: string
): Promise<ChangePlanResult> {
  const supabase = await createServerClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { success: false, error: "Not authenticated" };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { success: false, error: "No active workspace" };

  const db = adminClient();
  const { data: workspace, error: wsError } = await db
    .from("workspaces")
    .select("lemonsqueezy_subscription_id, plan, owner_id")
    .eq("id", workspaceId)
    .single();

  if (wsError || !workspace) return { success: false, error: "Workspace not found" };
  if (workspace.owner_id !== user.id) return { success: false, error: "Only the workspace owner can change the plan" };
  if (!workspace.lemonsqueezy_subscription_id) return { success: false, error: "No active subscription found" };
  if (workspace.plan === "free") return { success: false, error: "No paid subscription to change" };

  const testMode = process.env.LS_TEST_MODE === "1";
  const apiKey = testMode
    ? (process.env.LS_API_KEY_TEST ?? process.env.LS_API_KEY)
    : process.env.LS_API_KEY;

  if (!apiKey) {
    console.error("[change-plan] LS_API_KEY not configured");
    return { success: false, error: "Billing API not configured" };
  }

  const lsResponse = await fetch(
    `https://api.lemonsqueezy.com/v1/subscriptions/${workspace.lemonsqueezy_subscription_id}`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/vnd.api+json",
        "Content-Type": "application/vnd.api+json",
      },
      body: JSON.stringify({
        data: {
          type: "subscriptions",
          id: String(workspace.lemonsqueezy_subscription_id),
          attributes: { variant_id: Number(newVariantId) },
        },
      }),
    }
  );

  if (!lsResponse.ok) {
    let detail = lsResponse.statusText;
    try {
      const body = await lsResponse.json() as { errors?: Array<{ detail?: string }> };
      detail = body.errors?.[0]?.detail ?? detail;
    } catch { /* ignore */ }
    console.error("[change-plan] LS API error:", lsResponse.status, detail);
    return { success: false, error: `Plan change failed: ${detail}` };
  }

  return { success: true };
}
