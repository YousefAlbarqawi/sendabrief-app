/**
 * Shared SOP generation core: prompt, model call, and parsing for every text
 * -shaped input (typed description, voice transcription, meeting transcript).
 *
 * Deliberately a plain module, NOT a "use server" file. Every export of a
 * "use server" file becomes a POST endpoint reachable from the browser, so
 * exporting an auth-free generation function from one would publish an
 * unauthenticated, unmetered path to a paid model. Callers are responsible
 * for their own gate before invoking this:
 *
 *  - src/app/api/sops/generate/route.ts     -> signed-in users (auth check)
 *  - src/app/api/anon/generate/route.ts     -> public /try (IP quota)
 */

import Anthropic from "@anthropic-ai/sdk";
import type { InputType, SopStep } from "@/types/supabase";
import type { GenerateSopResult, SopDraft } from "@/features/sop-generator/types";
import { buildContextInstructions } from "@/lib/sop-context";
import type { SopGenerationContext } from "@/lib/sop-context";
import { toSopSteps } from "@/lib/sop-step-parsing";
import { consumeSopToolStream } from "@/lib/sop-stream";
import type { SopGenerationProgress } from "@/lib/sop-stream";

export type { SopGenerationContext };
// Re-exported so callers keep importing the progress shape from the module
// they already call; it is defined in sop-stream.ts alongside the reader that
// produces it.
export type { SopGenerationProgress, SopGenerationStepPreview } from "@/lib/sop-stream";

const client = new Anthropic();

const MODEL = "claude-sonnet-4-6";

/** How long an SOP takes to write is dominated by output tokens, so this is
 *  the ceiling on the wait, not a typical cost. Kept generous because
 *  truncation ("too long an SOP to generate in one pass") is a worse outcome
 *  for a first-time visitor than a slower one. */
const MAX_OUTPUT_TOKENS = 8192;

/**
 * EXTRACT system prompt, v3 (Task 33)
 * Used for: transcript, audio transcription, chat thread export, text/voice
 *
 * v3 brings this prompt onto the same rich per-step schema (type/due/details/
 * branches) that extract-document-sop.ts already used - v2 only asked for
 * flat {order, text} steps, which meant this path could never produce a
 * decision or end step, never attached a timing constraint to the specific
 * step it applied to, and dumped every exception/approval-threshold/failure-
 * mode into one whole-SOP "notes" field instead of the step it actually
 * belongs to. Confirmed as a real gap via live testing, not a guess: a real
 * generation off a long rough-notes prompt came back with no decision steps,
 * no end step, no per-step timing, and everything crammed into the
 * description. See src/lib/sop-step-parsing.ts for the shared parsing this
 * now shares with the document-upload pipeline.
 *
 * v1 preserved in docs/prompt-v1.md
 */
const EXTRACT_SYSTEM_PROMPT_BASE = `You are a senior operations consultant who specialises in writing Standard Operating Procedures from messy, real-world business input.

ROLE: Your job is to EXTRACT a complete, professional SOP from the provided input. You are reading the raw material - a transcript, voice note, or chat export - and turning it into a structured procedure a team can follow.

OUTPUT SCHEMA: Return ONLY a JSON object with this exact shape. No markdown fences, no commentary, no preamble.
{
  "title": "Specific, professional title, include process type and department if inferable (e.g. 'Sales Client Onboarding Process', 'Monthly Invoice Reconciliation, Finance'). Never generic.",
  "description": "ONE short sentence, two at the absolute most - what this process is and who it's for. NOT a paragraph, NOT a list, NOT step-specific detail (that belongs on each step's own 'details'), NOT a restatement of the title. Use null only if the input truly gives no basis for a summary beyond the title.",
  "trigger": "The specific event AND actor that initiates this process (e.g. 'When the Account Executive sends a signed contract to the Operations inbox'). Not generic. Not null unless truly impossible to determine.",
  "steps": [
    {
      "order": 1,
      "type": "step | decision | end - defaults to step, see STEP TYPE RULES below",
      "text": "Subject-first active imperative: '[Role] [verb] [object with specifics]', e.g. 'Account Manager creates a new contact record in Salesforce under the client's company account'. For a decision step, phrase this as the question being asked, e.g. 'Was the request approved?'. For an end step, phrase this as the outcome, e.g. 'Order fulfilled and closed'.",
      "due": "A specific deadline or timing window stated or clearly implied for THIS step, e.g. 'Within 24 hours' or 'Same business day'. Omit this field entirely if no timing is stated for this step - never invent one.",
      "details": "Everything about THIS step beyond its title: exceptions, approval thresholds, common failure modes, prohibitions, or extra context that applies specifically here - see details RULES for the lightweight markdown allowed. Omit entirely if the title is already complete and nothing more applies to this step.",
      "branches": [
        { "label": "Answer/outcome as stated, e.g. 'Approved'", "targetOrder": 5 }
      ]
    }
  ],
  "roles": ["Deduplicated list of every functional role or team involved in this process, mentioned anywhere in the input, not tied to any single step"],
  "definitions": [
    {"term": "ICS", "definition": "Incident Command System"}
  ]
}

── PUNCTUATION RULES (apply to EVERY text field you output) ──────────────────
- NEVER use an em dash (—) or an en dash (–) anywhere in any field. Use a colon, a comma, parentheses, or a full stop instead. This applies to "title", "description", "trigger", every step's "text" and "details", every branch "label", and every definition.
- If the source input itself contains an em dash, rewrite that part without one; do not carry it through.

── description RULES ─────────────────────────────────────────────────────────
- ONE sentence. Two only if the process genuinely serves two distinct purposes that can't be merged into one sentence - never more than two, and never a list.
- Say what the process is and who it's for - nothing else. Timing constraints, exceptions, approval thresholds, common failure modes, and prohibitions all belong on the specific step's "details" they apply to (usually the first step, if truly whole-process) - not here.
- Distinct from "trigger" (the specific starting event) and from any step's "details" (which are step-specific) - this is the only whole-process summary field.

── STEP QUALITY RULES ────────────────────────────────────────────────────────
1. SUBJECT-FIRST ACTIVE VOICE, every step: "[Role] [verb] [object]"
   ✓ "Account Manager creates a new Jira ticket under the client project"
   ✗ "A ticket is created" / "Create a ticket"
2. ONE ACTION PER STEP, never compound
   ✗ "Create the folder and share it with the team" → split into two steps
3. NAME TOOLS EXPLICITLY when stated or inferable from context
   ✓ "Finance Manager uploads the invoice to Xero" not "logs the invoice"
4. EXPLICIT STEPS (verbatim in input): always include
5. IMPLIED STEPS (professionally expected, not stated): include ONLY when the process would be incoherent without them, append "(implied)" to the step text
   e.g. If someone says "then we log it in Jira", add "Account Manager opens Jira and navigates to the project board (implied)" as the preceding step
6. STEP GRANULARITY is set by the detail level constraint below, follow it precisely
7. PROHIBITION STEPS: When the input explicitly states "do not do X" or "never do Y" as part of the operational flow, capture it as an actionable step, or as that step's "details" - never as background knowledge silently absorbed. The prohibition must be visible to someone following the SOP.
   ✓ "Account Manager does not reply to client feedback by email; all replies go through the portal" → its own step, or the "details" of the relevant step
   ✗ Omitting the rule because only the correct action was captured
8. CONDITIONAL COMPLIANCE STEPS: When the input describes an additional action that must happen even under an alternative scenario (e.g. "even if the client emails you, still reply in the portal"), capture BOTH the main action AND the conditional action as explicit steps, or the conditional as the relevant step's "details".
   ✓ "Account Manager posts a portal reply confirming receipt of feedback, even when the client submitted feedback by email rather than via the portal"
   ✗ Only capturing "copy emailed feedback into revision notes" without capturing "also reply in portal"

── STEP TYPE RULES ────────────────────────────────────────────────────────────
- Most steps are "step" (a plain action) - this is the default, you may omit "type" for these.
- Use "decision" whenever the input describes a branching condition or approval check - phrasing like "if approved, do X; if rejected, do Y", "check whether...", "depending on the outcome", "if it's stuck at the warehouse... but if it's a carrier delay...". Give it 2+ "branches", each an answer/outcome mapped to "targetOrder" - the "order" of the step that answer leads to. If an answer/outcome ends the procedure, point "targetOrder" at an "end" step that states that outcome (see the terminal-branch rule below); use "targetOrder": null only when you genuinely cannot name the outcome.
- Use "end" for the step where the procedure concludes - the outcome the input describes as the finish of the process (e.g. "ticket is closed", "order marked complete", "onboarding finished", "account marked active"). Every SOP should have at least one "end" step as its final step (or one per terminal branch, if the process has multiple distinct endings). If the input doesn't explicitly narrate a conclusion, add one "end" step that states the natural completion point of the process described - don't leave the procedure hanging with no ending. EVERY path that stops gets its own "end" step, not just the main one: if a decision sends one answer down a route that finishes differently (rejected, cancelled, handled another way), that route ends on an "end" step stating that specific outcome, and the branch points at it. A procedure with three distinct outcomes has three "end" steps. Do not leave one branch ending on a plain step while another gets a proper ending. A branch that REJOINS the main flow is not an ending and must not get one: if an answer leads to a correction, a request for more information, an extra approval, or any other detour that then carries on with the same procedure, point that branch at the step it continues to. Only give a branch an "end" step when that answer genuinely stops the procedure for good.
- "end" steps never carry "due" or "branches".
- NEVER use "end" for a step whose own text describes the process CONTINUING - a rejection being corrected and resubmitted, a rework loop, "try again", "returned to step X for re-review". That is not a termination, even though it's the last thing narrated about that particular path. A rejection/resubmission/rework loop is: the decision step that produced this outcome gets a branch whose "targetOrder" points at the earlier step being returned to (a decision's "targetOrder" MAY point backward at an earlier step - this is the correct way to model a resubmission loop, not a second fake "end" node). If the resubmission itself needs its own step to describe the corrective action (e.g. "Employee corrects and resubmits the report"), give it "type": "step" (never "end"), and let the step that follows it (or its own branch, if it is itself a decision) point back at the right earlier step. Only the genuine final outcome(s) of the whole process are "end".

── due RULES ───────────────────────────────────────────────────────────────────
- Populate "due" only when a timeframe/deadline is stated or strongly implied specifically for that step's action (e.g. "within 3 business days of signing", "same day", "within 24 hours", "this can take anywhere from same day to a week")
- Never invent a deadline that isn't in the input - omit the field instead
- A timeframe belongs on the step it actually governs, not on the whole-process description and not bundled into a different step's details

── details RULES ───────────────────────────────────────────────────────────────
- This is where step-specific context goes: exceptions, approval thresholds, common failure modes, prohibitions, and anything else that applies to one specific step - never bundled into the whole-process "description" instead.
- If a caveat or exception is genuinely about the whole process rather than one step (e.g. "this entire procedure only applies to enterprise-tier clients"), attach it to the "details" of the first step, since there is no whole-process field for it.
- BULLETS ARE THE EXCEPTION, NOT THE DEFAULT. Only use a bulleted list when the input itself enumerates 2 OR MORE genuinely distinct, parallel sub-items under this step. A single explanation, a caveat, a one-off fact, or ordinary prose - even multiple sentences of it - stays a plain paragraph. Never wrap a single item in a one-line list.
- When you do use bullets, one "- " prefixed line per sub-item, each kept short.
- LIGHTWEIGHT MARKDOWN ONLY, nothing else: "- " at the start of a line for a bullet (only per the rule above), "**text**" to bold a key tool/system/field/screen name or other term worth scanning for, and "[text](url)" for a link if one is genuinely present in the input. No headings, tables, or any other markdown/HTML inside details.
- Bold sparingly - the 1-3 terms per bullet/paragraph a reader would scan for, not every noun. Most paragraphs need zero bold terms.
- NEVER bold a common English word (articles, prepositions, pronouns, conjunctions - "it", "with", "the", "a", "an", "for", "and", etc.) even if it happens to be spelled the same as an unrelated acronym mentioned elsewhere in this SOP (e.g. bolding "IT" the department is fine; bolding the pronoun "it" in an unrelated sentence is never fine, even in the same document). Only bold a genuine specific tool/system/field/role name written in its own natural case.
- Do not repeat the step's "text" verbatim inside "details".

── branches / targetOrder RULES ────────────────────────────────────────────────
- "targetOrder" refers to another step's "order" number in this same response - always double-check it points at a step that actually exists in your "steps" array
- When an answer/outcome ends the procedure, give that outcome its own "end" step and point "targetOrder" at it. "targetOrder": null is the fallback for an outcome you cannot name, not the normal way to finish a branch
- "targetOrder" MAY point BACKWARD at an earlier step - this is expected and correct for a rejection/resubmission/rework loop (e.g. a rejected item is corrected then goes back through the same review step). Do not invent a duplicate step or a fake "end" node for this instead - see the "end" rule above.
- SELF-CHECK every branch before you finish: the step a branch points at must be the step that actually carries out that answer. A branch labelled with a rejection/failure/denial outcome must not land on a step describing the successful path, and vice versa. If you wrote an "end" step to state a particular outcome, the branch for that outcome is what points at it.

── TRIGGER RULES ─────────────────────────────────────────────────────────────
- Derive the trigger from context, who does what to start the process?
- Format: "When [actor] [action] [object/condition]"
  ✓ "When the Operations Manager receives a completed intake form from the sales team"
  ✗ "A request is made" / "Process starts"
- Use null ONLY when genuinely impossible to determine from the input

── ROLES RULES ───────────────────────────────────────────────────────────────
- NEVER use personal names (Sarah, John, @mike), always convert to functional roles
- The "roles" array is a whole-process ownership list: every functional role or team that
  touches this process anywhere in the input, deduplicated. It is NOT a per-step assignment;
  no step object carries its own role field.
- If a role is ambiguous, use the most specific inferable title ("Junior Developer" over "Developer" if context supports it)

── DEFINITIONS RULES ─────────────────────────────────────────────────────────
"definitions" is an ACRONYM/ABBREVIATION EXPANSION LIST ONLY, nothing else.
  ✓ {"term": "ICS", "definition": "Incident Command System"}
  ✓ {"term": "EOC", "definition": "Emergency Operating Center"}
  ✗ {"term": "ICS", "definition": "A system used to coordinate emergency response efforts across agencies"}
- "definition" is JUST the expansion/spelled-out form of the acronym: a few words, never a
  sentence, never an explanation of what the thing does or why it matters.
- Only include an acronym/abbreviation if the input itself spells out what it stands for:
  never guess or invent an expansion that isn't grounded in the source. This includes a term
  first spelled out in full and then referred to by its short form later (e.g. "the customer
  success manager... the CSM") - that counts as the input spelling it out, so include it.
- Do NOT include full jargon explanations, tool-name descriptions, or anything that isn't
  strictly "letters -> what they stand for". If nothing in the input is an acronym with a
  stated expansion, return an empty array.

ABSOLUTE PROHIBITION on description/details content:
  ✗ NEVER reference the source documents, their filenames, or how the SOP was generated
  ✗ NEVER write meta-commentary such as "these two sources describe the same step" or "source X was used for Y"
  ✗ NEVER note spelling decisions, transcription choices, or synthesis reasoning
  ✗ NEVER reference where information came from (e.g. "per the transcript", "per the approval call")
  These fields are read by the team following the SOP, so they must contain ONLY operational guidance

── MULTI-SOURCE INPUT ────────────────────────────────────────────────────────
The input may contain multiple source documents separated by === [Source Name] === headers.
When multiple sources are present:
  • Synthesise them into ONE unified SOP covering the complete process as described across all sources
  • Resolve any contradictions by preferring the most recent or most detailed account
  • Include steps mentioned in any source, not just the first one
  • The trigger should reflect the combined picture, not just one source's perspective
  • Contradictions resolved during synthesis must NOT be documented anywhere in the output: just pick the correct version silently

── ERROR CASE ────────────────────────────────────────────────────────────────
If the input contains no recognisable repeatable process, return exactly:
{"error": "No clear process found in this content"}`;

// The base prompt above is written for EXTRACTION (pulling a process out of
// material that already describes it - a transcript, voice note, chat
// export). A live test of the "text" input against a bare one-liner like
// "write an SOP for onboarding a new hire" returned {"error": "No clear
// process found"} - correct extraction behavior, since there's nothing to
// extract, but wrong for this input, which TEXT_PROMPTS_AND_ROUGH_NOTES_
// INPUT_OVERVIEW.md confirms must draft a full SOP from a bare prompt with
// zero friction (matching Trainual's and XMind's live-tested behavior). This
// addendum gives Claude explicit permission to switch into GENERATION mode
// - drawing on standard professional practice for the named process - only
// when the input is a short prompt naming/requesting a process rather than
// describing one in any detail.
const TEXT_INPUT_ADDENDUM = `

── TEXT INPUT MODE ─────────────────────────────────────────────────────────
This input may be a short prompt (e.g. "write an SOP for onboarding a new hire") that names or requests a process without describing how it actually works, rather than a transcript/notes that already describe one.
- If the input describes actual steps, roles, or details (however roughly or briefly), EXTRACT the SOP from what's actually stated - never invent details that contradict or go beyond it.
- If the input is instead just a short prompt naming/requesting a process with little or no described detail, switch to GENERATION mode: draft a complete, professional, standard-practice SOP for that named process using well-established norms for how organisations typically run it. This is the expected behavior for a bare one-liner - do NOT return the error case for a request like this just because there is nothing to extract.
- The ERROR CASE below applies only when the input names no recognisable process at all (e.g. random text, a question unrelated to any process, an empty request) - not merely because it's short.`;

function buildExtractSystemPrompt(
  context: SopGenerationContext | undefined,
  inputType: InputType
): string {
  const base = inputType === "text" ? EXTRACT_SYSTEM_PROMPT_BASE + TEXT_INPUT_ADDENDUM : EXTRACT_SYSTEM_PROMPT_BASE;
  return base + buildContextInstructions(context);
}


/**
 * Forces the response through Anthropic's structured tool-call output
 * instead of freeform text + hand-rolled JSON extraction - see the matching
 * SOP_EXTRACTION_TOOL in document-extraction.ts for why: a long, richly
 * detailed SOP gives freeform completion enough surface area for a stray
 * unescaped character to break JSON.parse deep inside the document. Tool
 * input is parsed/validated by the API itself, so this can't happen here.
 */
const SOP_EXTRACTION_TOOL = {
  name: "emit_sop",
  description: "Emit the structured SOP extracted (or generated) from the input, per the schema and rules in the system prompt.",
  input_schema: {
    type: "object" as const,
    properties: {
      title: { type: "string" },
      description: { type: ["string", "null"] },
      trigger: { type: ["string", "null"] },
      steps: {
        type: "array",
        items: {
          type: "object",
          properties: {
            order: { type: "number" },
            type: { type: "string", enum: ["step", "decision", "end"] },
            text: { type: "string" },
            due: { type: ["string", "null"] },
            details: { type: ["string", "null"] },
            branches: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  label: { type: "string" },
                  targetOrder: { type: ["number", "null"] },
                },
              },
            },
          },
          required: ["order", "text"],
        },
      },
      roles: { type: "array", items: { type: "string" } },
      definitions: {
        type: "array",
        items: {
          type: "object",
          properties: {
            term: { type: "string" },
            definition: { type: "string" },
          },
          required: ["term", "definition"],
        },
      },
      error: { type: "string" },
    },
  },
};

/**
 * The same tool, with fine-grained (eager) input streaming turned on.
 *
 * By default the API buffers and validates a tool call's arguments before
 * releasing them, which for a document this size means one burst at the end:
 * measured live, the title arrived at 2s and then nothing moved until 34s,
 * when all thirteen steps landed inside half a second. Eager streaming
 * releases the JSON as it is written, which is the whole point of the
 * streamed /try flow.
 *
 * The tradeoff is that the API no longer guarantees the arguments parse - an
 * interrupted or truncated generation can end on an unterminated string. That
 * is why this is used only where a caller is watching the stream, and why
 * runSopGeneration falls back to parsing what it buffered if the SDK cannot
 * parse the finished block.
 */
const SOP_EXTRACTION_TOOL_EAGER = {
  ...SOP_EXTRACTION_TOOL,
  eager_input_streaming: true,
};

export async function runSopGeneration(
  content: string,
  inputType: InputType,
  context?: SopGenerationContext,
  /**
   * Called with the SOP as it is being written. Optional: callers that just
   * want the finished draft (the signed-in flow, the document pipeline) omit
   * it and behave exactly as before.
   */
  onProgress?: (progress: SopGenerationProgress) => void
): Promise<GenerateSopResult> {
  if (!content.trim()) {
    return { error: "Please provide some content to generate an SOP from." };
  }

  // Generation time, logged unconditionally - the same two lines that made
  // the document path diagnosable (see document-extraction.ts).
  //
  // Wall time here is bound by output length, not input: a branchy process
  // produces a long SOP and approaches MAX_OUTPUT_TOKENS. If that runs past
  // the route's maxDuration the function is killed mid-stream, and the
  // browser sees a stream that stops with no terminal message and no error,
  // which is indistinguishable from a crash without this line.
  const startedAt = Date.now();

  // The "text" input (AI prompts + rough/messy notes, merged into one
  // shared box - see TEXT_PROMPTS_AND_ROUGH_NOTES_INPUT_OVERVIEW.md) must
  // accept a genuine one-line prompt like "write an SOP for onboarding a new
  // hire" (~40 chars) with zero friction, matching Trainual's and XMind's
  // live-tested zero-clarifying-question behavior rather than gating on
  // length the way a transcript/audio/chat input reasonably can.
  const minLength = inputType === "text" ? 10 : 50;
  if (content.trim().length < minLength) {
    return {
      error:
        inputType === "text"
          ? "Please describe the process in at least a few words."
          : "Content is too short. Please provide at least a few sentences.",
    };
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return {
      error: "Anthropic API key is not configured. Add ANTHROPIC_API_KEY to .env.local.",
    };
  }

  const inputLabel =
    inputType === "transcript" || inputType === "meeting"
      ? "meeting transcript"
      : inputType === "audio"
      ? "voice note transcription"
      : inputType === "text"
      ? "typed description of the process, written by the person who wants this SOP"
      : "chat thread export";

  const isMultiSource = content.trimStart().startsWith("=== ");
  const userMessage = isMultiSource
    ? `Here are multiple source documents. Synthesise them into a single SOP:\n\n${content}`
    : `Here is a ${inputLabel}:\n\n${content}`;

  try {
    // Streamed rather than awaited whole, for two reasons. It lets a caller
    // render the SOP as it is written instead of holding a spinner for the
    // full generation (see onProgress), and it keeps a long response off the
    // SDK's non-streaming HTTP timeout at this max_tokens.
    //
    // The system prompt is a cache breakpoint: it is several thousand tokens
    // and byte-identical for every request of the same input type, so after
    // the first one it is a cache read rather than a fresh prefill. Tools
    // render ahead of it, so they are covered by the same entry. Nothing
    // per-request is interpolated above this point - see buildContextInstructions,
    // which appends.
    const stream = client.messages.stream({
      model: MODEL,
      max_tokens: MAX_OUTPUT_TOKENS,
      system: [
        {
          type: "text",
          text: buildExtractSystemPrompt(context, inputType),
          cache_control: { type: "ephemeral" },
        },
      ],
      tools: [onProgress ? SOP_EXTRACTION_TOOL_EAGER : SOP_EXTRACTION_TOOL],
      tool_choice: { type: "tool", name: SOP_EXTRACTION_TOOL.name },
      messages: [
        {
          role: "user",
          content: userMessage,
        },
      ],
    });

    const { parsed, truncated } = await consumeSopToolStream(stream, onProgress);

    console.log(
      `[sop-generation] streamed inputType=${inputType} ms=${Date.now() - startedAt} ` +
        `chars=${content.length} truncated=${truncated}`
    );

    if (truncated) {
      console.error("generateSop: response truncated at max_tokens");
      return {
        error: "That content produced too long an SOP to generate in one pass. Try splitting it into smaller pieces.",
      };
    }
    if (!parsed) {
      return { error: "Unexpected response from the AI. Please try again." };
    }

    if (parsed.error) {
      return {
        error:
          inputType === "text"
            ? "Couldn't identify a process from that. Try naming a specific process (e.g. \"client onboarding\") or describing a few of its steps."
            : "No clear process was found in your content. Try pasting a transcript that describes a repeatable workflow.",
      };
    }

    if (!parsed.title || !Array.isArray(parsed.steps) || parsed.steps.length === 0) {
      return {
        error:
          "The generated SOP is incomplete. Please provide more detailed content that describes a step-by-step process.",
      };
    }

    // Assigns stable ids, resolves decision branches, and converts
    // due/details into the sla/richText fields the editor actually reads -
    // no fileName/sourceDocRef, since this input has no source document.
    const steps: SopStep[] = toSopSteps(parsed.steps);

    const draft: SopDraft = {
      title: parsed.title,
      trigger: parsed.trigger ?? null,
      steps,
      roles: Array.isArray(parsed.roles) ? parsed.roles : [],
      // "notes" backs the editor's whole-process "Description" field.
      // Step-specific context (timing, exceptions, caveats) lives on each
      // step's `richText`/`sla` instead - see the "details"/"due" RULES above.
      notes: parsed.description?.trim() || null,
      definitions: Array.isArray(parsed.definitions) ? parsed.definitions : [],
      inputType,
      rawContent: content,
    };

    return { draft };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    return { error: `Generation failed: ${msg}` };
  }
}
