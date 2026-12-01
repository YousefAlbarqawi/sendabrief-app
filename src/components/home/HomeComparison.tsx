import Link from "next/link";
import { FadeUp } from "@/components/animations";
import styles from "@/app/home.module.css";

/**
 * Anti-commoditization. Without this the page reads as interchangeable with
 * every other "AI SOP tool" and invites a price comparison instead of a
 * signup. Compares by category rather than by brand deliberately: per-brand
 * research now exists in competitor-profiles/, but a named-competitor table on
 * the homepage invites a feature war on our own front page and dates fast as
 * their pricing moves. Named comparisons live on /compare/[slug] instead.
 *
 * Framed as our own standard first, not as their failures. The Sendabrief
 * column sits immediately after the row label so our answer is what gets read;
 * the category columns are context, in muted type, to the right of it. The
 * six named brand links that used to sit under the table were cut for the same
 * reason: they made the homepage read as a page about other companies. The
 * /alternatives hub still links to every one of them, one hop away.
 */

interface Row {
  readonly label: string;
  readonly manual: string;
  readonly recorder: string;
  readonly wiki: string;
  readonly us: string;
}

const ROWS: ReadonlyArray<Row> = [
  {
    label: "Where the SOP comes from",
    manual: "You write it",
    recorder: "A screen walkthrough only",
    wiki: "You write it",
    us: "A screen walkthrough, description, doc, recording, or by hand",
  },
  {
    label: "Process that isn't on a screen",
    manual: "You write it",
    recorder: "Can't capture it",
    wiki: "You write it",
    us: "Captured from the conversation or the doc",
  },
  {
    label: "Approval before it goes live",
    manual: "Sometimes",
    recorder: "No",
    wiki: "Comments, not a gate",
    us: "Built in, and you can't approve your own",
  },
  {
    label: "Staying accurate over time",
    manual: "Nothing catches it",
    recorder: "Nothing catches it",
    wiki: "Nothing catches it",
    us: "Re-confirmed on a schedule: the owner gets an email, one click to verify",
  },
  {
    label: "Tells you what's undocumented",
    manual: "No",
    recorder: "No",
    wiki: "No",
    us: "Logs searches that return nothing",
  },
  {
    label: "Cost as the team grows",
    manual: "Usually per seat",
    recorder: "Usually per seat",
    wiki: "Per seat",
    us: "$49/mo flat, unlimited members",
  },
];

export function HomeComparison(): JSX.Element {
  return (
    <section className={`${styles.section} ${styles.sectionAlt}`}>
      <div className={styles.inner}>
        <FadeUp>
          <div className={styles.sectionHead}>
            <span className={styles.eyebrow}>The bar we set</span>
            <h2 className={styles.sectionTitle}>
              What we think a SOP library owes you
            </h2>
            <p className={styles.sectionSub}>
              Six things decide whether a library is worth keeping: where the
              SOP can come from, whether the parts of the job that aren&apos;t
              on a screen get captured, whether anything is checked before it
              goes live, whether it stays true, whether you find out what
              isn&apos;t written down, and what it costs once the team grows.
              This is our answer to each, with the usual approaches alongside
              for context.
            </p>
          </div>
        </FadeUp>

        <FadeUp>
          <div className={styles.compareScroll}>
            <table className={styles.compareTable}>
              <thead>
                <tr>
                  <th scope="col">&nbsp;</th>
                  <th scope="col" className={styles.compareUsHead}>
                    Sendabrief
                  </th>
                  <th scope="col">Manual SOP tools</th>
                  <th scope="col">Screen recorders</th>
                  <th scope="col">A wiki</th>
                </tr>
              </thead>
              <tbody>
                {ROWS.map((row) => (
                  <tr key={row.label}>
                    <th scope="row" className={styles.compareRowLabel}>
                      {row.label}
                    </th>
                    <td className={styles.compareUs}>{row.us}</td>
                    <td className={styles.compareThem}>{row.manual}</td>
                    <td className={styles.compareThem}>{row.recorder}</td>
                    <td className={styles.compareThem}>{row.wiki}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </FadeUp>

        <FadeUp>
          <p className={styles.compareFootnote}>
            Weighing us against a specific tool? There is an honest side-by-side
            for each of the six we get asked about most, including what they
            cost at 30 people and when to buy them instead of us.{" "}
            <Link href="/alternatives">See the comparisons</Link>.
          </p>
        </FadeUp>
      </div>
    </section>
  );
}
