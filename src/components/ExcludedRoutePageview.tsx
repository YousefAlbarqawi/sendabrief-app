"use client";

import { useEffect, useRef } from "react";
import { isInternalTraffic } from "@/lib/internal-traffic";

interface ExcludedRoutePageviewProps {
  /** Must match an entry in the route handler's allowlist. */
  pathname: "/signup" | "/login";
}

/**
 * Emits one pageview for a route where PostHog is opted out in the browser.
 *
 * See src/app/api/track/excluded-pageview/route.ts for why the event has to
 * leave from the server. This component's only job is to be the trigger, and to
 * be a trigger that fires on a real visit: mounting in the browser is the
 * signal, which a prefetched RSC payload does not produce.
 *
 * Renders nothing and never blocks. A failed beacon is dropped silently, on the
 * same principle as phCapture.
 */
export default function ExcludedRoutePageview({
  pathname,
}: ExcludedRoutePageviewProps): null {
  // StrictMode double-invokes effects in development, and this must not send
  // two pageviews for one visit.
  const sent = useRef(false);

  useEffect(() => {
    if (sent.current) return;
    sent.current = true;

    // Honours the same per-device flag the client library does, so the founder's
    // own visits stay out of the funnel this exists to measure.
    if (isInternalTraffic()) return;

    const payload = JSON.stringify({ pathname, referrer: document.referrer });

    // keepalive so the request survives the navigation that signing up causes.
    // Without it, submitting the form can cancel this in flight and lose the
    // pageview for exactly the visitors who converted.
    void fetch("/api/track/excluded-pageview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
    }).catch(() => {
      // Blocked by an ad blocker, offline, or the route is unconfigured.
      // Nothing here is worth surfacing to someone trying to make an account.
    });
  }, [pathname]);

  return null;
}
