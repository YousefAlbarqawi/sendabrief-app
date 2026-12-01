"use server";

import { createClient } from "@/lib/supabase/server";
import { getAuthedUser } from "@/lib/require-auth";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext, getVisibleSopIds } from "@/lib/get-member-context";
import { getAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/types/supabase";

export type SopRow = Database["public"]["Tables"]["sops"]["Row"];
export type SopTagSummary = { id: string; name: string };
export type SopWithTags = SopRow & { tags: SopTagSummary[] };

export interface GetSopsResult {
  sops?: SopWithTags[];
  error?: string;
}

export async function getSops(): Promise<GetSopsResult> {
  const supabase = await createClient();

  const user = await getAuthedUser();
  if (!user) {
    return { error: "Not authenticated." };
  }

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) {
    return { error: "Could not determine workspace." };
  }

  const memberCtx = await getMemberContext(workspaceId, user.id);
  if (!memberCtx) {
    return { error: "Could not determine workspace." };
  }
  const visibleSopIds = await getVisibleSopIds(memberCtx);

  let query = supabase
    .from("sops")
    .select("*")
    .eq("workspace_id", workspaceId)
    .order("updated_at", { ascending: false });

  if (visibleSopIds !== null) {
    if (visibleSopIds.length === 0) return { sops: [] };
    query = query.in("id", visibleSopIds);
  }

  const { data, error: fetchError } = await query;

  if (fetchError) {
    return { error: "Failed to load SOPs." };
  }

  const sops = data ?? [];
  const tagsBySopId = await getTagsBySopId(sops.map((sop) => sop.id));

  return {
    sops: sops.map((sop) => ({ ...sop, tags: tagsBySopId.get(sop.id) ?? [] })),
  };
}

async function getTagsBySopId(sopIds: string[]): Promise<Map<string, SopTagSummary[]>> {
  const map = new Map<string, SopTagSummary[]>();
  if (sopIds.length === 0) return map;

  const admin = getAdminClient();
  const { data: rows } = await admin
    .from("sop_tags")
    .select("sop_id, tags(id, name)")
    .in("sop_id", sopIds);

  for (const row of rows ?? []) {
    const tag = row.tags as unknown as SopTagSummary | null;
    if (!tag) continue;
    const list = map.get(row.sop_id) ?? [];
    list.push(tag);
    map.set(row.sop_id, list);
  }
  return map;
}
