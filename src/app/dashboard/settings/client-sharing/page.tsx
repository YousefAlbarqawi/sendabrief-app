import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getWorkspace } from "@/app/actions/get-workspace";
import { getClientTokens } from "@/app/actions/get-client-tokens";
import { getSops } from "@/app/actions/get-sops";
import { getWorkspaceSopLinks } from "@/app/actions/get-workspace-sop-links";
import { ClientSharingClient } from "@/features/client-sharing/components/ClientSharingClient";

export const metadata: Metadata = { title: "Client Sharing" };

async function ClientSharingData(): Promise<JSX.Element> {
  const [wsResult, tokensResult, sopsResult, linksResult, supabase] = await Promise.all([
    getWorkspace(),
    getClientTokens(),
    getSops(),
    getWorkspaceSopLinks(),
    createClient(),
  ]);

  if (wsResult.error || !wsResult.workspace) {
    return (
      <p style={{ fontSize: "0.875rem", color: "var(--muted-foreground)" }}>
        {wsResult.error ?? "Could not load workspace."}
      </p>
    );
  }

  const { workspace } = wsResult;
  const { data: { user } } = await supabase.auth.getUser();
  let isOwner = !!user && workspace.owner_id === user.id;
  if (user) {
    const workspaceId = await getActiveWorkspaceId(supabase, user.id);
    const ctx = workspaceId ? await getMemberContext(workspaceId, user.id) : null;
    if (ctx && !ctx.canShareWithClients) redirect("/dashboard/settings");
    if (ctx?.isOwnerOrAdmin) isOwner = true;
  }

  const sopOptions = (sopsResult.sops ?? []).map((s) => ({ id: s.id, title: s.title }));

  return (
    <ClientSharingClient
      plan={workspace.plan}
      initialTokens={tokensResult.tokens ?? []}
      isOwner={isOwner}
      sopOptions={sopOptions}
      sopLinks={linksResult.links ?? {}}
    />
  );
}

export default function ClientSharingPage(): JSX.Element {
  return (
    <Suspense
      fallback={
        <p style={{ fontSize: "0.875rem", color: "var(--muted-foreground)" }}>
          Loading client sharing…
        </p>
      }
    >
      <ClientSharingData />
    </Suspense>
  );
}
