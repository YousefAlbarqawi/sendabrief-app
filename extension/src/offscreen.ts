// Offscreen document: the only place in an MV3 extension that can hold a
// live getUserMedia() stream outside a tab. Records the microphone for the
// *entire* recording session as one continuous file and transcribes it once,
// as a whole, when narration capture stops.
//
// This used to POST a new ~5s chunk to /api/extension/transcribe every few
// seconds and attach each transcript to whichever step was most recently
// captured. That hurt accuracy in two ways: restarting the MediaRecorder
// every chunk sliced words and sentences apart at arbitrary boundaries (
// Whisper does much better with full phrase context), and matching by
// "whichever step happened to be last when this chunk arrived" was a crude
// approximation of what the person was actually narrating. Recording one
// continuous session and transcribing it as a whole fixes the first problem
// outright; the second is now solved server-side, where the full transcript
// is handed to Claude Haiku alongside the ordered list of clicks so it can
// segment the narration and assign it to steps by content
// (see api/extension/sessions/route.ts's assignNarrationToSteps).

import type { RecordingSettings } from "./types";

let stream: MediaStream | null = null;
let recorder: MediaRecorder | null = null;
let chunks: Blob[] = [];

async function getSettings(): Promise<RecordingSettings> {
  const reply = await chrome.runtime.sendMessage({ type: "GET_SETTINGS" });
  return reply as RecordingSettings;
}

async function transcribeSession(blob: Blob): Promise<string> {
  if (blob.size < 1000) return ""; // no meaningful audio captured

  const settings = await getSettings();
  if (!settings.token) return "";

  try {
    const formData = new FormData();
    formData.append("audio", blob, "session.webm");
    const res = await fetch(`${settings.apiBase}/api/extension/transcribe`, {
      method: "POST",
      headers: { Authorization: `Bearer ${settings.token}` },
      body: formData,
    });
    if (!res.ok) return "";
    const body = (await res.json()) as { transcript?: string };
    return body.transcript ?? "";
  } catch {
    // Best-effort — a failed transcription just means this session has no
    // narration at all, not a failed recording.
    return "";
  }
}

async function startCapture(): Promise<void> {
  if (recorder) return;
  stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  chunks = [];
  // Speech-only audio doesn't need a high bitrate — keeps a long session's
  // file comfortably under the transcription route's size cap.
  recorder = new MediaRecorder(stream, { mimeType: "audio/webm", audioBitsPerSecond: 48_000 });
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };
  recorder.start();
}

/** Stops the recording and returns its full transcript. Resolves to "" if
 *  narration was never started or no usable audio/transcript resulted. */
async function stopCaptureAndTranscribe(): Promise<string> {
  if (!recorder) return "";
  const activeRecorder = recorder;
  const stopped = new Promise<void>((resolve) => {
    activeRecorder.onstop = () => resolve();
  });
  activeRecorder.stop();
  await stopped;

  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  recorder = null;

  const fullBlob = new Blob(chunks, { type: "audio/webm" });
  chunks = [];
  return transcribeSession(fullBlob);
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "START_NARRATION_CAPTURE") {
    void startCapture();
    return false;
  }
  if (message?.type === "STOP_NARRATION_CAPTURE") {
    void stopCaptureAndTranscribe().then((transcript) => sendResponse({ transcript }));
    return true; // keep the channel open for the async transcription result
  }
  return false;
});
