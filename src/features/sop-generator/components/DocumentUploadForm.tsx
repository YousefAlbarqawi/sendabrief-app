"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import { streamDocumentSop } from "@/lib/sop-stream-client";
import type { SopGenerationProgress } from "@/lib/sop-stream";
import { StreamingSopPreview } from "@/features/sop-generator/components/StreamingSopPreview";
import { Button } from "@/components/ui/button";
import type { SopDraft } from "@/features/sop-generator/types";
import { previewDraftKey } from "@/features/sop-generator/lib/preview-handoff";
import { draftToProgress } from "@/features/sop-generator/lib/draft-to-progress";
import styles from "./DocumentUploadForm.module.css";
import { MAX_DOCUMENT_BYTES, megabytes } from "@/lib/upload-limits";

// ── Constants ─────────────────────────────────────────────────────────────────

const ACCEPTED_EXTS = new Set(["pdf", "docx", "ppt", "pptx"]);
const ACCEPT_ATTR = ".pdf,.docx,.ppt,.pptx";
const BUCKET = "sop-document-uploads";

/** How many files upload and generate at the same time. A batch runs in
 *  parallel so every file's tab is actually live rather than waiting its turn,
 *  but not all at once: each generation holds a streaming model call open, and
 *  a dozen concurrent ones is how a batch hits the account's rate limit and
 *  fails files that would otherwise have succeeded. */
const CONCURRENCY = 3;

// ── Types ─────────────────────────────────────────────────────────────────────

type QueueStatus = "queued" | "uploading" | "generating" | "done" | "error";

interface QueueItem {
  id: string;
  file: File;
  name: string;
  ext: string;
  sizeLabel: string;
  status: QueueStatus;
  extractImages: boolean;
  /** This file's own latest partial SOP, so every tab keeps its stream. */
  progress?: SopGenerationProgress | null;
  draft?: SopDraft;
  error?: string;
}

interface DocumentUploadFormProps {
  onDraftReady: (draft: SopDraft) => void;
  /** See TextSopForm: lets a host switch its layout when the preview appears. */
  onGeneratingChange?: (generating: boolean) => void;
  /** "newTab" (default) opens the reviewed draft in a separate tab via the
   *  localStorage handoff, so the rest of a batch stays put on this page -
   *  the right choice on the standalone upload page. "inline" calls
   *  `onDraftReady` directly instead, for hosts (onboarding) that want the
   *  draft to replace this form in place rather than break out into a new
   *  tab that host's own step/progress chrome can't see. */
  reviewMode?: "newTab" | "inline";
  /** Caps how many files the queue accepts at once. Undefined (default)
   *  means no cap - the standalone upload page's batch behavior. Onboarding
   *  passes 1: a saved draft there completes onboarding and navigates away
   *  immediately, and the queue is local component state with no
   *  persistence, so a second queued-but-unreviewed file would silently
   *  vanish on that navigation rather than being lost visibly. */
  maxFiles?: number;
  /** Shown when a drop/selection would exceed `maxFiles`. */
  maxFilesNotice?: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getExt(filename: string): string {
  return filename.split(".").pop()?.toLowerCase() ?? "";
}

function getMimeType(file: File): string {
  if (file.type && file.type !== "application/octet-stream") return file.type;
  const map: Record<string, string> = {
    pdf: "application/pdf",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ppt: "application/vnd.ms-powerpoint",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  };
  return map[getExt(file.name)] ?? "application/octet-stream";
}

function fileTypeLabel(ext: string): string {
  if (ext === "pdf") return "PDF";
  if (ext === "docx") return "Word";
  return "PowerPoint";
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function DocumentUploadForm({
  onDraftReady,
  onGeneratingChange,
  reviewMode = "newTab",
  maxFiles,
  maxFilesNotice,
}: DocumentUploadFormProps): JSX.Element {
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  /** Which file's stream the preview is showing. Only meaningful in a batch,
   *  where one tab per file replaces the single preview. */
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [limitNotice, setLimitNotice] = useState<string | null>(null);
  const atLimit = maxFiles !== undefined && queue.length >= maxFiles;

  const fileInputRef = useRef<HTMLInputElement>(null);
  const tabStripRef = useRef<HTMLDivElement>(null);

  const hasResults = queue.some((q) => q.status === "done" || q.status === "error");
  const isBatch = queue.length > 1;

  // ── File selection ────────────────────────────────────────────────────────

  const validateFile = useCallback((file: File): string | null => {
    const ext = getExt(file.name);
    if (ext === "doc") {
      return `"${file.name}" is a legacy .doc file, which isn't supported. Save it as .docx (in Word: File > Save As > Word Document) and upload that instead.`;
    }
    if (!ACCEPTED_EXTS.has(ext)) {
      return `".${ext}" files are not supported. Please upload a PDF, Word, or PowerPoint file.`;
    }
    if (file.size > MAX_DOCUMENT_BYTES) {
      return `"${file.name}" is ${formatSize(file.size)} - the ${megabytes(MAX_DOCUMENT_BYTES)} MB limit applies.`;
    }
    return null;
  }, []);

  const addFiles = useCallback(
    (files: FileList | File[]) => {
      const incoming = Array.from(files);
      setGlobalError(null);
      setLimitNotice(null);

      const newItems: QueueItem[] = [];
      const errors: string[] = [];

      for (const file of incoming) {
        const err = validateFile(file);
        if (err) {
          errors.push(err);
          continue;
        }
        newItems.push({
          id: crypto.randomUUID(),
          file,
          name: file.name,
          ext: getExt(file.name),
          sizeLabel: formatSize(file.size),
          status: "queued",
          extractImages: true,
        });
      }

      const room = maxFiles === undefined ? newItems.length : Math.max(0, maxFiles - queue.length);
      const accepted = newItems.slice(0, room);
      const rejected = newItems.length - accepted.length;

      if (accepted.length > 0) {
        setQueue((prev) => [...prev, ...accepted]);
      }
      if (rejected > 0) {
        setLimitNotice(
          maxFilesNotice ??
            `You can upload ${maxFiles} file${maxFiles === 1 ? "" : "s"} at a time here. Finish this SOP and you'll be able to upload more from your dashboard.`
        );
      }
      if (errors.length > 0) {
        setGlobalError(errors.join(" "));
      }
    },
    [validateFile, maxFiles, maxFilesNotice, queue.length]
  );

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files && e.target.files.length > 0) addFiles(e.target.files);
      e.target.value = "";
    },
    [addFiles]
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
      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        addFiles(e.dataTransfer.files);
      }
    },
    [addFiles]
  );

  const handleRemove = useCallback((id: string) => {
    setQueue((prev) => prev.filter((q) => q.id !== id));
    setLimitNotice(null);
  }, []);

  const handleToggleExtractImages = useCallback((id: string, extractImages: boolean) => {
    setQueue((prev) => prev.map((q) => (q.id === id ? { ...q, extractImages } : q)));
  }, []);

  const handleReset = useCallback(() => {
    setQueue([]);
    setGlobalError(null);
    setLimitNotice(null);
  }, []);

  // ── Processing ────────────────────────────────────────────────────────────


  /** Merges a patch into one queued file, leaving the rest of it - and every
   *  other file, which may be mid-stream - untouched. */
  const patchItem = useCallback((id: string, patch: Partial<QueueItem>) => {
    setQueue((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  }, []);

  /** Returns the patch for its file rather than a whole item: several files
   *  run at once, and each is streaming progress into its own queue entry
   *  while this runs, so a snapshot written back wholesale would clobber it. */
  const processOne = useCallback(
    async (item: QueueItem): Promise<Partial<QueueItem>> => {
      const supabase = createClient();
      const {
        data: { user },
        error: authErr,
      } = await supabase.auth.getUser();

      if (authErr || !user) {
        return { status: "error", error: "You must be signed in. Please refresh and try again." };
      }

      patchItem(item.id, { status: "uploading", progress: null, error: undefined });

      const storageKey = `${user.id}/${crypto.randomUUID()}.${item.ext}`;
      const { error: uploadError } = await supabase.storage
        .from(BUCKET)
        .upload(storageKey, item.file, {
          contentType: getMimeType(item.file),
          upsert: false,
        });

      if (uploadError) {
        return { status: "error", error: `Upload failed: ${uploadError.message}` };
      }

      patchItem(item.id, { status: "generating" });

      const result = await streamDocumentSop(
        storageKey,
        item.name,
        { extractImages: item.extractImages },
        (progress) => patchItem(item.id, { progress })
      );

      if (result.error || !result.draft) {
        return { status: "error", error: result.error ?? "Generation failed.", progress: null };
      }

      // The finished draft, not the last partial: see draft-to-progress.ts.
      return { status: "done", draft: result.draft, progress: draftToProgress(result.draft) };
    },
    [patchItem]
  );

  const handleGenerate = useCallback(async () => {
    const pending = queue.filter((q) => q.status !== "done"); // re-runs after a partial failure
    if (pending.length === 0) return;

    setGlobalError(null);
    setIsProcessing(true);
    setActiveTabId(pending[0].id);
    onGeneratingChange?.(true);

    // Bounded parallelism: a worker takes the next pending file whenever it
    // finishes one, so at most CONCURRENCY generations are open at a time.
    let cursor = 0;
    const runWorker = async (): Promise<void> => {
      for (;;) {
        const item = pending[cursor];
        if (!item) return;
        cursor += 1;
        patchItem(item.id, await processOne(item));
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, pending.length) }, runWorker)
    );

    setIsProcessing(false);
    onGeneratingChange?.(false);
  }, [queue, processOne, patchItem, onGeneratingChange]);

  const handleReview = useCallback(
    (item: QueueItem) => {
      if (!item.draft) return;

      if (reviewMode === "inline") {
        onDraftReady(item.draft);
      } else {
        // Opens the draft in a new tab (via a one-time localStorage handoff,
        // see preview-handoff.ts) rather than swapping this page's content,
        // so this upload page - and the rest of the batch - stays put.
        const previewId = crypto.randomUUID();
        try {
          window.localStorage.setItem(previewDraftKey(previewId), JSON.stringify(item.draft));
          // No window-features string here on purpose - passing one (even
          // just "noopener,noreferrer") makes Safari open this as a popup
          // window instead of a tab. Null the opener manually instead to
          // keep the same security benefit without forcing popup chrome.
          const opened = window.open(`/dashboard/sops/new/document/preview/${previewId}`, "_blank");
          if (opened) opened.opener = null;
        } catch {
          // localStorage unavailable (e.g. private browsing) - fall back to
          // reviewing in place rather than silently doing nothing.
          onDraftReady(item.draft);
        }
      }

      // Remove it from the batch queue so re-opening this tab later doesn't
      // re-offer an already-reviewed draft.
      setQueue((prev) => prev.filter((q) => q.id !== item.id));
    },
    [onDraftReady, reviewMode]
  );

  const anyQueued = queue.some((q) => q.status === "queued");
  const settledCount = queue.filter((q) => q.status === "done" || q.status === "error").length;
  /** The tab being shown. Falls back to the first file, so reviewing (which
   *  removes a file from the queue) can't leave the panel pointing at nothing. */
  const activeItem = queue.find((q) => q.id === activeTabId) ?? queue[0];

  const statusLabel = useCallback((item: QueueItem): string => {
    if (item.status === "queued") return "Waiting";
    if (item.status === "uploading") return "Uploading";
    if (item.status === "error") return "Failed";
    if (item.status === "done") return "Ready";
    const steps = item.progress?.steps.length ?? 0;
    return steps > 0 ? `Step ${steps}` : "Reading";
  }, []);

  // A batch's preview never scrolls itself (its tabs remount the card on every
  // click), so bring the run into view once, when it starts.
  useEffect(() => {
    if (!isProcessing) return;
    tabStripRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [isProcessing]);

  const previewLabel = useCallback((item: QueueItem): string => {
    if (item.status === "queued") return `${item.name} is next in line`;
    if (item.status === "uploading") return `Uploading ${item.name}`;
    return `Reading ${item.name}`;
  }, []);

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className={styles.wrapper}>
      {globalError && (
        <div className={styles.errorBanner} role="alert">
          <span>{globalError}</span>
          <button
            type="button"
            className={styles.errorDismiss}
            onClick={() => setGlobalError(null)}
            aria-label="Dismiss error"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
      )}

      {limitNotice && (
        <div className={styles.limitNotice} role="status">
          <span>{limitNotice}</span>
        </div>
      )}

      {/* ── Processing state ──────────────────────────────────────────────── */}
      {isProcessing && activeItem && (
        <>
          {isBatch ? (
            <>
              <p className={styles.processingNote}>
                {settledCount} of {queue.length} files processed - each one is writing its
                own SOP below.
              </p>
              {/* One tab per file. Several generate at once (see CONCURRENCY),
                  so each tab holds a stream that is genuinely live; switching
                  tabs only changes which one you are watching. */}
              <div
                className={styles.tabStrip}
                role="tablist"
                aria-label="Uploaded documents"
                ref={tabStripRef}
              >
                {queue.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    id={`doc-tab-${item.id}`}
                    aria-selected={item.id === activeItem.id}
                    aria-controls={`doc-panel-${item.id}`}
                    className={`${styles.tab} ${item.id === activeItem.id ? styles.tabActive : ""}`}
                    onClick={() => setActiveTabId(item.id)}
                  >
                    <span
                      className={`${styles.tabDot} ${
                        item.status === "done"
                          ? styles.tabDotDone
                          : item.status === "error"
                          ? styles.tabDotError
                          : item.status === "queued"
                          ? styles.tabDotQueued
                          : styles.tabDotLive
                      }`}
                      aria-hidden="true"
                    />
                    <span className={styles.tabName}>{item.name}</span>
                    <span className={styles.tabStatus}>{statusLabel(item)}</span>
                  </button>
                ))}
              </div>
            </>
          ) : null}

          <div
            role={isBatch ? "tabpanel" : undefined}
            id={isBatch ? `doc-panel-${activeItem.id}` : undefined}
            aria-labelledby={isBatch ? `doc-tab-${activeItem.id}` : undefined}
          >
            {activeItem.status === "error" ? (
              <div className={styles.tabPanelError} role="alert">
                <p className={styles.resultsTitle}>{activeItem.name} couldn&apos;t be read</p>
                <p className={styles.fileMetaError}>{activeItem.error}</p>
              </div>
            ) : (
              <>
                {activeItem.status === "done" && (
                  <div className={styles.tabPanelDone}>
                    <p className={styles.resultsSubtitle}>
                      {activeItem.name} is finished. The rest of the batch is still running.
                    </p>
                    <Button
                      type="button"
                      onClick={() => handleReview(activeItem)}
                      title={reviewMode === "inline" ? undefined : "Opens in a new tab"}
                    >
                      Review →
                    </Button>
                  </div>
                )}
                <StreamingSopPreview
                  // Keyed by file: switching tabs must swap the card, not
                  // reconcile one file's steps into another's.
                  key={activeItem.id}
                  progress={activeItem.progress ?? null}
                  label={previewLabel(activeItem)}
                  inputType="document"
                  headline={activeItem.status === "done" ? "Ready to review" : undefined}
                  live={activeItem.status !== "done"}
                  // A batch scrolls once, when the run starts; scrolling again
                  // on every tab click would yank the page out from under it.
                  scrollOnMount={!isBatch}
                />
              </>
            )}
          </div>
        </>
      )}

      {/* ── Results (post-processing) ────────────────────────────────────── */}
      {!isProcessing && hasResults && (
        <div className={styles.resultsSection}>
          <div className={styles.resultsHeader}>
            <p className={styles.resultsTitle}>
              {isBatch
                ? `${queue.filter((q) => q.status === "done").length} of ${queue.length} SOPs generated`
                : "SOP generated"}
            </p>
            {isBatch && (
              <p className={styles.resultsSubtitle}>
                Each file became its own SOP. Review and save them one at a time.
              </p>
            )}
          </div>

          <div className={styles.resultsList}>
            {queue.map((item) => (
              <div key={item.id} className={styles.resultCard}>
                <div className={styles.fileIcon} aria-hidden="true">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                  </svg>
                </div>
                <div className={styles.fileDetails}>
                  <p className={styles.fileName}>{item.name}</p>
                  {item.status === "done" && item.draft ? (
                    <p className={styles.fileMeta}>{item.draft.title}</p>
                  ) : item.status === "error" ? (
                    <p className={styles.fileMetaError}>{item.error}</p>
                  ) : (
                    <p className={styles.fileMeta}>{fileTypeLabel(item.ext)} · {item.sizeLabel}</p>
                  )}
                </div>
                {item.status === "done" && (
                  <Button
                    type="button"
                    onClick={() => handleReview(item)}
                    title={reviewMode === "inline" ? undefined : "Opens in a new tab"}
                  >
                    Review →
                  </Button>
                )}
                {item.status === "error" && (
                  <button
                    type="button"
                    className={styles.retryBtn}
                    onClick={() =>
                      setQueue((prev) =>
                        prev.map((q) => (q.id === item.id ? { ...q, status: "queued", error: undefined } : q))
                      )
                    }
                  >
                    Retry
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className={styles.resultsFooter}>
            <button type="button" className={styles.restartBtn} onClick={handleReset}>
              ← Start over
            </button>
            {anyQueued && (
              <Button type="button" onClick={handleGenerate}>
                Process remaining
              </Button>
            )}
          </div>
        </div>
      )}

      {/* ── Idle: drop zone + queue ───────────────────────────────────────── */}
      {!isProcessing && !hasResults && (
        <>
          {queue.length === 0 ? (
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
              aria-label="Upload a PDF, Word, or PowerPoint document"
            >
              <div className={styles.dropZoneIcon} aria-hidden="true">
                <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                  <line x1="12" y1="18" x2="12" y2="12" />
                  <polyline points="9 15 12 12 15 15" />
                </svg>
              </div>
              <p className={styles.dropZoneTitle}>
                {maxFiles === 1 ? "Drop your document here" : "Drop your document(s) here"}
              </p>
              <p className={styles.dropZoneSub}>
                {maxFiles === 1
                  ? "or click to browse"
                  : "or click to browse - upload multiple files to generate several SOPs at once"}
              </p>
              <span className={styles.dropZoneFormats}>PDF&nbsp;&middot;&nbsp;DOCX&nbsp;&middot;&nbsp;PPT&nbsp;&middot;&nbsp;PPTX</span>
            </div>
          ) : (
            <div className={styles.queueList}>
              {queue.map((item) => (
                <div key={item.id} className={styles.fileCard}>
                  <div className={styles.fileIcon} aria-hidden="true">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                      <polyline points="14 2 14 8 20 8" />
                    </svg>
                  </div>
                  <div className={styles.fileDetails}>
                    <p className={styles.fileName}>{item.name}</p>
                    <p className={styles.fileMeta}>{fileTypeLabel(item.ext)} · {item.sizeLabel}</p>
                    <label className={styles.extractImagesToggle}>
                      <input
                        type="checkbox"
                        checked={item.extractImages}
                        onChange={(e) => handleToggleExtractImages(item.id, e.target.checked)}
                      />
                      Extract images
                    </label>
                  </div>
                  <button
                    type="button"
                    className={styles.fileRemove}
                    onClick={() => handleRemove(item.id)}
                    aria-label={`Remove ${item.name}`}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  </button>
                </div>
              ))}
              {!atLimit && (
                <button
                  type="button"
                  className={styles.addMoreBtn}
                  onClick={() => fileInputRef.current?.click()}
                >
                  + Add another file
                </button>
              )}
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPT_ATTR}
            multiple={maxFiles !== 1}
            className={styles.hiddenInput}
            onChange={handleInputChange}
            aria-hidden="true"
            tabIndex={-1}
          />

          <div className={styles.footer}>
            <p className={styles.privacyNote}>
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
              Structure preserved · source file deleted after parsing
            </p>
            <Button type="button" onClick={handleGenerate} disabled={queue.length === 0 || !anyQueued}>
              {isBatch ? `Generate ${queue.length} SOPs →` : "Generate SOP →"}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
