import { AuthShell } from "@/components/AuthShell";
import UpdatePasswordForm from "@/features/auth/components/UpdatePasswordForm";

export const metadata = { title: "Set new password" };

export default function UpdatePasswordPage() {
  return (
    <AuthShell
      title="Set a new password"
      description="Choose a strong password for your account."
    >
      <UpdatePasswordForm />
    </AuthShell>
  );
}
