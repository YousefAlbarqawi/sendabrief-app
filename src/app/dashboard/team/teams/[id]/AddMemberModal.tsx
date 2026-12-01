"use client";

import { useCallback, useEffect, useState } from "react";
import { X, Loader2, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { inviteTeamMember, type InviteTeamMemberResult } from "@/app/actions/invite-team-member";
import { bulkInviteTeamMember, type BulkInviteRowResult } from "@/app/actions/bulk-invite-team-member";
import styles from "./AddMemberModal.module.css";

interface AddMemberModalProps {
  teamId: string;
  teamName: string;
  onClose: () => void;
  onAdded: (result: InviteTeamMemberResult) => void;
}

type Mode = "single" | "bulk";

function defaultSubject(teamName: string): string {
  return `You've been added to ${teamName} on Sendabrief`;
}

const DEFAULT_MESSAGE =
  "You are invited to join Sendabrief, a platform where you'll be able to read our policy and procedure documentation.";

function parseBulkEntries(raw: string): { email: string; name?: string }[] {
  return raw
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [email, ...rest] = line.split(",");
      const name = rest.join(",").trim();
      return { email: email.trim(), name: name || undefined };
    });
}

export default function AddMemberModal({ teamId, teamName, onClose, onAdded }: AddMemberModalProps): JSX.Element {
  const [mode, setMode] = useState<Mode>("single");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [bulkText, setBulkText] = useState("");
  const [subject, setSubject] = useState(defaultSubject(teamName));
  const [message, setMessage] = useState(DEFAULT_MESSAGE);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<InviteTeamMemberResult | null>(null);
  const [bulkResults, setBulkResults] = useState<BulkInviteRowResult[] | null>(null);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) onClose();
    },
    [onClose, submitting]
  );

  useEffect(() => {
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  const handleOverlayClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (e.target === e.currentTarget && !submitting) onClose();
    },
    [onClose, submitting]
  );

  const handleSubmit = useCallback(
    async (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();

      if (mode === "single") {
        const trimmedEmail = email.trim();
        if (!trimmedEmail) {
          setError("Member's email is required.");
          return;
        }
        setSubmitting(true);
        setError(null);
        const res = await inviteTeamMember({
          teamId,
          email: trimmedEmail,
          name: name.trim() || undefined,
          subject: subject.trim() || undefined,
          message: message.trim() || undefined,
        });
        setSubmitting(false);
        if (res.error && !res.success) {
          setError(res.error);
          return;
        }
        setResult(res);
        onAdded(res);
        return;
      }

      const entries = parseBulkEntries(bulkText);
      if (entries.length === 0) {
        setError("Enter at least one email address.");
        return;
      }
      setSubmitting(true);
      setError(null);
      const res = await bulkInviteTeamMember(
        teamId,
        entries,
        subject.trim() || undefined,
        message.trim() || undefined
      );
      setSubmitting(false);
      if (res.error) {
        setError(res.error);
        return;
      }
      setBulkResults(res.results ?? []);
      onAdded({ success: true });
    },
    [mode, teamId, email, name, bulkText, subject, message, onAdded]
  );

  const showingResult = mode === "single" ? !!result?.success : !!bulkResults;

  return (
    <div
      className={styles.overlay}
      onClick={handleOverlayClick}
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-member-title"
    >
      <div className={styles.dialog}>
        <div className={styles.header}>
          <div>
            <h2 id="add-member-title" className={styles.title}>
              Invite new member to team
            </h2>
            <p className={styles.subtitle}>Add someone to {teamName}. They&apos;ll get an email invite if they&apos;re new.</p>
          </div>
          <button type="button" className={styles.closeBtn} aria-label="Close" onClick={onClose} disabled={submitting}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {showingResult ? (
          <div className={styles.successBox} role="status">
            {mode === "single" ? (
              result?.addedDirectly ? (
                <span>{result.member?.email} was already in your workspace and has been added to the team.</span>
              ) : (
                <>
                  <span>Invite sent to {result?.invitedEmail ?? email.trim()}.</span>
                  {result?.error && (
                    <>
                      <span>{result.error.replace(/^Email failed to send - share this link manually: /, "Email failed to send. Share this link manually:\n")}</span>
                      {result.inviteUrl && (
                        <a href={result.inviteUrl} className={styles.successLink} target="_blank" rel="noopener noreferrer">
                          {result.inviteUrl}
                        </a>
                      )}
                    </>
                  )}
                </>
              )
            ) : (
              <ul className={styles.bulkResultList}>
                {(bulkResults ?? []).map((row) => (
                  <li key={row.email} className={styles.bulkResultRow}>
                    {row.success ? (
                      <Check size={14} className={styles.bulkResultOk} aria-hidden="true" />
                    ) : (
                      <X size={14} className={styles.bulkResultFail} aria-hidden="true" />
                    )}
                    <span>{row.email}</span>
                    {row.error && <span className={styles.bulkResultError}>{row.error}</span>}
                    {row.addedDirectly && <span className={styles.bulkResultHint}>added directly</span>}
                  </li>
                ))}
              </ul>
            )}
            <div className={styles.actions}>
              <Button type="button" onClick={onClose}>
                Done
              </Button>
            </div>
          </div>
        ) : (
          <form className={styles.form} onSubmit={handleSubmit}>
            <div className={styles.modeToggle} role="tablist" aria-label="Invite mode">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "single"}
                className={`${styles.modeBtn} ${mode === "single" ? styles.modeBtnActive : ""}`}
                onClick={() => setMode("single")}
                disabled={submitting}
              >
                Single
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "bulk"}
                className={`${styles.modeBtn} ${mode === "bulk" ? styles.modeBtnActive : ""}`}
                onClick={() => setMode("bulk")}
                disabled={submitting}
              >
                Bulk
              </button>
            </div>

            {mode === "single" ? (
              <>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="member-name">
                    Member&apos;s name <span className={styles.optional}>(optional)</span>
                  </label>
                  <input
                    id="member-name"
                    type="text"
                    className={styles.input}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Jane Doe"
                    disabled={submitting}
                  />
                </div>

                <div className={styles.field}>
                  <label className={styles.label} htmlFor="member-email">
                    Member&apos;s email
                  </label>
                  <input
                    id="member-email"
                    type="email"
                    className={styles.input}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="jane@company.com"
                    required
                    disabled={submitting}
                  />
                </div>
              </>
            ) : (
              <div className={styles.field}>
                <label className={styles.label} htmlFor="bulk-emails">
                  Emails <span className={styles.optional}>(one per line: &quot;email&quot; or &quot;email, Name&quot;)</span>
                </label>
                <textarea
                  id="bulk-emails"
                  className={styles.textarea}
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  placeholder={"jane@company.com, Jane Doe\njohn@company.com"}
                  disabled={submitting}
                  style={{ minHeight: "6.5rem" }}
                />
              </div>
            )}

            <div className={styles.field}>
              <label className={styles.label} htmlFor="invite-subject">
                Welcome email subject
              </label>
              <input
                id="invite-subject"
                type="text"
                className={styles.input}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                disabled={submitting}
              />
            </div>

            <div className={styles.field}>
              <label className={styles.label} htmlFor="invite-message">
                Welcome email message
              </label>
              <textarea
                id="invite-message"
                className={styles.textarea}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                disabled={submitting}
              />
              <span className={styles.hint}>Only sent if this person isn&apos;t already in your workspace.</span>
            </div>

            {error && <p className={styles.errorText}>{error}</p>}

            <div className={styles.actions}>
              <button type="button" className={styles.cancelBtn} onClick={onClose} disabled={submitting}>
                Cancel
              </button>
              <Button type="submit" disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                    {mode === "single" ? "Adding…" : "Inviting…"}
                  </>
                ) : mode === "single" ? (
                  "Add member"
                ) : (
                  "Send invites"
                )}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
