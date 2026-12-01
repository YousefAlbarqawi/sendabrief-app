import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getWorkspace } from "@/app/actions/get-workspace";
import { getApiKeys } from "@/app/actions/get-api-keys";
import { ApiKeysClient } from "@/features/api-keys/components/ApiKeysClient";

export const metadata: Metadata = { title: "API Keys" };

async function ApiKeysData(): Promise<JSX.Element> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) {
    const workspaceId = await getActiveWorkspaceId(supabase, user.id);
    const ctx = workspaceId ? await getMemberContext(workspaceId, user.id) : null;
    if (ctx && !ctx.canUseApi) redirect("/dashboard/settings");
  }

  const [wsResult, keysResult] = await Promise.all([
    getWorkspace(),
    getApiKeys(),
  ]);

  if (wsResult.error || !wsResult.workspace) {
    return (
      <p style={{ fontSize: "0.875rem", color: "var(--muted-foreground)" }}>
        {wsResult.error ?? "Could not load workspace."}
      </p>
    );
  }

  return (
    <div>
      <div style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "1rem",
        background: "var(--muted)",
        border: "1px solid var(--border)",
        borderRadius: "var(--radius)",
        padding: "0.75rem 1rem",
        marginBottom: "1.5rem",
        fontSize: "0.875rem",
        color: "var(--muted-foreground)",
        flexWrap: "wrap",
      }}>
        <span>Learn how to authenticate and use the REST API.</span>
        <Link
          href="/docs"
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "0.3125rem",
            fontWeight: 500,
            color: "var(--foreground)",
            textDecoration: "none",
            whiteSpace: "nowrap",
          }}
        >
          View API docs
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>
          </svg>
        </Link>
      </div>
      <ApiKeysClient
        plan={wsResult.workspace.plan}
        initialKeys={keysResult.keys ?? []}
      />
    </div>
  );
}

export default function ApiKeysPage(): JSX.Element {
  return (
    <Suspense
      fallback={
        <p style={{ fontSize: "0.875rem", color: "var(--muted-foreground)" }}>
          Loading API keys…
        </p>
      }
    >
      <ApiKeysData />
    </Suspense>
  );
}
