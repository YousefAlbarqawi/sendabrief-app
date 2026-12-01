import {
  analyticsWindow,
  internalCountryCode,
  toClickHouseDateTime,
} from "./epoch";
import type {
  AudienceSummary,
  LabelledCount,
  PostHogDaily,
  PostHogMetrics,
  RangeDays,
  VitalSample,
  WebVitals,
} from "./types";

/**
 * Server-side PostHog queries via the HogQL query API.
 *
 * The personal API key used here can read all project data, so it lives only in
 * `POSTHOG_PERSONAL_API_KEY` and is never referenced from a client component.
 * Note the deliberate absence of `NEXT_PUBLIC_`: prefixing it would inline the
 * key into the browser bundle and hand every visitor read access to the whole
 * PostHog project.
 *
 * Inert without the key, following the same principle as `initPostHog`: the
 * feature reports itself unconfigured rather than half-working or throwing.
 *
 * Four things to remember when reading anything this returns:
 *
 *  1. Every total is a FLOOR, not a count. Tracking is off entirely on the
 *     excluded routes, ad blockers stop an unknown share, and the real-visitor
 *     test below deliberately drops anyone who leaves without interacting.
 *     (The consent banner this note used to cite is long gone; PostHog now
 *     initialises for everyone. See posthog-client.ts.)
 *  2. Every query filters to the production host. Local development sends to the
 *     same project, and unfiltered numbers were measurably wrong: 24 of the
 *     first 74 events came from localhost, which dragged the LCP percentile
 *     around and put dev-only routes in the top pages list.
 *  3. Every window starts at the analytics epoch (see epoch.ts), and events from
 *     the team's own country are excluded. Both are noise filters, and both are
 *     reported back to the UI as counts rather than applied silently.
 *  4. Only sessions that did something a person has to do are counted at all.
 *     See `humanSession`. Loading a page is not evidence of a person, and at
 *     this site's volume most page loads are not people. Measured 2026-08-23:
 *     51 of 77 external sessions never scrolled, clicked or unloaded.
 */

const POSTHOG_API_HOST = "https://eu.posthog.com";

/** Hosts whose events count as real traffic. */
const PROD_HOST = "sendabrief.com";

interface HogQLResponse {
  results?: unknown[][];
  error?: string;
  detail?: string;
}

async function hogql(key: string, query: string): Promise<unknown[][]> {
  const projectId = process.env.POSTHOG_PROJECT_ID?.trim() || "@current";

  const res = await fetch(
    `${POSTHOG_API_HOST}/api/projects/${projectId}/query/`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ query: { kind: "HogQLQuery", query } }),
      cache: "no-store",
    }
  );

  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as HogQLResponse | null;
    throw new Error(body?.detail ?? body?.error ?? `HTTP ${res.status}`);
  }

  const body = (await res.json()) as HogQLResponse;
  return body.results ?? [];
}

function text(cell: unknown): string {
  if (typeof cell === "string" && cell.length > 0) {
    // PostHog uses $direct for "no referrer", which is jargon in a UI.
    return cell === "$direct" ? "Direct / none" : cell;
  }
  if (typeof cell === "number") return String(cell);
  if (Array.isArray(cell)) {
    const joined = cell.filter((c) => typeof c === "string").join(" ");
    return joined.length > 0 ? joined : "(no text)";
  }
  return "(not set)";
}

function num(cell: unknown): number {
  if (typeof cell === "number") return cell;
  const n = Number(cell ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function toLabelled(rows: unknown[][]): LabelledCount[] {
  return rows.map((r) => ({
    label: text(r[0]),
    count: num(r[1]),
    ...(r.length > 2 ? { secondary: num(r[2]) } : {}),
  }));
}

export async function getPostHogMetrics(
  rangeDays: RangeDays
): Promise<PostHogMetrics> {
  const key = process.env.POSTHOG_PERSONAL_API_KEY?.trim();
  if (!key) {
    return {
      configured: false,
      reason:
        "Add POSTHOG_PERSONAL_API_KEY to enable these panels. Create one in PostHog under Settings, Personal API keys, scoped to read query data.",
    };
  }

  // The window starts at the later of "now minus the range" and the analytics
  // epoch, so a reset takes effect on every panel at once instead of having to be
  // remembered per query. `toClickHouseDateTime` output is a fixed-width
  // timestamp derived from a Date, and the country code is validated to two
  // letters, so neither interpolation can inject SQL.
  const period = analyticsWindow(rangeDays);
  const since = toClickHouseDateTime(period.since);
  const country = internalCountryCode();

  const win = `timestamp >= toDateTime('${since}')`;
  const prod = `properties.$host = '${PROD_HOST}'`;
  // Backstop for founder traffic already collected, and for a browser where the
  // per-device flag was never set. See epoch.ts for why this is coarse on
  // purpose, and `internalEventsExcluded` for how much it drops.
  //
  // `ifNull` is load-bearing: a bare `!=` against a NULL property evaluates to
  // NULL, which is falsy, so every event PostHog could not geolocate would be
  // dropped from all traffic panels rather than only ours.
  const external = `ifNull(properties.$geoip_country_code, '') != '${country}'`;

  /**
   * Automation that announces itself: a headless browser, a user agent that
   * names itself a bot, crawler, spider or scripting library, or a named AI
   * fetcher. Real browsers do not carry any of these strings.
   *
   * The AI fetchers are listed by name because the generic patterns miss them.
   * `Google-NotebookLM` contains no "bot", no "crawler" and no "spider", so it
   * was counted as two human visitors until 2026-08-23. `ChatGPT-User`,
   * `Google-Extended`, `meta-externalagent` and `anthropic-ai` have the same
   * shape. This list will need adding to: every model vendor ships a fetcher
   * and they do not follow a naming convention.
   *
   * These are still self-declarations, not heuristics, which is why they belong
   * in this filter rather than alongside the Linux-desktop guess below. A real
   * browser has no reason to put "NotebookLM" in its user agent.
   */
  const declaredBot = `(
      ifNull(properties.$browser, '') ILIKE '%headless%'
      OR ifNull(properties.$raw_user_agent, '') ILIKE '%headless%'
      OR ifNull(properties.$raw_user_agent, '') ILIKE '%bot%'
      OR ifNull(properties.$raw_user_agent, '') ILIKE '%crawler%'
      OR ifNull(properties.$raw_user_agent, '') ILIKE '%spider%'
      OR ifNull(properties.$raw_user_agent, '') ILIKE '%python%'
      OR ifNull(properties.$raw_user_agent, '') ILIKE '%curl%'
      OR ifNull(properties.$raw_user_agent, '') ILIKE '%wget%'
      OR ifNull(properties.$raw_user_agent, '') ILIKE '%notebooklm%'
      OR ifNull(properties.$raw_user_agent, '') ILIKE '%chatgpt%'
      OR ifNull(properties.$raw_user_agent, '') ILIKE '%oai-search%'
      OR ifNull(properties.$raw_user_agent, '') ILIKE '%perplexity%'
      OR ifNull(properties.$raw_user_agent, '') ILIKE '%anthropic%'
      OR ifNull(properties.$raw_user_agent, '') ILIKE '%claude-web%'
      OR ifNull(properties.$raw_user_agent, '') ILIKE '%claudebot%'
      OR ifNull(properties.$raw_user_agent, '') ILIKE '%google-extended%'
      OR ifNull(properties.$raw_user_agent, '') ILIKE '%externalagent%'
      OR ifNull(properties.$raw_user_agent, '') ILIKE '%cohere-ai%'
    )`;

  /**
   * Events that only a person can cause. This is the whole real-visitor test.
   *
   * Replaced the desktop-Linux heuristic on 2026-08-23. That rule guessed at a
   * visitor's identity from their operating system, dropped 23 pageviews, and
   * still let through most of the automation, because the crawlers hitting this
   * site run Chrome on Windows. Asking what a session *did* is both stricter and
   * fairer: it keeps a real Linux visitor and drops a headless Chrome one.
   *
   * What is deliberately NOT on this list is the important part:
   *
   *  - `$pageview` fires on load, which is the thing a crawler does.
   *  - `$web_vitals` is emitted by PostHog itself a few seconds after load, with
   *    no user involvement. This one matters: an earlier version of this filter
   *    accepted any session lasting 5 seconds, and every session it admitted on
   *    that basis turned out to be exactly `$pageview + $web_vitals`, six of the
   *    thirteen at 800x600, the headless-browser default viewport. Elapsed time
   *    certifies nothing when the analytics library supplies the second event.
   *  - `popup_shown` and `paywall_shown` are fired by our own scroll and
   *    exit-intent triggers, not by a decision the visitor made.
   *
   * `$autocapture` is a click. The custom events are all explicit intent.
   *
   * `$pageleave` is NOT here, and that is a correction rather than an oversight.
   * It was, and it let 11 of 26 sessions through on nothing else: bursts of one
   * to eight seconds, no scroll, no click, hopping country between consecutive
   * hits (04:51:44 US, 04:51:50 US, 04:52:05 VN, 04:52:12 VN). A headless
   * browser navigating away fires `pagehide` exactly like a person closing a
   * tab, so an unload on its own proves nothing. It still counts when paired
   * with real dwell time, via PAGELEAVE_DWELL_SECONDS below.
   */
  const REAL_VISITOR_EVENTS = [
    "scroll_depth",
    "$autocapture",
    "$rageclick",
    "cta_clicked",
    "internal_nav_clicked",
    "outbound_clicked",
    "template_downloaded",
    "tool_used",
    "popup_dismissed",
    "popup_email_submitted",
    "popup_signup_clicked",
    "try_generation_started",
    "sop_link_followed",
  ];

  /**
   * Seconds a session must last, alongside a real unload, to count without any
   * scroll or click.
   *
   * This is the second half of the test, and it exists to keep the reader who
   * genuinely read. Requiring a scroll or a click outright was measurably too
   * strict: it dropped a 246-second visit and one of the nine pageviews arriving
   * from Google, which Search Console independently confirms as a human clicking
   * a search result.
   *
   * 30 seconds is chosen from the observed gap rather than by feel. The
   * unload-only sessions on this property fall into two clusters with nothing
   * between them: crawl bursts at 0 to 8 seconds, and readers at 58, 79 and 246.
   * Anything from roughly 10 to 50 would draw the same line today; 30 leaves
   * room on both sides as volume grows.
   *
   * Verified over the 15 days since the epoch: 17 sessions counted, all 9
   * Google-referred pageviews kept, and zero sessions remaining that last under
   * 30 seconds without a scroll or a click.
   */
  const PAGELEAVE_DWELL_SECONDS = 30;

  /** Everything that survives the host, country and self-declared-bot filters. */
  const notInternal = `${win} AND ${prod} AND ${external}`;
  const preBehaviour = `${notInternal} AND NOT ${declaredBot}`;

  /**
   * Sessions that did something a person has to do.
   *
   * Applied per session rather than per event so that a visitor's whole visit
   * survives once they prove they are real. Filtering event by event would keep
   * the scroll and discard the pageview that preceded it, which would corrupt
   * every count on the page.
   *
   * Measured 2026-08-23 over the 15 days since the epoch: 77 external sessions
   * in, 17 out. The check that this is not simply deleting real people: all 9
   * pageviews referred from google.com survive, and Search Console
   * independently confirms those as human clicks on a search result.
   *
   * The known cost, stated rather than hidden: a genuine visitor who lands,
   * reads a page that fits on one screen without scrolling, and leaves inside
   * 30 seconds is indistinguishable from a fetcher and is dropped. This panel
   * therefore reports a floor on real traffic, which is the right direction to
   * be wrong in when the alternative is presenting crawlers as an audience.
   */
  const humanSession = `$session_id IN (
      SELECT $session_id FROM events
      WHERE ${preBehaviour} AND $session_id IS NOT NULL
      GROUP BY $session_id
      HAVING countIf(event IN (${REAL_VISITOR_EVENTS.map((e) => `'${e}'`).join(", ")})) > 0
          OR (
            countIf(event = '$pageleave') > 0
            AND dateDiff('second', min(timestamp), max(timestamp)) >= ${PAGELEAVE_DWELL_SECONDS}
          )
    )`;

  const base = `${preBehaviour} AND ${humanSession}`;

  /** Groups a property, ordered by frequency. */
  const breakdown = (prop: string, limit = 10, event = "$pageview"): string =>
    `SELECT ${prop} AS k, count() AS n FROM events
     WHERE event = '${event}' AND ${base} GROUP BY k ORDER BY n DESC LIMIT ${limit}`;

  const q = {
    audience: `SELECT
        uniq(person_id) AS visitors,
        uniq($session_id) AS sessions,
        count() AS pageviews
      FROM events WHERE event = '$pageview' AND ${base}`,
    /**
     * Session length, computed from event timestamps rather than from
     * `session.$session_duration`.
     *
     * That property is populated on this project but is zero for every
     * real-visitor session: verified 2026-08-23, 33 of 33 pageviews non-null
     * and 0 of 33 above zero, which would have rendered "Avg session: 0s" on a
     * panel whose own events show visits lasting minutes. PostHog's sessions
     * table is not a reliable source here, and the raw timestamps are.
     *
     * Median rather than mean, and this is not a detail. Over the same 26
     * sessions the mean is 156 seconds and the median is 22, because one
     * session ran 1,451 seconds. At this volume a mean is a report on the
     * single longest visit, which is exactly the kind of number this panel
     * exists to stop presenting as a finding.
     */
    sessionLength: `SELECT round(median(secs)) AS median_seconds FROM (
        SELECT $session_id AS sid,
          dateDiff('second', min(timestamp), max(timestamp)) AS secs
        FROM events WHERE ${base} AND $session_id IS NOT NULL
        GROUP BY sid)`,
    bounce: `SELECT countIf(pv = 1) AS bounced, count() AS sessions FROM (
        SELECT $session_id AS sid, count() AS pv FROM events
        WHERE event = '$pageview' AND ${base} AND $session_id IS NOT NULL
        GROUP BY sid)`,
    daily: `SELECT toDate(timestamp) AS d, count() AS views,
        uniq(person_id) AS visitors, uniq($session_id) AS sessions
      FROM events WHERE event = '$pageview' AND ${base}
      GROUP BY d ORDER BY d ASC`,
    topPages: `SELECT properties.$pathname AS k, count() AS n, uniq(person_id) AS v
      FROM events WHERE event = '$pageview' AND ${base}
      GROUP BY k ORDER BY n DESC LIMIT 15`,
    entryPages: breakdown("session.$entry_pathname", 10),
    exitPages: breakdown("session.$end_pathname", 10),
    /**
     * Where visitors came from, with UTM-tagged arrivals credited to the source
     * that tagged them rather than to "direct".
     *
     * ChatGPT is why this exists. It opens links without a referrer header but
     * appends `?utm_source=chatgpt.com`, so PostHog files it as `$direct` while
     * the URL says exactly who sent it. Measured 2026-08-23: 2 of 6 "direct"
     * pageviews were ChatGPT, which undercounted it at 3 when the truth was 5
     * across 4 sessions, and inflated a "direct" bucket that was really holding
     * two unrelated things.
     *
     * The tagged source is used as the key rather than a separate labelled row,
     * so `chatgpt.com` referred and `chatgpt.com` tagged aggregate into one
     * honest total. `referrersFromUtm` below counts how many pageviews were
     * credited this way, so the reassignment is visible rather than silent.
     *
     * Only applied when the referrer is genuinely absent. A real referrer always
     * wins over a UTM tag, since the tag can survive a bookmark or a paste and
     * would otherwise over-credit the original source indefinitely.
     */
    referrers: `SELECT
        if(
          ifNull(properties.$referring_domain, '$direct') = '$direct'
            AND properties.utm_source IS NOT NULL,
          toString(properties.utm_source),
          ifNull(properties.$referring_domain, '$direct')
        ) AS k,
        count() AS n
      FROM events WHERE event = '$pageview' AND ${base}
      GROUP BY k ORDER BY n DESC LIMIT 10`,
    referrersFromUtm: `SELECT count() FROM events
      WHERE event = '$pageview' AND ${base}
        AND ifNull(properties.$referring_domain, '$direct') = '$direct'
        AND properties.utm_source IS NOT NULL`,
    /**
     * Tagged traffic, counted in PAGEVIEWS and sessions rather than events.
     *
     * These two used a bare `count()` with no event restriction, which counts
     * every event in a tagged session, because PostHog copies campaign
     * parameters onto all of them for the life of the session. On 2026-08-23
     * that rendered "chatgpt.com 38" beside a Traffic source panel reading
     * "chatgpt.com 5" for the identical visits. The 38 was 11 scrolls, 9 speed
     * reports, 8 clicks, 5 pageviews, 2 unloads and 3 popup events from four
     * sessions: a measure of how engaged those four people were, displayed
     * where a visit count belongs.
     *
     * Pageviews is the right unit because it matches the `referrers` panel
     * directly above it, and the two are read together. The session count rides
     * along as the secondary figure, since "5 pageviews from 4 sessions" is the
     * honest shape of it.
     */
    utmSources: `SELECT properties.utm_source AS k,
        countIf(event = '$pageview') AS n,
        uniq($session_id) AS sessions
      FROM events WHERE ${base} AND properties.utm_source IS NOT NULL
      GROUP BY k ORDER BY n DESC LIMIT 10`,
    utmCampaigns: `SELECT properties.utm_campaign AS k,
        countIf(event = '$pageview') AS n,
        uniq($session_id) AS sessions
      FROM events WHERE ${base} AND properties.utm_campaign IS NOT NULL
      GROUP BY k ORDER BY n DESC LIMIT 10`,
    devices: breakdown("properties.$device_type", 6),
    browsers: breakdown("properties.$browser", 8),
    operatingSystems: breakdown("properties.$os", 8),
    countries: breakdown("properties.$geoip_country_name", 12),
    cities: breakdown("properties.$geoip_city_name", 12),
    scrollDepth: `SELECT toString(properties.depth) AS k, count() AS n FROM events
      WHERE event = 'scroll_depth' AND ${base} GROUP BY k ORDER BY k ASC`,
    ctaClicks: `SELECT properties.location AS k, count() AS n FROM events
      WHERE event = 'cta_clicked' AND ${base} GROUP BY k ORDER BY n DESC LIMIT 15`,
    clickedElements: `SELECT elements_chain_texts AS k, count() AS n FROM events
      WHERE event = '$autocapture' AND ${base} GROUP BY k ORDER BY n DESC LIMIT 12`,
    customEvents: `SELECT event AS k, count() AS n FROM events
      WHERE ${base} AND event NOT LIKE '$%' GROUP BY k ORDER BY n DESC LIMIT 20`,
    // Every value is wrapped in toFloat64OrNull. Without it this whole query
    // fails with "Illegal type String of argument for aggregate function
    // quantile" the moment one metric is absent: an unset property resolves as
    // String, and one bad column takes down all five. TTFB is currently never
    // collected by the web-vitals extension, so that is not hypothetical, and
    // the failure silently rendered five zeroes that looked like real numbers.
    // Every metric returns its percentile AND the count of events that carried
    // it. The two must come from the same expression: `quantile` skips nulls,
    // so `count()` over the whole event set is a denominator for none of them.
    // See the VitalSample docblock in types.ts for the measurement that caught
    // this reporting FCP over 37 samples when it had 22.
    webVitals: `SELECT
        round(quantile(0.75)(toFloat64OrNull(toString(properties.$web_vitals_LCP_value)))) AS lcp,
        countIf(toFloat64OrNull(toString(properties.$web_vitals_LCP_value)) IS NOT NULL) AS lcp_n,
        round(quantile(0.75)(toFloat64OrNull(toString(properties.$web_vitals_INP_value)))) AS inp,
        countIf(toFloat64OrNull(toString(properties.$web_vitals_INP_value)) IS NOT NULL) AS inp_n,
        round(quantile(0.75)(toFloat64OrNull(toString(properties.$web_vitals_FCP_value)))) AS fcp,
        countIf(toFloat64OrNull(toString(properties.$web_vitals_FCP_value)) IS NOT NULL) AS fcp_n,
        round(quantile(0.75)(toFloat64OrNull(toString(properties.$web_vitals_TTFB_value)))) AS ttfb,
        countIf(toFloat64OrNull(toString(properties.$web_vitals_TTFB_value)) IS NOT NULL) AS ttfb_n,
        round(quantile(0.75)(toFloat64OrNull(toString(properties.$web_vitals_CLS_value))), 3) AS cls,
        countIf(toFloat64OrNull(toString(properties.$web_vitals_CLS_value)) IS NOT NULL) AS cls_n,
        count() AS n
      FROM events WHERE event = '$web_vitals' AND ${base}`,
    counters: `SELECT
        countIf(event = '$dead_click') AS dead,
        countIf(event = '$rageclick') AS rage,
        countIf(event = '$exception') AS exceptions
      FROM events WHERE ${base}`,
    // The timestamp column on session_replay_events is `start_time`, not
    // `min_first_timestamp`, which does not resolve and fails the query.
    replays: `SELECT count() FROM session_replay_events WHERE start_time >= toDateTime('${since}')`,
    devExcluded: `SELECT count() FROM events WHERE ${win} AND properties.$host != '${PROD_HOST}'`,
    internalExcluded: `SELECT count() FROM events
      WHERE ${win} AND ${prod} AND properties.$geoip_country_code = '${country}'`,
    // Counted the same way the filters are applied, so the two numbers add up
    // rather than double-counting a self-declared bot in both.
    botExcluded: `SELECT count() FROM events WHERE ${notInternal} AND ${declaredBot}`,
    // Sessions that reached the site and never did anything a person does.
    // Reported as sessions AND pageviews because "53 sessions removed" and
    // "38 pageviews removed" answer different questions, and the pageview
    // figure is the one that explains why the top-pages list shrank.
    crawlerExcluded: `SELECT
        uniq($session_id) AS sessions,
        countIf(event = '$pageview') AS pageviews
      FROM events WHERE ${preBehaviour} AND NOT ${humanSession}`,
  } as const;

  const keys = Object.keys(q) as (keyof typeof q)[];
  const settled = await Promise.allSettled(keys.map((k) => hogql(key, q[k])));

  const byKey = new Map<keyof typeof q, unknown[][]>();
  const errors: string[] = [];
  settled.forEach((s, i) => {
    if (s.status === "fulfilled") byKey.set(keys[i], s.value);
    else errors.push(`${keys[i]}: ${(s.reason as Error)?.message ?? s.reason}`);
  });

  // Every query failing almost always means the key is wrong or unscoped, which
  // is worth saying plainly instead of rendering a page of empty panels.
  if (byKey.size === 0) {
    return {
      configured: false,
      reason: `PostHog rejected every query: ${errors[0] ?? "unknown error"}. Check the key is valid with query read access, and that POSTHOG_PROJECT_ID is correct if the key is not project-scoped.`,
    };
  }

  const rows = (k: keyof typeof q): unknown[][] => byKey.get(k) ?? [];
  const first = (k: keyof typeof q): unknown[] => rows(k)[0] ?? [];

  const aud = first("audience");
  const bounceRow = first("bounce");
  const bounced = num(bounceRow[0]);
  const bounceSessions = num(bounceRow[1]);
  const pageviews = num(aud[2]);
  const sessions = num(aud[1]);

  const audience: AudienceSummary = {
    visitors: num(aud[0]),
    sessions,
    pageviews,
    medianSessionSeconds: num(first("sessionLength")[0]),
    bouncedSessions: bounced,
    bouncePct:
      bounceSessions > 0
        ? Math.round((bounced / bounceSessions) * 1000) / 10
        : null,
    pagesPerSession:
      sessions > 0 ? Math.round((pageviews / sessions) * 10) / 10 : null,
  };

  const vitalsRow = first("webVitals");
  /** Reads a `(value, count)` pair off the row. Column order matches the query. */
  const vital = (valueAt: number): VitalSample => ({
    value: vitalsRow[valueAt] === null ? null : num(vitalsRow[valueAt]),
    samples: num(vitalsRow[valueAt + 1]),
  });
  const webVitals: WebVitals = {
    lcp: vital(0),
    inp: vital(2),
    fcp: vital(4),
    ttfb: vital(6),
    cls: vital(8),
    events: num(vitalsRow[10]),
  };

  const counters = first("counters");
  const daily: PostHogDaily[] = rows("daily").map((r) => ({
    day: text(r[0]).slice(0, 10),
    views: num(r[1]),
    visitors: num(r[2]),
    sessions: num(r[3]),
  }));

  return {
    configured: true,
    audience,
    daily,
    topPages: toLabelled(rows("topPages")),
    entryPages: toLabelled(rows("entryPages")),
    exitPages: toLabelled(rows("exitPages")),
    referrers: toLabelled(rows("referrers")),
    referrersFromUtm: num(first("referrersFromUtm")[0]),
    utmSources: toLabelled(rows("utmSources")),
    utmCampaigns: toLabelled(rows("utmCampaigns")),
    devices: toLabelled(rows("devices")),
    browsers: toLabelled(rows("browsers")),
    operatingSystems: toLabelled(rows("operatingSystems")),
    countries: toLabelled(rows("countries")),
    cities: toLabelled(rows("cities")),
    scrollDepth: toLabelled(rows("scrollDepth")),
    ctaClicks: toLabelled(rows("ctaClicks")),
    clickedElements: toLabelled(rows("clickedElements")),
    customEvents: toLabelled(rows("customEvents")),
    webVitals,
    deadClicks: num(counters[0]),
    rageClicks: num(counters[1]),
    exceptions: num(counters[2]),
    replays: num(first("replays")[0]),
    devEventsExcluded: num(first("devExcluded")[0]),
    internalEventsExcluded: num(first("internalExcluded")[0]),
    botEventsExcluded: num(first("botExcluded")[0]),
    crawlerSessionsExcluded: num(first("crawlerExcluded")[0]),
    crawlerPageviewsExcluded: num(first("crawlerExcluded")[1]),
    internalCountry: country,
    since: period.sinceDay,
    clampedToEpoch: period.clampedToEpoch,
    startsInFuture: period.startsInFuture,
    effectiveDays: period.effectiveDays,
    partialError: errors.length > 0 ? errors.join("; ") : null,
  };
}
