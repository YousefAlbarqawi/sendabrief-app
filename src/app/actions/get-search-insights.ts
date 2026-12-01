"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getWorkspace } from "@/app/actions/get-workspace";
import { getPlanLimits } from "@/lib/plan-gates";
import { getAdminClient } from "@/lib/supabase/admin";

export interface TopFailedQuery {
  query: string;
  count: number;
}

export interface GetSearchInsightsResult {
  totalSearches?: number;
  zeroResultCount?: number;
  noClickCount?: number;
  topZeroResultQueries?: TopFailedQuery[];
  error?: string;
  upgradeRequired?: boolean;
}

const WINDOW_DAYS = 30;

/** Workspace-wide search-quality rollup over the last 30 days - Whale's
 *  zero-result vs. no-click split, plus the most common failed queries
 *  (a stronger design target than Guru's single "no results" bucket, per
 *  the confirmed vendor research). */
export async function getSearchInsights(): Promise<GetSearchInsightsResult> {
  const { workspace } = await getWorkspace();
  const plan = workspace?.plan ?? "free";
  if (!getPlanLimits(plan).sopAnalytics) {
    return { upgradeRequired: true };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx?.isOwnerOrAdmin) return { error: "Only the workspace owner or an admin can view search insights." };

  const admin = getAdminClient();
  const since = new Date(Date.now() - WINDOW_DAYS * 86_400_000).toISOString();

  const { data: events, error } = await admin
    .from("sop_search_events")
    .select("query, result_count, clicked_sop_id")
    .eq("workspace_id", workspaceId)
    .gte("created_at", since);

  if (error) return { error: "Failed to load search insights." };

  const rows = events ?? [];
  const zeroResultCounts = new Map<string, number>();
  let zeroResultCount = 0;
  let noClickCount = 0;

  for (const row of rows) {
    if (row.result_count === 0) {
      zeroResultCount += 1;
      const key = row.query.toLowerCase();
      zeroResultCounts.set(key, (zeroResultCounts.get(key) ?? 0) + 1);
    } else if (!row.clicked_sop_id) {
      noClickCount += 1;
    }
  }

  const topZeroResultQueries = Array.from(zeroResultCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([query, count]) => ({ query, count }));

  return {
    totalSearches: rows.length,
    zeroResultCount,
    noClickCount,
    topZeroResultQueries,
  };
}
