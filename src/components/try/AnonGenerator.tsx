"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { FileText, Loader2, Mic, MousePointerClick, PenLine, Square, Upload, Video, NotebookPen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { streamAnonSop, streamAnonDocumentSop } from "@/lib/sop-stream-client";
import type { SopGenerationProgress } from "@/lib/sop-stream";
import { createAnonUploadUrl, type AnonUploadKind } from "@/app/actions/anon/anon-upload-url";
import { getPopupLeadDraft } from "@/app/actions/anon/get-popup-lead-draft";
import { createClient } from "@/lib/supabase/client";
import { MAX_DOCUMENT_BYTES, MAX_AUDIO_BYTES, megabytes } from "@/lib/upload-limits";
import { AnonSopResult } from "./AnonSopResult";
import { AnonRecordingPanel } from "./AnonRecordingPanel";
import { StreamingSopPreview } from "@/features/sop-generator/components/StreamingSopPreview";
import {
  trackGenerationStarted,
  trackGenerationCompleted,
  trackGenerationFailed,
} from "@/lib/analytics";
import ManualSopForm from "@/features/sop-generator/components/ManualSopForm";
import type { SopDraft } from "@/features/sop-generator/types";
import type { InputType } from "@/types/supabase";
import { readStoredDraft, storeDraft } from "@/lib/try-engagement";
import styles from "@/app/try/try.module.css";

/**
 * The public, no-signup generator.
 *
 * Purpose-built for a cold visitor rather than reusing the dashboard forms:
 * those carry a team picker, plan gate, conflict detection, and a
 * Storage-upload path keyed by user id, none of which exist without an
 * account. The valuable half — the prompts, parsing and extraction — is
 * genuinely shared, via src/lib/sop-generation.ts and
 * src/lib/document-extraction.ts.
 *
 * File input goes to /api/anon/* rather than a Server Action, because Server
 * Actions cap bodies at 1 MB.
 */

type Method = "describe" | "record" | "meeting" | "document" | "manual";

// Funnel instrumentation. /try is the primary CTA target for the whole
// marketing surface and was previously uninstrumented, so there was no way to
// tell useful traffic from any other kind. See src/lib/analytics.ts for the
// no-personal-data constraints.

const METHOD_IDS: ReadonlySet<string> = new Set<Method>([
  "describe",
  "record",
  "meeting",
  "document",
  "manual",
]);

function isMethod(value: string | null): value is Method {
  return value !== null && METHOD_IDS.has(value);
}

const METHODS: ReadonlyArray<{ id: Method; label: string; icon: typeof Mic }> = [
  { id: "describe", label: "Describe it", icon: NotebookPen },
  { id: "record", label: "Record your screen", icon: MousePointerClick },
  { id: "meeting", label: "Meeting recording", icon: Video },
  { id: "document", label: "Upload a document", icon: FileText },
  { id: "manual", label: "Write it myself", icon: PenLine },
];

/**
 * One line of "what do I put in here" per tab, kept next to METHODS so the
 * tab list and its guidance can't drift apart. Always on screen for the
 * active method: a first-time visitor shouldn't have to click into a field
 * to find out what belongs in it.
 */
const METHOD_HINTS: Record<Method, string> = {
  describe:
    "Describe the process in plain English, step by step. The more detail you give, the more accurate the draft.",
  record:
    "Record the process once with the browser extension. Click through it at your normal pace and narrate out loud as you go.",
  meeting:
    "Upload the meeting audio or video, or paste its transcript. A call where someone walks through the process works best.",
  document:
    "Upload a file that already describes the process, like a training deck, a checklist, or an old written procedure.",
  manual:
    "You write every step yourself, no AI. Start with the title and what kicks the process off, then add the steps.",
};

/** Stable per method, so aria-describedby can point at it. */
function hintId(method: Method): string {
  return `try-hint-${method}`;
}

type BusyStage = "uploading" | "transcribing" | "generating" | "reading";

/**
 * What the draft's `inputType` will be, per tab, so the preview's meta strip
 * reads the same before and after the draft lands. "record" and "manual" never
 * reach the preview (they own their own submit), but the map stays total.
 */
const PREVIEW_INPUT_TYPES: Record<Method, InputType> = {
  describe: "text",
  record: "screen_recording",
  meeting: "transcript",
  document: "document",
  manual: "manual",
};

/**
 * What the preview says before the model has produced anything to show.
 *
 * These used to be four reassurance messages cycled on a timer while a
 * Server Action ran to completion, which is the shape you reach for when you
 * have nothing real to report. The generation now streams, so "generating"
 * is the only stage that lasts, and the SOP itself takes over from this copy
 * within a second or two.
 */
const STAGE_LABELS: Record<BusyStage, string> = {
  uploading: "Uploading your file",
  transcribing: "Transcribing",
  reading: "Reading your document",
  generating: "Reading your notes",
};

const MIME_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];

/**
 * Uploads a file straight to Supabase Storage with a one-shot signed URL and
 * returns its key.
 *
 * The file deliberately never passes through our own API: Vercel rejects a
 * Serverless Function request body over 4.5 MB, so posting multipart to
 * /api/anon/* silently capped uploads far below the stated limit in
 * production. This is the same shape the signed-in flow has always used.
 */
async function uploadViaSignedUrl(
  kind: AnonUploadKind,
  file: File
): Promise<{ path?: string; error?: string }> {
  const signed = await createAnonUploadUrl(kind, file.name, file.size);
  if (signed.error || !signed.bucket || !signed.path || !signed.token) {
    return { error: signed.error ?? "Couldn't start the upload." };
  }

  const supabase = createClient();
  const { error } = await supabase.storage
    .from(signed.bucket)
    .uploadToSignedUrl(signed.path, signed.token, file, {
      contentType: file.type || undefined,
    });

  if (error) return { error: `Upload failed: ${error.message}` };
  return { path: signed.path };
}

function pickMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  return MIME_TYPES.find((t) => MediaRecorder.isTypeSupported(t));
}

// Draft persistence (readStoredDraft/storeDraft) lives in @/lib/try-engagement
// — shared with ConversionPopup, which checks the same storage live to
// decide whether there's an actual SOP worth showing "don't lose this" for.

export function AnonGenerator(): JSX.Element {
  // Lets an external link land straight on a given tab — e.g. the
  // extension's "Continue without an account" prompt sends visitors to
  // /try?method=record instead of dropping them on the default "Describe
  // it" tab and making them find Record themselves.
  const searchParams = useSearchParams();
  const requestedMethod = searchParams.get("method");
  const [method, setMethod] = useState<Method>(
    isMethod(requestedMethod) ? requestedMethod : "describe"
  );
  const [content, setContent] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState<BusyStage | null>(null);
  /** Latest partial SOP from the generation stream, null until one arrives. */
  const [progress, setProgress] = useState<SopGenerationProgress | null>(null);
  /** True from "Generate" until the flow settles — distinguishes a submitted
   *  generation from the mic button's own transcribe, which must not replace
   *  the textarea the visitor is still typing in. */
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<SopDraft | null>(null);
  const [remaining, setRemaining] = useState<number | undefined>(undefined);
  const [usedVoice, setUsedVoice] = useState(false);

  const [recording, setRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Restores whichever draft is reachable: the popup's emailed "link back"
  // (?draft=<popup lead id>, see get-popup-lead-draft.ts) takes priority
  // since it's what a visitor just clicked through for, then falls back to
  // whatever's in this browser's own localStorage (a same-tab reload).
  useEffect(() => {
    const draftToken = searchParams.get("draft");
    if (!draftToken) {
      const stored = readStoredDraft();
      if (stored) setDraft(stored);
      return;
    }
    let cancelled = false;
    void getPopupLeadDraft(draftToken).then((result) => {
      if (cancelled) return;
      if (result.draft) {
        setDraft(result.draft);
        storeDraft(result.draft);
      } else {
        const stored = readStoredDraft();
        if (stored) setDraft(stored);
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The preview takes over the panel only for a submitted generation. Every
  // flow already clears `busy` when it finishes or fails, so this clears with
  // it rather than being unwound at each of the exit paths.
  useEffect(() => {
    if (!busy) setRunning(false);
  }, [busy]);

  const reset = useCallback(() => {
    storeDraft(null);
    setDraft(null);
    setContent("");
    setFile(null);
    setError(null);
    setProgress(null);
    setUsedVoice(false);
  }, []);

  // ── Voice capture ───────────────────────────────────────────────────────
  const stopRecording = useCallback(() => {
    recorderRef.current?.stop();
    setRecording(false);
  }, []);

  const startRecording = useCallback(async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = pickMimeType();
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mimeType || "audio/webm" });
        setBusy("transcribing");

        // Live voice notes go through the signed-URL path too, so one code
        // path handles every audio upload and the 4.5 MB body cap can't bite
        // on a long recording.
        const voiceFile = new File([blob], "voice-note.webm", { type: blob.type });
        const up = await uploadViaSignedUrl("audio", voiceFile);
        if (up.error || !up.path) {
          setError(up.error ?? "Upload failed.");
          setBusy(null);
          return;
        }

        try {
          const res = await fetch("/api/anon/transcribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ path: up.path }),
          });
          const json = await res.json();
          if (!res.ok) {
            setError(json.error ?? "Transcription failed.");
          } else {
            setContent((prev) => (prev ? `${prev}\n\n${json.transcript}` : json.transcript));
            setUsedVoice(true);
          }
        } catch {
          setError("Transcription failed. Please try again.");
        } finally {
          setBusy(null);
        }
      };

      recorder.start();
      recorderRef.current = recorder;
      setRecording(true);
    } catch {
      setError("Couldn't access your microphone. Check the browser permission and try again.");
    }
  }, []);

  // ── Generation ──────────────────────────────────────────────────────────
  const generateFromText = useCallback(async () => {
    setRunning(true);
    setBusy("generating");
    setError(null);
    setProgress(null);
    trackGenerationStarted(method);
    const inputType = method === "meeting" ? "transcript" : usedVoice ? "audio" : "text";
    const result = await streamAnonSop(content, inputType, setProgress);
    setBusy(null);
    setProgress(null);
    if (result.error || !result.draft) {
      // Quota exhaustion is a different signal from a real failure: one means
      // demand, the other means something is broken.
      trackGenerationFailed(method, result.remaining === 0 ? "quota" : "error", "generate");
      setError(result.error ?? "Generation failed. Please try again.");
      return;
    }
    trackGenerationCompleted(method, result.draft.steps.length);
    setRemaining(result.remaining);
    storeDraft(result.draft);
    // No scroll: the preview has been assembling this document in the slot
    // the editor takes over, so the reader is already looking at it.
    setDraft(result.draft);
  }, [content, method, usedVoice]);

  const generateFromFile = useCallback(async () => {
    if (!file) return;
    setError(null);
    setRunning(true);
    setBusy("uploading");
    trackGenerationStarted(method);

    const kind: AnonUploadKind = method === "meeting" ? "audio" : "document";
    const uploaded = await uploadViaSignedUrl(kind, file);
    if (uploaded.error || !uploaded.path) {
      setBusy(null);
      trackGenerationFailed(method, "error", "upload");
      setError(uploaded.error ?? "Upload failed.");
      return;
    }

    // A meeting recording is transcribed first, then generated from the text;
    // a document goes straight to the extraction endpoint. Both now take the
    // Storage key rather than the file itself.
    try {
      if (method === "meeting") {
        setBusy("transcribing");
        const res = await fetch("/api/anon/transcribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path: uploaded.path }),
        });
        const json = await res.json();
        if (!res.ok) {
          setBusy(null);
          // Previously untracked: a failed transcription emitted no event at all,
          // so a meeting upload that died here was indistinguishable from one
          // the visitor abandoned.
          trackGenerationFailed(method, "error", "transcribe");
          setError(json.error ?? "Transcription failed.");
          return;
        }
        setBusy("generating");
        setProgress(null);
        const result = await streamAnonSop(json.transcript, "transcript", setProgress);
        setBusy(null);
        setProgress(null);
        if (result.error || !result.draft) {
          trackGenerationFailed(method, result.remaining === 0 ? "quota" : "error", "generate");
          setError(result.error ?? "Generation failed.");
          return;
        }
        trackGenerationCompleted(method, result.draft.steps.length);
        setRemaining(result.remaining);
        storeDraft(result.draft);
        setDraft(result.draft);
        return;
      }

      // Parsing the file is quick; the extraction after it is the long part,
      // and it streams like every other input now. The stage stays "reading"
      // until the first partial SOP arrives, which is what the preview shows.
      setBusy("reading");
      setProgress(null);
      const result = await streamAnonDocumentSop(uploaded.path, file.name, (p) => {
        setBusy("generating");
        setProgress(p);
      });
      setBusy(null);
      setProgress(null);
      if (result.error || !result.draft) {
        trackGenerationFailed(method, result.remaining === 0 ? "quota" : "error", "read");
        setError(result.error ?? "Could not read that file.");
        return;
      }
      trackGenerationCompleted(method, result.draft.steps.length);
      setRemaining(result.remaining);
      storeDraft(result.draft);
      setDraft(result.draft);
    } catch {
      setBusy(null);
      // Also previously untracked. No stage: this catch wraps the whole file
      // pipeline, and guessing which leg threw would be worse than admitting
      // the event does not know.
      trackGenerationFailed(method, "error");
      setError("Something went wrong. Please try again.");
    }
  }, [file, method]);

  if (draft) {
    return <AnonSopResult draft={draft} onStartOver={reset} remaining={remaining} method={method} />;
  }

  // A submitted generation takes the whole surface, in the layout the finished
  // draft will occupy: same width, same banner, same card. The mic button's
  // own transcribe does not - it happens mid-compose, and the textarea has to
  // stay put.
  if (running && busy) {
    return (
      <StreamingSopPreview
        progress={progress}
        label={STAGE_LABELS[busy]}
        inputType={PREVIEW_INPUT_TYPES[method]}
        standalone
      />
    );
  }

  const hintOnGroup = method === "record" || method === "manual";
  const isFileMethod = method === "document" || (method === "meeting" && !!file);
  const canSubmit = isFileMethod ? !!file : content.trim().length >= 10;
  const busyLabel = busy ? STAGE_LABELS[busy] : null;

  return (
    // Holds pasted transcripts and typed notes, so the whole surface is masked.
    <div className={styles.generator} data-ph-mask>
      <div className={styles.tabs} role="tablist" aria-label="How to create your SOP">
        {METHODS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            role="tab"
            type="button"
            aria-selected={method === id}
            className={`${styles.tab} ${method === id ? styles.tabActive : ""}`}
            onClick={() => {
              setMethod(id);
              setError(null);
              setFile(null);
            }}
            disabled={!!busy}
          >
            <Icon size={15} aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>

      <div className={styles.panel}>
        <p id={hintId(method)} className={styles.inputHint}>
          {METHOD_HINTS[method]}
        </p>

        {/* Record and Manual own their fields inside child components, so the
            hint is described from the group instead of a single input. */}
        <div
          role={hintOnGroup ? "group" : undefined}
          aria-describedby={hintOnGroup ? hintId(method) : undefined}
        >
        {method === "manual" ? (
          <ManualSopForm
            teams={[]}
            onDraftReady={(d) => {
              storeDraft(d);
              setDraft(d);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        ) : method === "record" ? (
          <AnonRecordingPanel
            requestedSessionId={searchParams.get("sessionId") ?? undefined}
            onDraftReady={(d, left) => {
              setRemaining(left);
              storeDraft(d);
              setDraft(d);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        ) : method === "document" ? (
          <div className={styles.dropzone}>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.doc,.docx,.ppt,.pptx"
              className={styles.fileInput}
              aria-describedby={hintId(method)}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              disabled={!!busy}
            />
            <Upload size={22} aria-hidden="true" className={styles.dropIcon} />
            <p className={styles.dropText}>
              {file ? file.name : "Drop a PDF, Word, or PowerPoint file"}
            </p>
            <p className={styles.dropHint}>
              Up to {megabytes(MAX_DOCUMENT_BYTES)} MB
            </p>
          </div>
        ) : (
          <>
            {method === "meeting" && (
              <div className={styles.dropzoneSlim}>
                <input
                  type="file"
                  accept=".mp4,.mov,.webm,.mp3,.m4a,.wav"
                  className={styles.fileInput}
                  aria-describedby={hintId(method)}
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  disabled={!!busy}
                />
                <Upload size={16} aria-hidden="true" />
                <span>
                  {file
                    ? file.name
                    : `Upload the recording file (up to ${megabytes(MAX_AUDIO_BYTES)} MB)`}
                </span>
              </div>
            )}

            <textarea
              className={styles.textarea}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              disabled={!!busy || !!file}
              rows={method === "meeting" ? 8 : 7}
              aria-describedby={hintId(method)}
              placeholder={
                method === "meeting"
                  ? "…or paste the meeting transcript here."
                  : "Describe the process in plain English, like you are explaining it to a new hire. Include the tools, who does what, and any gotchas. More detail means a more accurate draft."
              }
            />

            {method === "describe" && (
              <button
                type="button"
                className={styles.micBtn}
                onClick={recording ? stopRecording : startRecording}
                disabled={busy === "generating" || busy === "reading"}
              >
                {recording ? (
                  <>
                    <Square size={14} aria-hidden="true" />
                    Stop and transcribe
                  </>
                ) : (
                  <>
                    <Mic size={14} aria-hidden="true" />
                    Talk it through instead
                  </>
                )}
              </button>
            )}
          </>
        )}
        </div>

        {method !== "record" && method !== "manual" && error && <p className={styles.error}>{error}</p>}

        {method !== "record" && method !== "manual" && (
        <Button
          size="lg"
          className={styles.submit}
          disabled={!canSubmit || !!busy || recording}
          onClick={isFileMethod ? generateFromFile : generateFromText}
        >
          {busy ? (
            <>
              <Loader2 size={16} className={styles.spin} aria-hidden="true" />
              {busyLabel}…
            </>
          ) : (
            "Generate my SOP free"
          )}
        </Button>
        )}

        {method !== "record" && (
          <p className={styles.microcopy}>
            {method === "manual"
              ? "No AI involved here: you write every step. Free to write, free to edit; saving needs an account."
              : "No account, no card. Sign up free to save what you make."}
          </p>
        )}
      </div>
    </div>
  );
}
