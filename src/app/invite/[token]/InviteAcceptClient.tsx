"use client";

import { useState, useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import { acceptInvite } from "@/app/actions/accept-invite";
import type { InviteInfo } from "@/app/actions/accept-invite";
import styles from "./invite.module.css";

interface InviteAcceptClientProps {
  token: string;
  invite: InviteInfo;
  isLoggedIn: boolean;
  currentUserEmail?: string;
  existingWorkspaceSopCount?: number;
}

export function InviteAcceptClient({
  token,
  invite,
  isLoggedIn,
  currentUserEmail,
  existingWorkspaceSopCount = 0,
}: InviteAcceptClientProps): JSX.Element {
  const router = useRouter();
  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState("");

  const emailMatches = isLoggedIn && currentUserEmail?.toLowerCase() === invite.email.toLowerCase();
  const hasExistingData = existingWorkspaceSopCount > 0;

  const handleAccept = useCallback(async () => {
    if (accepting) return;
    setAccepting(true);
    setError("");
    const result = await acceptInvite(token);
    if (result.error) {
      setError(result.error);
      setAccepting(false);
    } else {
      router.push("/dashboard?welcome=1");
    }
  }, [token, accepting, router]);

  // Auto-accept when the right user is already logged in - but skip if they
  // have existing SOPs that would be deleted; they need to read the warning first.
  useEffect(() => {
    if (emailMatches && !invite.alreadyAccepted && !invite.expired && !hasExistingData) {
      handleAccept();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (invite.alreadyAccepted) {
    return (
      <div className={styles.card}>
        <div className={styles.icon}><CheckCircleIcon /></div>
        <h1 className={styles.title}>Invitation already accepted</h1>
        <p className={styles.body}>This invitation has already been used.</p>
        <a href="/dashboard" className={styles.btnPrimary}>Go to dashboard</a>
      </div>
    );
  }

  if (invite.expired) {
    return (
      <div className={styles.card}>
        <div className={styles.icon} style={{ color: "var(--destructive)" }}><ClockIcon /></div>
        <h1 className={styles.title}>Invitation expired</h1>
        <p className={styles.body}>
          This invite link has expired. Ask the account owner to send a new one.
        </p>
      </div>
    );
  }

  return (
    <div className={styles.card}>
      <div className={styles.logoRow}>
        <span className={styles.logoText}>Sendabrief</span>
      </div>

      <div className={styles.icon} style={{ color: "var(--primary)" }}><MailOpenIcon /></div>

      {invite.inviteeName && (
        <p className={styles.greeting}>Hi {invite.inviteeName},</p>
      )}

      <h1 className={styles.title}>
        {invite.teamName ? (
          <>You&apos;re invited to join the <strong>{invite.teamName}</strong> team</>
        ) : (
          <>You&apos;re invited to join <strong>{invite.workspaceName}</strong></>
        )}
      </h1>
      {invite.inviterLabel && (
        <p className={styles.byline}>{invite.inviterLabel} invited you to collaborate</p>
      )}
      <p className={styles.body}>
        Accept this invitation to join their account and access its SOPs.
      </p>

      {!isLoggedIn && (
        <div className={styles.authPrompt}>
          <p className={styles.authNote}>
            Sign up or log in with <strong>{invite.email}</strong> to accept.
          </p>
          <div className={styles.authBtns}>
            <a
              href={`/signup?email=${encodeURIComponent(invite.email)}&redirect=/invite/${token}`}
              className={styles.btnPrimary}
            >
              Create account
            </a>
            <a
              href={`/login?email=${encodeURIComponent(invite.email)}&redirect=/invite/${token}`}
              className={styles.btnSecondary}
            >
              Log in
            </a>
          </div>
        </div>
      )}

      {isLoggedIn && !emailMatches && (
        <div className={styles.mismatchWarning}>
          <p>
            You&apos;re logged in as <strong>{currentUserEmail}</strong>, but this invite was sent to{" "}
            <strong>{invite.email}</strong>.
          </p>
          <p style={{ marginTop: "0.5rem" }}>
            <a href="/login" className={styles.hintLink}>Switch account</a> or{" "}
            <a href={`/signup?email=${encodeURIComponent(invite.email)}&redirect=/invite/${token}`} className={styles.hintLink}>
              create a new account
            </a>{" "}
            with {invite.email}.
          </p>
        </div>
      )}

      {isLoggedIn && emailMatches && (
        <>
          {hasExistingData && (
            <div className={styles.destructiveWarning}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, marginTop: "1px" }}>
                <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                <line x1="12" y1="9" x2="12" y2="13" />
                <line x1="12" y1="17" x2="12.01" y2="17" />
              </svg>
              <span>
                <strong>Your current account will be deleted.</strong> You have{" "}
                {existingWorkspaceSopCount} SOP{existingWorkspaceSopCount !== 1 ? "s" : ""} in
                your existing account that will be permanently removed when you join.
                This cannot be undone.
              </span>
            </div>
          )}
          {error && <p className={styles.errorMsg}>{error}</p>}
          <button
            className={styles.btnPrimary}
            onClick={handleAccept}
            disabled={accepting}
          >
            {accepting ? "Joining…" : hasExistingData ? "Delete my account & join" : "Accept invitation"}
          </button>
          {!error && accepting && (
            <p className={styles.autoAcceptNote}>Joining…</p>
          )}
        </>
      )}
    </div>
  );
}

// ── Icons ──────────────────────────────────────────────────────────────────

function MailOpenIcon(): JSX.Element {
  return (
    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M21.2 8.4c.5.38.8.97.8 1.6v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V10a2 2 0 0 1 .8-1.6l8-6a2 2 0 0 1 2.4 0l8 6z"/>
      <path d="m22 10-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 10"/>
    </svg>
  );
}

function CheckCircleIcon(): JSX.Element {
  return (
    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>
    </svg>
  );
}

function ClockIcon(): JSX.Element {
  return (
    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
    </svg>
  );
}
