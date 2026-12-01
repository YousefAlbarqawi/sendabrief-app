import type { Post } from "../types";

/**
 * Short answer pages for the validated "X vs Y" cluster.
 *
 * Evidence: 90 both-engine comparison queries in the merged corpus
 * (`competitor-profiles/keywords/FINDINGS.md`). Every slug below maps to a
 * phrase suggested by both Google and Bing, with the noise stripped out:
 * "sop vs dop", "sop vs iop", "sop vs mop fertilizer" are chemistry and
 * fertiliser queries, not ours.
 *
 * These are deliberately short. Someone typing "work instructions vs sop" wants
 * the distinction in the first paragraph. Padding to essay length would make the
 * page worse, and it is also the format most likely to be quoted by an answer
 * engine, which is the point.
 *
 * Structure is consistent on purpose: the direct answer first, then the real
 * distinction, then when each applies, then the mistake people actually make.
 */

const AUTHOR_DATE = "2026-08-07";

/**
 * Retargeted 2026-08-22, and it is one half of a cannibalisation decision.
 *
 * Three of our posts target "work instructions" (720/mo, KD 0, DataForSEO
 * 2026-08-20). Search Console, 90 days to 2026-08-20, says they are not one
 * cluster but three: on the bare head term, /blog/what-are-work-instructions
 * holds 65 impressions at position 67.1 against this family's 13 at 81.7, so
 * it owns "work instructions". /blog/work-instructions-vs-standard-work holds
 * "standard work instruction(s)" with 32 impressions at 46.7 and 54.7. Both of
 * those already score 89% and 91% on the language test and are left untouched.
 *
 * This page keeps the comparison intent and nothing else. Its own queries are
 * "sop vs work instructions" (4 impressions, position 83.5), "procedure vs
 * work instruction" (3, 83.7), "sop work instructions" (3, 88.3), "difference
 * between sop and work instructions" (2, 79.0), "work instructions vs sop"
 * (2, 81.5). Two changes follow from that. The word order flips: SOP-first
 * queries outweigh work-instruction-first ones 9 impressions to 2, and the old
 * title read the losing way round. And the job-aid and procedure questions get
 * answered rather than merely ranked for: "sop vs job aid" (2, 72.0), "what is
 * the difference between a job aid and an sop" (2, 70.0) and "job aid vs sop"
 * (1, 71.0) are the best positions on the whole page, on a phrase the page
 * never used once.
 */
export const workInstructionsVsSop: Post = {
  slug: "work-instructions-vs-sop",
  kind: "answer",
  title: "SOP vs work instruction, procedure, and job aid: the difference",
  excerpt:
    "An SOP describes a process across roles. A work instruction tells one person how to perform one task. A job aid is the reminder for someone who already knows.",
  metaTitle: "SOP vs work instructions: the difference",
  metaDescription:
    "An SOP covers a process across roles. A work instruction covers one task at one station. Where a procedure and a job aid sit, and when to write each.",
  datePublished: AUTHOR_DATE,
  readingMinutes: 4,
  topics: ["work instructions", "job aid", "standard operating procedures", "process documentation", "quality management"],
  body: [
    { kind: "p", text: "An SOP covers a process across roles. A work instruction covers one task at one station. That is the whole difference, and everything below is the consequence of it." },
    { kind: "p", text: "In full: an SOP describes what triggers a process, who is involved, the sequence of steps across those roles, and what happens at each decision point. A work instruction describes a single task in enough detail that one person can perform it correctly at their station, including tolerances, settings, and the specific tools." },
    { kind: "p", text: "Put simply: the SOP says the Quality Inspector performs the final inspection. The work instruction tells that inspector exactly how, with which gauge, against which tolerance." },

    { kind: "h2", text: "The practical difference" },
    { kind: "ul", items: [
      "Scope. An SOP spans multiple roles. A work instruction covers one person doing one task.",
      "Level of detail. An SOP names the step. A work instruction specifies how to execute it, down to values and settings.",
      "Decision points. SOPs contain branches, because processes fork. Work instructions are usually linear, because a task at a station either succeeds or is escalated.",
      "Audience. An SOP is read by anyone who needs to understand the process. A work instruction is read at the point of work by the person doing it.",
      "Change frequency. Work instructions change when tooling, materials, or drawings change, which is often. SOPs change when the process itself changes, which is rarer.",
    ]},

    { kind: "h2", text: "Which one do you need?" },
    { kind: "p", text: "Write an SOP when the question is \"how does this get done here, and by whom\". Write a work instruction when the question is \"how do I do this specific thing correctly\"." },
    { kind: "p", text: "Most teams need both, connected: the SOP references the work instruction at the step where it applies. That reference is also what an ISO 9001 auditor looks for, because it demonstrates the document hierarchy actually exists rather than being asserted." },

    { kind: "h2", text: "Procedure vs work instruction, and SOP vs job aid" },
    { kind: "p", text: "Two neighbouring questions come up constantly, and both are answered by the same hierarchy." },
    { kind: "p", text: "Procedure vs work instruction: in ISO usage a procedure and an SOP are the same level of document, so the answer is the one above. The procedure says the Quality Inspector performs the final inspection; the work instruction tells that inspector how. If you have documents called both, check they are not two names for one thing." },
    { kind: "p", text: "SOP vs job aid: a job aid is neither of the above. It is a short reminder for someone who already knows how to do the task, a laminated card at the bench, a one-page decision tree by the phone, a checklist on the back of a door. It carries no roles, no trigger, and no approval history, and it is not the source of truth. It is a pointer to the SOP or work instruction that is." },
    { kind: "ul", items: [
      "SOP: how the process runs here, across roles, with decision points. Approved, owned, and reviewed.",
      "Work instruction: how one person performs one task correctly. Approved, and revised whenever tooling or materials change.",
      "Job aid: a prompt at the point of work for someone already trained. Derived from the other two, never a replacement for them.",
    ]},
    { kind: "note", text: "The failure mode with job aids is letting the laminated card become the real document. When the card and the SOP disagree, the floor follows the card, because that is what is in front of them. If you keep job aids, make each one name the SOP it came from, and update them together." },

    { kind: "h2", text: "The mistake worth avoiding" },
    { kind: "p", text: "Writing one document that tries to be both. It ends up too general to follow at the bench and too detailed to read as a process, so the operator ignores it and the manager cannot use it to explain the workflow. If your document has a torque value in it and also describes a handoff between two departments, it is two documents." },
    { kind: "note", text: "A useful test: could someone perform this at their station with just this document open, and nothing else? If yes, it is a work instruction. If they would need to know what happens before and after, and who does it, it is an SOP." },
  ],
  faqs: [
    {
      q: "What is the difference between an SOP and a work instruction?",
      a: "An SOP describes a process across multiple roles, with a trigger, sequence, and decision points. A work instruction describes one task performed by one person at one station, in enough detail to complete it with nothing else open, including tolerances and settings.",
    },
    {
      q: "Do you need both an SOP and a work instruction?",
      a: "Most teams need both, connected: the SOP references the work instruction at the step where it applies. That reference is also what an ISO 9001 auditor looks for, since it shows the document hierarchy actually exists.",
    },
    {
      q: "What is the difference between a procedure and a work instruction?",
      a: "In ISO usage a procedure and an SOP sit at the same level, so the answer is the same one: the procedure says who performs a step within a process, and the work instruction says how that step is performed at one station. If you hold documents called both, check they are not two names for the same thing.",
    },
    {
      q: "What is the difference between an SOP and a job aid?",
      a: "A job aid is a short prompt for someone already trained: a card at the bench, a one-page decision tree, a checklist on a door. It has no roles, no trigger, and no approval history, so it is never the source of truth. An SOP is. A job aid should name the SOP it was derived from.",
    },
  ],
  // Points up at /blog/what-are-work-instructions rather than competing with
  // it. That page holds the bare "work instructions" head term at position
  // 67.1 with 65 impressions; this one holds it at 81.7 with 13.
  related: [
    { label: "What are work instructions", href: "/blog/what-are-work-instructions" },
    { label: "Free work instruction template", href: "/templates/assembly-work-instruction" },
    { label: "How to write an SOP", href: "/blog/how-to-write-an-sop" },
    { label: "Screen recording to SOP", href: "/solutions/screen-recording-to-sop" },
  ],
};

export const workInstructionsVsStandardWork: Post = {
  slug: "work-instructions-vs-standard-work",
  kind: "answer",
  title: "Work instructions vs standard work: what is the difference?",
  excerpt:
    "A work instruction tells you how to perform a task. Standard work defines the agreed best sequence and timing for it, and exists to be improved.",
  metaTitle: "Work instructions vs standard work",
  metaDescription:
    "A work instruction tells an operator how to do a task. Standard work defines the agreed sequence, cycle time, and work in progress, as a baseline to improve.",
  datePublished: AUTHOR_DATE,
  readingMinutes: 3,
  topics: ["standard work", "work instructions", "lean manufacturing", "continuous improvement"],
  body: [
    { kind: "p", text: "A work instruction is documentation: it tells one person how to perform a task correctly. Standard work is a lean concept: it defines the current agreed best way to do the work, including the sequence, the cycle time, and the standard work in progress." },
    { kind: "p", text: "The distinction that matters is purpose. A work instruction exists so the task is done correctly. Standard work exists as a baseline to be improved against." },

    { kind: "h2", text: "What standard work adds" },
    { kind: "ul", items: [
      "Takt or cycle time. How long the task should take, which a work instruction usually does not state.",
      "Sequence as an explicit choice. Not just the order, but the agreed best order given the layout.",
      "Standard work in progress. How much inventory should sit between steps.",
      "An improvement baseline. You cannot measure an improvement without a documented current state, which is the main reason standard work exists.",
    ]},

    { kind: "h2", text: "How they relate in practice" },
    { kind: "p", text: "Standard work defines what the current best method is. The work instruction is often how that method is communicated at the station. Change the standard work through a kaizen and the work instruction has to be revised to match, which is where the two most often fall out of sync." },
    { kind: "note", text: "If your work instructions have not changed in two years on a line that has run improvement activity, they have drifted from the actual standard work, and the document at the station is no longer what people do." },

    { kind: "h2", text: "Which do you need?" },
    { kind: "p", text: "If you are documenting so work is performed correctly and consistently, you need work instructions. If you are running continuous improvement and need a measurable baseline, you need standard work, and your work instructions become the mechanism for deploying each revision to the floor." },
  ],
  faqs: [
    {
      q: "What is the difference between a work instruction and standard work?",
      a: "A work instruction is documentation: it tells one person how to perform a task. Standard work is a lean concept: the current agreed best sequence, cycle time, and standard work in progress, kept as a baseline to be improved against.",
    },
    {
      q: "How do work instructions and standard work relate?",
      a: "Standard work defines the current best method; the work instruction is how that method is communicated at the station. A kaizen that changes standard work has to be followed by a revision to the work instruction, or the two drift out of sync.",
    },
  ],
  related: [
    { label: "Free work instruction template", href: "/templates/assembly-work-instruction" },
    { label: "Work instructions vs SOP", href: "/blog/work-instructions-vs-sop" },
  ],
};

/**
 * Title and meta only, 2026-08-22. The body is deliberately untouched: at
 * position 9.6 over 148 impressions (Search Console, 90 days to 2026-08-20)
 * the ranking is already solved and the problem is the click, which converted
 * twice in three months.
 *
 * The click was being lost on language. Every query this page wins uses the
 * bare word "manual", never "operations manual": "sop vs manual" (16
 * impressions, position 8.5, the page's only click), "manual vs sop" (6, 5.8),
 * "difference between manual and sop" (4, 6.3). The old title led with a word
 * nobody typed. The title now leads with theirs, keeps "difference", and adds
 * the answer, since at page one the result that already looks like the answer
 * is the one that gets opened. Scored against page-diagnose.mjs before
 * shipping: 88% language match before, 88% after, so the click is bought
 * without giving up any of the match that produced the position.
 *
 * This is also half of a cannibalisation decision, with
 * /blog/what-goes-in-an-operations-manual. That page owns the head term
 * "operations manual" (2,400/mo, KD 2, DataForSEO 2026-08-20); it is the only
 * one of the two with any impression on it, 3 at position 70.3. This page owns
 * the comparison intent, where it sits at 5.8 to 8.5. The two do not overlap on
 * a single measured query, so neither has to be weakened for the other.
 */
export const operationsManualVsSop: Post = {
  slug: "operations-manual-vs-sop",
  kind: "answer",
  title: "SOP vs manual: the difference, and what an operations manual adds",
  excerpt:
    "An SOP is one procedure. A manual is the compiled set, plus the context that makes them navigable: structure, ownership, and how they relate.",
  metaTitle: "SOP vs manual: the difference, one vs many",
  metaDescription:
    "The difference between a manual and an SOP: an SOP documents one procedure. A manual compiles the set, with the structure and ownership that make it usable.",
  datePublished: AUTHOR_DATE,
  readingMinutes: 3,
  topics: ["operations manual", "standard operating procedures", "process documentation", "business operations"],
  body: [
    { kind: "p", text: "An SOP is a single procedure: one trigger, one sequence, one outcome. An operations manual is the compiled collection of those procedures for a business or a function, organised so someone can find the one they need." },
    { kind: "p", text: "The manual is not just the SOPs bound together. What makes it a manual is the connective material: how the business is structured, who owns what, how the procedures relate, and where to start if you are new." },

    { kind: "h2", text: "What an operations manual contains beyond the procedures" },
    { kind: "ul", items: [
      "An organising structure, usually by function or department, so a reader can navigate to the right procedure.",
      "Ownership. Who is accountable for each area and each procedure.",
      "Context. What the business does, how the parts fit together, and the standards that apply across procedures.",
      "Version and review status, so a reader knows whether what they are reading is current.",
    ]},

    { kind: "h2", text: "Which do you need first?" },
    { kind: "p", text: "Start with the individual procedures, always. A manual assembled from procedures that do not exist yet is a table of contents, and teams that begin with the manual usually spend their effort on structure and never write the content." },
    { kind: "p", text: "Once you have the procedures for a function, the manual is mostly an act of organising: grouping them, naming owners, and adding the connective context." },
    { kind: "note", text: "The most common failure is a manual that becomes a single enormous document. Once it is one file, nobody updates it, because changing one procedure means opening and re-approving the whole thing. Keep the procedures separate and let the manual be the organising layer over them." },

    { kind: "h2", text: "Why franchises and buyers care about it" },
    { kind: "p", text: "An operations manual is often a contractual artefact rather than an internal one: franchisors require it, acquirers ask for it in diligence, and some lenders want to see it. In those cases the manual's completeness is the thing being assessed, which is a different bar from being useful day to day. It is worth knowing which of the two you are being asked for." },
  ],
  faqs: [
    {
      q: "What is the difference between an operations manual and an SOP?",
      a: "An SOP is a single procedure with one trigger, one sequence, one outcome. An operations manual is the compiled collection of those procedures for a business, plus the organising structure, ownership, and context that make them navigable.",
    },
    {
      q: "Should you write the operations manual or the procedures first?",
      a: "Start with the individual procedures. A manual assembled from procedures that do not exist yet is just a table of contents, and teams that start with the manual usually spend their effort on structure and never write the content.",
    },
  ],
  related: [
    { label: "Free SOP templates", href: "/templates" },
    { label: "Documented operations for diligence", href: "/blog/documented-operations-for-due-diligence" },
  ],
};

export const policyVsProcedureVsGuideline: Post = {
  slug: "policy-vs-procedure-vs-guideline",
  kind: "answer",
  title: "Policy vs procedure vs guideline: what is the difference?",
  excerpt:
    "A policy states the rule and why. A procedure states the steps that satisfy it. A guideline is advisory. Mixing them makes it unclear what is mandatory.",
  metaTitle: "Policy vs procedure vs guideline",
  metaDescription:
    "A policy is the rule and the reasoning. A procedure is the steps that satisfy it. A guideline is advisory. Why conflating them causes problems.",
  datePublished: AUTHOR_DATE,
  readingMinutes: 3,
  topics: ["policy", "procedure", "governance", "process documentation"],
  body: [
    { kind: "p", text: "A policy states a rule and the reasoning behind it: what must or must not happen, and why. A procedure states the specific steps that satisfy a policy: who does what, in what order. A guideline offers recommended practice without making it mandatory." },
    { kind: "p", text: "The difference that matters operationally is obligation. A policy and a procedure are binding. A guideline is not, and calling something a guideline when you mean it to be mandatory is how compliance quietly fails." },

    { kind: "h2", text: "A worked example" },
    { kind: "ul", items: [
      "Policy: all supplier invoices over 10,000 require approval by a director before payment, to prevent unauthorised commitment of company funds.",
      "Procedure: the numbered steps by which an invoice is received, matched to a purchase order, routed to the director, approved in the finance system, and paid.",
      "Guideline: suggested wording for chasing a supplier who has not sent a purchase order reference.",
    ]},

    { kind: "h2", text: "Why keeping them separate is worth the effort" },
    { kind: "p", text: "Policies change rarely and are usually approved at a higher level. Procedures change whenever a system or a role changes, which is often. Combining them into one document means every operational tweak reopens an approval that should not have been needed, so in practice people stop updating the document at all." },
    { kind: "p", text: "It also makes audits harder. An auditor tests whether the procedure implements the policy. If both live in the same paragraph, there is nothing to test one against." },
    { kind: "note", text: "A quick check on any document you already have: can you point to the sentence that states the rule, and separately to the steps that satisfy it? If the rule is implied by the steps rather than stated, you have a procedure with no policy behind it, and nobody can tell which parts are negotiable." },

    { kind: "h2", text: "Where work instructions fit" },
    { kind: "p", text: "Below the procedure. A procedure names the step; a work instruction details how to perform it at one station. So the full hierarchy runs policy, then procedure, then work instruction, with guidelines sitting alongside as advisory material." },
  ],
  faqs: [
    {
      q: "What is the difference between a policy, a procedure, and a guideline?",
      a: "A policy states a rule and why it exists. A procedure states the numbered steps that satisfy it. A guideline offers recommended practice without making it mandatory. Only policies and procedures are binding.",
    },
    {
      q: "Why does it matter if a policy and a procedure are combined into one document?",
      a: "Policies change rarely and need higher-level approval; procedures change often. Combined into one document, every operational tweak reopens an approval that should not have been needed, so in practice the document stops being updated.",
    },
  ],
  related: [
    { label: "Work instructions vs SOP", href: "/blog/work-instructions-vs-sop" },
    { label: "How to write an SOP", href: "/blog/how-to-write-an-sop" },
  ],
};

export const sopVsRunbook: Post = {
  slug: "sop-vs-runbook",
  kind: "answer",
  title: "SOP vs runbook: what is the difference?",
  excerpt:
    "A runbook is an SOP for operating and recovering a system, written to be followed under pressure by whoever is on call.",
  metaTitle: "SOP vs runbook: the difference",
  metaDescription:
    "A runbook is a procedure for operating or recovering a system, written for someone following it during an incident. How it differs from a general SOP.",
  datePublished: AUTHOR_DATE,
  readingMinutes: 3,
  topics: ["runbook", "standard operating procedures", "incident response", "IT operations"],
  body: [
    { kind: "p", text: "A runbook is a specific kind of SOP: a procedure for operating, maintaining, or recovering a technical system. Everything true of a good SOP is true of a runbook, plus one constraint that changes how it is written." },
    { kind: "p", text: "That constraint is the reader's state. A runbook is often followed at 3am by someone who did not build the system, under time pressure, with something already broken. That is a much less forgiving context than a business process document written for office hours." },

    { kind: "h2", text: "What that constraint changes" },
    { kind: "ul", items: [
      "No prerequisites left implicit. Access, credentials, and where to run the command all have to be stated, because the reader cannot go and ask.",
      "Exact commands, copyable. Not a description of what to do, the literal thing to run.",
      "Verification after each significant step. How to confirm it worked before continuing, since an unnoticed failure mid-recovery makes things worse.",
      "An explicit escalation point. When to stop and wake someone else, stated as a condition rather than left to judgement.",
      "A rollback path. What to do if the fix makes it worse.",
    ]},

    { kind: "h2", text: "What stays the same" },
    { kind: "p", text: "The structure that makes any procedure followable: a clear trigger, named roles, one action per step, and decision branches where the path forks. A runbook that is a wall of prose fails for the same reason any procedure does, only faster." },
    { kind: "note", text: "The only real test of a runbook is having someone who did not write it follow it, without help, on a non-production system. Every question they have to ask is a defect. Doing that during business hours is far cheaper than discovering the gaps during an incident." },

    { kind: "h2", text: "Do you need both?" },
    { kind: "p", text: "If you run systems, yes. Runbooks cover operating and recovering them; SOPs cover the business processes around them, such as how an incident gets communicated to customers and how the post-mortem produces a documented change. The two reference each other at the handoff." },
  ],
  faqs: [
    {
      q: "What is the difference between a runbook and an SOP?",
      a: "A runbook is a specific kind of SOP: a procedure for operating, maintaining, or recovering a technical system, written for someone who may be following it during an incident under time pressure.",
    },
    {
      q: "What does a runbook need that a general SOP does not?",
      a: "No implicit prerequisites (access and credentials stated explicitly), exact copyable commands rather than descriptions, verification after each step, an explicit escalation point, and a rollback path if the fix makes things worse.",
    },
  ],
  related: [
    { label: "Free incident response template", href: "/templates/incident-response-and-post-mortem" },
    { label: "Free backup verification template", href: "/templates/backup-and-restore-verification" },
  ],
};

/**
 * Title and meta only, 2026-08-22. Body untouched, same reason as
 * operationsManualVsSop above: position 2.8 on "sop vs user guide" and 3.6 on
 * "difference between sop and user guide" (Search Console, 90 days to
 * 2026-08-20) is a solved ranking and an unsolved click, 3 in three months
 * across 87 impressions.
 *
 * The language already matched, so the lever here is different: the title keeps
 * the word "difference", which 7 of its 14 query-visible impressions use, and
 * adds the answer instead of only promising one. "The difference" alone tells a
 * searcher at position 3 nothing they did not already know they wanted.
 *
 * Deliberately not chasing "sop vs manual", which this page holds at 31.0 and
 * /blog/operations-manual-vs-sop holds at 8.5. That query is settled elsewhere.
 */
export const sopVsUserGuide: Post = {
  slug: "sop-vs-user-guide",
  kind: "answer",
  title: "SOP vs user guide: the difference is obligation",
  excerpt:
    "An SOP tells your team how your organisation does something. A user guide tells someone how to use a product. Different reader, different obligation.",
  metaTitle: "SOP vs user guide: difference in obligation",
  metaDescription:
    "The difference between an SOP and a user guide: an SOP is internal and prescriptive, how we do it here. A user guide is external, what the product can do.",
  datePublished: AUTHOR_DATE,
  readingMinutes: 3,
  topics: ["standard operating procedures", "user guide", "technical documentation", "process documentation"],
  body: [
    { kind: "p", text: "An SOP is internal and prescriptive: it states how your organisation performs a process, and following it is expected. A user guide is usually external and explanatory: it describes what a product does and how to operate it, leaving the reader to decide what they want to achieve." },
    { kind: "p", text: "The clearest way to see the difference is obligation. An SOP can be audited against, because there is a right way. A user guide cannot, because there is no wrong way to use a feature." },

    { kind: "h2", text: "Practical differences" },
    { kind: "ul", items: [
      "Reader. Your colleagues versus your customers.",
      "Scope. One process end to end, including handoffs between people, versus one product's capabilities.",
      "Roles. SOPs name who does each step. User guides address a single undifferentiated \"you\".",
      "Decisions. SOPs prescribe which branch to take. User guides describe the options and let the reader choose.",
      "Approval. SOPs typically need review before they go live. Documentation usually ships with the product.",
    ]},

    { kind: "h2", text: "Where the confusion causes real problems" },
    { kind: "p", text: "Teams frequently write a user guide and call it an SOP, most often when the process runs inside one tool. It reads like \"here is how the CRM works\" rather than \"here is how we qualify a lead, who does it, and what happens when it fails qualification\". The result documents the software rather than the process, and the moment the work involves a second person or a judgement call, the document has nothing to say." },
    { kind: "note", text: "A test: does the document name who performs each step, and say what happens when the answer to a question is no? If not, you have written a user guide, regardless of the title." },

    { kind: "h2", text: "You may need both" },
    { kind: "p", text: "A software vendor needs user guides for customers and SOPs for its own operations. They are not competing documents, and material rarely transfers usefully between them: a screenshot walkthrough of a feature is not a procedure, and a procedure is not helpful to someone evaluating a product." },
  ],
  faqs: [
    {
      q: "What is the difference between an SOP and a user guide?",
      a: "An SOP is internal and prescriptive: how your organisation performs a process, and following it is expected. A user guide is usually external and explanatory: what a product does, leaving the reader to decide what they want to achieve.",
    },
    {
      q: "How can you tell if a document is actually a user guide rather than an SOP?",
      a: "Check whether it names who performs each step and says what happens when the answer to a question is no. If it just explains a tool without naming roles or handoffs, it is a user guide regardless of the title.",
    },
  ],
  related: [
    { label: "How to write an SOP", href: "/blog/how-to-write-an-sop" },
    { label: "Work instructions vs SOP", href: "/blog/work-instructions-vs-sop" },
  ],
};

export const COMPARISON_ANSWERS: ReadonlyArray<Post> = [
  workInstructionsVsSop,
  workInstructionsVsStandardWork,
  operationsManualVsSop,
  policyVsProcedureVsGuideline,
  sopVsRunbook,
  sopVsUserGuide,
];
