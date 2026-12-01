"use client";

/**
 * Follow a decision branch to the step it names.
 *
 * A branch is written as "Step 7", but step 7 can be far off screen, and on
 * a long procedure the reader ends up scrolling and counting badges to find
 * it. Every surface that renders branches — the draft editor, the read-only
 * viewer, the share/embed page, the client portal, the streaming preview —
 * shares this hook so following a branch behaves identically everywhere:
 * scroll the target into view, then flash it briefly so the eye lands on the
 * right row instead of on whatever the scroll happened to centre.
 *
 * Steps are addressed by an opaque key because surfaces disagree on what
 * identifies a step: saved procedures use `step.id`, the streaming preview
 * only has `step.order` until generation finishes.
 */

import { useCallback, useEffect, useRef, useState } from "react";

/** Long enough to notice after a smooth scroll settles, short enough that
 *  it reads as a flash rather than as a selected state. Kept in sync with
 *  the `.stepItemFlash` animation duration in the step stylesheets. */
const FLASH_MS = 1400;

export interface StepJump {
  /** Ref callback for the element that should be scrolled to and flashed. */
  registerStepNode: (key: string | null | undefined, node: HTMLElement | null) => void;
  /** Scroll the registered step into view and flash it. No-op if that step
   *  isn't currently mounted (deleted, or not streamed in yet). */
  jumpToStep: (key: string | null | undefined) => void;
  /** True while the given step is mid-flash. */
  isFlashed: (key: string | null | undefined) => boolean;
}

/**
 * @param onBeforeJump Runs before the scroll, for surfaces that need to
 * reveal the target first (the editor expands it if collapsed). Keep it
 * referentially stable or the returned `jumpToStep` changes every render.
 */
export function useStepJump(onBeforeJump?: (key: string) => void): StepJump {
  const nodes = useRef(new Map<string, HTMLElement>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [flashedKey, setFlashedKey] = useState<string | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  const registerStepNode = useCallback((key: string | null | undefined, node: HTMLElement | null) => {
    if (!key) return;
    if (node) nodes.current.set(key, node);
    else nodes.current.delete(key);
  }, []);

  const jumpToStep = useCallback(
    (key: string | null | undefined) => {
      if (!key) return;
      onBeforeJump?.(key);
      const node = nodes.current.get(key);
      if (!node) return;
      // Expanding a collapsed target (above) only lands in the DOM on the
      // next paint, so measure the scroll after React has committed it.
      requestAnimationFrame(() => {
        nodes.current.get(key)?.scrollIntoView({ behavior: "smooth", block: "center" });
      });
      if (timer.current) clearTimeout(timer.current);
      setFlashedKey(key);
      timer.current = setTimeout(() => setFlashedKey(null), FLASH_MS);
    },
    [onBeforeJump]
  );

  const isFlashed = useCallback(
    (key: string | null | undefined) => !!key && key === flashedKey,
    [flashedKey]
  );

  return { registerStepNode, jumpToStep, isFlashed };
}
