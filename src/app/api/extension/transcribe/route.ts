/**
 * POST /api/extension/transcribe
 *
 * Receives the extension's narration audio for one recording session and
 * transcribes it via the same Groq/Whisper pipeline the app already uses for
 * voice-note uploads (adapted from git history: src/app/actions/transcribe-audio.ts).
 *
 * This is the whole session's audio as ONE file, not a stream of independent
 * short chunks. Earlier this posted a new ~5s chunk every few seconds, each
 * transcribed in isolation — that consistently hurt accuracy two ways: (1)
 * Whisper does much better with full sentence/phrase context than with audio
 * arbitrarily sliced mid-word, and (2) MediaRecorder timeslice fragments after
 * the first aren't independently decodable at all. Matching narration back to
 * a specific step now happens server-side (see api/extension/sessions/route.ts's
 * assignNarrationToSteps), which segments this one transcript across the
 * clicks logically rather than by live chunk-arrival timing.
 */

import OpenAI, { toFile } from "openai";
import type { NextRequest } from "next/server";
import { validateExtensionToken, extApiError, extApiOk, EXTENSION_CORS_HEADERS } from "@/lib/extension-auth";
import { MAX_AUDIO_BYTES, megabytes } from "@/lib/upload-limits";

export const runtime = "nodejs";



// Biases Whisper's vocabulary toward this domain (per OpenAI/Groq's documented
// use of the `prompt` field to nudge recognition of expected words/phrases),
// since generic narration transcription otherwise mishears common UI terms.
const TRANSCRIPTION_PROMPT =
  "Narration of someone clicking through a web app: buttons, menus, dropdowns, tabs, fields, forms, dashboards, settings, submit, save, login, sidebar.";

export async function OPTIONS(): Promise<Response> {
  return new Response(null, { status: 204, headers: EXTENSION_CORS_HEADERS });
}

export async function POST(req: NextRequest): Promise<Response> {
  const auth = await validateExtensionToken(req);
  if ("error" in auth) return extApiError(auth.error, auth.status);

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) return extApiError("Transcription is not configured.", 500);

  const formData = await req.formData().catch(() => null);
  const file = formData?.get("audio");
  if (!file || !(file instanceof Blob)) {
    return extApiError("Missing 'audio' field (session audio).", 400);
  }
  if (file.size > MAX_AUDIO_BYTES) {
    return extApiError(`Audio too large (max ${megabytes(MAX_AUDIO_BYTES)} MB per session).`, 400);
  }

  try {
    const groq = new OpenAI({ apiKey, baseURL: "https://api.groq.com/openai/v1" });
    const audioFile = await toFile(file, "session.webm");
    const transcription = await groq.audio.transcriptions.create({
      file: audioFile,
      model: "whisper-large-v3",
      language: "en",
      prompt: TRANSCRIPTION_PROMPT,
      temperature: 0,
      response_format: "text",
    });
    const transcript =
      typeof transcription === "string"
        ? transcription.trim()
        : (transcription as { text: string }).text?.trim();

    return extApiOk({ transcript: transcript ?? "" });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    return extApiError(`Transcription failed: ${msg}`, 502);
  }
}
