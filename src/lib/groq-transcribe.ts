/**
 * Shared Groq/Whisper transcription helper used by the manual upload path
 * (transcribe-meeting-recording.ts, storage-backed) and the voice-note path
 * (transcribe-voice-note.ts).
 */

import OpenAI, { toFile } from "openai";

const TRANSCRIPTION_PROMPT =
  "A recorded meeting where people describe or walk through a business process or workflow: roles, tools, systems, approvals, hand-offs. May include multiple speakers and crosstalk.";

export async function transcribeAudioBuffer(buffer: Buffer, filename: string): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    throw new Error("Transcription is not configured. Add GROQ_API_KEY to .env.local.");
  }

  const groq = new OpenAI({ apiKey, baseURL: "https://api.groq.com/openai/v1" });
  const audioFile = await toFile(buffer, filename);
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
    throw new Error("Couldn't detect any speech in that recording.");
  }
  return transcript;
}
