import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import { PublicNav } from "@/components/PublicNav";
import { PublicFooter } from "@/components/PublicFooter";
import { PageBackground } from "@/components/PageBackground";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { JsonLd, buildBreadcrumbSchema } from "@/components/JsonLd";
import { PageAnalytics } from "@/components/PageAnalytics";
import styles from "./why.module.css";

/**
 * The own-brand argument page, and the destination of the "Why Sendabrief"
 * slot in the top-level nav (which used to point at /alternatives).
 *
 * Rule for this page: it names no competitor and makes no claim about what
 * other tools fail to do. Every claim here is a property of this product that
 * a reader can verify inside a free account. That constraint is the whole
 * point: the site had eleven pages arguing against other companies and none
 * arguing from our own standard, so a browsing visitor's second nav option was
 * a page about somebody else.
 *
 * The "What this does not do" section is deliberate and stays. It is the one
 * section on the site a competitor cannot copy without sounding defensive, it
 * pre-empts the refund case, and it earns the four claims above it.
 *
 * Comparison content is not gone, it moved: /alternatives and /compare/[slug]
 * still carry it, still linked from the footer and from the homepage
 * comparison table, which is the right place for a visitor who arrived on a
 * competitor query.
 */

const URL = "https://sendabrief.com/why-sendabrief";

export const metadata: Metadata = {
  // `absolute` skips the root layout's " | Sendabrief" suffix: the brand is
  // already the first word here, and the suffix pushed the title to 64
  // characters, past where the SERP truncates it.
  title: { absolute: "Why Sendabrief: the four rules the product enforces" },
  // Kept under 158 characters so Google shows the whole thing. The longer
  // version lost everything after "flat price".
  description:
    "Five inputs into one review pipeline, nothing published without a human approving it, every SOP with an owner, a last-verified date, and one flat price.",
  alternates: { canonical: URL },
  keywords: [
    "why Sendabrief",
    "SOP approval workflow",
    "SOP review cycles",
    "flat price SOP software",
    "process documentation governance",
  ],
  openGraph: {
    title: "Why Sendabrief: the four rules the product enforces",
    description:
      "Five inputs into one review pipeline, nothing published without a human approving it, every SOP with an owner and a last-verified date, and one flat price for the whole workspace.",
    url: URL,
    type: "website",
    images: ["/opengraph-image"],
  },
  twitter: {
    title: "Why Sendabrief: the four rules the product enforces",
    description:
      "Five inputs into one review pipeline, nothing published without a human approving it, every SOP with an owner and a last-verified date, and one flat price.",
  },
};

interface Claim {
  readonly title: string;
  readonly body: string;
  readonly proof: ReadonlyArray<string>;
}

const CLAIMS: ReadonlyArray<Claim> = [
  {
    title: "Five ways in, one pipeline out",
    body: "Process knowledge arrives in whatever shape it happens to be in, so there are five doors into the library and they all open onto the same room. Whichever one you use, what comes out is a numbered procedure with a trigger, steps, the role responsible for each one, and if/then branches where the process forks.",
    proof: [
      "Click through it once and the Chrome extension turns every click into a numbered step with an annotated screenshot. No video is recorded.",
      "Talk it through or type it, upload a PDF, Word file or deck, or paste a meeting transcript and upload the recording if you only have the file.",
      "Or write it by hand, with no AI involved at all, in an editor with rich text, callouts, inline screenshots and decision steps.",
      "All five hit the same draft editor, the same duplicate check, the same approval gate, and one searchable library.",
    ],
  },
  {
    title: "Nothing goes live until a person says so",
    body: "A draft is not an SOP. Every draft, generated or hand-written, is read and approved by a human before anyone can follow it, and the rules that make that meaningful are enforced on the server rather than hidden in the interface.",
    proof: [
      "Self-approval is blocked server side. Whoever wrote it is not who signs it off.",
      "Before a new SOP saves it is checked against your existing library. You get a side by side and choose to update, keep both, or discard.",
      "Later edits run through the same gate, so a live procedure cannot be quietly changed.",
      "The model writes only what was in your source. If it was not said, recorded, or uploaded, it is not in the SOP.",
      "During screen recording, emails, phone numbers, card numbers and Social Security numbers are detected and blacked out in the browser before a screenshot is ever uploaded.",
    ],
  },
  {
    title: "Every SOP has an owner, a cadence, and a last-verified date",
    body: "Writing it down is the easy half. A procedure that stopped being true six months ago does more damage than one that was never written, so re-confirmation is part of the document here rather than something a person has to remember to do.",
    proof: [
      "Give an SOP a cadence, from weekly to yearly, and a named owner. When it comes due that person is emailed a list of what needs checking.",
      "Confirming takes one click, and the SOP is stamped with the date it was last verified so anyone reading it can see how current it is.",
      "Edit an SOP and everyone who confirmed the old version is marked out of date. Translations of it go stale automatically.",
      "Every library search is logged, including the ones that return nothing, so you find out what people needed documented before they ask you twice.",
      "Review cycles are on the free plan, because a claim about staying current is worth nothing if you cannot try it.",
    ],
  },
  {
    title: "The workspace is priced, not the people in it",
    body: "A library only works if everyone can open it, including the people who need it twice a year. So the price is attached to the workspace: $49 a month whether you are five people or eighty, and the number on the pricing page is the number you pay.",
    proof: [
      "Unlimited members and unlimited SOPs on Pro. Your tenth teammate costs the same as your second.",
      "No setup fee, no implementation fee, no annual commitment, and no call with anyone required to see a price.",
      "Free is 5 SOPs that are yours for life, not for a month, with no card and no trial clock.",
      "Pro is a 14 day trial. Cancel before day 14 in one click and nothing is charged.",
    ],
  },
];

const LIMITS: ReadonlyArray<string> = [
  "It is a browser extension, so a process that runs in desktop software is not captured by clicking through it. Describe that one out loud or upload the document instead.",
  "There is no connected import from Zoom, Google Meet or Microsoft Teams. You paste the transcript or upload the recording file yourself, up to 24 MB.",
  "You still edit. Every draft is a first draft, and the honest expectation is that you fix wording rather than rewrite from scratch.",
  "A source that never actually described the steps produces a thin SOP. There is no procedure to extract from a document that only lists outcomes.",
  "If your team is under fifteen people and nothing has broken yet, you probably do not need this. The problem it solves is handoff at scale.",
];

export default function WhySendabriefPage(): JSX.Element {
  return (
    <>
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: "Home", url: "https://sendabrief.com" },
          { name: "Why Sendabrief", url: URL },
        ])}
      />
      <PageBackground />
      <PublicNav />

      <PageAnalytics pageType="why-sendabrief" />
      <main>
        <Breadcrumbs
          items={[{ name: "Home", href: "/" }, { name: "Why Sendabrief" }]}
        />

        <section className={styles.hero}>
          <span className={styles.eyebrow}>Why Sendabrief</span>
          <h1 className={styles.title}>Four rules, enforced by the product</h1>
          <p className={styles.subtitle}>
            Not a philosophy. These are the four things Sendabrief will not let
            you get wrong, and the specific mechanism behind each one. You can
            check every claim on this page inside a free account.
          </p>
        </section>

        <section className={styles.section}>
          <div className={styles.claims}>
            {CLAIMS.map((claim, i) => (
              <article key={claim.title} className={styles.claim}>
                <span className={styles.claimNum}>{i + 1}</span>
                <h2 className={styles.claimTitle}>{claim.title}</h2>
                <p className={styles.claimBody}>{claim.body}</p>
                <ul className={styles.proofList}>
                  {claim.proof.map((p) => (
                    <li key={p} className={styles.proofItem}>
                      <Check
                        size={16}
                        className={styles.proofIcon}
                        aria-hidden="true"
                      />
                      <span>{p}</span>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>What this does not do</h2>
          <div className={styles.limits}>
            <p className={styles.limitsIntro}>
              Worth knowing before you spend an afternoon on it. If one of these
              is a dealbreaker, better to find out now than on day thirteen of
              the trial.
            </p>
            <ul className={styles.limitsList}>
              {LIMITS.map((l) => (
                <li key={l} className={styles.limitsItem}>
                  {l}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.ctaRow}>
            <Link href="/try" className={styles.ctaPrimary}>
              Generate one free, no account
            </Link>
            <Link href="/pricing" className={styles.ctaSecondary}>
              See pricing
            </Link>
          </div>
          <p className={styles.ctaNote}>
            Five SOPs free for life, no card. If the first draft is not good
            enough to work from, you have lost ten minutes and nothing else.
          </p>
        </section>

        <section className={styles.related}>
          <h2 className={styles.sectionTitle}>Keep reading</h2>
          <div className={styles.relatedGrid}>
            <Link href="/solutions" className={styles.relatedLink}>
              How each of the five inputs works
            </Link>
            <Link href="/pricing" className={styles.relatedLink}>
              What is on the free plan, in full
            </Link>
            <Link href="/templates" className={styles.relatedLink}>
              Start from a finished SOP template
            </Link>
            <Link href="/alternatives" className={styles.relatedLink}>
              Weighing us against another tool
            </Link>
          </div>
        </section>
      </main>

      <PublicFooter />
    </>
  );
}
