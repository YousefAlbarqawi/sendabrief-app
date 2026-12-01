import { track } from "@vercel/analytics";
import { phCapture } from "./posthog-client";
import { isInternalTraffic } from "./internal-traffic";

/**
 * Funnel events for the public `/try` generator.
 *
 * Why this exists: 22 marketing pages now drive to `/try` and, before this,
 * nothing on the page was instrumented at all. Page views alone cannot answer
 * whether traffic is worth having, so no content decision could be evaluated.
 * See `docs/measurement-gaps.md` for the wider gap (there is still no
 * signup-source attribution, which needs a migration and a privacy policy
 * update).
 *
 * Deliberate constraints:
 *
 *  - **No personal data, ever.** No email, no IP, no draft content, no SOP
 *    titles, no identifiers. Properties are limited to the creation method and
 *    coarse buckets. This keeps the events outside the scope of a processing
 *    purpose that would require a privacy policy change before shipping.
 *  - **Four events, not forty.** Started, completed, failed, and signup clicked.
 *    Enough to compute the two rates that matter (completion, and completion to
 *    signup) per creation method, without building a tracking plan nobody
 *    maintains.
 *  - **Never throws.** Analytics failing must not break a generation. Every
 *    call is wrapped, because this runs in the middle of the primary conversion
 *    flow.
 *
 * Note on Vercel: custom events require Web Analytics to be enabled for the
 * project, and depending on plan may need the paid tier. If they are dropped
 * server-side, `track()` still no-ops safely rather than erroring, so shipping
 * this is not gated on that being sorted out first.
 */

/** The five creation methods, plus the anonymous recording import. */
export type TryMethod = "record" | "describe" | "document" | "meeting" | "manual";

type TryEvent =
  | "try_generation_started"
  | "try_generation_completed"
  | "try_generation_failed"
  | "try_signup_clicked"
  | "try_save_failed";

/**
 * Fires an event, swallowing any failure.
 *
 * `track` can throw if the analytics script was blocked (ad blockers are common
 * and Vercel's collector is a frequent target), and a thrown error here would
 * surface as a broken generation.
 */
function safeTrack(event: TryEvent, props?: Record<string, string | number | boolean>): void {
  if (isInternalTraffic()) return;
  try {
    track(event, props);
  } catch {
    // Intentionally silent. An analytics failure is not a user-facing problem.
  }
  // Also to PostHog, which no-ops only if it never initialised (missing env
  // vars, or an internal-traffic device). One instrumentation layer feeding two
  // sinks, so events do not have to be added twice and cannot drift.
  phCapture(event, props);
}

export function trackGenerationStarted(method: TryMethod): void {
  safeTrack("try_generation_started", { method });
}

export function trackGenerationCompleted(method: TryMethod, stepCount: number): void {
  safeTrack("try_generation_completed", {
    method,
    // Bucketed rather than exact: the useful question is "did it produce
    // something substantial", and a raw count edges toward describing a
    // specific person's document.
    size: stepCount <= 3 ? "short" : stepCount <= 10 ? "medium" : "long",
  });
}

/**
 * `reason` must stay a coarse, developer-chosen category. Never pass a raw
 * error message: those can contain file names or transcript fragments.
 */
export function trackGenerationFailed(
  method: TryMethod,
  reason: "quota" | "error",
  /**
   * Which leg of the pipeline broke. `reason: "error"` on its own is a single
   * bucket covering four unrelated failures, which is why the one external
   * document failure on 2026-08-28 could not be diagnosed at all: the event
   * said "a document generation failed" and nothing more.
   *
   * A fixed set of developer-chosen stage names, like `reason` itself. Never a
   * server message: those interpolate the visitor's own file name.
   */
  stage?: "upload" | "transcribe" | "read" | "generate"
): void {
  safeTrack("try_generation_failed", { method, reason, ...(stage ? { stage } : {}) });
}

/** The real conversion moment: an anonymous draft exists and they want to keep it. */
export function trackSignupClicked(method: TryMethod | "unknown"): void {
  safeTrack("try_signup_clicked", { method });
}

/**
 * The conversion moment failing.
 *
 * Its absence is why a broken save went unnoticed for weeks: `try_signup_clicked`
 * fired six times for the 2026-08-25 visitor and looked, in every dashboard,
 * exactly like healthy intent. Only the missing `anonymous_sops` row said
 * otherwise, and nothing was watching that.
 *
 * `reason` follows the same rule as trackGenerationFailed: a coarse category
 * chosen here, never a raw error message, which can carry file names or
 * fragments of the visitor's own document.
 */
export function trackSaveFailed(
  method: TryMethod | "unknown",
  reason: "rejected" | "threw",
  /**
   * PostgreSQL SQLSTATE, when the server reported one. Five characters from a
   * fixed standard set ("22P05", "23505", "42501"), so it names the fault
   * without carrying a word of the visitor's document. This is the property
   * that turns "saving is broken" into "saving is broken because of a NUL byte
   * in jsonb" without anyone having to read a log.
   */
  code?: string
): void {
  safeTrack("try_save_failed", { method, reason, ...(code ? { code } : {}) });
}

// ── Marketing surface instrumentation ───────────────────────────────────────
//
// Added after the /try funnel, because /try alone answered "does the generator
// convert" but not "which of the 54 marketing pages sent anyone to it". CtaRow
// is on every page and had no tracking, so the most important question on the
// whole site was unanswerable.
//
// Same constraints as above: no personal data, no identifiers, nothing that
// needs a privacy policy change. Paths and coarse buckets only.

type MarketingEvent =
  | "cta_clicked"
  | "scroll_depth"
  | "template_downloaded"
  | "tool_used"
  | "outbound_clicked"
  | "internal_nav_clicked"
  | "popup_shown"
  | "popup_email_submitted"
  | "popup_signup_clicked"
  | "popup_dismissed"
  | "paywall_shown"
  | "paywall_cta_clicked"
  | "paywall_dismissed"
  | "sop_link_inserted"
  | "sop_link_followed";

function safeTrackMarketing(
  event: MarketingEvent,
  props: Record<string, string | number | boolean>
): void {
  if (isInternalTraffic()) return;
  try {
    track(event, props);
  } catch {
    // Silent by design. See safeTrack above.
  }
  phCapture(event, props);
}

const ENTRY_KEY = "sendabrief:entry-path";

/**
 * Records the first page of this session, once.
 *
 * This is client-side first-touch attribution. Without it, a `cta_clicked` event
 * tells you the page the button was on, which over-credits `/pricing` and
 * `/templates` and under-credits the comparison page that actually did the
 * persuading. With it, every downstream event carries the page the visitor
 * arrived on.
 *
 * Deliberately `sessionStorage`, not a cookie: it dies with the tab, is never
 * sent to the server, and stores a path rather than anything about a person, so
 * it is not a processing purpose that would need a privacy policy update. The
 * tradeoff is honest and worth stating: it does not survive a returning visit,
 * so genuine first-touch across days still needs the server-side work described
 * in docs/measurement-gaps.md.
 */
export function recordEntryPath(path: string): void {
  try {
    if (window.sessionStorage.getItem(ENTRY_KEY) === null) {
      window.sessionStorage.setItem(ENTRY_KEY, path);
    }
  } catch {
    // Private browsing or blocked storage. Events still fire, just without entry.
  }
}

function entryPath(): string {
  try {
    return window.sessionStorage.getItem(ENTRY_KEY) ?? "direct";
  } catch {
    return "unknown";
  }
}

/**
 * A CTA click. `location` says which CTA on the page was used (hero, after the
 * cost card, end of post), which is what makes placement testable rather than
 * guessed at.
 */
export function trackCtaClick(location: string, target: string): void {
  safeTrackMarketing("cta_clicked", {
    location,
    target,
    page: typeof window === "undefined" ? "unknown" : window.location.pathname,
    entry: entryPath(),
  });
}

/**
 * Scroll depth, fired once per threshold per page view.
 *
 * The point is diagnostic rather than vanity: if 70% of readers stop before the
 * comparison matrix, the matrix is too far down. That is a fixable layout
 * problem, and it is invisible without this.
 */
export function trackScrollDepth(depth: 25 | 50 | 75 | 100, pageType: string): void {
  safeTrackMarketing("scroll_depth", {
    depth,
    pageType,
    page: typeof window === "undefined" ? "unknown" : window.location.pathname,
  });
}

/** Answers the open question of whether anyone actually takes the file, and
 *  which of the two formats they take. */
export function trackTemplateDownload(
  templateSlug: string,
  format: "docx" | "pdf" = "docx"
): void {
  safeTrackMarketing("template_downloaded", {
    template: templateSlug,
    format,
    entry: entryPath(),
  });
}

/** Free-tool interaction. `action` is a coarse verb, never user input.
 *  `format` is set by tools that produce more than one file type, so the split
 *  between them is answerable without a separate tool id. */
export function trackToolUsed(
  tool: string,
  action: "started" | "downloaded" | "failed",
  format?: "docx" | "pdf"
): void {
  safeTrackMarketing("tool_used", {
    tool,
    action,
    entry: entryPath(),
    ...(format ? { format } : {}),
  });
}

/**
 * A click on a competitor's own site from a comparison page. Worth knowing: if a
 * comparison page mostly sends people to the competitor, the page is losing.
 */
export function trackOutboundClick(host: string): void {
  safeTrackMarketing("outbound_clicked", {
    host,
    page: typeof window === "undefined" ? "unknown" : window.location.pathname,
  });
}

/** Internal navigation, so dead-end pages and unused cross-links are visible. */
export function trackInternalNav(to: string, from: string, component: string): void {
  safeTrackMarketing("internal_nav_clicked", { to, from, component });
}

/** Which copy variant of the exit-intent/scroll popup and what fired it. */
export type PopupTrigger = "exit_intent" | "scroll";

/**
 * `page` and `entry` are added automatically rather than passed by callers, so
 * every popup across every placement (blog, share, pricing, compare,
 * templates, tools, /try) reports on the same shape without each call site
 * having to remember to include it. Without `page`, `variant` was the only way
 * to tell placements apart, which works until two placements reuse a variant
 * name by accident — `page` makes that impossible to lose track of.
 */
function popupContext(): { page: string; entry: string } {
  return {
    page: typeof window === "undefined" ? "unknown" : window.location.pathname,
    entry: entryPath(),
  };
}

export function trackPopupShown(variant: string, trigger: PopupTrigger): void {
  safeTrackMarketing("popup_shown", { variant, trigger, ...popupContext() });
}

export function trackPopupEmailSubmitted(variant: string, trigger: PopupTrigger): void {
  safeTrackMarketing("popup_email_submitted", { variant, trigger, ...popupContext() });
}

export function trackPopupSignupClicked(variant: string): void {
  safeTrackMarketing("popup_signup_clicked", { variant, ...popupContext() });
}

export function trackPopupDismissed(variant: string, trigger: PopupTrigger): void {
  safeTrackMarketing("popup_dismissed", { variant, trigger, ...popupContext() });
}

// ── In-app paywalls ─────────────────────────────────────────────────────────
//
// `feature` is the PlanLimits flag the modal was opened for, so conversion can
// be read per feature rather than per page: which locked control actually
// makes someone upgrade is the whole question these events exist to answer.
// `page` comes from popupContext and separates the same feature's paywall
// across placements (a locked toolbar button vs the version panel).

export function trackPaywallShown(feature: string): void {
  safeTrackMarketing("paywall_shown", { feature, ...popupContext() });
}

export function trackPaywallCtaClicked(feature: string): void {
  safeTrackMarketing("paywall_cta_clicked", { feature, ...popupContext() });
}

export function trackPaywallDismissed(feature: string): void {
  safeTrackMarketing("paywall_dismissed", { feature, ...popupContext() });
}

// ── SOP-to-SOP links ────────────────────────────────────────────────────────
//
// Two numbers decide whether linking SOPs was worth building: are people
// creating links at all, and does anyone follow one. `surface` separates a
// link followed inside the dashboard from one followed on a share link, an
// embed, or a client portal, since those are different arguments for the
// feature. No SOP ids and no titles: same rule as everything above.

export type SopLinkSurface = "dashboard" | "share" | "embed" | "client_portal" | "task";

export function trackSopLinkInserted(replacedExisting: boolean): void {
  safeTrackMarketing("sop_link_inserted", { replaced_existing: replacedExisting });
}

export function trackSopLinkFollowed(surface: SopLinkSurface): void {
  safeTrackMarketing("sop_link_followed", { surface });
}

// ── Signup funnel ───────────────────────────────────────────────────────────
//
// The signup page had no instrumentation at all, which meant the one number
// every marketing decision ultimately rolls up to (visitors who reach /signup
// and end up with an account) was unknowable. `/try` could tell you someone
// clicked through; nothing could tell you whether they finished.
//
// Same privacy constraints as everything above: no email, no identifiers.
// `context` is a coarse bucket derived from the redirect target, not the
// target itself, so an invite token can never leak into an event.

type SignupEvent =
  | "signup_viewed"
  | "signup_started"
  | "signup_submitted"
  | "signup_failed"
  | "signup_email_pending";

/** Why the visitor is on /signup, as a bucket. Never the raw redirect value. */
export type SignupContext = "claim" | "invite" | "direct";

/** Which control they used. Google is a separate path with its own drop-off. */
export type SignupMethod = "email" | "google";

/**
 * Coarsens a redirect target into a context bucket.
 *
 * `/invite/<token>` must never be sent as-is: the token identifies a specific
 * person's invitation.
 */
export function signupContext(redirectTo: string | undefined): SignupContext {
  if (!redirectTo) return "direct";
  if (redirectTo.startsWith("/invite/")) return "invite";
  if (redirectTo.startsWith("/claim")) return "claim";
  return "direct";
}

function safeTrackSignup(
  event: SignupEvent,
  props: Record<string, string | number | boolean>
): void {
  if (isInternalTraffic()) return;
  try {
    track(event, props);
  } catch {
    // Silent by design. See safeTrack above.
  }
  phCapture(event, props);
}

/** The form rendered. Denominator for every rate below. */
export function trackSignupViewed(context: SignupContext): void {
  safeTrackSignup("signup_viewed", { context, entry: entryPath() });
}

/**
 * First interaction with the form, fired once. The gap between viewed and
 * started is a page problem (wrong copy, wrong offer); the gap between started
 * and submitted is a form problem. Without both, you cannot tell them apart.
 */
export function trackSignupStarted(context: SignupContext, method: SignupMethod): void {
  safeTrackSignup("signup_started", { context, method });
}

/** Credentials sent, or the Google redirect kicked off. */
export function trackSignupSubmitted(context: SignupContext, method: SignupMethod): void {
  safeTrackSignup("signup_submitted", { context, method });
}

/**
 * `reason` is the developer-chosen category from the error mapper, never the
 * raw provider message, which can echo back the submitted address.
 */
export function trackSignupFailed(context: SignupContext, reason: string): void {
  safeTrackSignup("signup_failed", { context, reason });
}

/** Account created but parked behind email confirmation, a known drop-off cliff. */
export function trackSignupEmailPending(context: SignupContext): void {
  safeTrackSignup("signup_email_pending", { context });
}

// ── Onboarding and activation ───────────────────────────────────────────────
//
// The signup funnel above ends at "an account exists", which is not the same
// as "this product did something for them". These events cover the gap
// between those two points, and the second one is the only one that predicts
// whether the account is worth anything.
//
// Same constraints as everything above, with one addition that matters here:
// step 2 accepts free text describing the visitor's own process, and that
// text is their operational information. It is never sent. The event records
// only whether the answer came from a suggestion or was typed.

type OnboardingEvent =
  | "onboarding_started"
  | "onboarding_step_viewed"
  | "onboarding_step_completed"
  | "onboarding_step_skipped"
  | "onboarding_method_chosen"
  | "onboarding_resumed"
  | "activation_first_sop_saved"
  | "first_sop_sent"
  | "checklist_item_completed"
  | "checklist_dismissed";

/** Which flow they got. A `/try` visitor arrives already activated and is a
 *  different population; averaging the two hides both. */
export type OnboardingVariant = "cold" | "claim";
/** `input` is the third screen: the real generator, hosted inside the flow
 *  rather than on its own route, so a drop-off there is distinguishable from a
 *  drop-off on the two questions. */
export type OnboardingStep = "role" | "process" | "input";
/** Where the answer came from. Never the answer itself. */
export type ProcessAnswerSource = "suggested" | "custom";

function safeTrackOnboarding(
  event: OnboardingEvent,
  props: Record<string, string | number | boolean>
): void {
  if (isInternalTraffic()) return;
  try {
    track(event, props);
  } catch {
    // Silent by design. See safeTrack above.
  }
  phCapture(event, props);
}

/**
 * Coarse duration bucket.
 *
 * Bucketed rather than exact for the same reason step counts are: the useful
 * question is "did this take a minute or an afternoon", and an exact
 * millisecond figure edges toward describing one identifiable session.
 */
function durationBucket(startedAtMs: number): string {
  const seconds = Math.round((Date.now() - startedAtMs) / 1000);
  if (seconds < 60) return "under_1m";
  if (seconds < 180) return "1_3m";
  if (seconds < 600) return "3_10m";
  return "over_10m";
}

export function trackOnboardingStarted(variant: OnboardingVariant): void {
  safeTrackOnboarding("onboarding_started", { variant, entry: entryPath() });
}

export function trackOnboardingStepViewed(step: OnboardingStep): void {
  safeTrackOnboarding("onboarding_step_viewed", { step });
}

/**
 * `answer` is a fixed role id on step 1, and `suggested`/`custom` on step 2.
 * Passing the raw process description here would leak the visitor's own
 * operational detail into an analytics sink.
 */
export function trackOnboardingStepCompleted(step: OnboardingStep, answer: string): void {
  safeTrackOnboarding("onboarding_step_completed", { step, answer });
}

export function trackOnboardingStepSkipped(step: OnboardingStep): void {
  safeTrackOnboarding("onboarding_step_skipped", { step });
}

/** Which of the five real inputs they left onboarding through. This is the
 *  breakdown that answers which input produces activated users, as opposed to
 *  which input merely completes a generation. */
export function trackOnboardingMethodChosen(method: TryMethod): void {
  safeTrackOnboarding("onboarding_method_chosen", { method });
}

/** Came back to a half-finished flow. `gap` says how cold the return was. */
export function trackOnboardingResumed(
  step: OnboardingStep,
  gap: "same_day" | "next_day" | "later"
): void {
  safeTrackOnboarding("onboarding_resumed", { step, gap });
}

/**
 * Activation. The single event this whole flow exists to produce.
 *
 * Honest limit, the same one `trial_started` has in docs/measurement-gaps.md:
 * this fires from the browser and can be blocked. The database is the source
 * of truth for the activation *rate*; this event is for the *shape* of the
 * drop-off and the per-method breakdown.
 */
export function trackFirstSopSaved(
  method: TryMethod,
  source: "onboarding" | "self_serve" | "claim",
  startedAtMs?: number
): void {
  safeTrackOnboarding("activation_first_sop_saved", {
    method,
    source,
    ...(startedAtMs ? { duration: durationBucket(startedAtMs) } : {}),
  });
}

/** The week-one milestone: the SOP left the library. All three channels are
 *  free-plan features, so this is reachable without paying. */
export function trackFirstSopSent(channel: "share_link" | "pdf" | "docx"): void {
  safeTrackOnboarding("first_sop_sent", { channel });
}

export function trackChecklistItemCompleted(item: string): void {
  safeTrackOnboarding("checklist_item_completed", { item });
}

/** `done` is how many of the three were finished when they dismissed it.
 *  Dismissing at 0 is a different signal from dismissing at 2. */
export function trackChecklistDismissed(done: number): void {
  safeTrackOnboarding("checklist_dismissed", { done });
}
