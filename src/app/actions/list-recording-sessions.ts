"use server";

import { createClient } from "@/lib/supabase/server";
import { getAuthedUser } from "@/lib/require-auth";
import type { SopStep } from "@/types/supabase";

export interface GetRecordingSessionResult {
  title?: string;
  steps?: SopStep[];
  error?: string;
}

/** Fetches full step data for one session so the web app can build a SopDraft. */
export async function getRecordingSession(sessionId: string): Promise<GetRecordingSessionResult> {
  const user = await getAuthedUser();
  if (!user) return { error: "Not authenticated." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("recording_sessions")
    .select("id, title, steps, user_id")
    .eq("id", sessionId)
    .eq("user_id", user.id)
    .single();

  if (error || !data) return { error: "Capture session not found." };

  await supabase
    .from("recording_sessions")
    .update({ imported_at: new Date().toISOString() })
    .eq("id", sessionId);

  return { title: data.title, steps: (data.steps as SopStep[]) ?? [] };
}
