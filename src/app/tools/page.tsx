import type { Metadata } from "next";
import type { JSX } from "react";
import Link from "next/link";
import { PageBackground } from "@/components/PageBackground";
import { PublicNav } from "@/components/PublicNav";
import { PublicFooter } from "@/components/PublicFooter";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { JsonLd, buildBreadcrumbSchema, buildItemListSchema } from "@/components/JsonLd";
import styles from "./tools.module.css";
import { PageAnalytics } from "@/components/PageAnalytics";
import { ToolsExitPopup } from "./ToolsExitPopup";

/**
 * Free tools hub.
 *
 * Deliberately short. The keyword corpus shows almost no "tool" search demand in
 * this niche: zero queries for calculator, checker, or converter, and only a
 * handful for maker, builder, or creator. The two things that are validated are
 * "sop generator" (which `/try` already is) and the "sop format" cluster (which
 * `/tools/sop-format` serves). Adding tools nobody searches for would be
 * building for imagined demand, so this list stays honest about its size.
 */

const URL = "https://sendabrief.com/tools";

const TOOLS = [
  {
    href: "/tools/sop-format",
    name: "SOP format builder",
    text: "The ten parts a followable SOP needs, with examples, plus a builder that outputs a Word document or a PDF. Includes decision branches, which most templates omit.",
    meta: "No signup, no email",
  },
  {
    href: "/try",
    name: "Free AI SOP generator",
    text: "Click through a process once, describe it out loud, upload a document, or paste a meeting transcript. Get a structured SOP back with steps, roles, and branches.",
    meta: "No account needed",
  },
  {
    href: "/templates",
    name: "Free SOP template library",
    text: "Twenty complete procedures with roles, step detail, and decision branches. Each one downloadable as Word, nothing gated.",
    meta: "20 templates",
  },
] as const;

/**
 * Retargeted 2026-08-22. Position 86.1 over 170 impressions was the worst on
 * the site among pages with real traffic (Search Console, 90 days to
 * 2026-08-20), and the cause is mechanical: the title said "Free SOP tools"
 * and the queries say software.
 *
 * The four-way split on the generator cluster resolves like this. The retired
 * /ai-sop-generator holds almost every generator term and now 308s to
 * /best-ai-sop-generators, which owns the comparison intent ("sop software"
 * 221 impressions at 75.0, seo-tasks TASK 1). /try is the generator itself and
 * keeps "free ai sop generator". This page takes the one intent neither of them
 * serves, free-and-no-cost: "free sop software" (10 impressions, position
 * 87.3), "best free sop software" (3, 75.3), "free sop software for small
 * business" (3, 83.0), "sop software free" (3, 86.3), "standard operating
 * procedure software free" (3, 82.7), and it keeps "sop tools" (5, 82.0),
 * which is its own best position. Demand context: "free sop generator" 110/mo
 * KD 5 and the whole "sop generator" cluster 1,130/mo (DataForSEO 2026-08-20).
 * Small, so this is one clean title and not a rebuild.
 *
 * Deliberately not taken: "sop builder", "sop creator" and "sop maker". This
 * page ranks 95 to 99 on all three and /ai-sop-generator holds them at 49 to
 * 78, so they belong downstream of that redirect, not here.
 */
export const metadata: Metadata = {
  title: "Free SOP software and tools, nothing gated",
  description:
    "Free SOP software with nothing gated: a format builder that exports Word, an SOP generator that needs no account, and 20 complete templates to download.",
  alternates: { canonical: URL },
  openGraph: {
    title: "Free SOP software and tools, nothing gated",
    description:
      "A format builder with Word export, an SOP generator that needs no account, and 20 complete templates. Free, and nothing gated.",
    url: URL,
    type: "website",
    // Next.js replaces the whole `openGraph` object rather than merging it, so
    // `images` has to be restated here or the page ships with no og:image at
    // all. Points at the root card since this page has no bespoke one.
    images: ["/opengraph-image"],
  },
};

export default function ToolsPage(): JSX.Element {
  return (
    <>
      <JsonLd
        data={[
          buildBreadcrumbSchema([
            { name: "Home", url: "https://sendabrief.com" },
            { name: "Free tools", url: URL },
          ]),
          buildItemListSchema({
            url: URL,
            name: "Free tools for standard operating procedures",
            items: TOOLS.map((t) => ({ name: t.name, url: `https://sendabrief.com${t.href}` })),
          }),
        ]}
      />
      <PageBackground />
      <PublicNav />

      <PageAnalytics pageType="hub-tools" />
      <main>
        <Breadcrumbs items={[{ name: "Home", href: "/" }, { name: "Free tools" }]} />

        <section className={styles.hero}>
          <span className={styles.eyebrow}>Free tools</span>
          <h1 className={styles.title}>Free SOP software and tools, nothing gated</h1>
          <p className={styles.subtitle}>
            Three of them, all free. No email capture, no trial clock, and no
            feature held back to make you sign up.
          </p>
        </section>

        {/* Comparison intent is not this page's job. Someone typing "sop
            software" wants the six-tool comparison priced at 30 people, and
            that page is measured at position 75.0 on the term. Sending them
            there keeps this page on the free intent it can actually win. */}
        <p className={styles.handover}>
          Comparing paid options instead?{" "}
          <Link href="/best-ai-sop-generators" className={styles.handoverLink}>
            SOP software compared
          </Link>{" "}
          prices six tools at a team of 30.
        </p>

        <div className={styles.grid}>
          {TOOLS.map((t) => (
            <Link key={t.href} href={t.href} className={styles.card}>
              <span className={styles.cardTitle}>{t.name}</span>
              <span className={styles.cardText}>{t.text}</span>
              <span className={styles.cardMeta}>{t.meta}</span>
            </Link>
          ))}
        </div>
      </main>

      <PublicFooter />
      <ToolsExitPopup />
    </>
  );
}
