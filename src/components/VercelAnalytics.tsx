"use client";

import { useCallback } from "react";
import type { JSX } from "react";
import { Analytics } from "@vercel/analytics/next";
import type { BeforeSendEvent } from "@vercel/analytics";
import { syncInternalTrafficFlag } from "@/lib/internal-traffic";

/**
 * Vercel Web Analytics, with the team's own devices dropped at the source.
 *
 * `<Analytics />` sends a pageview automatically on every navigation, which no
 * amount of gating inside `src/lib/analytics.ts` can prevent: those helpers only
 * cover the custom events we fire ourselves. `beforeSend` is the only hook that
 * sees the automatic pageview, and returning `null` discards it before it leaves
 * the browser.
 *
 * This wrapper exists purely because `beforeSend` is a function, and functions
 * cannot cross the server-component boundary in `app/layout.tsx`. It stays
 * deliberately thin so the whole layout does not become client-rendered.
 *
 * The flag is synced inside `beforeSend` rather than in an effect, because the
 * first pageview can be sent before an effect elsewhere in the tree has run, and
 * that first pageview is the one that matters when landing on a page with
 * `?internal=1`.
 */
export function VercelAnalytics(): JSX.Element {
  const beforeSend = useCallback(
    (event: BeforeSendEvent): BeforeSendEvent | null =>
      syncInternalTrafficFlag() ? null : event,
    []
  );

  return <Analytics beforeSend={beforeSend} />;
}
