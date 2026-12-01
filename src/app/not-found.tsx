import Link from "next/link";
import type { Metadata } from "next";
import { PublicNav } from "@/components/PublicNav";
import { PublicFooter } from "@/components/PublicFooter";
import { PageBackground } from "@/components/PageBackground";

export const metadata: Metadata = {
  title: "Page Not Found",
  description: "The page you were looking for does not exist.",
  robots: { index: false, follow: false },
};

export default function NotFound(): JSX.Element {
  return (
    <>
      <PageBackground />
      <PublicNav />

      <main
        style={{
          minHeight: "80vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
          padding: "80px 24px",
          gap: "20px",
        }}
      >
        {/* Large ghost 404 */}
        <div
          aria-hidden="true"
          style={{
            fontSize: "clamp(6rem, 20vw, 12rem)",
            fontWeight: 900,
            letterSpacing: "-0.05em",
            lineHeight: 1,
            background:
              "linear-gradient(135deg, hsl(222, 47%, 11%) 0%, hsl(222, 47%, 40%) 100%)",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
            backgroundClip: "text",
            opacity: 0.08,
            userSelect: "none",
            position: "absolute",
            pointerEvents: "none",
          }}
        >
          404
        </div>

        {/* Badge */}
        <span
          style={{
            display: "inline-block",
            fontSize: "12px",
            fontWeight: 600,
            letterSpacing: "0.12em",
            textTransform: "uppercase",
            color: "hsl(222, 47%, 50%)",
            background: "hsl(222, 47%, 50%, 0.08)",
            border: "1px solid hsl(222, 47%, 50%, 0.18)",
            borderRadius: "999px",
            padding: "4px 14px",
          }}
        >
          404 - Page not found
        </span>

        {/* Heading */}
        <h1
          style={{
            fontSize: "clamp(2rem, 5vw, 3rem)",
            fontWeight: 800,
            letterSpacing: "-0.03em",
            lineHeight: 1.1,
            color: "var(--foreground)",
            maxWidth: "560px",
            margin: 0,
          }}
        >
          We lost that page
        </h1>

        {/* Body */}
        <p
          style={{
            fontSize: "1.0625rem",
            color: "var(--muted-foreground)",
            maxWidth: "440px",
            lineHeight: 1.7,
            margin: 0,
          }}
        >
          The page you&apos;re looking for doesn&apos;t exist or has been moved.
          Double-check the URL or head back home.
        </p>

        {/* Actions */}
        <div
          style={{
            display: "flex",
            gap: "12px",
            flexWrap: "wrap",
            justifyContent: "center",
            marginTop: "8px",
          }}
        >
          <Link
            href="/"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              background: "var(--primary)",
              color: "var(--primary-foreground)",
              fontWeight: 600,
              fontSize: "14px",
              padding: "11px 22px",
              borderRadius: "var(--radius)",
              textDecoration: "none",
              letterSpacing: "-0.01em",
              transition: "opacity 0.15s",
            }}
          >
            ← Back to home
          </Link>

          <Link
            href="/dashboard"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              background: "transparent",
              color: "var(--foreground)",
              fontWeight: 600,
              fontSize: "14px",
              padding: "11px 22px",
              borderRadius: "var(--radius)",
              border: "1px solid var(--border)",
              textDecoration: "none",
              letterSpacing: "-0.01em",
              transition: "border-color 0.15s",
            }}
          >
            Go to dashboard
          </Link>
        </div>
      </main>

      <PublicFooter />
    </>
  );
}
