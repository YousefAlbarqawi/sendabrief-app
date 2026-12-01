import type { Metadata } from "next";
import type { JSX } from "react";
import Link from "next/link";
import { PageBackground } from "@/components/PageBackground";
import { PublicNav } from "@/components/PublicNav";
import { PublicFooter } from "@/components/PublicFooter";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { PageAnalytics } from "@/components/PageAnalytics";
import { CtaRow } from "@/components/home/CtaRow";
import {
  JsonLd,
  buildBreadcrumbSchema,
  buildFaqSchema,
  buildItemListSchema,
} from "@/components/JsonLd";
import { SOLUTIONS } from "@/lib/solutions-data";
import styles from "./solutions.module.css";

/**
 * Hub for the five creation methods.
 *
 * Ordered by the priority the methods are ranked in (screen recording first,
 * manual last), which is the order in `solutions-data.ts`. The page's real job
 * is routing: a visitor arrives knowing what they have (a recording, a doc, a
 * meeting) and needs the page that speaks to that.
 */

const URL = "https://sendabrief.com/solutions";

export const metadata: Metadata = {
  title: "Five ways to create an SOP",
  description:
    "Five ways to create process documentation: click through it, describe it out loud, upload a document, bring a meeting transcript, or write it by hand.",
  alternates: { canonical: URL },
  openGraph: {
    title: "Five ways to turn what you already have into an SOP",
    description:
      "Screen walkthrough, spoken description, uploaded document, meeting recording, or written by hand. One review pipeline, one library.",
    url: URL,
    type: "website",
  },
};

const FAQS = [
  {
    q: "Which method should I use?",
    a: "Start from whatever you already have. If the process is a software walkthrough, record your screen. If it only exists in someone's head, have them describe it out loud. If there is an old document that half-covers it, upload that. If it was explained on a call, bring the transcript. If you already know exactly what it should say, write it by hand.",
  },
  {
    q: "Do all five methods produce the same kind of SOP?",
    a: "Yes. Every method lands in the same draft editor and produces the same structure: a trigger, numbered steps with roles, and if/then decision branches. They all pass through the same duplicate detection and approval gate into one searchable library.",
  },
  {
    q: "Are all five available on the free plan?",
    a: "Yes, including the screen recording extension. The free plan limits how many SOPs you can save (5 in total), not which methods you can use, and scheduled review cycles are included on it too.",
  },
  {
    q: "Can I combine several sources into one SOP?",
    a: "Not automatically. Each source produces its own draft. If you need one procedure assembled from several sources, extract them separately and consolidate in the editor.",
  },
];

export default function SolutionsPage(): JSX.Element {
  return (
    <>
      <JsonLd
        data={[
          buildBreadcrumbSchema([
            { name: "Home", url: "https://sendabrief.com" },
            { name: "How it works", url: URL },
          ]),
          buildItemListSchema({
            url: URL,
            name: "Ways to create an SOP with Sendabrief",
            items: SOLUTIONS.map((s) => ({
              name: s.label,
              url: `https://sendabrief.com/solutions/${s.slug}`,
            })),
          }),
          buildFaqSchema(FAQS),
        ]}
      />
      <PageBackground />
      <PublicNav />

      <PageAnalytics pageType="hub-solutions" />
      <main>
        <Breadcrumbs items={[{ name: "Home", href: "/" }, { name: "How it works" }]} />

        <section className={styles.hero}>
          <span className={styles.eyebrow}>Five ways in</span>
          <h1 className={styles.title}>
            Start from whatever you already have
          </h1>
          <p className={styles.subtitle}>
            Process knowledge turns up in whatever shape it happens to be in: a
            call that already happened, a half-accurate doc, a click path, or
            something only one person knows. Sendabrief takes all five shapes
            and returns the same structured SOP.
          </p>
        </section>

        <section className={styles.section}>
          <div className={styles.cardGrid}>
            {SOLUTIONS.map((s, i) => (
              <Link
                key={s.slug}
                href={`/solutions/${s.slug}`}
                className={styles.card}
              >
                <span className={styles.cardOrder}>
                  Method {i + 1} of {SOLUTIONS.length}
                </span>
                <span className={styles.cardTitle}>{s.label}</span>
                <span className={styles.cardText}>{s.metaDescription}</span>
              </Link>
            ))}
          </div>
        </section>

        <section className={`${styles.section} ${styles.sectionNarrow}`}>
          <h2 className={styles.sectionTitle}>They all end up in one place</h2>
          <p className={styles.sectionIntro}>
            Whichever way an SOP starts, it hits the same pipeline: the same
            draft editor, the same duplicate detection against your existing
            library, the same approval gate before it goes live, and the same
            scheduled re-verification so it does not quietly go stale. That is
            the point of having five ways in rather than five separate tools.
          </p>
          <CtaRow location="solutions-hub" centered secondary={{ label: "See pricing", href: "/pricing" }} />
        </section>

        <section className={`${styles.section} ${styles.sectionNarrow}`}>
          <h2 className={styles.sectionTitle}>Questions</h2>
          <div className={styles.faqList}>
            {FAQS.map((f) => (
              <div key={f.q} className={styles.faqItem}>
                <p className={styles.faqQ}>{f.q}</p>
                <p className={styles.faqA}>{f.a}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <PublicFooter />
    </>
  );
}
