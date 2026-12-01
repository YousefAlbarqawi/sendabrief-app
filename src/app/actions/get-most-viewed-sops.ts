"use server";

/**
 * Task 22 - SOP Coverage (dashboard widget)
 *
 * Returns up to 5 SOPs with acknowledgement coverage data:
 *   confirmedCount - members who confirmed the current content_version
 *   staleCount     - members who confirmed an older version (SOP updated since)
 *
 * Sorted by confirmedCount ascending (least confirmed first = biggest gaps first).
 * Only available on Sendabrief Pro (sopAnalytics gate).
 */

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { getWorkspace } from "@/app/actions/get-workspace";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext, getVisibleSopIds } from "@/lib/get-member-context";
import { getPlanLimits } from "@/lib/plan-gates";
import type { Database } from "@/types/supabase";

function adminClient() {
  return createSupabaseClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

export interface MostViewedSop {
  id: string;
  title: string;
  contentVersion: number;
  /** Members who confirmed the current version */
  confirmedCount: number;
  /** Members who confirmed an older version (SOP updated since their ack) */
  staleCount: number;
  /** Total workspace members */
  totalMembers: number;
}

export interface MostViewedSopsResult {
  sops: MostViewedSop[];
  totalMembers: number;
  upgradeRequired?: boolean;
  error?: string;
}

export async function getMostViewedSops(): Promise<MostViewedSopsResult> {
  const { workspace } = await getWorkspace();
  const plan = workspace?.plan ?? "free";

  if (!getPlanLimits(plan).sopAnalytics) {
    return { sops: [], totalMembers: 0, upgradeRequired: true };
  }

  const supabase = await createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return { sops: [], totalMembers: 0, error: "Not authenticated." };

  const admin = adminClient();
  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { sops: [], totalMembers: 0, error: "Could not determine workspace." };

  // Total member count
  const { count: memberCount, error: mcErr } = await admin
    .from("workspace_members")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", workspaceId);

  if (mcErr) return { sops: [], totalMembers: 0, error: "Failed to count members." };
  const totalMembers = memberCount ?? 0;

  const memberCtx = await getMemberContext(workspaceId, user.id);
  if (!memberCtx) return { sops: [], totalMembers, error: "Could not determine workspace." };
  const visibleSopIds = await getVisibleSopIds(memberCtx);
  if (visibleSopIds !== null && visibleSopIds.length === 0) {
    return { sops: [], totalMembers };
  }

  // Fetch all SOPs - need id, title, content_version
  let sopQuery = supabase
    .from("sops")
    .select("id, title, content_version")
    .eq("workspace_id", workspaceId)
    .order("updated_at", { ascending: false });
  if (visibleSopIds !== null) {
    sopQuery = sopQuery.in("id", visibleSopIds);
  }
  const { data: sopRows, error: sopErr } = await sopQuery;

  if (sopErr || !sopRows || sopRows.length === 0) {
    return { sops: [], totalMembers };
  }

  // Fetch all acknowledgements for this workspace
  const { data: ackRows, error: ackErr } = await admin
    .from("sop_acknowledgements")
    .select("sop_id, user_id, content_version")
    .eq("workspace_id", workspaceId);

  if (ackErr) return { sops: [], totalMembers, error: "Failed to load acknowledgements." };

  // Build: sop_id → Map<user_id, acknowledged_content_version>
  const ackMap = new Map<string, Map<string, number>>();
  for (const row of ackRows ?? []) {
    if (!ackMap.has(row.sop_id)) ackMap.set(row.sop_id, new Map());
    ackMap.get(row.sop_id)!.set(row.user_id, row.content_version);
  }

  // Compute confirmed + stale counts per SOP
  const sops: MostViewedSop[] = sopRows
    .map((s) => {
      const userAcks = ackMap.get(s.id);
      let confirmedCount = 0;
      let staleCount = 0;

      if (userAcks) {
        for (const ackedVersion of Array.from(userAcks.values())) {
          if (ackedVersion >= s.content_version) confirmedCount++;
          else staleCount++;
        }
      }

      return {
        id: s.id,
        title: s.title,
        contentVersion: s.content_version,
        confirmedCount,
        staleCount,
        totalMembers,
      };
    })
    // Sort: least confirmed first (gaps first), break ties by most stale
    .sort((a, b) =>
      a.confirmedCount !== b.confirmedCount
        ? a.confirmedCount - b.confirmedCount
        : b.staleCount - a.staleCount
    )
    .slice(0, 5);

  return { sops, totalMembers };
}
