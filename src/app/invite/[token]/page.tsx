import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { lookupInvite } from "@/app/actions/accept-invite";
import { InviteAcceptClient } from "./InviteAcceptClient";
import styles from "./invite.module.css";

export const metadata: Metadata = {
  title: "Accept invitation",
  robots: { index: false, follow: false },
};

interface InvitePageProps {
  params: Promise<{ token: string }>;
}

export default async function InvitePage({ params }: InvitePageProps): Promise<JSX.Element> {
  const { token } = await params;

  const [inviteResult, supabase] = await Promise.all([
    lookupInvite(token),
    createClient(),
  ]);

  const { data: { user } } = await supabase.auth.getUser();

  if (inviteResult.error || !inviteResult.invite) {
    return (
      <div className={styles.page}>
        <div className={styles.card}>
          <h1 className={styles.title}>Invitation not found</h1>
          <p className={styles.body}>
            {inviteResult.error ?? "This invitation link is invalid or has expired."}
          </p>
          <a href="/" className={styles.btnSecondary}>Go to homepage</a>
        </div>
      </div>
    );
  }

  // If the logged-in user matches the invite email, check whether they have
  // an existing workspace with SOPs - we need to warn them it will be deleted.
  let existingWorkspaceSopCount = 0;
  const emailMatches = user?.email?.toLowerCase() === inviteResult.invite.email.toLowerCase();
  if (user && emailMatches && !inviteResult.invite.alreadyAccepted) {
    const admin = createAdminClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );
    const { data: ownedWorkspace } = await admin
      .from("workspaces")
      .select("id")
      .eq("owner_id", user.id)
      .neq("id", inviteResult.invite.workspaceId)
      .maybeSingle();

    if (ownedWorkspace) {
      const { count } = await admin
        .from("sops")
        .select("id", { count: "exact", head: true })
        .eq("workspace_id", ownedWorkspace.id);
      existingWorkspaceSopCount = count ?? 0;
    }
  }

  return (
    <div className={styles.page}>
      <InviteAcceptClient
        token={token}
        invite={inviteResult.invite}
        isLoggedIn={!!user}
        currentUserEmail={user?.email}
        existingWorkspaceSopCount={existingWorkspaceSopCount}
      />
    </div>
  );
}
