/**
 * Industry landing pages, at /industries and /industries/[slug].
 *
 * `/industries` and `/industries/[slug]` were retired in `ba176e4` and, unlike
 * `/solutions` and `/templates`, never rebuilt: the route stayed 301'd to home.
 * This is the rebuild, held to the same bar as everything else in this
 * rebuild: no invented feature, no fabricated industry-specific capability.
 *
 * Each entry is grounded two ways rather than being a generic "SOPs for X"
 * page with nothing behind it:
 *  - `templates` links to real, complete templates in `templates-data.ts`.
 *    Every slug here is checked against that file in
 *    `marketing-content.test.ts`, so this file cannot drift into linking a
 *    template that does not exist.
 *  - `recommendedMethod` names one of the five real creation methods in
 *    `solutions-data.ts`, chosen honestly for how that industry's process
 *    knowledge actually shows up (a walkthrough on a screen, a description
 *    given out loud, an old document, a call), not picked for variety.
 *
 * `notIdealIf` exists for the same reason `limits` exists on a solution page:
 * a visitor who discovers a mismatch after signing up churns and asks for a
 * refund. Someone who reads it here either self-selects out or trusts the
 * rest of the page more for having said it.
 */

export interface Industry {
  readonly slug: string;
  /** Short label for nav, cards, and cross-links. */
  readonly name: string;
  /** H1. Named the way the industry would describe itself, not a keyword string. */
  readonly h1: string;
  /**
   * Optional line under the h1.
   *
   * Exists because a slogan h1 scores zero on the language test in
   * `scripts/page-diagnose.mjs`: it is memorable and contains none of the words
   * anyone types. Where that was costing a page, the slogan moves down here and
   * the h1 names the subject. Only set where the trade was actually measured.
   */
  readonly subhead?: string;
  readonly metaTitle: string;
  readonly metaDescription: string;
  /** Opening paragraph: why undocumented process specifically costs this industry. */
  readonly intro: string;
  /** Concrete, industry-specific ways undocumented process actually shows up. */
  readonly painPoints: ReadonlyArray<string>;
  /** Recognisable process names for this industry, in the language it uses. */
  readonly commonProcesses: ReadonlyArray<string>;
  readonly recommendedMethod: {
    readonly slug: string;
    readonly label: string;
    readonly why: string;
  };
  /** Slugs into `templates-data.ts`. Checked for existence in tests. */
  readonly templates: ReadonlyArray<string>;
  /** Honest limits, so a mismatch is found here rather than after signup. */
  readonly notIdealIf: ReadonlyArray<string>;
  readonly faqs: ReadonlyArray<{ readonly q: string; readonly a: string }>;
}

export const INDUSTRIES: ReadonlyArray<Industry> = [
  // Search Console (Pages.csv, 2026-08-13): this exact slug existed before the
  // ba176e4 retirement and had indexed impressions (1 impression, position 4)
  // under /industries/hospitality-and-restaurants. Real prior demand, not a
  // guess.
  {
    slug: "hospitality-and-restaurants",
    name: "Hospitality and restaurants",
    // h1 rewritten 2026-08-22, slogan demoted to `subhead`. The page scored 25%
    // on the language test with one meaningful query, "hospitality sop
    // management platform" (7 impressions, position 78.4, Search Console 90
    // days to 2026-08-20), and an h1 that shared not one word with it. The
    // slogan is still the better line to read; it is just not the line to lead
    // with when the h1 is half of what Google matches against. metaTitle is
    // left alone: it already carries both industry words.
    h1: "SOP management for hospitality and restaurant teams",
    subhead: "The shift changes. The process should not have to be reinvented.",
    metaTitle: "SOPs for hospitality and restaurants",
    metaDescription:
      "Free opening and closing, food safety, and new starter training templates for restaurants and cafes, built for how hospitality teams actually work.",
    intro:
      "Hospitality runs on people who are rarely at a desk and almost never have time to write anything down between covers. The process that keeps a kitchen running is usually correct, in the sense that it works, and undocumented, in the sense that it lives entirely in whoever has worked the longest shift. That is fine until they are off sick on a Saturday.",
    painPoints: [
      "The manager on duty is the only person who remembers the actual opening checklist, not the laminated one from two managers ago",
      "A new hire's first week is spent shadowing rather than following anything written down, so quality depends on who trained them",
      "Food safety and temperature logs exist because they are required, not because anyone reads them, which is its own problem at inspection time",
      "The float count at open and close depends on whoever is on shift remembering to do it properly",
    ],
    commonProcesses: [
      "Opening and closing checklists, including cash float",
      "Food safety and temperature checks",
      "New starter training for front of house and kitchen",
    ],
    recommendedMethod: {
      slug: "describe-a-process-to-sop",
      label: "Describe it, typed or spoken",
      why: "Most hospitality knowledge is spoken, not typed: a manager explaining the closing routine, a chef talking through prep. Recording it out loud on a phone and turning that into a written procedure fits how the knowledge actually exists, better than asking someone to sit down and write it from scratch.",
    },
    templates: [
      "restaurant-opening-and-closing",
      "employee-onboarding-first-week",
    ],
    notIdealIf: [
      "You need a food safety management system that produces the specific records a regulator in your jurisdiction requires. This gets you a written procedure to build that from, not certified compliance software.",
      "Your team has no reliable access to a phone or laptop during a shift. The description and screen recording methods both need a device in hand at some point.",
    ],
    faqs: [
      {
        q: "Can this replace our food safety compliance system?",
        a: "No. It documents the procedure, temperature checks, allergen handling, cleaning schedules, but it is not a certified food safety management system and does not generate the specific regulatory records some jurisdictions require. Use the free restaurant opening and closing template as a starting structure, then have it reviewed against what your local regulator actually requires.",
      },
      {
        q: "How do we document something a chef or manager has never written down?",
        a: "Have them describe it out loud, in the order they actually do it, on their phone or in the browser. That gets structured into numbered steps with roles and a trigger, which is usually far faster than asking a busy manager to write it from a blank page.",
      },
      {
        q: "What about high staff turnover? Is this worth maintaining?",
        a: "High turnover is the exact case documentation earns its keep, since the same onboarding questions get answered by a document instead of by whoever is least busy that shift. The scheduled review cycle exists so a procedure gets checked periodically rather than quietly going stale as staff and suppliers change.",
      },
    ],
  },

  // Search Console (Pages.csv, 2026-08-13): same as above, this slug existed
  // before ba176e4 and had indexed impressions (1 impression, position 4)
  // under /industries/marketing-agencies.
  {
    slug: "marketing-agencies",
    name: "Marketing and creative agencies",
    h1: "The process that only lives in one account manager's head",
    metaTitle: "SOPs for marketing agencies",
    metaDescription:
      "Process documentation for agencies: client onboarding, campaign setup across ad platforms, reporting, and offboarding, captured from a screen walkthrough.",
    intro:
      "An agency's actual process, how a campaign gets set up in each ad platform, how a client gets onboarded, how a report gets assembled, usually exists as tribal knowledge held by whoever has been there longest. It gets taught by sitting someone next to them, which does not scale past a handful of people and does not survive that person leaving.",
    painPoints: [
      "Every account manager runs client onboarding slightly differently, so quality and cost depend on who is assigned",
      "Platform-specific setup steps (ad accounts, tracking, billing) live in someone's memory and get re-figured-out each time",
      "A client offboarding without a real access-removal checklist leaves a former client's team, or a former employee, with live access",
      "New hires take weeks to become useful because there is no written version of \"how we actually do this here\"",
    ],
    commonProcesses: [
      "New client onboarding, from signed contract to first deliverable",
      "Campaign and ad account setup per platform",
      "Client reporting and review cadence",
      "Client and employee offboarding and access removal",
      "Proposal and contract approval for non-standard terms",
    ],
    recommendedMethod: {
      slug: "screen-recording-to-sop",
      label: "Screen recording to SOP",
      why: "Agency process is overwhelmingly software walkthroughs: setting up a campaign in an ad platform, configuring tracking, building a report template. Clicking through it once with the browser extension captures the exact screens and settings, which a typed description of \"go into the ads manager and set it up\" cannot.",
    },
    templates: [
      "new-client-onboarding",
      "employee-offboarding-access-removal",
    ],
    notIdealIf: [
      "Your process changes on every single account with no repeatable core. Documentation earns its keep on the parts that recur, not on genuinely bespoke one-off work.",
      "You need client-facing, white-labelled documentation as the primary output rather than internal process. That is supported (client portal, white-label export), but the point of this page is the internal process work that makes delivery consistent in the first place.",
    ],
    faqs: [
      {
        q: "We run client work differently for every account. Is this still useful?",
        a: "Document the parts that actually repeat: onboarding, platform setup, reporting cadence, offboarding. Genuinely bespoke creative work does not need a procedure. Most agencies find more of their process repeats than they expected once someone looks for it.",
      },
      {
        q: "Can we use this to hand off client work to a new account manager?",
        a: "Yes. Record the outgoing person walking through their accounts on screen, or have them describe the non-obvious parts out loud, and turn that into documentation the incoming person actually reads instead of a rushed handover call. The free offboarding and access-removal template covers what has to happen to accounts and access at the same time.",
      },
      {
        q: "Does this replace our project management tool?",
        a: "No. It documents the repeatable procedure, not individual project tasks or timelines. The two work together: the procedure defines how a type of work gets done, the project tool tracks a specific instance of doing it.",
      },
    ],
  },

  // Search Console (Queries.csv, 2026-08-13): the strongest query evidence of
  // any industry page. Work instructions (12 impressions), standard work
  // instructions (4), corrective and preventive action template (4),
  // assembly work instructions (3), manufacturing work instructions template
  // (2), plus single-impression hits on capa sop template, rework
  // instructions template, and iso work instruction template. Every
  // `commonProcesses` line and every linked template below answers one of
  // those exact queries; nothing here is ICP extrapolation. (First article
  // inspection, line changeover, calibration, preventive maintenance, and
  // SCAR templates were cut 2026-08-13 for having no query backing of their
  // own; this page no longer references them.)
  {
    slug: "manufacturing",
    name: "Manufacturing and production",
    h1: "Work instructions and standard work instructions that match the line",
    metaTitle: "Work instructions for manufacturing",
    metaDescription:
      "Free work instructions, standard work instructions, assembly work instructions, and CAPA (corrective and preventive action) templates for manufacturing.",
    intro:
      "Manufacturing is one of the few industries where undocumented process is already a formal, named risk, an ISO 9001 auditor's first question is whether the document hierarchy actually exists. The gap is usually not that nothing is written down; it is that the work instruction does not match what happens at the station, because updating a document is slower than updating a habit.",
    painPoints: [
      "The work instruction at the station is an old revision, because nobody removed it when the process changed",
      "Standard work instructions exist for the common jobs but nothing covers a nonconforming find or a rework decision",
      "A corrective and preventive action (CAPA) gets closed without anyone verifying it actually fixed the root cause, so the same defect recurs and the same rework instructions get followed again",
      "Auditors ask for a master list of controlled documents and it does not match what is physically on the floor",
    ],
    commonProcesses: [
      "Assembly work instructions and station-level work instructions, with tolerances and in-process checks",
      "Standard work instructions for repeatable production tasks",
      "Nonconformance, scrap and rework disposition, and corrective and preventive action (CAPA)",
      "ISO 9001 work instruction and document control procedure",
    ],
    recommendedMethod: {
      slug: "write-an-sop-manually",
      label: "Write it yourself",
      why: "Work instructions carry exact values, torque settings, tolerances, temperatures, where paraphrasing is the wrong instinct. Manual writing with no AI in the loop keeps the wording exactly what the engineer intended, while still getting the same review, approval, and version history as anything else.",
    },
    templates: [
      "assembly-work-instruction",
      "corrective-action-capa",
      "scrap-and-rework-disposition",
      "iso-9001-document-control",
    ],
    notIdealIf: [
      "You need the document numbering and clause-mapping of a specific certification scheme built in. These templates are a starting structure; mapping them onto your certifier's exact clause references is still your team's work.",
      "Your work instructions are safety-critical and need a formal engineering sign-off workflow beyond a review and approval gate. Use this to draft and version the document; keep your existing engineering sign-off process on top of it.",
    ],
    faqs: [
      {
        q: "What is the difference between a work instruction and a standard work instruction?",
        a: "In practice they mean the same thing: a document that tells one person how to perform one task correctly at their station, with the exact values, torque, tolerance, or setting. Some plants use \"standard\" to mark the approved current revision specifically. Either way it sits below an SOP, which spans roles, not one task.",
      },
      {
        q: "Do you have a manufacturing work instructions template?",
        a: "Yes, the free assembly work instruction template covers bill of materials, tolerances, in-process checks, and a branch for out-of-spec output, with photographs recommended at each step since an image outperforms a paragraph at station level.",
      },
      {
        q: "What counts as CAPA, corrective and preventive action?",
        a: "Corrective action fixes the cause of a nonconformance that already happened; preventive action addresses a risk before it produces one. The free CAPA template covers containment, root cause, an effectiveness check after implementation, and a branch for a recurrence. The scrap and rework disposition template covers the immediate decision, rework, use-as-is concession, or scrap, that CAPA often follows.",
      },
      {
        q: "Does this replace our quality management system?",
        a: "No. It is where the documents themselves get written, versioned, and kept current, work instructions, corrective actions, the document control procedure. It does not replace a certified QMS platform if you already run one; for many smaller manufacturers it is what stands in for one.",
      },
      {
        q: "Can it help with ISO 9001 document control and work instructions specifically?",
        a: "Yes, that is one of the free templates: approval before issue, obsolete-revision withdrawal, a master list with review dates. It gives you the structure an auditor expects; mapping it onto your specific certified scope is still work your quality manager needs to do.",
      },
      {
        q: "How do we keep work instructions matching what actually happens at the station?",
        a: "Review on change, not on a calendar: any drawing revision, tooling change, or nonconformance traced to a task should trigger an update to the instruction at that step, which is exactly the review cadence written into the free templates for this.",
      },
    ],
  },

  // Search Console (Queries.csv, 2026-08-13): thin, not a vertical-specific
  // signal. Two single-impression finance-process queries (expense claim
  // approval process, invoice approval template) that could belong to any
  // industry, not searches naming this vertical. Treat as weak supporting
  // evidence, not the basis for this entry; template coverage carries it.
  // (Year-end close, DSAR, contract signature, and whistleblower templates
  // were cut 2026-08-13 for having no query backing of their own; this page
  // no longer references them.)
  {
    slug: "professional-services",
    name: "Professional and financial services",
    h1: "The policy PDF nobody has opened since it was written",
    metaTitle: "SOPs for professional and financial services",
    metaDescription:
      "Process documentation for accounting and financial services firms: month-end close, invoice approval, expense claims, and internal audit.",
    intro:
      "Professional and financial services firms usually have more written policy than most industries, and less of it is actually followed, because it exists as a PDF from a compliance project two years ago rather than a live procedure anyone checks against. The audit or the funding round is when that gap becomes visible all at once.",
    painPoints: [
      "Month-end close runs on one controller's memory of the sequence, not a written procedure anyone else could follow",
      "An invoice or expense claim gets approved inconsistently depending on who happens to review it, because the approval process was never written down",
      "A policy document exists to satisfy a past compliance requirement and nobody has checked it matches current practice",
      "An internal audit finding sits with no clear owner or deadline until someone escalates it manually",
    ],
    commonProcesses: [
      "Month-end financial close",
      "Invoice approval and expense claim approval process",
      "Internal audit and document control",
    ],
    recommendedMethod: {
      slug: "document-to-sop",
      label: "Document to SOP",
      why: "Professional services firms usually already have something in writing, a policy PDF, a compliance manual, an old procedure document, that half-covers the process. Uploading it and extracting the actual procedure is faster than starting from nothing, and it surfaces exactly where the existing document stops being a real procedure.",
    },
    templates: [
      "month-end-close",
      "invoice-approval-and-payment",
      "expense-claim-approval",
      "internal-audit-procedure",
    ],
    notIdealIf: [
      "You need the documentation to constitute legal or regulatory advice. These are starting templates, explicitly not legal advice, and need review by whoever is accountable for your compliance in your jurisdiction.",
      "Your firm requires a specific certified GRC or compliance platform with built-in regulatory workflows. This produces the underlying procedure documents; it is not a replacement for that category of software if you already depend on one.",
    ],
    faqs: [
      {
        q: "Do you have an invoice approval template?",
        a: "Yes, free: approval thresholds, a three-way match check against the purchase order, and a branch for a supplier bank detail change, the most common invoice fraud route. The expense claim approval template covers the same problem for staff expenses, including a missing-receipt path.",
      },
      {
        q: "Can we turn our existing policy documents into real procedures instead of starting over?",
        a: "Yes, that is the document upload method specifically: it parses an existing PDF or Word document and extracts the procedure inside it, so a compliance manual that half-covers the process becomes the starting draft instead of being ignored.",
      },
      {
        q: "How does this help with audit or funding due diligence?",
        a: "Diligence and audits are asking whether the control you describe actually operates, not just whether a document exists. A governed library with version history, review dates, and an approval trail is closer to what that question is actually testing than a folder of static PDFs.",
      },
    ],
  },
];

export function getIndustry(slug: string): Industry | undefined {
  return INDUSTRIES.find((i) => i.slug === slug);
}
