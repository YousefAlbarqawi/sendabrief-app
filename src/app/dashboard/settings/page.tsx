import { Suspense } from "react";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getWorkspace } from "@/app/actions/get-workspace";
import { SettingsClient } from "@/features/settings/components/SettingsClient";

export const metadata: Metadata = { title: "Settings" };

async function SettingsData(): Promise<JSX.Element> {
  const [workspaceResult, supabase] = await Promise.all([
    getWorkspace(),
    createClient(),
  ]);

  if (workspaceResult.error || !workspaceResult.workspace) {
    return (
      <p style={{ fontSize: "0.875rem", color: "var(--muted-foreground)" }}>
        {workspaceResult.error ?? "Could not load settings."}
      </p>
    );
  }

  const { workspace } = workspaceResult;
  const { data: { user } } = await supabase.auth.getUser();

  let isOwnerOrAdmin = !!user && workspace.owner_id === user.id;
  if (user && !isOwnerOrAdmin) {
    const workspaceId = await getActiveWorkspaceId(supabase, user.id);
    const ctx = workspaceId ? await getMemberContext(workspaceId, user.id) : null;
    isOwnerOrAdmin = !!ctx?.isOwnerOrAdmin;
  }
  const userEmail = user?.email ?? "";
  const userName = (user?.user_metadata?.full_name as string | undefined)?.trim() || null;

  return (
    <SettingsClient
      userEmail={userEmail}
      userName={userName}
      isOwner={isOwnerOrAdmin}
      plan={workspace.plan}
      workspaceName={workspace.name}
      brandLogoUrl={workspace.brand_logo_url ?? null}
      brandColor={workspace.brand_color ?? null}
      brandName={workspace.brand_name ?? null}
    />
  );
}

export default function SettingsPage(): JSX.Element {
  return (
    <Suspense
      fallback={
        <p style={{ fontSize: "0.875rem", color: "var(--muted-foreground)" }}>
          Loading settings…
        </p>
      }
    >
      <SettingsData />
    </Suspense>
  );
}
