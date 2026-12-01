import styles from "./TeamsList.module.css";
import shimmer from "@/components/shimmer.module.css";

/** Mirrors the real teams grid layout so the loading state doesn't jump in
 *  size once data arrives. */
export function TeamsListSkeleton(): JSX.Element {
  return (
    <div className={shimmer.root} aria-busy="true" aria-label="Loading teams">
      <div className={styles.header}>
        <div className={shimmer.block} style={{ height: "0.8125rem", width: "6rem" }} />
        <div className={shimmer.block} style={{ height: "2.25rem", width: "8rem" }} />
      </div>
      <div className={styles.grid}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={styles.card}>
            <div className={shimmer.block} style={{ height: "2.25rem", width: "2.25rem", borderRadius: "var(--radius)", marginBottom: "0.875rem" }} />
            <div className={shimmer.block} style={{ height: "0.9375rem", width: "70%", marginBottom: "0.5rem" }} />
            <div className={shimmer.block} style={{ height: "0.8125rem", width: "90%", marginBottom: "0.375rem" }} />
            <div className={shimmer.block} style={{ height: "0.8125rem", width: "60%", marginBottom: "0.875rem" }} />
            <div className={styles.cardMeta}>
              <div className={shimmer.block} style={{ height: "0.75rem", width: "4rem" }} />
              <div className={shimmer.block} style={{ height: "0.75rem", width: "4rem" }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default TeamsListSkeleton;
