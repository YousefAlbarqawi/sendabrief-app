import { Suspense } from "react";
import dynamic from "next/dynamic";
import type { Metadata } from "next";
import Link from "next/link";
import { PageBackground } from "@/components/PageBackground";
import { PublicNav } from "@/components/PublicNav";
import { PublicFooter } from "@/components/PublicFooter";
import { AnonGenerator } from "@/components/try/AnonGenerator";

// Client-only and off the critical path: it renders nothing until an
// exit-intent or scroll trigger fires, so there is no SSR/SEO value in
// shipping it in the initial bundle.
const ConversionPopup = dynamic(
  () => import("@/components/try/ConversionPopup").then((m) => m.ConversionPopup),
  { ssr: false }
);
import {
  JsonLd,
  buildWebApplicationSchema,
  buildFaqSchema,
  buildBreadcrumbSchema,
} from "@/components/JsonLd";
import styles from "./try.module.css";
import { PageAnalytics } from "@/components/PageAnalytics";
import { TrackedInternalLink } from "@/components/TrackedInternalLink";

export const metadata: Metadata = {
  // Targets the validated "sop generator" cluster. Confirmed by BOTH Google and
  // Bing autocomplete on 2026-08-08: "sop generator ai", "sop generator free",
  // "sop generator ai free", "ai sop generator free", "sop generator online",
  // "sop generator online free", plus the synonym queries "ai procedure
  // generator" and "ai work instruction generator". See
  // competitor-profiles/keywords/report-2026-08-08-*.
  //
  // Deliberately NOT targeted, despite appearing in the same harvest:
  // "sop generator for students" is Statement of Purpose, an entirely different
  // document for university applications, and "sop diesel generator" is
  // literally about diesel generators. Ranking for either would bring visitors
  // this product cannot help.
  //
  // The H1 below stays as human copy; the title tag and the headline have
  // different jobs.
  title: "Free AI SOP Generator, No Signup",
  description:
    "Free online AI SOP generator. Record your screen, describe a process, upload a document, or paste a transcript, and get structured steps, roles, and branches.",
  alternates: { canonical: "https://sendabrief.com/try" },
  openGraph: {
    title: "Free AI SOP Generator, No Signup | Sendabrief",
    description:
      "Click through a process, describe it out loud, or upload a document and get a structured SOP back. No account, no card.",
    url: "https://sendabrief.com/try",
    type: "website",
  },
};

/**
 * Questions a visitor has before typing anything into a free tool. Answering
 * them on the page (rather than only in a help doc) is also what lets an answer
 * engine state correctly that Sendabrief can be tried without an account, which
 * is the single most useful thing it can say about us.
 */
const FAQS = [
  {
    q: "Do I need an account to generate an SOP?",
    a: "No. Describe a process, click through it with the browser extension, upload a document, or paste a meeting transcript, and you get a complete SOP back with no account and no credit card. An account is only needed to save, export, or share it.",
  },
  {
    q: "Is this a limited demo version?",
    a: "No. It uses the same model and produces the same structured output as a paid account: a trigger, numbered steps with roles, step-level detail, and if/then decision branches. You can read and edit the whole thing before deciding anything.",
  },
  {
    q: "What happens to the SOP if I do not sign up?",
    a: "Nothing is saved. Signing up is what puts it in a library with version history, approvals, and export. If you close the tab without an account, the draft is gone.",
  },
  {
    q: "What can I create an SOP from?",
    a: "Five things: a screen walkthrough captured by the Chrome extension, a spoken or typed description, an uploaded PDF, Word, or PowerPoint file, a pasted meeting transcript or an uploaded recording, or writing it by hand with no AI involved.",
  },
  {
    // "sop generator from video" and "sop video generator" both appear in the
    // harvest. We have the capability, so the page should say so plainly.
    q: "Can it make an SOP from a video?",
    a: "Yes, two ways. The Chrome extension records a walkthrough in your browser and attaches your narration to the step it belongs to. Separately, you can upload an existing meeting recording or paste its transcript. What it cannot do is take a video of a desktop application outside the browser.",
  },
  {
    // "sop generator chrome extension" is a real query and we ship one.
    q: "Is there a Chrome extension?",
    a: "Yes, published on the Chrome Web Store, and it is the only part that needs installing. The extension captures a click-by-click walkthrough with screenshots while you talk through what you are doing, and it works here without an account. Every other input runs in the browser tab you already have open.",
  },
  {
    // Synonym coverage for "ai procedure generator" and "ai work instruction
    // generator", both confirmed by both engines. Genuinely the same artefact
    // under different names, which is worth stating rather than keyword padding.
    q: "Does this work as a procedure or work instruction generator?",
    a: "Yes. Standard operating procedure, procedure, work instruction, and process document usually describe the same thing with different naming conventions by industry: manufacturing tends to say work instruction, services tend to say SOP. The output is the same either way, a trigger, numbered steps with an owner per step, and if/then branches.",
  },
  {
    // Search Console, 72 days to 2026-08-06: "sop builder" (154 impressions,
    // average position 55.3), "sop creator" (102, 77.9), "sop maker" (85, 91.0).
    // Real, measured demand for this exact tool under three names the page never
    // used. Unlike the harvest, these are queries the site already appears for.
    q: "Is this an SOP builder, an SOP creator, or an SOP maker?",
    a: "All of those name the same thing, and this is it. Whatever you call it, the question worth asking is where the first draft comes from. Some tools hand you a blank editor and a template; this one starts from something you already have, a recording of you doing the task, a document that half covers it, or a two-minute description. You still edit the result before it becomes the official version.",
  },
  {
    q: "Is it really free, and what is the limit?",
    a: "Generating is free with no account and no card. There is a daily cap on anonymous generations to keep costs sane, and the page tells you how many you have left. Saving to a library, exporting to PDF or Word, and sharing are what a free account adds.",
  },
];

/**
 * The no-signup generator: the homepage's primary CTA lands here.
 *
 * The whole point is that a visitor gets a real, complete SOP before being
 * asked for anything. Signup is what saves, edits, and exports it — see
 * AnonSopResult. Abuse and spend controls live server-side in
 * src/lib/anon-guard.ts, not in this page.
 */
export default function TryPage(): JSX.Element {
  return (
    <>
      <JsonLd
        data={[
          buildWebApplicationSchema({
            name: "Sendabrief free SOP generator",
            url: "https://sendabrief.com/try",
            description:
              "Generate a structured Standard Operating Procedure with no account and no credit card, from a screen walkthrough, a spoken or typed description, an uploaded document, or a meeting transcript.",
            features: [
              "No account or credit card required",
              "Capture a browser walkthrough click-by-click with the Chrome extension",
              "Describe a process by typing or talking",
              "Extract an SOP from a PDF, Word, or PowerPoint file",
              "Turn a meeting transcript or recording into an SOP",
              "Write an SOP by hand with if/then decision branches",
              "Numbered steps with roles, a trigger, and decision branches",
            ],
          }),
          buildBreadcrumbSchema([
            { name: "Home", url: "https://sendabrief.com" },
            { name: "Try it free", url: "https://sendabrief.com/try" },
          ]),
          buildFaqSchema(FAQS),
        ]}
      />
      <PageBackground />
      <PublicNav />

      <PageAnalytics pageType="try" />
      <main className={styles.page}>
        <header className={styles.head}>
          <h1 className={styles.title}>Generate an SOP right now, no account.</h1>
          <p className={styles.sub}>
            Click through it once in your browser, describe it out loud,
            upload the document that half-covers it today, paste a meeting
            transcript, or write it yourself. Every path lands in the same
            editor: numbered steps, roles, and decision branches, free to
            read and change before you decide whether to keep it.
          </p>
        </header>

        {/* AnonGenerator reads ?method= via useSearchParams (e.g. the
            extension's "no account" prompt links to /try?method=record) —
            Suspense keeps that from de-opting the whole page to dynamic
            rendering. */}
        <Suspense fallback={<div className={styles.generator} />}>
          <AnonGenerator />
        </Suspense>

        <p className={styles.footnote}>
          Already have an account? <Link href="/login">Log in</Link> to save
          straight to your library, with version history, approvals, and
          exports.
        </p>

        {/* Rendered, not just marked up. FAQPage structured data requires the
            content to be visible on the page, and answering these before
            someone commits effort to the generator is worth the space anyway. */}
        {/* id targeted by ConversionPopup's IntersectionObserver: scrolling
            this far past the result and into the FAQ, after a draft already
            exists, reads as hesitation rather than active use. */}
        <section id="try-faq" className={styles.faq}>
          <h2 className={styles.faqTitle}>Before you start</h2>
          <div className={styles.faqList}>
            {FAQS.map((f) => (
              <div key={f.q} className={styles.faqItem}>
                <p className={styles.faqQ}>{f.q}</p>
                <p className={styles.faqA}>{f.a}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Sits below the generator and the FAQs on purpose. This is the
            highest-intent page on the site, so nothing goes above the tool that
            could delay someone starting. Down here it costs no conversions and
            gives the page somewhere to send a visitor who is comparing options
            rather than ready to generate, which is a real share of the "sop
            generator" traffic. */}
        <section className={styles.related}>
          <h2 className={styles.relatedTitle}>Not ready to generate one?</h2>
          <div className={styles.relatedGrid}>
            <TrackedInternalLink href="/best-ai-sop-generators" component="try-related">
              Compare the SOP generators, with what each costs at 30 people
            </TrackedInternalLink>
            <TrackedInternalLink href="/templates" component="try-related">
              Download a free SOP template as a Word file instead
            </TrackedInternalLink>
            <TrackedInternalLink href="/blog/how-to-write-an-sop" component="try-related">
              How to write an SOP people actually follow
            </TrackedInternalLink>
            <TrackedInternalLink href="/solutions/screen-recording-to-sop" component="try-related">
              How the screen recording input works
            </TrackedInternalLink>
          </div>
        </section>
      </main>

      <PublicFooter />
      <ConversionPopup />
    </>
  );
}
