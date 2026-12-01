import type { RangeDays } from "./types";

/**
 * The analytics epoch: the date this panel starts counting from.
 *
 * Why this exists rather than a delete button. Everything on the analytics page
 * is read from somewhere that should not be truncated:
 *
 *  - PostHog holds the behavioural events. There is no supported way to delete a
 *    date range through the query API, and even if there were, throwing away raw
 *    events is irreversible.
 *  - The first-party numbers come from live product tables (`workspaces`,
 *    `sops`, `anonymous_sops`). Those are business records, not analytics, and
 *    deleting rows to tidy a chart would delete real accounts and real SOPs.
 *
 * So the reset is a floor, not a deletion. Every window in this feature starts
 * at the later of "now minus the selected range" and this date, which means the
 * pre-launch period spent testing the product from a founder's own laptop stops
 * being counted, while the underlying data stays intact and the decision is
 * reversible by moving one date.
 *
 * Set `ANALYTICS_EPOCH` (YYYY-MM-DD) to reset again later. The hardcoded
 * fallback is the date the panel was first reset, so behaviour is defined
 * without the variable being present.
 */

/**
 * The first day the panel counts. Overridden by `ANALYTICS_EPOCH`.
 *
 * Set to the day *after* the reset was made, not the day of it. A same-day epoch
 * still includes the hours spent building and testing the reset itself, which is
 * the exact noise it exists to remove, and those hours would sit at the front of
 * every chart as a spike that never repeats.
 *
 * Note this is UTC midnight, so counting begins at 03:00 Amman time. A future
 * date is a supported state: `startsInFuture` reports it and every panel counts
 * nothing until it arrives, rather than quietly showing a one-day window.
 */
const EPOCH_FALLBACK = "2026-08-09";

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Start of the epoch day, in UTC.
 *
 * An unparseable or absurd value falls back rather than throwing: a typo in an
 * environment variable must not take the admin page down, and a silent fallback
 * to a known date is safer than a silent fallback to "all time", which would
 * quietly undo the reset.
 */
export function analyticsEpoch(): Date {
  const raw = process.env.ANALYTICS_EPOCH?.trim();
  const candidate = raw && ISO_DAY.test(raw) ? raw : EPOCH_FALLBACK;
  const parsed = new Date(`${candidate}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime())
    ? new Date(`${EPOCH_FALLBACK}T00:00:00.000Z`)
    : parsed;
}

export interface AnalyticsWindow {
  /** Inclusive lower bound for every query. */
  since: Date;
  sinceIso: string;
  /** Same value as `YYYY-MM-DD`, for series keys and date literals. */
  sinceDay: string;
  /** True when the epoch, not the selected range, decided the lower bound. */
  clampedToEpoch: boolean;
  /**
   * True when the epoch has not arrived yet, so nothing is counted at all.
   *
   * Distinct from "no data": the difference between "counting starts tomorrow"
   * and "nobody visited" is the whole meaning of an empty panel, and collapsing
   * them would read as a traffic collapse on the day a reset is scheduled.
   */
  startsInFuture: boolean;
  /**
   * Days the window actually covers. Below the selected range whenever the
   * epoch is more recent, which is the number the UI must quote: "30 days" is a
   * lie two days after a reset. Zero while `startsInFuture`.
   */
  effectiveDays: number;
}

/** Resolves the window for a range, never reaching back past the epoch. */
export function analyticsWindow(rangeDays: RangeDays): AnalyticsWindow {
  const epoch = analyticsEpoch();
  const now = Date.now();
  const requested = new Date(now - rangeDays * 86_400_000);
  const clampedToEpoch = epoch > requested;
  const since = clampedToEpoch ? epoch : requested;
  const startsInFuture = since.getTime() > now;

  return {
    since,
    sinceIso: since.toISOString(),
    sinceDay: since.toISOString().slice(0, 10),
    clampedToEpoch,
    startsInFuture,
    // Ceiling, so the partial first day counts as a day rather than rounding a
    // fresh reset down to zero. Genuinely zero before the epoch arrives, since
    // claiming "1 day" of a window that has not opened would be a lie the UI
    // then repeats.
    effectiveDays: startsInFuture
      ? 0
      : Math.max(1, Math.ceil((now - since.getTime()) / 86_400_000)),
  };
}

/**
 * The country the team works from, as an ISO 3166-1 alpha-2 code.
 *
 * Founder traffic is the largest single source of noise in a pre-revenue
 * product's analytics: at one point Jordan alone accounted for 174 of 341
 * pageviews, all of it us testing. The precise exclusion is the per-device flag
 * in `src/lib/internal-traffic.ts`, which stops events being sent at all. This
 * is the backstop for events already collected and for a browser where the flag
 * was never set (a different profile, a phone, a cleared localStorage).
 *
 * It is deliberately coarse and deliberately visible: it also removes genuine
 * visitors from this country, so both panels report how many events it dropped
 * rather than quietly shrinking the numbers.
 */
export function internalCountryCode(): string {
  const raw = process.env.ANALYTICS_INTERNAL_COUNTRY?.trim().toUpperCase();
  // Validated, not just trimmed: this value is interpolated into a HogQL string
  // literal, so anything other than two letters is rejected outright rather than
  // escaped.
  return raw && /^[A-Z]{2}$/.test(raw) ? raw : "JO";
}

/**
 * A UTC timestamp in the `YYYY-MM-DD HH:MM:SS` form ClickHouse parses.
 *
 * `toISOString()` is not usable directly: HogQL's `toDateTime` rejects the `T`
 * separator and the trailing `Z`, and the failure is a query error rather than a
 * wrong number, so it takes a whole panel out.
 */
export function toClickHouseDateTime(date: Date): string {
  return date.toISOString().slice(0, 19).replace("T", " ");
}
