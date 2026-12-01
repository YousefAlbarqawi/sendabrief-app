"use client";

import { useCallback, useEffect, useRef } from "react";
import Link from "next/link";
import { X, Check } from "lucide-react";
import { LockIcon } from "@/components/UpgradePrompt";
import { PAYWALL_COPY } from "@/lib/paywall-content";
import { PLAN_LABELS, type PlanLimits } from "@/lib/plan-gates";
import {
  trackPaywallShown,
  trackPaywallCtaClicked,
  trackPaywallDismissed,
} from "@/lib/analytics";
import styles from "./UpgradeModal.module.css";

interface UpgradeModalProps {
  /** Which locked control opened this. Selects the copy and tags the events. */
  feature: keyof PlanLimits;
  onClose: () => void;
}

/**
 * The paywall a Free user lands on after clicking a locked control.
 *
 * Argues for the one feature they just reached for, rather than listing the
 * plan: they have already shown what they want, and a generic plan pitch makes
 * them do the translation themselves. Plan-wide copy lives on /pricing.
 *
 * Dismissal is deliberately easy - backdrop, Escape, a real close button, and
 * a "Not now" that is a normal-looking control rather than grey small print.
 * A paywall someone cannot get out of costs more in trust than it wins in
 * conversions, and they are going to hit this one repeatedly.
 *
 * Rendered only where a click asked for it. Nothing here opens on a timer, on
 * page load, or on exit intent.
 */
export function UpgradeModal({ feature, onClose }: UpgradeModalProps): JSX.Element {
  const copy = PAYWALL_COPY[feature];
  const sheetRef = useRef<HTMLDivElement>(null);
  const headingId = `upgrade-modal-${feature}`;

  useEffect(() => {
    trackPaywallShown(feature);
  }, [feature]);

  const handleDismiss = useCallback(() => {
    trackPaywallDismissed(feature);
    onClose();
  }, [feature, onClose]);

  const handleCta = useCallback(() => {
    trackPaywallCtaClicked(feature);
  }, [feature]);

  // Escape closes, and the page behind is frozen so dismissing does not land
  // the user somewhere they did not scroll to.
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function handleKey(e: KeyboardEvent): void {
      if (e.key === "Escape") handleDismiss();
    }
    document.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKey);
    };
  }, [handleDismiss]);

  // Focus moves into the dialog so keyboard and screen reader users are not
  // left behind on the locked button underneath.
  useEffect(() => {
    sheetRef.current?.focus();
  }, []);

  return (
    <div
      className={styles.backdrop}
      onClick={(e) => {
        if (e.target === e.currentTarget) handleDismiss();
      }}
    >
      <div
        ref={sheetRef}
        className={styles.sheet}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        tabIndex={-1}
      >
        <button type="button" className={styles.close} onClick={handleDismiss} aria-label="Close">
          <X size={16} aria-hidden="true" />
        </button>

        <div className={styles.header}>
          <span className={styles.badge}>
            <LockIcon size={12} />
            {PLAN_LABELS.pro}
          </span>
          <h2 id={headingId} className={styles.headline}>
            {copy.headline}
          </h2>
          <p className={styles.body}>{copy.body}</p>
        </div>

        <ul className={styles.points}>
          {copy.points.map((point) => (
            <li key={point} className={styles.point}>
              <span className={styles.pointIcon} aria-hidden="true">
                <Check size={13} strokeWidth={3} />
              </span>
              {point}
            </li>
          ))}
        </ul>

        <div className={styles.priceRow}>
          <div className={styles.price}>
            <span className={styles.priceAmount}>$49</span>
            <span className={styles.pricePeriod}>/month</span>
          </div>
          <p className={styles.priceNote}>
            Flat rate for the whole workspace. No per-seat fees, no usage meters, and every
            other Pro feature is included at the same price.
          </p>
        </div>

        <div className={styles.actions}>
          <Link href="/dashboard/settings/billing" className={styles.cta} onClick={handleCta}>
            Start 14-day free trial
          </Link>
          <button type="button" className={styles.secondary} onClick={handleDismiss}>
            Not now
          </button>
        </div>

        <p className={styles.finePrint}>
          A card is required to start the trial and nothing is charged until day 14. Cancel
          before then from billing settings and you are not charged at all.
        </p>
      </div>
    </div>
  );
}

export default UpgradeModal;
