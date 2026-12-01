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
import { COMPARISONS } from "@/lib/comparison-data";
import { VERSUS } from "@/lib/versus-data";
import styles from "./alternatives.module.css";

/**
 * Hub for the named comparisons.
 *
 * The SERP this page competes in is almost entirely vendor listicles that rank
 * the vendor who wrote them at number one. Being useful here means saying
 * plainly which tool to buy when it is not us, which is also what makes the
 * page worth citing. The "who should not use Sendabrief" section is the point
 * of the page, not a caveat attached to it.
 *
 * Data comes from `src/lib/comparison-data.ts`, verified against each
 * competitor's live site on 2026-08-07. See `competitor-profiles/`.
 */

const URL = "https://sendabrief.com/alternatives";

// Retargeted 2026-08-22 to the language this page already earns, and to stop a
// collision it would otherwise have had with /best-ai-sop-generators.
//
// Two problems, one fix. First: /best-ai-sop-generators was retitled the same
// day to lead with "SOP software compared" (it earns 221 impressions on "sop
// software", 1,000/mo KD 0). This page opened with the same four words, so both
// would have competed for the term the other change was written to win.
//
// Second, and larger: this page scored ZERO on the language test. Search
// Console, 90 days to 2026-08-20: 470 impressions at average position 58.6, and
// 280 of the 308 query-visible impressions contain the word "Trainual", which
// appeared nowhere in the title, description or h1. Top queries are "trainual
// alternatives" (67, pos 57.6), "trainual alternative" (44), "trainual
// competitors" (42) and "alternatives to trainual" (20). Google already treats
// this as the Trainual-alternatives page; the metadata just never said so.
// That is exactly the failure PLAYBOOK section 2 documents, and fixing it is
// what moved /blog/what-is-an-sop 47.7 positions.
//
// Why the hub owns the alternatives cluster rather than
// /compare/sendabrief-vs-trainual: on "trainual alternatives" this page ranks
// 57.6 and that one ranks 72.1, so the better-placed page keeps the term. The
// vs-page stays scoped to the head-to-head question and needs no change; its
// title already omits "alternatives" and "competitors".
//
// Deliberately refused: "scribe vs trainual" (61 impressions here, 176 across
// five of our pages). It belongs to /compare/scribe-vs-trainual, which holds it
// at 44.4, better than anything else we have.
export const metadata: Metadata = {
  title: "Trainual alternatives and competitors, compared",
  description:
    "Trainual alternatives compared with Scribe, Tango, Whale, SweetProcess and Process Street: where each one wins, and what each costs for a team of 30.",
  alternates: { canonical: URL },
  openGraph: {
    title: "Trainual alternatives, and 5 other SOP tools compared",
    description:
      "Where each SOP tool wins, what they cost at team size, and who should not use Sendabrief. Verified against live pricing in August 2026.",
    url: URL,
    type: "website",
  },
};

/** Cases where another tool is the right answer. Stated plainly, on purpose. */
const NOT_FOR_YOU = [
  {
    title: "You need in-app guided walkthroughs",
    text: "If you want to walk someone through a task live inside your CRM or ERP, with pinned on-screen guidance, Tango is built for that and Sendabrief has no equivalent.",
    link: { label: "Sendabrief vs Tango", href: "/compare/sendabrief-vs-tango" },
  },
  {
    title: "You need a learning management system",
    text: "If you need training paths, quizzes, e-signatures, and compliance records, Trainual is a training platform and Sendabrief is not. Whale also has a real training layer.",
    link: { label: "Sendabrief vs Trainual", href: "/compare/sendabrief-vs-trainual" },
  },
  {
    title: "You need to capture desktop applications",
    text: "The Sendabrief extension captures browser workflows. If your process runs in desktop software, Scribe and Tango both capture outside the browser.",
    link: { label: "Sendabrief vs Scribe", href: "/compare/sendabrief-vs-scribe" },
  },
  {
    title: "You need SSO or a thousand integrations",
    text: "Sendabrief has no SSO, and its integration story is a REST API, webhooks, and a Zapier app. SweetProcess includes SSO and around a thousand app integrations on its single plan.",
    link: { label: "Sendabrief vs SweetProcess", href: "/compare/sendabrief-vs-sweetprocess" },
  },
];

const FAQS = [
  {
    q: "What is the main difference between Sendabrief and most SOP tools?",
    a: "Two things. Where the SOP comes from, and how it is priced. Most tools are built around one input: a screen capture, or a blank page you type into. Sendabrief starts from a screen walkthrough, a spoken or typed description, an uploaded document, or a meeting transcript or recording, and all five paths land in the same review pipeline. On price, most competitors bill per seat or per creator, while Sendabrief is $49 a month flat with unlimited members.",
  },
  {
    q: "Which SOP tool is cheapest for a team of 30?",
    a: "Of the tools compared here, Sendabrief at $49 a month flat. SweetProcess is around $199 a month, Whale starts at $249, Trainual is reportedly around $310 or more, Scribe is roughly $390, and Tango is roughly $450. Every one of those except Sendabrief charges per user, per seat, or per creator, so their cost rises as the team grows.",
  },
  {
    q: "Which tools can turn a meeting recording into an SOP?",
    a: "Sendabrief and Whale both can. Whale has a Video-to-Guide Converter and Sendabrief accepts a pasted transcript or an uploaded recording file. Scribe and Tango cannot: both are click-capture tools. Some smaller AI-native tools also offer this, so it is not unique to either product.",
  },
  {
    q: "Can I compare the output before signing up?",
    a: "Yes. Generate a real SOP at /try with no account and no card, and read the whole thing before deciding anything. That is the honest way to evaluate output quality, and it is a better test than any comparison table including this one.",
  },
  {
    q: "How current is this comparison?",
    a: "Every competitor claim here was checked against that company's own live pricing or homepage in August 2026. Pricing and packaging move, so verify anything decision-critical directly with them. If you spot something out of date, email support@sendabrief.com.",
  },
];

export default function AlternativesPage(): JSX.Element {
  return (
    <>
      <JsonLd
        data={[
          buildBreadcrumbSchema([
            { name: "Home", url: "https://sendabrief.com" },
            { name: "Alternatives", url: URL },
          ]),
          buildItemListSchema({
            url: URL,
            name: "Sendabrief compared to SOP software alternatives",
            items: [
              ...COMPARISONS.map((c) => ({
                name: `Sendabrief vs ${c.name}`,
                url: `https://sendabrief.com/compare/${c.slug}`,
              })),
              ...VERSUS.map((v) => ({
                name: `${v.a.name} vs ${v.b.name}`,
                url: `https://sendabrief.com/compare/${v.slug}`,
              })),
              {
                name: "Best AI SOP generators, ranked",
                url: "https://sendabrief.com/best-ai-sop-generators",
              },
            ],
          }),
          buildFaqSchema(FAQS),
        ]}
      />
      <PageBackground />
      <PublicNav />

      <PageAnalytics pageType="hub-alternatives" />
      <main>
        <Breadcrumbs items={[{ name: "Home", href: "/" }, { name: "Alternatives" }]} />

        <section className={styles.hero}>
          <span className={styles.eyebrow}>Alternatives</span>
          <h1 className={styles.title}>
            Trainual alternatives, and 5 other SOP tools compared honestly
          </h1>
          <p className={styles.subtitle}>
            Most comparison pages are written by a vendor who ranks themselves
            first. This one says where each tool genuinely wins, what they
            actually cost at team size, and when you should buy something other
            than Sendabrief.
          </p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Cost for a team of 30</h2>
          <p className={styles.sectionIntro}>
            Fifteen to eighty people is the range Sendabrief is built for, so
            this is modelled at thirty. No tool here except Sendabrief charges a
            flat rate: the rest bill per user, per seat, or per creator, which
            means the gap widens every time you hire. Two of them will not tell
            you the price at all without a sales call.
          </p>
          <div className={styles.priceTable}>
            <div className={`${styles.priceRow} ${styles.priceHeadRow}`}>
              <div className={styles.priceCell}>Tool</div>
              <div className={styles.priceCell}>Pricing model</div>
              <div className={styles.priceCell}>Cost at 30 people</div>
            </div>
            <div className={`${styles.priceRow} ${styles.priceRowUs}`}>
              <div className={styles.priceCell}>Sendabrief</div>
              <div className={styles.priceCell}>Flat, unlimited members</div>
              <div className={styles.priceCell}>$49/mo</div>
            </div>
            {COMPARISONS.map((c) => (
              <div key={c.slug} className={styles.priceRow}>
                <div className={styles.priceCell}>
                  <Link href={`/compare/${c.slug}`}>{c.name}</Link>
                </div>
                <div className={styles.priceCell}>{c.pricingModel}</div>
                <div className={styles.priceCell}>{c.costAt30.them}</div>
              </div>
            ))}
          </div>
          <p className={styles.tableNote}>
            Trainual and Process Street publish no subscription pricing.
            Trainual&apos;s monthly figure comes from third-party aggregators
            and is quote-based, though the $1,000 one-time implementation fee is
            stated on its own pricing page. Process Street shows contact sales
            on all three tiers, so there is no figure to model. Everything else
            was taken from the vendor&apos;s own pricing page in August 2026.
          </p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>The full comparisons</h2>
          <div className={styles.cardGrid}>
            {COMPARISONS.map((c) => (
              <Link
                key={c.slug}
                href={`/compare/${c.slug}`}
                className={styles.card}
              >
                <span className={styles.cardTitle}>Sendabrief vs {c.name}</span>
                <span className={styles.cardText}>{c.metaDescription}</span>
              </Link>
            ))}
          </div>
        </section>

        {/* The reason this page is worth reading. Buying the wrong tool is
            expensive for the reader and a refund request for us. */}
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>When not to choose Sendabrief</h2>
          <p className={styles.sectionIntro}>
            Sendabrief does four things well: it generates the first draft from
            whatever you already have, it governs the result, it does not charge
            per seat, and it does not meter AI usage. If what you need is
            outside that, one of these is a better buy.
          </p>
          <div className={styles.notForGrid}>
            {NOT_FOR_YOU.map((n) => (
              <div key={n.title} className={styles.notForCard}>
                <h3 className={styles.notForTitle}>{n.title}</h3>
                <p className={styles.notForText}>{n.text}</p>
                <Link href={n.link.href} className={styles.notForLink}>
                  {n.link.label}
                </Link>
              </div>
            ))}
          </div>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Other head-to-head comparisons</h2>
          <p className={styles.sectionIntro}>
            Two matchups where neither tool is Sendabrief, judged on their own
            merits.
          </p>
          <div className={styles.cardGrid}>
            {VERSUS.map((v) => (
              <Link key={v.slug} href={`/compare/${v.slug}`} className={styles.card}>
                <span className={styles.cardTitle}>
                  {v.a.name} vs {v.b.name}
                </span>
                <span className={styles.cardText}>{v.metaDescription}</span>
              </Link>
            ))}
            <Link href="/best-ai-sop-generators" className={styles.card}>
              <span className={styles.cardTitle}>Best AI SOP generators, ranked</span>
              <span className={styles.cardText}>
                Six SOP generators and SOP management tools compared on cost for
                a team of 30, the inputs each accepts, and when a competitor is
                the better buy.
              </span>
            </Link>
          </div>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Common questions</h2>
          <div className={styles.faqList}>
            {FAQS.map((f) => (
              <div key={f.q} className={styles.faqItem}>
                <p className={styles.faqQ}>{f.q}</p>
                <p className={styles.faqA}>{f.a}</p>
              </div>
            ))}
          </div>

          <CtaRow location="alternatives-faq" centered secondary={{ label: "See pricing", href: "/pricing" }} />
        </section>
      </main>

      <PublicFooter />
    </>
  );
}
