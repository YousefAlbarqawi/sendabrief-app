"use client";

import { Puzzle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { trackCtaClick } from "@/lib/analytics";
import { CHROME_STORE_URL } from "@/lib/chrome-extension";
import styles from "./ChromeStoreCta.module.css";

/**
 * The install CTA for the published Chrome Web Store listing.
 *
 * Separate from CtaRow, which sends everyone to /try. Installing the extension
 * is a different action with a different destination, and it is the only part
 * of the product that needs installing at all, so it gets its own card rather
 * than being folded into the generic signup CTA.
 *
 * A client component only so the click can be attributed the same way every
 * other CTA is (see CtaRow's note on `location`): an off-site click is the one
 * we would otherwise lose entirely.
 */

interface ChromeStoreCtaProps {
  /** Where on the page this sits, e.g. "solution-screen-recording". */
  location: string;
  /** Overrides the default line under the heading. */
  note?: string;
}

export function ChromeStoreCta({ location, note }: ChromeStoreCtaProps): JSX.Element {
  return (
    <div className={styles.card}>
      <span className={styles.icon}>
        <Puzzle size={18} aria-hidden="true" />
      </span>
      <div className={styles.body}>
        <p className={styles.title}>Get the Sendabrief extension</p>
        <p className={styles.note}>
          {note ??
            "Free on every plan, including the free tier. Install it, hit record, and do the process once. No account needed to try it."}
        </p>
      </div>
      <Button asChild size="lg" className={styles.button}>
        <a
          href={CHROME_STORE_URL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => trackCtaClick(location, CHROME_STORE_URL)}
        >
          Add to Chrome
        </a>
      </Button>
    </div>
  );
}
