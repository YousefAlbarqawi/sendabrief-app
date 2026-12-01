"use server";

import { createClient } from "@/lib/supabase/server";
import { getAdminClient } from "@/lib/supabase/admin";

export interface MarkSearchEventClickedResult {
  success?: boolean;
  error?: string;
}

/** Attaches a click to a previously-logged search event - the "no-click"
 *  half of Whale's zero-result/no-click split: a query with results that
 *  never gets marked clicked means the result existed but didn't match intent. */
export async function markSearchEventClicked(eventId: string, sopId: string): Promise<MarkSearchEventClickedResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return {};

  const admin = getAdminClient();
  const { error } = await admin
    .from("sop_search_events")
    .update({ clicked_sop_id: sopId })
    .eq("id", eventId)
    .eq("member_id", user.id);

  if (error) return { error: "Failed to record click." };
  return { success: true };
}
