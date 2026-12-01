/**
 * Verified competitor data for the /compare/[slug] pages and the /alternatives
 * hub.
 *
 * EVERY claim here was checked against the competitor's own live pricing or
 * homepage on 2026-08-07, with Trainual and Process Street re-checked at
 * source on 2026-08-15. The research, including the reasoning behind each
 * angle and the list of claims that are explicitly unsafe to publish, is in
 * `competitor-profiles/`. Read `competitor-profiles/_summary.md` before
 * editing this file.
 *
 * Hard rules, learned from the marketing copy that had to be deleted in
 * ba176e4 for making things up:
 *
 *  1. No traffic, domain-authority, or ranking claims about anyone. We have no
 *     data (no Ahrefs/Semrush/DataForSEO access), so there is nothing to cite.
 *  2. Never claim Whale is single-input or cannot handle documents or video.
 *     It ships a Video-to-Guide Converter and a PDF/Word importer.
 *  3. Never claim only Sendabrief turns a meeting into an SOP. Whale, Hinto,
 *     and Guidde do it too.
 *  4. Trainual and Process Street publish no subscription pricing. Their
 *     numbers come from third-party aggregators and are quote-based, so they
 *     must stay hedged in copy. The one exception, safe to state flatly, is
 *     Trainual's own line that "a one-time implementation fee of $1,000
 *     applies", which is on their pricing page (verified 2026-08-15).
 *  5. Tango's and Whale's free tiers allow more documents than our 5-SOP
 *     lifetime cap. Never imply our free tier is more generous.
 *  6. Competitor marketing stats stay attributed to them, never restated as
 *     fact.
 *
 * `theirStrengths` is not a formality. A comparison page that claims we win on
 * every axis reads as untrustworthy against a SERP already full of vendors
 * ranking themselves first, and it is also the version an answer engine is
 * least likely to cite.
 */

/** A row in the side-by-side matrix. Keep every value checkable. */
export interface ComparisonRow {
  readonly label: string;
  readonly them: string;
  readonly us: string;
}

export interface Faq {
  readonly q: string;
  readonly a: string;
}

export interface Comparison {
  readonly slug: string;
  /** Competitor's display name. */
  readonly name: string;
  /** Their own site, for the honest-sourcing line in the footer. */
  readonly theirUrl: string;
  /** Page title. Kept close to how people actually search. */
  readonly metaTitle: string;
  readonly metaDescription: string;
  /**
   * Overrides the default `Sendabrief vs <name>` h1.
   *
   * Only set where Search Console shows the page earning its impressions on
   * "<competitor> alternative" rather than on the head-to-head phrasing. The
   * default is still right for the pages whose queries really are "sendabrief
   * vs X", so this is per entry rather than a blanket rename.
   */
  readonly h1?: string;
  /**
   * Third-party comparisons this page keeps taking impressions on and cannot
   * win, with the page that should own each one.
   *
   * PLAYBOOK section 7: when two of our own pages compete, pick one to win and
   * make the other point at it. Rendered as a real internal link, because an
   * anchor naming the query is the only signal we control here.
   */
  readonly defersTo?: ReadonlyArray<{
    readonly label: string;
    readonly href: string;
    readonly why: string;
  }>;
  /** One-paragraph honest verdict. Sits high for snippet and AEO pickup. */
  readonly verdict: string;
  /** What they are, in their own positioning terms. */
  readonly theirPositioning: string;
  /** Cases where they are genuinely the better buy. Never leave this thin. */
  readonly theirStrengths: ReadonlyArray<string>;
  /** Cases where Sendabrief is the better buy. */
  readonly ourStrengths: ReadonlyArray<string>;
  readonly rows: ReadonlyArray<ComparisonRow>;
  readonly faqs: ReadonlyArray<Faq>;
  /**
   * How they charge, for the /alternatives cost table. Explicit per competitor
   * rather than inferred, because "per user or per seat" is not true of all of
   * them: Whale bills per creator, and Process Street publishes nothing at all.
   */
  readonly pricingModel: string;
  /**
   * Monthly cost modelled at a 30-person team, the middle of our stated ICP
   * (15-80 people). Sendabrief is $49 flat in every one of these.
   */
  readonly costAt30: { readonly them: string; readonly us: string; readonly note: string };
  /**
   * Other tools someone leaving this competitor would genuinely consider,
   * including ones that are not us.
   *
   * Added for "trainual alternatives", which Search Console shows at 90
   * impressions and average position 61.2 over the 72 days to 2026-08-06. That
   * query wants a list, and this page already earns 305 impressions, so serving
   * it here beats building a thin near-duplicate page to compete with it.
   *
   * Optional: only populated where the alternatives query has measured demand.
   */
  readonly alternativesTo?: ReadonlyArray<{
    readonly name: string;
    readonly why: string;
  }>;
}

const SENDABRIEF_INPUTS =
  "Screen walkthrough, spoken or typed description, uploaded document, meeting transcript or recording, or by hand";

export const COMPARISONS: ReadonlyArray<Comparison> = [
  // ── Scribe ────────────────────────────────────────────────────────────────
  {
    slug: "sendabrief-vs-scribe",
    name: "Scribe",
    theirUrl: "https://scribehow.com",
    // Retargeted 2026-08-22. 18 of this page's 43 impressions came from
    // "scribe vs trainual" at position 66.6, a query five of our pages compete
    // for and which /compare/scribe-vs-trainual holds best at 45.1. The page
    // was ranking for a question it does not answer. It now leads on the
    // "<competitor> alternative" phrasing that its two sibling comparisons are
    // measured on (Process Street: 71 of 102 impressions; Tango: position 9.3
    // on "best tango alternatives"), and hands the Trainual question over via
    // `defersTo` below. GSC 2026-05-22 to 2026-08-20.
    metaTitle: "Scribe alternative: an honest comparison",
    h1: "Scribe alternatives: how Sendabrief compares",
    metaDescription:
      "A Scribe alternative for processes that are not all browser clicks: Scribe cannot turn a meeting or a document into an SOP. Verified August 2026.",
    verdict:
      "Scribe is the better choice if every process you need to document is something a person can click through, and you want the most established tool in that category. Sendabrief is the better choice if some of your process knowledge lives in a meeting, a document, or someone's head, or if you do not want to pay per seat. Scribe bills $13 to $17 per seat per month and requires the whole team to sit on the same tier; Sendabrief is $49 a month flat for unlimited members.",
    theirPositioning:
      "Scribe now positions itself as workflow context for teams and AI agents, with process-inefficiency analytics on top of its capture tool. It claims 94% of the Fortune 500 as customers.",
    theirStrengths: [
      "Far larger and more established, with deep enterprise adoption",
      "Captures desktop applications, not just the browser. Sendabrief's extension is browser-only",
      "Mature integrations: Confluence, a Slack bot, Copilot, and an enterprise search API",
      "More advanced workflow analytics and AI-agent tooling than Sendabrief has",
      "Its free Basic tier has no document cap, while Sendabrief's free plan stops at 5 SOPs",
    ],
    ourStrengths: [
      "Four more ways in. A meeting recording, a document, or a two-minute spoken explanation can each become an SOP. In Scribe, if you cannot click through it, you cannot capture it",
      "$49 a month flat with unlimited members, instead of $13 to $17 per seat per month",
      "No requirement that everyone sits on the same plan. Scribe cannot mix Basic and Pro users on one team",
      "Approval workflow, roles, per-SOP access grants, and scheduled review cycles are included at $49. Scribe's governance, roles, and translation are Enterprise-only",
      "Automatic PII redaction on every plan, including Free. Scribe's enforced automatic redaction is Enterprise-only",
    ],
    rows: [
      { label: "Ways to create an SOP", them: "Browser capture, desktop capture on paid tiers", us: SENDABRIEF_INPUTS },
      { label: "Meeting recording or transcript to SOP", them: "Not supported", us: "Yes, paste a transcript or upload the file" },
      { label: "Document to SOP", them: "Not supported", us: "Yes, PDF, Word, or PowerPoint" },
      { label: "Desktop app capture", them: "Yes, on paid tiers", us: "No, browser only" },
      { label: "Pricing model", them: "Per seat, from $13/seat/mo billed annually", us: "$49/mo flat, unlimited members" },
      { label: "Mixed plans across one team", them: "Not allowed, all members share a tier", us: "Not applicable, members are unlimited" },
      { label: "Approval workflow", them: "Guide verification; roles are Enterprise", us: "Included, and you cannot approve your own submission" },
      { label: "Automatic PII redaction", them: "Enterprise only", us: "Every plan, applied in the browser before upload" },
      { label: "Translation", them: "Enterprise only", us: "Included on Pro" },
      { label: "Try without an account", them: "Sign-up required", us: "Yes, at /try" },
    ],
    faqs: [
      {
        q: "Is Sendabrief a drop-in replacement for Scribe?",
        a: "For browser walkthroughs, yes. The Sendabrief Chrome extension turns every click into a numbered step with an annotated screenshot and can attach your live narration to the right steps. For desktop applications, no: Scribe captures those and Sendabrief does not.",
      },
      {
        q: "How much cheaper is Sendabrief than Scribe?",
        a: "Sendabrief is $49 a month flat regardless of team size. Scribe Pro Team is $13 per seat per month billed annually, or $17 monthly, with a five-seat minimum. At 30 people that is roughly $390 a month for Scribe versus $49 for Sendabrief.",
      },
      {
        q: "What can Scribe do that Sendabrief cannot?",
        a: "Capture desktop applications outside the browser, and it has a much broader integration set including Confluence, Slack, and an enterprise search API. Scribe is also considerably more established, with far more third-party reviews than Sendabrief has.",
      },
      {
        q: "Why does the number of input methods matter?",
        a: "Because most process knowledge is not a clean browser walkthrough. It is in a call that already happened, a document that half-covers the process, or in the head of the person who is about to go on leave. A capture-only tool cannot reach any of that.",
      },
    ],
    pricingModel: "Per seat, five-seat minimum",
    costAt30: {
      them: "about $390/mo",
      us: "$49/mo",
      note: "Scribe Pro Team at $13 per seat per month billed annually, 30 seats. Monthly billing is $17 per seat, or about $510.",
    },
    defersTo: [
      {
        label: "Scribe vs Trainual",
        href: "/compare/scribe-vs-trainual",
        why: "Neither of these is us, and that comparison has its own page.",
      },
    ],
  },

  // ── Tango ─────────────────────────────────────────────────────────────────
  {
    slug: "sendabrief-vs-tango",
    name: "Tango",
    theirUrl: "https://www.tango.us",
    // Retargeted 2026-08-22. This page already sits at position 9.3 on "best
    // tango alternatives for saas documentation", page one on a real buying
    // query, with the word "alternatives" absent from its title and h1. Its
    // other 4 impressions are "tango vs scribe" at 68.0, which
    // /compare/tango-vs-scribe holds at 47.5 and is handed over in `defersTo`.
    // GSC 2026-05-22 to 2026-08-20.
    metaTitle: "Tango alternatives: an honest comparison",
    h1: "Tango alternatives: how Sendabrief compares",
    metaDescription:
      "Tango alternatives, compared honestly. Decision branches and PII redaction are Enterprise-only, and Tango bills per user. Verified August 2026.",
    verdict:
      "Tango is the better choice if you want in-app guidance, walking someone through a task live inside your CRM or ERP, since Sendabrief has nothing comparable. Sendabrief is the better choice if you need to document processes that are not browser clicks, or if you want decision branches and automatic PII redaction without an Enterprise contract. Tango is $15 to $26 per user per month; Sendabrief is $49 a month flat.",
    theirPositioning:
      "Tango sells interactive user guides and digital adoption, aimed at IT, Ops, and managers in organizations running heavily on CRM, ERP, and HRIS systems.",
    theirStrengths: [
      "In-app guidance: Pins, Guide Me, and automations that walk someone through a task live. Sendabrief has no equivalent",
      "Captures desktop applications as well as the browser",
      "Enterprise deployment maturity, including remote extension rollout via Active Directory or Google Identity, SCIM, and audit logs",
      "Its free tier allows 5 workflows and up to 10 users, which is more generous on both counts than Sendabrief's free plan",
    ],
    ourStrengths: [
      "Four more ways in: a meeting, a document, or a spoken description can each become an SOP. Tango captures clicks only",
      "If/then decision branches in the editor on every plan. Tango's conditional multi-path workflows are Enterprise-only",
      "Automatic PII redaction on every plan. Tango's Secure blur is Enterprise-only, and Pro users get manual blurring",
      "Full version history with restore on Pro. Tango Pro keeps 14 days, with 365 days reserved for Enterprise",
      "$49 a month flat versus $15 to $26 per user per month, which is roughly nine times cheaper at 30 people",
    ],
    rows: [
      { label: "Ways to create an SOP", them: "Browser capture, desktop capture on paid tiers", us: SENDABRIEF_INPUTS },
      { label: "Meeting recording or transcript to SOP", them: "Not supported", us: "Yes, paste a transcript or upload the file" },
      { label: "Document to SOP", them: "Not supported", us: "Yes, PDF, Word, or PowerPoint" },
      { label: "In-app guided walkthroughs", them: "Yes, a core strength", us: "No" },
      { label: "Decision branches", them: "Enterprise only", us: "Every plan" },
      { label: "Automatic PII redaction", them: "Enterprise only", us: "Every plan, applied in the browser before upload" },
      { label: "Version history", them: "14 days on Pro, 365 on Enterprise", us: "Full history with restore on Pro" },
      { label: "Pricing model", them: "Per user, $15/user/mo annually or $20 monthly", us: "$49/mo flat, unlimited members" },
      { label: "Approval workflow", them: "Not a documented feature", us: "Included, and you cannot approve your own submission" },
      { label: "Try without an account", them: "Extension install required", us: "Yes, at /try" },
    ],
    faqs: [
      {
        q: "How much cheaper is Sendabrief than Tango?",
        a: "Sendabrief is $49 a month flat regardless of team size. Tango Pro Team is $15 per user per month billed annually, or $20 monthly. At 30 people that is roughly $450 a month for Tango versus $49 for Sendabrief.",
      },
      {
        q: "Does Tango support if/then decision branches?",
        a: "Conditional multi-path workflows are listed as an Enterprise feature on Tango's own pricing page. In Sendabrief, decision steps with branching answers are in the editor on every plan, including the free one.",
      },
      {
        q: "What can Tango do that Sendabrief cannot?",
        a: "In-app guidance. Tango can pin a guided walkthrough directly inside the tool someone is using and step them through it live. Sendabrief produces documentation to read and follow, not on-screen guidance. Tango also captures desktop applications, which Sendabrief does not.",
      },
      {
        q: "Is Tango's free plan better than Sendabrief's?",
        a: "On volume, yes. Tango's free tier allows 5 workflows and up to 10 users; Sendabrief's free plan allows 5 SOPs and 1 member. Sendabrief's advantage is that you can generate a complete SOP at /try with no account and no card at all, and see the real output before deciding anything.",
      },
    ],
    pricingModel: "Per user",
    costAt30: {
      them: "about $450/mo",
      us: "$49/mo",
      note: "Tango Pro Team at $15 per user per month billed annually, 30 users. Monthly billing is $20 per user, or about $600.",
    },
    defersTo: [
      {
        label: "Tango vs Scribe",
        href: "/compare/tango-vs-scribe",
        why: "Neither of these is us, and that comparison has its own page.",
      },
    ],
  },

  // ── Whale ─────────────────────────────────────────────────────────────────
  {
    slug: "sendabrief-vs-whale",
    name: "Whale",
    theirUrl: "https://usewhale.io",
    metaTitle: "Sendabrief vs Whale: honest comparison",
    metaDescription:
      "Whale covers most of the same inputs. The real differences are price, metered AI credits, and what sits behind Enterprise. Verified August 2026.",
    verdict:
      "Whale is the closest product to Sendabrief in this comparison and it genuinely does most of the same things, including turning an uploaded video or document into an SOP. It is the better choice if you also want a training layer with quizzes and role-based training flows. Sendabrief is the better choice on cost and gating: Whale starts at $99 a month, charges per creator, meters AI usage in credits, and reserves approval flows and automatic redaction for Enterprise. Sendabrief is $49 a month flat with unlimited creators, no AI metering, and approval workflow included.",
    theirPositioning:
      "Whale calls itself the number one AI SOP platform, pairing documentation with a training layer: role-based training flows, AI-generated quizzes, and a conversational assistant over your knowledge base.",
    theirStrengths: [
      "A real training layer Sendabrief does not have: training flows, AI-generated quizzes, and completion tracking",
      "A conversational AI assistant that answers questions across your whole knowledge base",
      "A mobile app. Sendabrief is web plus a Chrome extension",
      "Like Sendabrief, it can turn an uploaded video or a PDF or Word document into an SOP, so this is not a point of difference",
      "Its free tier includes 5 members and 1 creator, where Sendabrief's free plan allows 1 member",
    ],
    ourStrengths: [
      "$49 a month flat with unlimited members and unlimited creators. Whale Scale is $249 a month plus $29 for each creator beyond three",
      "No AI metering. Whale allocates AI credits per creator per month, from 20 on Free up to 250 on Enterprise",
      "Approval workflow is included. Whale lists Approval Flows as an Enterprise feature",
      "Automatic redaction is included on every plan and runs in the browser before upload. Whale lists automatic redaction as Enterprise",
      "You can generate a real SOP at /try with no account and no card. Whale's primary call to action is booking a demo",
    ],
    rows: [
      { label: "Screen recording to SOP", them: "Yes", us: "Yes, with narration attached to the right steps" },
      { label: "Document to SOP", them: "Yes, PDF and Word importer", us: "Yes, PDF, Word, or PowerPoint" },
      { label: "Video or meeting to SOP", them: "Yes, Video-to-Guide converter", us: "Yes, transcript or recording file" },
      { label: "Training flows and quizzes", them: "Yes, a core strength", us: "No" },
      { label: "Metered AI usage", them: "Yes, credits per creator per month", us: "No metering on Pro" },
      { label: "Charges per content creator", them: "Yes, $29 to $39 per extra creator", us: "No, unlimited members and creators" },
      { label: "Approval workflow", them: "Enterprise only", us: "Included on Pro" },
      { label: "Automatic PII redaction", them: "Enterprise only", us: "Every plan, applied in the browser before upload" },
      { label: "Entry paid price", them: "$99/mo for 10 users", us: "$49/mo, unlimited members" },
      { label: "Try without a sales call", them: "Free tier available, demo-led", us: "Yes, at /try, no account needed" },
    ],
    faqs: [
      {
        q: "Can Whale turn a meeting recording into an SOP like Sendabrief can?",
        a: "Yes. Whale ships a Video-to-Guide Converter that transcribes an uploaded video into a written SOP, plus a PDF and Word importer. On input breadth the two products are close, so the real differences are pricing structure and which features require an Enterprise contract.",
      },
      {
        q: "How does the cost actually compare?",
        a: "Sendabrief Pro is $49 a month flat with unlimited members and unlimited creators. Whale Team is $99 a month for 10 users, and Whale Scale is $249 a month with three creators included and $29 for each additional creator. A team with six people writing SOPs would pay about $336 a month on Whale Scale versus $49 on Sendabrief.",
      },
      {
        q: "What are AI credits and does Sendabrief have them?",
        a: "Whale allocates AI credits per creator per month, spent when you generate SOPs or quizzes, from 20 on the free tier up to 250 per creator on Enterprise. Sendabrief does not meter AI usage on Pro.",
      },
      {
        q: "What does Whale do that Sendabrief does not?",
        a: "Training. Whale builds role-based training flows and AI-generated quizzes on top of your documentation and tracks completion, and it has a conversational AI assistant across the knowledge base and a mobile app. If you need an SOP library and a training platform in one product, that is a real advantage.",
      },
    ],
    pricingModel: "Per creator, plus AI credits",
    costAt30: {
      them: "$249/mo and up",
      us: "$49/mo",
      note: "Whale Scale at $249 a month covers unlimited members but only three creators. Each additional creator is $29 a month, so cost rises with how many people write SOPs.",
    },
  },

  // ── Trainual ──────────────────────────────────────────────────────────────
  {
    slug: "sendabrief-vs-trainual",
    name: "Trainual",
    theirUrl: "https://trainual.com",
    metaTitle: "Sendabrief vs Trainual: honest comparison",
    metaDescription:
      "Trainual holds SOPs but publishes no pricing, requires a demo, and adds a $1,000 one-time setup fee. Sendabrief is $49/mo flat. Verified August 2026.",
    verdict:
      "Trainual is the better choice if what you actually need is a learning management system: training paths, testing, e-signatures, and compliance records, with SOPs as the raw material. Sendabrief is the better choice if the job is documenting processes and you do not want to adopt a training platform to do it. Trainual publishes no prices, routes every plan through a demo, adds a one-time $1,000 implementation fee on top of the subscription, and says on its own pricing page that it is best suited to companies of 25 to 1,000 employees. Sendabrief is $49 a month flat, published, self-serve, and has no setup fee.",
    theirPositioning:
      "Trainual sells training, knowledge, and learning management, with a separate Operations suite covering meetings, goals, and scorecards. It claims more than 10,000 teams and a 4.7 rating from over 2,000 reviews.",
    theirStrengths: [
      "A full LMS: role-based training paths, testing and tracking, e-signatures, gamification, and a courses library",
      "An Operations suite with meetings, goals, scorecards, and action tracking that Sendabrief does not attempt",
      "Considerably more established, claiming over 10,000 teams and a 4.7 rating from more than 2,000 reviews",
      "Native HRIS and payroll integrations, plus a Slack integration",
      "It does have AI-assisted documentation, built-in screen recording, and searchable video transcriptions, so it is not a manual-only tool",
    ],
    ourStrengths: [
      "Published, self-serve pricing. Trainual shows no prices at all and every tier routes to a demo request",
      "No setup fee. Trainual's own pricing page states that a one-time implementation fee of $1,000 applies",
      "Built for the size you are now. Trainual's own pricing page says it is best suited to companies with 25 to 1,000 employees",
      "$49 a month flat, month to month. Trainual's paid tiers are annual and quote-based, and reportedly start around $249 a month for 10 seats",
      "REST API and webhooks included on Pro. Trainual reserves API access for Enterprise",
      "Full version history with restore on Pro. Trainual gives 30 days on Core and 90 on Pro, with unlimited only on Premium",
      "You can generate a real SOP in minutes at /try with no account, no card, and no sales call",
    ],
    rows: [
      { label: "Published pricing", them: "None, every tier requires a demo", us: "Yes, $49/mo on the pricing page" },
      { label: "Billing terms", them: "Annual, quote-based", us: "Monthly, cancel anytime" },
      { label: "Primary purpose", them: "Training and onboarding, with SOPs inside it", us: "Process documentation with governance" },
      { label: "Training paths and quizzes", them: "Yes, a core strength", us: "No" },
      { label: "Meeting recording or transcript to SOP", them: "Video upload with transcription, aimed at training and search", us: "Yes, transcript or recording, extracted into a structured SOP" },
      { label: "API access", them: "Enterprise only", us: "Included on Pro" },
      { label: "Version history", them: "30 days on Core, 90 on Pro, unlimited on Premium", us: "Full history with restore on Pro" },
      { label: "Cost at 30 people", them: "Roughly $310/mo or more, per third-party estimates", us: "$49/mo" },
      { label: "One-time setup fee", them: "$1,000, stated on their pricing page", us: "None" },
      { label: "Implementation", them: "Required on every tier: a specialist over your first 4 to 6 weeks", us: "None, sign up and start" },
      { label: "Company size it targets", them: "25 to 1,000 employees, per their own pricing page", us: "Works from your first hire" },
      { label: "Try without a sales call", them: "Demo required", us: "Yes, at /try, no account needed" },
    ],
    faqs: [
      {
        q: "How much does Trainual cost?",
        a: "Trainual does not publish subscription pricing. Every tier on its pricing page routes to a demo request, and paid plans are annual and quote-based. The one number it does publish is the setup cost: its pricing page states that a one-time implementation fee of $1,000 applies, covering a specialist who works with your team over the first 4 to 6 weeks. Third-party aggregators report roughly $249 a month for Core with 10 seats, around $319 for Pro and $399 for Premium, with additional seats at about $3 to $5 each. Treat the monthly figures as estimates rather than quoted prices. Sendabrief is $49 a month flat with no setup fee, published on the pricing page.",
      },
      {
        q: "Is Trainual an SOP tool or a training tool?",
        a: "A training tool that holds SOPs. Its own positioning is turning SOPs, processes, and policies into step-by-step training, and the surrounding features are training paths, testing, e-signatures, and gamification. If you need the training layer, that breadth is the point. If you only need documentation, you are buying and learning a platform to get one part of it.",
      },
      {
        q: "Can Trainual generate SOPs with AI?",
        a: "Yes. Trainual includes AI-assisted documentation, built-in screen recording, and auto-generated searchable video transcriptions on its higher tiers. The difference is emphasis: Trainual structures that content for training and search, while Sendabrief extracts it into a numbered SOP with roles, a trigger, and decision branches.",
      },
      {
        q: "Do I need to talk to sales to try Sendabrief?",
        a: "No. Generate a full SOP at /try without an account or a card, and see the real output before you decide. There is also a free plan with 5 SOPs and a 14-day trial of Pro.",
      },
      {
        q: "What are the best Trainual alternatives?",
        a: "It depends which half of Trainual you were buying. If you need the training layer, assigned reading, quizzes, and completion records, then Whale is the closest like-for-like and the main alternative worth trialling. If you only ever used Trainual to hold procedures, you are overpaying for a learning platform: SweetProcess covers documentation and policies simply, Scribe is the strongest at capturing a procedure from a live click-through, and Sendabrief produces the document from a recording or a description at $49 a month flat. The list below sets out which is which.",
      },
    ],
    alternativesTo: [
      {
        name: "Whale",
        why: "The closest like-for-like. Pairs documentation with role-based training, assignments, and quizzes, so it replaces both halves of Trainual rather than one. Starts around $249 a month at this size.",
      },
      {
        name: "SweetProcess",
        why: "The simplest option if you only need procedures and policies with an approval flow, and never used the training features. Around $199 a month at 30 people.",
      },
      {
        name: "Scribe",
        why: "Best if the real problem was that nothing was written down. Captures a click-through into an annotated guide, including desktop applications. About $390 a month at 30 people.",
      },
      {
        name: "Sendabrief",
        why: "Ours. Builds the procedure from a screen recording, a document, a meeting transcript, or a spoken description, at $49 a month flat with unlimited members. No training layer, no quizzes, no completion tracking, so it is not a replacement if that is what you were using Trainual for.",
      },
    ],
    pricingModel: "Quote only, annual, plus $1,000 setup",
    costAt30: {
      them: "about $310/mo or more, plus $1,000 once",
      us: "$49/mo",
      note: "Based on third-party estimates of roughly $249 a month for 10 Core seats plus about $3 to $5 for each additional seat. Trainual publishes no subscription pricing, so treat the monthly figure as indicative. The $1,000 one-time implementation fee is stated on their own pricing page, so first-year cost is roughly $4,700 against Sendabrief's $588.",
    },
  },

  // ── SweetProcess ──────────────────────────────────────────────────────────
  {
    slug: "sendabrief-vs-sweetprocess",
    name: "SweetProcess",
    theirUrl: "https://www.sweetprocess.com",
    metaTitle: "Sendabrief vs SweetProcess compared",
    metaDescription:
      "SweetProcess puts every feature on one plan and is closest on price. The real difference is whether the tool writes the first draft. Verified August 2026.",
    verdict:
      "SweetProcess is the better choice if you want one plan with every feature included, SSO, org charts, and around a thousand integrations, and you are happy to author the content yourself. It is also the only tool here whose pricing is anywhere near Sendabrief's. Sendabrief is the better choice if you want the first draft written for you from a screen walkthrough, a recording, a document, or a spoken explanation, and you want modern governance like approval diffs and scheduled review cycles.",
    theirPositioning:
      "SweetProcess sells documentation of processes, procedures, and policies in one place, aimed largely at owner-operators and small professional firms such as dental practices, law firms, and credit unions.",
    theirStrengths: [
      "One plan with every feature for everyone, so nothing is upsold",
      "Around a thousand app integrations, considerably broader than Sendabrief's REST API, webhooks, and Zapier app",
      "SSO included in the standard plan. Sendabrief does not offer SSO at all",
      "Org charts, process maps, and flowcharts as first-class features",
      "Policy management as a distinct object alongside procedures, plus a form builder and a mobile app",
      "A long track record with a deep bank of named customer stories, and a 14-day trial with no card required",
    ],
    ourStrengths: [
      "The first draft is generated for you. Screen walkthrough, spoken description, document, or meeting recording. SweetProcess is closer to a better place to write",
      "Screen recording that turns every click into an annotated screenshot with your narration attached, free on every plan",
      "Modern governance: approval with a before and after diff, per-SOP access grants, guest task assignments, and scheduled review cycles",
      "Search analytics that log what people looked for and did not find, so you can see what is still undocumented",
      "$49 a month flat with no per-user fee. SweetProcess is $99 a month for 10 users plus $5 for each additional user",
    ],
    rows: [
      { label: "Generates the first draft for you", them: "SweetAI can draft procedures", us: "Yes, from five different kinds of source" },
      { label: "Screen recording capture", them: "Chrome extension", us: "Chrome extension with narration attached per step" },
      { label: "Meeting recording or transcript to SOP", them: "Not an advertised feature", us: "Yes, transcript or recording file" },
      { label: "Document to SOP", them: "Import existing procedures", us: "Yes, PDF, Word, or PowerPoint extracted into steps" },
      { label: "Approval workflow with diff", them: "Not documented", us: "Included, and you cannot approve your own submission" },
      { label: "Scheduled review cycles", them: "Not documented", us: "Included on Pro" },
      { label: "SSO", them: "Included", us: "Not available" },
      { label: "Integrations", them: "Around 1,000 apps", us: "REST API, webhooks, and a Zapier app" },
      { label: "Pricing model", them: "$99/mo for 10 users, plus $5 per extra user", us: "$49/mo flat, unlimited members" },
      { label: "Try without an account", them: "14-day trial, no card", us: "Yes, at /try, no account at all" },
    ],
    faqs: [
      {
        q: "Is Sendabrief cheaper than SweetProcess?",
        a: "Yes, though this is the closest comparison of the five. SweetProcess is $99 a month for up to 10 users plus $5 for each additional user, so a 30-person team is around $199 a month. Sendabrief is $49 a month flat with unlimited members. SweetProcess also offers $495 a year for up to five users, which is good value for a very small team.",
      },
      {
        q: "What is the real difference between the two?",
        a: "Where the SOP comes from. SweetProcess is an excellent place to write and organise procedures, and SweetAI can draft one from a prompt. Sendabrief starts from material that already exists: a screen walkthrough you click through once, a meeting you already had, a document that half-covers the process, or a two-minute spoken explanation.",
      },
      {
        q: "What does SweetProcess have that Sendabrief does not?",
        a: "SSO, around a thousand integrations, org charts and flowcharts, policy management as a separate object type, a form builder, and a mobile app. It also gives every customer every feature on a single plan, so nothing sits behind a higher tier.",
      },
      {
        q: "Does SweetProcess use AI?",
        a: "Yes. SweetAI creates policies and procedures automatically. The difference is emphasis: the rest of SweetProcess assumes a person authoring content, whereas all five of Sendabrief's creation paths are built around extracting a process from something that already exists.",
      },
    ],
    pricingModel: "Per user above 10",
    costAt30: {
      them: "about $199/mo",
      us: "$49/mo",
      note: "SweetProcess at $99 a month for 10 users plus $5 a month for each of the other 20. The narrowest price gap of any competitor here.",
    },
  },

  // ── Process Street ────────────────────────────────────────────────────────
  {
    slug: "sendabrief-vs-process-street",
    name: "Process Street",
    theirUrl: "https://www.process.st",
    // Retargeted 2026-08-22. Every one of this page's top queries is the word
    // "alternative", which the old title never used: "process street
    // alternative" (31 impressions, position 54.4), "process street
    // alternatives" (19, 56.8), "alternative to process street" (16, 55.7),
    // "process.st alternatives" (6, 63.2), "best alternatives to process
    // street" (5, 75.6). That is 77 of 102 impressions on one word the page
    // did not say. Title takes the singular, which outweighs the plural 47 to
    // 25; the h1 takes the plural so both forms are on the page.
    // GSC 2026-05-22 to 2026-08-20.
    metaTitle: "Process Street alternative: honest comparison",
    h1: "Process Street alternatives: how Sendabrief compares",
    metaDescription:
      "A Process Street alternative for documentation, not workflow runs. Process Street publishes no pricing at all. Verified August 2026.",
    verdict:
      "These two are bought for different jobs, and the honest answer is that plenty of teams should own both. Process Street is a workflow execution platform: recurring checklists that people run to completion, with conditional logic, approvals, enforced task order, due dates, and automation connectors. Sendabrief is documentation: getting a process out of a recording, a document, or someone's head and into a governed library. Choose Process Street if the problem is that recurring work is not getting done consistently. Choose Sendabrief if the problem is that the process is not written down anywhere. On price, Process Street lists Startup, Pro, and Enterprise and every one of them says contact sales; Sendabrief is $49 a month flat and published.",
    theirPositioning:
      "Process Street positions itself as a compliance operations platform, describing its tiers as a way to transform team knowledge into actionable workflows and to act as a scalable operational knowledge repository.",
    theirStrengths: [
      "A real execution engine, which Sendabrief does not attempt: workflow runs, enforced task order, dynamic due dates, approvals, and conditional logic",
      "Scheduled recurring workflows, so a monthly close or an onboarding sequence fires on its own rather than waiting for someone to remember",
      "Native iOS and Android apps, plus Slack and Microsoft Teams apps. Sendabrief is web plus a Chrome extension",
      "A far broader automation surface: Zapier, Microsoft Power Automate, Tray.io, and Make connectors alongside a public API",
      "Data Sets, forms, task permissions, and role assignments for structured operational data. Sendabrief has none of that",
      "Pro comes with a 14-day free trial and no credit card, the same trial length as Sendabrief Pro",
    ],
    ourStrengths: [
      "Published, self-serve pricing at $49 a month flat. All three Process Street tiers say contact sales, so you cannot budget without a conversation",
      "Unlimited members on Pro. Process Street's Startup tier is capped at 5 users and 10 guests, with user counts custom above that",
      "The first draft is generated for you from a screen walkthrough, a document, a meeting recording, or a spoken explanation. Process Street is somewhere you build a workflow, not something that writes one from what already exists",
      "Scheduled re-verification of a document's accuracy, with an assigned verifier, which is a different thing from scheduling a workflow to run",
      "Search analytics that log the queries returning nothing, so you can see which procedures your team wanted and did not find",
      "You can produce a real SOP at /try with no account, no card, and no sales call",
    ],
    rows: [
      { label: "Published pricing", them: "None, all three tiers say contact sales", us: "Yes, $49/mo on the pricing page" },
      { label: "Primary purpose", them: "Running recurring workflows to completion", us: "Documenting processes and keeping them accurate" },
      { label: "Ways to create the content", them: "You build the workflow", us: SENDABRIEF_INPUTS },
      { label: "Meeting recording or transcript to SOP", them: "Not an advertised feature", us: "Yes, transcript or recording file" },
      { label: "Workflow execution and task tracking", them: "Yes, the core of the product", us: "No, documents and guest task assignments only" },
      { label: "Conditional logic and enforced task order", them: "Yes", us: "Decision branches inside a document, not enforced execution" },
      { label: "Users on the entry tier", them: "5 users and 10 guests on Startup", us: "Unlimited members on Pro" },
      { label: "Scheduled re-verification of accuracy", them: "Not an advertised feature", us: "Included on Pro, with an assigned verifier" },
      { label: "Mobile apps", them: "iOS and Android", us: "Responsive web, no native app" },
      { label: "Try without a sales call", them: "14-day Pro trial, no card", us: "Yes, at /try, no account needed" },
    ],
    faqs: [
      {
        q: "How much does Process Street cost?",
        a: "It does not say. Checked on 2026-08-15, its pricing page lists three tiers, Startup, Pro, and Enterprise, and each one shows a contact sales button rather than a price. Third-party listings have historically quoted figures in the region of $25 to $30 per user per month, but since those numbers are not on Process Street's own page we treat them as unverified. Sendabrief is $49 a month flat with unlimited members, published on the pricing page.",
      },
      {
        q: "Is Process Street a competitor to Sendabrief?",
        a: "Partly. They overlap on storing procedures, and both call that a knowledge repository. They diverge on what happens next: Process Street is built so a workflow gets run and completed, with due dates and automations. Sendabrief is built so a document exists, is approved, and is still accurate a year later. Teams with a consistency problem in recurring work want the first. Teams whose knowledge lives in people's heads want the second.",
      },
      {
        q: "Can Process Street generate a procedure from a recording?",
        a: "Not as an advertised capability. Its content creation is workflow building: you construct the tasks, the fields, and the logic. Sendabrief's five inputs all start from something that already exists, including a meeting recording, an uploaded document, or a two-minute spoken explanation.",
      },
      {
        q: "What does Process Street have that Sendabrief does not?",
        a: "An execution engine, and it is a substantial gap. Scheduled recurring workflows, enforced task order, dynamic due dates, conditional logic, approvals inside a run, Data Sets, forms, native iOS and Android apps, and connectors for Zapier, Power Automate, Tray.io, and Make. If you need work to be driven and tracked rather than documented, Process Street is the better buy and Sendabrief is not a replacement.",
      },
    ],
    pricingModel: "Quote only, no published price",
    costAt30: {
      them: "not published",
      us: "$49/mo",
      note: "Process Street shows contact sales on all three tiers, so there is no figure we can honestly model at 30 people. Its Startup tier is capped at 5 users, which puts a 30-person team on a custom quote by definition.",
    },
  },
];

export function getComparison(slug: string): Comparison | undefined {
  return COMPARISONS.find((c) => c.slug === slug);
}
