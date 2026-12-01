/**
 * Types for the admin analytics panel.
 *
 * Every rate in here is paired with the counts it was computed from. That is
 * deliberate: at current volume a "80% conversion" is four events out of five,
 * and a percentage shown without its denominator invites decisions that the
 * data cannot support.
 */

/** Number of days a panel covers. Constrained so it can be interpolated into SQL. */
export type RangeDays = 7 | 30 | 90;

export const RANGE_OPTIONS: readonly RangeDays[] = [7, 30, 90];

export function parseRange(value: string | undefined): RangeDays {
  const n = Number(value);
  return RANGE_OPTIONS.includes(n as RangeDays) ? (n as RangeDays) : 30;
}

/**
 * A conversion step. `rate` is null when the previous step had too few events
 * for a percentage to mean anything, rather than being rounded into a number
 * that looks authoritative.
 */
export interface FunnelStep {
  label: string;
  count: number;
  /** Percentage of the previous step, or null when not yet meaningful. */
  rate: number | null;
  hint: string;
}

/** Below this many events in the preceding step, we show counts but no rate. */
export const MIN_FOR_RATE = 20;

/** Below this many samples, an interpretation is withheld as noise. */
export const MIN_FOR_INSIGHT = 30;

export interface DailyPoint {
  /** ISO date, YYYY-MM-DD. */
  day: string;
  signups: number;
  sops: number;
  anonGenerations: number;
}

export interface LabelledCount {
  label: string;
  count: number;
  /** Secondary figure, e.g. unique visitors alongside pageviews. */
  secondary?: number;
}

/**
 * How a window was actually bounded, carried alongside the numbers it produced.
 *
 * Every panel is clamped to the analytics epoch (see `epoch.ts`), so "30 days"
 * is wrong for the first month after a reset. Shipping the real start date with
 * the data means the UI cannot label a three-day window as a month, which is the
 * kind of error that survives for weeks because nothing about it looks broken.
 */
export interface WindowMeta {
  /** First day counted, as YYYY-MM-DD. */
  since: string;
  /** True when the epoch, not the selected range, set the lower bound. */
  clampedToEpoch: boolean;
  /** True when counting has not begun yet, so empty means "not yet", not "nobody". */
  startsInFuture: boolean;
  /** Days actually covered, which is at most the selected range. Zero before the epoch. */
  effectiveDays: number;
}

export interface FirstPartyMetrics extends WindowMeta {
  rangeDays: RangeDays;
  funnel: readonly FunnelStep[];
  daily: readonly DailyPoint[];
  inputMix: readonly LabelledCount[];
  anonInputMix: readonly LabelledCount[];
  engagement: readonly LabelledCount[];
  /** Workspaces by plan. */
  planMix: readonly LabelledCount[];
  /** Activation: how far new workspaces get. */
  activation: readonly FunnelStep[];
  /** Which paid/advanced features are actually touched. */
  featureAdoption: readonly LabelledCount[];
  /** Sharing surfaces, which is the product's viral edge. */
  sharing: readonly LabelledCount[];
  /** True when any series hit the row cap and is therefore incomplete. */
  truncated: boolean;
  /**
   * Workspaces owned by an admin account, excluded from every figure above.
   *
   * Reported rather than silently dropped: at this volume the founder's own test
   * workspaces are a large share of the rows, and knowing the count is the
   * difference between "activation is 40%" and "activation is 40% of four real
   * workspaces".
   */
  excludedAdminWorkspaces: number;
}

/**
 * One Core Web Vital: the percentile, and the number of events it was actually
 * computed over.
 *
 * The two fields travel together on purpose. A `$web_vitals` event carries
 * whichever metrics finished before PostHog flushed it, so a single event is
 * almost never a sample of all five. Measured on 2026-08-23: 37 events carried
 * 22 FCP values and 11 LCP values. Reporting the event count as the sample size
 * for every metric therefore overstated FCP by 1.7x and LCP by 3.4x, and pushed
 * both past `MIN_FOR_INSIGHT` so the panel issued two verdicts it had no
 * distribution for. That is the exact failure `vitalInsight` was written to
 * prevent, reintroduced through the denominator rather than the threshold.
 *
 * It also produced an impossible reading, which is what gave it away: FCP p75
 * 3.34s against LCP p75 2.51s. Within one page load LCP can never precede FCP.
 * Two percentiles over two different subsets can say anything.
 */
export interface VitalSample {
  /** p75, or null when no event carried this metric. Milliseconds, except CLS. */
  value: number | null;
  /**
   * Events that actually carried this metric, which is the denominator the
   * percentile was computed over. Never the `$web_vitals` event count.
   */
  samples: number;
}

export interface WebVitals {
  lcp: VitalSample;
  inp: VitalSample;
  fcp: VitalSample;
  ttfb: VitalSample;
  /** p75 unitless. */
  cls: VitalSample;
  /**
   * Total `$web_vitals` events in the window.
   *
   * Kept for context only. It is not a valid sample size for any single metric,
   * and must never be passed to `vitalInsight`.
   */
  events: number;
}

export interface AudienceSummary {
  visitors: number;
  sessions: number;
  pageviews: number;
  /**
   * Median seconds between a session's first and last event. Median, not mean:
   * see the `sessionLength` query for why the mean was seven times larger and
   * described one visit.
   */
  medianSessionSeconds: number;
  bouncedSessions: number;
  bouncePct: number | null;
  pagesPerSession: number | null;
}

export interface PostHogDaily {
  day: string;
  views: number;
  visitors: number;
  sessions: number;
}

/**
 * PostHog results are a discriminated union rather than an optional object, so
 * a missing API key is a state the UI has to handle explicitly instead of
 * rendering zeroes that look like "no traffic".
 */
export type PostHogMetrics =
  | { configured: false; reason: string }
  | (WindowMeta & {
      configured: true;
      audience: AudienceSummary;
      daily: readonly PostHogDaily[];
      topPages: readonly LabelledCount[];
      entryPages: readonly LabelledCount[];
      exitPages: readonly LabelledCount[];
      referrers: readonly LabelledCount[];
      /**
       * Pageviews credited to a source by their `utm_source` tag because no
       * referrer was sent. ChatGPT is the reason this is not zero: it strips the
       * referrer and tags the URL, so without this it reads as "direct".
       * Surfaced so the reassignment is visible rather than silent.
       */
      referrersFromUtm: number;
      utmSources: readonly LabelledCount[];
      utmCampaigns: readonly LabelledCount[];
      devices: readonly LabelledCount[];
      browsers: readonly LabelledCount[];
      operatingSystems: readonly LabelledCount[];
      countries: readonly LabelledCount[];
      cities: readonly LabelledCount[];
      scrollDepth: readonly LabelledCount[];
      ctaClicks: readonly LabelledCount[];
      clickedElements: readonly LabelledCount[];
      customEvents: readonly LabelledCount[];
      webVitals: WebVitals;
      deadClicks: number;
      rageClicks: number;
      exceptions: number;
      replays: number;
      /** Events excluded because they came from a dev host. */
      devEventsExcluded: number;
      /**
       * Events excluded as the team's own, by country. The coarse backstop to the
       * per-device flag in `src/lib/internal-traffic.ts`.
       */
      internalEventsExcluded: number;
      /**
       * Events dropped as self-declared automation: a headless browser, or a
       * user agent naming itself a bot, crawler, spider or scripting library.
       */
      botEventsExcluded: number;
      /**
       * Sessions dropped because nothing in them required a person: no scroll,
       * no click, no unload. Kept separate from `botEventsExcluded` because
       * that one is a self-declaration and this one is inferred from behaviour,
       * so the two should be reviewable independently.
       *
       * Replaced the desktop-Linux heuristic on 2026-08-23, which guessed from
       * the operating system, dropped real Linux visitors, and missed the
       * headless Chrome on Windows that is most of the automation here.
       */
      crawlerSessionsExcluded: number;
      /** Pageviews inside those sessions. Explains a shrunken top-pages list. */
      crawlerPageviewsExcluded: number;
      /** The country code being treated as internal, so the filter is checkable. */
      internalCountry: string;
      /** Set when the query succeeded but PostHog returned an error for a panel. */
      partialError: string | null;
    });

export interface VercelDaily {
  day: string;
  visitors: number;
  pageviews: number;
}

/**
 * Vercel Web Analytics: the same shape of data as PostHog, but counted for
 * every visitor rather than only those who consented. See vercel-api.ts for why
 * that distinction decides which panel you should trust.
 */
export type VercelMetrics =
  | { configured: false; reason: string }
  | (WindowMeta & {
      configured: true;
      visitors: number;
      pageviews: number;
      /**
       * Visitors dropped by the desktop-Linux bot heuristic, so the panel can
       * say what it removed instead of silently disagreeing with Vercel's own
       * dashboard, which applies no such filter.
       */
      botVisitorsExcluded: number;
      /** Complete-coverage stand-in for bounce rate, which the API omits. */
      pageviewsPerVisitor: number | null;
      pages: readonly LabelledCount[];
      referrers: readonly LabelledCount[];
      countries: readonly LabelledCount[];
      devices: readonly LabelledCount[];
      browsers: readonly LabelledCount[];
      daily: readonly VercelDaily[];
      /** The OData filter applied, shown in the UI so the numbers are checkable. */
      filterApplied: string;
      /** Always false: Vercel does not expose bounce rate. */
      bounceRateAvailable: boolean;
    });

/** Severity drives the colour and ordering of an explanation. */
export type InsightLevel = "good" | "watch" | "problem" | "info";

/**
 * A generated explanation of a live number.
 *
 * `metric` is the observed value rendered as text so the explanation always
 * quotes the figure it is talking about. Without that, advice drifts away from
 * the data it was derived from as soon as the data moves.
 */
export interface Insight {
  level: InsightLevel;
  title: string;
  metric: string;
  meaning: string;
  action: string;
  /** Which section this explains, used to group them under the numbers. */
  section: InsightSection;
}

export type InsightSection =
  | "funnel"
  | "activation"
  | "inputs"
  | "audience"
  | "acquisition"
  | "content"
  | "performance"
  | "quality"
  | "data";
