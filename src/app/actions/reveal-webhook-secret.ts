"use server";

import { createClient } from "@/lib/supabase/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { getWorkspace } from "@/app/actions/get-workspace";
import { getMemberContext } from "@/lib/get-member-context";
import { getPlanLimits } from "@/lib/plan-gates";

export interface RevealWebhookSecretResult {
  error?: string;
  secret?: string;
}

/**
 * Unlike API keys (only ever known via a one-way hash), a webhook secret must
 * remain retrievable so the workspace can (re)configure signature
 * verification on their receiving endpoint - so it's stored in plaintext and
 * fetched on demand here, gated behind the same canUseApi permission.
 */
export async function revealWebhookSecret(id: string): Promise<RevealWebhookSecretResult> {
  if (!id) return { error: "Webhook ID is required." };

  const wsResult = await getWorkspace();
  if (wsResult.error || !wsResult.workspace) {
    return { error: wsResult.error ?? "Could not load workspace." };
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };
  const ctx = await getMemberContext(wsResult.workspace.id, user.id);
  if (!ctx?.canUseApi) return { error: "You don't have permission to view this secret." };
  if (!getPlanLimits(wsResult.workspace.plan).webhooks) {
    return { error: "Webhooks are available on the Sendabrief Pro plan." };
  }

  const admin = getAdminClient();
  const { data, error } = await admin
    .from("webhooks")
    .select("secret")
    .eq("id", id)
    .eq("workspace_id", wsResult.workspace.id)
    .single();

  if (error || !data) return { error: "Webhook not found." };
  return { secret: data.secret };
}
