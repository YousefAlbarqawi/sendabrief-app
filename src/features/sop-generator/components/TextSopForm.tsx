"use client";

/**
 * Shared "AI text prompt" + "rough/messy pasted notes" + "voice note" intake
 * - one textarea, one generation pass, regardless of whether the user types
 * a sentence, pastes a rambling paragraph, or talks it through and lets the
 * mic fill the box in for them. See TEXT_PROMPTS_AND_ROUGH_NOTES_INPUT_
 * OVERVIEW.md (text/notes) and STANDALONE_VOICE_NOTES_INPUT_OVERVIEW.md
 * (voice) - both ultimately land in the same place: a block of text describing
 * a process, then one Claude generation pass over it. Originally two separate
 * pages; merged into one intake since the mic is just another way to fill the
 * same box, not a functionally distinct pipeline.
 *
 * Always produces a full structured draft in one pass, never a clarifying
 * back-and-forth - the generation system prompt hard-requires the SOP JSON
 * schema regardless of input length or origin, which sidesteps both failure
 * modes found in that research: UPDF's plain paste-and-send returning a
 * restated list instead of structure, and Whale's Alice gating behind two
 * rounds of clarifying questions before ever showing a draft.
 *
 * Voice recording is live in-app capture only, no file upload - see
 * STANDALONE_VOICE_NOTES_INPUT_OVERVIEW.md: a user already having a stray
 * pre-recorded audio file lying around is rare, not worth a dedicated
 * upload/import flow. Mirrors MoDocs' single "Start Listening" mic control,
 * just inline in the same box instead of its own page.
 */

import { useState, useRef, useCallback, useEffect } from "react";
import { NotebookPen, Mic, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { streamSop } from "@/lib/sop-stream-client";
import type { SopGenerationProgress } from "@/lib/sop-stream";
import { StreamingSopPreview } from "@/features/sop-generator/components/StreamingSopPreview";
import { transcribeVoiceNote } from "@/app/actions/transcribe-voice-note";
import type { SopDraft } from "@/features/sop-generator/types";
import styles from "./TextSopForm.module.css";

const MIN_CHARS = 10;

/** Shown until the model produces something to show, which is a second or
 *  two: the generation streams, so the SOP itself takes over from here. */
const GENERATING_LABEL = "Reading what you wrote";

const CANDIDATE_MIME_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];

function pickMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  return CANDIDATE_MIME_TYPES.find((t) => MediaRecorder.isTypeSupported(t));
}

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

type MicStage = "idle" | "recording" | "transcribing";

interface TextSopFormProps {
  onDraftReady: (draft: SopDraft) => void;
  /** Pre-filled prompt. Set when onboarding hands the process over, so the
   *  box arrives with the chosen process already written into it. Still fully
   *  editable: the handover is a head start, not a locked value. */
  initialContent?: string;
  /** Business function, from the onboarding role question. Passed to Claude as
   *  generation context, where it decides the role names in the output. */
  department?: string;
  /** Fires when the streaming preview appears and disappears. Hosts whose
   *  layout differs between the form and the document (onboarding widens its
   *  shell for one) use it to switch at the right moment instead of one
   *  screen later. */
  onGeneratingChange?: (generating: boolean) => void;
  /** Starts generating on mount instead of waiting for a click. Only set from
   *  onboarding, where the click that chose the process already served as the
   *  confirmation, and a second identical click would be friction with no
   *  decision behind it. */
  autoStart?: boolean;
}

export default function TextSopForm({
  onDraftReady,
  initialContent,
  department,
  onGeneratingChange,
  autoStart = false,
}: TextSopFormProps): JSX.Element {
  const [content, setContent] = useState(initialContent ?? "");
  const [isGenerating, setIsGenerating] = useState(false);
  /** Latest partial SOP from the generation stream, null until one arrives. */
  const [progress, setProgress] = useState<SopGenerationProgress | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Tracks whether any of the current content came from voice, so
  // The generation is called with the right inputType ("audio" vs "text") -
  // see generate-sop.ts, both values already drive the same generation path.
  const [usedVoice, setUsedVoice] = useState(false);

  const [micStage, setMicStage] = useState<MicStage>("idle");
  const [seconds, setSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const trimmed = content.trim();
  const tooShort = trimmed.length > 0 && trimmed.length < MIN_CHARS;

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const releaseStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      stopTimer();
      releaseStream();
    };
  }, [stopTimer, releaseStream]);

  const handleStartRecording = useCallback(async () => {
    setError(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Voice recording isn't supported in this browser.");
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError("Microphone access was denied. Please allow microphone access and try again.");
      return;
    }

    const mimeType = pickMimeType();
    const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    chunksRef.current = [];

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };

    recorder.onstop = async () => {
      releaseStream();
      stopTimer();

      const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
      setMicStage("transcribing");

      const formData = new FormData();
      formData.append("audio", blob, "voice-note.webm");
      const result = await transcribeVoiceNote(formData);

      if (result.error || !result.transcript) {
        setError(result.error ?? "Transcription failed. Please try again.");
        setMicStage("idle");
        setSeconds(0);
        return;
      }

      setContent((prev) => (prev.trim() ? `${prev.trim()}\n\n${result.transcript}` : result.transcript!));
      setUsedVoice(true);
      setMicStage("idle");
      setSeconds(0);
    };

    streamRef.current = stream;
    mediaRecorderRef.current = recorder;
    recorder.start();
    setSeconds(0);
    setMicStage("recording");
    timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
  }, [releaseStream, stopTimer]);

  const handleStopRecording = useCallback(() => {
    mediaRecorderRef.current?.stop();
  }, []);

  const handleGenerate = useCallback(async () => {
    if (trimmed.length < MIN_CHARS) {
      setError("Please describe the process in at least a few words.");
      return;
    }

    setError(null);
    setIsGenerating(true);
    onGeneratingChange?.(true);
    setProgress(null);

    const result = await streamSop(
      trimmed,
      usedVoice ? "audio" : "text",
      department ? { department } : undefined,
      setProgress
    );

    setIsGenerating(false);
    setProgress(null);
    if (result.error || !result.draft) onGeneratingChange?.(false);

    if (result.error || !result.draft) {
      setError(result.error ?? "Generation failed. Please try again.");
      return;
    }

    onDraftReady(result.draft);
  }, [trimmed, usedVoice, department, onDraftReady, onGeneratingChange]);

  // Fires once, ever. A retry after a failure has to be the user's choice:
  // re-running automatically would spend another Claude call on the same
  // input that just failed, and could loop.
  const autoStarted = useRef(false);
  useEffect(() => {
    if (!autoStart || autoStarted.current) return;
    if ((initialContent ?? "").trim().length < MIN_CHARS) return;
    autoStarted.current = true;
    void handleGenerate();
  }, [autoStart, initialContent, handleGenerate]);

  if (isGenerating) {
    return (
      <StreamingSopPreview
        progress={progress}
        label={GENERATING_LABEL}
        inputType={usedVoice ? "audio" : "text"}
      />
    );
  }

  return (
    <div className={styles.intake}>
      <div className={styles.intakeIcon}>
        <NotebookPen size={20} strokeWidth={1.75} />
      </div>

      <div className={styles.field}>
        <label htmlFor="text-sop-content" className={styles.label}>
          Describe or paste your process, or record a voice note
        </label>
        {/* No hint paragraph above the box. The page's own hero says what to
            write and in how much detail, one screenful up, and repeating it
            directly above the field was the same instruction twice.

            The placeholder carries the standard on its own: it is an example
            of the input being asked for, rather than the shortest input the
            model will accept. It used to offer "write an SOP for onboarding a
            new hire", which is a search query, and left the model to invent
            every step, owner, and tool. A paragraph naming who acts, what they
            act in, and what happens at the edge sets the bar by showing it. */}
        <textarea
          id="text-sop-content"
          value={content}
          onChange={(e) => {
            setContent(e.target.value);
            if (error) setError(null);
          }}
          placeholder={
            "e.g. When a customer asks for a refund over $500, support opens the order in Stripe and checks it is inside the 60-day window. They post it in #refunds with the order number, and a manager approves or rejects it there. Finance issues the refund the same day, and support emails the customer to confirm. Anything older than 60 days goes to the retention team instead of finance."
          }
          className={styles.textarea}
          disabled={micStage !== "idle"}
          autoFocus
        />
        {tooShort && <span className={styles.charCount}>A few more words needed to generate a draft.</span>}
      </div>

      <div className={styles.micRow}>
        <button
          type="button"
          className={micStage === "recording" ? `${styles.micButton} ${styles.micButtonRecording}` : styles.micButton}
          onClick={micStage === "recording" ? handleStopRecording : handleStartRecording}
          disabled={micStage === "transcribing"}
          aria-label={micStage === "recording" ? "Stop recording" : "Record a voice note"}
        >
          {micStage === "recording" ? (
            <Square size={16} strokeWidth={2} fill="currentColor" />
          ) : (
            <Mic size={18} strokeWidth={1.75} />
          )}
        </button>
        <span className={styles.micStatus}>
          {micStage === "idle" && "Or record a voice note: we'll drop the transcript in above"}
          {micStage === "recording" && `Listening ${formatTimer(seconds)}. Click the square when you're done`}
          {micStage === "transcribing" && "Transcribing…"}
        </span>
      </div>

      {error && <p className={styles.errorText}>{error}</p>}

      <div className={styles.footerRow}>
        <span className={styles.charCount}>{trimmed.length} characters</span>
        <Button onClick={handleGenerate} disabled={trimmed.length < MIN_CHARS || micStage !== "idle"}>
          Generate SOP →
        </Button>
      </div>
    </div>
  );
}
