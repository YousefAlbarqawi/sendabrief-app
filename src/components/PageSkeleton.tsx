import styles from "./PageSkeleton.module.css";
import shimmer from "./shimmer.module.css";

/* ── Variants ────────────────────────────────────────────────────
 *  form        – header + textarea + button (new SOP page)
 *  settings    – header + form fields
 * ─────────────────────────────────────────────────────────────── */

export type PageSkeletonVariant = "form" | "settings";

interface PageSkeletonProps {
  variant?: PageSkeletonVariant;
}

function Header({ hasBtn = true }: { hasBtn?: boolean }): JSX.Element {
  return (
    <div className={styles.header}>
      <div className={styles.headerLeft}>
        <div className={styles.titleBar} />
        <div className={styles.subtitleBar} />
      </div>
      {hasBtn && <div className={styles.headerBtn} />}
    </div>
  );
}

export function PageSkeleton({ variant = "settings" }: PageSkeletonProps): JSX.Element {
  return (
    <div className={`${styles.page} ${shimmer.root}`} aria-busy="true" aria-label="Loading">
      {variant === "form" && (
        <>
          <Header hasBtn={false} />
          <div className={styles.contentBlock}>
            <div className={styles.sectionTitle} />
            <div className={styles.textareaBlock} />
            <div style={{ display: "flex", gap: "0.75rem" }}>
              <div style={{ height: "2.25rem", width: "7rem" }} className={styles.shimmer} />
            </div>
          </div>
        </>
      )}

      {variant === "settings" && (
        <>
          <Header hasBtn={false} />
          <div className={styles.contentBlock}>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} style={{ display: "flex", flexDirection: "column", gap: "0.375rem" }}>
                <div className={styles.statLabelBar} />
                <div
                  className={styles.shimmer}
                  style={{ height: "2.25rem", borderRadius: "var(--radius)", border: "1px solid var(--border)" }}
                />
              </div>
            ))}
            <div style={{ height: "2.25rem", width: "7rem" }} className={styles.shimmer} />
          </div>
        </>
      )}
    </div>
  );
}

export default PageSkeleton;
