"use client";

import { useCallback, useState, type ReactNode } from "react";
import { LockIcon } from "@/components/UpgradePrompt";
import { UpgradeModal } from "@/components/UpgradeModal";
import type { PlanLimits } from "@/lib/plan-gates";
import styles from "./LockedAction.module.css";

interface LockedActionProps {
  /** Flag this control belongs to. Selects the paywall copy. */
  feature: keyof PlanLimits;
  /** The control's label, worded the same as the unlocked control it stands in for. */
  children: ReactNode;
}

/**
 * A control a Free user can see but not use: a lock glyph, the same label the
 * real control carries, and an upgrade prompt that opens on click.
 *
 * The lock is on the button rather than only in the prompt on purpose. A
 * control that looks live and then refuses reads as a broken product; one that
 * is visibly locked before the click reads as an offer, and clicking it is the
 * user choosing to see the offer. Never swap this for a plain disabled button,
 * and never let it call the underlying action.
 *
 * This is presentation only. Every feature behind one of these is separately
 * enforced in its own server action - see plan-gates.ts.
 */
export function LockedAction({ feature, children }: LockedActionProps): JSX.Element {
  const [open, setOpen] = useState(false);

  const handleOpen = useCallback(() => setOpen(true), []);
  const handleClose = useCallback(() => setOpen(false), []);

  return (
    <>
      <button type="button" className={styles.button} onClick={handleOpen} aria-haspopup="dialog">
        <span className={styles.lock} aria-hidden="true">
          <LockIcon size={13} />
        </span>
        {children}
      </button>
      {open && <UpgradeModal feature={feature} onClose={handleClose} />}
    </>
  );
}

export default LockedAction;
