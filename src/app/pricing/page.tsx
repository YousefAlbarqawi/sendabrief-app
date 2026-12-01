import Link from "next/link";
import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { PageBackground } from "@/components/PageBackground";
import { PublicNav } from "@/components/PublicNav";
import { PublicFooter } from "@/components/PublicFooter";
import { JsonLd, buildPricingProductSchema, buildFaqSchema, buildBreadcrumbSchema } from "@/components/JsonLd";
import { ComparePlans } from "./ComparePlans";
import styles from "./pricing.module.css";
import { PageAnalytics } from "@/components/PageAnalytics";
import { PricingExitPopup } from "./PricingExitPopup";

export const metadata: Metadata = {
  title: "$49 a month, flat, for your whole team",
  // Under 158 characters so the SERP shows the trial rather than cutting it.
  description: "One flat rate: no per-seat fees, no setup fee, no sales call. Free covers 5 SOPs and review cycles, no card. Pro is $49/month with a 14-day trial.",
  alternates: { canonical: "https://sendabrief.com/pricing" },
  openGraph: {
    title: "Pricing: simple, honest pricing | Sendabrief",
    description: "Flat rates, no per-seat fees, no usage meters. Free plan includes 5 SOPs and scheduled review cycles, no credit card required. Sendabrief Pro is $49/month with a 14-day free trial, unlimited everything.",
    url: "https://sendabrief.com/pricing",
    type: "website",
  },
};

const PLANS = [
  {
    name: "Free",
    price: "$0",
    period: "",
    description: "Try it, no commitment required.",
    features: [
      "5 SOPs saved",
      "1 user",
      "Scheduled review cycles: every SOP can be re-checked on a schedule so it doesn't quietly go out of date",
      "Free Chrome extension: capture a workflow click-by-click, no upgrade required",
      "Plus 4 more ways to create an SOP: describe (text or voice), document upload, meeting recording, or manual",
      "Read-only share links and PDF/Word export, with a small Sendabrief footer credit",
    ],
    cta: "Get started free",
    href: "/try",
    highlight: false,
    note: "No credit card required",
  },
  {
    name: "Sendabrief Pro",
    price: "$49",
    period: "/month",
    description: "Everything, for your whole team.",
    features: [
      "Unlimited SOPs and team members",
      "Same 5 ways to create an SOP as Free, including free screen recording capture",
      "Draft approval workflow, teams & roles, per-SOP access grants",
      "Guest task assignments, tags & folders",
      "Version history and conflict detection",
      "SOP view analytics and translation",
      "Export without the Sendabrief footer, under your own branding",
      "Embeds and white-labelled client portal sharing",
      "API access, webhooks, and priority support",
    ],
    cta: "Start 14-day free trial",
    href: "/signup",
    highlight: true,
    note: "14 days free, then $49/month. Card required, cancel anytime.",
  },
] as const;

const FAQS = [
  {
    q: "Is pricing per seat?",
    a: "Never. Sendabrief Pro is one flat monthly rate of $49, and it covers unlimited members. Your bill is the same with 8 people as with 80, so you never have to decide whether someone is worth a seat. There is also no setup or implementation fee, which is worth checking for when you compare: Trainual's pricing page, for one, states that a one-time $1,000 implementation fee applies on top of the subscription.",
  },
  {
    q: "Can I cancel anytime?",
    a: "Yes. Cancel from your billing settings and you keep access until the end of your billing period. No cancellation fees.",
  },
  {
    q: "Is there a free trial?",
    a: "Yes. Sendabrief Pro comes with a 14-day free trial and full access to every Pro feature. A card is required to start the trial, but nothing is charged until day 14. Cancel before then from your billing settings and you won't be charged at all (cancelling ends your Pro access right away). There's also a Free plan with 5 SOPs that never asks for a card.",
  },
  {
    q: "How can I create an SOP?",
    a: "Five ways, all available on every plan. Capture a workflow click-by-click with the free Sendabrief Chrome extension, which turns every click into an annotated screenshot and transcribes your narration live, and no video is ever recorded. Paste a meeting transcript, or upload the recording file (MP4, MOV, WebM, MP3, M4A, or WAV). Upload a document: PDF, Word (.docx), or PowerPoint (.pptx). Describe it by typing a prompt or rough notes, or hit the mic and talk it through instead. Or write it manually in the rich-text editor.",
  },
  {
    q: "What counts as an SOP?",
    a: "Each SOP you create counts once toward your plan's lifetime total, whether or not you later delete it. Editing an existing SOP doesn't count again.",
  },
  {
    q: "Do I get more than one workspace?",
    a: "Every account has exactly one workspace, on Free and Pro alike, and that's not a paid upgrade. What Sendabrief Pro adds is unlimited team members inside that workspace, plus optional internal Teams so you can control which SOPs each group can see.",
  },
  {
    q: "What payment methods do you accept?",
    a: "All major credit and debit cards via Lemon Squeezy, our payment processor.",
  },
  {
    q: "Do you offer refunds?",
    a: "The 14-day free trial replaces the need for one: you get full Pro access before you're charged anything, and cancelling before day 14 means no charge at all. If you're charged and something's genuinely wrong, email support@sendabrief.com and we'll sort it within one business day. Full details are in our refund policy.",
  },
  {
    q: "What happens to my SOPs if I downgrade?",
    a: "Your data is preserved. On the Free plan you can view all existing SOPs but can't save new ones beyond the 5-SOP limit. Scheduled review cycles keep working too, since they're included on Free.",
  },
] as const;

export default function PricingPage(): JSX.Element {
  const productSchema = buildPricingProductSchema(
    PLANS.map((p) => ({
      name: p.name,
      price: p.price,
      description: p.description,
      url: p.href,
    }))
  );
  const faqSchema = buildFaqSchema(FAQS);
  const breadcrumbSchema = buildBreadcrumbSchema([
    { name: "Home", url: "https://sendabrief.com" },
    { name: "Pricing", url: "https://sendabrief.com/pricing" },
  ]);

  return (
    <>
      <JsonLd data={[productSchema, faqSchema, breadcrumbSchema]} />
      <PageBackground />
      <PublicNav />

      <PageAnalytics pageType="pricing" />
      <main>
        {/* ── Hero ──────────────────────────────────────────────── */}
        <section className={styles.hero}>
          <h1 className={styles.heroTitle}>$49 a month. Your whole team.</h1>
          <p className={styles.heroSub}>
            One flat rate, published right here. No per-seat fees, no usage
            meters, no setup fee, no sales call. Add your tenth person or your
            hundredth and the bill does not move. Every way of creating an SOP
            is on every plan, including the free one: screen recording, meeting
            transcript or recording, document upload, spoken or typed
            description, or writing it by hand. Cancel anytime.
          </p>
        </section>

        {/* ── Why flat ──────────────────────────────────────────────
            Per-seat billing is the single most repeated complaint about this
            category, and the objection it creates ("half these people will
            log in twice a year") is a pricing-model problem, not a price
            problem. Answering it here, before the plan cards, is deliberate. */}
        <section className={styles.flatSection}>
          <div className={styles.plansInner}>
            <div className={styles.flatCallout}>
              <h2 className={styles.flatTitle}>Why we don&apos;t charge per seat</h2>
              <p className={styles.flatText}>
                An SOP library only works if everyone can open it, including the
                people who need it twice a year. Charging per seat means taxing
                you for the readers, so teams buy fewer seats, and the people
                left out go back to asking a colleague. That is how a library
                dies. So we price the workspace, not the people in it: $49 a
                month whether you are five people or eighty, and the number on
                this page is the number you pay.{" "}
                <Link href="/alternatives">See what that works out to at 30 people</Link>.
              </p>
            </div>
          </div>
        </section>

        {/* ── Plans ─────────────────────────────────────────────── */}
        <section className={styles.plansSection}>
          <div className={styles.plansInner}>
            <div className={styles.grid}>
              {PLANS.map((plan) => (
                <div
                  key={plan.name}
                  className={`${styles.card} ${plan.highlight ? styles.cardHighlight : ""}`}
                >
                  {plan.highlight && (
                    <span className={styles.popularTag}>Best value</span>
                  )}

                  <div className={styles.cardTop}>
                    <h2 className={styles.planName}>{plan.name}</h2>
                    <p className={styles.planDesc}>{plan.description}</p>
                    <div className={styles.priceRow}>
                      <span className={styles.price}>{plan.price}</span>
                      {plan.period && (
                        <span className={styles.period}>{plan.period}</span>
                      )}
                    </div>
                  </div>

                  <ul className={styles.features}>
                    {plan.features.map((f) => (
                      <li key={f} className={styles.feature}>
                        <span className={styles.check}>✓</span>
                        {f}
                      </li>
                    ))}
                  </ul>

                  <div className={styles.cardBottom}>
                    <Button
                      asChild
                      variant={plan.highlight ? "default" : "outline"}
                      className={styles.cta}
                    >
                      <Link href={plan.href}>{plan.cta}</Link>
                    </Button>
                    {plan.note && (
                      <p className={styles.cardNote}>{plan.note}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <p className={styles.guarantee}>
              Try Sendabrief Pro free for <strong>14 days</strong>. Cancel before your trial ends
              and you won&apos;t be charged.
            </p>
          </div>
        </section>

        {/* ── Compare ───────────────────────────────────────────── */}
        <section className={styles.compareSection}>
          <div className={styles.compareInner}>
            <h2 className={styles.compareTitle}>Compare plans</h2>
            <ComparePlans />
          </div>
        </section>

        {/* ── FAQ ───────────────────────────────────────────────── */}
        <section className={styles.faqSection}>
          <div className={styles.faqInner}>
            <h2 className={styles.faqTitle}>Common questions</h2>
            <div className={styles.faqGrid}>
              {FAQS.map(({ q, a }) => (
                <div key={q} className={styles.faqItem}>
                  <h3 className={styles.faqQ}>{q}</h3>
                  <p className={styles.faqA}>{a}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Related links ─────────────────────────────────────── */}
        <section className={styles.relatedSection}>
          <div className={styles.relatedInner}>
            <span>See more:</span>
            <Link href="/templates">Free SOP templates</Link>
            <Link href="/tools">Free SOP tools</Link>
            <Link href="/alternatives">Sendabrief vs. alternatives</Link>
            <Link href="/blog">SOP writing guides</Link>
          </div>
        </section>

        {/* ── Bottom CTA ────────────────────────────────────────── */}
        <section id="pricing-bottom-cta" className={styles.ctaSection}>
          <div className={styles.ctaInner}>
            <h2 className={styles.ctaTitle}>Ready to stop losing process knowledge?</h2>
            <p className={styles.ctaSub}>
              Your first 5 SOPs are free. No credit card needed.
            </p>
            <Button asChild size="lg">
              <Link href="/try">Create your first SOP free →</Link>
            </Button>
          </div>
        </section>

      </main>

      <PublicFooter />
      <PricingExitPopup />
    </>
  );
}
