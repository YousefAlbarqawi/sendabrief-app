import {
  MIN_FOR_INSIGHT,
  type FirstPartyMetrics,
  type Insight,
  type PostHogMetrics,
  type RangeDays,
  type VercelMetrics,
} from "./types";

/**
 * Turns live numbers into plain-English explanations.
 *
 * The rule this module follows, taken from the analytics skill: track for
 * decisions, not data. A number with no decision attached is decoration, so
 * every insight here states what the figure means and what to do about it.
 *
 * Two things it refuses to do:
 *
 *  1. Interpret a small sample. Below MIN_FOR_INSIGHT observations it says the
 *     sample is too small instead of inventing a finding. This is the same
 *     discipline as suppressing funnel rates, and it matters more here, because
 *     an explanation reads as authoritative in a way a bare number does not.
 *  2. Quote a threshold without quoting the observed value. Every insight
 *     carries the figure it was derived from, so advice cannot drift away from
 *     the data once the data moves.
 *
 * Thresholds are the published ones where published ones exist. Core Web Vitals
 * use Google's own good/needs-improvement/poor boundaries, because those are the
 * numbers that actually feed ranking. Marketing benchmarks (bounce, scroll) are
 * broad industry ranges and are described as such rather than as targets.
 */

const GOOD = "good" as const;
const WATCH = "watch" as const;
const PROBLEM = "problem" as const;
const INFO = "info" as const;

function ms(v: number): string {
  return v >= 1000 ? `${(v / 1000).toFixed(2)}s` : `${Math.round(v)}ms`;
}

/** Core Web Vitals thresholds, from Google's own definitions. */
function vitalInsight(
  name: "LCP" | "INP" | "CLS" | "FCP" | "TTFB",
  value: number | null,
  sampleSize: number
): Insight | null {
  if (value === null || sampleSize === 0) return null;

  /**
   * Below this, no verdict at all. Learned the hard way: a p75 computed from 12
   * samples reported LCP at 7.42s and this panel called it "the single
   * highest-value performance fix available". Direct measurement against
   * production afterwards showed 0.88s on /try, 1.50s on
   * /best-ai-sop-generators, and 2.84s on the homepage. The 7.42s was an
   * artifact of synthetic testing that injected 141 DOM nodes into the page,
   * which moved the LCP element and inflated the percentile.
   *
   * A caveat sentence was not enough, because the insight still rendered with a
   * "problem" badge at the top of the page and read as a finding. A percentile
   * needs a real distribution underneath it, so below the threshold this now
   * reports the sample size and stops.
   */
  if (sampleSize < MIN_FOR_INSIGHT) {
    return {
      level: INFO,
      section: "performance",
      title: `Not enough ${name} samples to judge`,
      metric: `${sampleSize} sample${sampleSize === 1 ? "" : "s"}, need ${MIN_FOR_INSIGHT}`,
      meaning: `A 75th percentile needs a real distribution behind it. With this few samples one slow load, or one automated session, moves the number by seconds. No verdict is given rather than a misleading one.`,
      action:
        "For a trustworthy reading now, run PageSpeed Insights on the specific page, or measure LCP directly in the browser. Both work at zero traffic, which the Chrome UX report and this panel do not.",
    };
  }

  const bounds: Record<string, [number, number, string]> = {
    LCP: [2500, 4000, "how long the largest thing on screen takes to appear"],
    INP: [200, 500, "how quickly the page responds to a tap or click"],
    CLS: [0.1, 0.25, "how much the layout jumps around while loading"],
    FCP: [1800, 3000, "how long until the first content appears"],
    TTFB: [800, 1800, "how long the server takes to send the first byte"],
  };
  const [goodMax, poorMin, what] = bounds[name];
  const shown = name === "CLS" ? value.toFixed(3) : ms(value);

  // Sample size is already gated above, so a verdict here is on a real
  // distribution. The count is still quoted so the reader can see its weight.
  const thin = ` Based on ${sampleSize} samples.`;

  if (value <= goodMax) {
    return {
      level: GOOD,
      section: "performance",
      title: `${name} is in the good band`,
      metric: `p75 ${shown} (good is under ${
        name === "CLS" ? goodMax : ms(goodMax)
      })`,
      meaning: `${name} measures ${what}. This is inside Google's good threshold, so it is not costing you rankings or visitors.${thin}`,
      action: "Nothing to do. Keep an eye on it after heavy page changes.",
    };
  }

  if (value < poorMin) {
    return {
      level: WATCH,
      section: "performance",
      title: `${name} needs improvement`,
      metric: `p75 ${shown} (good is under ${
        name === "CLS" ? goodMax : ms(goodMax)
      })`,
      meaning: `${name} measures ${what}. You are past the good threshold but not yet in the poor band. Core Web Vitals are a ranking signal, so this is a mild drag on organic performance.${thin}`,
      action:
        name === "LCP"
          ? "Find the largest element on the slowest page and make it load sooner: preload the hero image or font, and check that it is not waiting on JavaScript."
          : "Look at the slowest pages first, since the p75 is set by the worst quarter of loads.",
    };
  }

  return {
    level: PROBLEM,
    section: "performance",
    title: `${name} is poor and worth fixing`,
    metric: `p75 ${shown} (poor is over ${
      name === "CLS" ? poorMin : ms(poorMin)
    })`,
    meaning: `${name} measures ${what}. At this level visitors notice the page feeling slow, and because Core Web Vitals feed ranking it also holds back the SEO work.${thin}`,
    action:
      name === "LCP"
        ? "This is the single highest-value performance fix available. Identify the largest element above the fold, preload it, serve it as a modern format at the right size, and make sure no client-side JavaScript has to run before it can paint."
        : `Treat ${name} as the next performance task after LCP.`,
  };
}

export function buildInsights(
  metrics: FirstPartyMetrics,
  posthog: PostHogMetrics,
  vercel: VercelMetrics,
  rangeDays: RangeDays
): readonly Insight[] {
  const out: Insight[] = [];

  // ── The reset ───────────────────────────────────────────────────────
  // Stated first and unconditionally while the window is still clamped, because
  // every other number on the page is smaller than it would otherwise be, and a
  // panel labelled "30 days" that holds three days of data is the easiest way to
  // draw a confident conclusion from nothing.
  if (metrics.startsInFuture) {
    out.push({
      level: INFO,
      section: "data",
      title: `Counting has not started yet: it begins on ${metrics.since}`,
      metric: `0 days counted, ${rangeDays}-day range selected`,
      meaning:
        "Every panel on this page is empty because the window has not opened, not because nobody visited. The reset date is in the future, so the numbers below are all zero by definition and none of them mean anything about traffic or the product yet. Collection itself is still running normally; only this page's floor has moved.",
      action:
        "Come back after the reset date. If you want to start counting sooner, set ANALYTICS_EPOCH to today's date or earlier.",
    });

    // Nothing else is worth generating. Every rule below reads zeroes, so the
    // page would otherwise fill with "nobody has used /try" and "no search
    // traffic yet" flagged as problems, which is the opposite of informative on
    // a window that has not opened.
    return out;
  }

  if (metrics.clampedToEpoch) {
    out.push({
      level: INFO,
      section: "data",
      title: "Analytics were reset, so this is a short window",
      metric: `${metrics.effectiveDays} day${
        metrics.effectiveDays === 1 ? "" : "s"
      } of data since ${metrics.since}, not ${rangeDays}`,
      meaning:
        "Counting starts at the reset date, so everything from before it is excluded from every panel here. Nothing was deleted: the events are still in PostHog and the rows are still in the database, and moving the reset date back would bring them straight back.",
      action:
        "Treat rates as provisional until the window fills out. A conversion percentage from a few days of traffic will move a long way before it settles.",
    });
  }

  if (metrics.excludedAdminWorkspaces > 0) {
    out.push({
      level: INFO,
      section: "data",
      title: "Admin-owned workspaces are excluded from product numbers",
      metric: `${metrics.excludedAdminWorkspaces} workspace${
        metrics.excludedAdminWorkspaces === 1 ? "" : "s"
      } excluded`,
      meaning:
        "These are the workspaces used to build and test the product. Left in, they inflate signups, activation, and feature adoption with our own work, which is how a product with no customers reports healthy usage.",
      action:
        "No action needed. Bear in mind that anonymous /try drafts cannot be excluded this way, since they have no account behind them, so the top of the funnel can still include our own testing from before the reset.",
    });
  }

  // ── Funnel ──────────────────────────────────────────────────────────
  const step = (label: string): number =>
    metrics.funnel.find((f) => f.label.startsWith(label))?.count ?? 0;

  const generated = step("Generated on /try");
  const claimed = step("Claimed");
  const signups = step("Workspaces created");
  const paying = step("Paying");
  const onPro = step("On Pro");

  if (generated === 0) {
    out.push({
      level: INFO,
      section: "funnel",
      title: "Nobody has used /try in this window",
      // The effective length, not the selected range: shortly after a reset the
      // window is days old, and "0 in 30 days" would overstate the evidence.
      metric: `0 generations in ${metrics.effectiveDays} day${
        metrics.effectiveDays === 1 ? "" : "s"
      }`,
      meaning:
        "The no-signup generator is the top of the funnel and the destination of every marketing CTA. Zero generations means either no traffic is arriving or the CTAs are not being clicked.",
      action:
        "Check the acquisition panels below. If visitors are arriving but not generating, the problem is the /try page itself, not the marketing.",
    });
  } else if (generated < MIN_FOR_INSIGHT) {
    out.push({
      level: INFO,
      section: "funnel",
      title: "Funnel is too small to read as a rate",
      metric: `${generated} generations, ${claimed} claimed`,
      meaning:
        "With numbers this small, the ratio between steps moves several points per person and tells you nothing reliable. This is normal pre-launch and not a problem to fix.",
      action: `Get past roughly ${MIN_FOR_INSIGHT} generations before drawing conclusions. Until then treat the raw counts as the signal.`,
    });
  } else {
    const claimRate = (claimed / generated) * 100;
    out.push(
      claimRate >= 30
        ? {
            level: GOOD,
            section: "funnel",
            title: "Strong claim rate on generated SOPs",
            metric: `${claimed} of ${generated} claimed (${claimRate.toFixed(0)}%)`,
            meaning:
              "People who generate an SOP are choosing to create an account to keep it. That is the hardest step in the funnel and it is working, which validates showing the full result before asking for signup.",
            action:
              "Protect this. Do not add friction before the result is visible.",
          }
        : {
            level: WATCH,
            section: "funnel",
            title: "Most generated SOPs are abandoned",
            metric: `${claimed} of ${generated} claimed (${claimRate.toFixed(0)}%)`,
            meaning:
              "Visitors are getting a finished SOP and leaving without keeping it. Either the output is not good enough to want, or the reason to create an account is not clear at the moment they decide.",
            action:
              "Watch three session replays of a generation that was not claimed. That will tell you which of the two it is faster than any amount of funnel maths.",
          }
    );
  }

  if (signups >= MIN_FOR_INSIGHT) {
    const payRate = (paying / signups) * 100;
    out.push({
      level: payRate >= 2 ? GOOD : WATCH,
      section: "funnel",
      title: `${payRate.toFixed(1)}% of new workspaces are paying`,
      metric: `${paying} paying of ${signups} workspaces`,
      meaning:
        "For a self-serve product with a free tier, a low single-digit percentage converting to paid is normal. Below about 2% usually means the free tier covers the whole job, or the paid features are not visible at the moment of need.",
      action:
        payRate >= 2
          ? "Focus on volume into the funnel rather than the conversion rate."
          : "Check where free users hit the plan gate. If nobody hits it, the gate is in the wrong place.",
    });
  }

  if (onPro > paying) {
    out.push({
      level: INFO,
      section: "funnel",
      title: "Some Pro workspaces are not paying",
      metric: `${onPro} on Pro, ${paying} with a subscription`,
      meaning: `${onPro - paying} workspace${
        onPro - paying === 1 ? " is" : "s are"
      } on Pro without a Lemon Squeezy subscription, which means Pro was granted by promo code or manually. Counting only the plan column would overstate revenue.`,
      action:
        "Use the paying number for revenue and the Pro number for capacity and support load.",
    });
  }

  // ── Activation ──────────────────────────────────────────────────────
  const act = (label: string): number =>
    metrics.activation.find((f) => f.label.startsWith(label))?.count ?? 0;
  const withAny = act("Created at least 1");
  const totalWs = act("Workspaces");
  if (totalWs >= 5) {
    const rate = (withAny / totalWs) * 100;
    out.push({
      level: rate >= 60 ? GOOD : PROBLEM,
      section: "activation",
      title:
        rate >= 60
          ? "Most new workspaces create something"
          : "Many workspaces never create an SOP",
      metric: `${withAny} of ${totalWs} workspaces have at least one SOP (${rate.toFixed(0)}%)`,
      meaning:
        rate >= 60
          ? "Signup is leading to real use, so the onboarding path is working."
          : "A workspace with no SOP has received no value and will not convert or renew. This is the most expensive leak in the product, because the acquisition cost is already spent.",
      action:
        rate >= 60
          ? "Move attention to the second SOP, which is where habit forms."
          : "Make the first SOP happen inside the first session. Anyone arriving from /try already has one, so make sure claiming it is the default path.",
    });
  }

  // ── Inputs ──────────────────────────────────────────────────────────
  const topInput = metrics.inputMix[0];
  if (topInput && metrics.inputMix.length > 1) {
    const total = metrics.inputMix.reduce((s, r) => s + r.count, 0);
    const share = (topInput.count / total) * 100;
    out.push({
      level: INFO,
      section: "inputs",
      title: `${topInput.label.replace(/_/g, " ")} is the most used input`,
      metric: `${topInput.count} of ${total} SOPs (${share.toFixed(0)}%)`,
      meaning:
        "The assumed priority order is screen recording, describe it, upload a document, meeting, then manual. This is what people actually pick, which is the only version that matters for where to spend build and marketing effort.",
      action:
        "Lead with the most used input on the homepage and in the extension listing. If a heavily promoted input is barely used, that is a positioning problem rather than a product one.",
    });
  }

  // ── PostHog-derived ─────────────────────────────────────────────────
  if (posthog.configured) {
    const a = posthog.audience;

    if (a.pageviews === 0) {
      out.push({
        level: INFO,
        section: "audience",
        title: "No real visitors in this window",
        metric: "0 pageviews",
        meaning:
          "Nobody scrolled, clicked or stayed half a minute. Either there was no human traffic, or what arrived was all automation, which is the normal case at low volume. Ad blockers also stop PostHog loading for some real visitors, so this is a floor.",
        action:
          "Compare against Vercel below, which counts every request. If Vercel shows traffic and this shows none, the arrivals were crawlers rather than people, and the fix is rankings and links rather than anything on the page.",
      });
    }

    if (a.bouncePct !== null && a.sessions >= MIN_FOR_INSIGHT) {
      const b = a.bouncePct;
      out.push({
        level: b > 75 ? PROBLEM : b > 55 ? WATCH : GOOD,
        section: "audience",
        title:
          b > 75
            ? "Bounce rate is high"
            : b > 55
              ? "Bounce rate is middling"
              : "Bounce rate is healthy",
        metric: `${b}% of ${a.sessions} sessions saw one page only`,
        meaning:
          "For content and template pages a high bounce rate is partly normal: someone can arrive from search, get their answer, and leave satisfied. It becomes a real problem when the page was supposed to lead somewhere, which all of these are, because every one of them carries a /try CTA.",
        action:
          b > 55
            ? "Compare bounce against the entry-page list below. Fix the highest-traffic entry page first: usually the CTA is below where people stop scrolling."
            : "Nothing urgent. Keep the internal links prominent.",
      });
    }

    if (a.sessions >= MIN_FOR_INSIGHT && a.pagesPerSession !== null) {
      out.push({
        level: a.pagesPerSession >= 2 ? GOOD : WATCH,
        section: "audience",
        title: `${a.pagesPerSession} pages per session`,
        metric: `${a.pageviews} pageviews across ${a.sessions} sessions`,
        meaning:
          "More than about two pages per session means the internal linking is working and visitors are exploring rather than bouncing off a single answer.",
        action:
          a.pagesPerSession >= 2
            ? "The cross-link grids are earning their place."
            : "Strengthen the related-content links, particularly at the end of blog posts where a reader has finished and needs a next step.",
      });
    }

    // Acquisition insights still come from the Vercel block below, but the
    // reason has changed and the old one no longer applies. It was consent
    // gating, which no longer exists. What kept PostHog's referrer mix
    // unusable after that was crawlers: they send no referrer, so they piled
    // into "direct" and drowned out search.
    //
    // With the real-visitor filter and UTM attribution in place, PostHog's mix
    // is now the more honest one. Measured 2026-08-23, it reads google 9,
    // chatgpt 5, direct 4, bing 1, where before it was direct 20 and everything
    // else a rounding error. Vercel keeps the acquisition insights only because
    // it has complete coverage and a larger sample; once PostHog's volume
    // clears MIN_FOR_INSIGHT these should move across.

    if (posthog.utmSources.length === 0 && a.pageviews > 0) {
      out.push({
        level: INFO,
        section: "acquisition",
        title: "No campaign tagging in use",
        metric: "0 events carrying utm_source",
        meaning:
          "Without UTM parameters, any traffic you drive from a post, newsletter, or listing is indistinguishable from direct, so you cannot tell which channel worked.",
        action:
          "Tag every link you place yourself, lowercase and consistent: ?utm_source=linkedin&utm_medium=social&utm_campaign=launch. Never tag internal links, which would break session attribution.",
      });
    }

    // Content and CTA
    const scroll = new Map(
      posthog.scrollDepth.map((s) => [s.label, s.count] as const)
    );
    const d25 = scroll.get("25") ?? 0;
    const d75 = scroll.get("75") ?? 0;
    if (d25 >= MIN_FOR_INSIGHT) {
      const carry = (d75 / d25) * 100;
      out.push({
        level: carry >= 40 ? GOOD : WATCH,
        section: "content",
        title:
          carry >= 40
            ? "Readers are getting through the content"
            : "Most readers stop before the end",
        metric: `${d75} reached 75% of ${d25} who reached 25% (${carry.toFixed(0)}%)`,
        meaning:
          "The drop between a quarter and three quarters of the page is the clearest signal of whether the content holds attention, and it tells you where a CTA can actually be seen.",
        action:
          carry >= 40
            ? "Anything placed at three quarters depth will be seen by a reasonable share of readers."
            : "Move the primary CTA up. A conversion element below the 75% mark is invisible to most of your audience.",
      });
    }

    const topCta = posthog.ctaClicks[0];
    if (topCta && posthog.ctaClicks.length > 1) {
      const totalCta = posthog.ctaClicks.reduce((s, c) => s + c.count, 0);
      out.push({
        level: INFO,
        section: "content",
        title: `Best performing CTA placement: ${topCta.label}`,
        metric: `${topCta.count} of ${totalCta} clicks`,
        meaning:
          "Each CTA is tagged with where it sits, so this ranks placements rather than guessing. The winner tells you which position on the page actually earns the click.",
        action:
          "Replicate the winning placement on pages that lack it, and consider removing placements that never get clicked, since they add length without converting.",
      });
    } else if (totalCtaClicks(posthog) === 0 && a.pageviews > 0) {
      out.push({
        level: WATCH,
        section: "content",
        title: "No CTA clicks recorded",
        metric: `0 clicks across ${a.pageviews} pageviews`,
        meaning:
          "Visitors are reading but not clicking through to /try. With this little traffic it may simply be sample size, but if it persists as traffic grows it is the single most important thing on this page.",
        action:
          "Check that the CTA is visible without scrolling on the highest-traffic entry page, and that its wording promises the outcome rather than the action.",
      });
    }

    // Quality signals
    if (posthog.rageClicks > 0) {
      out.push({
        level: PROBLEM,
        section: "quality",
        title: "Rage clicks detected",
        metric: `${posthog.rageClicks} rage click${posthog.rageClicks === 1 ? "" : "s"}`,
        meaning:
          "A rage click is repeated fast clicking in one spot, which almost always means something looks interactive but is not, or is broken.",
        action:
          "Open the session replays filtered to rage clicks. This is usually a five-minute fix and a real source of lost conversions.",
      });
    }
    if (posthog.deadClicks > 0) {
      out.push({
        level: WATCH,
        section: "quality",
        title: "Dead clicks detected",
        metric: `${posthog.deadClicks} dead click${posthog.deadClicks === 1 ? "" : "s"}`,
        meaning:
          "A dead click is a click that produced no response at all. Often a non-clickable heading or image that a visitor expected to be a link.",
        action:
          "If they cluster on one element, either make it clickable or make it look less like a control.",
      });
    }
    if (posthog.exceptions > 0) {
      out.push({
        level: PROBLEM,
        section: "quality",
        title: "JavaScript exceptions recorded",
        metric: `${posthog.exceptions} exception${posthog.exceptions === 1 ? "" : "s"}`,
        meaning:
          "Client-side errors can silently break a form or a button while the page still looks fine.",
        action: "Fix these before optimising anything else on the page.",
      });
    }

    // Performance
    const v = posthog.webVitals;
    // Each metric carries its own sample count. Passing the shared event count
    // here was the bug that produced two unfounded verdicts on 2026-08-23; see
    // the VitalSample docblock in types.ts.
    for (const [name, sample] of [
      ["LCP", v.lcp],
      ["INP", v.inp],
      ["CLS", v.cls],
      ["FCP", v.fcp],
      ["TTFB", v.ttfb],
    ] as const) {
      const insight = vitalInsight(name, sample.value, sample.samples);
      if (insight) out.push(insight);
    }

    // Data quality
    if (posthog.devEventsExcluded > 0) {
      out.push({
        level: INFO,
        section: "data",
        title: "Development traffic is being filtered out",
        metric: `${posthog.devEventsExcluded} events excluded as non-production`,
        meaning:
          "Local development sends to the same PostHog project. Left in, it inflates pageviews and skews the performance percentiles, since a dev server is slower than production. Every query on this page filters to the production host.",
        action:
          "No action needed. If you want them gone permanently, only initialise PostHog when the host is sendabrief.com.",
      });
    }

    if (posthog.internalEventsExcluded > 0) {
      out.push({
        level: INFO,
        section: "data",
        title: "Our own traffic is being filtered out",
        metric: `${posthog.internalEventsExcluded} events excluded from ${posthog.internalCountry}`,
        meaning:
          "Founder browsing is the largest single distortion in a pre-revenue product's analytics, and it looks exactly like a real visitor. Devices marked with ?internal=1 now send nothing at all; this count is the country-level backstop catching events from before that, or from a browser where the flag was never set.",
        action:
          "Visit any page with ?internal=1 on every browser and device you test from, so the exact filter does the work. This country filter also removes genuine visitors from that country, so it is worth retiring once real traffic from there appears.",
      });
    }

    if (posthog.botEventsExcluded > 0) {
      out.push({
        level: INFO,
        section: "data",
        title: "Automated traffic is being filtered out",
        metric: `${posthog.botEventsExcluded} events excluded as bots`,
        meaning:
          "Headless browsers and user agents that name themselves a bot, crawler, spider or scripting library. These never scroll, never click and never sign up, so leaving them in makes every rate on this page look worse than it is.",
        action:
          "No action needed. This one is near-certain: real browsers do not carry these strings.",
      });
    }

    if (posthog.crawlerSessionsExcluded > 0) {
      out.push({
        level: INFO,
        section: "data",
        title: "Sessions that never did anything are excluded",
        metric: `${posthog.crawlerSessionsExcluded} session${
          posthog.crawlerSessionsExcluded === 1 ? "" : "s"
        } excluded, ${posthog.crawlerPageviewsExcluded} pageview${
          posthog.crawlerPageviewsExcluded === 1 ? "" : "s"
        }`,
        meaning:
          "Every number on this page counts only sessions that scrolled, clicked, or stayed at least 30 seconds before leaving. Anything else is a crawler with a JavaScript engine, which is most of the automation reaching this site: it runs Chrome on Windows, does not announce itself, and the bot filter above cannot see it. Two things that look like evidence of a person are not: time on page, because PostHog sends a speed report by itself a few seconds after load, and leaving the page, because a headless browser fires that on navigation exactly as a person does on closing a tab.",
        action:
          "No action needed, but read every total here as a floor. A real visitor who reads one screen without scrolling and leaves inside 30 seconds is dropped along with the bots. The check that this is not simply deleting people: every visit arriving from Google survives it, and Search Console confirms those separately as human clicks.",
      });
    }

    const mobile = posthog.devices.find((d) => /mobile/i.test(d.label));
    const deviceTotal = posthog.devices.reduce((s, d) => s + d.count, 0);
    if (mobile && deviceTotal >= MIN_FOR_INSIGHT) {
      const share = (mobile.count / deviceTotal) * 100;
      out.push({
        level: INFO,
        section: "audience",
        title: `${share.toFixed(0)}% of pageviews are mobile`,
        metric: `${mobile.count} of ${deviceTotal} pageviews`,
        meaning:
          "The product itself needs a desktop for screen recording, but the marketing pages are read anywhere, and Google indexes the mobile version of the page.",
        action:
          share > 30
            ? "Check the templates and comparison tables on a narrow screen. Wide tables are the usual mobile failure on these pages."
            : "Desktop-dominant for now, so prioritise desktop layout work.",
      });
    }
  }

  // ── Vercel: complete-coverage traffic ───────────────────────────────
  // These read from Vercel because it counts every request server-side, which
  // makes it the larger sample and the right ceiling to quote.
  //
  // The cost of that completeness is that it cannot tell a person from a
  // crawler: it has no scroll, no click, and no unload to reason about, and the
  // only filter its API offers is a guess from the operating system. So nothing
  // in this block may present a Vercel figure as a measure of reader behaviour.
  // One insight here did exactly that and recommended a CTA rewrite off it; see
  // the note where the pageviews-per-visitor insight used to be.
  if (vercel.configured) {
    const topRef = vercel.referrers[0];
    const searchRef = vercel.referrers.find((r) =>
      /google|bing|duckduckgo|yahoo/i.test(r.label)
    );

    if (posthog.configured && vercel.visitors > posthog.audience.visitors * 3) {
      out.push({
        level: INFO,
        section: "data",
        title: "Vercel's visitor count is much higher, and that is expected",
        metric: `Vercel ${vercel.visitors} vs ${posthog.audience.visitors} real visitors`,
        meaning:
          "These count different things. Vercel counts server-side, so every crawler that requests a page is a visitor to it, and the only filter it offers is a guess from the operating system. The figure here counts only sessions that scrolled, clicked or stayed half a minute. Most of the gap is automation. A smaller part is ad blockers, which stop PostHog loading but cannot hide a request from Vercel. There is no consent banner involved: that was removed, and any note still saying otherwise is stale.",
        action:
          "Treat the real-visitor figure as a floor and Vercel's as a ceiling, and never mix them in one rate. Dividing signups by Vercel's visitors makes conversion look far worse than it is, because most of that denominator is crawlers that were never going to sign up.",
      });
    }

    if (searchRef && searchRef.count > 0) {
      const share =
        vercel.visitors > 0 ? (searchRef.count / vercel.visitors) * 100 : 0;
      out.push({
        level: GOOD,
        section: "acquisition",
        title: "Organic search is already sending traffic",
        metric: `${searchRef.count} visitors from ${searchRef.label} (${share.toFixed(0)}% of all visitors)`,
        meaning:
          "Search has found the site and is sending real people, which means the indexing work is done and the pages are ranking for something. This is the channel worth compounding.",
        action:
          "Open Search Console and find which queries these are landing on. Those are the terms you already have traction for, and expanding around them is cheaper than starting new topics.",
      });
    } else if (topRef && vercel.visitors >= 20) {
      out.push({
        level: WATCH,
        section: "acquisition",
        title: "No search traffic yet",
        metric: `${vercel.visitors} visitors, top source ${topRef.label}`,
        meaning:
          "Visitors are arriving but not from a search engine, so the content is not yet ranking. New pages normally take several weeks to earn impressions.",
        action:
          "Confirm the sitemap is submitted in Search Console and that the new routes are not being indexed as a login redirect.",
      });
    }

    /**
     * Deliberately no pageviews-per-visitor insight from Vercel.
     *
     * There was one, and it was wrong in a way that produced real bad advice.
     * It read Vercel's 1.4 pages per visitor as an engagement failure and told
     * the reader to rewrite CTAs and add internal links. That denominator was
     * mostly crawlers, which view exactly one page by design, so the number it
     * was interpreting was a measure of automation rather than of readers.
     *
     * It also duplicated the PostHog `pages per session` insight above, which
     * measures the same thing on filtered data and is gated at
     * MIN_FOR_INSIGHT sessions. That duplication is why the same recommendation
     * appeared twice in one report on 2026-08-23.
     *
     * If this is ever reinstated, compute it from `posthog.audience`, not from
     * Vercel: nothing counted server-side can tell a reader from a fetcher.
     */

    if (vercel.botVisitorsExcluded > 0) {
      out.push({
        level: INFO,
        section: "data",
        title: "Vercel's bot filter is a weak one, and it is all Vercel has",
        metric: `${vercel.botVisitorsExcluded} visitors excluded as desktop Linux`,
        meaning:
          "This guesses at automation from the operating system, which is the only filter Vercel's API offers: counted server-side, there is no scroll or click to reason about. It is measurably poor. The same rule was dropped from the real-visitor figures on 2026-08-23 because it discarded genuine Linux visitors while missing most of the automation here, which runs Chrome on Windows.",
        action:
          "Nothing to do, but do not read Vercel's numbers as bot-free. They are a ceiling that still contains crawlers. The real-visitor count at the top of the page is the one with evidence behind it.",
      });
    }

    // A redirect on the single biggest entry page is worth shouting about: the
    // traffic is already earned and is being spent on a page that answers a
    // different question.
    //
    // "Others" is skipped deliberately. Vercel rolls every low-count path into
    // one synthetic row with that label, and on a small site it routinely
    // outranks every real page. Treating it as the top page produced advice to
    // go and check that a path named "Others" resolves with a 200, which is not
    // a URL that exists. Only rows that look like real paths are considered.
    const realPages = vercel.pages.filter((p) => p.label.startsWith("/"));
    const bucketed = vercel.pages.find((p) => !p.label.startsWith("/"));
    const topPage = realPages[0];

    // The bucket out-ranking every real page is itself worth saying, because it
    // means no single page is carrying the traffic: it is spread thin across
    // the long tail, which is a different problem from a broken top page.
    if (
      bucketed &&
      topPage &&
      bucketed.count > topPage.count &&
      vercel.visitors >= 20
    ) {
      out.push({
        level: INFO,
        section: "content",
        title: "Traffic is spread across the long tail",
        metric: `${bucketed.count} visitors sit outside the top pages, more than the biggest single page (${topPage.count})`,
        meaning:
          "Vercel groups low-count paths into one row rather than listing them. That row being the largest means no single page is doing the work yet; lots of pages are getting one or two visitors each.",
        action:
          "Open Vercel Analytics for the full path list. If the same handful of topics keep appearing with one visitor each, that is the page worth building properly.",
      });
    }

    if (topPage && vercel.visitors >= 20) {
      out.push({
        level: INFO,
        section: "content",
        title: `Your biggest page is ${topPage.label}`,
        metric: `${topPage.count} visitors, ${topPage.secondary ?? 0} pageviews`,
        meaning:
          "This is where the most people actually land. If this path now redirects, or is not in the sitemap, then earned traffic is arriving somewhere that does not match what they searched for.",
        action:
          "Check this exact path resolves to a real page with a 200, not a redirect to the homepage. If it redirects, rebuild the page at that URL rather than sending its traffic to a generic destination.",
      });
    }
  }

  // Most severe first, so the page leads with what needs attention.
  const order: Record<Insight["level"], number> = {
    problem: 0,
    watch: 1,
    good: 2,
    info: 3,
  };
  return out.sort((x, y) => order[x.level] - order[y.level]);
}

function totalCtaClicks(posthog: PostHogMetrics): number {
  if (!posthog.configured) return 0;
  return posthog.ctaClicks.reduce((s, c) => s + c.count, 0);
}
