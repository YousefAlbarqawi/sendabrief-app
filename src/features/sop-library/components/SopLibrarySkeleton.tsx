import styles from "./SopLibrary.module.css";
import shimmer from "@/components/shimmer.module.css";

/** Toolbar (search + sort) + card grid, matching the real SOP library body.
 *  Used where the page header is already rendered by the parent. */
export function SopLibraryBodySkeleton(): JSX.Element {
  return (
    <div className={shimmer.root} aria-busy="true" aria-label="Loading SOPs">
      <div className={styles.toolbar}>
        <div className={styles.searchBar}>
          <div className={shimmer.block} style={{ height: "0.875rem", width: "40%" }} />
        </div>
        <div className={shimmer.block} style={{ height: "2.5rem", width: "9rem" }} />
      </div>

      <div className={styles.grid}>
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className={styles.card}>
            <div className={styles.cardTop}>
              <div className={shimmer.block} style={{ height: "1rem", width: "45%" }} />
              <div className={shimmer.block} style={{ height: "1.125rem", width: "4.5rem", borderRadius: "999px" }} />
            </div>
            <div className={shimmer.block} style={{ height: "0.8125rem", width: "88%", marginBottom: "0.375rem" }} />
            <div className={shimmer.block} style={{ height: "0.8125rem", width: "55%", marginBottom: "0.875rem" }} />
            <div className={styles.cardMeta}>
              <div className={shimmer.block} style={{ height: "0.75rem", width: "4rem" }} />
              <div className={shimmer.block} style={{ height: "0.75rem", width: "5rem" }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Mirrors the real SOP library layout (header + toolbar + card grid) so the
 *  loading state doesn't jump in size once data arrives. */
export function SopLibrarySkeleton(): JSX.Element {
  return (
    <div className={`${styles.page} ${shimmer.root}`} aria-busy="true" aria-label="Loading SOPs">
      <div className={styles.pageHeader}>
        <div>
          <div className={shimmer.block} style={{ height: "1.375rem", width: "5rem", marginBottom: "0.5rem" }} />
          <div className={shimmer.block} style={{ height: "0.875rem", width: "13rem" }} />
        </div>
        <div className={shimmer.block} style={{ height: "2.25rem", width: "7.5rem" }} />
      </div>

      <SopLibraryBodySkeleton />
    </div>
  );
}

export default SopLibrarySkeleton;
