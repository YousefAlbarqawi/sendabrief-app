"use client";

import { useState, useTransition, useCallback, useEffect, useRef } from "react";
import Link from "next/link";
import { signUp } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  signupContext,
  trackSignupViewed,
  trackSignupStarted,
  trackSignupSubmitted,
  trackSignupFailed,
  trackSignupEmailPending,
} from "@/lib/analytics";
import { suggestEmailCorrection } from "../helpers/email-suggestion";
import ConfirmEmailNotice from "./ConfirmEmailNotice";
import GoogleButton from "./GoogleButton";
import PasswordInput from "./PasswordInput";
import styles from "./auth-form.module.css";

/**
 * Account creation.
 *
 * Three fields: name, email, password.
 *
 * Name earns its place where workspace name did not, and the distinction is
 * worth stating because they look like the same kind of question. Workspace
 * name was derivable (the database falls back to the email prefix) and private
 * (only the owner ever saw it). A person's name is neither: it is shown to
 * colleagues on the team page, on task assignments, and in approvals, and
 * nothing can infer it from an address. `j.smith@acme.com` is not a name, it is
 * a login.
 *
 * It goes first because it is the easiest question on the form. Opening with
 * the lowest-effort field is a deliberate ordering: momentum is built before
 * the password, which is where hesitation actually lives.
 */

interface SignupFormProps {
  defaultEmail?: string;
  redirectTo?: string;
}

export default function SignupForm({ defaultEmail, redirectTo }: SignupFormProps): JSX.Element {
  const [error, setError] = useState<string | null>(null);
  const [errorReason, setErrorReason] = useState<string | null>(null);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [email, setEmail] = useState(defaultEmail ?? "");
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const [passwordLength, setPasswordLength] = useState(0);
  const [isPending, startTransition] = useTransition();

  // Confirm-password state. Both values are held here rather than read off the
  // DOM at submit, so the match can be reported while typing.
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  /** Mismatch stays quiet until they leave the field or a submit is blocked. */
  const [confirmTouched, setConfirmTouched] = useState(false);

  const confirmMatches = confirmPassword.length > 0 && confirmPassword === password;
  const showMismatch = confirmTouched && confirmPassword.length > 0 && !confirmMatches;

  const handleConfirmChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setConfirmPassword(e.target.value);
  }, []);

  const handleConfirmBlur = useCallback(() => setConfirmTouched(true), []);

  const context = signupContext(redirectTo);
  const emailRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  // Guards `signup_started`, which must fire once per visit, not per keystroke.
  const startedRef = useRef(false);

  useEffect(() => {
    trackSignupViewed(context);
  }, [context]);

  const markStarted = useCallback(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    trackSignupStarted(context, "email");
  }, [context]);

  const handleEmailChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setEmail(e.target.value);
    // Only re-check on change once a suggestion is already showing, so it
    // disappears the moment they accept or fix it. Otherwise the check waits
    // for blur: suggesting a domain mid-typing is noise.
    if (suggestion) setSuggestion(suggestEmailCorrection(e.target.value));
  }, [suggestion]);

  const handleEmailBlur = useCallback(() => {
    setSuggestion(suggestEmailCorrection(email));
  }, [email]);

  const acceptSuggestion = useCallback(() => {
    if (!suggestion) return;
    setEmail(suggestion);
    setSuggestion(null);
    emailRef.current?.focus();
  }, [suggestion]);

  const handleSubmit = useCallback((e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setErrorReason(null);

    // Caught here so a mismatch costs nothing: no request, no rate-limit
    // consumption, and no round trip before they can fix a typo.
    if (password !== confirmPassword) {
      setConfirmTouched(true);
      setError("Those passwords do not match.");
      setErrorReason("password_mismatch");
      trackSignupFailed(context, "password_mismatch");
      confirmRef.current?.focus();
      return;
    }

    const formData = new FormData(e.currentTarget);
    trackSignupSubmitted(context, "email");

    startTransition(async () => {
      const result = await signUp(undefined, formData);
      if (result?.error) {
        setError(result.error);
        setErrorReason(result.reason ?? "unknown");
        trackSignupFailed(context, result.reason ?? "unknown");
        // Send focus back to the field they can act on. Without this the error
        // appears above a form whose focus is still on a disabled button.
        emailRef.current?.focus();
        return;
      }
      if (result?.message === "confirm_email" && result.pendingEmail) {
        trackSignupEmailPending(context);
        setPendingEmail(result.pendingEmail);
      }
    });
  }, [context, password, confirmPassword]);

  const handleUseDifferentEmail = useCallback(() => {
    setPendingEmail(null);
    setEmail("");
    setSuggestion(null);
  }, []);

  if (pendingEmail) {
    return (
      <ConfirmEmailNotice email={pendingEmail} onUseDifferentEmail={handleUseDifferentEmail} />
    );
  }

  return (
    <form onSubmit={handleSubmit} className={styles.form}>
      {error && (
        // role="alert" so the failure is announced rather than only drawn.
        <p className={styles.error} role="alert">
          {error}{" "}
          {errorReason === "email_exists" && (
            <Link
              href={redirectTo ? `/login?redirect=${encodeURIComponent(redirectTo)}` : "/login"}
              className={styles.errorLink}
            >
              Sign in instead
            </Link>
          )}
        </p>
      )}

      <GoogleButton
        redirectTo={redirectTo}
        label="Sign up with Google"
        onStart={() => {
          trackSignupStarted(context, "google");
          trackSignupSubmitted(context, "google");
        }}
      />

      <div className={styles.divider}>or</div>

      {redirectTo && <input type="hidden" name="redirectTo" value={redirectTo} />}

      <div className={styles.field}>
        <Label htmlFor="fullName">Full name</Label>
        <Input
          id="fullName"
          name="fullName"
          type="text"
          autoComplete="name"
          required
          maxLength={80}
          placeholder="Jamie Smith"
          onFocus={markStarted}
        />
        {/* States who sees it. A name field with no stated purpose reads as
            data collection; naming the audience makes it feel like setup. */}
        <p className={styles.hint}>This is how teammates will see you.</p>
      </div>

      <div className={styles.field}>
        <Label htmlFor="email">Email</Label>
        <Input
          ref={emailRef}
          id="email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          placeholder="you@example.com"
          value={email}
          onChange={handleEmailChange}
          onFocus={markStarted}
          onBlur={handleEmailBlur}
          aria-invalid={errorReason === "invalid_email" || errorReason === "email_exists"}
        />
        {suggestion && (
          <p className={styles.suggestion}>
            Did you mean{" "}
            <button type="button" className={styles.suggestionButton} onClick={acceptSuggestion}>
              {suggestion}
            </button>
            ?
          </p>
        )}
      </div>

      <div className={styles.field}>
        <Label htmlFor="password">Password</Label>
        <PasswordInput
          id="password"
          name="password"
          autoComplete="new-password"
          required
          placeholder="At least 8 characters"
          minLength={8}
          value={password}
          onFocus={markStarted}
          onChange={(e) => {
            setPassword(e.target.value);
            setPasswordLength(e.target.value.length);
          }}
          aria-describedby="password-hint"
          aria-invalid={errorReason === "weak_password"}
        />
        {/* Resolves as the rule is met, rather than only appearing as a
            complaint after a rejected submit. */}
        <p id="password-hint" className={passwordLength >= 8 ? styles.hintMet : styles.hint}>
          {passwordLength >= 8 ? "Long enough." : "Minimum 8 characters."}
        </p>
      </div>

      <div className={styles.field}>
        <Label htmlFor="confirmPassword">Confirm password</Label>
        <PasswordInput
          ref={confirmRef}
          id="confirmPassword"
          name="confirmPassword"
          autoComplete="new-password"
          required
          placeholder="Type it again"
          minLength={8}
          value={confirmPassword}
          onFocus={markStarted}
          onChange={handleConfirmChange}
          onBlur={handleConfirmBlur}
          aria-describedby="confirm-hint"
          aria-invalid={showMismatch}
        />
        {/* Mismatch is only reported once they have left the field or already
            been told once. Complaining from the second keystroke marks a
            correctly-typed password as wrong for as long as it takes to finish
            typing it, which trains people to ignore the message. */}
        <p
          id="confirm-hint"
          className={confirmMatches ? styles.hintMet : showMismatch ? styles.hintError : styles.hint}
          {...(showMismatch ? { role: "alert" as const } : {})}
        >
          {confirmMatches
            ? "Passwords match."
            : showMismatch
            ? "These do not match yet."
            : "Type your password once more."}
        </p>
      </div>

      <Button type="submit" className={styles.fullWidth} disabled={isPending}>
        {isPending ? "Creating account…" : "Create free account"}
      </Button>

      <p className={styles.legal}>
        By creating an account you agree to our{" "}
        <Link href="/terms" className={styles.legalLink}>Terms</Link> and{" "}
        <Link href="/privacy" className={styles.legalLink}>Privacy Policy</Link>.
      </p>

      <p className={styles.footer}>
        Already have an account?{" "}
        <Link
          href={redirectTo ? `/login?redirect=${encodeURIComponent(redirectTo)}` : "/login"}
          className={styles.link}
        >
          Sign in
        </Link>
      </p>
    </form>
  );
}
