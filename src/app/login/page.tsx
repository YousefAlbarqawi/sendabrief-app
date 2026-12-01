import { AuthShell } from "@/components/AuthShell";
import LoginForm from "@/features/auth/components/LoginForm";
import { ExtensionConnectPrompt } from "@/features/auth/components/ExtensionConnectPrompt";
import ExcludedRoutePageview from "@/components/ExcludedRoutePageview";

export const metadata = { title: "Sign in", robots: { index: false, follow: true } };

interface LoginPageProps {
  searchParams: Promise<{ email?: string; redirect?: string; ext?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { email, redirect, ext } = await searchParams;
  return (
    <AuthShell
      title="Welcome back"
      description="Sign in to your Sendabrief account."
    >
      {/* Paired with the one on /signup: a visitor who reaches an auth page and
          leaves is otherwise invisible, and "went to log in instead" is a
          different story from "abandoned signup". */}
      <ExcludedRoutePageview pathname="/login" />
      <LoginForm defaultEmail={email} redirectTo={redirect} />
      <ExtensionConnectPrompt show={ext === "1"} />
    </AuthShell>
  );
}
