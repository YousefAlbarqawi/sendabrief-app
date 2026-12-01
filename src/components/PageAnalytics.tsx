"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { recordEntryPath, trackScrollDepth } from "@/lib/analytics";

/**
 * Per-page behavioural instrumentation for the marketing surface.
 *
 * Renders nothing. Does two things:
 *
 *  1. Records the session's entry path once, so every later event can say which
 *     page the visitor arrived on rather than only which page the button was on.
 *  2. Fires scroll-depth at 25/50/75/100%, once each per page view.
 *
 * Scroll depth is here for diagnosis, not vanity. If most readers of a
 * comparison page never reach the matrix, the matrix is too far down, and that
 * is a fixable layout problem that is otherwise invisible. Same for a blog post
 * whose inline CTA sits below where people stop.
 *
 * Implementation notes:
 *  - `passive: true` on the scroll listener, and the work is a couple of
 *    comparisons, so this cannot cause scroll jank.
 *  - Thresholds are latched in a ref, so each fires at most once and a user
 *    scrolling up and down does not spam events.
 *  - Keyed on pathname, so a client-side navigation resets the latches rather
 *    than carrying them to the next page.
 *  - Short pages that fit on screen are already at 100% on load. Firing all four
 *    thresholds immediately would be noise, so pages shorter than 1.4 viewports
 *    are skipped entirely: there is no scroll behaviour to measure.
 */

interface PageAnalyticsProps {
  /** Coarse page type: "comparison", "template", "blog-answer", "solution", "hub", "tool". */
  readonly pageType: string;
}

const THRESHOLDS = [25, 50, 75, 100] as const;

export function PageAnalytics({ pageType }: PageAnalyticsProps): null {
  const pathname = usePathname();
  const fired = useRef<Set<number>>(new Set());

  useEffect(() => {
    recordEntryPath(pathname);
  }, [pathname]);

  useEffect(() => {
    fired.current = new Set();

    const doc = document.documentElement;
    const scrollable = doc.scrollHeight - window.innerHeight;
    // Nothing to measure on a page that does not scroll meaningfully.
    if (scrollable < window.innerHeight * 0.4) return;

    function onScroll(): void {
      const pct = (window.scrollY / scrollable) * 100;
      for (const t of THRESHOLDS) {
        if (pct >= t && !fired.current.has(t)) {
          fired.current.add(t);
          trackScrollDepth(t, pageType);
        }
      }
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [pathname, pageType]);

  return null;
}
