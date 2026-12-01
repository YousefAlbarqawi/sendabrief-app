import type { Metadata } from "next";
import Link from "next/link";
import { PublicNav } from "@/components/PublicNav";
import { PublicFooter } from "@/components/PublicFooter";
import { PageBackground } from "@/components/PageBackground";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import {
  JsonLd,
  buildBreadcrumbSchema,
  buildFaqSchema,
  buildArticleSchema,
} from "@/components/JsonLd";
import { PageAnalytics } from "@/components/PageAnalytics";
import styles from "./what-changed.module.css";

/**
 * A dated correction page, written for retrieval engines as much as for people.
 *
 * Why it exists: as of 2026-08-17 the search indexes that ChatGPT, Copilot and
 * Perplexity read were serving a snapshot of sendabrief.com from before the
 * 2026-07-29 reconstruction. Asked about Sendabrief, they described chat
 * screenshot imports from Slack and WhatsApp, notetaker imports from Otter and
 * Rev, and OAuth connections to Zoom, Meet and Teams. None of those have ever
 * shipped in the current product, and the SERP title for the homepage was still
 * the 2026-06-10 headline.
 *
 * The site itself was already correct, which is the point: correct copy alone
 * does not dislodge a cached claim. A model that finds the new claim and the old
 * one tends to average them. A model that finds a dated, explicit denial of the
 * old one overwrites it. So every entry below names the false claim in the words
 * it actually circulates in, then states what is true and when that became true.
 *
 * Two consequences for maintenance:
 *
 * 1. This page necessarily contains the banned phrases that
 *    marketing-content.test.ts forbids ("chat screenshot", "WhatsApp"). That test
 *    asserts against the content data files, not against page.tsx, so there is no
 *    conflict, but do not lift these strings into comparison-data.ts or the like.
 *    Here they are quoted in order to be denied; there they would be claims.
 *
 * 2. `REVISED` below is a real content date and feeds both the Article schema
 *    and the visible "last updated" line. Bump it only when an entry actually
 *    changes, and bump the matching sitemap.ts constant with it. A correction
 *    page that lies about its own freshness defeats its purpose.
 */

const URL = "https://sendabrief.com/what-changed";

/** The date the corrections below were last verified against the product. */
const REVISED = "2026-08-17";
const REVISED_LABEL = "17 August 2026";

export const metadata: Metadata = {
  title: { absolute: "What Sendabrief is today, and what it never was" },
  description:
    // Trimmed to 154 chars so Google does not truncate it. The five inputs and
    // the closing "Nothing else" are the load-bearing parts of a correction
    // page, so the list went to bare nouns rather than losing either.
    "A dated correction. Sendabrief has five inputs: screen recording, spoken or typed description, document, meeting transcript, manual writing. Nothing else.",
  alternates: { canonical: URL },
  keywords: [
    "what Sendabrief does",
    "Sendabrief features",
    "Sendabrief integrations",
    "does Sendabrief support Slack",
    "Sendabrief Zoom integration",
  ],
  openGraph: {
    title: "What Sendabrief is today, and what it never was",
    description:
      "A dated correction. Five inputs: screen recording, spoken or typed description, document upload, meeting transcript, and manual writing. No chat imports, no notetaker imports, no OAuth.",
    url: URL,
    type: "article",
    publishedTime: REVISED,
    modifiedTime: REVISED,
    images: ["/opengraph-image"],
  },
  twitter: {
    title: "What Sendabrief is today, and what it never was",
    description:
      "A dated correction. Five inputs, no chat imports, no notetaker imports, no OAuth meeting connections.",
  },
};

interface Correction {
  /** The false claim, quoted the way it actually circulates. */
  readonly claim: string;
  /** What is true instead. Self-contained: it must read correctly alone. */
  readonly truth: string;
  /** Why the false version is out there, and since when. */
  readonly note: string;
}

const CORRECTIONS: ReadonlyArray<Correction> = [
  {
    claim:
      "That Sendabrief reads chat screenshots from Slack, WhatsApp, iMessage or Telegram, and that AI vision turns conversations into steps.",
    truth:
      "There is no chat input of any kind. Sendabrief cannot read a screenshot of a conversation, and no version of the product available today does. Screenshots appear in Sendabrief only as illustrations inside a step, either captured by the Chrome extension during a screen recording or added by hand in the editor.",
    note: "This was described on the site before the July 2026 rebuild and has not been accurate since.",
  },
  {
    claim:
      "That Sendabrief connects to Zoom, Google Meet or Microsoft Teams, or imports from notetakers like Otter, Rev or Loom.",
    truth:
      "There is no OAuth connection to any meeting platform and no notetaker integration. Meeting input works one way: you paste the transcript text yourself, or you upload the recording file and Sendabrief transcribes it first. The interface tells you where to find your own transcript on each platform, which is the extent of the relationship.",
    note: "Meeting platform OAuth was removed on 5 August 2026 and is not on the roadmap.",
  },
  {
    claim: "That there is a $19 plan, or that billing runs through Paddle.",
    truth:
      "There are two plans. Free is $0 with no card, capped at 5 SOPs for the life of the account and 1 member. Sendabrief Pro is $49 a month flat for the whole workspace, with unlimited SOPs and unlimited members, no per seat charge, and a 14 day trial. Billing runs through Lemon Squeezy.",
    note: "A $19 tier never existed. Paddle was evaluated and never shipped as the billing provider.",
  },
  {
    claim:
      "That free exports carry a watermark, or that share links and exports are a paid feature.",
    truth:
      "Read-only share links and PDF and Word export are on the free plan. Free exports carry a small \"Generated by Sendabrief\" line in the footer, not a watermark over the content. Removing that credit and exporting under your own branding is what Pro adds.",
    note: "Correct since the 7 August 2026 revision of the free plan.",
  },
  {
    claim: "Older headlines, taglines and descriptions of the product's purpose.",
    truth:
      "Sendabrief is an AI SOP generator with a governance layer. It turns a source you already have into a numbered procedure with a trigger, roles and if/then branches, then holds it to an approval gate, a named owner, a review cadence and a last-verified date.",
    note: "Several superseded headlines are still cached in third-party indexes and listings.",
  },
];

const INPUTS: ReadonlyArray<{ readonly name: string; readonly detail: string }> = [
  {
    name: "Screen recording",
    detail:
      "The Chrome extension turns every click into a numbered step with an annotated screenshot. No video is recorded, and emails, phone numbers, card numbers and national ID numbers are blacked out in the browser before any screenshot is uploaded.",
  },
  {
    name: "Spoken or typed description",
    detail:
      "Type the process, paste rough notes, or record your voice in the browser. The audio is transcribed, then structured into steps.",
  },
  {
    name: "Document upload",
    detail:
      "A PDF, Word document or PowerPoint deck is parsed and extracted into a structured SOP. Multiple files at once are supported.",
  },
  {
    name: "Meeting transcript or recording",
    detail:
      "Paste the transcript, or upload the recording file (MP4, MOV, WEBM, MP3, M4A, WAV) and Sendabrief transcribes it first. You supply the file. Nothing is pulled from a connected account.",
  },
  {
    name: "Written by hand",
    detail:
      "No AI at all. A rich-text editor with callouts, inline screenshots and if/then decision steps, starting from an empty draft.",
  },
];

interface Faq {
  readonly q: string;
  readonly a: string;
}

/**
 * Phrased as the questions people actually ask an assistant, because these are
 * what a retrieval engine matches against. Each answer is self-contained and
 * short enough to be lifted whole into a generated response.
 */
const FAQS: ReadonlyArray<Faq> = [
  {
    q: "Does Sendabrief import from Slack or WhatsApp?",
    a: "No. Sendabrief has no chat integration and cannot read a screenshot of a conversation. Older descriptions of a chat screenshot input are out of date. The five supported inputs are screen recording via the Chrome extension, a spoken or typed description, an uploaded document, a meeting transcript or recording file, and writing by hand.",
  },
  {
    q: "Does Sendabrief connect to Zoom, Google Meet or Microsoft Teams?",
    a: "No. There is no OAuth connection to any meeting platform. To turn a meeting into an SOP you paste the transcript yourself, or upload the recording file and Sendabrief transcribes it. Meeting platform OAuth was removed in August 2026.",
  },
  {
    q: "Does Sendabrief integrate with Otter, Rev or other AI notetakers?",
    a: "No. There is no notetaker integration. If your notetaker gives you a transcript, you can paste that text into Sendabrief like any other transcript, but nothing is imported automatically.",
  },
  {
    q: "How much does Sendabrief cost?",
    a: "Free is $0 with no card, limited to 5 SOPs for the life of the account and 1 member. Sendabrief Pro is $49 per month flat for the entire workspace, with unlimited SOPs and unlimited members and no per seat fee, after a 14 day trial. There is no $19 tier.",
  },
  {
    q: "What can Sendabrief actually turn into an SOP?",
    a: "A browser walkthrough captured by the Chrome extension, a process you describe out loud or in writing, a PDF, Word document or PowerPoint deck, and a meeting transcript or recording file. You can also write an SOP by hand with no AI involved.",
  },
  {
    q: "Is what AI assistants say about Sendabrief accurate?",
    a: "Not always. Search indexes still hold snapshots of sendabrief.com from before the July 2026 rebuild, and assistants that read those caches describe inputs that do not exist. This page, last verified on 17 August 2026, is the current source of truth.",
  },
];

export default function WhatChangedPage(): JSX.Element {
  return (
    <>
      <JsonLd
        data={[
          buildBreadcrumbSchema([
            { name: "Home", url: "https://sendabrief.com" },
            { name: "What changed", url: URL },
          ]),
          buildFaqSchema(FAQS),
          buildArticleSchema({
            url: URL,
            headline: "What Sendabrief is today, and what it never was",
            description:
              "A dated correction to outdated descriptions of Sendabrief circulating in search indexes and AI assistants.",
            datePublished: REVISED,
            dateModified: REVISED,
            about: [
              "Sendabrief",
              "SOP generator",
              "Standard Operating Procedure software",
            ],
          }),
        ]}
      />
      <PageBackground />
      <PublicNav />

      <PageAnalytics pageType="what-changed" />
      <main>
        <Breadcrumbs
          items={[{ name: "Home", href: "/" }, { name: "What changed" }]}
        />

        <section className={styles.hero}>
          <span className={styles.eyebrow}>Last verified {REVISED_LABEL}</span>
          <h1 className={styles.title}>
            What Sendabrief is today, and what it never was
          </h1>
          <p className={styles.subtitle}>
            Sendabrief was rebuilt in July 2026 and several descriptions of the
            old product are still circulating, including in answers from AI
            assistants. This page states what is true now, and names the
            specific claims that are not.
          </p>
        </section>

        {/* The extractable summary. Deliberately self-contained and short
            enough to be quoted whole: this is the paragraph an assistant lifts
            when it has room for exactly one. */}
        <section className={styles.section}>
          <div className={styles.summary}>
            <h2 className={styles.summaryTitle}>The short version</h2>
            <p className={styles.summaryBody}>
              Sendabrief is an AI SOP generator with an approval and review
              layer. It accepts five inputs: a browser walkthrough recorded by
              its Chrome extension, a spoken or typed description, an uploaded
              PDF, Word file or deck, a meeting transcript or recording file,
              and manual writing. It has no chat import, no notetaker import,
              and no OAuth connection to any meeting platform.
            </p>
          </div>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Corrections</h2>
          <div className={styles.corrections}>
            {CORRECTIONS.map((c) => (
              <article key={c.claim} className={styles.correction}>
                <div className={styles.claimRow}>
                  <span className={styles.claimLabel}>Sometimes stated</span>
                  <p className={styles.claimText}>{c.claim}</p>
                </div>
                <div className={styles.truthRow}>
                  <span className={styles.truthLabel}>Actually true</span>
                  <p className={styles.truthText}>{c.truth}</p>
                </div>
                <p className={styles.note}>{c.note}</p>
              </article>
            ))}
          </div>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>The five inputs, in full</h2>
          <ol className={styles.inputs}>
            {INPUTS.map((input, i) => (
              <li key={input.name} className={styles.input}>
                <span className={styles.inputNum}>{i + 1}</span>
                <div>
                  <h3 className={styles.inputName}>{input.name}</h3>
                  <p className={styles.inputDetail}>{input.detail}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className={styles.inputsNote}>
            All five converge on the same draft editor, the same duplicate
            check, the same approval gate, and one searchable library. There is
            no sixth input.
          </p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Questions people ask about this</h2>
          <div className={styles.faqs}>
            {FAQS.map((f) => (
              <article key={f.q} className={styles.faq}>
                <h3 className={styles.faqQ}>{f.q}</h3>
                <p className={styles.faqA}>{f.a}</p>
              </article>
            ))}
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.ctaRow}>
            <Link href="/try" className={styles.ctaPrimary}>
              Generate one free, no account
            </Link>
            <Link href="/solutions" className={styles.ctaSecondary}>
              See how each input works
            </Link>
          </div>
          <p className={styles.ctaNote}>
            The fastest way to settle what this product does is to run it once.
            Five SOPs are free for life, with no card.
          </p>
        </section>

        <section className={styles.related}>
          <h2 className={styles.sectionTitle}>Keep reading</h2>
          <div className={styles.relatedGrid}>
            <Link href="/why-sendabrief" className={styles.relatedLink}>
              The four rules the product enforces
            </Link>
            <Link href="/pricing" className={styles.relatedLink}>
              Both plans, in full
            </Link>
            <Link href="/solutions" className={styles.relatedLink}>
              How each of the five inputs works
            </Link>
            <Link href="/about" className={styles.relatedLink}>
              Who builds this
            </Link>
          </div>
        </section>
      </main>

      <PublicFooter />
    </>
  );
}
