"use server";

import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";

export interface SkipOnboardingResult {
  error?: string;
}

export async function skipOnboarding(): Promise<SkipOnboardingResult> {
  const supabase = await createClient();

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  // Admin client required - RLS only allows updating the workspace my_workspace_id()
  // returns, which silently skips updates when the user has switched workspaces.
  const admin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const { error } = await admin
    .from("workspaces")
    .update({ onboarding_skipped: true })
    .eq("id", workspaceId)
    .eq("owner_id", user.id);

  if (error) return { error: "Failed to update onboarding state." };

  return {};
}
