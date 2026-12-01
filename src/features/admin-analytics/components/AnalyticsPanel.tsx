import Link from "next/link";
import type { JSX, ReactNode } from "react";
import {
  MIN_FOR_INSIGHT,
  MIN_FOR_RATE,
  RANGE_OPTIONS,
  type DailyPoint,
  type FirstPartyMetrics,
  type FunnelStep,
  type Insight,
  type InsightSection,
  type LabelledCount,
  type PostHogDaily,
  type PostHogMetrics,
  type RangeDays,
  type VercelDaily,
  type VercelMetrics,
  type VitalSample,
} from "../types";
import { explain } from "../plain-english";
import styles from "./AnalyticsPanel.module.css";

/**
 * The admin analytics panel.
 *
 * Presentational and fully server-rendered: no client bundle, no charting
 * library, no loading spinners. Bars are CSS widths and the collapsible groups
 * are native <details>, so the whole page is HTML by the time it reaches the
 * browser.
 *
 * Structured for a reader who is not an analyst. Three numbers sit at the top
 * because they are the ones actually being asked for: how many people came,
 * what they read, and how many signed up. Everything else is folded away behind
 * a heading that says what it answers, so the page opens short and gets deeper
 * only when someone asks it to.
 *
 * Every metric carries a plain-English line from `plain-english.ts`, rendered
 * next to the number rather than in a glossary, because a definition kept
 * somewhere else does not get read.
 */

interface AnalyticsPanelProps {
  metrics: FirstPartyMetrics;
  posthog: PostHogMetrics;
  vercel: VercelMetrics;
  insights: readonly Insight[];
}

function pct(n: number, total: number): number {
  return total <= 0 ? 0 : Math.min(100, Math.round((n / total) * 100));
}

function duration(seconds: number): string {
  if (seconds <= 0) return "0s";
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

const LEVEL_LABEL: Record<Insight["level"], string> = {
  problem: "Needs attention",
  watch: "Worth watching",
  good: "Healthy",
  info: "Context",
};

/** The plain-English tag under a metric. Renders nothing when unexplained. */
function Eli5({ label, text }: { label?: string; text?: string }): JSX.Element | null {
  const line = text ?? (label ? explain(label) : null);
  if (!line) return null;
  return <p className={styles.eli5}>{line}</p>;
}

/**
 * A collapsible group of panels.
 *
 * Open by default only for the group most likely to be wanted next, so the page
 * still fits on a screen. The summary is phrased as the question the group
 * answers, since "Acquisition" tells you nothing about whether to click it.
 */
function Drawer({
  question,
  detail,
  open,
  children,
}: {
  question: string;
  detail: string;
  open?: boolean;
  children: ReactNode;
}): JSX.Element {
  return (
    <details className={styles.drawer} open={open}>
      <summary className={styles.drawerSummary}>
        <span className={styles.drawerQuestion}>{question}</span>
        <span className={styles.drawerDetail}>{detail}</span>
      </summary>
      <div className={styles.drawerBody}>{children}</div>
    </details>
  );
}

function InsightCard({ insight }: { insight: Insight }): JSX.Element {
  return (
    <div className={`${styles.insight} ${styles[`insight_${insight.level}`]}`}>
      <div className={styles.insightHead}>
        <span className={styles.insightBadge}>{LEVEL_LABEL[insight.level]}</span>
        <span className={styles.insightTitle}>{insight.title}</span>
      </div>
      <div className={styles.insightMetric}>{insight.metric}</div>
      <p className={styles.insightText}>{insight.meaning}</p>
      <p className={styles.insightAction}>
        <strong>What to do:</strong> {insight.action}
      </p>
    </div>
  );
}

/** Explanations for one section, or nothing if there are none. */
function Explanations({
  insights,
  section,
}: {
  insights: readonly Insight[];
  section: InsightSection;
}): JSX.Element | null {
  const mine = insights.filter((i) => i.section === section);
  if (mine.length === 0) return null;
  return (
    <div className={styles.insightGroup}>
      {mine.map((i) => (
        <InsightCard key={`${i.section}-${i.title}`} insight={i} />
      ))}
    </div>
  );
}

/** One of the three numbers at the top of the page. */
function HeadlineStat({
  value,
  label,
  eli5,
  source,
}: {
  value: string;
  label: string;
  eli5: string;
  source: string;
}): JSX.Element {
  return (
    <div className={styles.headline}>
      <div className={styles.headlineValue}>{value}</div>
      <div className={styles.headlineLabel}>{label}</div>
      <p className={styles.headlineEli5}>{eli5}</p>
      <p className={styles.headlineSource}>{source}</p>
    </div>
  );
}

function StatTiles({ stats }: { stats: readonly LabelledCount[] }): JSX.Element {
  return (
    <div className={styles.statGrid}>
      {stats.map((s) => (
        <div key={s.label} className={styles.stat}>
          <div className={styles.statValue}>{s.count.toLocaleString()}</div>
          <div className={styles.statLabel}>{s.label}</div>
          <Eli5 label={s.label} />
        </div>
      ))}
    </div>
  );
}

function FunnelRow({
  step,
  topCount,
}: {
  step: FunnelStep;
  topCount: number;
}): JSX.Element {
  // The generated hint is the technical definition; the dictionary line is the
  // plain one. Both are shown, the plain one first, because they answer
  // different questions: what this counts, and why you would care.
  return (
    <div className={styles.funnelStep}>
      <div>
        <div className={styles.funnelLabel}>{step.label}</div>
        <Eli5 label={step.label} />
        <div className={styles.funnelHint}>Counted as: {step.hint}</div>
      </div>
      <div className={styles.funnelNumbers}>
        <span className={styles.funnelCount}>{step.count.toLocaleString()}</span>
        {step.rate !== null ? (
          <span className={styles.funnelRate}>{step.rate}%</span>
        ) : (
          <span className={styles.funnelRateUnknown}>rate n/a</span>
        )}
      </div>
      <div className={styles.bar}>
        <div
          className={styles.barFill}
          style={{ width: `${pct(step.count, topCount)}%` }}
        />
      </div>
    </div>
  );
}

function CountList({
  title,
  rows,
  emptyText,
  secondaryLabel,
}: {
  title: string;
  rows: readonly LabelledCount[];
  emptyText: string;
  secondaryLabel?: string;
}): JSX.Element {
  const max = rows.reduce((m, r) => Math.max(m, r.count), 0);
  return (
    <div>
      <div className={styles.listTitle}>{title}</div>
      <Eli5 label={title} />
      {rows.length === 0 ? (
        <p className={styles.empty}>{emptyText}</p>
      ) : (
        <div className={styles.list}>
          {rows.map((r) => (
            <div key={r.label}>
              <div className={styles.rowBar}>
                <div
                  className={styles.rowBarFill}
                  style={{ width: `${pct(r.count, max)}%` }}
                />
              </div>
              <div className={styles.row}>
                <span className={styles.rowLabel} title={r.label}>
                  {r.label}
                </span>
                <span className={styles.rowCount}>
                  {r.count.toLocaleString()}
                  {r.secondary !== undefined && secondaryLabel && (
                    <span className={styles.rowSecondary}>
                      {" "}
                      / {r.secondary.toLocaleString()} {secondaryLabel}
                    </span>
                  )}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function DailyChart({ daily }: { daily: readonly DailyPoint[] }): JSX.Element {
  const max = daily.reduce(
    (m, d) => Math.max(m, d.signups + d.sops + d.anonGenerations),
    0
  );
  // A window that has not opened yet produces no days at all, and an empty chart
  // frame with a legend under it looks like a rendering failure rather than an
  // explanation. The notice at the top of the page carries the reason.
  if (daily.length === 0) {
    return <p className={styles.empty}>No days in this window yet.</p>;
  }
  return (
    <div>
      <div className={styles.chart}>
        {daily.map((d) => (
          <div
            key={d.day}
            className={styles.chartCol}
            title={`${d.day}: ${d.signups} signups, ${d.sops} SOPs, ${d.anonGenerations} /try`}
          >
            <div
              className={styles.segSignup}
              style={{ height: `${pct(d.signups, max)}%` }}
            />
            <div
              className={styles.segSop}
              style={{ height: `${pct(d.sops, max)}%` }}
            />
            <div
              className={styles.segAnon}
              style={{ height: `${pct(d.anonGenerations, max)}%` }}
            />
          </div>
        ))}
      </div>
      <div className={styles.legend}>
        {[
          ["Signups", "var(--primary)"],
          ["SOPs created", "color-mix(in srgb, var(--primary) 55%, white)"],
          ["/try generations", "color-mix(in srgb, var(--primary) 25%, white)"],
        ].map(([label, colour]) => (
          <span key={label} className={styles.legendItem}>
            <span className={styles.swatch} style={{ background: colour }} />
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}

function TrafficChart({ daily }: { daily: readonly PostHogDaily[] }): JSX.Element {
  const max = daily.reduce((m, d) => Math.max(m, d.views), 0);
  if (daily.length === 0) {
    return <p className={styles.empty}>No consented pageviews in this range.</p>;
  }
  return (
    <div>
      <div className={styles.chart}>
        {daily.map((d) => (
          <div
            key={d.day}
            className={styles.chartCol}
            title={`${d.day}: ${d.views} views, ${d.visitors} visitors, ${d.sessions} sessions`}
          >
            <div
              className={styles.segSignup}
              style={{ height: `${pct(d.views, max)}%` }}
            />
          </div>
        ))}
      </div>
      <div className={styles.legend}>
        <span className={styles.legendItem}>
          <span
            className={styles.swatch}
            style={{ background: "var(--primary)" }}
          />
          Pageviews per day
        </span>
      </div>
    </div>
  );
}

function VercelTrafficChart({
  daily,
}: {
  daily: readonly VercelDaily[];
}): JSX.Element {
  const max = daily.reduce((m, d) => Math.max(m, d.pageviews), 0);
  if (daily.length === 0) {
    return <p className={styles.empty}>No traffic in this range.</p>;
  }
  return (
    <div>
      <div className={styles.chart}>
        {daily.map((d) => (
          <div
            key={d.day}
            className={styles.chartCol}
            title={`${d.day}: ${d.visitors} visitors, ${d.pageviews} pageviews`}
          >
            <div
              className={styles.segSop}
              style={{ height: `${pct(d.pageviews - d.visitors, max)}%` }}
            />
            <div
              className={styles.segSignup}
              style={{ height: `${pct(d.visitors, max)}%` }}
            />
          </div>
        ))}
      </div>
      <div className={styles.legend}>
        <span className={styles.legendItem}>
          <span
            className={styles.swatch}
            style={{ background: "var(--primary)" }}
          />
          Visitors
        </span>
        <span className={styles.legendItem}>
          <span
            className={styles.swatch}
            style={{
              background: "color-mix(in srgb, var(--primary) 55%, white)",
            }}
          />
          Repeat pageviews
        </span>
      </div>
    </div>
  );
}

/**
 * One Core Web Vital tile.
 *
 * Takes the whole `VitalSample` rather than a bare number so the verdict and
 * its sample count cannot drift apart. Below `MIN_FOR_INSIGHT` the number is
 * still shown but no verdict is given, matching `vitalInsight`: a p75 over a
 * handful of events is not a measurement of the site, and a green "Good" badge
 * on eleven samples reads as a finding when it is noise.
 */
function VitalsRow({
  name,
  sample,
  unit,
  goodMax,
  poorMin,
}: {
  name: string;
  sample: VitalSample;
  unit: string;
  goodMax: number;
  poorMin: number;
}): JSX.Element {
  const { value, samples } = sample;
  const judged = value !== null && samples >= MIN_FOR_INSIGHT;
  const state =
    value === null
      ? "none"
      : !judged
        ? "none"
        : value <= goodMax
          ? "good"
          : value < poorMin
            ? "watch"
            : "problem";
  const verdict =
    value === null
      ? "Not measured"
      : !judged
        ? `Too few to judge (${samples})`
        : state === "good"
          ? "Good"
          : state === "watch"
            ? "Could be better"
            : "Too slow";
  const shown =
    value === null
      ? "no data"
      : unit === "ms"
        ? value >= 1000
          ? `${(value / 1000).toFixed(2)}s`
          : `${Math.round(value)}ms`
        : value.toFixed(3);
  return (
    <div className={styles.stat}>
      <div className={`${styles.statValue} ${styles[`vital_${state}`]}`}>
        {shown}
      </div>
      <div className={styles.statLabel}>
        {name}{" "}
        <span className={`${styles.vitalVerdict} ${styles[`vital_${state}`]}`}>
          {verdict}
        </span>
      </div>
      <Eli5 label={name} />
    </div>
  );
}

export function AnalyticsPanel({
  metrics,
  posthog,
  vercel,
  insights,
}: AnalyticsPanelProps): JSX.Element {
  const { rangeDays, funnel, activation } = metrics;
  const topCount = funnel.reduce((m, s) => Math.max(m, s.count), 0);
  const activationTop = activation.reduce((m, s) => Math.max(m, s.count), 0);
  const urgent = insights.filter(
    (i) => i.level === "problem" || i.level === "watch"
  );

  // ── The three headline numbers ────────────────────────────────────
  // Signups come from the daily series rather than the funnel, so the headline
  // cannot silently break if a funnel step is renamed.
  const signups = metrics.daily.reduce((sum, d) => sum + d.signups, 0);

  // Vercel counts everyone; PostHog only counts visitors who accepted the
  // banner. Prefer Vercel and say which one produced the number, because the
  // two disagree by design and a headline figure with no source attached is the
  // exact thing that has misled us before.
  /**
   * The headline figures.
   *
   * PostHog leads, Vercel is the comparison, and that order is deliberate. It
   * used to be the other way round on the grounds that Vercel "counts every
   * visitor", which is true and is exactly the problem: it counts server-side,
   * so every crawler that requests a page is a visitor to it, and the only
   * filter available is an operating-system guess.
   *
   * Measured 2026-08-23: Vercel reported 67 visitors and 96 pageviews for a
   * window in which 62 of 79 PostHog sessions did not scroll, click or stay.
   * A headline reading "67 visitors" over that data is the same failure this
   * panel exists to prevent, one level further up the page.
   *
   * Neither number is the truth. Vercel is an upper bound including automation;
   * PostHog after filtering is a lower bound that also loses ad-blocked
   * visitors. Both are shown, so the gap is visible instead of resolved
   * silently in favour of the flattering one.
   */
  const traffic = posthog.configured
    ? {
        visitors: posthog.audience.visitors,
        pageviews: posthog.audience.pageviews,
        source: vercel.configured
          ? `Visits with evidence of a person: a scroll, a click, or 30 seconds before leaving. Vercel counts ${vercel.visitors.toLocaleString()} for the same window, but it counts crawlers too.`
          : "Visits with evidence of a person: a scroll, a click, or 30 seconds before leaving. A floor, not a total.",
        pages: posthog.topPages,
        pagesTitle: "Top pages",
        pagesSecondary: "visitors",
      }
    : vercel.configured
      ? {
          visitors: vercel.visitors,
          pageviews: vercel.pageviews,
          source:
            "From Vercel, which counts every request including crawlers. PostHog is not configured, so nothing here can tell a person from a fetcher.",
          pages: vercel.pages,
          pagesTitle: "Visitors per page",
          pagesSecondary: "views",
        }
      : null;

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>Analytics</h1>
        <p className={styles.subtitle}>
          The three numbers that matter are at the top. Everything else is folded
          away below, grouped by the question it answers: open a group only when
          you want that detail. Every number has a plain-English line under it
          saying what it actually counts.
        </p>
        <nav className={styles.rangeRow}>
          <span className={styles.rangeLabel}>Range</span>
          {RANGE_OPTIONS.map((days: RangeDays) => (
            <Link
              key={days}
              href={`/dashboard/admin/analytics?range=${days}`}
              className={`${styles.rangeTab} ${
                days === rangeDays ? styles.rangeTabActive : ""
              }`}
            >
              {days} days
            </Link>
          ))}
        </nav>
      </header>

      {/*
        Always shown, not only while clamped. The start date is the single fact
        needed to read every other number on the page correctly, and once the
        window stops being clamped there is nothing to warn about but still
        something to state.
      */}
      <div
        className={`${styles.notice} ${
          metrics.startsInFuture ? styles.noticeWarn : ""
        }`}
        role="status"
      >
        {metrics.startsInFuture ? (
          <>
            <strong>Counting starts on {metrics.since}.</strong> Every number
            below is zero because the window has not opened yet, not because
            nobody visited. Collection is running normally; only this page&apos;s
            start date is in the future.{" "}
          </>
        ) : (
          <>
            <strong>Counting from {metrics.since}.</strong>{" "}
            {metrics.clampedToEpoch
              ? `Analytics were reset, so this window holds ${metrics.effectiveDays} day${
                  metrics.effectiveDays === 1 ? "" : "s"
                } of data rather than ${rangeDays}. Nothing was deleted: the events are still in PostHog and the rows are still in the database, and everything before this date is excluded from these panels rather than gone.`
              : `The full ${rangeDays} days sit inside the window, so nothing here is being cut short by the reset.`}{" "}
          </>
        )}
        {metrics.excludedAdminWorkspaces > 0 &&
          `${metrics.excludedAdminWorkspaces} admin-owned workspace${
            metrics.excludedAdminWorkspaces === 1 ? " is" : "s are"
          } excluded from the product numbers, including the all-time panels. `}
        Your own visits do not show up here: devices marked with{" "}
        <code>?internal=1</code> send no analytics at all, and events from{" "}
        {posthog.configured ? posthog.internalCountry : "our own country"} are
        filtered out as a backstop.
      </div>

      {metrics.truncated && (
        <div className={`${styles.notice} ${styles.noticeWarn}`} role="status">
          One of the series hit the row cap, so these totals are incomplete. Time
          to move the daily bucketing into SQL.
        </div>
      )}

      {posthog.configured && posthog.partialError && (
        <div className={`${styles.notice} ${styles.noticeWarn}`} role="status">
          <strong>Some PostHog panels failed to load.</strong> The numbers they
          would have filled are missing rather than wrong, but do not read them as
          zero: {posthog.partialError}
        </div>
      )}

      {/* ── 1. The three numbers ───────────────────────────────────── */}
      <section className={`${styles.section} ${styles.headlineSection}`}>
        <h2 className={styles.sectionTitle}>
          The three numbers that matter, last {rangeDays} days
        </h2>
        <p className={styles.sectionNote}>
          If you only read one thing on this page, read this. These count real
          visitors, not requests: most traffic reaching this site is automated,
          and it is excluded here.
        </p>
        <div className={styles.headlineGrid}>
          <HeadlineStat
            value={traffic ? traffic.visitors.toLocaleString() : "not set up"}
            label="Real visitors"
            eli5="People with evidence of a person behind them: they scrolled, clicked, or stayed half a minute. A crawler that loads a page and leaves is not counted."
            source={traffic ? traffic.source : "No traffic tool is connected."}
          />
          <HeadlineStat
            value={traffic ? traffic.pageviews.toLocaleString() : "not set up"}
            label="Pages viewed"
            eli5="How many pages those real visitors looked at. One person reading four pages adds four here."
            source={
              traffic
                ? `That is ${
                    traffic.visitors > 0
                      ? (traffic.pageviews / traffic.visitors).toFixed(1)
                      : "0"
                  } pages each. Around 1.0 means most people read one page and left.`
                : "No traffic tool is connected."
            }
          />
          <HeadlineStat
            value={signups.toLocaleString()}
            label="Signups"
            eli5="How many people created an account. This comes straight from our own database, so it counts everyone."
            source={
              traffic && traffic.visitors > 0
                ? `${((signups / traffic.visitors) * 100).toFixed(1)}% of real visitors signed up. Measured against real visitors, not raw requests, or the rate would read far lower than it is.`
                : "No visitor figure to compare against yet."
            }
          />
        </div>
      </section>

      {/* ── 2. Views per page ──────────────────────────────────────── */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Which pages people actually read</h2>
        <p className={styles.sectionNote}>
          Your best-performing pages are at the top. A page near the bottom with
          effort behind it is a page to fix or drop.
        </p>
        {traffic ? (
          <CountList
            title={traffic.pagesTitle}
            rows={traffic.pages}
            emptyText="No pageviews in this range."
            secondaryLabel={traffic.pagesSecondary}
          />
        ) : (
          <p className={styles.empty}>
            No traffic tool is connected, so there is nothing to show here.
          </p>
        )}
      </section>

      {/* ── 3. What needs attention ────────────────────────────────── */}
      {urgent.length > 0 && (
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Read this first</h2>
          <p className={styles.sectionNote}>
            {urgent.length} thing{urgent.length === 1 ? "" : "s"} worth acting on,
            most serious first. Everything below this is background.
          </p>
          <div className={styles.insightGroup}>
            {urgent.map((i) => (
              <InsightCard key={`top-${i.section}-${i.title}`} insight={i} />
            ))}
          </div>
        </section>
      )}

      {/* ── 4. Everything else, folded away ────────────────────────── */}
      <Drawer
        question="Do visitors turn into customers?"
        detail="Signup funnel and whether new accounts ever do anything"
      >
        <div className={styles.block}>
          <h3 className={styles.blockTitle}>
            From first visit to paying, last {rangeDays} days
          </h3>
          <p className={styles.sectionNote}>
            Each row is a step further along. Percentages stay hidden until the
            step before has at least {MIN_FOR_RATE} events, because a rate worked
            out from four people looks like a finding but is not one.
          </p>
          <div className={styles.funnel}>
            {funnel.map((step) => (
              <FunnelRow key={step.label} step={step} topCount={topCount} />
            ))}
          </div>
          <Explanations insights={insights} section="funnel" />
        </div>

        <div className={styles.block}>
          <h3 className={styles.blockTitle}>Do new accounts ever use it?</h3>
          <p className={styles.sectionNote}>
            All time, not just the last {rangeDays} days. Whether an account ever
            made anything is not a question about this month.
          </p>
          <div className={styles.funnel}>
            {activation.map((step) => (
              <FunnelRow key={step.label} step={step} topCount={activationTop} />
            ))}
          </div>
          <Explanations insights={insights} section="activation" />
        </div>
      </Drawer>

      <Drawer
        question="What do people do inside the product?"
        detail="How they create SOPs, what they use, and what they share"
      >
        <div className={styles.block}>
          <h3 className={styles.blockTitle}>Activity per day</h3>
          <p className={styles.sectionNote}>
            Last {rangeDays} days. Hover a bar to see that day&apos;s numbers.
          </p>
          <DailyChart daily={metrics.daily} />
        </div>

        <div className={styles.block}>
          <h3 className={styles.blockTitle}>How people create SOPs</h3>
          <p className={styles.sectionNote}>
            The honest test of the order we assumed people would want: screen
            recording, describe it, upload a document, meeting, then manual.
          </p>
          <div className={styles.grid2}>
            <CountList
              title="Saved SOPs by input"
              rows={metrics.inputMix}
              emptyText="No SOPs created in this range."
            />
            <CountList
              title="/try generations by input"
              rows={metrics.anonInputMix}
              emptyText="No anonymous generations in this range."
            />
          </div>
          <Explanations insights={insights} section="inputs" />
        </div>

        <div className={styles.block}>
          <h3 className={styles.blockTitle}>Usage and features</h3>
          <p className={styles.sectionNote}>
            People renew what they use. An SOP nobody opens is a subscription
            nobody renews. Feature counts are all time.
          </p>
          <StatTiles stats={metrics.engagement} />
          <div className={styles.grid2} style={{ marginTop: "1.5rem" }}>
            <CountList
              title="Workspaces by plan"
              rows={metrics.planMix}
              emptyText="No workspaces in this range."
            />
            <CountList
              title="Feature adoption (all time)"
              rows={metrics.featureAdoption}
              emptyText="No feature usage yet."
            />
            <CountList
              title="Sharing and distribution"
              rows={metrics.sharing}
              emptyText="Nothing shared yet."
            />
          </div>
        </div>
      </Drawer>

      <Drawer
        question="Where do visitors come from?"
        detail="Real visitor sources first, then the raw request total for comparison"
      >
        {posthog.configured && (
          <div className={styles.block}>
            <h3 className={styles.blockTitle}>
              Where real visitors came from
            </h3>
            <p className={styles.sectionNote}>
              This used to say nearly all traffic was direct, which was wrong
              twice over. Most of it was crawlers, which send no referrer and are
              now excluded.{" "}
              {posthog.referrersFromUtm > 0 && (
                <>
                  The rest was tagged traffic:{" "}
                  <strong>
                    {posthog.referrersFromUtm.toLocaleString()} pageview
                    {posthog.referrersFromUtm === 1 ? " is" : "s are"} credited
                    below by the <code>utm_source</code> on the URL
                  </strong>{" "}
                  because no referrer was sent. ChatGPT does exactly this, so it
                  was being filed as direct.{" "}
                </>
              )}
              A real referrer always wins over a tag, so a bookmarked tagged URL
              cannot keep crediting the same source forever. What is left under
              &quot;Direct / none&quot; genuinely sent no referrer and carried no
              tag: a link from a chat app, an email client, or a PDF.
            </p>
            <div className={styles.grid2}>
              <CountList
                title="Traffic source"
                rows={posthog.referrers}
                emptyText="No referrers recorded."
              />
              <CountList
                title="UTM source"
                rows={posthog.utmSources}
                emptyText="No tagged campaign traffic."
                secondaryLabel="sessions"
              />
              <CountList
                title="UTM campaign"
                rows={posthog.utmCampaigns}
                emptyText="No tagged campaigns."
                secondaryLabel="sessions"
              />
            </div>
          </div>
        )}

        {vercel.configured ? (
          <>
            <div className={styles.block}>
              <h3 className={styles.blockTitle}>
                Every request that reached the site, crawlers included
              </h3>
              <p className={styles.sectionNote}>
                Counted at the edge by Vercel, so nothing here can tell a person
                from a fetcher: there is no scroll or click to reason about, and
                the only filter its API offers is a guess from the operating
                system. Read this as a ceiling on reach and as a check that pages
                are being requested at all, never as an audience. The lists above
                are the same question answered with evidence. Our own traffic and
                the logged-in app are excluded from both.
              </p>
              <div className={styles.statGrid}>
                <div className={styles.stat}>
                  <div className={styles.statValue}>
                    {vercel.visitors.toLocaleString()}
                  </div>
                  <div className={styles.statLabel}>Requesters</div>
                  <Eli5 text="Distinct clients that requested a page, people and crawlers together. Compare against the real-visitor count at the top of the page: the gap is mostly automation." />
                </div>
                <div className={styles.stat}>
                  <div className={styles.statValue}>
                    {vercel.pageviews.toLocaleString()}
                  </div>
                  <div className={styles.statLabel}>Requests</div>
                  <Eli5 text="Pages served in total, to people and crawlers alike." />
                </div>
                <div className={styles.stat}>
                  <div className={styles.statValue}>
                    {vercel.pageviewsPerVisitor ?? "n/a"}
                  </div>
                  <div className={styles.statLabel}>Pages per requester</div>
                  <Eli5 text="Not an engagement measure. Crawlers fetch one page and leave by design, so this sits near 1.0 however well the site reads. The real figure is at the top of the page." />
                </div>
              </div>

              <div className={styles.noticeInline}>
                <strong>Why there is no bounce rate here:</strong> Vercel does not
                expose one, and the obvious substitute is a trap. Pages per
                requester was read as a bounce proxy on 2026-08-23 and produced a
                recommendation to rewrite CTAs, when the number was really
                describing crawlers fetching one page each. Bounce rate lives
                under visitor behaviour, computed only from sessions with a
                person behind them.
              </div>

              <div style={{ marginTop: "1.5rem" }}>
                <VercelTrafficChart daily={vercel.daily} />
              </div>
            </div>

            <div className={styles.block}>
              <div className={styles.grid2}>
                <CountList
                  title="Requests by source"
                  rows={vercel.referrers}
                  emptyText="No referrers."
                  secondaryLabel="views"
                />
                <CountList
                  title="Requests per page"
                  rows={vercel.pages}
                  emptyText="No pageviews in this range."
                  secondaryLabel="views"
                />
                <CountList
                  title="Country, all requests"
                  rows={vercel.countries}
                  emptyText="No data."
                  secondaryLabel="views"
                />
                <CountList
                  title="Device, all requests"
                  rows={vercel.devices}
                  emptyText="No data."
                  secondaryLabel="views"
                />
                <CountList
                  title="Browser, all requests"
                  rows={vercel.browsers}
                  emptyText="No data."
                  secondaryLabel="views"
                />
              </div>
              <p className={styles.filterNote}>
                Filter applied: <code>{vercel.filterApplied}</code>
              </p>
            </div>
          </>
        ) : (
          <div className={styles.notice}>{vercel.reason}</div>
        )}
        <Explanations insights={insights} section="acquisition" />
        <Explanations insights={insights} section="data" />
      </Drawer>

      {posthog.configured ? (
        <>
          <Drawer
            question="How do visitors behave once they arrive?"
            detail="Sessions, scrolling and clicks, counting only visits that did something"
          >
            <div className={styles.block}>
              <p className={styles.sectionNote}>
                Everything in this group counts only sessions that scrolled,
                clicked, or stayed at least 30 seconds before leaving.{" "}
                {posthog.crawlerSessionsExcluded > 0 && (
                  <>
                    <strong>
                      {posthog.crawlerSessionsExcluded.toLocaleString()} session
                      {posthog.crawlerSessionsExcluded === 1 ? "" : "s"} and{" "}
                      {posthog.crawlerPageviewsExcluded.toLocaleString()} pageview
                      {posthog.crawlerPageviewsExcluded === 1 ? "" : "s"} were
                      left out
                    </strong>{" "}
                    because they did none of those.{" "}
                  </>
                )}
                A page load on its own is what a crawler does, and so is closing
                the tab a second later: headless browsers fire that too, in
                bursts that hop country between one hit and the next. So these
                totals are a floor: a real visitor who reads one screen without
                scrolling and leaves quickly is dropped along with the bots.
                Tracking is switched off entirely on /dashboard, /share, /embed,
                /client, /task and the login routes, so those pages produce
                nothing here by design.
              </p>
              <div className={styles.statGrid}>
                <div className={styles.stat}>
                  <div className={styles.statValue}>
                    {posthog.audience.visitors.toLocaleString()}
                  </div>
                  <div className={styles.statLabel}>Unique visitors</div>
                  <Eli5 label="Unique visitors" />
                </div>
                <div className={styles.stat}>
                  <div className={styles.statValue}>
                    {posthog.audience.sessions.toLocaleString()}
                  </div>
                  <div className={styles.statLabel}>Sessions</div>
                  <Eli5 label="Sessions" />
                </div>
                <div className={styles.stat}>
                  <div className={styles.statValue}>
                    {posthog.audience.pageviews.toLocaleString()}
                  </div>
                  <div className={styles.statLabel}>Pageviews</div>
                  <Eli5 label="Pageviews" />
                </div>
                <div className={styles.stat}>
                  <div className={styles.statValue}>
                    {posthog.audience.pagesPerSession ?? "n/a"}
                  </div>
                  <div className={styles.statLabel}>Pages per session</div>
                  <Eli5 label="Pages per session" />
                </div>
                {/*
                  Gated on MIN_FOR_RATE like every other rate on this page. A
                  bounce percentage over 17 sessions moves ~6 points when one
                  visitor opens a second page, and a two-digit number with a
                  percent sign reads as a finding whatever caveat sits under it.
                */}
                <div className={styles.stat}>
                  <div className={styles.statValue}>
                    {posthog.audience.bouncePct === null ||
                    posthog.audience.sessions < MIN_FOR_RATE
                      ? "n/a"
                      : `${posthog.audience.bouncePct}%`}
                  </div>
                  <div className={styles.statLabel}>Bounce rate</div>
                  <Eli5
                    text={
                      posthog.audience.sessions < MIN_FOR_RATE
                        ? `Share of visits where someone read one page and left. Not shown yet: ${posthog.audience.sessions} sessions, and a rate needs ${MIN_FOR_RATE} before it means anything.`
                        : undefined
                    }
                    label={
                      posthog.audience.sessions < MIN_FOR_RATE
                        ? undefined
                        : "Bounce rate"
                    }
                  />
                </div>
                <div className={styles.stat}>
                  <div className={styles.statValue}>
                    {duration(posthog.audience.medianSessionSeconds)}
                  </div>
                  <div className={styles.statLabel}>Median session</div>
                  <Eli5 label="Median session" />
                </div>
                <div className={styles.stat}>
                  <div className={styles.statValue}>
                    {posthog.replays.toLocaleString()}
                  </div>
                  <div className={styles.statLabel}>Session replays</div>
                  <Eli5 label="Session replays" />
                </div>
              </div>
              <div style={{ marginTop: "1.5rem" }}>
                <TrafficChart daily={posthog.daily} />
              </div>
              <Explanations insights={insights} section="audience" />
            </div>

            <div className={styles.block}>
              <h3 className={styles.blockTitle}>Pages, scrolling and clicks</h3>
              <p className={styles.sectionNote}>
                Entry pages are where visits start, so they are the pages search
                is actually winning. Exit pages are where visits end.
              </p>
              <div className={styles.grid2}>
                <CountList
                  title="Top pages"
                  rows={posthog.topPages}
                  emptyText="No pageviews."
                  secondaryLabel="visitors"
                />
                <CountList
                  title="Entry pages"
                  rows={posthog.entryPages}
                  emptyText="No sessions."
                />
                <CountList
                  title="Exit pages"
                  rows={posthog.exitPages}
                  emptyText="No sessions."
                />
                <CountList
                  title="Scroll depth reached (%)"
                  rows={posthog.scrollDepth}
                  emptyText="No scroll data."
                />
                <CountList
                  title="CTA clicks by placement"
                  rows={posthog.ctaClicks}
                  emptyText="No CTA clicks."
                />
                <CountList
                  title="Most clicked elements"
                  rows={posthog.clickedElements}
                  emptyText="No clicks captured."
                />
                <CountList
                  title="Custom events"
                  rows={posthog.customEvents}
                  emptyText="No custom events."
                />
              </div>
              <Explanations insights={insights} section="content" />
            </div>

            <div className={styles.block}>
              <h3 className={styles.blockTitle}>Who they are</h3>
              <div className={styles.grid2}>
                <CountList
                  title="Device type"
                  rows={posthog.devices}
                  emptyText="No data."
                />
                <CountList
                  title="Browser"
                  rows={posthog.browsers}
                  emptyText="No data."
                />
                <CountList
                  title="Operating system"
                  rows={posthog.operatingSystems}
                  emptyText="No data."
                />
                <CountList
                  title="Country"
                  rows={posthog.countries}
                  emptyText="No data."
                />
                <CountList
                  title="City"
                  rows={posthog.cities}
                  emptyText="No data."
                />
              </div>
            </div>

          </Drawer>

          <Drawer
            question="Is the site fast, and is anything broken?"
            detail="Load speed and signs of visitors getting stuck"
          >
            <div className={styles.block}>
              <h3 className={styles.blockTitle}>Speed</h3>
              <p className={styles.sectionNote}>
                These are the speed scores Google uses for ranking. Each one is
                the 75th percentile, meaning the worst quarter of loads sets the
                score. The count next to a metric is how many loads reported{" "}
                <em>that</em> metric, which is never the same as the{" "}
                {posthog.webVitals.events.toLocaleString()} speed reports
                received: a single report carries whichever metrics finished
                before it was sent. Below {MIN_FOR_INSIGHT} no verdict is given.
                &quot;No data&quot; means we are not measuring it at all, which
                is not the same as being fast.
              </p>
              <div className={styles.statGrid}>
                <VitalsRow name="LCP" sample={posthog.webVitals.lcp} unit="ms" goodMax={2500} poorMin={4000} />
                <VitalsRow name="INP" sample={posthog.webVitals.inp} unit="ms" goodMax={200} poorMin={500} />
                <VitalsRow name="CLS" sample={posthog.webVitals.cls} unit="" goodMax={0.1} poorMin={0.25} />
                <VitalsRow name="FCP" sample={posthog.webVitals.fcp} unit="ms" goodMax={1800} poorMin={3000} />
                <VitalsRow name="TTFB" sample={posthog.webVitals.ttfb} unit="ms" goodMax={800} poorMin={1800} />
              </div>
              <Explanations insights={insights} section="performance" />
            </div>

            <div className={styles.block}>
              <h3 className={styles.blockTitle}>Signs of frustration</h3>
              <p className={styles.sectionNote}>
                Each of these means something on the page is broken or looks like
                it does something it does not.
              </p>
              <StatTiles
                stats={[
                  { label: "Rage clicks", count: posthog.rageClicks },
                  { label: "Dead clicks", count: posthog.deadClicks },
                  { label: "JS exceptions", count: posthog.exceptions },
                ]}
              />
              <Explanations insights={insights} section="quality" />
            </div>
          </Drawer>
        </>
      ) : (
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Visitor behaviour</h2>
          <div className={styles.notice}>{posthog.reason}</div>
        </section>
      )}

      <Drawer
        question="Where do I go for the full picture?"
        detail="Links to the tools these numbers come from"
      >
        <p className={styles.sectionNote}>
          Session replays, heatmaps and search rankings live in the tools
          themselves. Note that Vercel&apos;s own dashboard applies no bot filter
          at all, so it will read higher than anything here and higher again than
          the real-visitor figures at the top of this page. Search Console is the
          better cross-check on whether people are actually arriving: it counts
          server-side, cannot be blocked, and only records a click when a person
          chose a result.
        </p>
        <div className={styles.linkRow}>
          {[
            ["Session replays", "https://eu.posthog.com/replay"],
            ["Heatmaps", "https://eu.posthog.com/heatmaps"],
            ["PostHog web analytics", "https://eu.posthog.com/web"],
            [
              "Vercel Analytics",
              "https://vercel.com/yousefalkhatib01-8509s-projects/sendabrief/analytics",
            ],
            ["Search Console", "https://search.google.com/search-console"],
          ].map(([label, href]) => (
            <a
              key={label}
              className={styles.extLink}
              href={href}
              target="_blank"
              rel="noreferrer noopener"
            >
              {label}
            </a>
          ))}
        </div>
      </Drawer>
    </div>
  );
}
