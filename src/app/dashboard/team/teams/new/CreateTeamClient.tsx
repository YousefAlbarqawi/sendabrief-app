"use client";

import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { createTeam } from "@/app/actions/create-team";
import styles from "./create-team.module.css";

export default function CreateTeamClient(): JSX.Element {
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [touched, setTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = useCallback(async () => {
    if (!name.trim()) {
      setTouched(true);
      return;
    }
    setSubmitting(true);
    setError(null);
    const result = await createTeam(name, description || null);
    setSubmitting(false);
    if (result.error || !result.id) {
      setError(result.error ?? "Failed to create team.");
      return;
    }
    router.push(`/dashboard/team/teams/${result.id}`);
  }, [name, description, router]);

  return (
    <div className={styles.wrapper}>
      <div className={styles.header}>
        <Link href="/dashboard/team" className={styles.backLink}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="15 18 9 12 15 6" />
          </svg>
          Teams
        </Link>
        <h1 className={styles.title}>Create Team</h1>
        <p className={styles.explainer}>
          A team is a way to control access to your procedures.
        </p>
        <p className={styles.explainer}>
          Any member added to a team can view the procedures assigned to it.
        </p>
      </div>

      <div className={styles.form}>
        {error && <p className={styles.errorText}>{error}</p>}

        <div className={styles.field}>
          <label htmlFor="team-name" className={styles.label}>
            Team name
          </label>
          <input
            id="team-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Marketing, Operations, Support"
            className={`${styles.input} ${touched && !name.trim() ? styles.inputError : ""}`}
            autoFocus
          />
          {touched && !name.trim() && (
            <span className={styles.errorText}>A team name is required.</span>
          )}
        </div>

        <div className={styles.field}>
          <label htmlFor="team-description" className={styles.label}>
            Description <span style={{ fontWeight: 400, color: "var(--muted-foreground)" }}>(optional)</span>
          </label>
          <textarea
            id="team-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Enter a description for this team"
            className={styles.textarea}
            rows={2}
          />
        </div>

        <div className={styles.submitRow}>
          <Button onClick={handleSubmit} disabled={submitting}>
            {submitting ? "Creating…" : "Create Team"}
          </Button>
        </div>
      </div>
    </div>
  );
}
