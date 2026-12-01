"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { SopDraft } from "@/features/sop-generator/types";
import type { ConflictingSop } from "@/app/actions/detect-sop-conflict";
import type { PlanTier, SopStep } from "@/types/supabase";
import { UpgradePrompt } from "@/components/UpgradePrompt";
import { getPlanLimits } from "@/lib/plan-gates";
import styles from "./ConflictModal.module.css";

// ── Types ──────────────────────────────────────────────────────────────────

interface ConflictModalProps {
  existing: ConflictingSop;
  draft: SopDraft;
  plan: PlanTier;
  reason?: string;
  isUpdating: boolean;
  onUpdateExisting: () => void;
  onSaveAsNew: () => void;
  onDiscard: () => void;
}

// ── Helpers ────────────────────────────────────────────────────────────────

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

// ── Step list sub-component ────────────────────────────────────────────────

interface StepListProps {
  steps: SopStep[];
  maxVisible?: number;
}

function StepList({ steps, maxVisible = 3 }: StepListProps): JSX.Element {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? steps : steps.slice(0, maxVisible);
  const hidden = steps.length - maxVisible;

  return (
    <div className={styles.stepList}>
      <ol className={styles.stepOl}>
        {visible.map((s) => (
          <li key={s.order} className={styles.stepItem}>
            <span className={styles.stepNum} aria-hidden="true">{s.order}</span>
            <span className={styles.stepText}>{s.text}</span>
          </li>
        ))}
      </ol>
      {steps.length > maxVisible && (
        <button
          type="button"
          className={styles.showMoreBtn}
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded
            ? "Show less"
            : `+${hidden} more step${hidden === 1 ? "" : "s"}`}
        </button>
      )}
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────

export default function ConflictModal({
  existing,
  draft,
  plan,
  reason,
  isUpdating,
  onUpdateExisting,
  onSaveAsNew,
  onDiscard,
}: ConflictModalProps): JSX.Element {
  const canUpdateExisting = getPlanLimits(plan).conflictDetection;
  const [showSteps, setShowSteps] = useState(false);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isUpdating) onDiscard();
    },
    [onDiscard, isUpdating]
  );

  useEffect(() => {
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  const handleOverlayClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (e.target === e.currentTarget && !isUpdating) onDiscard();
    },
    [onDiscard, isUpdating]
  );

  return (
    <div
      className={styles.overlay}
      onClick={handleOverlayClick}
      role="dialog"
      aria-modal="true"
      aria-labelledby="conflict-title"
    >
      <div className={styles.dialog}>

        {/* ── Header ─────────────────────────────────────────────────── */}
        <div className={styles.header}>
          <div className={styles.iconWrap} aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
              <line x1="12" y1="9" x2="12" y2="13"/>
              <line x1="12" y1="17" x2="12.01" y2="17"/>
            </svg>
          </div>
          <div className={styles.headerText}>
            <h2 id="conflict-title" className={styles.title}>
              Possible duplicate detected
            </h2>
            <p className={styles.subtitle}>
              This SOP looks similar to one already in your library. How would you like to proceed?
            </p>
          </div>
        </div>

        {/* ── Claude's reason ─────────────────────────────────────────── */}
        {reason && (
          <div className={styles.reasonBanner} role="note">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="10"/>
              <line x1="12" y1="8" x2="12" y2="12"/>
              <line x1="12" y1="16" x2="12.01" y2="16"/>
            </svg>
            <span>{reason}</span>
          </div>
        )}

        {/* ── Side-by-side comparison ──────────────────────────────────── */}
        <div className={styles.comparison}>

          {/* Existing column */}
          <div className={styles.column}>
            <div className={styles.columnLabel}>
              <span className={styles.labelDot} data-variant="existing" aria-hidden="true" />
              Existing SOP
              <span className={styles.columnMeta}>updated {formatDate(existing.updated_at)}</span>
            </div>
            <div className={styles.card}>
              <div className={styles.cardTop}>
                <p className={styles.sopTitle}>{existing.title}</p>
                <Link
                  href={`/dashboard/sops/${existing.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.viewLink}
                  tabIndex={-1}
                >
                  View full SOP
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
                    <polyline points="15 3 21 3 21 9"/>
                    <line x1="10" y1="14" x2="21" y2="3"/>
                  </svg>
                </Link>
              </div>
              {existing.trigger && (
                <p className={styles.sopTrigger}>
                  <span className={styles.fieldLabel}>Trigger</span>
                  {existing.trigger}
                </p>
              )}
              <p className={styles.sopMeta}>{existing.steps.length} {existing.steps.length === 1 ? "step" : "steps"}</p>
              {existing.roles.length > 0 && (
                <div className={styles.roles}>
                  {existing.roles.map((r) => (
                    <span key={r} className={styles.role}>{r}</span>
                  ))}
                </div>
              )}
              {showSteps && <StepList steps={existing.steps} />}
            </div>
          </div>

          {/* Arrow divider */}
          <div className={styles.arrowDivider} aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="5" y1="12" x2="19" y2="12"/>
              <polyline points="12 5 19 12 12 19"/>
            </svg>
          </div>

          {/* New draft column */}
          <div className={styles.column}>
            <div className={styles.columnLabel}>
              <span className={styles.labelDot} data-variant="new" aria-hidden="true" />
              New draft
            </div>
            <div className={styles.card}>
              <p className={styles.sopTitle}>{draft.title}</p>
              {draft.trigger && (
                <p className={styles.sopTrigger}>
                  <span className={styles.fieldLabel}>Trigger</span>
                  {draft.trigger}
                </p>
              )}
              <p className={styles.sopMeta}>{draft.steps.length} {draft.steps.length === 1 ? "step" : "steps"}</p>
              {draft.roles.length > 0 && (
                <div className={styles.roles}>
                  {draft.roles.map((r) => (
                    <span key={r} className={styles.role}>{r}</span>
                  ))}
                </div>
              )}
              {showSteps && <StepList steps={draft.steps} />}
            </div>
          </div>
        </div>

        {/* ── Toggle step comparison ──────────────────────────────────── */}
        <button
          type="button"
          className={styles.toggleSteps}
          onClick={() => setShowSteps((v) => !v)}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {showSteps
              ? <><polyline points="18 15 12 9 6 15"/></>
              : <><polyline points="6 9 12 15 18 9"/></>
            }
          </svg>
          {showSteps ? "Hide step comparison" : "Compare steps side by side"}
        </button>

        {/* ── Version history note (Pro) ────────────────────────────────── */}
        {canUpdateExisting && (
          <p className={styles.versionNote}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="10"/>
              <polyline points="12 6 12 12 16 14"/>
            </svg>
            Updating the existing SOP will snapshot the current version to your version history, so you can restore it later.
          </p>
        )}

        {/* ── Actions ─────────────────────────────────────────────────── */}
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.btnDiscard}
            onClick={onDiscard}
            disabled={isUpdating}
          >
            Discard draft
          </button>

          <div className={styles.primaryActions}>
            <button
              type="button"
              className={styles.btnSaveNew}
              onClick={onSaveAsNew}
              disabled={isUpdating}
            >
              Save as new SOP
            </button>

            {canUpdateExisting ? (
              <button
                type="button"
                className={styles.btnUpdate}
                onClick={onUpdateExisting}
                disabled={isUpdating}
              >
                {isUpdating ? (
                  <>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={styles.spinIcon}>
                      <path d="M21 12a9 9 0 1 1-6.219-8.56"/>
                    </svg>
                    Updating…
                  </>
                ) : (
                  "Update existing SOP"
                )}
              </button>
            ) : (
              <UpgradePrompt inline feature="conflictDetection" requiredPlan="pro" />
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
