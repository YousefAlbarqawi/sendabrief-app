"use server";

import { createClient } from "@/lib/supabase/server";
import { getAuthedUser } from "@/lib/require-auth";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext, getVisibleSopIds } from "@/lib/get-member-context";
import { getAdminClient } from "@/lib/supabase/admin";

/** Source SOP id -> the SOPs it links to. */
export type WorkspaceSopLinkMap = Record<string, string[]>;

export interface GetWorkspaceSopLinksResult {
  links?: WorkspaceSopLinkMap;
  error?: string;
}

/**
 * Every SOP-to-SOP link in the workspace, as an adjacency map.
 *
 * Small by nature (one row per link, not per step), and needed whole rather
 * than per SOP: the client-sharing screen has to answer "does this selection
 * of SOPs reach outside itself?" as the selection changes, which would
 * otherwise be a round trip per checkbox.
 */
export async function getWorkspaceSopLinks(): Promise<GetWorkspaceSopLinksResult> {
  const supabase = await createClient();

  const user = await getAuthedUser();
  if (!user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx) return { error: "Could not determine workspace." };

  const admin = getAdminClient();
  const { data: rows } = await admin
    .from("sop_links")
    .select("source_sop_id, target_sop_id")
    .eq("workspace_id", workspaceId);

  // Team-scoped members only learn about links between SOPs they can already
  // see, in either direction.
  const visibleSopIds = await getVisibleSopIds(ctx);
  const visible = visibleSopIds === null ? null : new Set(visibleSopIds);

  const links: WorkspaceSopLinkMap = {};
  for (const row of rows ?? []) {
    if (visible && (!visible.has(row.source_sop_id) || !visible.has(row.target_sop_id))) continue;
    (links[row.source_sop_id] ??= []).push(row.target_sop_id);
  }
  return { links };
}
