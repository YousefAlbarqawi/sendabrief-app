import styles from "./dashboard.module.css";
import shimmer from "@/components/shimmer.module.css";

/** Mirrors the real dashboard home layout (stat cards + recent activity) so the
 *  loading state doesn't jump in size once data arrives. */
export function DashboardHomeSkeleton(): JSX.Element {
  return (
    <div className={`${styles.page} ${shimmer.root}`} aria-busy="true" aria-label="Loading dashboard">
      <div className={styles.pageHead}>
        <div>
          <div className={shimmer.block} style={{ height: "1.75rem", width: "10rem", marginBottom: "0.5rem" }} />
          <div className={shimmer.block} style={{ height: "0.875rem", width: "14rem" }} />
        </div>
        <div className={shimmer.block} style={{ height: "2.25rem", width: "7.5rem" }} />
      </div>

      <div className={styles.statGrid}>
        {[0, 1, 2].map((i) => (
          <div key={i} className={styles.statCard}>
            <div className={styles.statHead}>
              <div className={shimmer.block} style={{ height: "0.75rem", width: "6rem" }} />
              <div className={shimmer.circle} style={{ height: "1.5rem", width: "1.5rem" }} />
            </div>
            <div className={styles.statBody}>
              <div className={shimmer.block} style={{ height: "1.875rem", width: "3.5rem", marginBottom: "0.5rem" }} />
              <div className={shimmer.block} style={{ height: "0.75rem", width: "9rem" }} />
            </div>
          </div>
        ))}
      </div>

      <div className={styles.section}>
        <div className={shimmer.block} style={{ height: "1rem", width: "9rem", marginBottom: "1rem" }} />
        <div className={styles.activityList}>
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className={styles.activityItem}>
              <div className={shimmer.block} style={{ height: "0.875rem", width: "38%" }} />
              <div className={styles.activityItemMeta}>
                <div className={shimmer.block} style={{ height: "0.75rem", width: "3.5rem" }} />
                <div className={shimmer.block} style={{ height: "1.125rem", width: "4.5rem", borderRadius: "999px" }} />
                <div className={shimmer.block} style={{ height: "0.75rem", width: "3rem" }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default DashboardHomeSkeleton;
