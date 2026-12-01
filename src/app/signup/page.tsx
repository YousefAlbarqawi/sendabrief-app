import { AuthShell } from "@/components/AuthShell";
import SignupForm from "@/features/auth/components/SignupForm";
import ExcludedRoutePageview from "@/components/ExcludedRoutePageview";

export const metadata = { title: "Create account", robots: { index: false, follow: true } };

interface SignupPageProps {
  searchParams: Promise<{ email?: string; redirect?: string }>;
}

/**
 * The header changes with why they are here.
 *
 * Every route into signup carries an intent, and the generic "Get started for
 * free" threw all of it away at the exact moment it was most persuasive.
 * Someone who has just edited a real SOP on /try is one click from losing it,
 * and saying so converts better than a feature-neutral welcome. An invitee is
 * not evaluating the product at all, they are joining a colleague, so the
 * pricing reassurance is irrelevant noise to them.
 */
function header(redirect: string | undefined): { title: string; description: string } {
  if (redirect?.startsWith("/claim")) {
    return {
      title: "Save your SOP",
      description: "Create a free account and your draft, edits and all, lands in your library. No card.",
    };
  }
  if (redirect?.startsWith("/invite/")) {
    return {
      title: "Accept your invitation",
      description: "Create your account to join the workspace you were invited to.",
    };
  }
  return {
    title: "Create your account",
    description: "Five free SOPs with review reminders, no credit card, about thirty seconds.",
  };
}

export default async function SignupPage({ searchParams }: SignupPageProps) {
  const { email, redirect } = await searchParams;
  const { title, description } = header(redirect);

  return (
    <AuthShell title={title} description={description}>
      {/* Replay stays off here (credentials on screen); this only restores the
          pageview. See src/app/api/track/excluded-pageview/route.ts. */}
      <ExcludedRoutePageview pathname="/signup" />
      <SignupForm defaultEmail={email} redirectTo={redirect} />
    </AuthShell>
  );
}
