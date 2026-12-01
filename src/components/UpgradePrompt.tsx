"use client";

import Link from "next/link";
import type { PlanTier } from "@/types/supabase";
import type { PlanLimits } from "@/lib/plan-gates";
import { FEATURE_LABELS, PLAN_LABELS } from "@/lib/plan-gates";
import styles from "./UpgradePrompt.module.css";

// ── Types ─────────────────────────────────────────────────────────────────────

interface UpgradePromptProps {
  feature: keyof PlanLimits;
  requiredPlan: PlanTier;
  /**
   * inline - one-liner with lock icon, suitable inside action rows or footers
   * compact - pill-style block for tight spaces like dropdown menus
   * (default) - full card with icon, description and CTA button
   */
  inline?: boolean;
  compact?: boolean;
}

// ── Lock SVG ──────────────────────────────────────────────────────────────────

export function LockIcon({ size = 16 }: { size?: number }): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

// ── Component ─────────────────────────────────────────────────────────────────

export function UpgradePrompt({
  feature,
  requiredPlan,
  inline = false,
  compact = false,
}: UpgradePromptProps): JSX.Element {
  const featureLabel = FEATURE_LABELS[feature];
  const planLabel = PLAN_LABELS[requiredPlan];

  // ── Inline variant ────────────────────────────────────────────────────────
  if (inline) {
    return (
      <span className={styles.inline}>
        <LockIcon size={12} />
        {featureLabel} requires the {planLabel} plan.{" "}
        <Link href="/dashboard/settings/billing" className={styles.inlineLink}>
          Upgrade
        </Link>
      </span>
    );
  }

  // ── Compact variant (for dropdowns / tight panels) ─────────────────────────
  if (compact) {
    return (
      <div className={styles.compact} role="status">
        <span className={styles.compactLeft}>
          <LockIcon size={13} />
          <span className={styles.compactText}>
            <strong>{featureLabel}</strong> - {planLabel} plan
          </span>
        </span>
        <Link href="/dashboard/settings/billing" className={styles.compactCta}>
          Upgrade
        </Link>
      </div>
    );
  }

  // ── Full card variant (default) ────────────────────────────────────────────
  return (
    <div className={styles.card} role="status" aria-live="polite">
      <span className={styles.lockIcon} aria-hidden="true">
        <LockIcon size={20} />
      </span>
      <div className={styles.body}>
        <p className={styles.title}>{featureLabel}</p>
        <p className={styles.description}>
          Available on the <strong>{planLabel}</strong> plan.
        </p>
      </div>
      <Link href="/dashboard/settings/billing" className={styles.cta}>
        Upgrade to {planLabel}
      </Link>
    </div>
  );
}

export default UpgradePrompt;
