"use client";

import { useState, useTransition, useCallback } from "react";
import Link from "next/link";
import { signIn } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import GoogleButton from "./GoogleButton";
import PasswordInput from "./PasswordInput";
import styles from "./auth-form.module.css";

interface LoginFormProps {
  defaultEmail?: string;
  redirectTo?: string;
}

export default function LoginForm({ defaultEmail, redirectTo }: LoginFormProps): JSX.Element {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = useCallback((e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await signIn(undefined, formData);
      if (result?.error) setError(result.error);
    });
  }, []);

  return (
    <form onSubmit={handleSubmit} className={styles.form}>
      {error && <p className={styles.error} role="alert">{error}</p>}

      <GoogleButton redirectTo={redirectTo} label="Continue with Google" />

      <div className={styles.divider}>or</div>

      {redirectTo && <input type="hidden" name="redirectTo" value={redirectTo} />}

      <div className={styles.field}>
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required placeholder="you@example.com" defaultValue={defaultEmail} />
      </div>

      <div className={styles.field}>
        <div className={styles.fieldRow}>
          <Label htmlFor="password">Password</Label>
          <Link href="/reset-password" className={styles.linkSmall}>Forgot password?</Link>
        </div>
        <PasswordInput id="password" name="password" autoComplete="current-password" required placeholder="Your password" />
      </div>

      <Button type="submit" className={styles.fullWidth} disabled={isPending}>
        {isPending ? "Signing in…" : "Sign in"}
      </Button>

      <p className={styles.footer}>
        Don&apos;t have an account?{" "}
        <Link
          href={redirectTo ? `/signup?redirect=${encodeURIComponent(redirectTo)}` : "/signup"}
          className={styles.link}
        >
          Sign up
        </Link>
      </p>
    </form>
  );
}
