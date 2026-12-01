/* eslint-disable react/no-unescaped-entities */
import type { Metadata } from "next";
import Link from "next/link";
import { PublicNav } from "@/components/PublicNav";
import { PublicFooter } from "@/components/PublicFooter";
import { PageBackground } from "@/components/PageBackground";
import { JsonLd, buildBreadcrumbSchema } from "@/components/JsonLd";
import styles from "./about.module.css";
import { PageAnalytics } from "@/components/PageAnalytics";

const URL = "https://sendabrief.com/about";

export const metadata: Metadata = {
  // `absolute` skips the root layout's " | Sendabrief" suffix, which would
  // otherwise render "About Sendabrief | Sendabrief".
  title: { absolute: "About Sendabrief" },
  description:
    "Sendabrief turns a screen walkthrough, a description, a document, or a meeting into a structured SOP, then keeps it accurate with review and roles.",
  alternates: { canonical: URL },
  openGraph: {
    title: "About Sendabrief",
    description:
      "Sendabrief turns a screen walkthrough, a spoken description, a document, or a meeting recording into a structured, governed SOP.",
    url: URL,
    type: "website",
    // Next.js replaces the whole `openGraph` object rather than merging it, so
    // `images` has to be restated here or the page ships with no og:image at
    // all. Points at the root card since this page has no bespoke one.
    images: ["/opengraph-image"],
  },
  twitter: {
    title: "About Sendabrief",
    description:
      "Sendabrief turns a screen walkthrough, a spoken description, a document, or a meeting recording into a structured, governed SOP.",
  },
};

export default function AboutPage(): JSX.Element {
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "AboutPage",
          url: URL,
          mainEntity: { "@id": "https://sendabrief.com/#organization" },
        }}
      />
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: "Home", url: "https://sendabrief.com" },
          { name: "About", url: URL },
        ])}
      />
      <PageBackground />
      <PublicNav />

      <PageAnalytics pageType="about" />
      <main>
        <section className={styles.hero}>
          <span className={styles.eyebrow}>About</span>
          <h1 className={styles.title}>The SOP that gets written, approved, and stays true a year later</h1>
          <p className={styles.subtitle}>
            Sendabrief turns a screen walkthrough, a spoken description, a document, or a meeting recording
            into a structured SOP, then keeps it accurate with review, roles, and scheduled re-verification.
          </p>
        </section>

        <section className={styles.section}>
          <p className={styles.intro}>
            Every operations lead we've talked to describes the same problem. The real process lives in the
            head of whoever's been doing it longest, in a Zoom call nobody re-watches, or in a walkthrough
            someone gave out loud and never wrote down. The knowledge exists. The documentation doesn't,
            because writing a real SOP is the task that always loses to whatever's actually on fire that
            day, until someone important leaves, a process breaks and a customer notices, or a funding
            round starts asking for proof that operations are documented.
          </p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Five ways in, one review pipeline</h2>
          <div className={styles.steps}>
            <div className={styles.step}>
              <span className={styles.stepNum}>1</span>
              <h3 className={styles.stepTitle}>Write manually</h3>
              <p className={styles.stepBody}>
                Start from a title and open a blank draft in the rich-text editor, with regular steps and
                decision branches (&ldquo;if yes, go to step 5&rdquo;) built in.
              </p>
            </div>
            <div className={styles.step}>
              <span className={styles.stepNum}>2</span>
              <h3 className={styles.stepTitle}>Upload a document</h3>
              <p className={styles.stepBody}>
                Drop in a PDF, Word, or PowerPoint file and Claude extracts a structured SOP from it,
                headings, tables, and all.
              </p>
            </div>
            <div className={styles.step}>
              <span className={styles.stepNum}>3</span>
              <h3 className={styles.stepTitle}>Describe it</h3>
              <p className={styles.stepBody}>
                Type a prompt, paste rambling notes, or just talk. In-browser voice is transcribed on the
                spot and structured into a full draft.
              </p>
            </div>
            <div className={styles.step}>
              <span className={styles.stepNum}>4</span>
              <h3 className={styles.stepTitle}>Meeting recording</h3>
              <p className={styles.stepBody}>
                Paste a transcript or upload the recording file. Sendabrief transcribes it and extracts the
                procedure buried inside the conversation.
              </p>
            </div>
            <div className={styles.step}>
              <span className={styles.stepNum}>5</span>
              <h3 className={styles.stepTitle}>Screen recording</h3>
              <p className={styles.stepBody}>
                The Sendabrief extension turns every click into a numbered, annotated step, no video, with
                optional voice narration attached automatically.
              </p>
            </div>
          </div>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>What we believe</h2>
          <p className={styles.longProse}>
            <strong>Documentation should match how the work actually happened.</strong> Talk, upload, or
            click through it, and let the tool do the writing. <strong>A generated draft isn't a trusted SOP
            until someone approves it.</strong> That's why every method feeds the same review queue, and
            why an editor can't approve their own submission. <strong>Pricing shouldn't punish growth.</strong>{" "}
            One flat plan, no per-seat fees, whether the team is 15 people or 80. <strong>A library only
            stays useful if it's kept current.</strong> Scheduled review cycles and staleness tracking exist
            so a SOP doesn't quietly go out of date the moment the process changes.
          </p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Who we're for</h2>
          <ul className={styles.painList}>
            <li className={styles.painItem}>Onboarding a hiring wave with nothing written down to hand them</li>
            <li className={styles.painItem}>A key person is leaving and their process hasn't been captured yet</li>
            <li className={styles.painItem}>A process broke and hurt a customer, and leadership wants it written down</li>
            <li className={styles.painItem}>Preparing for a funding round or audit that expects documented operations</li>
            <li className={styles.painItem}>Agencies and consultants producing white-labeled SOPs for clients</li>
          </ul>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Common questions</h2>
          <div className={styles.faqList}>
            <div className={styles.faqItem}>
              <p className={styles.faqQ}>Will this actually produce something usable?</p>
              <p className={styles.faqA}>
                Every draft, from any of the 5 methods, goes through the same review and approval pipeline
                before it goes live. Nothing publishes without a human checking it, and conflict detection
                (Pro) flags duplicate or contradictory SOPs automatically.
              </p>
            </div>
            <div className={styles.faqItem}>
              <p className={styles.faqQ}>We already have a wiki. Why do we need this?</p>
              <p className={styles.faqA}>
                A wiki still requires someone to sit down and write. Sendabrief starts from what already
                exists, a document, a meeting, a rough voice note, a screen walkthrough, so the SOP gets
                written even when no one has time to write it.
              </p>
            </div>
            <div className={styles.faqItem}>
              <p className={styles.faqQ}>Is this just another screen-recording tool?</p>
              <p className={styles.faqA}>
                No. Screen recording is one of 5 input methods, not the whole product. Meeting transcripts,
                documents, and plain descriptions are first-class too, which matters because most process
                knowledge isn't a clean software walkthrough.
              </p>
            </div>
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.ctaRow}>
            <Link href="/signup" className={styles.ctaPrimary}>
              Start your first SOP free
            </Link>
          </div>
        </section>
      </main>

      <PublicFooter />
    </>
  );
}
