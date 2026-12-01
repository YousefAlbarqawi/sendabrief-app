import type { Metadata } from "next";
import type { JSX } from "react";
import { notFound } from "next/navigation";
import { Check, Minus } from "lucide-react";
import { PageBackground } from "@/components/PageBackground";
import { PublicNav } from "@/components/PublicNav";
import { PublicFooter } from "@/components/PublicFooter";
import { CtaRow } from "@/components/home/CtaRow";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { PageAnalytics } from "@/components/PageAnalytics";
import {
  JsonLd,
  buildFaqSchema,
  buildBreadcrumbSchema,
  buildHowToSchema,
  chromeExtensionSchema,
} from "@/components/JsonLd";
import { ChromeStoreCta } from "@/components/ChromeStoreCta";
import { SOLUTIONS, getSolution } from "@/lib/solutions-data";
import styles from "../solutions.module.css";
import { TrackedInternalLink } from "@/components/TrackedInternalLink";

/**
 * One page per creation method. Targets input-specific intent, where the search
 * query maps directly onto a real capability.
 *
 * The "where this is not the right fit" panel is given the same visual weight
 * as "best for", deliberately. Someone who only discovers a constraint after
 * signing up churns and asks for a refund; someone who reads it here either
 * picks a different method or trusts the rest of the page. It is also the part
 * an answer engine can quote to correctly scope what the product does, which
 * beats being described inaccurately.
 *
 * Data and its sourcing rules live in `src/lib/solutions-data.ts`.
 */

interface PageProps {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams(): Array<{ slug: string }> {
  return SOLUTIONS.map((s) => ({ slug: s.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const s = getSolution(slug);
  if (!s) return {};

  const url = `https://sendabrief.com/solutions/${s.slug}`;
  return {
    title: s.metaTitle,
    description: s.metaDescription,
    alternates: { canonical: url },
    openGraph: { title: s.metaTitle, description: s.metaDescription, url, type: "article" },
    twitter: { title: s.metaTitle, description: s.metaDescription },
  };
}

export default async function SolutionPage({ params }: PageProps): Promise<JSX.Element> {
  const { slug } = await params;
  const s = getSolution(slug);
  if (!s) notFound();

  const url = `https://sendabrief.com/solutions/${s.slug}`;
  const others = SOLUTIONS.filter((o) => o.slug !== s.slug);
  // Only this method needs something installed, so it is the only page that
  // carries the store CTA and the extension's structured data.
  const isExtensionPage = s.slug === "screen-recording-to-sop";

  return (
    <>
      <JsonLd
        data={[
          buildBreadcrumbSchema([
            { name: "Home", url: "https://sendabrief.com" },
            { name: "How it works", url: "https://sendabrief.com/solutions" },
            { name: s.label, url },
          ]),
          buildHowToSchema({
            name: s.h1,
            description: s.metaDescription,
            steps: s.steps.map((st) => ({ name: st.title, text: st.text })),
          }),
          buildFaqSchema(s.faqs),
          ...(isExtensionPage ? [chromeExtensionSchema] : []),
        ]}
      />
      <PageBackground />
      <PublicNav />

      <PageAnalytics pageType="solution" />
      <main>
        <Breadcrumbs
          items={[
            { name: "Home", href: "/" },
            { name: "How it works", href: "/solutions" },
            { name: s.label },
          ]}
        />

        <section className={styles.hero}>
          <span className={styles.eyebrow}>{s.label}</span>
          <h1 className={styles.title}>{s.h1}</h1>
        </section>

        <div className={styles.intro}>
          <p>{s.intro}</p>
        </div>

        {isExtensionPage && (
          <section className={`${styles.section} ${styles.sectionNarrow}`}>
            <ChromeStoreCta location="solution-screen-recording-intro" />
          </section>
        )}

        <section className={`${styles.section} ${styles.sectionNarrow}`}>
          <h2 className={styles.sectionTitle}>What you actually get</h2>
          <ul className={styles.specs}>
            {s.specs.map((spec) => (
              <li key={spec} className={styles.specItem}>
                <Check size={15} className={styles.check} aria-hidden="true" />
                <span>{spec}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className={`${styles.section} ${styles.sectionNarrow}`}>
          <h2 className={styles.sectionTitle}>How it works</h2>
          <ol className={styles.steps}>
            {s.steps.map((step) => (
              <li key={step.title} className={styles.step}>
                <h3 className={styles.stepTitle}>{step.title}</h3>
                <p className={styles.stepText}>{step.text}</p>
              </li>
            ))}
          </ol>
          <CtaRow location="solution-after-how-it-works" centered secondary={{ label: "See pricing", href: "/pricing" }} />
        </section>

        <section className={styles.section}>
          <div className={styles.twoCol}>
            <div className={styles.panel}>
              <h2 className={styles.panelTitle}>Reach for this when</h2>
              <ul className={styles.panelList}>
                {s.bestFor.map((b) => (
                  <li key={b} className={styles.panelItem}>
                    <Check size={15} className={styles.check} aria-hidden="true" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className={styles.panel}>
              <h2 className={styles.panelTitle}>Where this is not the right fit</h2>
              <ul className={styles.panelList}>
                {s.limits.map((l) => (
                  <li key={l} className={styles.panelItem}>
                    <Minus size={15} className={styles.limitIcon} aria-hidden="true" />
                    <span>{l}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section className={`${styles.section} ${styles.sectionNarrow}`}>
          <h2 className={styles.sectionTitle}>Questions</h2>
          <div className={styles.faqList}>
            {s.faqs.map((f) => (
              <div key={f.q} className={styles.faqItem}>
                <p className={styles.faqQ}>{f.q}</p>
                <p className={styles.faqA}>{f.a}</p>
              </div>
            ))}
          </div>
        </section>

        <section className={styles.related}>
          <h2 className={styles.sectionTitle}>The other four ways in</h2>
          <p className={styles.convergeNote}>
            Whichever way an SOP starts, it lands in the same place: the same
            editor, the same duplicate detection, the same approval gate, and one
            searchable library.
          </p>
          <div className={styles.relatedGrid}>
            {others.map((o) => (
              <TrackedInternalLink
                key={o.slug}
                href={`/solutions/${o.slug}`}
                component="solution-related-grid"
                className={styles.relatedLink}
              >
                {o.label}
              </TrackedInternalLink>
            ))}
          </div>
        </section>
      </main>

      <PublicFooter />
    </>
  );
}
