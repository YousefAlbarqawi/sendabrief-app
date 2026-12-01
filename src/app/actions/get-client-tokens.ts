"use server";

import { createClient } from "@/lib/supabase/server";
import { getWorkspace } from "@/app/actions/get-workspace";
import { getMemberContext } from "@/lib/get-member-context";
import type { Database } from "@/types/supabase";

export type ClientTokenRow = Database["public"]["Tables"]["client_access_tokens"]["Row"] & {
  /** SOP ids this token is scoped to. Empty array means unscoped (all workspace SOPs). */
  scopedSopIds: string[];
};

export interface GetClientTokensResult {
  tokens?: ClientTokenRow[];
  error?: string;
}

export async function getClientTokens(): Promise<GetClientTokensResult> {
  const workspaceResult = await getWorkspace();
  if (workspaceResult.error || !workspaceResult.workspace) {
    return { error: workspaceResult.error ?? "Workspace not found." };
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };
  const ctx = await getMemberContext(workspaceResult.workspace.id, user.id);
  if (!ctx?.canShareWithClients) {
    return { error: "You don't have permission to view client links." };
  }

  const { data, error } = await supabase
    .from("client_access_tokens")
    .select("*")
    .eq("workspace_id", workspaceResult.workspace.id)
    .is("revoked_at", null)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("[get-client-tokens]", error);
    return { error: error.message };
  }

  const tokens = data ?? [];
  if (tokens.length === 0) return { tokens: [] };

  const { data: scopeRows } = await supabase
    .from("client_access_token_sops")
    .select("client_access_token_id, sop_id")
    .in("client_access_token_id", tokens.map((t) => t.id));

  const scopeByToken = new Map<string, string[]>();
  for (const row of scopeRows ?? []) {
    const list = scopeByToken.get(row.client_access_token_id) ?? [];
    list.push(row.sop_id);
    scopeByToken.set(row.client_access_token_id, list);
  }

  return {
    tokens: tokens.map((t) => ({ ...t, scopedSopIds: scopeByToken.get(t.id) ?? [] })),
  };
}
