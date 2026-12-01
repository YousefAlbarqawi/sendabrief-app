/**
 * Content for the SOP format tool at /tools/sop-format.
 *
 * Why this tool and not a calculator or a checker: the keyword corpus has
 * **zero** queries for "sop calculator", "sop checker", or "sop converter", and
 * only a handful for "maker" or "builder". Building those would be building for
 * demand that does not exist. What is validated, with roughly 25 both-engine
 * queries, is the **format** cluster: "sop format", "standard operating
 * procedure format", "sop format in word", "sop format template", "sop format
 * example", plus the same pattern for work instructions, operations manuals, and
 * onboarding checklists.
 *
 * That demand is half informational (what does an SOP look like) and half
 * practical (give me one in Word). So this page answers the question and then
 * produces the file, which is why it is a tool page rather than a blog post.
 *
 * Excluded deliberately: "sop format for job application", "sop format for
 * students", "sop format army", "sop format in pharma" are all other audiences.
 */

export interface FormatSection {
  readonly name: string;
  /** What this part is, in one line. */
  readonly what: string;
  /** Why it exists. The reason most templates omit it is that they skip this. */
  readonly why: string;
  /** A concrete, filled-in example rather than a placeholder. */
  readonly example: string;
  /** The specific error people make on this section. */
  readonly mistake: string;
}

/**
 * The ten parts, in the order the builder above collects them, which is the
 * order they appear in the finished document. Each one is a field the builder
 * writes and the product's own generator fills in
 * (`src/lib/sop-generation.ts`), so the format described here is the format
 * Sendabrief produces, not a generic template.
 *
 * Kept in sync with `FormatBuilder`'s checklist by position: the checklist
 * links to `#part-N`, where N is this array's index plus one.
 */
export const FORMAT_SECTIONS: ReadonlyArray<FormatSection> = [
  {
    name: "Title",
    what: "What the procedure is, specific enough to distinguish it from adjacent ones, and naming the department where that helps.",
    why: "People find procedures by scanning titles. A vague title means the document is not found, or the wrong one is opened.",
    example: "Supplier Invoice Approval, Finance",
    mistake: "Naming a department instead of a process. \"Finance procedures\" is not a title, it is a folder.",
  },
  {
    name: "Description",
    what: "One sentence saying what the process is and who it is for.",
    why: "It is the only whole-process summary in the document. Someone deciding whether to read on gets their answer here rather than by skimming twenty steps.",
    example: "How Accounts Payable checks a supplier invoice and gets it approved before payment.",
    mistake: "Turning it into a paragraph of exceptions and thresholds. Those belong on the step they affect, where they are visible at the moment they matter.",
  },
  {
    name: "Trigger",
    what: "The specific event that starts the procedure, and the actor who notices it.",
    why: "A reader needs to know whether this document applies to the situation in front of them right now. A title alone rarely tells them.",
    example: "When a supplier invoice arrives in the accounts payable inbox.",
    mistake: "Stating a topic rather than an event. \"Invoice processing\" does not tell anyone when to start.",
  },
  {
    name: "Roles",
    what: "The job functions involved, named as functions rather than as people.",
    why: "Names go stale the moment someone changes team. Functions survive reorganisations, and they are what each step is addressed to.",
    example: "Accounts Payable, Budget Owner, Financial Controller",
    mistake: "Using individuals' names, or omitting roles entirely so every step is addressed to an implied \"you\".",
  },
  {
    name: "Numbered steps",
    what: "One action per step, in order, each starting with the role that performs it. Three kinds: an ordinary step, a decision where the path forks, and an ending that states the outcome.",
    why: "Numbering lets someone say \"I am stuck on step 4\", which is far more useful than \"somewhere in the middle\". Subject-first removes the ambiguity about whose job it is, and an explicit ending tells a reader they are finished rather than leaving them wondering what comes next.",
    example: "4. Accounts Payable checks the invoice against the purchase order and the goods receipt.",
    mistake: "Compound steps. \"Create the folder and share it with the team\" is two steps, and it will get half done. A close second is a procedure that simply stops, with no step saying it is over.",
  },
  {
    name: "Step timing",
    what: "The deadline or window that applies to one specific step, where the process has one.",
    why: "A timing expectation is only enforceable if it sits on the step it governs. \"Turn invoices around in five days\" written at the top tells nobody which step is running late.",
    example: "Within 2 business days",
    mistake: "Inventing a deadline that nobody agreed to. If no timing was ever stated for a step, leave it blank rather than making one up that people will be judged against.",
  },
  {
    name: "Decision branches",
    what: "At each point where the answer changes the path, the question, each answer, and the step that answer leads to. An answer may end the procedure, or point back at an earlier step for a rework loop.",
    why: "This is the part almost every template omits, and the part that decides whether the document survives real use. A linear list that assumes the happy path stops being followable exactly where the reader needed help.",
    example: "Do the invoice, the purchase order, and the goods receipt match? They match, go to step 3. There is a discrepancy, go to step 4.",
    mistake: "Describing the check but not the consequence, so the reader knows to look but not what to do with either answer. The other half of the mistake is inventing a fake ending for a rejection, when the answer should point back at the step being redone.",
  },
  {
    name: "Step detail",
    what: "Exceptions, thresholds, and known failure modes, attached to the step they affect.",
    why: "Nobody reads a general notes section at the bottom while executing step 3.",
    example: "Never pay from bank details supplied in an email. Verify any change by phoning a number you already hold.",
    mistake: "Collecting every caveat in a notes block at the end, where it is invisible at the moment it matters.",
  },
  {
    name: "Definitions",
    what: "The acronyms used in the document, expanded. Nothing else.",
    why: "The person most likely to be following this is the person who has not done it before, and they are the one who does not know what PO stands for.",
    example: "PO: Purchase Order",
    mistake: "Writing explanations instead of expansions. \"PO: the document purchasing raises to commit spend\" is a paragraph about procurement, not a definition of two letters.",
  },
  {
    name: "Review date and owner",
    what: "When this gets re-checked, and who is accountable for it.",
    why: "Every procedure has a shelf life. An SOP that is quietly wrong is worse than none, because people follow it.",
    example: "Owned by the Financial Controller, reviewed quarterly.",
    mistake: "Leaving it blank, which turns going stale from a visible event into a discovery made by someone doing the wrong thing confidently.",
  },
];

/** Answers the informational half of the "sop format" intent. */
export const FORMAT_FAQS = [
  {
    q: "Is there an official SOP format?",
    a: "No. There is no single standard that dictates SOP layout, and anyone claiming an official format is describing a convention. What is genuinely required is functional: a reader has to know when the procedure applies, who does what, in what order, and what to do at each point where the path forks. ISO 9001 requires documented information to be controlled, identifiable, and approved, but it does not prescribe a layout.",
  },
  {
    q: "What format should an SOP be written in, Word or Excel?",
    a: "Word or an equivalent document format suits procedures, because steps have detail and branches that a spreadsheet cell handles badly. Excel suits checklists where the point is ticking off repeated instances. If you find yourself needing merged cells to fit the text, you wanted a document.",
  },
  {
    q: "How long should an SOP be?",
    a: "As long as the process, and no longer. If it runs past roughly 15 steps, check whether it is actually two procedures joined at a handoff, which is usually the case. Splitting them and linking is better than one document nobody finishes.",
  },
  {
    q: "Do I need every one of the ten parts?",
    a: "The title, trigger, roles, and numbered steps are not optional; without any one of them the document is not followable, and the steps need an explicit ending so a reader knows they are done. Step timing, decision branches, step detail, and definitions apply where the process has them, and most real processes have all four. The description is one sentence of orientation, and the owner and review date are what stop the whole thing silently going stale.",
  },
  {
    q: "Should an SOP include screenshots?",
    a: "For anything performed on a screen, yes, and they are the difference between a procedure people follow and one they skim. The cost is maintenance: screenshots go stale when interfaces change, so they are worth it for stable tools and a liability for ones that change monthly.",
  },
];
