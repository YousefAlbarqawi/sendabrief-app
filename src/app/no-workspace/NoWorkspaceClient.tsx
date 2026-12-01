"use client";

import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { createWorkspace } from "@/app/actions/create-workspace";
import { signOut } from "@/app/actions/auth";
import styles from "./page.module.css";

export function NoWorkspaceClient(): JSX.Element {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleCreate = useCallback(async () => {
    setLoading(true);
    setError("");
    const result = await createWorkspace();
    setLoading(false);
    if (result.error) {
      setError(result.error);
    } else {
      router.push("/dashboard");
    }
  }, [router]);

  return (
    <div className={styles.shell}>
      <div className={styles.card}>
        <div className={styles.iconWrap}>
          <AlertIcon />
        </div>

        <h1 className={styles.title}>You&apos;ve been removed from your account</h1>

        <p className={styles.body}>
          The account owner has removed you from the account you were part of.
          You can create your own account to continue using Sendabrief.
        </p>

        {error && <p className={styles.error}>{error}</p>}

        <div className={styles.actions}>
          <button
            className={styles.btnPrimary}
            onClick={handleCreate}
            disabled={loading}
          >
            {loading ? <SpinnerIcon /> : null}
            {loading ? "Creating account…" : "Create my account"}
          </button>

          <button
            className={styles.btnSecondary}
            onClick={() => signOut()}
          >
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}

function AlertIcon(): JSX.Element {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="10"/>
      <line x1="12" y1="8" x2="12" y2="12"/>
      <line x1="12" y1="16" x2="12.01" y2="16"/>
    </svg>
  );
}

function SpinnerIcon(): JSX.Element {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden className={styles.spin}>
      <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
    </svg>
  );
}
