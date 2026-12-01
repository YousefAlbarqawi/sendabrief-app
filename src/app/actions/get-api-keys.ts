"use server";

import { createClient } from "@/lib/supabase/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { getWorkspace } from "@/app/actions/get-workspace";
import { getMemberContext } from "@/lib/get-member-context";
import { getPlanLimits } from "@/lib/plan-gates";
import type { PlanTier } from "@/types/supabase";

export interface ApiKeyRecord {
  id: string;
  name: string;
  keyPrefix: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

export interface GetApiKeysResult {
  error?: string;
  keys?: ApiKeyRecord[];
}

export async function getApiKeys(): Promise<GetApiKeysResult> {
  const wsResult = await getWorkspace();
  if (wsResult.error || !wsResult.workspace) {
    return { error: wsResult.error ?? "Could not load workspace." };
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };
  const ctx = await getMemberContext(wsResult.workspace.id, user.id);
  if (!ctx?.canUseApi) return { error: "You don't have permission to view API keys." };

  // Same gate as createApiKey. revokeApiKey is deliberately left ungated so a
  // downgraded workspace can still retire its old keys.
  if (!getPlanLimits((wsResult.workspace.plan ?? "free") as PlanTier).apiAccess) {
    return { error: "API access is available on the Sendabrief Pro plan." };
  }

  const admin = getAdminClient();

  const { data, error } = await admin
    .from("api_keys")
    .select("id, name, key_prefix, created_at, last_used_at, revoked_at")
    .eq("workspace_id", wsResult.workspace.id)
    .order("created_at", { ascending: false });

  if (error) return { error: "Failed to load keys." };

  const keys: ApiKeyRecord[] = (data ?? []).map((row: Record<string, unknown>) => ({
    id:          row.id as string,
    name:        row.name as string,
    keyPrefix:   row.key_prefix as string,
    createdAt:   row.created_at as string,
    lastUsedAt:  (row.last_used_at as string | null) ?? null,
    revokedAt:   (row.revoked_at as string | null) ?? null,
  }));

  return { keys };
}
