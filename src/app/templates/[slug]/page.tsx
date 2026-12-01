import type { Metadata } from "next";
import type { JSX } from "react";
import { notFound } from "next/navigation";
import { Check } from "lucide-react";
import { PageBackground } from "@/components/PageBackground";
import { PublicNav } from "@/components/PublicNav";
import { PublicFooter } from "@/components/PublicFooter";
import { CtaRow } from "@/components/home/CtaRow";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { PageAnalytics } from "@/components/PageAnalytics";
import { TrackedDownload } from "@/components/TrackedDownload";
import { JsonLd, buildHowToSchema, buildBreadcrumbSchema } from "@/components/JsonLd";
import { TEMPLATES, getTemplate, type TemplateStep } from "@/lib/templates-data";
import styles from "../templates.module.css";
import { TrackedInternalLink } from "@/components/TrackedInternalLink";
import { TemplatesExitPopup } from "../TemplatesExitPopup";

/**
 * A single free SOP template, rendered as an actual procedure.
 *
 * The rendered document is the entire value of the page, so it gets the visual
 * treatment rather than the marketing copy around it. Decision branches are
 * rendered explicitly because they are the part almost every free template
 * omits, and the part that determines whether a procedure is still followable
 * at the point where it forks.
 *
 * HowTo schema is emitted from the real steps, which is legitimate here: the
 * page genuinely is a step-by-step procedure, not a product page wearing HowTo
 * markup.
 */

interface PageProps {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams(): Array<{ slug: string }> {
  return TEMPLATES.map((t) => ({ slug: t.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const t = getTemplate(slug);
  if (!t) return {};

  const url = `https://sendabrief.com/templates/${t.slug}`;
  return {
    title: t.metaTitle,
    description: t.metaDescription,
    alternates: { canonical: url },
    openGraph: { title: t.metaTitle, description: t.metaDescription, url, type: "article" },
    twitter: { title: t.metaTitle, description: t.metaDescription },
  };
}

function branchTargetLabel(target: number | null): string {
  return target === null ? "the procedure ends" : `go to step ${target}`;
}

function StepItem({ step }: { step: TemplateStep }): JSX.Element {
  return (
    <li className={styles.step}>
      <span className={styles.stepNum}>{step.n}</span>
      <div className={styles.stepBody}>
        <p className={styles.stepText}>{step.text}</p>
        <p className={styles.stepRole}>{step.role}</p>
        {step.due && <p className={styles.stepDue}>Timing: {step.due}</p>}
        {step.detail && <p className={styles.stepDetail}>{step.detail}</p>}
        {step.branches && step.branches.length > 0 && (
          <div className={styles.branches}>
            {step.branches.map((b) => (
              <p key={b.label} className={styles.branch}>
                <span className={styles.branchLabel}>{b.label}:</span>{" "}
                <span className={styles.branchTarget}>{branchTargetLabel(b.targetStep)}</span>
              </p>
            ))}
          </div>
        )}
      </div>
    </li>
  );
}

export default async function TemplatePage({ params }: PageProps): Promise<JSX.Element> {
  const { slug } = await params;
  const t = getTemplate(slug);
  if (!t) notFound();

  const url = `https://sendabrief.com/templates/${t.slug}`;
  const others = TEMPLATES.filter((o) => o.slug !== t.slug);

  return (
    <>
      <JsonLd
        data={[
          buildBreadcrumbSchema([
            { name: "Home", url: "https://sendabrief.com" },
            { name: "Free templates", url: "https://sendabrief.com/templates" },
            { name: t.title, url },
          ]),
          buildHowToSchema({
            name: t.title,
            description: t.metaDescription,
            steps: t.steps.map((s) => ({
              name: `Step ${s.n}`,
              text: s.detail ? `${s.text} ${s.detail}` : s.text,
            })),
          }),
        ]}
      />
      <PageBackground />
      <PublicNav />

      <PageAnalytics pageType="template" />
      <main>
        <Breadcrumbs
          items={[
            { name: "Home", href: "/" },
            { name: "Free templates", href: "/templates" },
            { name: t.title },
          ]}
        />

        <section className={styles.hero}>
          <span className={styles.eyebrow}>Free template</span>
          <h1 className={styles.title}>{t.title}</h1>
          {/* The procedure's own description, the same line the downloaded file
              carries under its title. Distinct from `why` below, which argues
              for the procedure rather than describing it. */}
          <p className={styles.description}>{t.description}</p>
        </section>

        <div className={styles.why}>
          <p>{t.why}</p>
        </div>

        {/* The keyword data shows "template word" and "template excel" intent on
            both engines, so the file is offered before the procedure rather than
            after it. Deliberately ungated: no email, no signup. Gating it would
            remove the reason anyone would link to this page. */}
        <div className={styles.downloadRow}>
          <TrackedDownload
            slug={t.slug}
            stepCount={t.steps.length}
            className={styles.downloadBtn}
            secondaryClassName={styles.downloadBtnSecondary}
          />
          <span className={styles.downloadNote}>
            No email, no signup. {t.steps.length} steps. Take the PDF to hand
            out, or the Word file to edit.
          </span>
        </div>

        <section className={styles.section}>
          <div className={styles.doc}>
            <div className={styles.metaBlock}>
              <div>
                <span className={styles.metaLabel}>Trigger</span>
                <p className={styles.metaValue}>{t.trigger}</p>
              </div>
            </div>

            <ol className={styles.steps}>
              {t.steps.map((step) => (
                <StepItem key={step.n} step={step} />
              ))}
            </ol>

            {/* Roles and review cadence close the document, in the order the
                downloaded file uses. Reading them before the steps told nobody
                anything; read after, the roles are a checklist of who has to
                agree to this, and the cadence is the commitment that stops it
                going stale. */}
            <div className={styles.metaBlockEnd}>
              <div>
                <span className={styles.metaLabel}>Roles involved</span>
                <div className={styles.roleChips}>
                  {t.roles.map((r) => (
                    <span key={r} className={styles.roleChip}>
                      {r}
                    </span>
                  ))}
                </div>
              </div>
              <div>
                <span className={styles.metaLabel}>Review cadence</span>
                <p className={styles.metaValue}>{t.reviewCadence}</p>
              </div>
            </div>
          </div>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Change these before you use it</h2>
          <div className={styles.panel}>
            <ul className={styles.panelList}>
              {t.adaptations.map((a) => (
                <li key={a} className={styles.panelItem}>
                  <Check size={15} className={styles.check} aria-hidden="true" />
                  <span>{a}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Said plainly. A procedure touching access control or money that is
            copied unadapted is worse than no procedure, and pretending
            otherwise to seem more useful would be the same overclaiming this
            rebuild exists to remove. */}
        <p className={styles.disclaimer}>
          This is a starting point, not compliance advice. It is written to be
          adapted, and a procedure that touches access, money, or customer data
          needs to match how your business actually operates and whatever rules
          apply to you. Use it as a first draft to edit, not a policy to adopt.
        </p>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Make it yours in a couple of minutes</h2>
          <p className={styles.cardText}>
            Rather than retyping this and editing it, describe your own version
            of the process out loud or click through it once, and get a first
            draft with your actual steps, roles, and systems in it. No account
            needed to see the result.
          </p>
          <CtaRow location="template-make-it-yours" centered secondary={{ label: "All five ways in", href: "/solutions" }} />
        </section>

        <section id="template-related" className={styles.related}>
          <p className={styles.relatedTitle}>Other templates</p>
          <div className={styles.relatedGrid}>
            {others.map((o) => (
              <TrackedInternalLink
                key={o.slug}
                href={`/templates/${o.slug}`}
                component="template-related-grid"
                className={styles.relatedLink}
              >
                {o.title}
              </TrackedInternalLink>
            ))}
          </div>
        </section>
      </main>

      <PublicFooter />
      <TemplatesExitPopup scrollTargetId="template-related" />
    </>
  );
}
