import type { Metadata } from "next";
import type { JSX } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, Minus } from "lucide-react";
import { PageBackground } from "@/components/PageBackground";
import { PublicNav } from "@/components/PublicNav";
import { PublicFooter } from "@/components/PublicFooter";
import { CtaRow } from "@/components/home/CtaRow";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { PageAnalytics } from "@/components/PageAnalytics";
import { JsonLd, buildFaqSchema, buildBreadcrumbSchema } from "@/components/JsonLd";
import { INDUSTRIES, getIndustry } from "@/lib/industries-data";
import { getTemplate } from "@/lib/templates-data";
import styles from "../industries.module.css";
import { TrackedInternalLink } from "@/components/TrackedInternalLink";
import { IndustriesExitPopup } from "../IndustriesExitPopup";

/**
 * One page per industry. See `industries-data.ts` for how each entry is kept
 * grounded in real templates and a real creation method.
 */

interface PageProps {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams(): Array<{ slug: string }> {
  return INDUSTRIES.map((i) => ({ slug: i.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const i = getIndustry(slug);
  if (!i) return {};

  const url = `https://sendabrief.com/industries/${i.slug}`;
  return {
    title: i.metaTitle,
    description: i.metaDescription,
    alternates: { canonical: url },
    openGraph: { title: i.metaTitle, description: i.metaDescription, url, type: "article" },
    twitter: { title: i.metaTitle, description: i.metaDescription },
  };
}

export default async function IndustryPage({ params }: PageProps): Promise<JSX.Element> {
  const { slug } = await params;
  const industry = getIndustry(slug);
  if (!industry) notFound();

  const url = `https://sendabrief.com/industries/${industry.slug}`;
  const others = INDUSTRIES.filter((o) => o.slug !== industry.slug);
  const templates = industry.templates
    .map((templateSlug) => getTemplate(templateSlug))
    .filter((t): t is NonNullable<typeof t> => t !== undefined);

  return (
    <>
      <JsonLd
        data={[
          buildBreadcrumbSchema([
            { name: "Home", url: "https://sendabrief.com" },
            { name: "Industries", url: "https://sendabrief.com/industries" },
            { name: industry.name, url },
          ]),
          buildFaqSchema(industry.faqs),
        ]}
      />
      <PageBackground />
      <PublicNav />

      <PageAnalytics pageType="industry" />
      <main>
        <Breadcrumbs
          items={[
            { name: "Home", href: "/" },
            { name: "Industries", href: "/industries" },
            { name: industry.name },
          ]}
        />

        <section className={styles.hero}>
          <span className={styles.eyebrow}>{industry.name}</span>
          <h1 className={styles.title}>{industry.h1}</h1>
          {industry.subhead && <p className={styles.subhead}>{industry.subhead}</p>}
        </section>

        <div className={styles.intro}>
          <p>{industry.intro}</p>
        </div>

        <section className={`${styles.section} ${styles.sectionNarrow}`}>
          <h2 className={styles.sectionTitle}>Where this actually shows up</h2>
          <ul className={styles.specs}>
            {industry.painPoints.map((point) => (
              <li key={point} className={styles.specItem}>
                <Check size={15} className={styles.check} aria-hidden="true" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className={`${styles.section} ${styles.sectionNarrow}`}>
          <h2 className={styles.sectionTitle}>Processes worth documenting first</h2>
          <ul className={styles.specs}>
            {industry.commonProcesses.map((process) => (
              <li key={process} className={styles.specItem}>
                <Check size={15} className={styles.check} aria-hidden="true" />
                <span>{process}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className={`${styles.section} ${styles.sectionNarrow}`}>
          <h2 className={styles.sectionTitle}>The best way in</h2>
          <div className={styles.methodPanel}>
            <span className={styles.methodLabel}>Recommended method</span>
            <p className={styles.methodTitle}>{industry.recommendedMethod.label}</p>
            <p className={styles.methodWhy}>{industry.recommendedMethod.why}</p>
            <TrackedInternalLink
              href={`/solutions/${industry.recommendedMethod.slug}`}
              component="industry-recommended-method"
              className={styles.relatedLink}
            >
              See how it works
            </TrackedInternalLink>
          </div>
          <CtaRow location="industry-after-method" centered secondary={{ label: "See pricing", href: "/pricing" }} />
        </section>

        {templates.length > 0 && (
          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>Free templates for {industry.name.toLowerCase()}</h2>
            <div className={styles.cardGrid}>
              {templates.map((t) => (
                <Link key={t.slug} href={`/templates/${t.slug}`} className={styles.card}>
                  <span className={styles.cardTitle}>{t.title}</span>
                  <span className={styles.cardText}>{t.why}</span>
                </Link>
              ))}
            </div>
          </section>
        )}

        <section className={styles.section}>
          <div className={styles.twoCol}>
            <div className={styles.panel}>
              <h2 className={styles.panelTitle}>Where this is not the right fit</h2>
              <ul className={styles.panelList}>
                {industry.notIdealIf.map((n) => (
                  <li key={n} className={styles.panelItem}>
                    <Minus size={15} className={styles.limitIcon} aria-hidden="true" />
                    <span>{n}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section className={`${styles.section} ${styles.sectionNarrow}`}>
          <h2 className={styles.sectionTitle}>Questions</h2>
          <div className={styles.faqList}>
            {industry.faqs.map((f) => (
              <div key={f.q} className={styles.faqItem}>
                <p className={styles.faqQ}>{f.q}</p>
                <p className={styles.faqA}>{f.a}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="industry-related" className={styles.related}>
          <h2 className={styles.sectionTitle}>Other industries</h2>
          <div className={styles.relatedGrid}>
            {others.map((o) => (
              <TrackedInternalLink
                key={o.slug}
                href={`/industries/${o.slug}`}
                component="industry-related-grid"
                className={styles.relatedLink}
              >
                {o.name}
              </TrackedInternalLink>
            ))}
          </div>
        </section>
      </main>

      <PublicFooter />
      <IndustriesExitPopup scrollTargetId="industry-related" />
    </>
  );
}
