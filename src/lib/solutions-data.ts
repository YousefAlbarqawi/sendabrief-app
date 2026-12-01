/**
 * One page per creation method, at /solutions/[slug].
 *
 * These target input-specific search intent ("turn a meeting into an SOP",
 * "convert a PDF to an SOP") where the query maps exactly onto something the
 * product really does. Every capability, file type, and size limit here is
 * taken from `sendabrief-product.md` and verified against the actual route
 * under `src/app/dashboard/sops/new/`.
 *
 * Array order is the user's stated priority order for the five methods:
 * screen recording, describe it, document, meeting, manual. It drives the
 * on-page ordering everywhere this data is listed.
 *
 * Two claims that must never appear on these pages:
 *  - that only Sendabrief can turn a meeting into an SOP (Whale, Hinto, and
 *    Guidde all do it too)
 *  - any OAuth or "connect your Zoom account" capability. That was built and
 *    then deliberately removed; the meeting page is paste or upload only.
 */

export interface SolutionStep {
  readonly title: string;
  readonly text: string;
}

export interface Solution {
  readonly slug: string;
  /** Short label for nav, cards, and cross-links. */
  readonly label: string;
  /**
   * H1. Keyword-first, then the job in the user's words.
   *
   * These pages now carry the input-specific search intent on their own: the
   * homepage h1 moved to a category claim ("where your SOPs get written,
   * approved, and kept current"), so it no longer answers "screen recording to
   * SOP" or "meeting recording to SOP" for someone landing from search. The
   * matching phrase has to appear here, in the h1 itself, or the visitor's
   * query is never repeated back to them on the page they landed on.
   */
  readonly h1: string;
  readonly metaTitle: string;
  readonly metaDescription: string;
  /** Opening paragraph. Answers "can this tool do the thing I searched for". */
  readonly intro: string;
  /** Concrete constraints: file types, limits, what is and is not captured. */
  readonly specs: ReadonlyArray<string>;
  /** How it works, in the order the user experiences it. */
  readonly steps: ReadonlyArray<SolutionStep>;
  /** When this method is the right one to reach for. */
  readonly bestFor: ReadonlyArray<string>;
  /** Honest limits. Prevents a bounce and pre-empts a refund request. */
  readonly limits: ReadonlyArray<string>;
  readonly faqs: ReadonlyArray<{ readonly q: string; readonly a: string }>;
}

export const SOLUTIONS: ReadonlyArray<Solution> = [
  // 1 ── Screen recording
  {
    slug: "screen-recording-to-sop",
    label: "Screen recording to SOP",
    h1: "Screen recording to SOP: click through it once, get the written procedure",
    metaTitle: "Turn a screen recording into an SOP",
    metaDescription:
      "Every click becomes a numbered step with an annotated screenshot and your narration attached. No video, and PII is redacted in your browser.",
    intro:
      "Install the Sendabrief Chrome extension from the Chrome Web Store, hit record, and do the process once the way you normally would. Every click becomes a numbered step with an annotated screenshot showing exactly what was clicked. Talk while you work and your narration is transcribed and attached to the steps it belongs to, so the screenshots come with the explanation instead of just the pixels.",
    specs: [
      "One annotated screenshot per click, with the clicked element highlighted",
      "No video is ever recorded, so there is nothing to sit through later",
      "Optional live narration, transcribed and matched to the relevant steps",
      "Emails, phone numbers, card numbers, and national insurance or social security numbers are detected and blacked out in the browser, before anything is uploaded",
      "Free on every plan, including the free tier",
      "Installed from the Chrome Web Store, in two clicks, with no account required to try it",
      "Chrome, browser workflows only",
    ],
    steps: [
      { title: "Record", text: "Start the extension and run the process once. No script, no retakes, no narration required if you would rather stay quiet." },
      { title: "Sendabrief structures it", text: "Each click becomes a numbered step with its screenshot. Where you narrated, that speech is cleaned up and attached to the step it describes." },
      { title: "Edit and approve", text: "The draft opens in the normal editor, so you can rename steps, add decision branches, or drop in extra detail, then send it through review like any other SOP." },
    ],
    bestFor: [
      "Software walkthroughs where the exact screen and button matter",
      "Anything you would otherwise explain by screen-sharing on a call",
      "Handing over a tool-specific task to someone who has never opened the tool",
      "Processes that are easier to do than to describe",
    ],
    limits: [
      "Browser only. A process that runs in desktop software will not be captured, and Scribe or Tango handle that case better",
      "Screenshots capture what was clicked, not text you typed into fields",
      "You have to actually run the process once, so it is not the right tool for documenting something you cannot currently perform",
    ],
    faqs: [
      { q: "Does it record video?", a: "No. It captures one still screenshot per click and annotates it, which is why the result is a document you can skim, edit, and translate rather than a recording someone has to watch." },
      { q: "Is my data safe if the screen shows customer information?", a: "Emails, phone numbers, card numbers, and social security or national insurance numbers are detected and blacked out in your browser, before the screenshot is uploaded. The redaction happens locally, not on our servers." },
      { q: "Do I need to pay for the extension?", a: "No. Screen recording capture is free on every plan, including the free tier." },
      { q: "What if I say something wrong while narrating?", a: "Narration is cleaned up before it is attached, with filler words and false starts removed, and every step stays editable afterwards." },
    ],
  },

  // 2 ── Describe it
  {
    slug: "describe-a-process-to-sop",
    label: "Describe the process, typed or spoken",
    h1: "Describe a process start to finish, and get the SOP back structured",
    metaTitle: "Write an SOP from a description",
    metaDescription:
      "Walk through the process in plain English, typed or spoken. Get a numbered SOP with roles, a trigger, and decision branches. Free, no account needed.",
    intro:
      "Walk the process through once, the way you would for someone doing it tomorrow: what sets it off, who picks it up, which tools they work in, what gets approved by whom, and what happens in the cases that are not the happy path. Type it, paste the rough notes you already have, or press the microphone and talk it through. What comes back is a structured procedure, not a tidied-up copy of what you said.",
    specs: [
      "Walk through it in your own words, paste unstructured notes, or record your voice in the browser",
      "Voice is transcribed on the spot, then structured into a procedure",
      "Handles a paragraph or three pages of messy notes, in whatever order it comes out",
      "Names, tools, approvals, and exceptions you mention are carried into the steps rather than generalised away",
      "Output has a trigger, numbered steps, roles, and if/then decision branches",
      "Available on the free plan, and at /try with no account at all",
    ],
    steps: [
      { title: "Walk through it, out loud or in writing", text: "Go through the process end to end. Name the people, the tools, the approvals, and the exceptions, and none of them has to be guessed for you. Out of order, half-finished sentences, and asides are all fine." },
      { title: "Sendabrief structures it", text: "What you described is turned into numbered steps in subject-first active voice, with a trigger, the roles involved, and branching where you mentioned a decision. The specifics you gave stay specific." },
      { title: "Fix what it got wrong", text: "Read it, correct anything off, then save it or send it for review. The draft is fully editable before it becomes a real SOP." },
    ],
    bestFor: [
      "The process that only exists in one person's head, in the detail only they have",
      "Getting it out of someone before they go on leave, in one sitting, without them writing a document",
      "Turning a rambling voice note into something a team can actually follow",
      "Processes with approvals, handoffs, and exceptions that a recording of the screen would not show",
    ],
    limits: [
      "It structures what you tell it and does not invent the rest, so how complete your walkthrough is decides how complete the SOP is. This is deliberate: a confidently invented step is worse than a missing one",
      "Spoken input depends on transcription, so heavy background noise degrades the result",
      "For a click-by-click software walkthrough, the screen recording method produces better steps because it captures the actual screens",
    ],
    faqs: [
      { q: "How much detail do I need to give it?", a: "As much as you would give a new hire on their first day: what triggers the process, who does each part, which tools they use, and what happens in the awkward cases. A single line still produces a draft rather than an error, but it is a generic one, because every specific has to be guessed. The detail you put in is the editing you skip afterwards." },
      { q: "Will it make things up to fill gaps?", a: "It is instructed to structure only what was actually in your input rather than inventing steps. Where a step is professionally implied but you did not state it, it is marked as implied so you can see it was inferred." },
      { q: "Can I just talk instead of typing?", a: "Yes, and for a long process it is usually the faster way in: the same box takes live voice from your microphone, transcribes it, and then structures it. Talking through a procedure end to end takes a couple of minutes and produces far more detail than most people are willing to type." },
      { q: "What should I make sure to cover?", a: "What triggers the process, who does each part by role, the tools and systems they work in, anything that needs approval and from whom, and what happens in the exceptions. Those are the five things people leave out, and each one is a gap you would otherwise fix in the editor." },
      { q: "Can I try this without signing up?", a: "Yes. Go to /try, describe a process, and read the complete SOP before deciding whether to create an account." },
    ],
  },

  // 3 ── Document
  {
    slug: "document-to-sop",
    label: "Document to SOP",
    h1: "Document to SOP: that PDF nobody reads, turned into a real procedure",
    metaTitle: "Convert a PDF or Word doc into an SOP",
    metaDescription:
      "Upload the PDF, Word doc, or deck that half-covers the process. Tables and headings are parsed properly, then extracted into a numbered SOP. Up to 50 MB.",
    intro:
      "Most teams already have something: a policy PDF, an onboarding deck, a Word document someone wrote two years ago that is 60% right. Upload it and Sendabrief parses the real structure, headings, tables, and links included, then extracts the process into a numbered SOP with steps and roles.",
    specs: [
      "PDF, Word (.docx), and PowerPoint (.pptx)",
      "Up to 50 MB per file",
      "Multiple files at once, and each one becomes its own draft",
      "Headings, tables, and links are parsed as structure, not flattened into a wall of text",
      "Images embedded in the document are extracted and offered for placement, never auto-inserted where they might not belong",
    ],
    steps: [
      { title: "Upload", text: "Drop in one file or several. Each becomes a separate draft, so a folder of old process docs can be worked through in one pass." },
      { title: "Sendabrief extracts the process", text: "The document is parsed into structured text, then the procedure inside it is pulled out into numbered steps with a trigger and roles. Prose that is context rather than instruction stays as step detail." },
      { title: "Review against the source", text: "Steps that came from a specific part of the document reference where they came from, so you can check the extraction rather than trusting it." },
    ],
    bestFor: [
      "Modernising documentation that already exists but nobody follows",
      "A policy or compliance PDF that needs to become an actionable procedure",
      "Onboarding decks that describe a process across 40 slides",
      "Consolidating several overlapping documents, one draft at a time",
    ],
    limits: [
      "A document that describes outcomes but never the steps will produce a thin SOP, because there is no procedure in the source to extract",
      "Scanned documents depend on the text being extractable. A photo of a page is not the same as a text PDF",
      "Embedded images are not placed for you. They are extracted and left for you to position, since guessing wrong is worse than leaving it",
      "50 MB per file, so very large decks may need splitting",
    ],
    faqs: [
      { q: "What file types can I upload?", a: "PDF, Word (.docx), and PowerPoint (.pptx), up to 50 MB each. You can upload several at once and each becomes its own draft." },
      { q: "What happens to images in the document?", a: "They are extracted and made available to attach, but never inserted automatically. An image dropped into the wrong step is more confusing than no image, so placement is left to you." },
      { q: "Will it keep tables and lists?", a: "Tables, headings, and links are parsed as real structure rather than being flattened, so the extraction can tell the difference between a heading and a step." },
      { q: "Can it merge several documents into one SOP?", a: "No. Each file becomes its own draft. If you need one procedure from several sources, extract them separately and consolidate in the editor." },
    ],
  },

  // 4 ── Meeting
  {
    slug: "meeting-recording-to-sop",
    label: "Meeting to SOP",
    h1: "Meeting recording to SOP: the call where you explained it already happened",
    metaTitle: "Turn a meeting recording into an SOP",
    metaDescription:
      "Paste the transcript or upload the recording. Sendabrief pulls out the process and leaves the small talk. MP4, MOV, WEBM, MP3, M4A, WAV up to 24 MB.",
    intro:
      "Someone walked the team through the process on a call, and that recording has been sitting unwatched ever since. Paste the transcript, or upload the recording file and Sendabrief transcribes it first. Either way it extracts the procedure that was described and leaves out the scheduling chat, the tangents, and the goodbyes.",
    specs: [
      "Paste a transcript from any source, in any format",
      "Or upload a recording: MP4, MOV, WEBM, MP3, M4A, or WAV, up to 24 MB",
      "Uploaded audio and video are transcribed first, then the process is extracted",
      "Small talk, scheduling, and tangents are left out of the SOP",
      "No account connection required, and none is offered",
    ],
    steps: [
      { title: "Bring the transcript or the file", text: "Most meeting tools will give you a transcript to copy. If you only have the recording, upload it directly and transcription happens for you." },
      { title: "Sendabrief finds the process", text: "The procedure described in the conversation is extracted into numbered steps with roles, a trigger, and decision branches where the discussion covered an if/then." },
      { title: "Review and approve", text: "Conversation is messier than documentation, so read the draft properly. Then send it through the normal review gate before it goes live." },
    ],
    bestFor: [
      "Handover calls before someone leaves or goes on extended leave",
      "The training session you ran once and would rather not run again",
      "A post-incident review where the fix needs to become a documented procedure",
      "Client or vendor calls where a process was agreed and needs writing up",
    ],
    limits: [
      "There is no connected import from Zoom, Google Meet, or Microsoft Teams. Get the transcript or the file from your meeting tool and bring it here",
      "24 MB is a real constraint for a long video. Audio-only is much smaller and transcribes just as well",
      "A conversation that never actually described the steps will not yield a full SOP",
      "Multiple speakers talking over each other reduces transcription quality, which reduces extraction quality",
    ],
    faqs: [
      { q: "Can I connect my Zoom or Google Meet account?", a: "No. There is no OAuth integration with Zoom, Google Meet, or Microsoft Teams. Export the transcript or download the recording from your meeting platform and paste or upload it here." },
      { q: "What file formats and sizes work?", a: "MP4, MOV, WEBM, MP3, M4A, and WAV, up to 24 MB. For a long meeting, an audio-only file is far smaller than video and transcribes equally well." },
      { q: "Will the SOP include the irrelevant parts of the call?", a: "It is built to extract the process and drop the rest, so scheduling talk and tangents should not appear. Because meeting audio is messy, review the draft before approving it." },
      { q: "Is Sendabrief the only tool that does this?", a: "No. Whale has a video-to-guide converter and some smaller AI tools accept meeting recordings too. Where Sendabrief differs is that this is one of five input methods feeding one review and approval pipeline, at a flat price with no per-seat fee." },
    ],
  },

  // 5 ── Manual
  {
    slug: "write-an-sop-manually",
    label: "Write it yourself",
    h1: "Write an SOP by hand: no AI, same review workflow",
    metaTitle: "Write an SOP by hand, no AI",
    metaDescription:
      "No AI involved. Rich text, callouts, inline screenshots, and if/then decision steps, with the same review workflow and version history.",
    intro:
      "Sometimes you know exactly what the SOP should say and you just want to write it. The manual path involves no AI at all: a title and an optional description, trigger, and team assignment opens an empty draft, and you write every step yourself in a proper editor.",
    specs: [
      "Zero AI. Nothing is generated, suggested, or rewritten",
      "Rich text: bold, numbered and bulleted lists, and callout boxes for warnings and exceptions",
      "Inline screenshots and links to related documents",
      "Regular steps and decision steps, where each answer routes to a specific later step",
      "Available on every plan, including the free tier",
    ],
    steps: [
      { title: "Open an empty draft", text: "Give it a title, and optionally a description, a trigger, and a team. That is the whole setup." },
      { title: "Write the steps", text: "Add regular steps, or decision steps that branch. A branch can point forward or backward, which is what makes a rejection and rework loop expressible rather than approximated." },
      { title: "Send it through the same pipeline", text: "Manual SOPs get the same duplicate detection, review and approval gate, version history, and scheduled re-verification as generated ones." },
    ],
    bestFor: [
      "A process you know cold and can write faster than you can explain",
      "Compliance or safety procedures where exact wording matters and nothing should be paraphrased",
      "Correcting or rewriting an SOP that a generated draft got structurally wrong",
      "Teams that want the governance layer without using AI at all",
    ],
    limits: [
      "It is writing, so it takes as long as writing takes. The other four methods exist because that is usually the bottleneck",
      "No AI assistance on this path, by design. If you want a draft to start from, use one of the other methods and edit the result",
    ],
    faqs: [
      { q: "Is any AI involved in the manual path?", a: "None. Nothing is generated, suggested, or rewritten. You write every step." },
      { q: "Can I do if/then branching?", a: "Yes. A decision step asks a question and each answer routes to a specific later step, including an earlier one, which is how a rejection and rework loop is represented properly." },
      { q: "Do manually written SOPs get the review workflow?", a: "Yes. Approval, version history, duplicate detection, and scheduled re-verification all work the same regardless of how the SOP was created." },
      { q: "Is manual writing available on the free plan?", a: "Yes. All five creation methods are available on every plan, including the free one." },
    ],
  },
];

export function getSolution(slug: string): Solution | undefined {
  return SOLUTIONS.find((s) => s.slug === slug);
}
