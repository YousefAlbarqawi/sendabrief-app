import type { JSX } from "react";
import { PageBackground } from "@/components/PageBackground";
import { PublicNav } from "@/components/PublicNav";
import { PublicFooter } from "@/components/PublicFooter";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { PageAnalytics } from "@/components/PageAnalytics";
import { TrackedInternalLink } from "@/components/TrackedInternalLink";
import { TrackedCtaLink } from "@/components/TrackedCtaLink";
import {
  JsonLd,
  buildBreadcrumbSchema,
  buildFaqSchema,
} from "@/components/JsonLd";
import type { Versus } from "@/lib/versus-data";
import styles from "./VersusPage.module.css";

/**
 * Renderer for a third-party comparison, where neither tool is ours.
 *
 * The layout puts the verdict first, then what the two tools share, then the one
 * difference that decides it. That order is deliberate: these pages are searched
 * by someone mid-decision who wants an answer, not a feature matrix, and leading
 * with sameness stops the page inventing distinctions to justify itself.
 *
 * Our own product appears once, near the bottom, inside a visibly separated
 * aside. It is not in the comparison table and it never wins a row. The ranking
 * advantage these pages have over vendor pages comes entirely from not being
 * about us, so burying a pitch in the middle would spend the only asset they
 * have.
 */

interface VersusPageProps {
  data: Versus;
}

export function VersusPage({ data }: VersusPageProps): JSX.Element {
  const url = `https://sendabrief.com/compare/${data.slug}`;
  const title = `${data.a.name} vs ${data.b.name}`;

  return (
    <>
      <PageBackground />
      <PageAnalytics pageType="comparison" />
      <JsonLd
        data={[
          buildBreadcrumbSchema([
            { name: "Home", url: "https://sendabrief.com" },
            { name: "Compare", url: "https://sendabrief.com/alternatives" },
            { name: title, url },
          ]),
          buildFaqSchema(data.faqs),
        ]}
      />

      <PublicNav />

      <main className={styles.main}>
        <Breadcrumbs
          items={[
            { name: "Home", href: "/" },
            { name: "Compare", href: "/alternatives" },
            { name: title, href: `/compare/${data.slug}` },
          ]}
        />

        <header className={styles.header}>
          <h1 className={styles.title}>
            {data.a.name} vs {data.b.name}
          </h1>
          <p className={styles.verdict}>{data.verdict}</p>
        </header>

        <section className={styles.section}>
          <h2 className={styles.h2}>Where they overlap</h2>
          <p className={styles.body}>{data.sameness}</p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.h2}>The difference that decides it</h2>
          <p className={styles.body}>{data.difference}</p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.h2}>Side by side</h2>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">&nbsp;</th>
                  <th scope="col">{data.a.name}</th>
                  <th scope="col">{data.b.name}</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => (
                  <tr key={row.dimension}>
                    <th scope="row" className={styles.dimCell}>
                      {row.dimension}
                    </th>
                    <td>{row.a}</td>
                    <td>{row.b}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className={styles.tableNote}>
            Costs modelled at a team of 30 from each vendor&apos;s published
            pricing in August 2026. Both are priced per seat, so both move with
            headcount. Check directly before buying: tiers change.
          </p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.h2}>Which one to pick</h2>
          <div className={styles.pickGrid}>
            <div className={styles.pickCol}>
              <h3 className={styles.pickTitle}>Choose {data.a.name} if</h3>
              <ul className={styles.pickList}>
                {data.pickA.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
            <div className={styles.pickCol}>
              <h3 className={styles.pickTitle}>Choose {data.b.name} if</h3>
              <ul className={styles.pickList}>
                {data.pickB.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section className={styles.section}>
          <h2 className={styles.h2}>Should you run both?</h2>
          <p className={styles.body}>{data.together}</p>
        </section>

        {/* Visible FAQs. FAQPage schema is emitted above and marking up content
            that is not on the page violates Google's guidelines. */}
        <section className={styles.section}>
          <h2 className={styles.h2}>Questions</h2>
          <dl className={styles.faqs}>
            {data.faqs.map((f) => (
              <div key={f.q} className={styles.faq}>
                <dt className={styles.faqQ}>{f.q}</dt>
                <dd className={styles.faqA}>{f.a}</dd>
              </div>
            ))}
          </dl>
        </section>

        <aside className={styles.disclosure}>
          <h2 className={styles.disclosureTitle}>Disclosure: we make a third option</h2>
          <p className={styles.body}>{data.ourFit}</p>
          <div className={styles.disclosureActions}>
            <TrackedCtaLink
              href="/try"
              location={`versus-${data.slug}-aside`}
              className={styles.disclosureCta}
            >
              Try it free, no signup
            </TrackedCtaLink>
            <TrackedInternalLink
              href="/best-ai-sop-generators"
              component={`versus-${data.slug}`}
              className={styles.disclosureLink}
            >
              See all six compared on price
            </TrackedInternalLink>
          </div>
        </aside>

        <section className={styles.related}>
          <h2 className={styles.h2}>Related comparisons</h2>
          <div className={styles.relatedGrid}>
            <TrackedInternalLink href="/alternatives" component={`versus-${data.slug}-related`}>
              Every SOP tool compared, including who should not use us
            </TrackedInternalLink>
            <TrackedInternalLink href="/best-ai-sop-generators" component={`versus-${data.slug}-related`}>
              Best AI SOP generators, with cost at 30 people
            </TrackedInternalLink>
            <TrackedInternalLink
              href={`/compare/sendabrief-vs-${data.a.name.toLowerCase()}`}
              component={`versus-${data.slug}-related`}
            >
              How {data.a.name} compares with Sendabrief
            </TrackedInternalLink>
            <TrackedInternalLink
              href={`/compare/sendabrief-vs-${data.b.name.toLowerCase()}`}
              component={`versus-${data.slug}-related`}
            >
              How {data.b.name} compares with Sendabrief
            </TrackedInternalLink>
          </div>
        </section>
      </main>

      <PublicFooter />
    </>
  );
}
