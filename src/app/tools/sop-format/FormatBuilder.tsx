"use client";

import { useState, useCallback, useMemo } from "react";
import type { JSX } from "react";
import {
  Plus,
  Trash2,
  FileDown,
  FileText,
  GitBranch,
  ArrowUp,
  ArrowDown,
  Check,
  Clock,
  Flag,
  LocateFixed,
  CircleDot,
  RotateCcw,
  Pencil,
} from "lucide-react";
import { trackToolUsed } from "@/lib/analytics";
import { useStepJump } from "@/features/sop-generator/hooks/useStepJump";
import { CADENCE_LABELS, CADENCE_OPTIONS } from "@/lib/review-cadence";
import type { ReviewCadence } from "@/types/supabase";
import { FormatPreview } from "./FormatPreview";
import {
  ENDS,
  emptyDefinition,
  emptyStep,
  shortTitle,
  stepPlaceholder,
  uid,
} from "./builder-types";
import type { Branch, Definition, ExportFormat, Step, StepKind } from "./builder-types";
import styles from "./tool.module.css";

/**
 * Interactive SOP format builder.
 *
 * Fills in the practical half of the "sop format" search intent: the page above
 * explains the format, this produces one in Word.
 *
 * Built as a cut-down copy of the product's own draft editor
 * (`features/sop-generator/components/SopDraftEditor`): one title per step
 * written subject-first, the same three step kinds, the same per-step timing
 * field, the same "answer leads to which step" dropdown, the same definitions
 * list. The right pane renders it the way the app's reader renders a saved SOP.
 * A visitor who builds a procedure here and signs up later meets an editor they
 * have already used, and the .docx is produced by the product's own export
 * builder, so the file is the file a paying customer gets.
 *
 * Decision branches are the section every other free SOP template omits, and
 * the reason this tool is worth using rather than copying a table out of a blog
 * post. Branch targets are held as step ids rather than typed numbers, so
 * reordering or deleting a step cannot silently repoint a branch, and a branch
 * may point backwards to model a rework loop, exactly as in the app.
 *
 * Nothing is persisted anywhere. The input is posted, a file comes back, and
 * that is the whole lifecycle. No account, no email.
 */

const STARTER_HEADER = {
  title: "Supplier Invoice Approval, Finance",
  description:
    "How Accounts Payable checks a supplier invoice and gets it approved before payment.",
  trigger: "When a supplier invoice arrives in the accounts payable inbox.",
  roles: "Accounts Payable, Budget Owner, Financial Controller",
  owner: "Financial Controller",
  cadence: "quarterly" as ReviewCadence,
};

/** A worked example that is a well-formed SOP by the product's own rules:
 *  subject-first actions, a decision with both answers routed, a rework loop
 *  pointing backwards, and an explicit ending. */
function starterSteps(): Step[] {
  const record: Step = {
    id: uid("s"),
    kind: "step",
    text: "Accounts Payable records the invoice in the finance system with supplier, date, amount, and invoice number",
    sla: "Same business day",
    details:
      "Log it before assessing it. An unlogged invoice under review can be paid twice or not at all.",
    branches: [],
  };
  const match: Step = {
    id: uid("s"),
    kind: "decision",
    text: "Do the invoice, the purchase order, and the goods receipt match?",
    sla: "",
    details: "",
    branches: [],
  };
  const approve: Step = {
    id: uid("s"),
    kind: "step",
    text: "Budget Owner reviews and approves the invoice in the finance system",
    sla: "Within 2 business days",
    details:
      "Approval is recorded in the system, not given verbally or in a chat message.",
    branches: [],
  };
  const query: Step = {
    id: uid("s"),
    kind: "decision",
    text: "Has the supplier corrected the invoice?",
    sla: "",
    details:
      "Never pay from bank details supplied in an email. Verify any change to a PO or to payment details by phoning a number you already hold.",
    branches: [],
  };
  const done: Step = {
    id: uid("s"),
    kind: "end",
    text: "Invoice approved and scheduled for payment",
    sla: "",
    details: "",
    branches: [],
  };

  match.branches = [
    { id: uid("b"), label: "They match", target: approve.id },
    { id: uid("b"), label: "There is a discrepancy", target: query.id },
  ];
  query.branches = [
    { id: uid("b"), label: "Yes, a corrected invoice arrived", target: match.id },
    { id: uid("b"), label: "No, the invoice was withdrawn", target: ENDS },
  ];

  return [record, match, approve, query, done];
}

function starterDefinitions(): Definition[] {
  return [{ id: uid("d"), term: "PO", definition: "Purchase Order" }];
}

export function FormatBuilder(): JSX.Element {
  const [title, setTitle] = useState(STARTER_HEADER.title);
  const [description, setDescription] = useState(STARTER_HEADER.description);
  const [trigger, setTrigger] = useState(STARTER_HEADER.trigger);
  const [roles, setRoles] = useState(STARTER_HEADER.roles);
  const [owner, setOwner] = useState(STARTER_HEADER.owner);
  const [cadence, setCadence] = useState<ReviewCadence>(STARTER_HEADER.cadence);
  const [steps, setSteps] = useState<Step[]>(starterSteps);
  const [definitions, setDefinitions] = useState<Definition[]>(starterDefinitions);
  const [openDetails, setOpenDetails] = useState<ReadonlySet<string>>(new Set());
  const [view, setView] = useState<"edit" | "preview">("edit");
  const [isExample, setIsExample] = useState(true);
  /** Which download is in flight, so only that button shows a busy label. */
  const [busy, setBusy] = useState<ExportFormat | null>(null);
  const [error, setError] = useState<string | null>(null);

  const roleList = useMemo(
    () =>
      roles
        .split(",")
        .map((r) => r.trim())
        .filter(Boolean),
    [roles]
  );

  /** Only titled steps are exported, so numbering, branch targets, and the
   *  preview all key off this list. */
  const filled = useMemo(() => steps.filter((s) => s.text.trim().length > 0), [steps]);

  const orderOf = useMemo(() => {
    const map = new Map<string, number>();
    filled.forEach((s, i) => map.set(s.id, i + 1));
    return map;
  }, [filled]);

  const hasEnding = filled.some((s) => s.kind === "end");

  /** Steps are addressed by their own id here: the builder renumbers as soon
   *  as an untitled step gains a title, so an order would go stale mid-edit. */
  const { registerStepNode, jumpToStep, isFlashed } = useStepJump();

  /** One entry per card in `FORMAT_SECTIONS`, in the same order: `part` is the
   *  `#part-N` anchor of the explanation for that field further down the page. */
  const checks = useMemo(
    () => [
      { part: 1, name: "Title", done: title.trim().length > 0, optional: false },
      { part: 2, name: "Description", done: description.trim().length > 0, optional: false },
      { part: 3, name: "Trigger", done: trigger.trim().length > 0, optional: false },
      { part: 4, name: "Roles", done: roleList.length > 0, optional: false },
      { part: 5, name: "Numbered steps", done: filled.length >= 2 && hasEnding, optional: false },
      {
        part: 6,
        name: "Step timing",
        done: filled.some((s) => s.sla.trim().length > 0),
        optional: true,
      },
      {
        part: 7,
        name: "Decision branches",
        done: filled.some(
          (s) => s.kind === "decision" && s.branches.some((b) => b.label.trim().length > 0)
        ),
        optional: true,
      },
      {
        part: 8,
        name: "Step detail",
        done: filled.some((s) => s.details.trim().length > 0),
        optional: true,
      },
      {
        part: 9,
        name: "Definitions",
        done: definitions.some(
          (d) => d.term.trim().length > 0 && d.definition.trim().length > 0
        ),
        optional: true,
      },
      {
        part: 10,
        name: "Review date and owner",
        done: owner.trim().length > 0 && cadence !== "none",
        optional: false,
      },
    ],
    [title, description, trigger, roleList, filled, hasEnding, definitions, owner, cadence]
  );

  const updateStep = useCallback((id: string, patch: Partial<Step>) => {
    setSteps((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }, []);

  /** Mirrors the editor's "Make it a step / decision / ending": a decision
   *  always keeps at least one answer, and an ending carries neither timing
   *  nor branches. */
  const changeKind = useCallback((id: string, kind: StepKind) => {
    setSteps((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        if (kind === "decision") {
          return {
            ...s,
            kind,
            branches:
              s.branches.length > 0 ? s.branches : [{ id: uid("b"), label: "", target: ENDS }],
          };
        }
        if (kind === "end") return { ...s, kind, sla: "", branches: [] };
        return { ...s, kind, branches: [] };
      })
    );
  }, []);

  const addStep = useCallback((kind: StepKind) => {
    setSteps((prev) => [...prev, emptyStep(kind)]);
  }, []);

  const removeStep = useCallback((id: string) => {
    setSteps((prev) => {
      if (prev.length === 1) return prev;
      // Any branch pointing at the deleted step falls back to ending the
      // procedure, rather than silently pointing at whatever took its place.
      return prev
        .filter((s) => s.id !== id)
        .map((s) => ({
          ...s,
          branches: s.branches.map((b) => (b.target === id ? { ...b, target: ENDS } : b)),
        }));
    });
  }, []);

  const moveStep = useCallback((id: string, delta: -1 | 1) => {
    setSteps((prev) => {
      const i = prev.findIndex((s) => s.id === id);
      const j = i + delta;
      if (i < 0 || j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  }, []);

  const addBranch = useCallback((id: string) => {
    setSteps((prev) =>
      prev.map((s) =>
        s.id === id
          ? { ...s, branches: [...s.branches, { id: uid("b"), label: "", target: ENDS }] }
          : s
      )
    );
  }, []);

  const updateBranch = useCallback((id: string, bid: string, patch: Partial<Branch>) => {
    setSteps((prev) =>
      prev.map((s) =>
        s.id === id
          ? { ...s, branches: s.branches.map((b) => (b.id === bid ? { ...b, ...patch } : b)) }
          : s
      )
    );
  }, []);

  const removeBranch = useCallback((id: string, bid: string) => {
    setSteps((prev) =>
      prev.map((s) =>
        s.id === id ? { ...s, branches: s.branches.filter((b) => b.id !== bid) } : s
      )
    );
  }, []);

  const toggleDetails = useCallback((id: string) => {
    setOpenDetails((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const updateDefinition = useCallback((id: string, patch: Partial<Definition>) => {
    setDefinitions((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  }, []);

  const clearAll = useCallback(() => {
    setTitle("");
    setDescription("");
    setTrigger("");
    setRoles("");
    setOwner("");
    setCadence("quarterly");
    setSteps([emptyStep("step"), emptyStep("step"), emptyStep("end")]);
    setDefinitions([]);
    setOpenDetails(new Set());
    setIsExample(false);
    setError(null);
  }, []);

  const loadExample = useCallback(() => {
    setTitle(STARTER_HEADER.title);
    setDescription(STARTER_HEADER.description);
    setTrigger(STARTER_HEADER.trigger);
    setRoles(STARTER_HEADER.roles);
    setOwner(STARTER_HEADER.owner);
    setCadence(STARTER_HEADER.cadence);
    setSteps(starterSteps());
    setDefinitions(starterDefinitions());
    setOpenDetails(new Set());
    setIsExample(true);
    setError(null);
  }, []);

  const download = useCallback(
    async (format: ExportFormat) => {
    if (filled.length === 0) {
      setError("Add at least one step before downloading.");
      return;
    }
    setBusy(format);
    setError(null);
    trackToolUsed("sop-format", "started", format);
    try {
      const res = await fetch("/api/tools/sop-format", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          format,
          title,
          description,
          trigger,
          roles: roleList,
          owner,
          reviewCadence: cadence,
          definitions: definitions
            .filter((d) => d.term.trim().length > 0 && d.definition.trim().length > 0)
            .map((d) => ({ term: d.term, definition: d.definition })),
          steps: filled.map((s) => ({
            type: s.kind,
            text: s.text,
            sla: s.kind === "end" ? "" : s.sla,
            details: s.details,
            branches:
              s.kind === "decision"
                ? s.branches
                    .filter((b) => b.label.trim().length > 0)
                    .map((b) => ({
                      label: b.label,
                      targetStep: b.target === ENDS ? null : (orderOf.get(b.target) ?? null),
                    }))
                : [],
          })),
        }),
      });

      if (!res.ok) {
        const json = (await res.json().catch(() => null)) as { error?: string } | null;
        trackToolUsed("sop-format", "failed", format);
        setError(json?.error ?? "Could not generate the document.");
        return;
      }

      // Blob download rather than navigation, so the builder state survives.
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const slug =
        title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "sop";
      a.download = `${slug}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      trackToolUsed("sop-format", "downloaded", format);
    } catch {
      trackToolUsed("sop-format", "failed", format);
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(null);
    }
    },
    [title, description, trigger, roleList, owner, cadence, definitions, filled, orderOf]
  );

  return (
    <div className={styles.builder}>
      <div className={styles.builderTop}>
        <div>
          <p className={styles.builderTitle}>Build your SOP</p>
          <p className={styles.builderLead}>
            The same fields, step types, and layout Sendabrief itself uses, so
            what you build here is what a finished SOP looks like. Fill the left
            side, watch it take shape on the right, take it away as PDF or Word.
          </p>
        </div>
        <button
          type="button"
          className={styles.ghostBtn}
          onClick={isExample ? clearAll : loadExample}
        >
          {isExample ? (
            <>
              <Pencil size={13} aria-hidden="true" />
              Clear the example and start blank
            </>
          ) : (
            <>
              <RotateCcw size={13} aria-hidden="true" />
              Load the worked example
            </>
          )}
        </button>
      </div>

      <ol className={styles.checklist}>
        {checks.map((c) => (
          <li
            key={c.part}
            className={`${styles.checkItem} ${c.done ? styles.checkItemDone : ""}`}
          >
            <span className={styles.checkMark} aria-hidden="true">
              {c.done ? <Check size={11} strokeWidth={3} /> : c.part}
            </span>
            <a className={styles.checkLink} href={`#part-${c.part}`}>
              {c.name}
            </a>
            {c.optional && !c.done && (
              <span className={styles.checkOptional}>if the process has any</span>
            )}
          </li>
        ))}
      </ol>

      <div className={styles.viewToggle} role="tablist" aria-label="Builder view">
        <button
          type="button"
          role="tab"
          aria-selected={view === "edit"}
          className={`${styles.viewBtn} ${view === "edit" ? styles.viewBtnOn : ""}`}
          onClick={() => setView("edit")}
        >
          Edit
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={view === "preview"}
          className={`${styles.viewBtn} ${view === "preview" ? styles.viewBtnOn : ""}`}
          onClick={() => setView("preview")}
        >
          Preview
        </button>
      </div>

      <div className={styles.workspace} data-view={view}>
        {/* ── Editor ─────────────────────────────────────────────────── */}
        <div className={styles.editPane}>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="sop-title">
              1. Title
            </label>
            <input
              id="sop-title"
              className={styles.input}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Supplier Invoice Approval, Finance"
            />
            <p className={styles.hint}>
              Specific, and naming the department where it helps. &ldquo;Finance
              procedures&rdquo; is a folder, not a title.
            </p>
          </div>

          <div className={styles.field}>
            <label className={styles.label} htmlFor="sop-description">
              2. Description
            </label>
            <input
              id="sop-description"
              className={styles.input}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="How Accounts Payable checks a supplier invoice and gets it approved."
            />
            <p className={styles.hint}>
              One sentence: what this process is and who it is for. Exceptions
              and thresholds belong on the step they affect, not here.
            </p>
          </div>

          <div className={styles.field}>
            <label className={styles.label} htmlFor="sop-trigger">
              3. Trigger
            </label>
            <input
              id="sop-trigger"
              className={styles.input}
              value={trigger}
              onChange={(e) => setTrigger(e.target.value)}
              placeholder="When a supplier invoice arrives in the accounts payable inbox."
            />
            <p className={styles.hint}>
              The specific event and actor that start this. Format: &ldquo;When
              [actor] [action] [object]&rdquo;.
            </p>
          </div>

          <div className={styles.field}>
            <label className={styles.label} htmlFor="sop-roles">
              4. Roles
            </label>
            <input
              id="sop-roles"
              className={styles.input}
              value={roles}
              onChange={(e) => setRoles(e.target.value)}
              placeholder="Accounts Payable, Budget Owner"
            />
            <p className={styles.hint}>
              Comma separated. Job functions, not people&apos;s names, so the
              document survives someone changing team. Steps start with one of
              these, and they are bolded wherever they appear in step detail.
            </p>
          </div>

          <div className={styles.fieldGroupLabel}>
            <span className={styles.label}>5 to 8. Steps</span>
            <span className={styles.hint}>
              One action per step, subject first: &ldquo;[Role] [verb]
              [object]&rdquo;. If a step contains &ldquo;and&rdquo;, it is
              probably two. Each step carries its own timing (6), answers where
              the path forks (7), and detail (8). Use a decision wherever the
              answer changes the path, and finish with an ending.
            </span>
          </div>

          <ol className={styles.stepList}>
            {steps.map((step, i) => {
              const order = orderOf.get(step.id);
              const detailsOpen =
                openDetails.has(step.id) || step.details.trim().length > 0;
              return (
                <li
                  key={step.id}
                  ref={(node) => {
                    registerStepNode(step.id, node);
                  }}
                  className={`${styles.stepRow}${isFlashed(step.id) ? ` ${styles.stepRowFlash}` : ""}`}
                >
                  <div className={styles.stepHead}>
                    <span
                      className={`${styles.stepNum} ${
                        order === undefined
                          ? styles.stepNumEmpty
                          : step.kind === "decision"
                            ? styles.stepNumDecision
                            : step.kind === "end"
                              ? styles.stepNumEnd
                              : ""
                      }`}
                      aria-hidden="true"
                    >
                      {/* A decision or end badge shows its type icon where a
                          plain step shows its number, which is the number the
                          branch selects below are written in. Hovering swaps
                          the icon out for it. */}
                      {order === undefined ? (
                        "–"
                      ) : step.kind === "decision" || step.kind === "end" ? (
                        <>
                          <span className={styles.stepNumIcon}>
                            {step.kind === "decision" ? (
                              <GitBranch size={12} strokeWidth={2.5} />
                            ) : (
                              <Flag size={12} strokeWidth={2.5} />
                            )}
                          </span>
                          <span className={styles.stepNumOrder}>{order}</span>
                        </>
                      ) : (
                        order
                      )}
                    </span>
                    <div className={styles.stepTools}>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        onClick={() => moveStep(step.id, -1)}
                        disabled={i === 0}
                        aria-label={`Move step ${i + 1} up`}
                      >
                        <ArrowUp size={13} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        onClick={() => moveStep(step.id, 1)}
                        disabled={i === steps.length - 1}
                        aria-label={`Move step ${i + 1} down`}
                      >
                        <ArrowDown size={13} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        onClick={() => removeStep(step.id)}
                        disabled={steps.length === 1}
                        aria-label={`Remove step ${i + 1}`}
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className={styles.stepFields}>
                    <div className={styles.stepInline}>
                      <input
                        className={`${styles.input} ${styles.inputAction}`}
                        value={step.text}
                        onChange={(e) => updateStep(step.id, { text: e.target.value })}
                        placeholder={stepPlaceholder(step.kind)}
                        aria-label={`Step ${i + 1} title`}
                      />
                      <select
                        className={`${styles.input} ${styles.select} ${styles.selectKind}`}
                        value={step.kind}
                        onChange={(e) => changeKind(step.id, e.target.value as StepKind)}
                        aria-label={`Step ${i + 1} type`}
                      >
                        <option value="step">Step</option>
                        <option value="decision">Decision</option>
                        <option value="end">End step</option>
                      </select>
                    </div>

                    {step.kind !== "end" && (
                      <div className={styles.slaRow}>
                        <Clock
                          size={12}
                          strokeWidth={2.25}
                          className={styles.slaIcon}
                          aria-hidden="true"
                        />
                        <input
                          className={`${styles.input} ${styles.slaInput}`}
                          value={step.sla}
                          onChange={(e) => updateStep(step.id, { sla: e.target.value })}
                          placeholder="Due: e.g. Within 24 hours (optional)"
                          aria-label={`Step ${i + 1} due time`}
                        />
                      </div>
                    )}

                    {step.kind === "decision" && (
                      <div className={styles.branchBox}>
                        <p className={styles.branchHead}>
                          Answers. Every answer names where it leads, including
                          back to an earlier step for a rework loop.
                        </p>
                        {step.branches.map((b, bi) => (
                          <div key={b.id} className={styles.branchRow}>
                            <input
                              className={`${styles.input} ${styles.inputSmall}`}
                              value={b.label}
                              onChange={(e) =>
                                updateBranch(step.id, b.id, { label: e.target.value })
                              }
                              placeholder="Answer, e.g. “Approved”"
                              aria-label={`Step ${i + 1} answer ${bi + 1}`}
                            />
                            <span className={styles.branchArrow} aria-hidden="true">
                              →
                            </span>
                            <select
                              className={`${styles.input} ${styles.select} ${styles.selectBranch}`}
                              value={b.target}
                              onChange={(e) =>
                                updateBranch(step.id, b.id, { target: e.target.value })
                              }
                              aria-label={`Step ${i + 1} answer ${bi + 1} leads to`}
                            >
                              <option value={ENDS}>Ends the procedure</option>
                              {filled
                                .filter((t) => t.id !== step.id)
                                .map((t) => {
                                  const n = orderOf.get(t.id) ?? 0;
                                  return (
                                    <option key={t.id} value={t.id}>
                                      Step {n}: {shortTitle(t, n)}
                                    </option>
                                  );
                                })}
                            </select>
                            {/* Follows the branch: scrolls to the step this
                                answer names and flashes it, so a long
                                procedure doesn't have to be counted by eye. */}
                            {b.target !== ENDS && filled.some((t) => t.id === b.target) && (
                              <button
                                type="button"
                                className={styles.iconBtn}
                                onClick={() => jumpToStep(b.target)}
                                aria-label={`Go to step ${orderOf.get(b.target) ?? ""}`}
                                title={`Go to step ${orderOf.get(b.target) ?? ""}`}
                              >
                                <LocateFixed size={12} strokeWidth={2.25} />
                              </button>
                            )}
                            <button
                              type="button"
                              className={styles.iconBtn}
                              onClick={() => removeBranch(step.id, b.id)}
                              disabled={step.branches.length <= 1}
                              aria-label={`Remove answer ${bi + 1}`}
                            >
                              <Trash2 size={13} aria-hidden="true" />
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          className={styles.ghostBtn}
                          onClick={() => addBranch(step.id)}
                        >
                          <Plus size={13} aria-hidden="true" />
                          Add answer
                        </button>
                      </div>
                    )}

                    {detailsOpen ? (
                      <textarea
                        className={`${styles.input} ${styles.textarea}`}
                        rows={2}
                        value={step.details}
                        onChange={(e) => updateStep(step.id, { details: e.target.value })}
                        placeholder="Exceptions, thresholds, or failure modes that apply to this step"
                        aria-label={`Step ${i + 1} details`}
                      />
                    ) : (
                      <button
                        type="button"
                        className={styles.ghostBtn}
                        onClick={() => toggleDetails(step.id)}
                      >
                        <Plus size={13} aria-hidden="true" />
                        Add details
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>

          <div className={styles.addStepRow}>
            <button type="button" className={styles.ghostBtn} onClick={() => addStep("step")}>
              <CircleDot size={13} aria-hidden="true" />
              Step
            </button>
            <button
              type="button"
              className={styles.ghostBtn}
              onClick={() => addStep("decision")}
            >
              <GitBranch size={13} aria-hidden="true" />
              Decision
            </button>
            <button type="button" className={styles.ghostBtn} onClick={() => addStep("end")}>
              <Flag size={13} aria-hidden="true" />
              End step
            </button>
          </div>

          {filled.length > 0 && !hasEnding && (
            <p className={styles.nudge}>
              This procedure has no ending. Every SOP the app generates finishes
              with an outcome step, so a reader knows they are done.
            </p>
          )}

          <div className={styles.fieldGroupLabel}>
            <span className={styles.label}>9. Definitions</span>
            <span className={styles.hint}>
              Acronym expansions only, so someone outside the process can read
              it. &ldquo;PO&rdquo; is &ldquo;Purchase Order&rdquo;, not a
              paragraph about purchasing.
            </span>
          </div>

          {definitions.length > 0 && (
            <div className={styles.definitionList}>
              {definitions.map((d) => (
                <div key={d.id} className={styles.definitionRow}>
                  <input
                    className={`${styles.input} ${styles.definitionTerm}`}
                    value={d.term}
                    onChange={(e) => updateDefinition(d.id, { term: e.target.value })}
                    placeholder="PO"
                    aria-label="Term"
                  />
                  <span className={styles.definitionColon} aria-hidden="true">
                    :
                  </span>
                  <input
                    className={`${styles.input} ${styles.inputSmall}`}
                    value={d.definition}
                    onChange={(e) => updateDefinition(d.id, { definition: e.target.value })}
                    placeholder="Purchase Order"
                    aria-label="What it stands for"
                  />
                  <button
                    type="button"
                    className={styles.iconBtn}
                    onClick={() => setDefinitions((prev) => prev.filter((x) => x.id !== d.id))}
                    aria-label={`Remove definition ${d.term || ""}`}
                  >
                    <Trash2 size={13} aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            className={styles.ghostBtn}
            onClick={() => setDefinitions((prev) => [...prev, emptyDefinition()])}
          >
            <Plus size={13} aria-hidden="true" />
            Add definition
          </button>

          <div className={styles.ownerRow}>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="sop-owner">
                10. Owner
              </label>
              <input
                id="sop-owner"
                className={styles.input}
                value={owner}
                onChange={(e) => setOwner(e.target.value)}
                placeholder="Financial Controller"
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="sop-review">
                Review
              </label>
              <select
                id="sop-review"
                className={`${styles.input} ${styles.select}`}
                value={cadence}
                onChange={(e) => setCadence(e.target.value as ReviewCadence)}
              >
                {CADENCE_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {CADENCE_LABELS[c]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <p className={styles.hint}>
            The same review cadences the app schedules against. An SOP that is
            quietly wrong is worse than none, because people follow it.
          </p>
        </div>

        {/* ── Preview, rendered the way the product's reader renders it ── */}
        <div className={styles.previewPane}>
          <p className={styles.previewLabel}>Preview</p>
          <FormatPreview
            title={title}
            description={description}
            trigger={trigger}
            steps={filled}
            roles={roleList}
            definitions={definitions}
            owner={owner}
            reviewCadence={cadence === "none" ? "" : CADENCE_LABELS[cadence]}
          />
        </div>
      </div>

      <div className={styles.actions}>
        <button
          type="button"
          className={styles.primaryBtn}
          onClick={() => download("pdf")}
          disabled={busy !== null || filled.length === 0}
        >
          <FileText size={16} aria-hidden="true" />
          {busy === "pdf" ? "Building your PDF..." : "Download as PDF"}
        </button>
        <button
          type="button"
          className={styles.secondaryBtn}
          onClick={() => download("docx")}
          disabled={busy !== null || filled.length === 0}
        >
          <FileDown size={16} aria-hidden="true" />
          {busy === "docx" ? "Building your document..." : "Download as Word (.docx)"}
        </button>
        <span className={styles.actionNote}>
          {filled.length === 0
            ? "Write at least one step to enable the downloads."
            : "No email, no signup. Nothing is saved."}
        </span>
      </div>

      {error && <p className={styles.error}>{error}</p>}
    </div>
  );
}
