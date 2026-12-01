"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import {
  ChevronUp,
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  CircleDot,
  Clock,
  Copy,
  Flag,
  GitBranch,
  LocateFixed,
  MoreVertical,
  Paperclip,
  Trash2,
  Workflow,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import RichTextEditor, {
  type SopLinkingConfig,
} from "@/features/sop-generator/components/RichTextEditor";
import StepFlowchart from "@/features/sop-generator/components/StepFlowchart";
import ReviewScheduleField, {
  type ReviewScheduleSelection,
} from "@/features/sop-generator/components/ReviewScheduleField";
import { sanitizeStepHtml } from "@/features/sop-generator/lib/sanitize-html";
import { stepType as getStepType } from "@/features/sop-generator/lib/step-flow";
import { useStepJump } from "@/features/sop-generator/hooks/useStepJump";
import type { SopDraft } from "@/features/sop-generator/types";
import type { SopDefinition, SopStep, SopStepBranch, SopStepType } from "@/types/supabase";
import styles from "@/features/sop-detail/components/SopDetail.module.css";
import { InlineMultiline } from "@/features/sop-generator/components/InlineMultiline";

// ── Step title / details split ───────────────────────────────────────────
//
// Matches the confirmed SweetProcess mechanic: every step gets its own
// short title AND an optional description where formatting/media/links can
// be embedded — two distinct fields, not one merged blob. `.text` is the
// title, authored directly as plain text. `.richText` is the optional
// "Details" body, independent of the title, only present if the user (or
// an upstream AI input) explicitly added detail beyond the title.

// ── Constants ──────────────────────────────────────────────────────────────

/** Exported so the /try streaming preview labels its input the same way
 *  the finished draft does. */
export const INPUT_TYPE_LABELS: Record<string, string> = {
  transcript: "Transcript",
  audio: "Audio",
  chat: "Chat",
  describe: "Describe",
};

// ── Helpers ────────────────────────────────────────────────────────────────

function reorder(steps: SopStep[]): SopStep[] {
  return steps.map((s, i) => ({ ...s, order: i + 1 }));
}

function backfillStepIds(steps: SopStep[]): SopStep[] {
  return steps.map((s) => (s.id ? s : { ...s, id: crypto.randomUUID() }));
}

function newBranch(): SopStepBranch {
  return { id: crypto.randomUUID(), label: "", targetStepId: null };
}

// ── Local draft-recovery safety net ─────────────────────────────────────────
//
// Not server autosave — this flow only gets a database row once the user
// explicitly saves (save triggers duplicate-detection against the whole
// library, so silently re-triggering that on every keystroke would be
// disruptive). Instead we debounce a copy of in-progress edits into
// localStorage, purely so a closed tab or crash doesn't lose work. It's
// cleared the moment a real save is attempted or the user starts over.

const AUTOSAVE_DEBOUNCE_MS = 800;

interface LocalDraftSnapshot {
  title: string;
  notes: string;
  trigger: string;
  steps: SopStep[];
  savedAt: number;
}

function localDraftKey(inputType: string, namespace?: string): string {
  // Namespaced so unrelated editing contexts on the same origin don't share a
  // recovery slot. Without this, the public /try editor and the signed-in
  // dashboard both write `...:text` and offer each other's snapshots back —
  // confirmed live, where /try surfaced a days-old dashboard draft.
  return namespace
    ? `sendabrief:sop-draft-recovery:${namespace}:${inputType}`
    : `sendabrief:sop-draft-recovery:${inputType}`;
}

function readLocalDraft(inputType: string, namespace?: string): LocalDraftSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(localDraftKey(inputType, namespace));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalDraftSnapshot>;
    if (!parsed || typeof parsed.savedAt !== "number" || !Array.isArray(parsed.steps)) return null;
    return {
      title: parsed.title ?? "",
      notes: parsed.notes ?? "",
      trigger: parsed.trigger ?? "",
      steps: parsed.steps,
      savedAt: parsed.savedAt,
    };
  } catch {
    return null;
  }
}

function writeLocalDraft(inputType: string, snapshot: LocalDraftSnapshot, namespace?: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(localDraftKey(inputType, namespace), JSON.stringify(snapshot));
  } catch {
    // Storage full/unavailable — the safety net just doesn't apply this time.
  }
}

function clearLocalDraft(inputType: string, namespace?: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(localDraftKey(inputType, namespace));
  } catch {
    // Nothing to do.
  }
}

function isMeaningfullyDifferent(
  snapshot: LocalDraftSnapshot,
  title: string,
  notes: string,
  trigger: string,
  steps: SopStep[]
): boolean {
  if (snapshot.title.trim() !== title.trim()) return true;
  if (snapshot.notes.trim() !== notes.trim()) return true;
  if (snapshot.trigger.trim() !== trigger.trim()) return true;
  if (snapshot.steps.length !== steps.length) return true;
  return snapshot.steps.some((s, i) => {
    const other = steps[i];
    if (!other) return true;
    return (
      s.text !== other.text ||
      s.richText !== other.richText ||
      (s.sla ?? "") !== (other.sla ?? "") ||
      (s.type ?? "step") !== (other.type ?? "step") ||
      JSON.stringify(s.branches ?? []) !== JSON.stringify(other.branches ?? [])
    );
  });
}

function relativeTime(ms: number): string {
  const diff = Date.now() - ms;
  const mins = Math.round(diff / 60000);
  if (mins < 1) return "just now";
  if (mins === 1) return "1 minute ago";
  if (mins < 60) return `${mins} minutes ago`;
  const hours = Math.round(mins / 60);
  if (hours === 1) return "1 hour ago";
  return `${hours} hours ago`;
}


// ── Main component ────────────────────────────────────────────────────────

interface SopDraftEditorProps {
  draft: SopDraft;
  onStartOver: () => void;
  onSave: (draft: SopDraft, review?: ReviewScheduleSelection | null) => void;
  isSaving?: boolean;
  /**
   * Shows the "schedule a review" field above the save button, on by default.
   * Opt-in per call site because this editor also runs outside a workspace
   * (the public /try flow), where there is no plan, no members, and nothing to
   * schedule against.
   */
  showReviewSchedule?: boolean;
  cancelLabel?: string;
  saveLabel?: string;
  savingLabel?: string;
  /**
   * Why the last save attempt failed, shown in the footer beside the button
   * that failed.
   *
   * The caller owns the message; this only guarantees it is rendered where the
   * click happened. Passing it down rather than rendering it at the call site
   * is the whole point: on /try the editor is tall enough that an error placed
   * after it sits below the fold, which is how a visitor on 2026-08-25 came to
   * click "Save to a free account" six times against a failing insert without
   * ever seeing that anything was wrong.
   */
  saveError?: string | null;
  /** Namespaces the local draft-recovery slot. Pass a stable value when this
   *  editor runs outside the dashboard (e.g. the public /try flow) so the two
   *  contexts don't offer each other's unsaved snapshots. */
  recoveryNamespace?: string;
  /** Enables the "link to another SOP" button inside each step's details. */
  sopLinking?: SopLinkingConfig;
}

export default function SopDraftEditor({
  draft: initialDraft,
  onStartOver,
  onSave,
  isSaving = false,
  cancelLabel = "Start over",
  saveLabel = "Save to library",
  savingLabel = "Saving…",
  saveError = null,
  recoveryNamespace,
  sopLinking,
  showReviewSchedule = false,
}: SopDraftEditorProps): JSX.Element {
  /**
   * Held in a ref, not state: the review selection never affects what this
   * component renders, and putting it in state would re-render the whole
   * editor (a large tree with a rich-text surface per step) on every change
   * to a dropdown that lives outside it.
   */
  const reviewRef = useRef<ReviewScheduleSelection | null>(null);
  const handleReviewChange = useCallback((selection: ReviewScheduleSelection | null) => {
    reviewRef.current = selection;
  }, []);
  const [title, setTitle] = useState(initialDraft.title);
  const [description, setDescription] = useState(initialDraft.notes ?? "");
  const [trigger, setTrigger] = useState(initialDraft.trigger ?? "");
  // Older/AI-generated steps predate stable ids (see SopStep.id) — backfill
  // once on mount so branch targets always have something to point at.
  const [steps, setSteps] = useState<SopStep[]>(() => backfillStepIds(initialDraft.steps));
  // Which steps have their optional "Details" body expanded — seeded from
  // steps that already have richText (e.g. reopening a saved draft).
  const [detailsOpen, setDetailsOpen] = useState<Set<number>>(
    () => new Set(initialDraft.steps.map((s, i) => (s.richText ? i : -1)).filter((i) => i >= 0))
  );
  // Which steps are folded down to just their title bar.
  const [collapsedSteps, setCollapsedSteps] = useState<Set<number>>(() => new Set());
  const [showFlowchart, setShowFlowchart] = useState(false);
  // Images extracted from an uploaded document that the user hasn't attached
  // to a step (or deleted) yet — see SopDraft.unattachedMedia. Never
  // auto-placed; the user picks a step explicitly via the menu below.
  const [unattachedMedia, setUnattachedMedia] = useState<string[]>(
    () => initialDraft.unattachedMedia ?? []
  );
  const [definitions, setDefinitions] = useState<SopDefinition[]>(
    () => initialDraft.definitions ?? []
  );

  const addDefinition = useCallback(() => {
    setDefinitions((prev) => [...prev, { term: "", definition: "" }]);
  }, []);

  const updateDefinition = useCallback(
    (index: number, patch: Partial<SopDefinition>) => {
      setDefinitions((prev) => prev.map((d, i) => (i === index ? { ...d, ...patch } : d)));
    },
    []
  );

  const removeDefinition = useCallback((index: number) => {
    setDefinitions((prev) => prev.filter((_, i) => i !== index));
  }, []);

  // ── Local draft-recovery safety net ──────────────────────────────────────

  const [recoverableDraft, setRecoverableDraft] = useState<LocalDraftSnapshot | null>(null);
  const [lastLocalSaveAt, setLastLocalSaveAt] = useState<number | null>(null);
  const hasResolvedRecovery = useRef(false);

  // On mount, check for a leftover draft from an earlier session before this
  // effect starts writing over it.
  useEffect(() => {
    const found = readLocalDraft(initialDraft.inputType, recoveryNamespace);
    if (found && isMeaningfullyDifferent(found, title, description, trigger, steps)) {
      setRecoverableDraft(found);
    }
    hasResolvedRecovery.current = true;
    // Only ever run this check once, on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!hasResolvedRecovery.current || recoverableDraft) return;
    const handle = window.setTimeout(() => {
      const savedAt = Date.now();
      writeLocalDraft(initialDraft.inputType, { title, notes: description, trigger, steps, savedAt }, recoveryNamespace);
      setLastLocalSaveAt(savedAt);
    }, AUTOSAVE_DEBOUNCE_MS);
    return () => window.clearTimeout(handle);
  }, [initialDraft.inputType, title, description, trigger, steps, recoverableDraft, recoveryNamespace]);

  const restoreLocalDraft = useCallback(() => {
    if (!recoverableDraft) return;
    setTitle(recoverableDraft.title);
    setDescription(recoverableDraft.notes);
    setTrigger(recoverableDraft.trigger);
    setSteps(backfillStepIds(recoverableDraft.steps));
    setDetailsOpen(
      new Set(recoverableDraft.steps.map((s, i) => (s.richText ? i : -1)).filter((i) => i >= 0))
    );
    setRecoverableDraft(null);
  }, [recoverableDraft]);

  const discardLocalDraft = useCallback(() => {
    clearLocalDraft(initialDraft.inputType, recoveryNamespace);
    setRecoverableDraft(null);
  }, [initialDraft.inputType, recoveryNamespace]);

  // ── Steps ─────────────────────────────────────────────────────────────────

  const updateStep = useCallback((index: number, patch: Partial<{ text: string }>) => {
    setSteps((prev) => prev.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  }, []);

  const updateStepSla = useCallback((index: number, sla: string) => {
    setSteps((prev) => prev.map((s, i) => (i === index ? { ...s, sla } : s)));
  }, []);

  const updateStepDetails = useCallback((index: number, html: string) => {
    const clean = sanitizeStepHtml(html);
    setSteps((prev) => prev.map((s, i) => (i === index ? { ...s, richText: clean } : s)));
  }, []);

  const toggleDetails = useCallback((index: number) => {
    setDetailsOpen((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }, []);

  const moveStep = useCallback((from: number, to: number) => {
    setSteps((prev) => {
      if (to < 0 || to >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return reorder(next);
    });
  }, []);

  const addStep = useCallback((type: SopStepType = "step") => {
    setSteps((prev) => {
      const step: SopStep = { id: crypto.randomUUID(), order: prev.length + 1, text: "", type };
      if (type === "decision") step.branches = [newBranch(), newBranch()];
      return reorder([...prev, step]);
    });
  }, []);

  const removeStep = useCallback((index: number) => {
    setSteps((prev) => reorder(prev.filter((_, i) => i !== index)));
    setCollapsedSteps((prev) => {
      const next = new Set<number>();
      prev.forEach((i) => {
        if (i < index) next.add(i);
        else if (i > index) next.add(i - 1);
      });
      return next;
    });
  }, []);

  const duplicateStep = useCallback((index: number) => {
    setSteps((prev) => {
      const next = [...prev];
      const original = prev[index];
      const clone: SopStep = {
        ...original,
        id: crypto.randomUUID(),
        branches: original.branches?.map((b) => ({ ...b, id: crypto.randomUUID() })),
      };
      next.splice(index + 1, 0, clone);
      return reorder(next);
    });
  }, []);

  const convertStepType = useCallback((index: number, newType: SopStepType) => {
    setSteps((prev) =>
      prev.map((s, i) => {
        if (i !== index) return s;
        if (newType === "decision") {
          return { ...s, type: newType, branches: s.branches?.length ? s.branches : [newBranch(), newBranch()] };
        }
        const rest = { ...s };
        delete rest.branches;
        return { ...rest, type: newType };
      })
    );
  }, []);

  const addBranch = useCallback((stepIndex: number) => {
    setSteps((prev) =>
      prev.map((s, i) => (i === stepIndex ? { ...s, branches: [...(s.branches ?? []), newBranch()] } : s))
    );
  }, []);

  const updateBranch = useCallback(
    (stepIndex: number, branchId: string, patch: Partial<SopStepBranch>) => {
      setSteps((prev) =>
        prev.map((s, i) =>
          i === stepIndex
            ? { ...s, branches: (s.branches ?? []).map((b) => (b.id === branchId ? { ...b, ...patch } : b)) }
            : s
        )
      );
    },
    []
  );

  const removeBranch = useCallback((stepIndex: number, branchId: string) => {
    setSteps((prev) =>
      prev.map((s, i) =>
        i === stepIndex ? { ...s, branches: (s.branches ?? []).filter((b) => b.id !== branchId) } : s
      )
    );
  }, []);

  const toggleCollapsed = useCallback((index: number) => {
    setCollapsedSteps((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }, []);

  // ── Unattached media (document-upload attachments) ───────────────────────

  const deleteUnattachedMedia = useCallback((url: string) => {
    setUnattachedMedia((prev) => prev.filter((u) => u !== url));
  }, []);

  const attachMediaToStep = useCallback((url: string, stepIndex: number) => {
    setSteps((prev) =>
      prev.map((s, i) => (i === stepIndex ? { ...s, extractedMediaUrl: url } : s))
    );
    setUnattachedMedia((prev) => prev.filter((u) => u !== url));
  }, []);

  const detachMediaFromStep = useCallback(
    (stepIndex: number) => {
      const url = steps[stepIndex]?.extractedMediaUrl;
      if (!url) return;
      setSteps((prev) =>
        prev.map((s, i) => {
          if (i !== stepIndex) return s;
          const rest = { ...s };
          delete rest.extractedMediaUrl;
          return rest;
        })
      );
      setUnattachedMedia((prev) => [...prev, url]);
    },
    [steps]
  );

  // ── Jump to a branch's target step ───────────────────────────────────────
  //
  // Shared with every other surface that renders branches. The editor's own
  // contribution is expanding a collapsed target first, so the flash lands
  // on a readable row rather than on a one-line stub the author then has to
  // open anyway. `stepsRef` keeps that callback stable: recreating it on
  // every steps change would recreate `jumpToStep` on every keystroke.

  const stepsRef = useRef(steps);
  stepsRef.current = steps;

  const expandBeforeJump = useCallback((targetStepId: string) => {
    const index = stepsRef.current.findIndex((s) => s.id === targetStepId);
    if (index === -1) return;
    setCollapsedSteps((prev) => {
      if (!prev.has(index)) return prev;
      const next = new Set(prev);
      next.delete(index);
      return next;
    });
  }, []);

  const { registerStepNode, jumpToStep, isFlashed } = useStepJump(expandBeforeJump);

  const allCollapsed = collapsedSteps.size > 0 && collapsedSteps.size === steps.length;

  const toggleCollapseAll = useCallback(() => {
    setCollapsedSteps((prev) =>
      prev.size === steps.length ? new Set() : new Set(steps.map((_, i) => i))
    );
  }, [steps]);

  // ── Save ──────────────────────────────────────────────────────────────────

  const currentDraft = useCallback(
    (): SopDraft => ({
      ...initialDraft,
      title: title.trim() || initialDraft.title,
      trigger: (trigger ?? "").trim() || null,
      steps: steps.map((s) => ({ ...s, sla: (s.sla ?? "").trim() || null })),
      notes: (description ?? "").trim() || null,
      definitions: definitions
        .map((d) => ({ term: d.term.trim(), definition: d.definition.trim() }))
        .filter((d) => d.term && d.definition),
      unattachedMedia,
    }),
    [initialDraft, title, steps, description, trigger, unattachedMedia, definitions]
  );

  const handleSave = useCallback(() => {
    clearLocalDraft(initialDraft.inputType, recoveryNamespace);
    onSave(currentDraft(), showReviewSchedule ? reviewRef.current : null);
  }, [onSave, currentDraft, initialDraft.inputType, recoveryNamespace, showReviewSchedule]);

  const handleStartOver = useCallback(() => {
    clearLocalDraft(initialDraft.inputType, recoveryNamespace);
    onStartOver();
  }, [onStartOver, initialDraft.inputType, recoveryNamespace]);

  const canSave =
    title.trim().length > 0 &&
    steps.length > 0 &&
    steps.every((s) => s.text.trim().length > 0) &&
    !isSaving;

  const inputTypeLabel = INPUT_TYPE_LABELS[initialDraft.inputType] ?? initialDraft.inputType;

  return (
    <div className={styles.cardGroup}>
      {/* ── Primary card ────────────────────────────────────────────────── */}
      <div className={styles.card}>
        {/* Edit header */}
        <div className={styles.editHeader}>
          <div className={styles.editHeaderRow}>
            <div className={styles.editHeaderMeta}>
              <span className={styles.editingTag}>
                <svg
                  width="11"
                  height="11"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                </svg>
                Editing
              </span>
              <span className={styles.editHeaderMetaItem}>{inputTypeLabel}</span>
              <span className={styles.editHeaderMetaItem}>
                {steps.length} {steps.length === 1 ? "step" : "steps"}
              </span>
            </div>
            {lastLocalSaveAt && (
              <span className={styles.localSaveStatus}>
                Saved to this browser · {relativeTime(lastLocalSaveAt)}
              </span>
            )}
          </div>
          {recoverableDraft && (
            <div className={styles.recoveryBanner}>
              <span>
                We found unsaved changes from {relativeTime(recoverableDraft.savedAt)} in this
                browser.
              </span>
              <span className={styles.recoveryBannerActions}>
                <Button variant="outline" size="sm" onClick={discardLocalDraft}>
                  Discard
                </Button>
                <Button size="sm" onClick={restoreLocalDraft}>
                  Restore
                </Button>
              </span>
            </div>
          )}
          <div className={styles.editTitleWrap}>
            <InlineMultiline
              value={title}
              onChange={setTitle}
              placeholder="SOP title"
              ariaLabel="SOP title"
              className={styles.editTitleField}
            />
          </div>
          <div className={styles.editDescriptionWrap}>
            <InlineMultiline
              value={description}
              onChange={setDescription}
              placeholder="What is this process for, and when should someone follow it?"
              ariaLabel="Description"
              className={styles.sectionText}
            />
          </div>
          {/* A screen recording starts from a literal "Navigate to <url>"
              step, not an abstract trigger condition — showing this field
              here would just duplicate that. */}
          {initialDraft.inputType !== "screen_recording" && (
            <div className={styles.editTriggerWrap}>
              <span className={styles.editTriggerLabel}>Trigger</span>
              <InlineMultiline
                value={trigger}
                onChange={setTrigger}
                placeholder="What starts this process? e.g. Client signs the contract"
                ariaLabel="Trigger"
                className={styles.editTriggerField}
              />
            </div>
          )}
        </div>

        {/* Steps */}
        <div className={styles.section}>
          <div className={styles.sectionLabelRow}>
            <p className={styles.sectionLabel}>
              {steps.length} {steps.length === 1 ? "Step" : "Steps"}
            </p>
            <span className={styles.sectionLabelActions}>
              {steps.length > 0 && (
                <button
                  type="button"
                  className={styles.collapseAllBtn}
                  onClick={() => setShowFlowchart((v) => !v)}
                >
                  <Workflow size={12} strokeWidth={2.5} />
                  {showFlowchart ? "Hide flow preview" : "Preview flow"}
                </button>
              )}
              {steps.length > 1 && (
                <button type="button" className={styles.collapseAllBtn} onClick={toggleCollapseAll}>
                  {allCollapsed ? (
                    <>
                      <ChevronsUpDown size={12} strokeWidth={2.5} />
                      Expand all
                    </>
                  ) : (
                    <>
                      <ChevronsDownUp size={12} strokeWidth={2.5} />
                      Collapse all
                    </>
                  )}
                </button>
              )}
            </span>
          </div>
          {showFlowchart && steps.length > 0 && (
            <div className={styles.flowchartPanel}>
              <StepFlowchart steps={steps} />
            </div>
          )}
          {steps.length === 0 && (
            <div className={styles.emptyStepsPrompt}>
              <p className={styles.emptyStepsTitle}>Start with your first step</p>
              <p className={styles.emptyStepsHint}>
                Choose what kind of step this procedure begins with: a regular action, a
                decision point, or (rarely) an ending.
              </p>
            </div>
          )}
          <ol className={styles.stepList}>
            {steps.map((step, i) => {
              const isCollapsed = collapsedSteps.has(i);
              const type = getStepType(step);
              const titlePlaceholder =
                type === "decision"
                  ? "What's being decided? e.g. “Was the payment approved?”"
                  : type === "end"
                    ? "How does the procedure end? e.g. “Order fulfilled”"
                    : "Step title: one clear action, e.g. “Upload the signed contract to the client folder”";
              return (
              <li
                key={step.id ?? i}
                ref={(node) => {
                  registerStepNode(step.id, node);
                }}
                className={`${styles.stepItem} ${styles.stepItemEditing}${
                  isFlashed(step.id) ? ` ${styles.stepItemFlash}` : ""
                }`}
              >
                <div className={styles.stepTrack}>
                  <span
                    className={`${styles.stepNumber}${
                      type === "decision"
                        ? ` ${styles.stepNumberDecision}`
                        : type === "end"
                          ? ` ${styles.stepNumberEnd}`
                          : ""
                    }`}
                    aria-hidden="true"
                  >
                    {/* Decision and end steps show a type icon where a plain
                        step shows its number, so an author reading "Step 7"
                        in a branch's target dropdown has no way to spot which
                        badge is 7. Hovering the badge swaps the icon out for
                        the number; the badge colour still carries the type. */}
                    {type === "decision" || type === "end" ? (
                      <>
                        <span className={styles.stepBadgeIcon}>
                          {type === "decision" ? (
                            <GitBranch size={11} strokeWidth={2.5} />
                          ) : (
                            <Flag size={11} strokeWidth={2.5} />
                          )}
                        </span>
                        <span className={styles.stepBadgeOrder}>{step.order}</span>
                      </>
                    ) : (
                      step.order
                    )}
                  </span>
                  {i < steps.length - 1 && (
                    <span className={styles.stepConnector} aria-hidden="true" />
                  )}
                </div>
                {isCollapsed ? (
                  <button
                    type="button"
                    className={styles.stepCollapsedRow}
                    onClick={() => toggleCollapsed(i)}
                    aria-label={`Expand step ${step.order}`}
                  >
                    <span className={styles.stepCollapsedTitle}>
                      {step.text.trim() || `Step ${step.order}: untitled`}
                    </span>
                    <ChevronDown size={14} strokeWidth={2.5} aria-hidden="true" />
                  </button>
                ) : (
                <div className={`${styles.stepBody} ${styles.stepBodyEditing}`}>
                  {step.screenshotUrl && (
                    <div className={styles.stepScreenshotWrap}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={step.screenshotUrl}
                        alt={`Screenshot for step ${step.order}`}
                        className={styles.stepScreenshot}
                      />
                    </div>
                  )}
                  <input
                    type="text"
                    value={step.text}
                    onChange={(e) => updateStep(i, { text: e.target.value })}
                    placeholder={titlePlaceholder}
                    aria-label={`Step ${step.order} title`}
                    className={styles.stepTitleInput}
                  />
                  {/* An "end" can sit anywhere in the list, not just at the
                      bottom: a decision branch that finishes differently
                      (rejected, cancelled) terminates on its own. Unlabelled,
                      a red flag halfway down a numbered list reads as a bug
                      rather than as the branch ending it is. The read-only
                      viewer, PDF and Word exports all print "· End" inline
                      after the title; this row is the same signal in a layout
                      where the title is an input and can't carry a suffix. */}
                  {type === "end" && (
                    <p className={styles.stepEndNote}>
                      <Flag size={12} strokeWidth={2.25} className={styles.stepSlaIcon} aria-hidden="true" />
                      Ends this path
                    </p>
                  )}
                  {type !== "end" && (
                    <div className={styles.stepSlaRow}>
                      <Clock size={12} strokeWidth={2.25} className={styles.stepSlaIcon} aria-hidden="true" />
                      <input
                        type="text"
                        value={step.sla ?? ""}
                        onChange={(e) => updateStepSla(i, e.target.value)}
                        placeholder="Due: e.g. Within 24 hours (optional)"
                        aria-label={`Step ${step.order} due time`}
                        className={styles.stepSlaInput}
                      />
                    </div>
                  )}
                  {type === "decision" && (
                    <div className={styles.answersSection}>
                      <p className={styles.answersLabel}>Answers</p>
                      {(step.branches ?? []).map((branch) => {
                        const target = branch.targetStepId
                          ? steps.find((s) => s.id === branch.targetStepId)
                          : undefined;
                        return (
                        <div key={branch.id} className={styles.answerRow}>
                          <input
                            type="text"
                            value={branch.label}
                            onChange={(e) => updateBranch(i, branch.id, { label: e.target.value })}
                            placeholder="Answer, e.g. “Approved”"
                            aria-label="Answer label"
                            className={styles.answerLabelInput}
                          />
                          <span className={styles.answerArrow} aria-hidden="true">
                            →
                          </span>
                          <select
                            value={branch.targetStepId ?? "__end__"}
                            onChange={(e) =>
                              updateBranch(i, branch.id, {
                                targetStepId: e.target.value === "__end__" ? null : e.target.value,
                              })
                            }
                            aria-label="Leads to"
                            className={styles.answerTargetSelect}
                          >
                            <option value="__end__">Ends the procedure</option>
                            {steps
                              .filter((s) => s.id !== step.id)
                              .map((s) => (
                                <option key={s.id} value={s.id}>
                                  Step {s.order}: {s.text.trim() || "Untitled"}
                                </option>
                              ))}
                          </select>
                          {/* Only shown for a live target: an answer that ends
                              the procedure, or one pointing at a step that was
                              since deleted, has nowhere to jump to. */}
                          {target?.id && (
                            <button
                              type="button"
                              onClick={() => jumpToStep(target.id)}
                              aria-label={`Go to step ${target.order}`}
                              title={`Go to step ${target.order}`}
                              className={styles.answerJumpBtn}
                            >
                              <LocateFixed size={12} strokeWidth={2.25} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => removeBranch(i, branch.id)}
                            disabled={(step.branches?.length ?? 0) <= 1}
                            aria-label="Remove answer"
                            className={styles.answerRemoveBtn}
                          >
                            <Trash2 size={12} strokeWidth={2.25} />
                          </button>
                        </div>
                        );
                      })}
                      <button type="button" className={styles.addAnswerBtn} onClick={() => addBranch(i)}>
                        + Add answer
                      </button>
                    </div>
                  )}
                  {detailsOpen.has(i) ? (
                    <RichTextEditor
                      html={step.richText ?? ""}
                      onChange={(html) => updateStepDetails(i, html)}
                      placeholder="Add detail, a screenshot, or a link (optional)"
                      ariaLabel={`Step ${step.order} details`}
                      sopLinking={sopLinking}
                    />
                  ) : (
                    <button
                      type="button"
                      className={styles.addDetailsBtn}
                      onClick={() => toggleDetails(i)}
                    >
                      + Add details
                    </button>
                  )}
                  {step.narrationTranscript && (
                    <p className={styles.stepNarration}>
                      <span className={styles.stepNarrationLabel}>Narration: </span>
                      {step.narrationTranscript}
                    </p>
                  )}
                  {step.sourceDocRef && (
                    <p className={styles.stepSourceRef}>
                      Source: {step.sourceDocRef.fileName}
                      {step.sourceDocRef.page ? `, page ${step.sourceDocRef.page}` : ""}
                      {step.sourceDocRef.section ? `, ${step.sourceDocRef.section}` : ""}
                    </p>
                  )}
                  {step.extractedMediaUrl && (
                    <div className={styles.stepScreenshotWrap}>
                      <button
                        type="button"
                        className={styles.stepScreenshotRemoveBtn}
                        onClick={() => detachMediaFromStep(i)}
                        aria-label={`Remove attachment from step ${step.order}`}
                        title="Remove: sends it back to Attachments"
                      >
                        <Trash2 size={12} strokeWidth={2.25} />
                      </button>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={step.extractedMediaUrl}
                        alt={`Media extracted for step ${step.order}`}
                        className={styles.stepScreenshot}
                      />
                    </div>
                  )}
                </div>
                )}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label={`Step ${step.order} options`}
                      className={styles.stepKebabBtn}
                    >
                      <MoreVertical size={14} strokeWidth={2.5} />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => moveStep(i, i - 1)} disabled={i === 0}>
                      <ChevronUp size={14} strokeWidth={2.25} />
                      Move up
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => moveStep(i, i + 1)}
                      disabled={i === steps.length - 1}
                    >
                      <ChevronDown size={14} strokeWidth={2.25} />
                      Move down
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => toggleCollapsed(i)}>
                      {isCollapsed ? (
                        <ChevronsUpDown size={14} strokeWidth={2.25} />
                      ) : (
                        <ChevronsDownUp size={14} strokeWidth={2.25} />
                      )}
                      {isCollapsed ? "Expand step" : "Collapse step"}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => duplicateStep(i)}>
                      <Copy size={14} strokeWidth={2.25} />
                      Duplicate
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => convertStepType(i, "step")} disabled={type === "step"}>
                      <CircleDot size={14} strokeWidth={2.25} />
                      Make it a step
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => convertStepType(i, "decision")}
                      disabled={type === "decision"}
                    >
                      <GitBranch size={14} strokeWidth={2.25} />
                      Make it a decision
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => convertStepType(i, "end")} disabled={type === "end"}>
                      <Flag size={14} strokeWidth={2.25} />
                      Make it an ending
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      destructive
                      onClick={() => removeStep(i)}
                      disabled={steps.length <= 1}
                    >
                      <Trash2 size={14} strokeWidth={2.25} />
                      Delete step
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
              );
            })}
          </ol>
          <div className={styles.addStepRow}>
            <button type="button" onClick={() => addStep("step")} className={styles.addStepTypeBtn}>
              <CircleDot size={13} strokeWidth={2.25} />
              Step
            </button>
            <button type="button" onClick={() => addStep("decision")} className={styles.addStepTypeBtn}>
              <GitBranch size={13} strokeWidth={2.25} />
              Decision
            </button>
            <button type="button" onClick={() => addStep("end")} className={styles.addStepTypeBtn}>
              <Flag size={13} strokeWidth={2.25} />
              End step
            </button>
          </div>
        </div>

        {/* Attachments — images extracted from an uploaded document that
            haven't been placed on a step (or deleted) yet. Always last,
            never auto-attached; see SopDraft.unattachedMedia. */}
        {unattachedMedia.length > 0 && (
          <div className={styles.section}>
            <div className={styles.sectionLabelRow}>
              <p className={styles.sectionLabel}>
                {unattachedMedia.length} {unattachedMedia.length === 1 ? "Attachment" : "Attachments"}
              </p>
            </div>
            <p className={styles.emptyStepsHint}>
              Extracted from the source document but not placed on a step yet. Attach one to a
              step, or delete it.
            </p>
            {/* Only present when extraction stopped at a limit rather than
                running out of images, so the gap is explained instead of the
                user having to notice it. Read off the draft, not from state:
                it describes the extraction that produced this draft and never
                changes as the user attaches or deletes. */}
            {initialDraft.imageNotice && (
              <p className={styles.attachmentsNotice}>{initialDraft.imageNotice}</p>
            )}
            <div className={styles.attachmentsGrid}>
              {unattachedMedia.map((url) => (
                <div key={url} className={styles.attachmentCard}>
                  <div className={styles.attachmentThumbWrap}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt="Extracted attachment" className={styles.attachmentThumb} />
                  </div>
                  <div className={styles.attachmentActions}>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button type="button" className={styles.attachmentAttachBtn}>
                          <Paperclip size={12} strokeWidth={2.25} />
                          Attach to step
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start">
                        {steps.map((s, i) => (
                          <DropdownMenuItem key={s.id ?? i} onClick={() => attachMediaToStep(url, i)}>
                            Step {s.order}: {s.text.trim() || "Untitled"}
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                    <button
                      type="button"
                      className={styles.answerRemoveBtn}
                      onClick={() => deleteUnattachedMedia(url)}
                      aria-label="Delete attachment"
                    >
                      <Trash2 size={12} strokeWidth={2.25} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Definitions — glossary of terms/jargon used in the SOP that
            wouldn't be obvious to someone outside the process. Not shown for
            screen recordings: there's no narration text to draw jargon from,
            just clicked element labels. */}
        {initialDraft.inputType !== "screen_recording" && (
          <div className={styles.section}>
            <div className={styles.sectionLabelRow}>
              <p className={styles.sectionLabel}>
                {definitions.length > 0
                  ? `${definitions.length} ${definitions.length === 1 ? "Definition" : "Definitions"}`
                  : "Definitions"}
              </p>
            </div>
            {definitions.length === 0 && (
              <p className={styles.definitionsEmptyHint}>
                Spell out any acronyms or abbreviations used in this SOP, e.g. ICS: Incident
                Command System.
              </p>
            )}
            <div className={styles.definitionsEditList}>
              {definitions.map((d, i) => (
                <div key={i} className={styles.definitionEditRow}>
                  <input
                    type="text"
                    value={d.term}
                    onChange={(e) => updateDefinition(i, { term: e.target.value })}
                    placeholder="ICS"
                    aria-label="Acronym"
                    className={styles.definitionTermInput}
                    style={{ width: `${Math.max(d.term.length, 3) + 1}ch` }}
                  />
                  <span className={styles.definitionColon} aria-hidden="true">:</span>
                  <input
                    type="text"
                    value={d.definition}
                    onChange={(e) => updateDefinition(i, { definition: e.target.value })}
                    placeholder="Incident Command System"
                    aria-label="Expansion"
                    className={styles.definitionTextInput}
                  />
                  <button
                    type="button"
                    onClick={() => removeDefinition(i)}
                    aria-label="Remove definition"
                    className={styles.answerRemoveBtn}
                  >
                    <Trash2 size={12} strokeWidth={2.25} />
                  </button>
                </div>
              ))}
              <button type="button" className={styles.addDefinitionBtn} onClick={addDefinition}>
                + Add definition
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── Footer ──────────────────────────────────────────────────────── */}
      <div className={styles.cardFooter}>
        {showReviewSchedule && <ReviewScheduleField onChange={handleReviewChange} />}
        {/* role="alert" so the failure is announced, not just drawn: this
            replaces a state where the only signal was the button doing
            nothing. Above the row rather than below it so it cannot be the
            thing that gets scrolled past. */}
        {saveError && (
          <p className={styles.editFooterError} role="alert">
            {saveError}
          </p>
        )}
        <div className={styles.editFooterRow}>
          <Button variant="outline" onClick={handleStartOver} disabled={isSaving}>
            {cancelLabel}
          </Button>
          <Button onClick={handleSave} disabled={!canSave}>
            {isSaving ? savingLabel : saveLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
