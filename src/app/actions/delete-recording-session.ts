"use server";

import { createClient } from "@/lib/supabase/server";
import { getAuthedUser } from "@/lib/require-auth";

export interface DeleteRecordingSessionResult {
  ok: boolean;
  error?: string;
}

/** Discards an uploaded-but-not-yet-saved recording session, e.g. when the
 *  user cancels the title/description prompt or starts over in the editor
 *  instead of finishing the SOP. */
export async function deleteRecordingSession(sessionId: string): Promise<DeleteRecordingSessionResult> {
  const user = await getAuthedUser();
  if (!user) return { ok: false, error: "Not authenticated." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("recording_sessions")
    .delete()
    .eq("id", sessionId)
    .eq("user_id", user.id);

  if (error) return { ok: false, error: "Failed to discard the recording session." };
  return { ok: true };
}
