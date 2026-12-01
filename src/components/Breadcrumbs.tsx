import type { JSX } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import styles from "./Breadcrumbs.module.css";

/**
 * Visible breadcrumb trail.
 *
 * BreadcrumbList schema was already emitted on every marketing page, but the
 * trail was never rendered, which meant the markup described navigation the
 * visitor could not actually see or use. Google's structured data guidance is
 * that marked-up content should be visible on the page, and a reader landing
 * deep on `/compare/sendabrief-vs-whale` from search had no way back up to the
 * hub except the global nav.
 *
 * The last crumb is the current page and is deliberately not a link.
 */

export interface Crumb {
  readonly name: string;
  /** Omitted on the final crumb, which is the current page. */
  readonly href?: string;
}

interface BreadcrumbsProps {
  readonly items: ReadonlyArray<Crumb>;
}

export function Breadcrumbs({ items }: BreadcrumbsProps): JSX.Element {
  return (
    <nav aria-label="Breadcrumb" className={styles.nav}>
      <ol className={styles.list}>
        {items.map((item, i) => {
          const isLast = i === items.length - 1;
          return (
            <li key={item.name} className={styles.item}>
              {item.href && !isLast ? (
                <Link href={item.href} className={styles.link}>
                  {item.name}
                </Link>
              ) : (
                <span className={styles.current} aria-current="page">
                  {item.name}
                </span>
              )}
              {!isLast && (
                <ChevronRight size={13} className={styles.sep} aria-hidden="true" />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
