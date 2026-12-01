import posthog from "posthog-js";
import { isReplayAllowed } from "./replay-routes";
import { isInternalTraffic } from "./internal-traffic";

/**
 * PostHog initialisation.
 *
 * Called on mount for every visitor: there is no consent gate. If the env vars
 * are absent, everything here no-ops, so the integration is inert until someone
 * configures it rather than half-working.
 *
 * The masking configuration is the important part of this file. Session replay
 * captures the DOM, so the default behaviour of any replay tool is to record
 * whatever is on screen, including things it should not.
 */

let started = false;

/**
 * One-time cleanup of state left by the removed consent banner.
 *
 * Without this, everyone who ever clicked "No thanks" stays partly excluded.
 * Declining called `opt_out_capturing()`, which persists a flag under
 * `__ph_opt_in_out_<token>` in both localStorage and a cookie. `posthog.init`
 * reads that flag and starts opted out, so the automatic `$pageview` fired
 * during init is dropped. `syncRecordingForRoute` does opt them back in a moment
 * later, but only after that first event is already gone, so every visit by a
 * former decliner would silently lose its landing pageview.
 *
 * Clearing the flag before `init` rather than opting in after it is what makes
 * the first pageview survive. The old `sendabrief:analytics-consent` key goes at
 * the same time, since nothing reads it any more and leaving it behind would
 * strand a stale record of a choice we no longer honour.
 */
function clearLegacyConsentState(token: string): void {
  try {
    window.localStorage.removeItem("sendabrief:analytics-consent");
    window.localStorage.removeItem(`__ph_opt_in_out_${token}`);
    // Cookie copy, written when persistence is localStorage+cookie (the
    // default). Expiring it needs the same path the library wrote it on.
    document.cookie = `__ph_opt_in_out_${token}=; path=/; max-age=0`;
  } catch {
    // Blocked storage. init still runs; at worst a former decliner loses the
    // landing pageview, which is the behaviour this exists to avoid but is not
    // worth failing the whole integration over.
  }
}

export function initPostHog(): boolean {
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  const host = process.env.NEXT_PUBLIC_POSTHOG_HOST;
  if (!key || !host || started) return started;

  // A device marked as the team's own never initialises. Checked here rather
  // than at each capture site so the script is not even fetched: no identifier
  // is stored, no session is created, and no replay can start. See
  // src/lib/internal-traffic.ts for why this is a flag and not a heuristic.
  if (isInternalTraffic()) return false;

  // Must run before init, so the persisted opt-out cannot suppress the first
  // pageview. See clearLegacyConsentState.
  clearLegacyConsentState(key);

  posthog.init(key, {
    // Normally "/sb-m", the first-party proxy defined in next.config.mjs, so
    // ad blockers have no third-party domain to match. Still an env var rather
    // than a constant because a deployment without the rewrite (or a preview
    // pointed straight at PostHog) must be able to fall back to the real host.
    api_host: host,
    // Where the toolbar and "view in PostHog" links point. Without this they
    // resolve against the proxy path and 404, because /sb-m only fronts the
    // ingestion API, not the PostHog app.
    ui_host: "https://eu.posthog.com",
    // EU-region ingestion to match the rest of the stack (Supabase Frankfurt,
    // Vercel EU). Sending behavioural data to a US region while the database is
    // in the EU would create a transfer question that does not need to exist.
    person_profiles: "always",
    capture_pageview: true,
    capture_pageleave: true,
    // Autocapture gives click and rage-click data, which is what powers
    // heatmaps. It records the element clicked, not what was typed into it.
    autocapture: true,
    // NOTE, and a dead end worth not repeating: `surveys.js` is fetched on
    // every page (33KB, 81% unused per PageSpeed on /templates) and there is no
    // config that stops it in posthog-js 1.414.0.
    //
    // Tried and verified not to work on 2026-08-23:
    //  - `disable_surveys: true`. Type-checks, since it is a real key on
    //    PostHogConfig, and has no effect on whether the script loads.
    //  - Disabling surveys in the PostHog project. Already off: the remote
    //    config at /array/<key>/config returns `"surveys": false`, and the
    //    script is still requested.
    //
    // The only remaining lever is the bundle entry point: posthog-js ships
    // slimmer builds that exclude the optional scripts. That also drops the
    // session recorder, which we deliberately want on marketing pages, so it is
    // a real tradeoff rather than a free win and is not taken here.
    disable_session_recording: true, // Started manually, per route. See below.
    session_recording: {
      // Every input is masked, always. This is the single most important
      // setting: without it, replay captures whatever a visitor types, which on
      // `/try` is their own process content and on any form is worse.
      maskAllInputs: true,
      // Belt and braces: also mask any element explicitly marked sensitive, so
      // a non-input container holding generated SOP content can opt out.
      maskTextSelector: ".ph-mask, [data-ph-mask]",
    },
    // Do not persist across sites or attempt cross-domain identity.
    cross_subdomain_cookie: false,
    loaded: (ph) => {
      if (process.env.NODE_ENV === "development") ph.debug(false);
    },
  });

  started = true;
  return true;
}

/**
 * Starts or stops collection for a route.
 *
 * Called on every navigation rather than once at init, because a single-page
 * navigation from a marketing page into `/dashboard` would otherwise keep
 * recording straight through into a customer's SOP library.
 *
 * `stopSessionRecording()` alone is NOT sufficient and was a real leak in
 * production. It works by setting `disable_session_recording`, but the recorder
 * calls `startIfEnabledOrStop()` whenever it re-evaluates remote config, which a
 * `$pageview` on a client-side navigation triggers. The recorder therefore
 * restarted itself moments after we stopped it, and `/login` was verifiably
 * still emitting `/s/` snapshot payloads 60 seconds after the navigation.
 *
 * `opt_out_capturing()` is the primitive that cannot be overridden this way:
 * snapshots are sent through the ordinary `capture()` path, and `capture()`
 * early-returns while opted out. Even if the recorder restarts, its output is
 * discarded at the gate. `stopSessionRecording` is still called first so the
 * recorder is not left running and buffering for nothing.
 *
 * The tradeoff is deliberate: opting out also stops ordinary events on excluded
 * routes, so there are no pageviews for `/login`, `/signup`, or `/dashboard`.
 * That is worth losing. Those are app routes, the funnel we actually measure is
 * the marketing surface and `/try`, and the alternative is recording documents
 * belonging to customers and to their own recipients.
 */
export function syncRecordingForRoute(pathname: string): void {
  if (!started) return;
  try {
    if (isReplayAllowed(pathname)) {
      // Only opt back in if we previously opted out, so we do not churn
      // persistence on every ordinary navigation.
      if (posthog.has_opted_out_capturing()) {
        posthog.opt_in_capturing({ captureEventName: false });
      }
      posthog.startSessionRecording();
    } else {
      posthog.stopSessionRecording();
      if (!posthog.has_opted_out_capturing()) {
        posthog.opt_out_capturing();
      }
    }
  } catch {
    // Never let analytics break navigation.
  }
}

/** Forwards an event to PostHog if it is running. Never throws. */
export function phCapture(event: string, props?: Record<string, unknown>): void {
  if (!started) return;
  try {
    posthog.capture(event, props);
  } catch {
    // Analytics must never break a page.
  }
}

/**
 * Stops everything and clears the stored identifier. The only caller left is the
 * internal-traffic teardown in AnalyticsMount, for the case where something else
 * started PostHog before the flag was read.
 */
export function shutdownPostHog(): void {
  if (!started) return;
  try {
    posthog.stopSessionRecording();
    posthog.reset(true);
    posthog.opt_out_capturing();
  } catch {
    // Nothing useful to do if teardown fails.
  }
}
