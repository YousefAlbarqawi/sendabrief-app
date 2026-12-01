"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import styles from "@/app/dashboard/sops/new/new-sop.module.css";

/**
 * "Choose a different input", on every one of the five creation pages.
 *
 * Renders nothing while onboarding is driving the page (`?onboarding=1`).
 * Onboarding already hides the dashboard chrome so a first SOP is not
 * surrounded by exits, and this link was the one that survived: it sits above
 * a generation in progress and leads back to a picker the person has already
 * been past, discarding the draft on the way.
 *
 * One component rather than the same conditional copied into five pages,
 * because five copies of a rule is four chances for it to drift, and the
 * failure would be invisible until someone walked that exact input.
 */
export default function NewSopBackLink(): JSX.Element | null {
  const searchParams = useSearchParams();

  if (searchParams.get("onboarding") === "1") return null;

  return (
    <Link href="/dashboard/sops/new" className={styles.backLink}>
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <polyline points="15 18 9 12 15 6" />
      </svg>
      Choose a different input
    </Link>
  );
}
