import { FadeUp, StaggerContainer, StaggerItem } from "@/components/animations";
import styles from "@/app/home.module.css";

/**
 * "Will this work for my situation?" is answered by naming the exact moments
 * this gets bought (the ICP's buying triggers) in their own words, so the
 * right visitor recognises themselves and the wrong one self-selects out.
 */

const SITUATIONS = [
  {
    quote: "“It's all in Priya's head, and Friday is her last day.”",
    answer:
      "Book 30 minutes, record it, upload the file. You get a structured SOP out of the conversation instead of a recording nobody will ever rewatch.",
  },
  {
    quote: "“We're onboarding six people next month with nothing to hand them.”",
    answer:
      "Turn the walkthroughs you're already doing into SOPs as you do them, then assign each new hire the ones they need and see who has actually read them.",
  },
  {
    quote: "“A process broke and it hit a customer.”",
    answer:
      "Write the fix down once, put it behind an approval gate so it can't be quietly changed, and set it to re-verify every quarter.",
  },
  {
    quote: "“The next round wants to see documented operations.”",
    answer:
      "Export any SOP to PDF or Word under your own branding, or share the whole library through a read-only portal link.",
  },
] as const;

export function HomeProblem(): JSX.Element {
  return (
    <section className={`${styles.section} ${styles.sectionAlt}`}>
      <div className={styles.inner}>
        <FadeUp>
          <div className={styles.sectionHead}>
            <span className={styles.eyebrow}>Sound familiar?</span>
            <h2 className={styles.sectionTitle}>
              Nobody writes SOPs because there&apos;s time. They write them
              because something already went wrong.
            </h2>
          </div>
        </FadeUp>

        <StaggerContainer className={styles.problemGrid}>
          {SITUATIONS.map(({ quote, answer }) => (
            <StaggerItem key={quote} className={styles.problemCard}>
              <p className={styles.problemQuote}>{quote}</p>
              <p className={styles.problemAnswer}>{answer}</p>
            </StaggerItem>
          ))}
        </StaggerContainer>
      </div>
    </section>
  );
}
