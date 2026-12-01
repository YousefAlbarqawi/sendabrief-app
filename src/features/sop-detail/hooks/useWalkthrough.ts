"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import type { SopStep } from "@/types/supabase";
import {
  advanceWalk,
  completedCount,
  completedStops,
  currentStop,
  startWalk,
  stepBackWalk,
  type WalkState,
  type WalkStop,
} from "@/features/sop-detail/lib/walkthrough";

export interface UseWalkthrough {
  /** Steps already finished on this path, oldest first. */
  completed: WalkStop[];
  /** The step being worked on, or null once the run is over. */
  current: WalkStop | null;
  finished: boolean;
  /** How many steps of the path are done - not a share of the whole SOP,
   *  since a branching procedure never has every step on one path. */
  doneCount: number;
  /** Answer the current decision step and move to where that answer leads. */
  answer: (branchId: string) => void;
  /** Check off a plain step and move to the next one. */
  next: () => void;
  /** Undo the last move. */
  back: () => void;
  restart: () => void;
}

/**
 * Drives one run of a SOP: which step the reader is on, which they've
 * finished, and what each answered decision led to. State lives entirely in
 * the component, so unmounting (leaving run mode) discards the run and
 * remounting starts a clean one.
 */
export function useWalkthrough(steps: ReadonlyArray<SopStep>): UseWalkthrough {
  const stepsRef = useRef(steps);
  stepsRef.current = steps;

  const [state, setState] = useState<WalkState>(() => startWalk(steps));

  const answer = useCallback((branchId: string) => {
    setState((prev) => advanceWalk(stepsRef.current, prev, branchId));
  }, []);

  const next = useCallback(() => {
    setState((prev) => advanceWalk(stepsRef.current, prev));
  }, []);

  const back = useCallback(() => {
    setState((prev) => stepBackWalk(prev));
  }, []);

  const restart = useCallback(() => {
    setState(startWalk(stepsRef.current));
  }, []);

  const completed = useMemo(() => completedStops(state), [state]);
  const current = useMemo(() => currentStop(state), [state]);

  return {
    completed,
    current,
    finished: state.finished,
    doneCount: completedCount(state),
    answer,
    next,
    back,
    restart,
  };
}

export default useWalkthrough;
