"use client";

import type { ReactNode } from "react";
import type { SopStep, SopDefinition } from "@/types/supabase";
import { highlightDefinitions } from "@/features/sop-generator/lib/highlight-definitions";
import type { ResolvedRichTextMap } from "@/lib/resolved-rich-text";
import SopWalkthrough from "./SopWalkthrough";
import styles from "./SopDetail.module.css";

export interface SopRunViewProps {
  title: string;
  notes?: string | null;
  trigger?: string | null;
  steps: SopStep[];
  roles: string[];
  definitions: SopDefinition[];
  /** Server-resolved SOP links for this reader, when the surface has them. */
  resolvedRichText?: ResolvedRichTextMap;
  /** Steps checked off so far, shown in the run bar. */
  doneCount: number;
  /** The way out of the run: back to the dashboard page, or to the document. */
  exitLabel: string;
  exitIcon?: ReactNode;
  onExit: () => void;
  /** Remounts the walkthrough when the content being run changes. */
  walkthroughKey?: string;
  onFinish?: (doneCount: number) => void;
  onProgress?: (doneCount: number, finished: boolean) => void;
  finishLabel?: string;
  finishing?: boolean;
  finishError?: string | null;
  finishedNote?: string | null;
}

/**
 * The screen a SOP is run on, shared by every surface that runs one: the
 * dashboard's run mode and the assigned-task page a guest lands on.
 *
 * It carries the same chrome the SOP reads in - title, description, trigger,
 * the steps card, the glossary - because a run is this document being
 * worked, not a different one. What it leaves behind is everything aimed at
 * readers and owners: tabs, sharing, access, editing, history.
 *
 * Both surfaces render through here so an assignee sees exactly what the
 * person who assigned the task sees when they run it themselves.
 */
export function SopRunView({
  title,
  notes,
  trigger,
  steps,
  roles,
  definitions,
  resolvedRichText,
  doneCount,
  exitLabel,
  exitIcon,
  onExit,
  walkthroughKey,
  onFinish,
  onProgress,
  finishLabel,
  finishing,
  finishError,
  finishedNote,
}: SopRunViewProps): JSX.Element {
  return (
    <>
      <div className={styles.runBar}>
        <button type="button" className={styles.runExitBtn} onClick={onExit}>
          {exitIcon}
          {exitLabel}
        </button>
        <span className={styles.runBarSpacer} aria-hidden="true" />
        <span className={styles.runCount}>
          {doneCount} {doneCount === 1 ? "step" : "steps"} done
        </span>
      </div>

      <div className={styles.runInner}>
        <div className={styles.runHeader}>
          <h1 className={styles.title}>{title}</h1>
          {notes && (
            <p className={styles.description}>
              {highlightDefinitions(notes, definitions, styles.glossaryTerm)}
            </p>
          )}
        </div>

        <div className={styles.cardGroup}>
          <div className={styles.card}>
            {trigger && (
              <div className={styles.section}>
                <p className={styles.sectionLabel}>Trigger</p>
                <p className={styles.sectionText}>{trigger}</p>
              </div>
            )}

            <div className={styles.section}>
              <div className={styles.sectionLabelRow}>
                <p className={styles.sectionLabel}>Steps</p>
              </div>
              <SopWalkthrough
                key={walkthroughKey}
                steps={steps}
                roles={roles}
                definitions={definitions}
                resolvedRichText={resolvedRichText}
                onFinish={onFinish}
                onProgress={onProgress}
                finishLabel={finishLabel}
                finishing={finishing}
                finishError={finishError}
                finishedNote={finishedNote}
              />
            </div>
          </div>

          {definitions.length > 0 && (
            <div className={styles.printGroup}>
              <div className={styles.section}>
                <p className={styles.sectionLabel}>Definitions</p>
                <dl className={styles.definitionsList}>
                  {definitions.map((d) => (
                    <div key={d.term} className={styles.definitionRow}>
                      <dt className={styles.definitionTerm}>{d.term}:</dt>
                      <dd className={styles.definitionText}>{d.definition}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

export default SopRunView;
