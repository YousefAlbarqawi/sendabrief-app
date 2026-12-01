import type { Metadata } from "next";
import type { JSX } from "react";
import Link from "next/link";
import { PageBackground } from "@/components/PageBackground";
import { PublicNav } from "@/components/PublicNav";
import { PublicFooter } from "@/components/PublicFooter";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { PageAnalytics } from "@/components/PageAnalytics";
import {
  JsonLd,
  buildBreadcrumbSchema,
  buildFaqSchema,
  buildHowToSchema,
  buildWebApplicationSchema,
} from "@/components/JsonLd";
import { FormatBuilder } from "./FormatBuilder";
import { FORMAT_SECTIONS, FORMAT_FAQS } from "./format-builder-data";
import styles from "./tool.module.css";
import { TrackedCtaLink } from "@/components/TrackedCtaLink";
import { SopFormatExitPopup } from "./SopFormatExitPopup";

/**
 * Free SOP format tool.
 *
 * Chosen from data, not instinct. The corpus has **zero** queries for "sop
 * calculator", "sop checker", or "sop converter", so those tools would have been
 * built for demand that does not exist. The format cluster has roughly 25
 * both-engine queries ("sop format", "standard operating procedure format", "sop
 * format in word", "sop format template", "sop format example").
 *
 * That intent is half informational and half practical, so the page answers the
 * question with a real breakdown of the parts, then produces a Word file.
 * Answering without producing the file would miss the "in word" half; producing
 * the file without answering would miss the "what is an sop format" half.
 *
 * The breakdown below is the builder's own field list, one card per field in
 * the order the builder collects them, so the explanation and the tool never
 * describe different formats. Adding a field to the builder means adding a
 * section to `FORMAT_SECTIONS` and a checklist entry, which share the `#part-N`
 * anchors.
 */

const URL = "https://sendabrief.com/tools/sop-format";

export const metadata: Metadata = {
  title: "SOP format: the 10 parts, plus a free builder",
  description:
    "The 10 parts an SOP format needs: trigger, roles, numbered steps, decision branches, step detail, definitions, owner. Build one free, no signup.",
  alternates: { canonical: URL },
  openGraph: {
    title: "SOP format: the 10 parts, plus a free builder",
    description:
      "The ten parts every followable SOP needs, with examples and the mistake people make on each. Build one and download it as Word or PDF, free.",
    url: URL,
    type: "website",
    // Next.js replaces the whole `openGraph` object rather than merging it, so
    // `images` has to be restated here or the page ships with no og:image at
    // all. Points at the root card since this page has no bespoke one.
    images: ["/opengraph-image"],
  },
};

export default function SopFormatToolPage(): JSX.Element {
  return (
    <>
      <JsonLd
        data={[
          buildBreadcrumbSchema([
            { name: "Home", url: "https://sendabrief.com" },
            { name: "Free tools", url: "https://sendabrief.com/tools" },
            { name: "SOP format", url: URL },
          ]),
          buildWebApplicationSchema({
            name: "Free SOP format builder",
            url: URL,
            description:
              "Build a standard operating procedure in the correct format, with a trigger, roles, numbered steps, step timing, step detail, decision branches, and definitions, then download it as a Word document or a PDF.",
            features: [
              "No account or email required",
              "Trigger, roles, and numbered steps",
              "Step-level timing and detail for exceptions and thresholds",
              "If/then decision branches routing to specific steps",
              "Acronym definitions, owner, and review cadence",
              "Word (.docx) download",
              "PDF download",
            ],
          }),
          buildFaqSchema(FORMAT_FAQS),
          buildHowToSchema({
            name: "How to format an SOP",
            description:
              "The ten parts a followable SOP needs, in the order they belong in the document: title, description, trigger, roles, numbered steps, step timing, decision branches, step detail, definitions, and the owner and review date.",
            steps: FORMAT_SECTIONS.map((s) => ({ name: s.name, text: s.what })),
          }),
        ]}
      />
      <PageBackground />
      <PublicNav />

      <PageAnalytics pageType="tool-sop-format" />
      <main>
        <Breadcrumbs
          items={[
            { name: "Home", href: "/" },
            { name: "Free tools", href: "/tools" },
            { name: "SOP format" },
          ]}
        />

        <section className={styles.hero}>
          <span className={styles.eyebrow}>Free tool</span>
          <h1 className={styles.title}>SOP format</h1>
          <p className={styles.subtitle}>
            There is no official SOP format, but there is a functional one: a
            reader has to know when the procedure applies, who does what, in what
            order, and what to do at each point where the path forks. Here are
            the ten parts that produce that, in a builder that writes them the
            way Sendabrief itself does, and gives you the result as a PDF or
            Word document.
          </p>
        </section>

        {/* Builder first. Someone arriving from "sop format in word" wants the
            artifact; someone arriving from "what is an sop format" scrolls to
            the breakdown below. Putting the explanation first would serve only
            the second group. */}
        <section className={`${styles.section} ${styles.builderSection}`}>
          <FormatBuilder />
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>
            The ten parts the builder writes, and what each is for
          </h2>
          <div className={styles.sectionGrid}>
            {FORMAT_SECTIONS.map((s, i) => (
              <div key={s.name} id={`part-${i + 1}`} className={styles.sectionCard}>
                <span className={styles.sectionNum}>{i + 1}</span>
                <h3 className={styles.sectionCardTitle}>{s.name}</h3>
                <p className={styles.sectionWhat}>{s.what}</p>
                <p className={styles.sectionWhy}>{s.why}</p>
                <p className={styles.sectionExample}>
                  <span className={styles.exampleLabel}>Example</span>
                  {s.example}
                </p>
                <p className={styles.sectionMistake}>
                  <span className={styles.mistakeLabel}>Common mistake</span>
                  {s.mistake}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Questions about SOP format</h2>
          <div className={styles.faqList}>
            {FORMAT_FAQS.map((f) => (
              <div key={f.q} className={styles.faqItem}>
                <p className={styles.faqQ}>{f.q}</p>
                <p className={styles.faqA}>{f.a}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="sop-format-closing" className={styles.section}>
          <h2 className={styles.sectionTitle}>Faster than filling in a form</h2>
          <p className={styles.closing}>
            This builder is manual entry, which is the right tool when you already
            know what the procedure says. If you do not, it is quicker to click
            through the process once in your browser, or describe it out loud for
            two minutes, and have the steps written for you. That works with no
            account either.
          </p>
          <div className={styles.closingLinks}>
            <TrackedCtaLink href="/try" location="tool-sop-format-closer" className={styles.primaryLink}>
              Generate an SOP from a recording or a description
            </TrackedCtaLink>
            <Link href="/templates" className={styles.secondaryLink}>
              Or start from a finished template
            </Link>
          </div>
        </section>
      </main>

      <PublicFooter />
      <SopFormatExitPopup />
    </>
  );
}
