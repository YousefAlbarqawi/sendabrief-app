"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getAdminClient } from "@/lib/supabase/admin";

export interface LogRunEventResult {
  success?: boolean;
  error?: string;
}

/** Logs one "Start" walkthrough session's outcome - how many steps were
 *  checked off, and whether it was finished - the linear-guide analog to
 *  Tango's step-level completion/drop-off graph. */
export async function logRunEvent(
  sopId: string,
  totalSteps: number,
  stepsCompleted: number,
  completed: boolean
): Promise<LogRunEventResult> {
  if (totalSteps <= 0) return {};

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return {};

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return {};

  const admin = getAdminClient();
  const { error } = await admin.from("sop_run_events").insert({
    sop_id: sopId,
    workspace_id: workspaceId,
    member_id: user.id,
    total_steps: totalSteps,
    steps_completed: Math.min(stepsCompleted, totalSteps),
    completed,
  });

  if (error) return { error: "Failed to log run event." };
  return { success: true };
}
