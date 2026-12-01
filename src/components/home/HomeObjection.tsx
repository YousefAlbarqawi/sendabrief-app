import { ShieldCheck } from "lucide-react";
import { FadeUp } from "@/components/animations";
import styles from "@/app/home.module.css";

/**
 * The primary objection, addressed head-on rather than buried in the FAQ:
 * "will this produce something usable, or will I spend more time fixing it
 * than writing it myself?"
 *
 * This is a Perceived Likelihood problem, and with no published testimonials
 * yet the honest lever is mechanism: the specific, checkable things the
 * product does to keep output trustworthy.
 */

const PROOF = [
  {
    text: "**Nothing publishes on its own.** Every generated SOP lands as a draft you read and approve. Editors and team members can propose changes, but only an approver can make them live.",
  },
  {
    text: "**It won't invent steps.** The model only writes what was in your recording, document, or description. If it wasn't said, it isn't in the SOP.",
  },
  {
    text: "**Duplicates get caught.** Before a new SOP saves, it's compared against your existing library. You get a side-by-side and choose whether to update, keep both, or discard.",
  },
  {
    text: "**Nobody approves their own work.** Self-approval is blocked on the server, not just hidden in the UI.",
  },
  {
    text: "**Sensitive data never leaves the browser.** During screen recording, emails, phone numbers, card numbers, and SSNs are detected and blacked out on the screenshot before it's uploaded.",
  },
  {
    text: "**It can't quietly go stale.** Set a review cadence and the SOP resurfaces to its assigned verifier when it's due. Edit one and everyone who confirmed the old version is marked out of date.",
  },
] as const;

/** Renders `**bold**` runs, which keeps the copy above readable as prose. */
function renderText(text: string): JSX.Element {
  return (
    <>
      {text.split(/(\*\*[^*]+\*\*)/).map((chunk, i) =>
        chunk.startsWith("**") ? (
          <strong key={i}>{chunk.slice(2, -2)}</strong>
        ) : (
          <span key={i}>{chunk}</span>
        )
      )}
    </>
  );
}

export function HomeObjection(): JSX.Element {
  return (
    <section className={`${styles.section} ${styles.sectionAlt}`}>
      <div className={styles.inner}>
        <FadeUp>
          <div className={styles.objection}>
            <h2 className={styles.objectionQ}>
              “Will it actually be usable, or will I spend longer fixing it than
              writing it myself?”
            </h2>
            <p className={styles.objectionA}>
              Fair question, and the one we get most. The answer
              isn&apos;t that the AI is perfect. It&apos;s that the product is
              built so an imperfect draft can&apos;t become a bad SOP:
            </p>

            <ul className={styles.proofList}>
              {PROOF.map(({ text }) => (
                <li key={text} className={styles.proofItem}>
                  <ShieldCheck size={16} className={styles.proofIcon} aria-hidden="true" />
                  <span className={styles.proofText}>{renderText(text)}</span>
                </li>
              ))}
            </ul>
          </div>
        </FadeUp>
      </div>
    </section>
  );
}
