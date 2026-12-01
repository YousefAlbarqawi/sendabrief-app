"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { sendEmail } from "@/lib/resend";
import { welcomeEmail } from "@/emails/welcome";

export async function signInWithGoogle(redirectTo?: string): Promise<void> {
  const supabase = await createClient();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.sendabrief.com";
  const callbackUrl = redirectTo
    ? `${siteUrl}/auth/callback?next=${encodeURIComponent(redirectTo)}`
    : `${siteUrl}/auth/callback`;


  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: callbackUrl },
  });

  if (error || !data.url) {
    redirect(`/login?error=oauth_failed`);
  }

  redirect(data.url);
}

export type AuthState = {
  error?: string;
  message?: string;
  /**
   * Coarse category behind `error`, for two purposes: the form decides whether
   * to offer a recovery link (a duplicate email needs a "sign in" link, a weak
   * password does not), and it is the only thing safe to send to analytics.
   * Never the raw provider string, which can echo the submitted address back.
   */
  reason?: AuthErrorReason;
  /** Set when the account exists but is parked behind email confirmation. */
  pendingEmail?: string;
};

export type AuthErrorReason =
  | "email_exists"
  | "invalid_email"
  | "weak_password"
  | "password_mismatch"
  | "rate_limited"
  | "invalid_credentials"
  | "unknown";

/**
 * Turns a provider error into copy a person can act on.
 *
 * Supabase surfaces implementation detail ("Unable to validate email address:
 * invalid format", "AuthApiError: ..."), which reads as a system failure rather
 * than something the visitor can fix. At the point of maximum abandonment risk
 * that phrasing costs completions, so every message the form can reach is
 * rewritten here and anything unrecognised falls back to a neutral line rather
 * than leaking internals.
 */
function mapAuthError(message: string): { error: string; reason: AuthErrorReason } {
  const m = message.toLowerCase();

  if (m.includes("already registered") || m.includes("already been registered")) {
    return {
      error: "An account with this email already exists.",
      reason: "email_exists",
    };
  }
  if (m.includes("invalid login credentials")) {
    return {
      error: "That email and password do not match an account.",
      reason: "invalid_credentials",
    };
  }
  if (m.includes("validate email") || m.includes("invalid email") || m.includes("invalid format")) {
    return { error: "That email address does not look right.", reason: "invalid_email" };
  }
  if (m.includes("password") && (m.includes("least") || m.includes("weak") || m.includes("short"))) {
    return {
      error: "Please choose a password of at least 8 characters.",
      reason: "weak_password",
    };
  }
  if (m.includes("rate limit") || m.includes("too many") || m.includes("security purposes")) {
    return {
      error: "Too many attempts. Please wait a minute and try again.",
      reason: "rate_limited",
    };
  }
  return {
    error: "Something went wrong creating your account. Please try again.",
    reason: "unknown",
  };
}

export async function signUp(
  _prevState: AuthState | undefined,
  formData: FormData
): Promise<AuthState> {
  const email = formData.get("email") as string;
  const password = formData.get("password") as string;
  const confirmPassword = formData.get("confirmPassword") as string | null;
  const redirectTo = formData.get("redirectTo") as string | null;

  // Re-checked here, not just in the form. A Server Action is a POST endpoint
  // that anything can call with its own FormData, so client-side validation is
  // a convenience for the person typing, never the rule. Skipped entirely when
  // the field is absent, so any other caller of this action (and every account
  // created before the field existed) is unaffected rather than newly broken.
  if (confirmPassword !== null && password !== confirmPassword) {
    return { error: "Those passwords do not match.", reason: "password_mismatch" };
  }
  const workspaceName = (formData.get("workspaceName") as string | null)?.trim() || undefined;
  // Stored as `full_name` rather than a new key, because that is the field
  // Google's OAuth profile already populates. One key means the rest of the app
  // reads a single source whether the account arrived via email or Google, and
  // every account that predates this field simply has it unset.
  // Normalised the same way updateProfileName does. Both write the same field,
  // so a name typed at signup and the same name typed in settings must land
  // identically, otherwise "Jamie  Smith" persists from one path and not the
  // other and the plain-text contexts (emails) render the difference.
  const fullName =
    (formData.get("fullName") as string | null)?.trim().replace(/\s+/g, " ").slice(0, 80) || undefined;

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  // A signup with no redirect of its own lands in onboarding rather than on
  // the dashboard. An explicit redirect always wins: an invitee goes to their
  // invitation, and a /try visitor goes to /claim, which routes onward to
  // onboarding itself once the parked draft is safe.
  const postSignup = redirectTo ?? "/dashboard/welcome";

  // The emailed link is a separate destination from the in-page one. Clicking
  // it opens a second tab, and sending that tab into onboarding leaves two
  // tabs both claiming to be the real one. `/auth/confirmed` closes itself and
  // lets the signup tab continue, falling back to taking over when the browser
  // refuses to close it. An explicit redirect skips all of that, because an
  // invitation or a parked draft has somewhere specific to be.
  const emailedNext = redirectTo ?? "/auth/confirmed";
  const callbackUrl = `${siteUrl}/auth/callback?next=${encodeURIComponent(emailedNext)}`;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: callbackUrl,
      data: {
        ...(workspaceName ? { workspace_name: workspaceName } : {}),
        ...(fullName ? { full_name: fullName } : {}),
      },
    },
  });

  if (error) {
    return mapAuthError(error.message);
  }

  // Supabase silently "succeeds" for duplicate emails when email confirmation
  // is enabled (to prevent email enumeration). Detect this by checking the
  // identities array, it is empty when the email is already registered.
  if (data.user && data.user.identities && data.user.identities.length === 0) {
    return {
      error: "An account with this email already exists.",
      reason: "email_exists",
    };
  }

  // If email confirmation is disabled, the user is logged in immediately.
  // Send the welcome email here since /auth/callback is never hit in this flow.
  if (data.session) {
    if (data.user?.email) {
      sendEmail({
        to: data.user.email,
        subject: "Welcome to Sendabrief",
        html: welcomeEmail({
          email: data.user.email,
          name: data.user.user_metadata?.full_name as string | undefined,
        }),
      }).catch((err) => console.error("[signUp] Welcome email error:", err));
    }
    redirect(postSignup);
  }

  // Confirmation required. Hand the address back so the form can show it: the
  // single most common reason this step dies is a typo the person cannot see,
  // and "we sent it to <address>" makes that self-correctable.
  return { message: "confirm_email", pendingEmail: email };
}

/**
 * Re-sends the confirmation email for an address that just signed up.
 *
 * The old success screen was terminal: if the mail did not arrive, the only
 * route forward was to guess. Supabase rate-limits this endpoint itself, so no
 * extra throttle is added here beyond mapping the resulting error to copy that
 * tells the person to wait rather than reading as a failure.
 */
export async function resendConfirmation(email: string): Promise<AuthState> {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  const supabase = await createClient();

  const { error } = await supabase.auth.resend({
    type: "signup",
    // Same destination as the original mail. A resent link that behaved
    // differently from the first one would be a confusing thing to debug.
    email,
    options: {
      emailRedirectTo: `${siteUrl}/auth/callback?next=${encodeURIComponent("/auth/confirmed")}`,
    },
  });

  if (error) {
    return mapAuthError(error.message);
  }

  return { message: "sent" };
}

export async function signIn(
  _prevState: AuthState | undefined,
  formData: FormData
): Promise<AuthState> {
  const email = formData.get("email") as string;
  const password = formData.get("password") as string;
  const redirectTo = (formData.get("redirectTo") as string | null) || "/dashboard";

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return mapAuthError(error.message);
  }

  redirect(redirectTo);
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function resetPassword(
  _prevState: AuthState | undefined,
  formData: FormData
): Promise<AuthState> {
  const email = formData.get("email") as string;

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL ?? ""}/auth/callback?next=/update-password`,
  });

  if (error) {
    return { error: error.message };
  }

  return {
    message: "Check your email for a password reset link.",
  };
}

export async function updatePassword(
  _prevState: AuthState | undefined,
  formData: FormData
): Promise<AuthState> {
  const password = formData.get("password") as string;
  const confirm = formData.get("confirm") as string;

  if (password !== confirm) {
    return { error: "Passwords do not match." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });

  if (error) {
    return { error: error.message };
  }

  redirect("/dashboard");
}
