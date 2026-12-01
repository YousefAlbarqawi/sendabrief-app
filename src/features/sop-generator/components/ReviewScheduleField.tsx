"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { LockedAction } from "@/components/LockedAction";
import { CADENCE_LABELS, computeReviewDueAt } from "@/lib/review-cadence";
import {
  getReviewScheduleDefaults,
  type ReviewScheduleMember,
} from "@/app/actions/get-review-schedule-defaults";
import type { ReviewCadence } from "@/types/supabase";
import styles from "./ReviewScheduleField.module.css";

/** What the editor hands back to the save action. Null means "no schedule". */
export interface ReviewScheduleSelection {
  readonly cadence: ReviewCadence;
  readonly verifierId: string | null;
}

interface ReviewScheduleFieldProps {
  onChange: (selection: ReviewScheduleSelection | null) => void;
}

/**
 * "Schedule a review for this SOP", shown while creating one.
 *
 * On by default, which is the whole point of the field. A review cadence has
 * always been settable after the fact, buried in the SOP detail page, and the
 * result was that not one SOP in the product had ever been given one: the
 * feature that keeps a library from rotting was opt-in from a screen nobody
 * visits twice. Making it a default at the moment of creation, with an
 * explicit way to turn it off, is the difference between a capability and a
 * behaviour.
 *
 * Quarterly is the default cadence. Weekly and monthly turn into noise for
 * most procedures, and yearly is long enough that a stale SOP does its damage
 * first.
 *
 * Free workspaces see it locked rather than hidden, matching how every other
 * Pro control on this surface behaves.
 */
const DEFAULT_CADENCE: ReviewCadence = "quarterly";

/** Offered in the picker. "none" is expressed by unticking the box instead. */
const SELECTABLE_CADENCES: ReadonlyArray<Exclude<ReviewCadence, "none">> = [
  "weekly",
  "monthly",
  "quarterly",
  "yearly",
];

export function ReviewScheduleField({ onChange }: ReviewScheduleFieldProps): JSX.Element | null {
  const checkboxId = useId();
  const cadenceId = useId();
  const verifierId = useId();

  const [loaded, setLoaded] = useState(false);
  const [available, setAvailable] = useState(false);
  const [members, setMembers] = useState<ReviewScheduleMember[]>([]);
  const [enabled, setEnabled] = useState(true);
  const [cadence, setCadence] = useState<ReviewCadence>(DEFAULT_CADENCE);
  const [verifier, setVerifier] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getReviewScheduleDefaults().then((defaults) => {
      if (cancelled) return;
      setAvailable(defaults.available);
      setMembers(defaults.members);
      setVerifier(defaults.currentUserId);
      setLoaded(true);
      // Report the default immediately. A user who never touches this field
      // still gets the schedule, which is the behaviour being changed here.
      if (defaults.available) {
        onChange({ cadence: DEFAULT_CADENCE, verifierId: defaults.currentUserId });
      }
    });
    return () => {
      cancelled = true;
    };
    // Deliberately once on mount: onChange is recreated per render by callers
    // and re-running this would refetch and clobber the user's own choice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const emit = useCallback(
    (next: { enabled: boolean; cadence: ReviewCadence; verifier: string | null }) => {
      onChange(next.enabled ? { cadence: next.cadence, verifierId: next.verifier } : null);
    },
    [onChange]
  );

  const handleToggle = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const next = event.target.checked;
      setEnabled(next);
      emit({ enabled: next, cadence, verifier });
    },
    [cadence, verifier, emit]
  );

  const handleCadence = useCallback(
    (event: React.ChangeEvent<HTMLSelectElement>) => {
      const next = event.target.value as ReviewCadence;
      setCadence(next);
      emit({ enabled, cadence: next, verifier });
    },
    [enabled, verifier, emit]
  );

  const handleVerifier = useCallback(
    (event: React.ChangeEvent<HTMLSelectElement>) => {
      const next = event.target.value || null;
      setVerifier(next);
      emit({ enabled, cadence, verifier: next });
    },
    [enabled, cadence, emit]
  );

  // Nothing at all until the plan and members are known: a control that
  // appears and then rearranges itself is worse than one that arrives late.
  if (!loaded) return null;

  // `available` is true on every plan today, since review cycles are a Free
  // feature. Kept as a guard rather than deleted so that if the flag is ever
  // re-gated, this field degrades to a locked control instead of rendering a
  // live one that the server action then refuses.
  if (!available) {
    return (
      <div className={styles.wrap}>
        <div className={styles.headRow}>
          <div className={styles.labelCol}>
            <LockedAction feature="reviewCycles">Schedule a review for this SOP</LockedAction>
            <p className={styles.hint}>
              Put a SOP on a schedule and whoever owns it gets an email when it
              comes due, so the library stays accurate instead of quietly going
              out of date.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const dueAt = computeReviewDueAt(new Date().toISOString(), cadence);
  const dueLabel = dueAt
    ? new Date(dueAt).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })
    : null;

  // Named rather than "the reviewer", so it is obvious whose inbox this lands
  // in. The members list labels the current user "You", which does not read
  // correctly as the subject of this sentence.
  const reviewerLabel = members.find((m) => m.id === verifier)?.label ?? "You";
  const reviewerPhrase = reviewerLabel === "You" ? "You get" : `${reviewerLabel} gets`;

  return (
    <div className={styles.wrap}>
      <div className={styles.headRow}>
        <input
          id={checkboxId}
          type="checkbox"
          className={styles.checkbox}
          checked={enabled}
          onChange={handleToggle}
        />
        <div className={styles.labelCol}>
          <label htmlFor={checkboxId} className={styles.label}>
            Schedule a review for this SOP
          </label>
          <p className={styles.hint}>
            Steps change, nobody updates the document, and months later someone
            follows the old version. A SOP that is quietly wrong does more
            damage than one that was never written. This is what prevents that.
          </p>
        </div>
      </div>

      {enabled && (
        <>
          <div className={styles.controls}>
            <div className={styles.field}>
              <label htmlFor={cadenceId} className={styles.fieldLabel}>
                How often
              </label>
              <select
                id={cadenceId}
                className={styles.select}
                value={cadence}
                onChange={handleCadence}
              >
                {SELECTABLE_CADENCES.map((option) => (
                  <option key={option} value={option}>
                    {CADENCE_LABELS[option]}
                  </option>
                ))}
              </select>
            </div>

            <div className={styles.field}>
              <label htmlFor={verifierId} className={styles.fieldLabel}>
                Who reviews it
              </label>
              <select
                id={verifierId}
                className={styles.select}
                value={verifier ?? ""}
                onChange={handleVerifier}
              >
                {members.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {dueLabel && (
            <p className={styles.due}>
              <strong>First review due {dueLabel}.</strong> {reviewerPhrase} an
              email that week listing whatever is due. Confirming takes one
              click if nothing has changed, or open the SOP and fix what has.
              Either way the clock resets. Nothing is sent before then, and you
              can change the schedule or switch it off at any time.
            </p>
          )}
        </>
      )}
    </div>
  );
}

export default ReviewScheduleField;
