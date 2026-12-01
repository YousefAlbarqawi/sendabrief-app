import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function SopNotFound(): JSX.Element {
  return (
    <div
      style={{
        maxWidth: "70rem",
        margin: "0 auto",
        padding: "4rem 1.5rem",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        textAlign: "center",
        gap: "1rem",
      }}
    >
      <div
        style={{
          width: "3rem",
          height: "3rem",
          borderRadius: "9999px",
          background: "var(--muted)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "var(--muted-foreground)",
        }}
        aria-hidden="true"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="11" cy="11" r="8" />
          <path d="M21 21l-4.35-4.35" />
          <line x1="11" y1="8" x2="11" y2="11" />
          <line x1="11" y1="14" x2="11.01" y2="14" />
        </svg>
      </div>
      <p style={{ fontSize: "1.0625rem", fontWeight: 700, color: "var(--foreground)", margin: 0 }}>
        SOP not found
      </p>
      <p style={{ fontSize: "0.9rem", color: "var(--muted-foreground)", margin: 0, maxWidth: "24rem" }}>
        This SOP doesn&apos;t exist or you don&apos;t have permission to view it.
      </p>
      <Button asChild variant="outline">
        <Link href="/dashboard/sops">Back to library</Link>
      </Button>
    </div>
  );
}
