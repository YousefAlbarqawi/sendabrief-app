import { COMPARISONS } from "./comparison-data";

/**
 * Curation data for `/best-ai-sop-generators`.
 *
 * This page exists because that URL was the single largest entry point on the
 * site, 63 visitors in 30 days almost entirely from Google, and it had been
 * retired into a 308 to the homepage. Someone searching for a comparison of SOP
 * generators was landing on a product homepage, which answers a different
 * question and is the likeliest cause of the 1.32 pageviews per visitor.
 *
 * Pricing is not restated here. It is read from `comparison-data.ts`, which is
 * the same source the `/compare/*` pages use and was verified against each
 * vendor's live pricing page. Two copies of a price is one copy that goes stale
 * and contradicts the other page on the same site.
 *
 * On ranking ourselves: we do, and we say so at the top of the page. The SERP
 * for this query is almost entirely vendor listicles quietly placing themselves
 * first, so the only way to be worth reading is to state plainly which tool to
 * buy when it is not ours. Every `limitation` below is a real reason to choose
 * someone else, not a softened one.
 */

export interface GeneratorEntry {
  readonly name: string;
  /** The one-line category this tool genuinely owns. */
  readonly bestFor: string;
  /** What it is, in plain terms. */
  readonly what: string;
  /** A real reason to pick something else. Never soften this. */
  readonly limitation: string;
  /** Monthly cost modelled at 30 people. */
  readonly costAt30: string;
  /** Which inputs it can build a procedure from. */
  readonly inputs: string;
  /** Slug of the full head-to-head, when one exists. */
  readonly compareSlug: string | null;
  readonly url: string;
}

function costFor(name: string): string {
  const match = COMPARISONS.find((c) => c.name === name);
  return match?.costAt30.them ?? "see their pricing page";
}

function slugFor(name: string): string | null {
  return COMPARISONS.find((c) => c.name === name)?.slug ?? null;
}

export const GENERATORS: ReadonlyArray<GeneratorEntry> = [
  {
    name: "Sendabrief",
    bestFor: "Teams of 15 to 80 who want flat pricing and five ways in",
    what: "Records a screen walkthrough, or takes a spoken description, an uploaded document, or a meeting transcript, and returns a structured procedure with numbered steps, roles, and decision branches that you can edit before saving.",
    limitation:
      "Browser only, so it cannot capture a desktop application. There are no in-app guided walkthroughs, no quizzes or course tracking, and no SSO. If you need any of those, one of the tools below is the better buy.",
    costAt30: "$49/mo flat, unlimited members",
    inputs:
      "Screen walkthrough, spoken or typed description, uploaded document, meeting transcript or recording, or by hand",
    compareSlug: null,
    url: "https://sendabrief.com",
  },
  {
    name: "Scribe",
    bestFor: "High volume step-by-step capture with screenshots",
    what: "A browser and desktop capture tool that turns a recorded click-through into an annotated, screenshot-heavy guide, with a large integration surface and process analytics.",
    limitation:
      "Priced per seat, so the bill scales with headcount rather than usage, and governance, roles, and translation sit on the Enterprise tier. At 30 people it is roughly eight times the cost of a flat plan.",
    costAt30: costFor("Scribe"),
    inputs: "Screen and desktop capture",
    compareSlug: slugFor("Scribe"),
    url: "https://scribehow.com",
  },
  {
    name: "Tango",
    bestFor: "Guided walkthroughs layered on top of your live software",
    what: "Sells digital adoption as much as documentation: it produces guides and can then walk a user through the real application step by step, aimed at IT and Ops teams rolling out software.",
    limitation:
      "The most expensive option at team size, and the walkthrough layer is the product. If you only need a written procedure people can read, you are paying for an adoption platform you will not use.",
    costAt30: costFor("Tango"),
    inputs: "Screen capture, with in-app guidance on top",
    compareSlug: slugFor("Tango"),
    url: "https://tango.us",
  },
  {
    name: "Whale",
    bestFor: "Documentation plus a real training layer in one tool",
    what: "Pairs SOPs with role-based training: assign reading, track completion, and test with quizzes. It builds procedures from more than one kind of source, including video and imported documents.",
    limitation:
      "You pay for the training layer whether or not you use it. If nobody is going to assign courses or run quizzes, that budget is buying capability you do not need.",
    costAt30: costFor("Whale"),
    inputs: "Video to guide, imported documents, and manual authoring",
    compareSlug: slugFor("Whale"),
    url: "https://usewhale.io",
  },
  {
    name: "Trainual",
    bestFor: "Onboarding and training across a whole company",
    what: "A training and knowledge platform first: an org-wide handbook, role-based assignments, completion tracking, and an operations suite around it.",
    limitation:
      "It is a learning management system that also stores procedures, not a generator. If the job is capturing one process quickly, this is a heavier and more expensive way to do it.",
    costAt30: costFor("Trainual"),
    inputs: "Manual authoring with AI assistance, imported documents",
    compareSlug: slugFor("Trainual"),
    url: "https://trainual.com",
  },
  {
    name: "SweetProcess",
    bestFor: "Owner-operated small businesses documenting policies",
    what: "Keeps processes, procedures, and policies in one place with a simple approval flow, aimed largely at owner-managed businesses standardising how work gets done.",
    limitation:
      "Priced per user, and it expects you to write the procedure. There is far less help getting from a recording or a meeting to a first draft.",
    costAt30: costFor("SweetProcess"),
    inputs: "Manual authoring, imported documents",
    compareSlug: slugFor("SweetProcess"),
    url: "https://sweetprocess.com",
  },
];

/** Decision guide. Deliberately sends people elsewhere where that is right. */
export const PICK_GUIDE: ReadonlyArray<{
  readonly need: string;
  readonly answer: string;
}> = [
  {
    need: "I want the cheapest option for a team that keeps growing",
    answer:
      "A flat plan. Per-seat pricing is what makes the others expensive at 30 people, and it gets worse as you hire.",
  },
  {
    need: "I need to capture a desktop application, not a browser tab",
    answer:
      "Scribe. Its desktop capture is the reason to buy it and Sendabrief cannot do this at all.",
  },
  {
    need: "I need to walk people through our software inside the software",
    answer:
      "Tango. That in-app guidance layer is a genuinely different product from a written procedure.",
  },
  {
    need: "I need to assign training and prove people completed it",
    answer:
      "Whale or Trainual. Reading lists, quizzes, and completion tracking are their core, not an add-on.",
  },
  {
    need: "I have a recording or a meeting and no written procedure yet",
    answer:
      "Sendabrief or Whale. Both build a draft from a video rather than expecting you to start from a blank page.",
  },
  {
    need: "I need SSO, SCIM, or a long list of enterprise integrations",
    answer:
      "Scribe or Trainual on their enterprise tiers. Sendabrief does not offer SSO.",
  },
];

export const FAQS: ReadonlyArray<{ readonly q: string; readonly a: string }> = [
  {
    // Search Console shows real impressions split across two vocabularies for
    // the same category: "sop software" (211), "best sop management software"
    // (187), "sop creation software" (77) alongside "sop builder" (154),
    // "sop creator" (102), "sop maker" (85). Answering the terminology question
    // once serves the reader who searched either way.
    q: "Is this SOP software, an SOP generator, or an SOP builder?",
    a: "All three names describe this category, and the tools on this page are sold under each of them. In practice the distinction that matters is not the name but whether the tool writes the first draft for you. SOP software and SOP management software usually emphasise storing, approving, and assigning procedures. An SOP generator, builder, creator, or maker emphasises producing the document in the first place, from a recording, a document, or a description. Most of the six here do both, and the table above is ordered by what each is genuinely best at rather than by what it calls itself.",
  },
  {
    q: "What is the best SOP management software for a small team?",
    a: "For 15 to 80 people the deciding factor is almost always per-seat pricing rather than features, because every tool here covers the basics of writing and storing a procedure. At 30 people the same shortlist ranges from $49 a month flat to about $450. Pick on the one capability you actually need: desktop capture, in-app walkthroughs, training and completion tracking, or getting from a recording to a draft. The decision guide above maps each of those to a specific tool.",
  },
  {
    q: "What is an AI SOP generator?",
    a: "A tool that turns something you already have, usually a screen recording, a document, or a spoken description, into a structured standard operating procedure with numbered steps and named roles. The point is to skip the blank page, not to publish whatever the model writes: every tool here expects you to edit the draft before it becomes the official version.",
  },
  {
    q: "Which AI SOP generator is cheapest for a team of 30?",
    a: "Sendabrief at $49 a month flat with unlimited members. SweetProcess is about $199, Whale starts at $249, Trainual is about $310 or more, Scribe about $390, and Tango about $450. The gap is per-seat pricing rather than features: everyone except Sendabrief charges by headcount.",
  },
  {
    q: "Can an AI SOP generator build a procedure from a video?",
    a: "Yes. Sendabrief records a screen walkthrough in the browser and attaches narration to the right steps, and it also accepts a meeting recording or transcript. Whale has a video to guide feature. Scribe and Tango capture a live click-through rather than an existing video file.",
  },
  {
    q: "Do I still need to review what the AI writes?",
    a: "Always. A generated draft gets the sequence and the wording roughly right, but it does not know your approval thresholds, which step is legally required, or what people must never do. Those are exactly the parts that make a procedure worth following, and they have to be added by someone who knows the process.",
  },
  {
    q: "Is there a free AI SOP generator?",
    a: "Sendabrief's generator is free to use with no account: you get the full result and can edit it, and only saving it needs a signup. Most of the other tools here run a time-limited trial instead.",
  },
];
