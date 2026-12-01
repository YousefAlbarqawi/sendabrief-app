"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import styles from "./ExtensionConnectPrompt.module.css";

interface ExtensionConnectPromptProps {
  /** True when the Chrome extension's "Connect" button sent the visitor
   *  here without a session (see extension/src/popup.ts) — ?ext=1. */
  show: boolean;
}

/**
 * The extension's "Connect" button used to always land a signed-out visitor
 * on a bare sign-in form with no way back to the account-free /try flow —
 * a dead end for anyone who installed the extension just to try it out.
 * This modal offers that escape hatch right where the dead end used to be.
 */
export function ExtensionConnectPrompt({ show }: ExtensionConnectPromptProps): JSX.Element | null {
  const [open, setOpen] = useState(show);

  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent): void => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, close]);

  const handleOverlayClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (e.target === e.currentTarget) close();
    },
    [close]
  );

  if (!open) return null;

  return (
    <div
      className={styles.overlay}
      onClick={handleOverlayClick}
      role="dialog"
      aria-modal="true"
      aria-labelledby="ext-connect-title"
    >
      <div className={styles.dialog}>
        <h2 id="ext-connect-title" className={styles.title}>
          Record without an account?
        </h2>
        <p className={styles.subtitle}>
          The Sendabrief extension is looking for an account to connect to. Sign
          in if you have one, or skip that and record a walkthrough for free:
          no account needed.
        </p>
        <div className={styles.actions}>
          <button type="button" className={styles.btnSecondary} onClick={close}>
            I&apos;ll sign in
          </button>
          <Link href="/try?method=record" className={styles.btnPrimary}>
            Continue without an account
          </Link>
        </div>
      </div>
    </div>
  );
}
