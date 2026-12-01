import type { Metadata } from "next";
import type { JSX } from "react";
import { Check } from "lucide-react";
import { PageBackground } from "@/components/PageBackground";
import { PublicNav } from "@/components/PublicNav";
import { PublicFooter } from "@/components/PublicFooter";
import { CtaRow } from "@/components/home/CtaRow";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { PageAnalytics } from "@/components/PageAnalytics";
import { JsonLd, buildArticleSchema, buildBreadcrumbSchema, buildFaqSchema } from "@/components/JsonLd";
import {
  HANDBOOK_ADAPTATIONS,
  HANDBOOK_FAQS,
  HANDBOOK_META,
  HANDBOOK_SECTIONS,
  HANDBOOK_WHY,
  type HandbookSection,
} from "@/lib/employee-handbook-data";
import shell from "../templates.module.css";
import styles from "./handbook.module.css";
import { TrackedInternalLink } from "@/components/TrackedInternalLink";
import { TemplatesExitPopup } from "../TemplatesExitPopup";

/**
 * The free employee handbook sample.
 *
 * A static route rather than a `/templates/[slug]` entry, on purpose. The
 * dynamic template page is built for procedures: it renders a trigger, a role
 * on every numbered step, and it emits HowTo structured data from those steps.
 * A handbook has no trigger, is read out of order, and marking its sections up
 * as HowTo steps would be structured-data spam. It gets Article and FAQPage
 * schema instead, which is what it actually is. The reasoning and the demand
 * numbers are recorded at the top of `employee-handbook-data.ts`.
 *
 * It still lives under `/templates/` because that is where a searcher who lands
 * on the hub expects to find it, and the shell styles are shared for the same
 * reason. Next resolves the static segment ahead of `[slug]`, so there is no
 * collision as long as no `TEMPLATES` entry ever takes this slug.
 *
 * The whole handbook is on the page, in full, with no signup and no gate. That
 * is the hub's standing promise and it is also the only thing that makes the
 * page worth linking to.
 */

const URL = `https://sendabrief.com/templates/${HANDBOOK_META.slug}`;

export const metadata: Metadata = {
  title: HANDBOOK_META.metaTitle,
  description: HANDBOOK_META.metaDescription,
  alternates: { canonical: URL },
  // No `images` key on purpose. Next replaces a page-level openGraph object
  // rather than deep-merging it, but the file-based `opengraph-image.tsx` in
  // this segment is still merged in afterwards, which is exactly how the
  // sibling `/templates/[slug]` page gets its card. Setting `images` here would
  // override that file and is the mistake to avoid.
  openGraph: {
    title: HANDBOOK_META.metaTitle,
    description: HANDBOOK_META.metaDescription,
    url: URL,
    type: "article",
  },
  twitter: { title: HANDBOOK_META.metaTitle, description: HANDBOOK_META.metaDescription },
};

function Section({ section }: { section: HandbookSection }): JSX.Element {
  return (
    <section id={section.id} className={styles.hbSection}>
      <div className={styles.hbHead}>
        <span className={styles.hbNum}>{section.n}</span>
        <h2 className={styles.hbTitle}>{section.title}</h2>
      </div>
      <p className={styles.hbPurpose}>{section.purpose}</p>

      {/* The handbook copy itself, visually separated from the advice about it
          so a reader can always tell which is which. */}
      <div className={styles.hbBody}>
        {section.body.map((para) => (
          <p key={para.slice(0, 48)} className={styles.hbPara}>
            {para}
          </p>
        ))}
        {section.clauses?.map((clause) => (
          <div key={clause.heading} className={styles.hbClause}>
            <h3 className={styles.hbClauseHeading}>{clause.heading}</h3>
            <p className={styles.hbClauseText}>{clause.text}</p>
          </div>
        ))}
      </div>

      <div className={styles.decide}>
        <p className={styles.decideTitle}>Decide before you publish this section</p>
        <ul className={styles.decideList}>
          {section.decisions.map((d) => (
            <li key={d.label} className={styles.decideItem}>
              <span className={styles.decideLabel}>{d.label}.</span> {d.note}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export default function EmployeeHandbookPage(): JSX.Element {
  return (
    <>
      <JsonLd
        data={[
          buildBreadcrumbSchema([
            { name: "Home", url: "https://sendabrief.com" },
            { name: "Free templates", url: "https://sendabrief.com/templates" },
            { name: HANDBOOK_META.title, url: URL },
          ]),
          buildArticleSchema({
            url: URL,
            headline: HANDBOOK_META.h1,
            description: HANDBOOK_META.metaDescription,
            datePublished: "2026-08-22",
            about: ["Employee handbook", "Human resources policy", "Employee onboarding"],
            keywords: [
              "employee handbook",
              "employee handbook sample",
              "example of an employee handbook",
              "employee handbook template",
            ],
          }),
          buildFaqSchema(HANDBOOK_FAQS),
        ]}
      />
      <PageBackground />
      <PublicNav />

      <PageAnalytics pageType="employee-handbook" />
      <main>
        <Breadcrumbs
          items={[
            { name: "Home", href: "/" },
            { name: "Free templates", href: "/templates" },
            { name: HANDBOOK_META.title },
          ]}
        />

        <section className={shell.hero}>
          <span className={shell.eyebrow}>Free sample</span>
          <h1 className={shell.title}>{HANDBOOK_META.h1}</h1>
          <p className={shell.subtitle}>
            All 15 sections written out in full, on this page, with the decisions
            you have to make marked in each one. No signup, no email, no file to
            request. It is a starting structure to adapt with your own adviser,
            not legal advice.
          </p>
        </section>

        <div className={shell.why}>
          {HANDBOOK_WHY.map((para) => (
            <p key={para.slice(0, 48)}>{para}</p>
          ))}
        </div>

        <div className={styles.docWrap}>
          <nav className={styles.contents} aria-label="Handbook contents">
            <p className={styles.contentsTitle}>What is in it</p>
            <ol className={styles.contentsList}>
              {HANDBOOK_SECTIONS.map((s) => (
                <li key={s.id} className={styles.contentsItem}>
                  <a href={`#${s.id}`} className={styles.contentsLink}>
                    <span className={styles.contentsNum}>{s.n}</span>
                    <span>{s.title}</span>
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          {HANDBOOK_SECTIONS.map((s) => (
            <Section key={s.id} section={s} />
          ))}

          {/* Said plainly, and said again at the end because this is the one
              claim a handbook template must never make. */}
          <div className={styles.legal}>
            <span className={styles.legalHeading}>This is not legal advice</span>
            Employment law differs by country and often by state, and it changes.
            Nothing on this page is written for any particular jurisdiction, and
            no template can make your handbook compliant. What this gives you is
            a complete structure and full draft wording, so the review with a
            qualified employment adviser starts from a document instead of a
            blank page. Sections 8, 13, and 14 carry nearly all of the legal
            risk. Have those looked at first, for every place you employ people.
          </div>
        </div>

        <section className={shell.section}>
          <h2 className={shell.sectionTitle}>Change these before you use it</h2>
          <div className={shell.panel}>
            <ul className={shell.panelList}>
              {HANDBOOK_ADAPTATIONS.map((a) => (
                <li key={a.slice(0, 40)} className={shell.panelItem}>
                  <Check size={15} className={shell.check} aria-hidden="true" />
                  <span>{a}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className={shell.section}>
          <h2 className={shell.sectionTitle}>Questions people ask about employee handbooks</h2>
          <div className={styles.faqList}>
            {HANDBOOK_FAQS.map((f) => (
              <div key={f.q} className={styles.faqItem}>
                <h3 className={styles.faqQ}>{f.q}</h3>
                <p className={styles.faqA}>{f.a}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="handbook-cta" className={shell.section}>
          <h2 className={shell.sectionTitle}>The procedures a handbook points at</h2>
          <p className={shell.cardText}>
            A handbook sets the rules. It does not tell anyone how to actually
            run onboarding, remove the access of someone who has left, or handle
            an escalation,
            and those are the documents people reach for on the day. Describe one
            of yours out loud, upload the document you already have, or click
            through it once in the browser, and get a first draft with your real
            steps, roles, and systems in it. No account needed to see the result.
          </p>
          <CtaRow
            location="handbook-procedures"
            centered
            secondary={{ label: "All five ways in", href: "/solutions" }}
          />
        </section>

        <section className={shell.related}>
          <p className={shell.relatedTitle}>Related free templates</p>
          <div className={shell.relatedGrid}>
            <TrackedInternalLink
              href="/templates/employee-onboarding-first-week"
              component="handbook-related"
              className={shell.relatedLink}
            >
              Employee onboarding checklist for the first week
            </TrackedInternalLink>
            <TrackedInternalLink
              href="/templates/employee-offboarding-access-removal"
              component="handbook-related"
              className={shell.relatedLink}
            >
              Employee offboarding and access removal
            </TrackedInternalLink>
            <TrackedInternalLink
              href="/templates"
              component="handbook-related"
              className={shell.relatedLink}
            >
              All free templates
            </TrackedInternalLink>
          </div>
        </section>
      </main>

      <PublicFooter />
      <TemplatesExitPopup scrollTargetId="handbook-cta" />
    </>
  );
}
