"use client";

import { useState, useCallback, useTransition } from "react";
import Link from "next/link";
import { Check, X } from "lucide-react";
import { dismissChecklist } from "@/app/actions/onboarding";
import { trackChecklistDismissed } from "@/lib/analytics";
import styles from "./checklist.module.css";

export interface ChecklistItem {
  readonly id: string;
  readonly label: string;
  /** What they get, not what the click does. */
  readonly hint: string;
  readonly href: string;
  readonly done: boolean;
}

interface FirstRunChecklistProps {
  items: ChecklistItem[];
  /** First name, from lib/display-name. Never the raw email. */
  firstName: string;
}

/**
 * Three items, the first already ticked.
 *
 * Starting at one-of-three rather than zero-of-three is the goal-gradient
 * effect: a list showing progress already made pulls harder than an empty
 * one, and it is also just true, because reaching this component at all
 * means the first SOP exists.
 *
 * Dismissible, permanently, from the first render. A checklist someone
 * cannot get rid of stops being a help and becomes furniture they resent.
 */
export default function FirstRunChecklist({
  items,
  firstName,
}: FirstRunChecklistProps): JSX.Element | null {
  const [hidden, setHidden] = useState(false);
  const [pending, startTransition] = useTransition();

  const doneCount = items.filter((i) => i.done).length;

  const handleDismiss = useCallback(() => {
    trackChecklistDismissed(doneCount);
    setHidden(true);
    startTransition(() => {
      void dismissChecklist();
    });
  }, [doneCount]);

  if (hidden) return null;

  const allDone = doneCount === items.length;
  // Counted, not hardcoded. A list showing one outstanding item under a
  // heading that says "two things left" is the kind of detail that makes
  // someone stop trusting the rest of the numbers on the page.
  const remaining = items.length - doneCount;

  return (
    <section className={styles.card} aria-labelledby="checklist-heading">
      <div className={styles.head}>
        <div>
          <h2 id="checklist-heading" className={styles.title}>
            {allDone
              ? `That is the whole loop, ${firstName}.`
              : remaining === 1
              ? "One thing left"
              : `${remaining} things left`}
          </h2>
          <p className={styles.sub}>
            {allDone
              ? "You have written a SOP, sent it, and written another. Everything after this is the same three moves."
              : remaining === 1
              ? "You have a SOP and a way to send it. This is the one that makes it a library."
              : "You have a SOP. These are the things that turn it into something your team actually uses."}
          </p>
        </div>
        <button
          type="button"
          className={styles.dismiss}
          onClick={handleDismiss}
          disabled={pending}
          aria-label="Hide this checklist"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <p className={styles.count} aria-live="polite">
        {doneCount} of {items.length} done
      </p>
      <div className={styles.track} aria-hidden="true">
        <div
          className={styles.fill}
          style={{ width: `${Math.round((doneCount / items.length) * 100)}%` }}
        />
      </div>

      <ol className={styles.list}>
        {items.map((item) => (
          <li key={item.id} className={item.done ? styles.itemDone : styles.item}>
            <span className={item.done ? styles.markDone : styles.mark} aria-hidden="true">
              {item.done && <Check size={12} strokeWidth={3} />}
            </span>
            <span className={styles.itemBody}>
              {item.done ? (
                <span className={styles.itemLabel}>{item.label}</span>
              ) : (
                <Link href={item.href} className={styles.itemLink}>
                  {item.label}
                </Link>
              )}
              <span className={styles.itemHint}>{item.hint}</span>
            </span>
            <span className={styles.srOnly}>{item.done ? "Done" : "Not done yet"}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
