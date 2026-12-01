import { NextResponse } from "next/server";
import { transcribeAudioBuffer } from "@/lib/groq-transcribe";
import { getAdminClient } from "@/lib/supabase/admin";
import { consumeAnonGeneration, ANON_MAX_AUDIO_BYTES } from "@/lib/anon-guard";
import { megabytes } from "@/lib/upload-limits";

/**
 * Transcription for the public, no-signup /try flow.
 *
 * Takes a Storage key, not the file itself. Vercel caps a Serverless Function
 * request body at 4.5 MB, so accepting multipart here would silently cap
 * uploads far below the advertised limit in production — the browser uploads
 * straight to Storage with a signed URL first (see anon-upload-url.ts) and
 * sends only the key.
 *
 * The object is deleted as soon as it has been read, whatever the outcome.
 */
export const runtime = "nodejs";
export const maxDuration = 60;

const BUCKET = "sop-audio-uploads";

export async function POST(req: Request): Promise<NextResponse> {
  const guard = await consumeAnonGeneration();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: 429 });
  }

  let body: { path?: string };
  try {
    body = (await req.json()) as { path?: string };
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const path = body.path;
  // Anonymous uploads only ever live under `anon/`. Without this check the
  // key is attacker-controlled and could name any object in the bucket,
  // including a signed-in user's in-flight recording.
  if (!path || !path.startsWith("anon/")) {
    return NextResponse.json({ error: "Invalid upload reference." }, { status: 400 });
  }

  const admin = getAdminClient();
  const { data: blob, error: downloadError } = await admin.storage.from(BUCKET).download(path);

  // Best-effort cleanup regardless of what happens below.
  void admin.storage.from(BUCKET).remove([path]);

  if (downloadError || !blob) {
    return NextResponse.json(
      { error: "Could not retrieve the uploaded recording. Please try again." },
      { status: 404 }
    );
  }
  if (blob.size === 0) {
    return NextResponse.json({ error: "That recording was empty." }, { status: 400 });
  }
  if (blob.size > ANON_MAX_AUDIO_BYTES) {
    return NextResponse.json(
      {
        error:
          `That recording is over the ${megabytes(ANON_MAX_AUDIO_BYTES)} MB limit our transcription provider accepts. Trim it to the process-relevant part first.`,
      },
      { status: 413 }
    );
  }

  // Groq infers the format from the filename extension and 400s without one,
  // so carry through the extension the key was created with.
  const ext = path.split(".").pop()?.toLowerCase() || "webm";

  try {
    const buffer = Buffer.from(await blob.arrayBuffer());
    const transcript = await transcribeAudioBuffer(buffer, `recording.${ext}`);
    if (!transcript?.trim()) {
      return NextResponse.json(
        { error: "Couldn't hear anything in that recording." },
        { status: 422 }
      );
    }
    return NextResponse.json({ transcript: transcript.trim(), remaining: guard.remaining });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    console.error("[anon/transcribe] failed", msg);
    return NextResponse.json({ error: `Transcription failed: ${msg}` }, { status: 500 });
  }
}
