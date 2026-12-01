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
import { INDUSTRIES } from "@/lib/industries-data";
import { IndustriesExitPopup } from "./IndustriesExitPopup";
import styles from "./industries.module.css";

/**
 * Hub for the industry pages.
 *
 * Retired in `ba176e4` along with the rest of the old marketing surface and
 * never rebuilt, unlike `/solutions` and `/templates`. See
 * `industries-data.ts` for why each entry is grounded in real templates and a
 * real creation method rather than being a generic "SOPs for X" page.
 */

const URL = "https://sendabrief.com/industries";

export const metadata: Metadata = {
  title: "SOPs by industry",
  description:
    "Process documentation by industry: hospitality and restaurants, marketing agencies, manufacturing, and professional services, with real templates for each.",
  alternates: { canonical: URL },
  openGraph: {
    title: "Process documentation, by industry",
    description:
      "The processes that actually recur in your industry, with real free templates and the input method that fits how the knowledge exists today.",
    url: URL,
    type: "website",
  },
};

const FAQS = [
  {
    q: "Is this actually different per industry, or the same product with a different label?",
    a: "Same product, five real creation methods and one governed library either way. What differs is which processes are worth documenting first, which input method fits how that industry's knowledge actually exists, and which free templates are already built for it.",
  },
  {
    q: "My industry is not listed. Does this still work?",
    a: "Yes. These pages cover the industries with the clearest recurring process patterns and the most template coverage so far; the underlying product is not limited to them. Start at /try with any process and see the result.",
  },
  {
    q: "Are the free templates specific to each industry, or generic?",
    a: "Specific. Each industry page links to real templates built for that industry's actual processes, a restaurant opening checklist, a manufacturing work instruction, a client onboarding procedure, not one generic SOP shape relabelled.",
  },
];

export default function IndustriesPage(): JSX.Element {
  return (
    <>
      <JsonLd
        data={[
          buildBreadcrumbSchema([
            { name: "Home", url: "https://sendabrief.com" },
            { name: "Industries", url: URL },
          ]),
          buildItemListSchema({
            url: URL,
            name: "SOPs by industry",
            items: INDUSTRIES.map((i) => ({
              name: i.name,
              url: `https://sendabrief.com/industries/${i.slug}`,
            })),
          }),
          buildFaqSchema(FAQS),
        ]}
      />
      <PageBackground />
      <PublicNav />

      <PageAnalytics pageType="hub-industries" />
      <main>
        <Breadcrumbs items={[{ name: "Home", href: "/" }, { name: "Industries" }]} />

        <section className={styles.hero}>
          <span className={styles.eyebrow}>By industry</span>
          <h1 className={styles.title}>
            The process your industry already runs on, written down
          </h1>
          <p className={styles.subtitle}>
            Different industries lose process knowledge in different ways: a
            spoken handover, an old policy PDF, a screen nobody explained
            properly. Pick the one closest to your business.
          </p>
        </section>

        <section className={styles.section}>
          <div className={styles.cardGrid}>
            {INDUSTRIES.map((i) => (
              <Link
                key={i.slug}
                href={`/industries/${i.slug}`}
                className={styles.card}
              >
                <span className={styles.cardTitle}>{i.name}</span>
                <span className={styles.cardText}>{i.intro}</span>
              </Link>
            ))}
          </div>
        </section>

        <section className={`${styles.section} ${styles.sectionNarrow}`}>
          <h2 className={styles.sectionTitle}>One product underneath all of it</h2>
          <p className={styles.sectionIntro}>
            Whichever industry you are in, the same five creation methods and
            the same governed library sit underneath: draft, review, approve,
            and a scheduled check so a procedure does not quietly go stale
            once it is live.
          </p>
          <CtaRow location="industries-hub" centered secondary={{ label: "See pricing", href: "/pricing" }} />
        </section>

        <section id="industries-faq" className={`${styles.section} ${styles.sectionNarrow}`}>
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
      <IndustriesExitPopup scrollTargetId="industries-faq" />
    </>
  );
}
