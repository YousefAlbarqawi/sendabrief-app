"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { syncInternalTrafficFlag } from "@/lib/internal-traffic";
import { initPostHog, syncRecordingForRoute, shutdownPostHog } from "@/lib/posthog-client";

/**
 * Starts analytics for every visitor and keeps replay in sync with the route.
 *
 * Renders nothing. There is no consent banner: PostHog initialises on mount for
 * all visitors, so events and session replay are collected without being asked
 * for. The only devices excluded are the team's own, marked with `?internal=1`.
 *
 * Two things still bound what gets recorded, and both are deliberate:
 *
 *  1. `isReplayAllowed` (src/lib/replay-routes.ts) keeps replay off the
 *     dashboard, token-gated recipient views, and auth pages. With consent gone
 *     this is the only boundary left, so it is re-evaluated on every navigation
 *     rather than once at mount.
 *  2. `maskAllInputs` in posthog-client.ts means typing is still never captured.
 */
export function AnalyticsMount(): null {
  const pathname = usePathname();

  useEffect(() => {
    // Read (and apply ?internal=1|0) before anything else, so a marked device
    // never reaches initPostHog.
    if (syncInternalTrafficFlag()) {
      // Defensive: `initPostHog` already refuses on a marked device. This
      // matters only if something else in the tree started PostHog first, in
      // which case the recorder would otherwise run until the tab closed.
      shutdownPostHog();
      return;
    }
    if (initPostHog()) syncRecordingForRoute(window.location.pathname);
  }, []);

  // Re-check on every navigation, not just once. A client-side navigation into
  // /dashboard must stop recording rather than carry it into a customer's SOP
  // library.
  useEffect(() => {
    syncRecordingForRoute(pathname);
  }, [pathname]);

  return null;
}
