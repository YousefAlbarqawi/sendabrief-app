import styles from "./PageBackground.module.css";

/**
 * Faded line-grid background for public marketing pages.
 * Pure CSS - no JS, no layout shift, respects prefers-reduced-motion.
 * Lines + intersection dots fade out radially from the top-centre.
 */
export function PageBackground(): JSX.Element {
  return <div className={styles.root} aria-hidden="true" />;
}
