/**
 * Third-party comparisons: two competitors, neither of them us.
 *
 * These exist because Search Console showed them as the site's best non-brand
 * positions over the 72 days to 2026-08-06:
 *
 *   scribe vs trainual   72 impressions, average position 45.1  (no page existed)
 *   tango vs scribe      78 impressions, average position 49.2  (page was
 *                        redirected to /alternatives)
 *
 * Position 45 is materially closer to page one than the 72.8 our own
 * best-performing page averages, and the reason is structural: a comparison
 * where the author is not one of the options reads as less self-serving, so it
 * earns rankings and citations that a vendor page cannot.
 *
 * That only holds if the page actually is fair. So the rule for this file: the
 * matchup is decided on its merits, our own product appears once near the end in
 * a clearly labelled aside, and it never wins a row in the table. If Sendabrief
 * is not a reasonable third option for a reader, the aside says so.
 *
 * Facts verified against each vendor's live site and pricing page on 2026-08-07;
 * see competitor-profiles/. Costs are modelled at a team of 30 to make per-seat
 * pricing comparable, which is the same basis used across /compare and
 * /best-ai-sop-generators.
 */

export interface VersusRow {
  readonly dimension: string;
  readonly a: string;
  readonly b: string;
}

export interface VersusFaq {
  readonly q: string;
  readonly a: string;
}

export interface Versus {
  readonly slug: string;
  readonly a: { readonly name: string; readonly url: string };
  readonly b: { readonly name: string; readonly url: string };
  readonly metaTitle: string;
  readonly metaDescription: string;
  /** Direct answer, first thing on the page and the snippet candidate. */
  readonly verdict: string;
  /** What they genuinely share, so the page does not invent a difference. */
  readonly sameness: string;
  /** The one distinction that decides the choice. */
  readonly difference: string;
  readonly rows: ReadonlyArray<VersusRow>;
  readonly pickA: ReadonlyArray<string>;
  readonly pickB: ReadonlyArray<string>;
  /** Whether buying both is the honest answer. Often it is. */
  readonly together: string;
  readonly faqs: ReadonlyArray<VersusFaq>;
  /** Where we fit, stated once and kept short. */
  readonly ourFit: string;
}

export const VERSUS: ReadonlyArray<Versus> = [
  {
    slug: "tango-vs-scribe",
    a: { name: "Tango", url: "https://www.tango.us" },
    b: { name: "Scribe", url: "https://scribehow.com" },
    metaTitle: "Tango vs Scribe: which to pick",
    metaDescription:
      "Tango and Scribe both turn a click-through into a guide. The difference is what happens next: in-app walkthroughs or documentation at volume.",
    verdict:
      "Pick Scribe if the job is producing a large number of written procedures that people read. Pick Tango if the job is walking people through software inside that software while they use it. Both capture a click-through and produce a step-by-step guide, so a feature-by-feature comparison makes them look nearly identical and hides the decision that actually matters.",
    sameness:
      "Both install a browser extension, record you performing a task, and turn that recording into a numbered guide with screenshots and auto-written step text. Both let you edit the result, redact sensitive areas of a screenshot, and share by link or embed. Both are priced per seat, which is why both get expensive as headcount grows. If you only need to hand someone a written set of steps, they are close enough that the choice barely matters.",
    difference:
      "Scribe is a documentation tool: the artefact is the guide, and the product invests in producing many of them quickly, organising them, and reporting on them. Tango is a digital adoption tool: the guide is the raw material for an overlay that walks a user through the live application step by step, while they work. That overlay is the reason Tango exists and the reason it costs more. If nobody will ever follow a walkthrough inside your software, you are paying for the part of Tango that makes it Tango.",
    rows: [
      {
        dimension: "Primary job",
        a: "Guide people through live software as they use it",
        b: "Produce and organise written procedures at volume",
      },
      {
        dimension: "In-app guided walkthroughs",
        a: "Yes, this is the core product",
        b: "No",
      },
      {
        dimension: "Capture method",
        a: "Browser extension, click-by-click with screenshots",
        b: "Browser and desktop capture, click-by-click with screenshots",
      },
      {
        dimension: "Desktop applications outside the browser",
        a: "Limited",
        b: "Yes, desktop capture is a distinguishing feature",
      },
      {
        dimension: "Typical buyer",
        a: "IT and Ops rolling out CRM, ERP, or HRIS software",
        b: "Teams documenting a large number of internal processes",
      },
      {
        dimension: "Cost at a team of 30",
        a: "About $450 a month",
        b: "About $390 a month",
      },
      {
        dimension: "Pricing model",
        a: "Per seat",
        b: "Per seat, with governance and translation on Enterprise",
      },
    ],
    pickA: [
      "You are rolling out or migrating software and need people guided through it live, not handed a document",
      "Your users abandon tasks midway and need help at the moment of confusion",
      "The processes live inside a CRM, ERP, or HRIS that people use daily",
      "You have a budget line for digital adoption rather than for documentation",
    ],
    pickB: [
      "You need to produce a lot of procedures quickly and keep them organised",
      "Some processes happen in a desktop application, not a browser tab",
      "You want the finished artefact to be a document people can read, print, or paste into a wiki",
      "You need a wide integration surface to push guides into the tools people already use",
    ],
    together:
      "They are not mutually exclusive and some organisations run both, using Scribe as the documentation library and Tango for the handful of high-friction workflows that justify an overlay. At roughly $840 a month for 30 people, that combination is worth pricing carefully against what it replaces.",
    faqs: [
      {
        q: "Is Tango or Scribe cheaper?",
        a: "Scribe, at a given headcount. Modelled on published pricing at a team of 30 in August 2026, Scribe lands around $390 a month and Tango around $450. Both are per seat, so both scale with hiring, and both are worth re-checking directly because published tiers move.",
      },
      {
        q: "Can Scribe do in-app walkthroughs like Tango?",
        a: "No. Scribe produces guides that people read, and it does that at scale. Tango's overlay, which walks a user through the real application while they work, has no equivalent in Scribe. This is the single clearest difference between the two products and the thing to decide on.",
      },
      {
        q: "Do either of them build an SOP from an existing video or a meeting recording?",
        a: "Neither is designed for that. Both work by capturing you performing the task live in the browser, not by ingesting a file you already have. If your raw material is an existing recording or a meeting transcript rather than a session you can re-perform, that is a different category of tool.",
      },
      {
        q: "Which is better for documenting desktop software?",
        a: "Scribe. Its desktop capture is a distinguishing feature, whereas Tango is oriented around the browser. If a meaningful share of your processes happen outside a browser tab, that narrows the choice on its own.",
      },
    ],
    ourFit:
      "We make Sendabrief, which belongs in this conversation only on one axis: it starts from a recording, a document, or a spoken description rather than requiring you to re-perform the task live, and it is $49 a month flat rather than per seat. It does not do in-app walkthroughs like Tango, and it cannot capture a desktop application like Scribe. If either of those is what you came for, buy the tool that does it.",
  },
  {
    slug: "scribe-vs-trainual",
    a: { name: "Scribe", url: "https://scribehow.com" },
    b: { name: "Trainual", url: "https://trainual.com" },
    metaTitle: "Scribe vs Trainual: which to pick",
    metaDescription:
      "Scribe and Trainual are usually compared as rivals but solve different problems: capturing a procedure versus training people on it and proving completion.",
    verdict:
      "These are not really competitors. Scribe captures how a task is done and turns it into a guide. Trainual takes content you already have and turns it into training: assigned reading, role-based paths, quizzes, and a record of who completed what. If you need documents, buy Scribe. If you need to onboard people and evidence that they were trained, buy Trainual. A surprising number of teams need both, and comparing them as either/or is why the choice feels confusing.",
    sameness:
      "Both hold procedural content that a team refers to, both organise it into something browsable, and both are sold to operations and people teams at growing companies. Both are priced per seat. From a distance they look like the same category, which is why the comparison gets searched at all.",
    difference:
      "Scribe's centre of gravity is capture: getting an accurate procedure out of someone's head and onto a page fast, with screenshots, at volume. It is weak on what happens to a human afterwards. Trainual's centre of gravity is accountability: assignment, completion tracking, testing, and an audit trail that a new hire was actually trained. It is weak on producing the content in the first place, and largely expects you to write or import it.",
    rows: [
      {
        dimension: "Primary job",
        a: "Capture a task and produce a written guide quickly",
        b: "Train people on content and prove they completed it",
      },
      {
        dimension: "Automatic capture with screenshots",
        a: "Yes, browser and desktop",
        b: "No, authoring and importing",
      },
      {
        dimension: "Assign training and track completion",
        a: "No",
        b: "Yes, this is the core product",
      },
      {
        dimension: "Quizzes and testing",
        a: "No",
        b: "Yes",
      },
      {
        dimension: "Company handbook and policies",
        a: "Not its purpose",
        b: "Yes, org-wide handbook with role-based paths",
      },
      {
        dimension: "Cost at a team of 30",
        a: "About $390 a month, from published pricing",
        // Trainual publishes no prices: every tier on its pricing page routes to
        // a demo request. Quoting a figure as if it were published would be
        // wrong, so the uncertainty is stated rather than rounded away.
        b: "Not published. Every tier routes to a demo, and third-party aggregators estimate roughly $310 to $420 at this size",
      },
      {
        dimension: "Pricing model",
        a: "Per seat, published on their site",
        b: "Per seat, annual and quote-based, with an Operations suite sold alongside",
      },
    ],
    pickA: [
      "The bottleneck is getting processes written down at all",
      "Nobody has time to author documentation from a blank page",
      "You need screenshots of every step, including in desktop software",
      "The audience is existing staff who need a reference, not new hires who need a curriculum",
    ],
    pickB: [
      "You are onboarding people regularly and it currently depends on someone's memory",
      "You need to prove training happened, for a client, an auditor, or an insurer",
      "You want a single handbook covering policy as well as procedure",
      "Role-based assignment matters: different people need different reading",
    ],
    together:
      "This is the honest answer more often than either vendor will tell you. Scribe produces the content, Trainual makes people read it and records that they did. Running both at 30 people is comfortably into four figures a quarter, which is worth pricing against a single tool that covers enough of each job for your situation.",
    faqs: [
      {
        q: "Is Trainual a replacement for Scribe?",
        a: "Not for the capture problem. Trainual expects content to exist, whether authored in it or imported; it does not record you performing a task and write the steps for you. If your procedures are currently undocumented, Trainual gives you somewhere to put them but not a fast way to produce them.",
      },
      {
        q: "Is Scribe a replacement for Trainual?",
        a: "Not for the training problem. Scribe produces excellent guides, but it will not assign reading to a new starter, test them, or give you a record that they completed it. If you need evidence that someone was trained, that is Trainual's job.",
      },
      {
        q: "Which is better for onboarding new hires?",
        a: "Trainual, if onboarding means a structured path with assignments and completion tracking. Scribe, if onboarding mostly means new starters having accurate written procedures to follow. Most teams discover they mean both, and the sequencing question is which gap hurts more right now.",
      },
      {
        q: "Do I need both?",
        a: "Only if you have both problems acutely. A five-person team almost certainly does not: the training layer solves a coordination problem that small teams solve by talking. Somewhere around 20 to 30 people, assignment and completion tracking start earning their cost.",
      },
    ],
    ourFit:
      "We make Sendabrief, and on this particular comparison it sits on Scribe's side of the line rather than Trainual's: it produces the procedure, from a recording, a document, or a spoken description, and it does not assign training, run quizzes, or track completion. If what you actually need is proof that someone was trained, Trainual is the right purchase and we are not a substitute for it.",
  },
];

export function getVersus(slug: string): Versus | undefined {
  return VERSUS.find((v) => v.slug === slug);
}
