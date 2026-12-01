"use client";

import { useState, useCallback } from "react";
import { Send, Loader2 } from "lucide-react";
import { notifyReviewVerifiers } from "@/app/actions/notify-review-verifiers";
import styles from "./NotifyReviewButton.module.css";

export function NotifyReviewButton(): JSX.Element {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const handleClick = useCallback(async () => {
    setLoading(true);
    setMessage(null);
    const result = await notifyReviewVerifiers();
    setLoading(false);
    if (result.error) {
      setMessage(result.error);
      return;
    }
    const n = result.notified ?? 0;
    setMessage(n === 0 ? "No assigned verifiers to notify." : `Sent ${n} reminder email${n === 1 ? "" : "s"}.`);
  }, []);

  return (
    <div className={styles.wrap}>
      <button type="button" className={styles.btn} onClick={handleClick} disabled={loading}>
        {loading ? <Loader2 size={13} className={styles.spin} aria-hidden="true" /> : <Send size={13} aria-hidden="true" />}
        Send reminder emails
      </button>
      {message && <span className={styles.message}>{message}</span>}
    </div>
  );
}
