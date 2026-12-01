/**
 * Which tab continues into onboarding after an email confirmation.
 *
 * The problem this solves: confirming by email leaves two tabs open, the one
 * they signed up in and the one the mail client opened. Both can detect the
 * new session, so without coordination both navigate into onboarding and the
 * person is left choosing between two identical tabs.
 *
 * The confirmation tab tries to close itself first. Only when the browser
 * refuses (which is the usual outcome, since `window.close()` is ignored for
 * tabs a script did not open) does it claim the role here, and the signup tab
 * stands down on its next poll.
 *
 * localStorage rather than BroadcastChannel: this needs to survive being
 * written a second or two before the other tab reads it, and it needs to work
 * when the signup tab was backgrounded. Both tabs are same-origin, so they
 * share it. Two different browsers share nothing, which is correct: in that
 * case the signup tab can never see the session either, so there is nothing
 * to coordinate.
 */

const CLAIM_KEY = "sendabrief:onboarding-claimed";

/** Where a confirmed signup goes. One constant so the poll, the confirmation
 *  tab, and the manual fallback cannot drift apart. */
export const ONBOARDING_DESTINATION = "/dashboard/welcome";

/** A claim older than this is stale: a leftover from an earlier signup on this
 *  browser, not a tab that is live right now. */
const CLAIM_TTL_MS = 60_000;

/** Marks this tab as the one continuing into onboarding. */
export function claimOnboarding(): void {
  try {
    window.localStorage.setItem(CLAIM_KEY, String(Date.now()));
  } catch {
    // Private mode or blocked storage. Worst case both tabs continue, which is
    // untidy but not broken, and is strictly better than neither continuing.
  }
}

/** True when another tab has just taken the onboarding role. */
export function onboardingClaimedElsewhere(): boolean {
  try {
    const raw = window.localStorage.getItem(CLAIM_KEY);
    if (!raw) return false;

    const at = Number(raw);
    if (!Number.isFinite(at)) return false;

    return Date.now() - at < CLAIM_TTL_MS;
  } catch {
    return false;
  }
}

/** Clears the claim, so a later signup in this browser starts clean. */
export function clearOnboardingClaim(): void {
  try {
    window.localStorage.removeItem(CLAIM_KEY);
  } catch {
    // Nothing to do. A stale claim expires on its own via the TTL.
  }
}
