"use client";

import { useState, useTransition, useCallback } from "react";
import Link from "next/link";
import { resetPassword } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import styles from "./auth-form.module.css";

export default function ResetPasswordForm(): JSX.Element {
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = useCallback((e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await resetPassword(undefined, formData);
      if (result?.error) setError(result.error);
      if (result?.message) setMessage(result.message);
    });
  }, []);

  if (message) {
    return (
      <div className={styles.form}>
        <div className={styles.successBox}>{message}</div>
        <p className={styles.footer}>
          <Link href="/login" className={styles.link}>Back to sign in</Link>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className={styles.form}>
      {error && <p className={styles.error}>{error}</p>}

      <div className={styles.field}>
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required placeholder="you@example.com" />
      </div>

      <Button type="submit" className={styles.fullWidth} disabled={isPending}>
        {isPending ? "Sending link…" : "Send reset link"}
      </Button>

      <p className={styles.footer}>
        <Link href="/login" className={styles.link}>Back to sign in</Link>
      </p>
    </form>
  );
}
