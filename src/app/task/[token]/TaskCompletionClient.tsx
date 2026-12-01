"use client";

import { useState, useCallback, useMemo } from "react";
import { BookOpen, Footprints } from "lucide-react";
import type { GuestTaskData } from "@/app/actions/get-task-by-token";
import { completeGuestTask } from "@/app/actions/complete-guest-task";
import { SopContentPreview } from "@/features/sop-detail/components/SopContentPreview";
import SopRunView from "@/features/sop-detail/components/SopRunView";
import type { SopDraft } from "@/features/sop-generator/types";
import styles from "./task.module.css";

interface TaskCompletionClientProps {
  data: GuestTaskData;
  token: string;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function taskToDraft(sop: GuestTaskData["sop"]): SopDraft {
  return {
    title: sop.title,
    trigger: sop.trigger,
    steps: sop.steps,
    roles: sop.roles,
    notes: sop.notes,
    definitions: sop.definitions,
    inputType: sop.input_type,
    rawContent: "",
    unattachedMedia: sop.unattached_media,
  };
}

/**
 * The page a guest lands on from an assigned-task email.
 *
 * Renders through SopContentPreview, the same component /share and /embed
 * use. It previously hand-rolled its own markup that only printed step
 * titles, which silently dropped every step's details, screenshots,
 * extracted images, narration, and SLA - so a SOP built by screen recording
 * reached the assignee as a list of one-line headings with no pictures. The
 * data was always in the payload; nothing rendered it.
 *
 * The task-specific chrome (greeting, and the completion action that is the
 * whole point of the page) stays here and wraps that shared body.
 *
 * An assigned task opens as a walkthrough rather than a document: the
 * assignee works one step at a time, answers each decision the procedure
 * asks, and follows the path their answers describe to its end - which is
 * where marking the task complete lives. Reading the whole SOP end to end is
 * still one click away for anyone who wants the full picture first.
 *
 * That walkthrough is SopRunView, the same screen the dashboard's run mode
 * renders, so the assignee gets the run bar with its step count, the title,
 * description, trigger, steps card and glossary - not a bare step list. The
 * one difference is where the run bar leads: to the full document here,
 * back to the SOP page there.
 */
export function TaskCompletionClient({ data, token }: TaskCompletionClientProps): JSX.Element {
  const { sop } = data;
  const [completedAt, setCompletedAt] = useState(data.completedAt);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A task already marked complete has nothing left to walk, so it opens on
  // the full document instead.
  const [view, setView] = useState<"walk" | "read">(data.completedAt ? "read" : "walk");
  const [doneCount, setDoneCount] = useState(0);

  const draft = useMemo(() => taskToDraft(sop), [sop]);

  const handleProgress = useCallback((done: number) => {
    setDoneCount(done);
  }, []);

  const showRead = useCallback(() => setView("read"), []);
  const showWalk = useCallback(() => setView("walk"), []);

  const handleComplete = useCallback(async () => {
    setSubmitting(true);
    setError(null);
    const result = await completeGuestTask(token);
    setSubmitting(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setCompletedAt(new Date().toISOString());
  }, [token]);

  return (
    <div className={styles.page}>
      <header className={styles.topbar}>
        <span className={styles.topbarName}>Sendabrief</span>
        <div className={styles.topbarBadge}>
          <span className={styles.topbarDot} aria-hidden="true" />
          Task
        </div>
      </header>

      <main className={styles.main}>
        {data.guestName && <p className={styles.greeting}>Hi {data.guestName},</p>}

        {view === "walk" ? (
          /* The same screen the owner sees when they run this SOP from the
             dashboard: title, description, trigger, steps and glossary, with
             the run bar carrying the way out - here, the full document
             instead of the dashboard page. */
          <SopRunView
            title={sop.title}
            notes={sop.notes}
            trigger={sop.trigger}
            steps={sop.steps}
            roles={sop.roles}
            definitions={sop.definitions}
            doneCount={doneCount}
            exitLabel="Read the full SOP"
            exitIcon={<BookOpen size={13} aria-hidden="true" />}
            onExit={showRead}
            onProgress={handleProgress}
            onFinish={handleComplete}
            finishLabel="Mark task complete"
            finishing={submitting}
            finishError={error}
            finishedNote={completedAt ? `Completed ${formatDate(completedAt)}` : null}
          />
        ) : (
          <>
            {/* The read view prints the title itself, as part of the
                document, so only the task-level meta line goes above it. */}
            <p className={styles.meta}>
              Updated {formatDate(sop.updated_at)}
              {sop.roles.length > 0 && <> · {sop.roles.length} role{sop.roles.length !== 1 ? "s" : ""}</>}
            </p>

            <div className={styles.viewToggleRow}>
              <button type="button" className={styles.viewToggleBtn} onClick={showWalk}>
                <Footprints size={13} aria-hidden="true" /> Walk through it step by step
              </button>
            </div>

            <SopContentPreview draft={draft} linkSurface="task" />

            {error && <p className={styles.errorText}>{error}</p>}

            <div className={styles.footer}>
              {completedAt ? (
                <span className={styles.completedBadge}>Completed {formatDate(completedAt)}</span>
              ) : (
                <button type="button" className={styles.completeBtn} onClick={handleComplete} disabled={submitting}>
                  {submitting ? "Marking complete…" : "Mark as complete"}
                </button>
              )}
            </div>
          </>
        )}
      </main>

      <footer className={styles.poweredBy}>
        Powered by{" "}
        <a href="https://sendabrief.com" className={styles.poweredByLink} target="_blank" rel="noopener noreferrer">
          Sendabrief
        </a>
      </footer>
    </div>
  );
}
