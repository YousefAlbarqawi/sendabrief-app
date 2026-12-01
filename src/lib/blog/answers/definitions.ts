import type { Post } from "../types";

/**
 * Definitional answer pages, from the validated "what is / meaning" cluster
 * (123 both-engine queries) plus the operations manual cluster (28 both-engine,
 * previously uncovered).
 *
 * Noise excluded on purpose: "sop meaning tagalog", "sop meaning military",
 * "operations manual part a" (aviation), "operations manual inz" and "british
 * skydiving" (specific institutions). All real queries, none our audience.
 *
 * These pages exist to be quoted. A definitional query wants the definition in
 * the first sentence, so each one leads with it and earns the rest of the page
 * by being more useful than the dictionary answer.
 */

const D = "2026-08-07";

export const whatIsAnSop: Post = {
  slug: "what-is-an-sop",
  kind: "answer",
  title: "What is an SOP, and why do they matter?",
  excerpt:
    "A standard operating procedure documents how a recurring task gets done: what starts it, who does what, in what order, and what to do when the answer changes the path.",
  // Search Console, 72 days to 2026-08-06. This page is indexed but averages
  // position 77 against by far the largest query cluster on the site:
  //
  //   sop meaning (372 impressions, pos 60.3), what is sop (251, 74.2),
  //   what does sop mean (117, 67.1), standard operating procedure definition
  //   (86, 79.3), what does sop stand for (80, 66.5), what is an sop (78, 77.1),
  //   sop definition (77, 61.7), what are sops (77, 86.7), define sop (69, 60.8)
  //
  // Roughly 1,300 impressions and zero clicks. The page answered the question
  // well but never used the words "meaning" or "definition", and never the
  // plural "SOPs", so it matched the intent without matching the language.
  //
  // Deliberately not chased: "sop full form" (97) and, in large part, "sop
  // stands for". Those skew heavily to the Statement of Purpose and
  // abbreviation-lookup intent, which this product cannot help. The
  // disambiguation note further down serves anyone who lands here by mistake
  // rather than trying to rank for them.
  // "in business" is the qualifier that matters, added 2026-08-08 from Bing
  // Webmaster Tools keyword data, which unlike Search Console reports actual
  // volume: "sop meaning in business" runs at 3.9K a month. It is the highest
  // volume phrase either engine has shown us that carries no ambiguity.
  //
  // That ambiguity is the whole reason to qualify it. The same Bing data shows
  // the bare acronym is dominated by things this page cannot serve: "sop"
  // 208.2K, "sop buntut near me" 17.1K (an Indonesian oxtail soup), "sop full
  // form" 13.6K (abbreviation and Statement of Purpose lookups). Ranking for
  // "sop" would be worth very little; ranking for "sop meaning in business" is
  // worth a great deal more per visitor.
  metaTitle: "What is an SOP? Meaning in business",
  metaDescription:
    "SOP means standard operating procedure. The business definition, the four parts every one needs, and why most of them get ignored.",
  datePublished: D,
  readingMinutes: 4,
  topics: ["standard operating procedures", "process documentation", "business operations"],
  body: [
    // Kept to a single quotable sentence and placed first, because this is the
    // block a featured snippet or an AI answer will lift.
    { kind: "p", text: "SOP means standard operating procedure. The definition, in one sentence: a document that sets out how a recurring task gets done, including what starts it, who does each part, the steps in order, and what to do at the points where the answer changes the path." },
    { kind: "p", text: "A useful SOP answers those four questions and nothing more. Anything else in the document, the background, the rationale, the org chart, belongs somewhere a reader is not standing in the middle of the task." },
    { kind: "p", text: "Note the word recurring. A one-off project does not need an SOP; it needs a plan. SOPs, plural, are for the things that happen repeatedly and need to happen the same way each time, whoever is on shift. Most organisations end up with dozens of them, which is why where they live matters as much as how they are written." },

    { kind: "h2", text: "What does SOP mean in business?" },
    { kind: "p", text: "In a business context, an SOP is the written answer to \"how do we do this here\". It is not a rule and not a goal: it is the agreed sequence for a task that recurs, written so that the person doing it for the first time reaches the same outcome as the person who has done it a hundred times." },
    { kind: "p", text: "The business case for having them is narrower than it sounds. An SOP earns its keep in exactly three situations: when the person who knows the process is unavailable, when someone new has to perform it, and when getting it wrong is expensive. If none of those apply to a task, writing a procedure for it is administration rather than operations." },

    { kind: "h2", text: "What does SOP stand for?" },
    { kind: "p", text: "SOP stands for standard operating procedure. Each word is doing work: standard because the point is that it happens the same way every time, operating because it describes work being performed rather than policy being stated, and procedure because it is a sequence rather than a principle." },
    { kind: "p", text: "It is worth knowing the neighbouring terms, because using the wrong one produces a document that fails in a predictable way:" },
    { kind: "ul", items: [
      "A policy states a rule and why it exists. An SOP states the steps that satisfy it.",
      "A work instruction covers one task at one station, in much more detail. An SOP spans roles.",
      "A process is what actually happens. An SOP is the written description of it.",
      "An operations manual is the organised collection of your SOPs plus the context that makes them navigable.",
    ]},
    { kind: "note", text: "In some contexts \"SOP\" means something else entirely. In graduate admissions it is a Statement of Purpose, and in some engineering and construction settings it refers to a specific standard. If a search result seems unrelated, that is usually why." },

    { kind: "h2", text: "Why they matter, concretely" },
    { kind: "p", text: "The generic answer is consistency. The specific answers are more persuasive:" },
    { kind: "ul", items: [
      "When someone leaves, the process does not leave with them. This is the reason most teams finally write them, usually a fortnight too late.",
      "New hires become useful faster, because the answer to \"how do we do this\" is a document rather than an interruption.",
      "Mistakes get cheaper. A documented process can be corrected once, in one place, rather than re-explained to each person who gets it wrong.",
      "Diligence and audits ask for them. An investor is pricing key-person risk; an auditor is testing whether the control you described actually operates.",
      "They make delegation possible. You cannot hand over a task that only exists in your head.",
    ]},

    { kind: "h2", text: "What separates an SOP people follow from one they ignore" },
    { kind: "p", text: "Most SOPs fail for the same three reasons, and none of them are about formatting." },
    { kind: "ol", items: [
      "The steps are too vague to act on. \"Log the request\" is not a step. \"Support Lead creates a ticket in the Zendesk Onboarding view\" is.",
      "The exceptions are missing. Real processes have thresholds and edge cases, and a document that only covers the happy path stops being useful exactly when someone needed help.",
      "It went stale and nobody noticed. An SOP that is quietly wrong is worse than none, because people follow it.",
    ]},
    { kind: "p", text: "The fix for the first two is detail and decision branches. The fix for the third is a review date with a named owner, so going stale becomes a visible event rather than something discovered by someone confidently doing the wrong thing." },

    { kind: "h2", text: "How long should one be?" },
    { kind: "p", text: "As long as the process and no longer. If it runs past roughly fifteen steps, check whether it is actually two procedures joined at a handoff, which it usually is. Splitting them and linking beats one document nobody finishes." },

    { kind: "h2", text: "Writing your first one" },
    { kind: "p", text: "Pick the process that would hurt most if the person who does it were unavailable tomorrow. That is almost never the most complicated one; it is usually something mundane with an external deadline attached." },
    { kind: "p", text: "Then do not start from a blank page. Either work from a finished template for a similar procedure, or click through the process once and let the steps be written from what you actually did. The blank page is the reason most SOP projects stall in week one." },
  ],
  faqs: [
    {
      q: "What does SOP stand for?",
      a: "Standard operating procedure. Standard because it happens the same way every time, operating because it describes work being performed rather than policy being stated, and procedure because it is a sequence rather than a principle.",
    },
    {
      q: "What is an SOP in business?",
      a: "The written answer to \"how do we do this here\": the agreed sequence for a recurring task, written so a first-time performer reaches the same outcome as someone who has done it a hundred times. It earns its keep when the process owner is unavailable, when someone new performs it, or when getting it wrong is expensive.",
    },
    {
      q: "What is the difference between an SOP and a work instruction?",
      a: "A policy states a rule and why it exists. An SOP states the steps that satisfy it, spanning roles. A work instruction covers one task at one station, in much more detail than an SOP.",
    },
  ],
  related: [
    { label: "Free SOP templates", href: "/templates" },
    { label: "SOP format: the 10 parts", href: "/tools/sop-format" },
    { label: "How to write an SOP", href: "/blog/how-to-write-an-sop" },
  ],
};

/**
 * Retargeted 2026-08-22 as the owner of the "operations manual" head term.
 *
 * The cannibalisation decision, made as a unit with
 * /blog/operations-manual-vs-sop: that page owns the comparison intent, where
 * it sits at position 5.8 to 8.5, and this one owns the head term. It is the
 * only one of the two that earns any impression on the bare query at all, 3 at
 * position 70.3, and its subject is the manual itself rather than how it
 * differs from something else. Measured demand: "operations manual" 2,400/mo
 * KD 2 and "operations manuals" 2,400/mo KD 0, one shared bucket rather than
 * two opportunities (PLAYBOOK 4.1), plus "operations manual format" and
 * "operations manual template" at 260/mo KD 0 each (DataForSEO 2026-08-20).
 *
 * The old title said "operations manual" and stopped there, which is why it
 * scored 56% on the language test. The three words it was missing are all in
 * the queries it already draws: the plural in "operating manuals and
 * procedures" (3 impressions, position 33.7, its best-placed query), the word
 * "procedures" in the same one, and "format", which is what people type when
 * they want the structure. Title takes the format phrasing, h1 takes the
 * plural and "procedures", so both forms sit on the page.
 * Search Console, 90 days to 2026-08-20.
 */
export const whatGoesInAnOperationsManual: Post = {
  slug: "what-goes-in-an-operations-manual",
  kind: "answer",
  title: "Operations manuals and procedures: what goes in one",
  excerpt:
    "An operations manual is the organised set of procedures a business runs on, plus the context that makes them navigable. Here is the format, and the mistake that kills most of them.",
  metaTitle: "Operations manual format: what goes in one",
  metaDescription:
    "The format of an operations manual: sections, ownership, and context, in order. Plus the one mistake that stops most of them ever being maintained.",
  datePublished: D,
  readingMinutes: 5,
  topics: ["operations manual", "standard operating procedures", "business operations", "process documentation"],
  body: [
    { kind: "p", text: "An operations manual is the organised collection of the procedures a business runs on, together with the context that makes them findable and trustworthy: how the business is structured, who owns what, and which version is current." },
    { kind: "p", text: "It is not the procedures stapled together. Binding twenty SOPs into one file produces a document nobody opens. What makes it a manual is the organising layer." },

    { kind: "h2", text: "Operations manual format: a structure that works" },
    { kind: "ol", items: [
      "Purpose and scope. What this manual covers, who it is for, and what it deliberately does not cover.",
      "How the business is organised. Functions or departments, and who is accountable for each. Roles, not people's names.",
      "Standards that apply across everything. Naming conventions, approval thresholds, tone with customers, security basics. The rules that would otherwise be repeated in every procedure.",
      "The procedures, grouped by function. Each one a separate document, linked from here rather than pasted in.",
      "Reference material. Systems in use, key contacts, supplier list, glossary of internal terms.",
      "Version and review status. When each section was last reviewed, and by whom.",
    ]},
    { kind: "p", text: "Sections one to three are what people skip, and they are what turn a folder of procedures into a manual. A new hire reading section two learns more in five minutes than from any individual SOP." },
    // Disambiguation, not keyword chasing. This page draws impressions on
    // "manual operation" and "manual operations", which are about doing work by
    // hand rather than about a document. Saying so once is cheaper than ranking
    // for a query we cannot answer.
    { kind: "note", text: "If you arrived looking for manual operation, meaning work performed by hand rather than automatically, this is not that. An operations manual is a document. The two phrases collide in search and mean unrelated things." },

    { kind: "h2", text: "The mistake that kills most operations manuals" },
    { kind: "p", text: "Making it one enormous document. Once the manual is a single file, changing one procedure means opening, editing, and re-approving the whole thing. So people stop. Within a year it describes a business that no longer exists, and because it is visibly out of date nobody trusts any part of it." },
    { kind: "p", text: "Keep the procedures as separate documents with their own owners and review dates. Let the manual be the index and the context over the top. Then a change to one procedure is a change to one procedure." },
    { kind: "note", text: "A useful test: can you update one procedure without touching anything else, and will the manual still be correct afterwards? If not, the structure is going to defeat maintenance no matter how good the writing is." },

    { kind: "h2", text: "Build the procedures first" },
    { kind: "p", text: "Teams that start with the manual usually spend their effort on structure and never write the content, because designing a table of contents feels like progress and is much easier than documenting a real process." },
    { kind: "p", text: "Start with the procedures for one function, then organise them. Assembling a manual from procedures that already exist is mostly a day of grouping and naming owners. Assembling one from procedures that do not exist is a project that quietly dies." },

    { kind: "h2", text: "Know which manual you are being asked for" },
    { kind: "p", text: "Operations manuals are often produced for someone else rather than for internal use, and the two have different bars." },
    { kind: "ul", items: [
      "A franchisor requires one as a contractual deliverable, and completeness against their specification is what is being assessed.",
      "An acquirer asks for one in diligence, and is really testing whether the business depends on specific individuals.",
      "Some lenders and insurers ask for one, where the point is evidence that controls exist.",
      "Internally, the only thing that matters is whether people can find and follow the procedure they need.",
    ]},
    { kind: "p", text: "The internal version is the one that produces value; the external versions are usually the internal one plus a cover page and a contents list. It is worth knowing which you are writing, because optimising for a franchisor's checklist produces a manual your own team will not use." },

    { kind: "h2", text: "How long it takes, honestly" },
    { kind: "p", text: "The organising work is a day or two. Writing the procedures underneath is the real cost, and the reason it stalls is almost never that nobody understands the processes. It is that writing them down is slow and the people who know them are the busiest." },
    { kind: "p", text: "That is the part worth shortcutting: work from finished templates for standard procedures, and for anything specific to you, click through it once or explain it out loud and have the steps written from that rather than typing them from scratch." },
  ],
  faqs: [
    {
      q: "What goes in an operations manual?",
      a: "Purpose and scope, how the business is organised, standards that apply across everything, the procedures grouped by function and linked rather than pasted in, reference material, and version and review status.",
    },
    {
      q: "What is the difference between operations manuals and procedures?",
      a: "A procedure is one document: one trigger, one sequence, one outcome. An operations manual is the organised set of those procedures for a business or a function, plus the structure, ownership, and context that make them findable. Operations manuals are built from procedures, not instead of them.",
    },
    {
      q: "What is the biggest mistake that kills operations manuals?",
      a: "Making it one enormous document. Once it is a single file, changing one procedure means opening, editing, and re-approving the whole thing, so people stop updating it and within a year it describes a business that no longer exists.",
    },
    {
      q: "Should you write the operations manual or the procedures first?",
      a: "The procedures first. Assembling a manual from procedures that already exist is mostly a day of grouping and naming owners; assembling one from procedures that do not exist is a project that quietly dies.",
    },
  ],
  related: [
    { label: "Operations manual vs SOP", href: "/blog/operations-manual-vs-sop" },
    { label: "Free SOP templates", href: "/templates" },
    { label: "SOP format: the 10 parts", href: "/tools/sop-format" },
  ],
};

export const whatAreWorkInstructions: Post = {
  slug: "what-are-work-instructions",
  kind: "answer",
  title: "What are work instructions?",
  excerpt:
    "A work instruction tells one person how to perform one task correctly at their station, in enough detail that they need nothing else open.",
  metaTitle: "What are work instructions?",
  metaDescription:
    "A work instruction covers one task at one station in enough detail to perform it unaided. What they contain, and how they differ from procedures.",
  datePublished: D,
  readingMinutes: 4,
  topics: ["work instructions", "quality management", "manufacturing", "process documentation"],
  body: [
    { kind: "p", text: "A work instruction is a document that tells one person how to perform one task correctly, in enough detail that they can do it with nothing else open. It is the most granular level of process documentation: below the procedure, below the policy." },
    { kind: "p", text: "Where a procedure says the Quality Inspector performs the final inspection, the work instruction tells that inspector which gauge to use, against which tolerance, and what to do when a part is outside it." },

    { kind: "h2", text: "What a work instruction contains" },
    { kind: "ul", items: [
      "The specific task, and the part, product, or case it applies to, including revision.",
      "What has to be in place first: tools, materials, calibration status, access.",
      "The steps in the required sequence, with the actual values. Torque settings, temperatures, timings, tolerances.",
      "The in-process checks, at the point the feature can still be reached.",
      "What to do when something is out of specification. Usually stop and escalate, never adjust to fit.",
      "Images. For station-level work these outperform prose, and their absence is the main reason paper work instructions get ignored.",
    ]},

    { kind: "h2", text: "Their purpose" },
    { kind: "p", text: "Consistency at the point of work, and transferability. A good work instruction means the task is performed the same way by someone on their first week as by someone on their tenth year, and it means a trained person can be moved to a different station without a week of shadowing." },
    { kind: "p", text: "In a quality system they serve a second purpose: they are the evidence that the procedure is actually implementable. An auditor reading a procedure that says \"inspect to specification\" will ask which specification and where it is written down." },

    { kind: "h2", text: "Where they sit relative to everything else" },
    { kind: "p", text: "Policy, then procedure, then work instruction, with guidelines alongside as advisory material. Each level answers a different question: why, who and in what order, and precisely how." },
    { kind: "note", text: "The clearest test of whether you are holding a work instruction: could someone perform this at their station with only this document open? If they would need to know what happens before and after, and who does it, you have a procedure." },

    { kind: "h2", text: "The most common mistake" },
    { kind: "p", text: "Writing one document that tries to be both a procedure and a work instruction. It ends up too general to follow at the bench and too detailed to read as process, so the operator ignores it and the supervisor cannot use it to explain the workflow." },
    { kind: "p", text: "If your document contains a torque value and also describes a handoff between two departments, it is two documents." },

    { kind: "h2", text: "Keeping them current" },
    { kind: "p", text: "Work instructions change far more often than procedures, because they change whenever tooling, materials, or a drawing revision changes. Review them on change rather than on a calendar, and reference them from the parent procedure so the document hierarchy an auditor expects actually exists." },
  ],
  faqs: [
    {
      q: "What are work instructions?",
      a: "A document that tells one person how to perform one task correctly, in enough detail that they can do it with nothing else open. It is the most granular level of process documentation, below the procedure and below the policy.",
    },
    {
      q: "What should a work instruction contain?",
      a: "The specific task and what it applies to, what has to be in place first, the steps in sequence with actual values (torque, temperature, tolerances), in-process checks, what to do when something is out of specification, and images where useful.",
    },
    {
      q: "What is the most common mistake in writing work instructions?",
      a: "Writing one document that tries to be both a procedure and a work instruction. It ends up too general to follow at the bench and too detailed to read as process, so nobody uses it for either purpose.",
    },
  ],
  related: [
    { label: "Free work instruction template", href: "/templates/assembly-work-instruction" },
    { label: "Work instructions vs SOP", href: "/blog/work-instructions-vs-sop" },
    { label: "Work instructions vs standard work", href: "/blog/work-instructions-vs-standard-work" },
  ],
};

export const processDocumentationBestPractices: Post = {
  slug: "process-documentation-best-practices",
  kind: "answer",
  title: "Process documentation best practices",
  excerpt:
    "Most process documentation advice is about formatting. The practices that decide whether documentation gets used are about scope, specificity, and what happens when it goes stale.",
  metaTitle: "Process documentation best practices",
  metaDescription:
    "The practices that decide whether process documentation gets used: what to document first, how specific to be, and how to stop it going stale.",
  datePublished: D,
  readingMinutes: 5,
  topics: ["process documentation", "standard operating procedures", "operations", "knowledge management"],
  body: [
    { kind: "p", text: "Most advice on this topic is about templates and formatting. Neither is why documentation fails. It fails because the wrong things got documented, the steps were too vague to act on, or it went stale and nobody noticed." },
    { kind: "p", text: "These are the practices that actually change the outcome." },

    { kind: "h2", text: "Document by cost of loss, not by complexity" },
    { kind: "p", text: "The instinct is to start with the most complicated process. The better rank is what happens if nobody knows how to do this. That ordering usually puts something mundane at the top: a payroll deadline, a renewal date, a recovery procedure for something that rarely breaks." },
    { kind: "p", text: "Rare plus undocumented is the worst combination, because nobody discovers the gap until they are already in the incident." },

    { kind: "h2", text: "Be specific enough to act on" },
    { kind: "p", text: "The most common defect is a step that is clear to its author and ambiguous to everyone else. Three rules fix most of it: start each step with the role that performs it, keep it to one action, and name the actual tool and the actual place." },
    { kind: "p", text: "\"Log the request\" fails all three. \"Support Lead creates a ticket in the Zendesk Onboarding view\" passes." },
    { kind: "note", text: "The cheapest quality check in existence: hand the draft to a competent colleague who has never done the task and ask them to do it without asking you anything. Every question they have to ask is a defect. Ten minutes, and it finds more than any amount of rereading." },

    { kind: "h2", text: "Document the exceptions, not just the happy path" },
    { kind: "p", text: "Real processes fork, and a linear list that assumes everything goes well stops being useful at exactly the point someone needed help. Every place where the answer changes what happens next needs the question and both consequences." },
    { kind: "p", text: "Attach exceptions to the step they affect rather than collecting them at the bottom. Nobody reads a notes section while executing step three." },

    { kind: "h2", text: "Write down the prohibitions" },
    { kind: "p", text: "If your team knows never to do something, write it down. Documenting only the correct action assumes the reader will not think of the wrong one, and the wrong one is often the more obvious move. This is one of the highest-value additions to any procedure and one of the most commonly skipped, because whoever is writing stopped considering the wrong option years ago." },

    { kind: "h2", text: "Let the newest person write it" },
    { kind: "p", text: "Someone who just learned a task writes better instructions for it than the expert, because they still remember what was confusing. The expert has forgotten which parts are non-obvious, which is why expert-written documentation skips exactly the steps beginners get stuck on." },
    { kind: "p", text: "The pattern: the experienced person demonstrates, the newer person writes it up, the experienced person corrects the factual errors. Accuracy from one, clarity from the other." },

    { kind: "h2", text: "Give every document a review date and an owner" },
    { kind: "p", text: "Documentation that is quietly wrong is worse than none, because people follow it. A review cadence turns going stale into a visible event instead of something discovered by someone confidently doing the wrong thing." },
    { kind: "p", text: "Quarterly for anything touching a system that changes often, annually for stable procedures. And record \"reviewed, no change required\" with a date and a name, because a blank review field reads as a document nobody has looked at in three years." },

    { kind: "h2", text: "Track what people looked for and did not find" },
    { kind: "p", text: "The best signal for what to document next is not a planning exercise, it is a search log. A search that returns nothing is direct evidence that a procedure people need does not exist, and it is much cheaper to collect than to guess." },

    { kind: "h2", text: "Reduce the cost of writing, or none of this happens" },
    { kind: "p", text: "Every practice above assumes the documentation gets written. The reason it usually does not is that writing is slow and the person who knows the process is the busiest on the team." },
    { kind: "p", text: "So attack that directly: work from a finished template for anything standard, and for anything specific to you, click through the process once or explain it out loud and have the first draft produced from that. Correcting a draft is faster than facing a blank page, which is the difference between documentation that exists and documentation that is permanently next week's job." },
  ],
  faqs: [
    {
      q: "What should you document first?",
      a: "Rank by cost of loss, not complexity. The instinct is to start with the most complicated process, but the better rank is what happens if nobody knows how to do this, which usually puts something mundane and rarely-attempted at the top.",
    },
    {
      q: "How specific should a process documentation step be?",
      a: "Specific enough to act on: start each step with the role that performs it, keep it to one action, and name the actual tool and place. \"Log the request\" fails; \"Support Lead creates a ticket in the Zendesk Onboarding view\" passes.",
    },
    {
      q: "How do you stop process documentation from going stale?",
      a: "Give every document a review date and an owner, quarterly for anything touching a system that changes often and annually for stable procedures. Record \"reviewed, no change required\" with a date and name so staleness is visible rather than discovered mid-mistake.",
    },
  ],
  related: [
    { label: "How to write an SOP", href: "/blog/how-to-write-an-sop" },
    { label: "Free SOP templates", href: "/templates" },
    { label: "Five ways to create an SOP", href: "/solutions" },
  ],
};

export const DEFINITION_ANSWERS: ReadonlyArray<Post> = [
  whatIsAnSop,
  whatGoesInAnOperationsManual,
  whatAreWorkInstructions,
  processDocumentationBestPractices,
];
