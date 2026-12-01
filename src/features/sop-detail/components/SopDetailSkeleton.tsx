import styles from "./SopDetail.module.css";
import shimmer from "@/components/shimmer.module.css";

/** Mirrors the real SOP viewer layout (header, tabs, numbered step list) so
 *  the loading state doesn't jump in size once data arrives. */
export function SopDetailSkeleton(): JSX.Element {
  return (
    <div className={`${styles.page} ${shimmer.root}`} aria-busy="true" aria-label="Loading SOP">
      <div className={shimmer.block} style={{ height: "0.8125rem", width: "7rem", marginBottom: "1.5rem" }} />

      <div className={styles.header}>
        <div className={styles.headerLeft}>
          <div className={shimmer.block} style={{ height: "1.5rem", width: "55%", marginBottom: "0.625rem" }} />
          <div className={styles.statStrip}>
            <div className={shimmer.block} style={{ height: "0.8125rem", width: "5rem" }} />
            <span className={styles.statDivider} />
            <div className={shimmer.block} style={{ height: "0.8125rem", width: "4rem" }} />
            <span className={styles.statDivider} />
            <div className={shimmer.block} style={{ height: "0.8125rem", width: "6rem" }} />
          </div>
        </div>
      </div>

      <div className={styles.tabBar}>
        {["5rem", "5.5rem", "5rem", "6rem"].map((w, i) => (
          <div key={i} style={{ padding: "0.5rem 0.875rem" }}>
            <div className={shimmer.block} style={{ height: "0.875rem", width: w }} />
          </div>
        ))}
      </div>

      <div className={styles.cardGroup}>
        <div className={styles.card}>
          <div className={styles.section}>
            <div className={shimmer.block} style={{ height: "0.6875rem", width: "4rem", marginBottom: "0.625rem" }} />
            <div className={shimmer.block} style={{ height: "0.9375rem", width: "80%" }} />
          </div>
          <div className={styles.section}>
            <div className={shimmer.block} style={{ height: "0.6875rem", width: "4.5rem", marginBottom: "0.875rem" }} />
            <ol className={styles.stepList}>
              {[0, 1, 2, 3].map((i, idx, arr) => (
                <li key={i} className={styles.stepItem}>
                  <div className={styles.stepTrack}>
                    <div className={shimmer.circle} style={{ height: "1.625rem", width: "1.625rem" }} />
                    {idx !== arr.length - 1 && <span className={styles.stepConnector} aria-hidden="true" />}
                  </div>
                  <div className={styles.stepBody}>
                    <div className={styles.stepHeaderRow}>
                      <div className={shimmer.block} style={{ height: "0.9375rem", width: "65%" }} />
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}

export default SopDetailSkeleton;
