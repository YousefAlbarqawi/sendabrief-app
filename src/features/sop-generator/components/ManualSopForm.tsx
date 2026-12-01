"use client";

/**
 * "Write manually" tab entry point. No AI generation, no capture — collects
 * the same intake SweetProcess and Trainual collect before a single step is
 * written (title, description/purpose, owner or team), then hands a
 * pre-filled SopDraft to the shared SopDraftEditor to write the actual
 * steps in.
 *
 * Confirmed mechanics this mirrors (MANUAL_TEXT_WRITING_INPUT_OVERVIEW.md):
 *   - SweetProcess: title → assign to team(s) → add description → steps.
 *   - Trainual: identify the process → define it → assign an owner → write it.
 * Per-step role assignment is deliberately NOT part of this intake — no
 * vendor in that research assigns a role to individual steps, only a single
 * owner/team to the whole procedure.
 *
 * The intake is revealed one question at a time (title, then description,
 * then trigger + team) rather than as a four-field wall. Fields already
 * answered stay on screen and stay editable, so advancing is additive and
 * there is no need for a back control.
 */

import { useState, useCallback, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import type { SopDraft } from "@/features/sop-generator/types";
import type { TeamListRow } from "@/app/actions/get-teams";
import detailStyles from "@/features/sop-detail/components/SopDetail.module.css";
import styles from "./ManualSopForm.module.css";

const NO_TEAM_VALUE = "";

/** Reveal order. The last stage also carries the optional team select, so it
 *  never becomes a stage of its own in workspaces that have no teams. */
const LAST_STAGE = 2;

interface ManualSopFormProps {
  onDraftReady: (draft: SopDraft) => void;
  teams: TeamListRow[];
  /** Pre-filled title. Set from onboarding, where the process they named a
   *  screen earlier is the title they were going to type here anyway. Still
   *  fully editable: it is a head start, not a locked value. */
  initialTitle?: string;
}

export default function ManualSopForm({
  onDraftReady,
  teams,
  initialTitle,
}: ManualSopFormProps): JSX.Element {
  const [title, setTitle] = useState(initialTitle ?? "");
  const [description, setDescription] = useState("");
  const [trigger, setTrigger] = useState("");
  const [teamId, setTeamId] = useState(NO_TEAM_VALUE);
  const [touched, setTouched] = useState(false);
  const [stage, setStage] = useState(0);

  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const triggerRef = useRef<HTMLInputElement>(null);

  // Move the caret into whichever field just appeared. Skipped on the first
  // stage: the title input owns focus through autoFocus, and re-focusing it
  // on mount would fight the onboarding modal's own focus handling.
  useEffect(() => {
    if (stage === 1) descriptionRef.current?.focus();
    if (stage === LAST_STAGE) triggerRef.current?.focus();
  }, [stage]);

  const handleStart = useCallback(() => {
    if (!title.trim()) {
      setTouched(true);
      return;
    }
    const assignedTeam = teams.find((team) => team.id === teamId);
    const draft: SopDraft = {
      title: title.trim(),
      trigger: trigger.trim() || null,
      steps: [],
      roles: assignedTeam ? [assignedTeam.name] : [],
      notes: description.trim() || null,
      definitions: [],
      inputType: "manual",
      rawContent: "",
    };
    onDraftReady(draft);
  }, [title, description, trigger, teamId, teams, onDraftReady]);

  // Only the title gates advancing. Description and trigger are optional, so
  // "Continue" on those stages is a skip as much as an answer.
  const handleAdvance = useCallback(() => {
    if (stage === LAST_STAGE) {
      handleStart();
      return;
    }
    if (stage === 0 && !title.trim()) {
      setTouched(true);
      return;
    }
    setStage((current) => current + 1);
  }, [stage, title, handleStart]);

  const handleEnterKey = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      handleAdvance();
    },
    [handleAdvance]
  );

  return (
    <div className={styles.intake}>
      <p className={styles.progress}>Step {stage + 1} of {LAST_STAGE + 1}</p>

      <div className={styles.field}>
        <label htmlFor="manual-title" className={styles.label}>
          Procedure title <span className={styles.required}>*</span>
        </label>
        <input
          id="manual-title"
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={handleEnterKey}
          placeholder="e.g. Client Onboarding Process, Monthly Invoice Reconciliation"
          className={`${styles.input} ${touched && !title.trim() ? styles.inputError : ""}`}
          autoFocus
        />
        {touched && !title.trim() && (
          <span className={styles.errorText}>A title is required to continue.</span>
        )}
      </div>

      {stage >= 1 && (
        <div className={`${styles.field} ${styles.revealed}`}>
          <label htmlFor="manual-description" className={styles.label}>
            Description <span className={styles.optional}>(optional)</span>
          </label>
          <textarea
            id="manual-description"
            ref={descriptionRef}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What is this process for, and when should someone follow it?"
            className={styles.textarea}
            rows={2}
          />
        </div>
      )}

      {stage >= LAST_STAGE && (
        <>
          <div className={`${styles.field} ${styles.revealed}`}>
            <label htmlFor="manual-trigger" className={styles.label}>
              Trigger <span className={styles.optional}>(optional)</span>
            </label>
            <input
              id="manual-trigger"
              type="text"
              ref={triggerRef}
              value={trigger}
              onChange={(e) => setTrigger(e.target.value)}
              onKeyDown={handleEnterKey}
              placeholder="What starts this process? e.g. Client signs the contract"
              className={styles.input}
            />
            <span className={styles.hint}>
              The event that kicks the whole procedure off, not any one step.
            </span>
          </div>

          {/* Hidden when there are no teams to pick: a select whose only option
              is "No team" is a dead field. Applies to a fresh workspace as well
              as the logged-out /try flow, which has no teams by definition. */}
          {teams.length > 0 && (
            <div className={`${styles.field} ${styles.revealed}`}>
              <label htmlFor="manual-team" className={styles.label}>
                Team <span className={styles.optional}>(optional)</span>
              </label>
              <select
                id="manual-team"
                value={teamId}
                onChange={(e) => setTeamId(e.target.value)}
                className={styles.select}
              >
                <option value={NO_TEAM_VALUE}>No team</option>
                {teams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.name}
                  </option>
                ))}
              </select>
              <span className={styles.hint}>
                Which team is accountable for this process, not who does each individual step.
              </span>
            </div>
          )}
        </>
      )}

      {/* Muted until there is a title. The keyboard path (Enter in the title
          input) is still live and surfaces the inline error instead, so the
          requirement is never silent. */}
      <Button
        size="lg"
        onClick={handleAdvance}
        disabled={!title.trim()}
        className={styles.startBtn}
      >
        {stage === LAST_STAGE ? "Continue to steps" : "Continue"}
      </Button>

      {stage === LAST_STAGE && (
        <p className={detailStyles.sectionText} style={{ fontSize: "0.75rem", marginTop: "0.5rem" }}>
          You&apos;ll write each step next, with a title and optional detail, formatting, and images.
        </p>
      )}
    </div>
  );
}
