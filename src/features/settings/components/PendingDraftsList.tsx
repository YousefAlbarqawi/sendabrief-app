"use client";

import { useState, useCallback } from "react";
import Link from "next/link";
import { Check, X, Loader2 } from "lucide-react";
import { approveSopDraft } from "@/app/actions/approve-sop-draft";
import { rejectSopDraft } from "@/app/actions/reject-sop-draft";
import type { PendingDraftRow } from "@/app/actions/get-pending-drafts";
import styles from "./PendingDraftsList.module.css";

interface PendingDraftsListProps {
  drafts: PendingDraftRow[];
  emptyLabel?: string;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function PendingDraftsList({
  drafts: initialDrafts,
  emptyLabel = "No pending drafts.",
}: PendingDraftsListProps): JSX.Element {
  const [drafts, setDrafts] = useState(initialDrafts);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleApprove = useCallback(async (id: string) => {
    setBusyId(id);
    setError(null);
    const result = await approveSopDraft(id);
    setBusyId(null);
    if (result.error) {
      setError(result.error);
      return;
    }
    setDrafts((prev) => prev.filter((d) => d.id !== id));
  }, []);

  const handleReject = useCallback(async (id: string) => {
    setBusyId(id);
    setError(null);
    const result = await rejectSopDraft(id);
    setBusyId(null);
    if (result.error) {
      setError(result.error);
      return;
    }
    setDrafts((prev) => prev.filter((d) => d.id !== id));
  }, []);

  if (drafts.length === 0) {
    return <p className={styles.empty}>{emptyLabel}</p>;
  }

  return (
    <div className={styles.list}>
      {error && <p className={styles.error}>{error}</p>}
      {drafts.map((d) => (
        <div key={d.id} className={styles.row}>
          <div className={styles.rowInfo}>
            <Link href={`/dashboard/sops/drafts/${d.id}`} className={styles.title}>
              {d.sopTitle}
              {d.sopId === null && <span className={styles.newBadge}>New SOP</span>}
            </Link>
            <span className={styles.meta}>
              Submitted by {d.submittedByLabel || "a member"} · {formatDate(d.submittedAt)}
            </span>
          </div>
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.approveBtn}
              onClick={() => handleApprove(d.id)}
              disabled={busyId === d.id}
            >
              {busyId === d.id ? (
                <Loader2 size={14} className="animate-spin" aria-hidden="true" />
              ) : (
                <Check size={14} aria-hidden="true" />
              )}
              Approve
            </button>
            <button
              type="button"
              className={styles.rejectBtn}
              onClick={() => handleReject(d.id)}
              disabled={busyId === d.id}
            >
              <X size={14} aria-hidden="true" />
              Reject
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
