"use server";

import { randomUUID } from "crypto";
import { getAdminClient } from "@/lib/supabase/admin";
import {
  ANON_MAX_DOCUMENT_BYTES,
  ANON_MAX_AUDIO_BYTES,
  consumeAnonUpload,
} from "@/lib/anon-guard";

/**
 * Mints a one-shot signed upload URL so an anonymous visitor can send a large
 * file straight to Supabase Storage.
 *
 * Why not just POST the file to our own route handler: Vercel caps a
 * Serverless Function request body at 4.5 MB. Multipart uploads bigger than
 * that are rejected by the platform before any of our code runs, which is why
 * the signed-in flow has always uploaded browser -> Storage and passed only a
 * key to the server. This gives the anonymous flow the same shape.
 *
 * A signed upload URL is not open write access: the service-role client mints
 * it, it authorises exactly one object path, and it expires. The anon and
 * authenticated Postgres roles still have no standing write grant on these
 * buckets.
 */

export type AnonUploadKind = "document" | "audio";

const BUCKETS: Record<AnonUploadKind, string> = {
  document: "sop-document-uploads",
  audio: "sop-audio-uploads",
};

const MAX_BYTES: Record<AnonUploadKind, number> = {
  document: ANON_MAX_DOCUMENT_BYTES,
  audio: ANON_MAX_AUDIO_BYTES,
};

const ALLOWED_EXT: Record<AnonUploadKind, string[]> = {
  document: ["pdf", "doc", "docx", "ppt", "pptx"],
  audio: ["mp4", "mov", "webm", "mp3", "m4a", "wav"],
};

export interface AnonUploadUrlResult {
  bucket?: string;
  path?: string;
  token?: string;
  error?: string;
}

export async function createAnonUploadUrl(
  kind: AnonUploadKind,
  fileName: string,
  fileSize: number
): Promise<AnonUploadUrlResult> {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  if (!ALLOWED_EXT[kind].includes(ext)) {
    return {
      error:
        kind === "document"
          ? "Unsupported file type. Upload a PDF, Word, or PowerPoint file."
          : "Unsupported file type. Upload an MP4, MOV, WEBM, MP3, M4A, or WAV file.",
    };
  }

  const max = MAX_BYTES[kind];
  if (fileSize > max) {
    const mb = Math.round(max / (1024 * 1024));
    return {
      error:
        kind === "audio"
          ? `That recording is over ${mb} MB, which is the hard limit our transcription provider accepts. Trim it to the process-relevant part and try again.`
          : `That file is over the ${mb} MB limit. Create a free account if you need to work with something larger.`,
    };
  }

  // Metered separately from generation: minting a URL costs nothing but a
  // Storage object, and the generation quota is consumed later when the file
  // is actually turned into a SOP.
  const guard = await consumeAnonUpload();
  if (!guard.ok) return { error: guard.error };

  const admin = getAdminClient();

  // Opportunistic sweep of files abandoned mid-flow (tab closed between
  // upload and processing). No cron in this project, so it piggybacks here.
  void admin.rpc("purge_abandoned_anon_uploads");

  const bucket = BUCKETS[kind];
  const path = `anon/${randomUUID()}.${ext}`;

  const { data, error } = await admin.storage.from(bucket).createSignedUploadUrl(path);

  if (error || !data) {
    console.error("[createAnonUploadUrl] failed", error);
    return { error: "Couldn't start the upload. Please try again." };
  }

  return { bucket, path, token: data.token };
}
