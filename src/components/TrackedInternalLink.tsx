"use client";

import type { JSX } from "react";
import Link from "next/link";
import { trackInternalNav } from "@/lib/analytics";

/**
 * An instrumented internal link, for the cross-link grids at the foot of pages.
 *
 * Wired to answer a specific question: the marketing surface has a lot of
 * "related" and "other comparisons" grids, and without measurement there is no
 * way to know whether any of them are used. If nobody clicks the related grid on
 * comparison pages, that space is better spent on something else, and if one
 * link dominates it says something about what readers actually wanted.
 *
 * `component` distinguishes which grid the click came from, since several pages
 * have more than one.
 */
interface TrackedInternalLinkProps {
  readonly href: string;
  readonly component: string;
  readonly className?: string;
  readonly children: React.ReactNode;
}

export function TrackedInternalLink({
  href,
  component,
  className,
  children,
}: TrackedInternalLinkProps): JSX.Element {
  return (
    <Link
      href={href}
      className={className}
      onClick={() =>
        trackInternalNav(
          href,
          typeof window === "undefined" ? "unknown" : window.location.pathname,
          component
        )
      }
    >
      {children}
    </Link>
  );
}
