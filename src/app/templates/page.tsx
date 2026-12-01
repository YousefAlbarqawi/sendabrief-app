import type { Metadata } from "next";
import type { JSX } from "react";
import Link from "next/link";
import { FileDown, FileText } from "lucide-react";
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
import { TEMPLATES } from "@/lib/templates-data";
import styles from "./templates.module.css";
import { TemplatesExitPopup } from "./TemplatesExitPopup";

const URL = "https://sendabrief.com/templates";

/**
 * Metadata rewritten 2026-08-22 to match the searcher's language rather than
 * paraphrase it, following the pattern that moved /blog/what-is-an-sop 47.7
 * positions (PLAYBOOK.md section 2).
 *
 * The old title ("Free SOP templates and examples") and the old h1 ("SOP
 * templates that are actually finished") were a good claim that matched no
 * query anyone types, and the page had 13 impressions in 90 days as a result.
 * The Word and PDF exports have shipped all along at
 * `/templates/[slug]/download` and `/download/pdf`, and "Word" appeared eight
 * times in the body and zero times in the title or description.
 *
 * Targets, DataForSEO 2026-08-20, one shared Google bucket rather than five
 * separate opportunities: `standard operating procedure template word` 14,800/mo
 * KD 3, `sop templates word` 14,800/mo KD 0, `standard operating procedure
 * document template` 14,800/mo KD 0, `sop template ms word` 720/mo KD 3,
 * `sop template microsoft word` 720/mo KD 10.
 *
 * The unambiguous "standard operating procedure template" phrasing is used in
 * preference to the bare "sop template": identical volume, and it sidesteps the
 * Statement of Purpose collision the acronym carries.
 */
export const metadata: Metadata = {
  title: "Standard operating procedure template (Word)",
  description:
    "Twenty complete standard operating procedure templates. Take any of them as a Word (.docx) or PDF file: no signup, no email capture, no download gate.",
  alternates: { canonical: URL },
  openGraph: {
    title: "Standard operating procedure templates in Word and PDF",
    description:
      "Complete procedures with triggers, roles, numbered steps, and the decision branches most templates leave out. Word and PDF, ungated.",
    url: URL,
    type: "website",
  },
};

const FAQS = [
  {
    q: "Are these templates really free?",
    a: "Yes. Every template is on the page in full, with no signup, no email capture, and no download gate. Copy them, download them, and adapt them.",
  },
  {
    q: "Can I download these as a Word document?",
    a: "Yes. Every template has a Word (.docx) download and a PDF download on its own page, and both are ungated. The Word file is the editable one, so it is the one to take if you are adapting the procedure to your own systems and job titles. The PDF is the copy you hand to a shift lead, an auditor, or a new starter.",
  },
  {
    q: "What makes these different from other SOP templates?",
    a: "Two things. They are complete procedures rather than blank frameworks, so each one has a real trigger, named roles, and specific steps. And they include decision branches, which is the part most templates omit and the part that decides whether a procedure is still followable at the point the process forks.",
  },
  {
    q: "Can I use these as compliance documentation?",
    a: "Not as they are. They are starting points written to be adapted. A procedure touching access control, money, or customer data needs to match how your business actually operates and whatever rules apply to you, so treat these as a first draft to edit rather than a policy to adopt.",
  },
  {
    q: "How do I turn one of these into my own version?",
    a: "You can copy it and edit it by hand. Faster is to describe your own version of the process out loud or click through it once, and get a first draft with your real steps, systems, and roles in it. That works at /try with no account.",
  },
];

export default function TemplatesIndexPage(): JSX.Element {
  return (
    <>
      <JsonLd
        data={[
          buildBreadcrumbSchema([
            { name: "Home", url: "https://sendabrief.com" },
            { name: "Free templates", url: URL },
          ]),
          buildItemListSchema({
            url: URL,
            name: "Free standard operating procedure templates in Word and PDF",
            items: TEMPLATES.map((t) => ({
              name: t.title,
              url: `https://sendabrief.com/templates/${t.slug}`,
            })),
          }),
          buildFaqSchema(FAQS),
        ]}
      />
      <PageBackground />
      <PublicNav />

      <PageAnalytics pageType="hub-templates" />
      <main>
        <Breadcrumbs items={[{ name: "Home", href: "/" }, { name: "Free templates" }]} />

        <section className={styles.hero}>
          <span className={styles.eyebrow}>Free templates</span>
          <h1 className={styles.title}>
            Free standard operating procedure templates in Word and PDF
          </h1>
          <p className={styles.subtitle}>
            Most free SOP templates are an empty table with the word
            &quot;Step&quot; at the top. These are complete procedures with a
            trigger, named roles, specific steps, and the decision branches that
            keep them followable when the process forks. Nothing gated.
          </p>

          {/* The format stated before the fold, not only on the detail pages.
              The download routes are per template, so there is nothing honest
              to link to from the hub: these are labels, not buttons, and the
              note says where the file actually is. */}
          <div className={styles.formatRow}>
            <span className={styles.formatChip}>
              <FileDown size={15} aria-hidden="true" />
              Word (.docx)
            </span>
            <span className={styles.formatChip}>
              <FileText size={15} aria-hidden="true" />
              PDF
            </span>
            <span className={styles.formatNote}>
              Open any template below and take the file. No signup, no email
              capture, no download gate.
            </span>
          </div>
        </section>

        <div className={styles.grid}>
          {/* The employee handbook is a static route, not a TEMPLATES entry,
              because it is a reference document rather than a procedure (see
              the header of src/lib/employee-handbook-data.ts). It therefore has
              to be listed by hand, and it goes first: the cluster behind it is
              the largest unclaimed one in the corpus at 21,700/mo, median KD 5
              (DataForSEO 2026-08-20). Its meta line reads differently from the
              rest on purpose, since it has sections rather than steps and no
              file download. */}
          <Link href="/templates/employee-handbook" className={styles.card}>
            <span className={styles.cardTitle}>Employee handbook sample</span>
            <span className={styles.cardText}>
              A full-length handbook written out in plain language, from the
              welcome page to the acknowledgement, with the decisions you have to
              make marked in every section. The structure is the reusable part.
              Anything touching pay, leave, or dismissal needs an employment
              adviser where your people actually work.
            </span>
            <span className={styles.cardMeta}>
              15 sections · Read in full on the page · Not legal advice
            </span>
          </Link>
          {TEMPLATES.map((t) => (
            <Link
              key={t.slug}
              href={`/templates/${t.slug}`}
              className={styles.card}
            >
              <span className={styles.cardTitle}>{t.title}</span>
              <span className={styles.cardText}>{t.why}</span>
              <span className={styles.cardMeta}>
                {t.steps.length} steps ·{" "}
                {t.steps.filter((s) => s.branches && s.branches.length > 0).length}{" "}
                decision points · Word or PDF
              </span>
            </Link>
          ))}
        </div>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Or skip the copy and paste</h2>
          <p className={styles.cardText}>
            A template still has to be rewritten to match your systems, your
            thresholds, and your job titles. If you would rather start from your
            own process than someone else&apos;s, describe it out loud or click
            through it once and get a first draft with your real details in it.
            No account needed to see the output.
          </p>
          <CtaRow location="templates-hub" centered secondary={{ label: "All five ways in", href: "/solutions" }} />
        </section>

        <section id="templates-faq" className={styles.section}>
          <h2 className={styles.sectionTitle}>Questions</h2>
          <div className={styles.panel}>
            {FAQS.map((f) => (
              <div key={f.q} style={{ marginBottom: "1.25rem" }}>
                <p className={styles.stepText}>{f.q}</p>
                <p className={styles.stepDetail}>{f.a}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <PublicFooter />
      <TemplatesExitPopup scrollTargetId="templates-faq" />
    </>
  );
}
