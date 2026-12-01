import Link from "next/link";
import { FadeUp } from "@/components/animations";
import styles from "@/app/home.module.css";

/**
 * The remaining objections, in the order they actually come up. Rendered as
 * plain, open Q&A rather than accordions, because a researching visitor
 * scanning for one specific answer shouldn't have to click six times.
 *
 * Exported so the page can feed the same content to FAQPage structured data
 * without the two drifting apart.
 */
export const HOME_FAQS = [
  {
    q: "What actually counts as an SOP here?",
    a: "A numbered procedure with a trigger that starts it, steps written as instructions, the role responsible for each one, and if/then decision branches where the process forks. Not a transcript, and not a wall of prose.",
  },
  {
    q: "How accurate is the AI?",
    a: "It only writes what was in your source, and it never publishes on its own. Every draft goes to a human to read and approve first. Expect to fix wording, not to rewrite from scratch. On the free plan you can test that on five real SOPs before deciding.",
  },
  {
    q: "Do I need to record my screen?",
    a: "No. Screen recording is one of five options. Uploading a document, pasting a meeting transcript, describing the process out loud, or writing it by hand all work the same way.",
  },
  {
    q: "Can I write an SOP myself, without AI?",
    a: "Yes, and it's a first-class path rather than a fallback: a zero-AI editor with rich text, callout boxes, inline screenshots, and if/then decision steps. A hand-written SOP gets the same approval gate, version history, duplicate detection, and review schedule as a generated one.",
  },
  {
    q: "What stops the library going out of date?",
    a: "Give a SOP a review cadence (weekly, monthly, quarterly, or yearly) and a named verifier, and it comes back to that person to confirm it's still how things work. Edit one and everyone who confirmed the old version is marked out of date, translations of it go stale automatically, and every library search that returns nothing is logged so you can see what people needed and didn't find.",
  },
  {
    q: "Will my team actually use it?",
    a: "That's the honest risk with any new tool, so Sendabrief is built to meet people where they are: assign a single SOP by magic link to someone with no account, track who has confirmed they've read the current version, and see which SOPs people search for and don't find.",
  },
  {
    q: "Is my data safe?",
    a: "During screen recording, emails, phone numbers, card numbers, and Social Security numbers are detected and blacked out in the browser before a screenshot is ever uploaded. Nothing you create is used to train models, and every workspace's data is isolated at the database level.",
  },
  {
    q: "Is the free plan 5 SOPs per month?",
    a: "No. It's 5 in total, and they don't reset. It's meant to be enough to judge the output honestly, not a metered trial: you can share those SOPs by link, export them to PDF or Word, and put them on a review schedule, all on the free plan. No card is required and there's no clock on it.",
  },
  {
    q: "Is pricing per seat?",
    a: "Never. Sendabrief Pro is $49/month flat with unlimited members and unlimited SOPs. Adding your tenth teammate costs the same as your second.",
  },
  {
    q: "What if I want to leave?",
    a: "Export any SOP to PDF or Word on either plan (Pro drops the Sendabrief footer and lets you use your own branding), and cancel from your billing settings in one click. See the full details on the pricing page.",
  },
] as const;

export function HomeFaq(): JSX.Element {
  return (
    <section className={`${styles.section} ${styles.sectionAlt}`}>
      <div className={styles.inner}>
        <FadeUp>
          <div className={styles.sectionHead}>
            <span className={styles.eyebrow}>Before you sign up</span>
            <h2 className={styles.sectionTitle}>The questions we get asked</h2>
          </div>
        </FadeUp>

        <FadeUp>
          <div className={styles.faqGrid}>
            {HOME_FAQS.map(({ q, a }) => (
              <div key={q}>
                <h3 className={styles.faqQ}>{q}</h3>
                <p className={styles.faqA}>{a}</p>
              </div>
            ))}
          </div>
        </FadeUp>

        <FadeUp>
          <p className={`${styles.faqA} ${styles.faqFooter}`}>
            Still deciding? <Link href="/pricing">Compare the plans</Link> or{" "}
            <a href="mailto:support@sendabrief.com">email us a question</a>. A
            human answers.
          </p>
        </FadeUp>
      </div>
    </section>
  );
}
