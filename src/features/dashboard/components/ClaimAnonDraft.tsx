"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { claimAnonDraft } from "@/app/actions/anon/anon-draft";
import styles from "./ClaimAnonDraft.module.css";

/**
 * Claims a SOP generated on /try before the user had an account, and tells
 * them it landed.
 *
 * Runs from the client on mount rather than during the dashboard's render
 * because the claim deletes its tracking cookie, and cookies can only be
 * written from a Server Action or Route Handler — never mid-render. The
 * server action short-circuits on a missing cookie, so the steady-state cost
 * after the one claim is a cookie read.
 */
export function ClaimAnonDraft(): JSX.Element | null {
  const router = useRouter();
  const [claimed, setClaimed] = useState<{ sopId: string; title?: string } | null>(null);
  const [atLimit, setAtLimit] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await claimAnonDraft();
      if (cancelled) return;
      if (result.error === "at-limit") {
        setAtLimit(true);
        return;
      }
      if (result.sopId) {
        setClaimed({ sopId: result.sopId, title: result.title });
        // The SOP list above this banner was rendered before the claim ran.
        router.refresh();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  if (atLimit) {
    return (
      <div className={styles.banner} role="status">
        <span className={styles.text}>
          Your free plan is already at its SOP limit, so the one you generated
          before signing up couldn&apos;t be added.
        </span>
        <Link href="/dashboard/settings/billing" className={styles.link}>
          Upgrade to keep it →
        </Link>
      </div>
    );
  }

  if (!claimed) return null;

  return (
    <div className={`${styles.banner} ${styles.bannerSuccess}`} role="status">
      <Check size={16} aria-hidden="true" className={styles.icon} />
      <span className={styles.text}>
        {claimed.title ? (
          <>
            <strong>{claimed.title}</strong> is saved to your library.
          </>
        ) : (
          "The SOP you generated is saved to your library."
        )}
      </span>
      <Link href={`/dashboard/sops/${claimed.sopId}`} className={styles.link}>
        Open it →
      </Link>
    </div>
  );
}
