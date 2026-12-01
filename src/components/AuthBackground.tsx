import styles from "./AuthBackground.module.css";

/**
 * Auth-page background: same faded line grid as public pages,
 * plus four floating mini-SOP cards at the corners.
 * Pure CSS - no JS, no layout shift, respects prefers-reduced-motion.
 */
export function AuthBackground(): JSX.Element {
  return (
    <>
      {/* Grid */}
      <div className={styles.root} aria-hidden="true" />

      {/* Floating cards */}
      <div className={styles.cards} aria-hidden="true">

        {/* Card A - top-left: trigger + a couple of steps */}
        <div className={`${styles.card} ${styles.cardA}`}>
          <div className={`${styles.line} ${styles.lineShort}`} />
          <div className={`${styles.line} ${styles.lineMid}`} />
          <div className={styles.step}>
            <div className={styles.stepDot} />
            <div className={`${styles.stepLine} ${styles.lineLong}`} />
          </div>
          <div className={styles.step}>
            <div className={styles.stepDot} />
            <div className={`${styles.stepLine} ${styles.lineMid}`} />
          </div>
          <div className={styles.step}>
            <div className={styles.stepDot} />
            <div className={`${styles.stepLine} ${styles.lineFull}`} />
          </div>
        </div>

        {/* Card B - top-right: step list */}
        <div className={`${styles.card} ${styles.cardB}`}>
          <div className={`${styles.line} ${styles.lineMid}`} />
          <div className={styles.step}>
            <div className={styles.stepDot} />
            <div className={`${styles.stepLine} ${styles.lineFull}`} />
          </div>
          <div className={styles.step}>
            <div className={styles.stepDot} />
            <div className={`${styles.stepLine} ${styles.lineLong}`} />
          </div>
          <div className={styles.step}>
            <div className={styles.stepDot} />
            <div className={`${styles.stepLine} ${styles.lineMid}`} />
          </div>
        </div>

        {/* Card C - bottom-left: roles / chips */}
        <div className={`${styles.card} ${styles.cardC}`}>
          <div className={`${styles.line} ${styles.lineShort}`} />
          <div className={`${styles.line} ${styles.lineMid}`} />
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" as const }}>
            <div className={styles.chip} style={{ width: 44 }} />
            <div className={styles.chip} style={{ width: 36 }} />
            <div className={styles.chip} style={{ width: 52 }} />
          </div>
        </div>

        {/* Card D - bottom-right: summary with two lines */}
        <div className={`${styles.card} ${styles.cardD}`}>
          <div className={`${styles.line} ${styles.lineLong}`} />
          <div className={styles.step}>
            <div className={styles.stepDot} />
            <div className={`${styles.stepLine} ${styles.lineMid}`} />
          </div>
          <div className={styles.step}>
            <div className={styles.stepDot} />
            <div className={`${styles.stepLine} ${styles.lineFull}`} />
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            <div className={styles.chip} style={{ width: 38 }} />
            <div className={styles.chip} style={{ width: 48 }} />
          </div>
        </div>

      </div>
    </>
  );
}
