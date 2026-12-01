/**
 * One plain-English sentence per metric label.
 *
 * Keyed by the exact label the metric is rendered with, so the explanation is
 * attached automatically wherever that metric appears rather than being passed
 * down by hand at every call site. A metric with no entry here renders with no
 * tag, which is the safe failure: a missing explanation is better than a wrong
 * one, and it is obvious on screen that one is missing.
 *
 * Rules for anything added here: no jargon, no metric name restated as a
 * definition, and say what the number would mean if it moved. These are read by
 * someone deciding what to do next, not by an analyst.
 */

const PLAIN_ENGLISH: Record<string, string> = {
  // ── The headline numbers ──────────────────────────────────────────
  Visitors: "Different people who came to the site. One person visiting five times counts once.",
  "Unique visitors": "Different people, not visits. One person coming back all week counts once.",
  Pageviews: "Total pages looked at. One person reading four pages adds four here.",
  "Pageviews per visitor": "How many pages the average person read. 1.0 means they saw one page and left.",
  Sessions: "Separate visits. The same person coming back tomorrow starts a new one.",
  "Pages per session": "How many pages someone reads in one sitting. Higher means the site held their interest.",
  "Bounce rate": "Share of visits where someone looked at one page and left without doing anything.",
  "Median session": "How long a typical visit lasted. The middle value, so one unusually long visit cannot drag it upwards.",
  "Session replays": "Recordings of real visits you can watch back in PostHog.",

  // ── Funnel ────────────────────────────────────────────────────────
  "Generated on /try": "People who made an SOP on the free try page without an account.",
  "Claimed (signed up to keep it)": "Of those, how many signed up so they could keep what they made.",
  "Workspaces created": "Signups. Every new account, whether or not they used the try page first.",
  "Trial started": "New accounts that began a trial.",
  "On Pro plan": "Accounts on Pro, including ones given Pro with a promo code.",
  "Paying (subscription)": "Accounts actually paying money. This is the revenue number.",

  // ── Activation ────────────────────────────────────────────────────
  "Workspaces (all time)": "Every account ever created, not counting your own.",
  "Created at least 1 SOP": "Accounts that made something. An account with nothing never got any value.",
  "Created 3 or more": "Accounts that came back and did it again. This is the habit forming.",

  // ── Product usage ─────────────────────────────────────────────────
  "SOP views": "How many times an SOP was opened and read.",
  "Members joined": "People invited into someone's workspace who accepted.",
  "Screen recordings started": "Times someone hit record to make an SOP from their screen.",
  "Recordings imported": "Recordings that actually became an SOP. The gap is people giving up partway.",
  "SOP versions": "Edits saved as a new version. Means people are maintaining their SOPs, not writing once.",
  Folders: "Folders made to organise SOPs. Used when someone has enough SOPs to need tidying.",
  Tags: "Labels put on SOPs for finding them later.",
  Translations: "SOPs translated into another language.",
  Teams: "Groups set up inside a workspace.",
  Webhooks: "Automatic connections to other tools. Only technical users set these up.",
  "API keys": "Keys made to plug Sendabrief into their own software.",
  "Public share links": "SOPs shared by link with anyone. This is how the product spreads for free.",
  "Client portal tokens": "Private portals opened up for a client.",
  "Direct SOP grants": "SOPs shared with one specific person.",
  "Guest members": "Outsiders given access without a full account.",
  Acknowledgements: "Times someone confirmed they read an SOP.",

  // ── Speed and breakage ────────────────────────────────────────────
  "Rage clicks": "Someone clicking the same spot over and over because nothing happened. Frustration.",
  "Dead clicks": "Clicks on something that looks clickable but is not.",
  "JS exceptions": "The site broke in someone's browser.",
  LCP: "How long until the main thing on the page shows up. Under 2.5s is good.",
  INP: "How quickly the page reacts when someone clicks. Under 200ms is good.",
  CLS: "How much the page jumps around while loading. Under 0.1 is good.",
  FCP: "How long until anything at all appears. Under 1.8s is good.",
  TTFB: "How fast our server answers. Under 0.8s is good.",

  // ── List titles ───────────────────────────────────────────────────
  "Visitors per page": "Which pages people actually land on and read. Your best pages are at the top.",
  "Top pages": "Most-read pages among real visitors, counting only sessions that scrolled, clicked or stayed.",
  "Requests per page": "How many times each page was served, crawlers included. Useful for spotting a page nobody requests at all; not a measure of readership.",
  "Country, all requests": "Where requests originated. Crawlers rotate location between hits, so a spread of countries here can be one fetcher rather than a global audience.",
  "Device, all requests": "Device type across all requests, crawlers included.",
  "Browser, all requests": "Browser across all requests. Automation reports a normal browser, so this cannot separate people from fetchers.",
  "Requests by source": "Where requests came from, crawlers included. A crawler usually sends no referrer, so it lands in Direct and inflates it. The real-visitor list above is the one to read.",
  "Traffic source": "Where each visit came from. A site that linked to you, or the source named in the URL tag when no referrer was sent. Direct means neither was present.",
  "Entry pages": "The first page people see. These are the pages doing the work of getting you found.",
  "Exit pages": "The last page before people leave. A page high here is where you lose them.",
  "Scroll depth reached (%)": "How far down the page people got before stopping.",
  "CTA clicks by placement": "Which buttons get clicked, and where on the page they sit.",
  "Most clicked elements": "What people click most, whether or not it was meant to be clickable.",
  "Custom events": "Specific actions we chose to track by hand.",
  "UTM source": "Pageviews from links carrying a source tag, and how many sessions they came from. ChatGPT tags its links this way, so it appears here even though it sends no referrer.",
  "UTM campaign": "Pageviews per tagged campaign, and the sessions behind them.",
  Country: "Where people are in the world.",
  City: "Which cities people are in.",
  Device: "Phone, tablet or computer.",
  "Device type": "Phone, tablet or computer.",
  Browser: "Chrome, Safari and so on. Worth checking if one browser is badly under-represented.",
  "Operating system": "Windows, Mac, iPhone and so on.",
  "Saved SOPs by input": "How people made the SOPs they kept: recording, describing, uploading, and so on.",
  "/try generations by input": "How anonymous visitors made SOPs before signing up.",
  "Workspaces by plan": "How many accounts sit on each plan.",
  "Feature adoption (all time)": "Which features get touched at all. A zero means nobody has ever used it.",
  "Sharing and distribution": "How much SOPs get passed to other people.",
};

/** The plain-English line for a metric label, or null when none is written. */
export function explain(label: string): string | null {
  return PLAIN_ENGLISH[label] ?? null;
}
