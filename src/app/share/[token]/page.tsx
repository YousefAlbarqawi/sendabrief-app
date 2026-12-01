import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { getSopByShareToken } from "@/app/actions/get-sop-by-share-token";
import SharePageContent from "./SharePageContent";
import styles from "./share.module.css";
import { TrackedCtaLink } from "@/components/TrackedCtaLink";

interface Props {
  params: { token: string };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const result = await getSopByShareToken(params.token);
  if (!result.sop) {
    return { title: "Shared SOP", robots: { index: false, follow: false } };
  }
  const { sop } = result;
  const stepCount = sop.steps.length;
  const description = sop.trigger
    ? `Trigger: ${sop.trigger} · ${stepCount} ${stepCount === 1 ? "step" : "steps"}`
    : `${stepCount} ${stepCount === 1 ? "step" : "steps"}${sop.roles.length > 0 ? ` · ${sop.roles.join(", ")}` : ""}`;

  return {
    title: sop.title,
    description,
    robots: { index: false, follow: false },
    openGraph: {
      title: sop.title,
      description,
      type: "article",
      siteName: "Sendabrief",
    },
    twitter: {
      card: "summary",
      title: sop.title,
      description,
    },
  };
}

const INPUT_TYPE_LABELS: Record<string, string> = {
  transcript: "Transcript",
  audio: "Audio",
  chat: "Chat",
  mixed: "Mixed",
  manual: "Manual",
  document: "Document",
  screen_recording: "Screen recording",
  meeting: "Meeting",
};

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default async function SharePage({ params }: Props): Promise<JSX.Element> {
  const result = await getSopByShareToken(params.token);

  if (result.error || !result.sop) {
    notFound();
  }

  const { sop } = result;
  const typeLabel = INPUT_TYPE_LABELS[sop.input_type] ?? sop.input_type;

  return (
    <div className={styles.root}>
      {/* Minimal nav bar */}
      <header className={styles.navbar}>
        <Link href="/" className={styles.brand}>
          <Image
            src="/logo.png"
            alt=""
            width={64}
            height={50}
            style={{ objectFit: "contain" }}
            aria-hidden="true"
          />
          <span className={styles.brandName}>Sendabrief</span>
        </Link>
        <div className={styles.navRight}>
          <TrackedCtaLink href="/try" location="shared-sop-body" className={styles.ctaLink}>
            Create your own SOPs
          </TrackedCtaLink>
        </div>
      </header>

      <main className={styles.main}>
        {/* SOP meta strip */}
        <div className={styles.header}>
          <div className={styles.metaRow}>
            <span className={styles.badge}>{typeLabel}</span>
            <span className={styles.metaDot} aria-hidden="true" />
            <span className={styles.metaText}>{sop.steps.length} {sop.steps.length === 1 ? "step" : "steps"}</span>
            {sop.roles.length > 0 && (
              <>
                <span className={styles.metaDot} aria-hidden="true" />
                <span className={styles.metaText}>{sop.roles.length} {sop.roles.length === 1 ? "role" : "roles"}</span>
              </>
            )}
            <span className={styles.metaDot} aria-hidden="true" />
            <span className={styles.metaText}>Updated {formatDate(sop.updated_at)}</span>
          </div>
        </div>

        {/* Full SOP content - same component and stylesheet as the dashboard
            SOP detail page, so a shared link looks exactly like the original.
            Owns the language-switcher state, so it must be a client component. */}
        <SharePageContent sop={sop} />

        {/* Branded footer callout */}
        <div id="share-footer-callout" className={styles.footerCallout}>
          <div className={styles.footerCalloutLeft}>
            <p className={styles.footerCalloutHeadline}>Create your own SOP for free now</p>
            <p className={styles.footerText}>
              Write it manually, upload a document, describe it, paste a meeting transcript, or record your screen.{" "}
              <Link href="/" className={styles.footerLink}>Sendabrief</Link> generates a structured SOP in seconds.
            </p>
          </div>
          <TrackedCtaLink href="/try" location="shared-sop-footer" className={styles.footerCta}>
            Create your own SOP
          </TrackedCtaLink>
        </div>
      </main>
    </div>
  );
}
