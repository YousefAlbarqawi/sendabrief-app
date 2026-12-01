"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getWorkspace } from "@/app/actions/get-workspace";
import { getPlanLimits } from "@/lib/plan-gates";
import { getAdminClient } from "@/lib/supabase/admin";

export interface GetRunInsightsResult {
  totalRuns?: number;
  completedRuns?: number;
  /** Count of abandoned (not completed) runs, bucketed by how many steps they got through. */
  dropOffBySteps?: { stepsCompleted: number; count: number }[];
  error?: string;
  upgradeRequired?: boolean;
}

/** Per-SOP completion/drop-off rollup from "Start" walkthrough sessions -
 *  the same mechanic Tango's guide-level completion graph confirms, applied
 *  to Sendabrief's existing run-mode step checklist. */
export async function getRunInsights(sopId: string): Promise<GetRunInsightsResult> {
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

  const admin = getAdminClient();
  const { data: runs, error } = await admin
    .from("sop_run_events")
    .select("steps_completed, completed")
    .eq("sop_id", sopId)
    .eq("workspace_id", workspaceId);

  if (error) return { error: "Failed to load run insights." };

  const rows = runs ?? [];
  const completedRuns = rows.filter((r) => r.completed).length;

  const dropOffCounts = new Map<number, number>();
  for (const row of rows) {
    if (row.completed) continue;
    dropOffCounts.set(row.steps_completed, (dropOffCounts.get(row.steps_completed) ?? 0) + 1);
  }

  const dropOffBySteps = Array.from(dropOffCounts.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([stepsCompleted, count]) => ({ stepsCompleted, count }));

  return {
    totalRuns: rows.length,
    completedRuns,
    dropOffBySteps,
  };
}
