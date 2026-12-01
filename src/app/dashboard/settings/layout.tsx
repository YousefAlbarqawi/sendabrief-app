import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getWorkspace } from "@/app/actions/get-workspace";
import { SettingsNav } from "@/features/settings/components/SettingsNav";
import styles from "./settings-layout.module.css";

export default async function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}): Promise<JSX.Element> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const workspaceId = user ? await getActiveWorkspaceId(supabase, user.id) : null;
  const ctx = user && workspaceId ? await getMemberContext(workspaceId, user.id) : null;
  const { workspace } = await getWorkspace();

  return (
    <div className={styles.container}>
      <div className={styles.heading}>
        <h1 className={styles.title}>Settings</h1>
        <p className={styles.subtitle}>Manage your account and workspace.</p>
      </div>
      <SettingsNav
        isOwnerOrAdmin={!ctx || ctx.isOwnerOrAdmin}
        canUseApi={!ctx || ctx.canUseApi}
        canShareWithClients={!ctx || ctx.canShareWithClients}
        plan={workspace?.plan ?? "free"}
      />
      <div className={styles.content}>{children}</div>
    </div>
  );
}
