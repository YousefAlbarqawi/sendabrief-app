import type { Metadata } from "next";
import { getWorkspaceByClientToken } from "@/app/actions/get-workspace-by-client-token";
import { ClientPortalClient } from "./ClientPortalClient";
import styles from "./client-portal.module.css";

interface ClientPortalPageProps {
  params: Promise<{ token: string }>;
}

export async function generateMetadata({ params }: ClientPortalPageProps): Promise<Metadata> {
  const { token } = await params;
  const result = await getWorkspaceByClientToken(token);
  const name = result.data?.brandName ?? result.data?.workspaceName ?? "Workspace";
  return {
    title: `${name} - SOP Library | Sendabrief`,
    robots: { index: false, follow: false },
  };
}

export default async function ClientPortalPage({ params }: ClientPortalPageProps): Promise<JSX.Element> {
  const { token } = await params;
  const result = await getWorkspaceByClientToken(token);

  if (result.error || !result.data) {
    return (
      <div className={styles.page} style={{ alignItems: "center", justifyContent: "center" }}>
        <div style={{
          maxWidth: "26rem",
          width: "100%",
          margin: "auto",
          background: "var(--card)",
          border: "1px solid var(--border)",
          borderRadius: "calc(var(--radius) + 4px)",
          padding: "2.5rem 2rem",
          textAlign: "center",
          display: "flex",
          flexDirection: "column",
          gap: "1rem",
          alignItems: "center",
        }}>
          <svg width="40" height="40" viewBox="0 0 40 40" fill="none" aria-hidden="true">
            <circle cx="20" cy="20" r="19" stroke="var(--border)" strokeWidth="2"/>
            <path d="M20 12v10M20 26v2" stroke="var(--muted-foreground)" strokeWidth="2" strokeLinecap="round"/>
          </svg>
          <h1 style={{ fontSize: "1.125rem", fontWeight: 700, color: "var(--foreground)", letterSpacing: "-0.02em" }}>
            Link not found
          </h1>
          <p style={{ fontSize: "0.875rem", color: "var(--muted-foreground)", lineHeight: 1.6 }}>
            {result.error ?? "This client link is invalid or has been revoked. Please ask the workspace owner for a new link."}
          </p>
          <a
            href="/"
            style={{
              display: "inline-flex",
              alignItems: "center",
              height: "2.25rem",
              padding: "0 1.25rem",
              background: "var(--muted)",
              border: "1px solid var(--border)",
              borderRadius: "calc(var(--radius) - 2px)",
              fontSize: "0.875rem",
              fontWeight: 500,
              color: "var(--foreground)",
              textDecoration: "none",
            }}
          >
            Go to homepage
          </a>
        </div>
      </div>
    );
  }

  return <ClientPortalClient data={result.data} />;
}
