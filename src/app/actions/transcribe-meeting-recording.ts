"use server";

/**
 * Transcribes a meeting recording the user uploaded manually (a paste of a
 * transcript, or an uploaded recording file). There is no OAuth pull from
 * Zoom/Google Meet/Teams - that path was removed; the UI just tells users
 * where to find their transcript/recording per platform.
 *
 * Reuses the sop-audio-uploads bucket from transcribe-voice-note.ts, but
 * scoped to a file the browser already uploaded to Storage (like
 * extract-document-sop.ts's flow) instead of a short in-app recording
 * passed straight through the server action body.
 */

import { createClient } from "@/lib/supabase/server";
import { getAuthedUser } from "@/lib/require-auth";
import { transcribeAudioBuffer } from "@/lib/groq-transcribe";
import { MAX_AUDIO_BYTES, megabytes } from "@/lib/upload-limits";

const BUCKET = "sop-audio-uploads";

export interface TranscribeMeetingRecordingResult {
  transcript?: string;
  error?: string;
}

export async function transcribeMeetingRecording(
  storageKey: string
): Promise<TranscribeMeetingRecordingResult> {
  const user = await getAuthedUser();
  if (!user) {
    return { error: "You must be signed in to do that." };
  }

  if (!storageKey.startsWith(`${user.id}/`)) {
    return { error: "Access denied." };
  }

  const supabase = await createClient();
  const { data: fileBlob, error: downloadError } = await supabase.storage
    .from(BUCKET)
    .download(storageKey);

  if (downloadError || !fileBlob) {
    return { error: "Could not retrieve the uploaded recording. Please try again." };
  }

  // Best-effort cleanup regardless of outcome below - the recording never
  // needs to persist past transcription.
  void supabase.storage.from(BUCKET).remove([storageKey]);

  if (fileBlob.size > MAX_AUDIO_BYTES) {
    return {
      error:
        `That recording is over the ${megabytes(MAX_AUDIO_BYTES)} MB transcription limit. Trim it to the process-relevant portion first, then re-upload.`,
    };
  }

  try {
    // Groq's Whisper endpoint infers the format from the filename extension
    // and 400s without one - storageKey always carries the original
    // extension (see MeetingSopForm.tsx's upload path), so reuse it here
    // rather than a bare "meeting-recording".
    const ext = storageKey.split(".").pop() || "mp4";
    const buffer = Buffer.from(await fileBlob.arrayBuffer());
    const transcript = await transcribeAudioBuffer(buffer, `meeting-recording.${ext}`);
    return { transcript };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    return { error: `Transcription failed: ${msg}` };
  }
}
