import { FadeUp } from "@/components/animations";
import { CtaRow } from "./CtaRow";
import styles from "@/app/home.module.css";

/**
 * Last decision point. Recaps the value in one line and repeats the same
 * primary action and the same risk reversal used everywhere else on the page.
 */
export function HomeFinalCta(): JSX.Element {
  return (
    <section className={styles.section}>
      <FadeUp>
        <div className={styles.finalCta}>
          <h2 className={styles.finalCtaTitle}>
            Pick the process you keep re-explaining. Document it in the next ten
            minutes.
          </h2>
          <p className={styles.finalCtaSub}>
            Record it, upload it, or just talk it through. No account, no
            card. If the draft isn&apos;t good enough to work from, you&apos;ve
            lost ten minutes and nothing else.
          </p>
          <CtaRow location="home-final" centered secondary={{ label: "See pricing", href: "/pricing" }} />
        </div>
      </FadeUp>
    </section>
  );
}
