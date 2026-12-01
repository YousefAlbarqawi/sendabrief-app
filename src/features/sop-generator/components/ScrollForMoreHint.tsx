"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import styles from "./scroll-hint.module.css";

/**
 * "More below", for the creation picker.
 *
 * The five input cards run past the fold on most laptop screens, and the row
 * that gets cut is the one containing the two inputs people are least likely
 * to already know about. Nothing on the page said there was more.
 *
 * Three rules it follows, because a permanent arrow is worse than none:
 *
 *  - It only appears when the content actually overflows. Checked against the
 *    real scroll container, not assumed from the card count, so it does not
 *    appear on a tall monitor where everything already fits.
 *  - It disappears on the first scroll of any kind, and does not come back.
 *    Once someone has scrolled they know the page scrolls.
 *  - It is `aria-hidden`. Scroll position is not a concept a screen reader
 *    user navigates by, and the cards below are already in the accessibility
 *    tree and reachable by tab.
 *
 * The scroll container is the dashboard's `<main>`, not the window: the shell
 * pins itself to the viewport height and scrolls its content pane instead. A
 * window scroll listener here would simply never fire, so the nearest
 * scrollable ancestor is resolved at runtime.
 */
export default function ScrollForMoreHint(): JSX.Element | null {
  const anchorRef = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const anchor = anchorRef.current;
    if (!anchor) return;

    /** Nearest ancestor that actually scrolls, falling back to the page. */
    function scrollParent(node: HTMLElement | null): HTMLElement | Window {
      let el = node?.parentElement ?? null;
      while (el) {
        const overflowY = window.getComputedStyle(el).overflowY;
        if (overflowY === "auto" || overflowY === "scroll") return el;
        el = el.parentElement;
      }
      return window;
    }

    const container = scrollParent(anchor);

    function metrics(): { scrolled: number; scrollable: number } {
      if (container === window) {
        return {
          scrolled: window.scrollY,
          scrollable: document.documentElement.scrollHeight - window.innerHeight,
        };
      }
      const el = container as HTMLElement;
      return { scrolled: el.scrollTop, scrollable: el.scrollHeight - el.clientHeight };
    }

    // A few pixels of overflow is a rounding artefact, not hidden content.
    const MEANINGFUL_OVERFLOW = 40;

    function evaluate(): void {
      const { scrolled, scrollable } = metrics();
      setVisible(scrollable > MEANINGFUL_OVERFLOW && scrolled < 24);
    }

    evaluate();

    const onScroll = (): void => {
      const { scrolled } = metrics();
      if (scrolled > 24) setVisible(false);
    };

    container.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", evaluate);

    return () => {
      container.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", evaluate);
    };
  }, []);

  return (
    <>
      {/* Zero-size anchor, always rendered, so the effect can find the scroll
          container even on the pass where the hint itself is not shown. */}
      <span ref={anchorRef} aria-hidden="true" />
      {visible && (
        <div className={styles.hint} aria-hidden="true">
          <span className={styles.pill}>
            More inputs below
            <ChevronDown size={14} strokeWidth={2.25} className={styles.chevron} />
          </span>
        </div>
      )}
    </>
  );
}
