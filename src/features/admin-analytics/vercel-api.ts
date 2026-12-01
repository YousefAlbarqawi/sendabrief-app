import { analyticsWindow, internalCountryCode } from "./epoch";
import type { LabelledCount, RangeDays, VercelMetrics } from "./types";

/**
 * Vercel Web Analytics.
 *
 * Correction to an earlier note in this file: there **is** a read API. It lives
 * under `/v1/query/web-analytics/*`, not `/v1/web-analytics/*`, which is why an
 * earlier round of probing came back 404 on every path and wrongly concluded the
 * data was dashboard-only. The endpoints are in Vercel's published OpenAPI
 * document at https://openapi.vercel.sh.
 *
 * This matters more than a corrected path, because Vercel and PostHog do not
 * measure the same population:
 *
 *   Vercel counts every visitor. PostHog counts only visitors who accepted the
 *   consent banner.
 *
 * Over the same 30 days that produced 2 consented visitors in PostHog, Vercel
 * recorded 123 real ones. Anything shaped like "where does traffic come from"
 * has to be read from Vercel, or it is being read from a rounding error.
 *
 * Two limits, both plan-gated rather than technical:
 *
 *  - Custom events (`/events/*`) need a Pro or Enterprise plan.
 *  - UTM dimensions need Enterprise or the Web Analytics Plus add-on.
 *
 * And one genuine gap: **bounce rate is not in the API.** The string "bounce"
 * does not appear anywhere in the OpenAPI document; every dimension returns only
 * `visitors` and `pageviews`. Vercel's own dashboard shows it, so the data
 * exists server-side, but it is not exposed. What this module returns instead is
 * `pageviewsPerVisitor`, which is derivable from complete data and answers
 * nearly the same question: at 1.0 essentially everybody leaves after one page.
 * True bounce rate, measured per session, comes from PostHog and is labelled
 * there as consented-only.
 *
 * Requires `VERCEL_API_TOKEN` and `VERCEL_PROJECT_ID`. Inert without them.
 */

const API = "https://api.vercel.com/v1/query/web-analytics";

interface AggregateRow {
  visitors?: number;
  pageviews?: number;
  timestamp?: string;
  requestPath?: string;
  referrerHostname?: string;
  country?: string;
  deviceType?: string;
  browserName?: string;
  osName?: string;
}

interface VercelResponse {
  data?: AggregateRow[] | { visitors?: number; pageviews?: number };
  error?: { code?: string; message?: string };
}

/**
 * Excludes our own traffic and the logged-in app from the marketing numbers.
 *
 * Without this the figures are actively misleading: Jordan alone accounted for
 * 174 of 341 pageviews, which is the two of us testing, and /dashboard views are
 * existing customers rather than acquisition. OData syntax, per the API.
 *
 * The country comes from `internalCountryCode()` so this filter and the PostHog
 * one cannot drift apart: the two panels sit next to each other and are compared
 * directly, so excluding different populations would make the comparison lie.
 */
/**
 * Vercel's label for desktop Linux, verified against the live API.
 *
 * It is `GNU/Linux`, not `Linux`. This matters more than it looks: Vercel
 * validates filter *fields* (an unknown one is a 400) but not filter *values*,
 * so `osName ne 'Linux'` is accepted, matches every row, and silently filters
 * nothing. Measured on 2026-08-16: the same window returned 32 visitors both
 * with and without that clause, and 20 once the string was right.
 *
 * PostHog labels the same thing `Linux`, which is why the two filters use
 * different strings for the same population. Do not unify them.
 */
const VERCEL_LINUX = "GNU/Linux";

/** Excludes our own traffic and the logged-in app. */
function marketingFilter(): string {
  return `country ne '${internalCountryCode()}' and not startswith(requestPath,'/dashboard')`;
}

/**
 * The marketing filter plus the bot heuristic, which is what every headline
 * number should use.
 *
 * Desktop Linux is 3-4% of real traffic on a business site. It was 12 of 32
 * visitors here and 25 of 55 pageviews, arriving one page deep with no
 * scrolling, which is scrapers and LLM fetchers rather than people. Matches the
 * PostHog filter so the two panels describe the same population.
 */
function humanFilter(): string {
  return `${marketingFilter()} and osName ne '${VERCEL_LINUX}'`;
}

/**
 * The upper bound to send to Vercel: the next UTC midnight, not "now".
 *
 * Vercel truncates `until` down to the start of its day, so passing the current
 * timestamp silently drops everything that happened today. Measured against the
 * live API on 2026-08-14, the same window returned 12 visitors / 27 pageviews
 * with `until = now` and 17 / 32 with the day included, and the number stayed
 * frozen through the day no matter how often the page was reloaded, which reads
 * as a caching bug rather than a truncated window.
 *
 * The bound is exclusive, so this cannot pull in tomorrow.
 */
function endOfTodayUtcIso(): string {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)
  ).toISOString();
}

function labelOf(row: AggregateRow, dimension: keyof AggregateRow): string {
  const raw = row[dimension];
  if (typeof raw !== "string" || raw.length === 0) {
    // Vercel returns an empty string for "no referrer", which reads as a blank
    // row rather than as the largest and most important bucket.
    return dimension === "referrerHostname" ? "Direct / none" : "(unknown)";
  }
  return raw;
}

export async function getVercelMetrics(
  rangeDays: RangeDays
): Promise<VercelMetrics> {
  const token = process.env.VERCEL_API_TOKEN?.trim();
  const projectId = process.env.VERCEL_PROJECT_ID?.trim();
  const teamId = process.env.VERCEL_TEAM_ID?.trim();

  if (!token || !projectId) {
    return {
      configured: false,
      reason:
        "Add VERCEL_API_TOKEN and VERCEL_PROJECT_ID to show traffic counted for every visitor, not only those who accepted the consent banner.",
    };
  }

  // Never reaches back past the analytics epoch, so a reset applies here too.
  // Without this the Vercel panel would still show the pre-reset months while
  // every other panel started fresh, and the two would be read as contradictory.
  const period = analyticsWindow(rangeDays);
  const since = period.sinceIso;
  const until = endOfTodayUtcIso();
  const filter = humanFilter();

  const call = async (
    path: "visits/count" | "visits/aggregate",
    extra: Record<string, string> = {}
  ): Promise<VercelResponse> => {
    const params = new URLSearchParams({ projectId, since, until, filter });
    if (teamId) params.set("teamId", teamId);
    for (const [k, v] of Object.entries(extra)) params.append(k, v);
    const res = await fetch(`${API}/${path}?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    const body = (await res.json()) as VercelResponse;
    if (!res.ok) {
      throw new Error(body.error?.message ?? `HTTP ${res.status}`);
    }
    return body;
  };

  const aggregate = async (
    by: string,
    limit = 12
  ): Promise<AggregateRow[]> => {
    const body = await call("visits/aggregate", { by, limit: String(limit) });
    return Array.isArray(body.data) ? body.data : [];
  };

  const toCounts = (
    rows: AggregateRow[],
    dimension: keyof AggregateRow
  ): LabelledCount[] =>
    rows
      .map((r) => ({
        label: labelOf(r, dimension),
        // Headline number is visitors: pageviews double-count refreshes, and
        // "how many people saw this" is the question being asked.
        count: r.visitors ?? 0,
        secondary: r.pageviews ?? 0,
      }))
      .sort((a, b) => b.count - a.count);

  try {
    const [total, unfiltered, pages, referrers, countries, devices, browsers, daily] =
      await Promise.all([
        call("visits/count"),
        // Same window without the bot clause, so the panel can say how much it
        // dropped rather than quietly showing a smaller number than Vercel's
        // own dashboard does.
        (async () => {
          const params = new URLSearchParams({
            projectId,
            since,
            until,
            filter: marketingFilter(),
          });
          if (teamId) params.set("teamId", teamId);
          const res = await fetch(`${API}/visits/count?${params.toString()}`, {
            headers: { Authorization: `Bearer ${token}` },
            cache: "no-store",
          });
          return res.ok ? ((await res.json()) as VercelResponse) : null;
        })(),
        aggregate("requestPath", 20),
        aggregate("referrerHostname", 12),
        aggregate("country", 12),
        aggregate("deviceType", 6),
        aggregate("browserName", 8),
        aggregate("day", 92),
      ]);

    const totals = (
      Array.isArray(total.data) ? {} : (total.data ?? {})
    ) as { visitors?: number; pageviews?: number };
    const visitors = totals.visitors ?? 0;
    const pageviews = totals.pageviews ?? 0;

    const rawTotals = (
      unfiltered && !Array.isArray(unfiltered.data) ? (unfiltered.data ?? {}) : {}
    ) as { visitors?: number; pageviews?: number };
    const botVisitorsExcluded = Math.max(0, (rawTotals.visitors ?? visitors) - visitors);

    return {
      configured: true,
      visitors,
      pageviews,
      botVisitorsExcluded,
      pageviewsPerVisitor:
        visitors > 0 ? Math.round((pageviews / visitors) * 100) / 100 : null,
      pages: toCounts(pages, "requestPath"),
      referrers: toCounts(referrers, "referrerHostname"),
      countries: toCounts(countries, "country"),
      devices: toCounts(devices, "deviceType"),
      browsers: toCounts(browsers, "browserName"),
      daily: daily
        .map((r) => ({
          day: (r.timestamp ?? "").slice(0, 10),
          visitors: r.visitors ?? 0,
          pageviews: r.pageviews ?? 0,
        }))
        .filter((d) => d.day.length === 10),
      filterApplied: filter,
      bounceRateAvailable: false,
      since: period.sinceDay,
      clampedToEpoch: period.clampedToEpoch,
      startsInFuture: period.startsInFuture,
      effectiveDays: period.effectiveDays,
    };
  } catch (err) {
    return {
      configured: false,
      reason: `Vercel Web Analytics request failed: ${
        err instanceof Error ? err.message : String(err)
      }`,
    };
  }
}
