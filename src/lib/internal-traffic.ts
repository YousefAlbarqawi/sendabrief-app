/**
 * Internal-traffic exclusion, per device.
 *
 * The problem this solves: the founder's own browsing is indistinguishable from
 * a real visitor's, and at pre-revenue volume it is most of the data. Testing a
 * marketing page fifteen times produces fifteen pageviews, a plausible-looking
 * scroll-depth distribution, and a bounce rate that describes nobody.
 *
 * Two mechanisms exist, and they answer different questions:
 *
 *  - This module stops events being *sent* from a marked device. It is exact:
 *    it excludes that browser and nothing else, so real visitors from the same
 *    country and the same platform are still counted.
 *  - `internalCountryCode()` in the admin feature filters events that were
 *    already collected. It is coarse and lossy, and only a backstop.
 *
 * Deliberately not inferred from platform or geolocation. "macOS in Jordan"
 * describes the founder's laptop but also describes a genuine prospect, and a
 * heuristic that silently discards a whole segment is worse than no exclusion,
 * because the loss is invisible. A flag the founder sets once is unambiguous.
 *
 * Stored in `localStorage`, like consent, so it is never transmitted anywhere
 * and cannot become a cookie to disclose. The tradeoff is that it is per browser
 * profile and is lost when site data is cleared, which is why the server-side
 * backstop exists.
 *
 * To mark a device: visit any page with `?internal=1`. To unmark it: `?internal=0`.
 */

const KEY = "sendabrief:internal-traffic";
const PARAM = "internal";

/** True when this browser is marked as the team's own and must not be counted. */
export function isInternalTraffic(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    // Storage blocked. Fail towards counting the visit: treating an unknown
    // browser as internal would silently drop real visitors.
    return false;
  }
}

/**
 * Applies `?internal=1` or `?internal=0` if present, then reports the state.
 *
 * Called before analytics start, so marking a device takes effect on the same
 * page load that sets it rather than on the next one. Returns the resulting
 * state so the caller does not need a second read.
 */
export function syncInternalTrafficFlag(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const value = new URLSearchParams(window.location.search).get(PARAM);
    if (value === "1") window.localStorage.setItem(KEY, "1");
    else if (value === "0") window.localStorage.removeItem(KEY);
  } catch {
    // Malformed query string or blocked storage. Fall through to the read.
  }
  return isInternalTraffic();
}
