"use client";

/**
 * Two ways to arrive at the same transcript: (a) paste a transcript you
 * already have, or (b) download the recording manually and upload the file
 * here for transcription. Both funnel into the same
 * streamed generation call, with inputType "meeting".
 */

import { useState, useCallback, useRef } from "react";
import { FileText, Upload } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { streamSop } from "@/lib/sop-stream-client";
import type { SopGenerationProgress } from "@/lib/sop-stream";
import { StreamingSopPreview } from "@/features/sop-generator/components/StreamingSopPreview";
import { transcribeMeetingRecording } from "@/app/actions/transcribe-meeting-recording";
import { Button } from "@/components/ui/button";
import type { SopDraft } from "@/features/sop-generator/types";
import styles from "./MeetingSopForm.module.css";
import { MAX_AUDIO_BYTES, megabytes } from "@/lib/upload-limits";

const MIN_CHARS = 50;
const BUCKET = "sop-audio-uploads";
const ACCEPTED_EXTS = new Set(["mp4", "mov", "webm", "mp3", "m4a", "wav", "mpeg"]);
const ACCEPT_ATTR = ".mp4,.mov,.webm,.mp3,.m4a,.wav,.mpeg";

type Mode = "paste" | "upload";
type UploadStage = "idle" | "uploading" | "transcribing" | "generating";

interface MeetingSopFormProps {
  onDraftReady: (draft: SopDraft) => void;
  /** See TextSopForm: lets a host switch its layout when the preview appears. */
  onGeneratingChange?: (generating: boolean) => void;
}

function getExt(filename: string): string {
  return filename.split(".").pop()?.toLowerCase() ?? "";
}

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function MeetingSopForm({
  onDraftReady,
  onGeneratingChange,
}: MeetingSopFormProps): JSX.Element {
  const [mode, setMode] = useState<Mode>("upload");
  const [error, setError] = useState<string | null>(null);

  // ── Paste-transcript mode ─────────────────────────────────────────────
  const [transcript, setTranscript] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  /** Latest partial SOP from the generation stream, null until one arrives. */
  const [progress, setProgress] = useState<SopGenerationProgress | null>(null);
  const trimmed = transcript.trim();
  const tooShort = trimmed.length > 0 && trimmed.length < MIN_CHARS;

  // ── Upload-recording mode ─────────────────────────────────────────────
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadStage, setUploadStage] = useState<UploadStage>("idle");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isBusy = uploadStage !== "idle";

  const handleSwitchMode = useCallback((next: Mode) => {
    setMode(next);
    setError(null);
  }, []);

  // ── Paste-transcript submit ────────────────────────────────────────────

  const handleGenerateFromPaste = useCallback(async () => {
    if (trimmed.length < MIN_CHARS) {
      setError("Paste a bit more of the transcript before generating.");
      return;
    }

    setError(null);
    setIsGenerating(true);
    onGeneratingChange?.(true);
    setProgress(null);

    const result = await streamSop(trimmed, "meeting", undefined, setProgress);

    setIsGenerating(false);
    setProgress(null);

    if (result.error || !result.draft) {
      onGeneratingChange?.(false);
      setError(result.error ?? "Generation failed. Please try again.");
      return;
    }

    onDraftReady(result.draft);
  }, [trimmed, onDraftReady, onGeneratingChange]);

  // ── Upload-recording submit ────────────────────────────────────────────

  const validateFile = useCallback((f: File): string | null => {
    const ext = getExt(f.name);
    if (!ACCEPTED_EXTS.has(ext)) {
      return `".${ext}" isn't supported. Upload the recording as MP4, MOV, WEBM, MP3, M4A, or WAV.`;
    }
    if (f.size > MAX_AUDIO_BYTES) {
      return `"${f.name}" is ${formatSize(f.size)} - over the ${megabytes(MAX_AUDIO_BYTES)} MB limit. Trim it to the relevant portion first.`;
    }
    return null;
  }, []);

  const handleSelectFile = useCallback(
    (f: File) => {
      const err = validateFile(f);
      if (err) {
        setError(err);
        return;
      }
      setError(null);
      setFile(f);
    },
    [validateFile]
  );

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files && e.target.files[0]) handleSelectFile(e.target.files[0]);
      e.target.value = "";
    },
    [handleSelectFile]
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      if (e.dataTransfer.files && e.dataTransfer.files[0]) handleSelectFile(e.dataTransfer.files[0]);
    },
    [handleSelectFile]
  );

  const handleRemoveFile = useCallback(() => {
    setFile(null);
    setError(null);
  }, []);

  const handleGenerateFromUpload = useCallback(async () => {
    if (!file) return;
    setError(null);

    const supabase = createClient();
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();

    if (authErr || !user) {
      setError("You must be signed in. Please refresh and try again.");
      return;
    }

    setUploadStage("uploading");
    onGeneratingChange?.(true);
    const storageKey = `${user.id}/${crypto.randomUUID()}.${getExt(file.name)}`;
    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(storageKey, file, { contentType: file.type || undefined, upsert: false });

    if (uploadError) {
      setUploadStage("idle");
      onGeneratingChange?.(false);
      setError(`Upload failed: ${uploadError.message}`);
      return;
    }

    setUploadStage("transcribing");
    const transcribeResult = await transcribeMeetingRecording(storageKey);

    if (transcribeResult.error || !transcribeResult.transcript) {
      setUploadStage("idle");
      onGeneratingChange?.(false);
      setError(transcribeResult.error ?? "Transcription failed. Please try again.");
      return;
    }

    setUploadStage("generating");
    setProgress(null);
    const result = await streamSop(
      transcribeResult.transcript,
      "meeting",
      undefined,
      setProgress
    );
    setUploadStage("idle");
    setProgress(null);

    if (result.error || !result.draft) {
      onGeneratingChange?.(false);
      setError(result.error ?? "Generation failed. Please try again.");
      return;
    }

    onDraftReady(result.draft);
  }, [file, onDraftReady, onGeneratingChange]);

  // ── Render ──────────────────────────────────────────────────────────────

  if (isGenerating || isBusy) {
    // Only the stage before the model starts needs describing; once it does,
    // the SOP itself is what fills the card.
    const label =
      uploadStage === "uploading"
        ? "Uploading recording"
        : uploadStage === "transcribing"
        ? "Transcribing the recording"
        : "Reading the transcript";
    return (
      <StreamingSopPreview progress={progress} label={label} inputType="meeting" />
    );
  }

  return (
    <div className={styles.intake}>
      <div className={styles.modeTabs} role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "upload"}
          className={mode === "upload" ? `${styles.modeTab} ${styles.modeTabActive}` : styles.modeTab}
          onClick={() => handleSwitchMode("upload")}
        >
          <Upload size={15} strokeWidth={1.75} />
          Upload recording
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "paste"}
          className={mode === "paste" ? `${styles.modeTab} ${styles.modeTabActive}` : styles.modeTab}
          onClick={() => handleSwitchMode("paste")}
        >
          <FileText size={15} strokeWidth={1.75} />
          Paste transcript
        </button>
      </div>

      {mode === "paste" ? (
        <div className={styles.pasteMode}>
          <div className={styles.field}>
            <label htmlFor="meeting-transcript" className={styles.label}>
              Paste the meeting transcript
            </label>
            <textarea
              id="meeting-transcript"
              value={transcript}
              onChange={(e) => {
                setTranscript(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Paste the transcript from Zoom, Teams, Google Meet, Loom, or wherever it came from. Speaker labels and timestamps are fine, we'll read past them."
              className={styles.textarea}
              autoFocus
            />
            {tooShort && (
              <span className={styles.charCount}>A bit more transcript needed to generate a draft.</span>
            )}
          </div>
          <p className={styles.hint}>
            Zoom saves auto-transcripts with cloud recordings; Teams and Google Meet transcripts live
            in the meeting chat or the organizer&apos;s Drive.
          </p>
          {error && <p className={styles.errorText}>{error}</p>}
          <div className={styles.footerRow}>
            <span className={styles.charCount}>{trimmed.length} characters</span>
            <Button onClick={handleGenerateFromPaste} disabled={trimmed.length < MIN_CHARS}>
              Generate SOP →
            </Button>
          </div>
        </div>
      ) : (
        <div className={styles.uploadMode}>
          {!file ? (
            <div
              className={`${styles.dropZone} ${isDragging ? styles.dropZoneDragging : ""}`}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              aria-label="Upload a meeting recording"
            >
              <div className={styles.dropZoneIcon} aria-hidden="true">
                <Upload size={30} strokeWidth={1.25} />
              </div>
              <p className={styles.dropZoneTitle}>Drop the recording here</p>
              <p className={styles.dropZoneSub}>
                or click to browse - download it from Zoom, Teams, or Meet first, then upload it here
              </p>
              <span className={styles.dropZoneFormats}>MP4 &middot; MOV &middot; WEBM &middot; MP3 &middot; M4A &middot; WAV</span>
            </div>
          ) : (
            <div className={styles.fileCard}>
              <div className={styles.fileIcon} aria-hidden="true">
                <Upload size={18} strokeWidth={1.75} />
              </div>
              <div className={styles.fileDetails}>
                <p className={styles.fileName}>{file.name}</p>
                <p className={styles.fileMeta}>{formatSize(file.size)}</p>
              </div>
              <button type="button" className={styles.fileRemove} onClick={handleRemoveFile} aria-label={`Remove ${file.name}`}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPT_ATTR}
            className={styles.hiddenInput}
            onChange={handleInputChange}
            aria-hidden="true"
            tabIndex={-1}
          />

          <p className={styles.hint}>
            {megabytes(MAX_AUDIO_BYTES)} MB limit. A long recording? Trim it to the process-relevant portion before uploading,
            same as you would before sending it anywhere else - the source file is deleted right
            after transcription.
          </p>

          {error && <p className={styles.errorText}>{error}</p>}

          <div className={styles.footerRow}>
            <span />
            <Button onClick={handleGenerateFromUpload} disabled={!file}>
              Transcribe &amp; generate →
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
