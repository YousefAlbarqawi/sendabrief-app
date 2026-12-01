"use server";

import { createHash, randomBytes } from "crypto";
import { createClient } from "@/lib/supabase/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { getWorkspace } from "@/app/actions/get-workspace";
import { getMemberContext } from "@/lib/get-member-context";
import { MAX_ACTIVE_API_KEYS } from "@/lib/api-constants";
import { getPlanLimits } from "@/lib/plan-gates";
import type { PlanTier } from "@/types/supabase";

export interface CreateApiKeyResult {
  error?: string;
  /** Full raw key - shown ONCE to the user, never stored. */
  rawKey?: string;
  id?: string;
  name?: string;
  keyPrefix?: string;
  createdAt?: string;
}

export async function createApiKey(name: string): Promise<CreateApiKeyResult> {
  const trimmedName = name.trim();
  if (!trimmedName) return { error: "Key name is required." };
  if (trimmedName.length > 80) return { error: "Name must be 80 characters or fewer." };

  // ── Gate: Pro only ────────────────────────────────────────────────────
  const wsResult = await getWorkspace();
  if (wsResult.error || !wsResult.workspace) {
    return { error: wsResult.error ?? "Could not load workspace." };
  }
  const workspace = wsResult.workspace;
  if (!getPlanLimits((workspace.plan ?? "free") as PlanTier).apiAccess) {
    return { error: "API access is available on the Sendabrief Pro plan." };
  }

  // ── Auth: owner/admin, or a member explicitly granted API access ───────
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };
  const ctx = await getMemberContext(workspace.id, user.id);
  if (!ctx?.canUseApi) {
    return { error: "You don't have permission to create API keys." };
  }

  // ── Enforce active-key cap ────────────────────────────────────────────
  const admin = getAdminClient();
  const { count, error: countErr } = await admin
    .from("api_keys")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", workspace.id)
    .is("revoked_at", null);

  if (countErr) return { error: "Failed to validate key count." };
  if ((count ?? 0) >= MAX_ACTIVE_API_KEYS) {
    return {
      error: `You have reached the limit of ${MAX_ACTIVE_API_KEYS} active API keys. Revoke an existing key before creating a new one.`,
    };
  }

  // ── Generate key ──────────────────────────────────────────────────────
  // Format: sb_<64 hex chars>  (32 random bytes → 64 hex = 67 chars total)
  const rawKey   = "sb_" + randomBytes(32).toString("hex");
  const keyHash  = createHash("sha256").update(rawKey).digest("hex");
  const keyPrefix = rawKey.slice(0, 12); // e.g. "sb_a1b2c3d4e5" - shown in the table

  // ── Persist ───────────────────────────────────────────────────────────
  const { data, error } = await admin
    .from("api_keys")
    .insert({
      workspace_id: workspace.id,
      name:         trimmedName,
      key_hash:     keyHash,
      key_prefix:   keyPrefix,
    })
    .select("id, name, key_prefix, created_at")
    .single();

  if (error || !data) {
    return { error: "Failed to create key. Please try again." };
  }

  return {
    rawKey,
    id:        data.id as string,
    name:      data.name as string,
    keyPrefix: data.key_prefix as string,
    createdAt: data.created_at as string,
  };
}
