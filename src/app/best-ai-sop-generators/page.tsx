import type { Metadata } from "next";
import type { JSX } from "react";
import { PageBackground } from "@/components/PageBackground";
import { PublicNav } from "@/components/PublicNav";
import { PublicFooter } from "@/components/PublicFooter";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { PageAnalytics } from "@/components/PageAnalytics";
import { CtaRow } from "@/components/home/CtaRow";
import { TrackedInternalLink } from "@/components/TrackedInternalLink";
import {
  JsonLd,
  buildBreadcrumbSchema,
  buildFaqSchema,
  buildItemListSchema,
} from "@/components/JsonLd";
import { GENERATORS, PICK_GUIDE, FAQS } from "@/lib/best-generators-data";
import styles from "./best-generators.module.css";

/**
 * Curation page for "best AI SOP generators" and its variants.
 *
 * Rebuilt at a URL that already had traffic. This path was the single biggest
 * entry point on the site, 63 visitors in 30 days and effectively all of them
 * from Google, while returning a 308 to the homepage. The redirect is removed in
 * the same change that adds this file, and the route is added to the middleware
 * allowlist and the sitemap, because a page that is not in both of those builds
 * and typechecks perfectly while remaining invisible.
 *
 * The disclosure block is not decoration. Every result on this query is a vendor
 * listicle placing itself first without saying so, which is precisely why saying
 * so is the cheapest way to be more trustworthy than the incumbents. The
 * limitation on each entry, including ours, is a real reason to buy elsewhere.
 */

const URL = "https://sendabrief.com/best-ai-sop-generators";

/**
 * Prerendered at build time. Every hub page on the site currently renders on
 * demand, which for fully static marketing content adds server latency to the
 * slowest metric we have: LCP p75 is 7.4s. This page is the largest entry point
 * on the site, so it is the one worth making static first.
 */
export const dynamic = "force-static";

// Retargeted 2026-08-22 to the term this page actually earns.
//
// Performance, Search Console 90 days to 2026-08-20: 2,036 impressions at
// average position 72.9. The single biggest query is "sop software" at 221
// impressions. The generator wording brings 72 on "ai sop generator".
//
// Demand agrees. "sop software" is 1,000/mo at KD 0, product intent, while the
// entire "sop generator" cluster is 1,130/mo with its head term at 260/mo
// (DataForSEO 2026-08-20).
//
// So the title and the h1 now lead with the exact phrase "sop software" rather
// than paraphrasing it. That is the single lever that moved
// /blog/what-is-an-sop 47.7 positions (PLAYBOOK section 2): match the words
// people type, not just the intent behind them.
//
// The generator wording is kept, not dropped. "ai sop generator" is worth 210
// impressions across this page and the retired /ai-sop-generator that now
// redirects here (next.config.mjs, repointed in the same change), and
// "sop management software" is 210/mo at KD 0, so both stay in the title,
// description, or the FAQ that answers the terminology question outright.
export const metadata: Metadata = {
  title: "SOP software compared: 6 AI SOP generators priced at 30 people",
  description:
    "SOP software compared: six AI SOP generators and SOP management software tools, what each costs at 30 people, and when a competitor is the better buy.",
  alternates: { canonical: URL },
  openGraph: {
    title: "SOP software compared: 6 AI SOP generators priced at 30 people",
    description:
      "What each SOP software tool and AI SOP generator costs at a team of 30, which inputs it accepts, and when a competitor is the better buy.",
    url: URL,
    type: "article",
  },
};

export default function BestAiSopGeneratorsPage(): JSX.Element {
  return (
    <>
      <PageBackground />
      <PageAnalytics pageType="comparison" />
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: "Home", url: "https://sendabrief.com" },
          { name: "Best AI SOP generators", url: URL },
        ])}
      />
      <JsonLd
        data={buildItemListSchema({
          url: URL,
          name: "Best AI SOP generators",
          items: GENERATORS.map((g) => ({ name: g.name, url: g.url })),
        })}
      />
      <JsonLd data={buildFaqSchema(FAQS)} />

      <PublicNav />

      <main className={styles.main}>
        <Breadcrumbs
          items={[
            { name: "Home", href: "/" },
            { name: "Best AI SOP generators", href: "/best-ai-sop-generators" },
          ]}
        />

        <header className={styles.header}>
          <h1 className={styles.title}>
            SOP software compared: six AI SOP generators and what they cost at 30
            people
          </h1>
          <p className={styles.standfirst}>
            Six SOP software tools that turn a recording, a document, or a
            description into a written procedure. Priced for a team of 30,
            because per-seat pricing is where these tools separate: the same
            shortlist ranges from $49 a month to about $450.
          </p>
        </header>

        {/* Disclosure sits above the list, not in a footnote. */}
        <div className={styles.disclosure}>
          <strong>We make Sendabrief,</strong> so read this accordingly. What we
          can offer instead of pretending otherwise: every entry below names a
          real reason to choose it over us, ours included, and the decision guide
          sends you to a competitor for four of the six most common needs. Pricing
          was checked against each vendor&apos;s own pricing page in August 2026.
        </div>

        {/* Direct answer block, positioned for snippets and AI answers. */}
        <section className={styles.answer} aria-label="Summary">
          <h2 className={styles.answerHeading}>The short version</h2>
          <p>
            For a team of 30 wanting the lowest bill and the widest choice of
            inputs, Sendabrief is $49 a month flat with unlimited members. Buy{" "}
            <strong>Scribe</strong> if you need to capture a desktop application,{" "}
            <strong>Tango</strong> if you need guided walkthroughs inside your own
            software, and <strong>Whale</strong> or <strong>Trainual</strong> if
            you need to assign training and prove completion. Those are real
            capabilities Sendabrief does not have.
          </p>
        </section>

        <section className={styles.tableSection}>
          <h2 className={styles.h2}>Cost at a team of 30</h2>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Tool</th>
                  <th scope="col">Cost at 30 people</th>
                  <th scope="col">Best for</th>
                </tr>
              </thead>
              <tbody>
                {GENERATORS.map((g) => (
                  <tr key={g.name}>
                    <th scope="row" className={styles.toolCell}>
                      {g.name}
                    </th>
                    <td className={styles.costCell}>{g.costAt30}</td>
                    <td>{g.bestFor}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className={styles.tableNote}>
            Everyone except Sendabrief charges per seat, so those figures grow
            every time you hire. That is the whole reason for the spread.
          </p>
        </section>

        <CtaRow location="best-generators-after-table" />

        <section>
          <h2 className={styles.h2}>The six tools</h2>
          <ol className={styles.list}>
            {GENERATORS.map((g) => (
              <li key={g.name} className={styles.entry}>
                <div className={styles.entryHead}>
                  <h3 className={styles.entryName}>{g.name}</h3>
                  <span className={styles.entryCost}>{g.costAt30}</span>
                </div>
                <p className={styles.entryBestFor}>{g.bestFor}</p>
                <p className={styles.entryText}>{g.what}</p>
                <dl className={styles.entryMeta}>
                  <dt>Inputs</dt>
                  <dd>{g.inputs}</dd>
                  <dt>Where it loses</dt>
                  <dd>{g.limitation}</dd>
                </dl>
                {g.compareSlug && (
                  <TrackedInternalLink
                    href={`/compare/${g.compareSlug}`}
                    component="best-generators-entry"
                    className={styles.entryLink}
                  >
                    Full comparison: Sendabrief and {g.name}
                  </TrackedInternalLink>
                )}
              </li>
            ))}
          </ol>
        </section>

        <section className={styles.guideSection}>
          <h2 className={styles.h2}>Which one should you actually buy</h2>
          <dl className={styles.guide}>
            {PICK_GUIDE.map((row) => (
              <div key={row.need} className={styles.guideRow}>
                <dt className={styles.guideNeed}>{row.need}</dt>
                <dd className={styles.guideAnswer}>{row.answer}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Rendered visibly because FAQPage schema is emitted above, and marking
            up content that is not on the page violates Google's guidelines. */}
        <section className={styles.faqSection}>
          <h2 className={styles.h2}>Questions</h2>
          <dl className={styles.faqs}>
            {FAQS.map((f) => (
              <div key={f.q} className={styles.faq}>
                <dt className={styles.faqQ}>{f.q}</dt>
                <dd className={styles.faqA}>{f.a}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className={styles.related}>
          <h2 className={styles.h2}>Keep reading</h2>
          <div className={styles.relatedGrid}>
            <TrackedInternalLink
              href="/alternatives"
              component="best-generators-related"
            >
              Every comparison, including who should not use Sendabrief
            </TrackedInternalLink>
            <TrackedInternalLink
              href="/templates"
              component="best-generators-related"
            >
              Free SOP templates you can download as Word files
            </TrackedInternalLink>
            <TrackedInternalLink
              href="/blog/how-to-write-an-sop"
              component="best-generators-related"
            >
              How to write an SOP people actually follow
            </TrackedInternalLink>
            <TrackedInternalLink
              href="/solutions/screen-recording-to-sop"
              component="best-generators-related"
            >
              Turn a screen recording into a written procedure
            </TrackedInternalLink>
          </div>
        </section>

        <CtaRow location="best-generators-footer" />
      </main>

      <PublicFooter />
    </>
  );
}
