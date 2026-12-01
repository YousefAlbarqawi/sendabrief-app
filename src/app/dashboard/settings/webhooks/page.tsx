import { Suspense } from "react";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { redirect } from "next/navigation";
import { getWorkspace } from "@/app/actions/get-workspace";
import { getWebhooks } from "@/app/actions/get-webhooks";
import { WebhooksClient } from "@/features/webhooks/components/WebhooksClient";

export const metadata: Metadata = { title: "Webhooks" };

async function WebhooksData(): Promise<JSX.Element> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) {
    const workspaceId = await getActiveWorkspaceId(supabase, user.id);
    const ctx = workspaceId ? await getMemberContext(workspaceId, user.id) : null;
    if (ctx && !ctx.canUseApi) redirect("/dashboard/settings");
  }

  const [wsResult, webhooksResult] = await Promise.all([
    getWorkspace(),
    getWebhooks(),
  ]);

  if (wsResult.error || !wsResult.workspace) {
    return (
      <p style={{ fontSize: "0.875rem", color: "var(--muted-foreground)" }}>
        {wsResult.error ?? "Could not load workspace."}
      </p>
    );
  }

  return (
    <WebhooksClient
      plan={wsResult.workspace.plan}
      initialWebhooks={webhooksResult.webhooks ?? []}
    />
  );
}

export default function WebhooksPage(): JSX.Element {
  return (
    <Suspense
      fallback={
        <p style={{ fontSize: "0.875rem", color: "var(--muted-foreground)" }}>
          Loading webhooks…
        </p>
      }
    >
      <WebhooksData />
    </Suspense>
  );
}
