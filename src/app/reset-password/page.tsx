import { AuthShell } from "@/components/AuthShell";
import ResetPasswordForm from "@/features/auth/components/ResetPasswordForm";

export const metadata = {
  title: "Reset password",
  robots: { index: false, follow: false },
};

export default function ResetPasswordPage() {
  return (
    <AuthShell
      title="Forgot your password?"
      description="Enter your email and we'll send you a reset link."
    >
      <ResetPasswordForm />
    </AuthShell>
  );
}
