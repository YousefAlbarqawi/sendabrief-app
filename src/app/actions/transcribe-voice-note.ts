"use server";

/**
 * Transcribes a single in-app voice recording (see
 * STANDALONE_VOICE_NOTES_INPUT_OVERVIEW.md - Sendabrief scopes this input to
 * live in-app recording only, no file upload). Reuses the same Groq/Whisper
 * pipeline as api/extension/transcribe/route.ts, but auth-gated by session
 * (getAuthedUser) instead of an extension token, since this is called from a
 * signed-in dashboard page, not the browser extension.
 */

import OpenAI, { toFile } from "openai";
import { getAuthedUser } from "@/lib/require-auth";
import { MAX_AUDIO_BYTES, megabytes } from "@/lib/upload-limits";



const TRANSCRIPTION_PROMPT =
  "Someone verbally describing a business process or workflow step by step: roles, tools, systems, approvals, hand-offs.";

export interface TranscribeVoiceNoteResult {
  transcript?: string;
  error?: string;
}

export async function transcribeVoiceNote(formData: FormData): Promise<TranscribeVoiceNoteResult> {
  const user = await getAuthedUser();
  if (!user) {
    return { error: "You must be signed in to do that." };
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return { error: "Transcription is not configured. Add GROQ_API_KEY to .env.local." };
  }

  const file = formData.get("audio");
  if (!file || !(file instanceof Blob)) {
    return { error: "No recording received." };
  }
  if (file.size === 0) {
    return { error: "The recording was empty. Please try again." };
  }
  if (file.size > MAX_AUDIO_BYTES) {
    return { error: `Recording too large (max ${megabytes(MAX_AUDIO_BYTES)} MB).` };
  }

  try {
    const groq = new OpenAI({ apiKey, baseURL: "https://api.groq.com/openai/v1" });
    const audioFile = await toFile(file, "voice-note.webm");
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

    if (!transcript) {
      return { error: "Couldn't hear anything in that recording. Please try again." };
    }

    return { transcript };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    return { error: `Transcription failed: ${msg}` };
  }
}
