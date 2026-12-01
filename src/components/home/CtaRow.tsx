"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { trackCtaClick } from "@/lib/analytics";
import styles from "@/app/home.module.css";

/**
 * The one primary CTA on the page, plus the risk-reversal microcopy that
 * belongs directly under it. Points at /try, not /signup: a visitor who can
 * see a real generated SOP before being asked for anything converts on proof
 * rather than on promise. Repeated verbatim at each decision point so the
 * next action is never more than a screen away, and so the trust signals
 * travel with the button instead of sitting in one parked section.
 *
 * A client component only so the click can be instrumented. This is the CTA on
 * every page of the marketing surface, so without tracking here it is impossible
 * to answer which of the 54 pages sends anyone to /try, or which placement on a
 * page works. `location` is required rather than optional for exactly that
 * reason: an untagged CTA is an unattributable one.
 */

/** Shown under every CTA. Each item is a checkable fact, not a slogan. */
const TRUST_POINTS = [
  "No account needed",
  "No credit card",
  "See the whole SOP before you sign up",
] as const;

interface CtaRowProps {
  /**
   * Where on the page this CTA sits, e.g. "hero", "after-cost-card",
   * "end-of-post". Required, because an untagged CTA cannot be attributed and
   * placement is the thing most worth testing.
   */
  location: string;
  /** Primary button label. Defaults to the page-wide primary action. */
  label?: string;
  /** Optional secondary link, for visitors who are still researching. */
  secondary?: { label: string; href: string };
  centered?: boolean;
  size?: "default" | "lg";
}

export function CtaRow({
  location,
  label = "Generate a SOP free, no signup",
  secondary,
  centered = false,
  size = "lg",
}: CtaRowProps): JSX.Element {
  return (
    <div className={`${styles.ctaRow} ${centered ? styles.ctaRowCentered : ""}`}>
      <div className={styles.ctaButtons}>
        <Button asChild size={size} className={styles.ctaPrimary}>
          <Link href="/try" onClick={() => trackCtaClick(location, "/try")}>
            {label}
          </Link>
        </Button>
        {secondary && (
          <Button asChild size={size} variant="outline">
            <Link
              href={secondary.href}
              onClick={() => trackCtaClick(`${location}-secondary`, secondary.href)}
            >
              {secondary.label}
            </Link>
          </Button>
        )}
      </div>

      <p className={styles.ctaTrust}>
        {TRUST_POINTS.map((point) => (
          <span key={point} className={styles.ctaTrustItem}>
            <Check size={13} className={styles.ctaTrustIcon} aria-hidden="true" />
            {point}
          </span>
        ))}
      </p>
    </div>
  );
}
