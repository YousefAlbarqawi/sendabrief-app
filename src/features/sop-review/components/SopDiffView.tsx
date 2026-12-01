"use client";

import { useMemo } from "react";
import { SopContentPreview, type StepIndicator } from "@/features/sop-detail/components/SopContentPreview";
import type { SopDraft } from "@/features/sop-generator/types";
import type { SopDefinition } from "@/types/supabase";
import type { SopDiffResult } from "@/features/sop-review/lib/diff-sop";
import styles from "./SopDiffView.module.css";

type StepStatus = "added" | "removed" | "changed" | "unchanged";

interface SopDiffViewProps {
  diff: SopDiffResult;
  before: SopDraft | null;
  after: SopDraft;
  beforeLabel?: string;
  afterLabel?: string;
}

const REMOVED: StepIndicator = { className: styles.dotRemoved, label: "Removed" };
const ADDED: StepIndicator = { className: styles.dotAdded, label: "Added" };
/** Older/"before" side keeps an amber "modified" dot; the newer/"after"
 *  side always shows green (it's what's live now) even for edits, not
 *  just brand-new additions - only the before side needs to distinguish
 *  "modified" from "brand new" since "added" isn't possible there. */
const CHANGED_BEFORE: StepIndicator = { className: styles.dotChanged, label: "Changed" };
const CHANGED_AFTER: StepIndicator = { className: styles.dotAdded, label: "Changed" };

/**
 * Side-by-side comparison of two SOP versions, rendered with the exact same
 * component (and stylesheet) as the live SOP detail page, so what a
 * reviewer sees here matches what they'd see on the real page - just two
 * independent columns, each with a small dot next to whatever changed
 * (title, trigger, description, roles, definitions, steps) rather than a
 * bespoke diff-only view or a full-block highlight.
 */
export function SopDiffView({ diff, before, after, beforeLabel = "Current", afterLabel = "Proposed" }: SopDiffViewProps): JSX.Element {
  // Keyed by array position rather than step object identity - the diff and
  // the raw before/after drafts arrive as separate props from a Server
  // Component, and object identity between them isn't guaranteed to survive
  // that boundary, even when both ultimately point at the same underlying
  // step data.
  const { beforeStatus, afterStatus } = useMemo(() => {
    const beforeStatus = new Map<number, StepStatus>();
    const afterStatus = new Map<number, StepStatus>();
    for (const entry of diff.stepDiff) {
      if (entry.beforeIndex !== undefined) beforeStatus.set(entry.beforeIndex, entry.status);
      if (entry.afterIndex !== undefined) afterStatus.set(entry.afterIndex, entry.status);
    }
    return { beforeStatus, afterStatus };
  }, [diff.stepDiff]);

  const beforeStepIndicator = (index: number): StepIndicator | null => {
    const status = beforeStatus.get(index);
    if (status === "removed") return REMOVED;
    if (status === "changed") return CHANGED_BEFORE;
    return null;
  };
  const afterStepIndicator = (index: number): StepIndicator | null => {
    const status = afterStatus.get(index);
    if (status === "added") return ADDED;
    if (status === "changed") return CHANGED_AFTER;
    return null;
  };

  const rolesRemoved = new Set(diff.fieldChanges.roles.removed);
  const rolesAdded = new Set(diff.fieldChanges.roles.added);
  const defsRemoved = new Set(diff.fieldChanges.definitions.removed.map((d) => d.term));
  const defsAdded = new Set(diff.fieldChanges.definitions.added.map((d) => d.term));
  const defsChanged = new Set(diff.fieldChanges.definitions.changed.map((d) => d.term));

  const beforeDefIndicator = (d: SopDefinition): StepIndicator | null => {
    if (defsRemoved.has(d.term)) return REMOVED;
    if (defsChanged.has(d.term)) return CHANGED_BEFORE;
    return null;
  };
  const afterDefIndicator = (d: SopDefinition): StepIndicator | null => {
    if (defsAdded.has(d.term)) return ADDED;
    if (defsChanged.has(d.term)) return CHANGED_AFTER;
    return null;
  };

  const mediaRemoved = new Set(diff.fieldChanges.unattachedMedia.removed);
  const mediaAdded = new Set(diff.fieldChanges.unattachedMedia.added);

  const hasChanges =
    diff.fieldChanges.title ||
    diff.fieldChanges.trigger ||
    diff.fieldChanges.notes ||
    diff.fieldChanges.roles.added.length > 0 ||
    diff.fieldChanges.roles.removed.length > 0 ||
    diff.fieldChanges.definitions.added.length > 0 ||
    diff.fieldChanges.definitions.removed.length > 0 ||
    diff.fieldChanges.definitions.changed.length > 0 ||
    diff.fieldChanges.unattachedMedia.added.length > 0 ||
    diff.fieldChanges.unattachedMedia.removed.length > 0 ||
    diff.stepDiff.some((e) => e.status !== "unchanged");

  return (
    <div className={styles.diffSection}>
      <div className={styles.columnHeaders}>
        <span className={styles.columnHeaderLabel}>{beforeLabel}</span>
        <span className={styles.columnHeaderLabel}>{afterLabel}</span>
      </div>

      {!hasChanges && <p className={styles.noChanges}>No differences between these two versions.</p>}

      <div className={styles.compareCols}>
        <div className={styles.compareCol}>
          {before ? (
            <SopContentPreview
              draft={before}
              titleIndicator={diff.fieldChanges.title ? CHANGED_BEFORE : null}
              triggerIndicator={diff.fieldChanges.trigger ? CHANGED_BEFORE : null}
              notesIndicator={diff.fieldChanges.notes ? CHANGED_BEFORE : null}
              stepIndicator={(_step, index) => beforeStepIndicator(index)}
              roleIndicator={(role) => (rolesRemoved.has(role) ? REMOVED : null)}
              definitionIndicator={beforeDefIndicator}
              unattachedMediaIndicator={(url) => (mediaRemoved.has(url) ? REMOVED : null)}
            />
          ) : (
            <p className={styles.noChanges}>No earlier version.</p>
          )}
        </div>
        <div className={styles.compareCol}>
          <SopContentPreview
            draft={after}
            titleIndicator={diff.fieldChanges.title ? CHANGED_AFTER : null}
            triggerIndicator={diff.fieldChanges.trigger ? CHANGED_AFTER : null}
            notesIndicator={diff.fieldChanges.notes ? CHANGED_AFTER : null}
            stepIndicator={(_step, index) => afterStepIndicator(index)}
            roleIndicator={(role) => (rolesAdded.has(role) ? ADDED : null)}
            definitionIndicator={afterDefIndicator}
            unattachedMediaIndicator={(url) => (mediaAdded.has(url) ? ADDED : null)}
          />
        </div>
      </div>
    </div>
  );
}
