import type { Metadata } from "next";
import type { JSX } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check } from "lucide-react";
import { PageBackground } from "@/components/PageBackground";
import { PublicNav } from "@/components/PublicNav";
import { PublicFooter } from "@/components/PublicFooter";
import { CtaRow } from "@/components/home/CtaRow";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { PageAnalytics } from "@/components/PageAnalytics";
import { TrackedOutbound } from "@/components/TrackedOutbound";
import {
  JsonLd,
  buildFaqSchema,
  buildBreadcrumbSchema,
  softwareApplicationSchema,
} from "@/components/JsonLd";
import { COMPARISONS, getComparison } from "@/lib/comparison-data";
import styles from "./compare.module.css";
import { TrackedInternalLink } from "@/components/TrackedInternalLink";
import { CompareExitPopup } from "./CompareExitPopup";

/**
 * Named competitor comparisons, one static page per entry in
 * `src/lib/comparison-data.ts`.
 *
 * These replace the `/compare/[slug]` pages deleted in ba176e4, which were
 * retired because their claims were not backed by research. Everything here is
 * sourced from `competitor-profiles/`, where each competitor's live pricing and
 * homepage were checked on 2026-08-07.
 *
 * The page order is deliberate and follows what a visitor comparing two tools
 * actually wants: the verdict first (not last), then the cost at a real team
 * size, then when to pick each one, then the detail. The verdict sits high
 * partly for the reader and partly because it is the block most likely to be
 * quoted by a search snippet or an answer engine.
 *
 * The "when X is the better choice" column is load-bearing, not a disclaimer.
 * The SERP for these queries is full of vendors ranking themselves first in
 * their own listicles, so conceding real ground is the differentiator.
 */

interface PageProps {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams(): Array<{ slug: string }> {
  return COMPARISONS.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const c = getComparison(slug);
  if (!c) return {};

  const url = `https://sendabrief.com/compare/${c.slug}`;
  return {
    title: c.metaTitle,
    description: c.metaDescription,
    alternates: { canonical: url },
    openGraph: {
      title: c.metaTitle,
      description: c.metaDescription,
      url,
      type: "article",
    },
    twitter: { title: c.metaTitle, description: c.metaDescription },
  };
}

export default async function ComparePage({ params }: PageProps): Promise<JSX.Element> {
  const { slug } = await params;
  const c = getComparison(slug);
  if (!c) notFound();

  const url = `https://sendabrief.com/compare/${c.slug}`;
  const others = COMPARISONS.filter((o) => o.slug !== c.slug);

  return (
    <>
      <JsonLd
        data={[
          buildBreadcrumbSchema([
            { name: "Home", url: "https://sendabrief.com" },
            { name: "Alternatives", url: "https://sendabrief.com/alternatives" },
            { name: `Sendabrief vs ${c.name}`, url },
          ]),
          buildFaqSchema(c.faqs),
          softwareApplicationSchema,
        ]}
      />
      <PageBackground />
      <PublicNav />

      <PageAnalytics pageType="comparison" />
      <main>
        <Breadcrumbs
          items={[
            { name: "Home", href: "/" },
            { name: "Alternatives", href: "/alternatives" },
            { name: `vs ${c.name}` },
          ]}
        />

        <section className={styles.hero}>
          <span className={styles.eyebrow}>Comparison</span>
          {/* The default h1 is the head-to-head phrasing. Entries whose Search
              Console queries are actually "<competitor> alternative" override
              it with `h1`, because the h1 is half of the language-match test
              in scripts/page-diagnose.mjs and all of what a reader sees first. */}
          <h1 className={styles.title}>{c.h1 ?? `Sendabrief vs ${c.name}`}</h1>
          <p className={styles.subtitle}>{c.theirPositioning}</p>
        </section>

        {/* Verdict first. A visitor comparing two tools wants the answer, and
            this is the block a snippet or an answer engine is most likely to
            lift. */}
        <div className={styles.summary}>
          <p>{c.verdict}</p>
        </div>

        {/* The pricing gap is the strongest verifiable claim on the page, so it
            sits above the feature matrix rather than inside it. */}
        <div className={styles.cost}>
          <div className={styles.costCard}>
            <p className={styles.costTitle}>What each costs for a team of 30</p>
            <div className={styles.costRow}>
              <div className={styles.costItem}>
                <span className={styles.costLabel}>{c.name}</span>
                <span className={styles.costValue}>{c.costAt30.them}</span>
              </div>
              <div className={styles.costItem}>
                <span className={styles.costLabel}>Sendabrief</span>
                <span className={`${styles.costValue} ${styles.costValueUs}`}>
                  {c.costAt30.us}
                </span>
              </div>
            </div>
            <p className={styles.costNote}>{c.costAt30.note}</p>
          </div>
        </div>

        {/* The verdict and the cost figure above are the two points where a
            visitor is most likely to be convinced, and until now the first CTA
            sat four sections below here, after the whole matrix. */}
        <div className={styles.earlyCta}>
          <CtaRow location="compare-after-cost-card" centered secondary={{ label: "See pricing", href: "/pricing" }} />
        </div>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Which one fits your situation</h2>
          <div className={styles.pickGrid}>
            <div className={styles.pickCard}>
              <h3 className={styles.whenTitle}>When {c.name} is the better choice</h3>
              <ul className={styles.whenList}>
                {c.theirStrengths.map((s) => (
                  <li key={s} className={styles.whenItem}>
                    <Check size={15} className={styles.check} aria-hidden="true" />
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className={`${styles.pickCard} ${styles.pickCardUs}`}>
              <h3 className={styles.whenTitle}>When Sendabrief is the better choice</h3>
              <ul className={styles.whenList}>
                {c.ourStrengths.map((s) => (
                  <li key={s} className={styles.whenItem}>
                    <Check size={15} className={styles.check} aria-hidden="true" />
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Side by side</h2>
          <div className={styles.matrixWrap}>
            <table className={styles.matrix}>
              <thead>
                <tr className={styles.matrixHeadRow}>
                  <th scope="col" className={styles.matrixCell}>
                    <span className={styles.srOnly}>Feature</span>
                  </th>
                  <th scope="col" className={styles.matrixCell}>{c.name}</th>
                  <th scope="col" className={styles.matrixCell}>Sendabrief</th>
                </tr>
              </thead>
              <tbody>
                {c.rows.map((row) => (
                  <tr key={row.label} className={styles.matrixRow}>
                    <th scope="row" className={`${styles.matrixCell} ${styles.matrixFeature}`}>
                      {row.label}
                    </th>
                    <td className={styles.matrixCell}>{row.them}</td>
                    <td className={`${styles.matrixCell} ${styles.matrixStrong}`}>
                      {row.us}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <CtaRow location="compare-after-matrix" centered secondary={{ label: "See pricing", href: "/pricing" }} />
        </section>

        {/* Only rendered where the "<competitor> alternatives" query has
            measured demand in Search Console. Naming competitors ahead of
            ourselves is the point: that query wants a list, and a list that
            opens with the author is not one. */}
        {c.alternativesTo && c.alternativesTo.length > 0 && (
          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>
              {c.name} alternatives worth considering
            </h2>
            <div className={styles.faqList}>
              {c.alternativesTo.map((alt) => (
                <div key={alt.name} className={styles.faqItem}>
                  <p className={styles.faqQ}>{alt.name}</p>
                  <p className={styles.faqA}>{alt.why}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Questions people actually ask</h2>
          <div className={styles.faqList}>
            {c.faqs.map((f) => (
              <div key={f.q} className={styles.faqItem}>
                <p className={styles.faqQ}>{f.q}</p>
                <p className={styles.faqA}>{f.a}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="compare-related" className={styles.related}>
          <h2 className={styles.sectionTitle}>Other comparisons</h2>
          <div className={styles.relatedGrid}>
            {others.map((o) => (
              <TrackedInternalLink
                key={o.slug}
                href={`/compare/${o.slug}`}
                component="compare-related-grid"
                className={styles.relatedLink}
              >
                Sendabrief vs {o.name}
              </TrackedInternalLink>
            ))}
            <Link href="/alternatives" className={styles.relatedLink}>
              All alternatives
            </Link>
          </div>

          {/* Refusing a term we cannot serve, PLAYBOOK section 2 move four.
              These pages keep drawing impressions on comparisons between two
              other tools, where a page that is actually about those two ranks
              better. Saying so, with the query as the anchor text, is the only
              consolidation signal we control. */}
          {c.defersTo && c.defersTo.length > 0 && (
            <div className={styles.deferNote}>
              {c.defersTo.map((d) => (
                <p key={d.href}>
                  Comparing {d.label}? {d.why}{" "}
                  <TrackedInternalLink
                    href={d.href}
                    component="compare-defers-to"
                    className={styles.deferLink}
                  >
                    Read {d.label}
                  </TrackedInternalLink>
                </p>
              ))}
            </div>
          )}
        </section>

        {/* Sourcing is stated rather than implied. These pages make specific
            claims about another company's pricing and gating, so the date and
            the origin of the numbers belong on the page. */}
        <p className={styles.sourceNote}>
          Every {c.name} detail on this page was checked against{" "}
          <TrackedOutbound href={c.theirUrl}>their own site</TrackedOutbound>{" "}
          in August 2026. Pricing and packaging change, so verify anything that
          matters to your decision before you buy. Found something out of date?
          Email support@sendabrief.com and we will correct it.
        </p>
      </main>

      <PublicFooter />
      <CompareExitPopup competitorName={c.name} />
    </>
  );
}
