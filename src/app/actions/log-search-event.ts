"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getAdminClient } from "@/lib/supabase/admin";

export interface LogSearchEventResult {
  eventId?: string;
  error?: string;
}

/** Logs a settled (debounced) library search query and its result count -
 *  the "zero-result" half of Whale's zero-result/no-click split. Fire-and-
 *  forget from the caller's perspective; the returned id lets a later click
 *  during the same query be attributed back to this event. */
export async function logSearchEvent(query: string, resultCount: number): Promise<LogSearchEventResult> {
  const trimmed = query.trim();
  if (!trimmed) return {};

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return {};

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return {};

  const admin = getAdminClient();
  const { data, error } = await admin
    .from("sop_search_events")
    .insert({
      workspace_id: workspaceId,
      member_id: user.id,
      query: trimmed.slice(0, 200),
      result_count: resultCount,
    })
    .select("id")
    .single();

  if (error || !data) return { error: "Failed to log search event." };
  return { eventId: data.id };
}
