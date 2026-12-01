"use client";

import { useCallback, useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { generateRecordingSummary } from "@/app/actions/generate-recording-summary";
import styles from "./RecordingDetailsModal.module.css";

interface RecordingDetailsModalProps {
  sessionId: string;
  isImporting: boolean;
  importError?: string | null;
  onConfirm: (title: string, description: string) => void;
  onCancel: () => void;
}

export default function RecordingDetailsModal({
  sessionId,
  isImporting,
  importError,
  onConfirm,
  onCancel,
}: RecordingDetailsModalProps): JSX.Element {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isImporting) onCancel();
    },
    [onCancel, isImporting]
  );

  useEffect(() => {
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  const handleOverlayClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (e.target === e.currentTarget && !isImporting) onCancel();
    },
    [onCancel, isImporting]
  );

  const handleGenerate = useCallback(async () => {
    setIsGenerating(true);
    setGenerateError(null);
    const result = await generateRecordingSummary(sessionId);
    setIsGenerating(false);
    if (result.error || !result.title || !result.description) {
      setGenerateError(result.error ?? "Failed to generate a title and description.");
      return;
    }
    setTitle(result.title);
    setDescription(result.description);
  }, [sessionId]);

  const canContinue = title.trim().length > 0 && description.trim().length > 0 && !isImporting;

  return (
    <div
      className={styles.overlay}
      onClick={handleOverlayClick}
      role="dialog"
      aria-modal="true"
      aria-labelledby="recording-details-title"
    >
      <div className={styles.dialog}>
        <h2 id="recording-details-title" className={styles.title}>
          Name this process
        </h2>
        <p className={styles.subtitle}>
          Give this SOP a title and description before reviewing the captured steps.
        </p>

        <button
          type="button"
          className={styles.generateBtn}
          onClick={handleGenerate}
          disabled={isGenerating || isImporting}
        >
          <Sparkles size={14} strokeWidth={2.25} />
          {isGenerating ? "Generating…" : "Generate with AI"}
        </button>
        {generateError && <p className={styles.errorText}>{generateError}</p>}

        <div className={styles.field}>
          <label className={styles.label} htmlFor="recording-title">
            Title
          </label>
          <input
            id="recording-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Approve a client invoice in QuickBooks"
            className={styles.input}
            disabled={isImporting}
          />
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="recording-description">
            Description
          </label>
          <textarea
            id="recording-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What does this process accomplish, and when should someone follow it?"
            className={styles.textarea}
            rows={3}
            disabled={isImporting}
          />
        </div>

        {importError && <p className={styles.errorText}>{importError}</p>}

        <div className={styles.actions}>
          <button type="button" className={styles.btnCancel} onClick={onCancel} disabled={isImporting}>
            Cancel
          </button>
          <button
            type="button"
            className={styles.btnContinue}
            onClick={() => onConfirm(title.trim(), description.trim())}
            disabled={!canContinue}
          >
            {isImporting ? "Loading…" : "Continue"}
          </button>
        </div>
      </div>
    </div>
  );
}
