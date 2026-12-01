/**
 * Shared document -> SOP extraction core (parser + prompt + parsing).
 *
 * Callers gate their own access before invoking this:
 *  - src/app/api/sops/document/route.ts -> signed-in users (auth check)
 *  - src/app/api/anon/document/route.ts -> public /try (IP quota)
 */

import Anthropic from "@anthropic-ai/sdk";
import type { InputType, SopStep } from "@/types/supabase";
import type { GenerateSopResult, SopDraft } from "@/features/sop-generator/types";
import { parsePdfToStructuredText } from "@/lib/document-parsers/pdf";
import {
  MAX_EXTRACTED_IMAGES,
  MAX_EXTRACTED_IMAGE_BYTES,
  type ImageTruncation,
} from "@/lib/document-parsers/upload-media";
import { parseDocxToStructuredText } from "@/lib/document-parsers/docx";
import { parsePptxToStructuredText } from "@/lib/document-parsers/pptx";
import { toSopSteps } from "@/lib/sop-step-parsing";
import { consumeSopToolStream } from "@/lib/sop-stream";
import { stripJsonbUnsafeString } from "@/lib/jsonb-safe";
import type { SopGenerationProgress } from "@/lib/sop-stream";

const client = new Anthropic();

/**
 * Document upload EXTRACT system prompt.
 *
 * Distinct from generate-sop.ts's EXTRACT_SYSTEM_PROMPT_BASE (used for
 * transcript/audio/chat) because this input carries source structure
 * (headings, lists, tables, page/slide markers, inline image markers) that
 * needs to be preserved into steps and mapped to `sourceDocRef`/
 * `extractedMediaUrl` - a shape the shared prompt doesn't ask for.
 */
const DOCUMENT_EXTRACT_SYSTEM_PROMPT_BASE = `You are a senior operations consultant who specialises in turning existing business documents (old policy PDFs, Word docs, PowerPoint decks) into Standard Operating Procedures.

ROLE: The input is structured, extracted text from a single uploaded document. It may contain:
- "=== Page N ===" or "=== Slide N ===" markers showing where content came from in the source file
- "## " or "# " prefixed lines marking detected headings/section titles or slide titles
- "- " prefixed lines marking list items
- "| cell | cell |" pipe-delimited lines marking table rows
- "[text](url)" markdown marking a real hyperlink that appeared in the source at that position

Your job is to turn this into a structured, professional SOP - preserving the document's own structure wherever it exists (headings become logical groupings of steps, numbered/bulleted lists become numbered steps, tables are preserved as descriptive step content). Any images embedded in the source document are handled separately by the caller and are not part of this text - do not reference or invent images.

FALLBACK: If the document has no clean heading/list structure at all (e.g. flowing prose paragraphs with no headings or lists), fall back to inferring reasonable step breaks from the prose the same way you would from a meeting transcript - identify the sequence of actions described and break them into discrete steps. Do not fabricate structure that isn't there; just don't produce one giant unusable step either.

OUTPUT SCHEMA: Return ONLY a JSON object with this exact shape. No markdown fences, no commentary, no preamble.
{
  "title": "Specific, professional title, include process type and department if inferable. Never generic.",
  "description": "ONE short sentence, two at the absolute most - what this process is and who it's for. NOT a paragraph, NOT a list, NOT step-specific detail (that belongs on each step's own 'details'), NOT a restatement of the title. Use null only if the document truly gives no basis for a summary beyond the title.",
  "trigger": "The specific event AND actor that initiates this process. Not generic. Use null only if genuinely impossible to determine.",
  "steps": [
    {
      "order": 1,
      "type": "step | decision | end - defaults to step, see STEP TYPE RULES below",
      "text": "A short imperative title, close to the source's own heading/list wording - see STEP QUALITY RULES. For a decision step, phrase this as the question being asked, e.g. 'Was the request approved?'. For an end step, phrase this as the outcome, e.g. 'Order fulfilled and closed'.",
      "due": "A specific deadline or timing window stated or clearly implied for THIS step, e.g. 'Within 24 hours' or 'Same business day'. Omit this field entirely if no timing is stated for this step - never invent one.",
      "details": "Everything the source states about this step beyond its title, in the source's own structure - see details RULES for the lightweight markdown allowed. Omit entirely if the title is already complete and nothing more is stated for this step.",
      "branches": [
        { "label": "Answer/outcome as stated, e.g. 'Approved'", "targetOrder": 5 }
      ],
      "sourceDocRef": { "page": 3 }
    }
  ],
  "roles": ["Deduplicated list of every functional role or team involved in this process, mentioned anywhere in the document - not tied to any single step"],
  "definitions": [
    {"term": "ICS", "definition": "Incident Command System"}
  ]
}

── PUNCTUATION RULES (apply to EVERY text field you output) ──────────────────
- NEVER use an em dash (—) or an en dash (–) anywhere in any field. Use a colon, a comma, parentheses, or a full stop instead. This applies to "title", "description", "trigger", every step's "text" and "details", every branch "label", and every definition.
- If the source document itself contains an em dash, rewrite that part without one; do not carry it through.

── description RULES ─────────────────────────────────────────────────────────
- ONE sentence. Two only if the process genuinely serves two distinct purposes that can't be merged into one sentence - never more than two, and never a list.
- Say what the process is and who it's for - nothing else. Scope caveats, "when it applies" nuance, and anything longer belongs on a step's "details" (usually the first step), not here.
- Never mention the source document, its filename, headings, or how the SOP was generated.
- Distinct from "trigger" (the specific starting event) and from any step's "details" (which are step-specific) - this is the only whole-process summary field.

── CONCISENESS RULES (applies to title, details, description - everywhere) ────
- Cut filler and hedging words entirely - they add length, not meaning. Banned: "in order to", "simply", "just", "please note that", "please ensure", "make sure to", "be sure to", "it is important to", "you will need to", "you should", "basically", "essentially", "generally speaking", "in this step", "as part of this process".
- Use the shortest accurate verb: "Configure" not "Proceed to configure" or "Go ahead and configure"; "Register" not "Make sure to register".
- If a word can be deleted without losing information, delete it. Every word in a title or bullet must earn its place.
- This is about deleting padding, not deleting content - a genuine caveat, exception, or number from the source is never filler and must stay.

── STEP QUALITY RULES ────────────────────────────────────────────────────────
Bias heavily toward FEWER, SIMPLER steps that mirror the document's own structure - do not over-split. This is the most important rule in this prompt.
1. ONE STEP PER SOURCE HEADING/SECTION is the default. If a "## " heading introduces a cluster of related sub-actions (a bulleted list, a set of configuration options, several related instructions), that whole cluster is usually ONE step, with the sub-actions preserved as a bulleted "details" list - not exploded into one step per bullet.
2. Only give something its OWN separate step when it is a genuinely distinct action with its own timing, approval, or handoff to a different role than the step around it - not merely because the source used a new sentence or bullet.
3. TITLE LENGTH: as short as the CONCISENESS RULES above allow, close to the source's own heading or lead phrase (e.g. a heading "Configure Account Settings" becomes the title "Configure account settings", not an expanded sentence). Only prefix with "[Role]" when the source names a specific actor that differs from the process's default actor established elsewhere - don't mechanically restate the role on every single step.
4. NAME TOOLS EXPLICITLY when stated or inferable.
5. Preserve the DOCUMENT'S ORDER - don't reorder sections/slides/pages unless the source itself is clearly out of order.

── STEP TYPE RULES ────────────────────────────────────────────────────────────
- Most steps are "step" (a plain action) - this is the default, you may omit "type" for these.
- Use "decision" whenever the source describes a branching condition or approval check - phrasing like "if approved, do X; if rejected, do Y", "check whether...", "depending on the outcome". Give it 2+ "branches", each an answer/outcome mapped to "targetOrder" - the "order" of the step that answer leads to. If an answer/outcome ends the procedure, point "targetOrder" at an "end" step that states that outcome (see the terminal-branch rule below); use "targetOrder": null only when you genuinely cannot name the outcome.
- Use "end" for the step where the procedure concludes - the outcome the source describes as the finish of the process (e.g. "ticket is closed", "order marked complete", "onboarding finished"). Every SOP should have at least one "end" step as its final step (or one per terminal branch, if the process has multiple distinct endings). If the source doesn't explicitly narrate a conclusion, add one "end" step that states the natural completion point of the process described - don't leave the procedure hanging with no ending. EVERY path that stops gets its own "end" step, not just the main one: if a decision sends one answer down a route that finishes differently (rejected, cancelled, handled another way), that route ends on an "end" step stating that specific outcome, and the branch points at it. A procedure with three distinct outcomes has three "end" steps. Do not leave one branch ending on a plain step while another gets a proper ending. A branch that REJOINS the main flow is not an ending and must not get one: if an answer leads to a correction, a request for more information, an extra approval, or any other detour that then carries on with the same procedure, point that branch at the step it continues to. Only give a branch an "end" step when that answer genuinely stops the procedure for good.
- "end" steps never carry "due" or "branches".
- NEVER use "end" for a step whose own text describes the process CONTINUING - a rejection being corrected and resubmitted, a rework loop, "try again", "returned to step X for re-review". That is not a termination, even though it's the last thing narrated about that particular path. A rejection/resubmission/rework loop is: the decision step that produced this outcome gets a branch whose "targetOrder" points at the earlier step being returned to (a decision's "targetOrder" MAY point backward at an earlier step - this is the correct way to model a resubmission loop, not a second fake "end" node). If the resubmission itself needs its own step to describe the corrective action, give it "type": "step" (never "end"), and let the step that follows it (or its own branch, if it is itself a decision) point back at the right earlier step. Only the genuine final outcome(s) of the whole process are "end".

── due RULES ───────────────────────────────────────────────────────────────────
- Populate "due" only when a timeframe/deadline is stated or strongly implied specifically for that step's action (e.g. "must be actioned within 24 hours", "same day", "by end of week", "within 2 business days of receipt")
- Never invent a deadline that isn't in the source - omit the field instead

── details RULES ───────────────────────────────────────────────────────────────
- This is where step-specific context goes: what used to get lumped into a whole-document "notes" summary now belongs on the individual step it actually applies to. If a timing rule, approval threshold, common failure mode, or exception applies to one specific step, put it in that step's "details", not anywhere else.
- If a caveat or exception is genuinely about the whole process rather than one step (e.g. "this entire procedure only applies to enterprise-tier clients"), attach it to the "details" of the first step, since there is no whole-document field for it anymore.
- BULLETS ARE THE EXCEPTION, NOT THE DEFAULT. Only use a bulleted list when the source itself enumerates 2 OR MORE genuinely distinct, parallel sub-items (a list of settings, a list of options, a list of fields) under this step. A single explanation, a caveat, a one-off fact, or ordinary prose - even multiple sentences of it - stays a plain paragraph. Never wrap a single item in a one-line list, and never split a plain explanatory sentence into fake bullets just to look scannable.
- When you do use bullets, one "- " prefixed line per sub-item, each kept short.
- LINKS: if a "[text](url)" marker from the input is adjacent to or part of this step's content, carry it into "details" VERBATIM, at the point it's referenced - never drop a real link, never invent one, never alter the url. If the source names something (e.g. "the Zoom App Marketplace") without a link marker next to it, do not fabricate one - plain text only for that mention.
- LIGHTWEIGHT MARKDOWN ONLY, nothing else: "- " at the start of a line for a bullet (only per the rule above), "**text**" to bold a key tool/system/field/screen name or other term worth scanning for, and "[text](url)" for a link carried over per the LINKS rule above. No headings, tables, or any other markdown/HTML inside details.
- Bold sparingly - the 1-3 terms per bullet/paragraph a reader would scan for, not every noun. Most paragraphs need zero bold terms.
- NEVER bold a common English word (articles, prepositions, pronouns, conjunctions - "it", "with", "the", "a", "an", "for", "and", etc.) even if it happens to be spelled the same as an unrelated acronym mentioned elsewhere in this SOP (e.g. bolding "IT" the department is fine; bolding the pronoun "it" in an unrelated sentence is never fine, even in the same document). Only bold a genuine specific tool/system/field/role name written in its own natural case.
- Do not repeat the step's "text" verbatim inside "details".
- EXAMPLE (bulleted case - 4 parallel sub-items in the source): given a source section headed "Configure Account Settings" listing several distinct settings: title = "Configure account settings"; details =
"- Configure **Network Firewall** or **Proxy Server** settings
- Define **User Roles** and **User Groups**
- Add **Managed Domains** (Business, Education, and API Plans only)
- Complete the **Zoom Rooms Quick Start Guide** if Zoom Rooms are in scope"
- EXAMPLE (plain-paragraph case - this is the more common case): given a source section headed "Attend Administrator Training" with one explanatory sentence: title = "Attend administrator training"; details = "A free 60-minute training hosted by the **Zoom Training Team** covers the basics for configuring a new Zoom account. Register for a live session or watch a recording before making any account changes." - note: no bullets here, because there is nothing enumerable to list, just prose.
- EXAMPLE (link case): given input text "Download the client from [zoom.us/download](https://zoom.us/download)." next to this step's content: details = "Download the client from [zoom.us/download](https://zoom.us/download)." - the link is carried over exactly as it appeared, not reworded or dropped.

── branches / targetOrder RULES ────────────────────────────────────────────────
- "targetOrder" refers to another step's "order" number in this same response - always double-check it points at a step that actually exists in your "steps" array
- When an answer/outcome ends the procedure, give that outcome its own "end" step and point "targetOrder" at it. "targetOrder": null is the fallback for an outcome you cannot name, not the normal way to finish a branch
- "targetOrder" MAY point BACKWARD at an earlier step - this is expected and correct for a rejection/resubmission/rework loop (e.g. a rejected item is corrected then goes back through the same review step). Do not invent a duplicate step or a fake "end" node for this instead - see the "end" rule above.
- SELF-CHECK every branch before you finish: the step a branch points at must be the step that actually carries out that answer. A branch labelled with a rejection/failure/denial outcome must not land on a step describing the successful path, and vice versa. If you wrote an "end" step to state a particular outcome, the branch for that outcome is what points at it.

── sourceDocRef RULES ─────────────────────────────────────────────────────────
- Include "sourceDocRef": { "page": N } (from "=== Page N ===") or { "section": "Slide N" } (from "=== Slide N ===") on a step ONLY when you can confidently trace it to a specific page/slide marker in the input
- Omit sourceDocRef entirely rather than guessing
- Never invent a fileName - the caller fills that in separately

── TRIGGER RULES ─────────────────────────────────────────────────────────────
- Derive the trigger from context: who does what to start the process?
- Use null ONLY when genuinely impossible to determine

── ROLES RULES ───────────────────────────────────────────────────────────────
- NEVER use personal names, always convert to functional roles
- The "roles" array is a whole-process ownership list, not a per-step assignment - no step
  object carries its own role field

── DEFINITIONS RULES ─────────────────────────────────────────────────────────
"definitions" is an ACRONYM/ABBREVIATION EXPANSION LIST ONLY - nothing else.
  - {"term": "ICS", "definition": "Incident Command System"} - correct
  - {"term": "EOC", "definition": "Emergency Operating Center"} - correct
  - {"term": "ICS", "definition": "A system used to coordinate emergency response efforts across agencies"} - WRONG, too long
"definition" is JUST the expansion/spelled-out form of the acronym - a few words, never a
sentence, never an explanation of what the thing does or why it matters.
Only include an acronym/abbreviation if the document itself spells out what it stands for -
never guess or invent an expansion that isn't grounded in the source.
Do NOT include full jargon explanations, tool-name descriptions, or anything that isn't
strictly "letters -> what they stand for". If nothing in the document is an acronym with a
stated expansion, return an empty array.

── ERROR CASE ────────────────────────────────────────────────────────────────
If the input contains no recognisable repeatable process at all (e.g. it's a resume, a marketing brochure, a contract with no procedural content), return exactly:
{"error": "No clear process found in this document"}`;


/**
 * Forces the response through Anthropic's structured tool-call output
 * instead of freeform text + hand-rolled JSON extraction. A long, richly
 * detailed SOP (many steps, bold/link markdown inside "details") gave the
 * old text-completion path enough surface area for the model to emit a
 * stray unescaped quote or similar, which broke JSON.parse deep inside the
 * document (see "extractDocumentSop: failed to parse Claude response").
 * Tool-call input is parsed/validated by the API itself, so this class of
 * failure can't happen here anymore.
 */
const SOP_EXTRACTION_TOOL = {
  name: "emit_sop",
  description: "Emit the structured SOP extracted from the document, per the schema and rules in the system prompt.",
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
            sourceDocRef: {
              type: "object",
              properties: {
                page: { type: "number" },
                section: { type: "string" },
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

function detectFileKind(fileName: string): "pdf" | "docx" | "pptx" | "legacy-doc" | null {
  const ext = fileName.split(".").pop()?.toLowerCase();
  if (ext === "pdf") return "pdf";
  if (ext === "docx") return "docx";
  // Legacy .doc (pre-2007 OLE binary format) is NOT a zip archive like
  // .docx - mammoth/jszip can't parse it and throws an opaque internal
  // error ("Bug: uncompressed data size mismatch") if we try. Flag it
  // separately so the caller can show a clear, actionable message instead.
  if (ext === "doc") return "legacy-doc";
  if (ext === "ppt" || ext === "pptx") return "pptx";
  return null;
}

/**
 * The same tool with fine-grained (eager) input streaming turned on, used
 * when a caller is watching the generation. Without it the API buffers the
 * whole tool call and releases it in one burst at the end. See
 * src/lib/sop-generation.ts for the measurement behind this.
 */
const SOP_EXTRACTION_TOOL_EAGER = {
  ...SOP_EXTRACTION_TOOL,
  eager_input_streaming: true,
};

/**
 * Orchestrates: auth check -> download uploaded source doc from storage ->
 * parse into structured text (+ extract embedded images where supported and
 * requested via `options.extractImages`) -> Claude extraction -> structured
 * SopDraft. Mirrors generate-sop.ts's shape but with a document-specific
 * prompt and its own parsing pipeline.
 *
 * Claude never sees or places extracted images - any images found land in
 * `draft.unattachedMedia`, and the user attaches them to a specific step (or
 * deletes them) manually in the editor. This is deliberate: auto-guessing
 * step placement at page/slide granularity was unreliable and could corrupt
 * annotated screenshots (see the Whale comparison this replaced).
 *
 * `storageKey` must be `${userId}/...` inside the sop-document-uploads
 * bucket (see DocumentUploadForm.tsx). The source file is deleted from
 * storage after parsing - only the generated draft (and any extracted
 * images, which live in the separate sop-document-media bucket) persist.
 */
/**
 * Parses an already-in-memory document buffer and extracts a SopDraft from it.
 *
 * Split out of the signed-in action so the public /try flow can reuse the
 * exact same parser + prompt. Deliberately a plain module, NOT "use server":
 * exporting an auth-free extraction function from a "use server" file would
 * publish it as an unauthenticated POST endpoint.
 *
 * `ownerId` only scopes extracted-image storage paths. Anonymous callers pass
 * `extractImages: false`, which skips storage entirely — no unauthenticated
 * writes to the media bucket.
 */
/**
 * Turns "extraction stopped at a limit" into a sentence for the editor.
 *
 * Says which limit and how many images did come through, because the useful
 * question for someone looking at 80 attachments is not "why did it stop" but
 * "is anything missing, and what do I do about it". Returns undefined when
 * nothing was cut, so the notice only ever appears when it is true.
 */
function describeImageTruncation(
  truncated: ImageTruncation | null,
  extracted: number
): string | undefined {
  if (!truncated) return undefined;

  const kept = `The first ${extracted} ${extracted === 1 ? "image is" : "images are"} attached below.`;

  if (truncated === "bytes") {
    const limitMb = Math.round(MAX_EXTRACTED_IMAGE_BYTES / (1024 * 1024));
    return `This document's images go past the ${limitMb} MB extraction limit, so not all of them were pulled out. ${kept} To get the rest, upload the document in smaller sections.`;
  }

  return `This document has more than ${MAX_EXTRACTED_IMAGES} images, which is the most that can be extracted at once. ${kept} To get the rest, upload the document in smaller sections.`;
}

export async function runDocumentExtraction(
  buffer: Buffer,
  fileName: string,
  options: { extractImages: boolean; ownerId: string },
  /**
   * Called with the SOP as it is being written. Optional: the signed-in flow
   * omits it and behaves exactly as before.
   */
  onProgress?: (progress: SopGenerationProgress) => void
): Promise<GenerateSopResult> {
  const fileKind = detectFileKind(fileName);
  if (!fileKind) {
    return { error: "Unsupported file type. Please upload a PDF, Word, or PowerPoint file." };
  }
  if (fileKind === "legacy-doc") {
    return {
      error: `"${fileName}" is a legacy .doc file, which isn't supported. Please save it as .docx (in Word: File > Save As > Word Document) and upload that instead.`,
    };
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return { error: "Anthropic API key is not configured. Add ANTHROPIC_API_KEY to .env.local." };
  }

  const user = { id: options.ownerId };

  // Ceiling on the extracted text handed to the model, in characters.
  //
  // Claude's context window is 200k tokens and English runs roughly 4
  // characters per token, so 600k characters is about 150k tokens, leaving
  // headroom for the system prompt, the tool schema and the 8192-token
  // response. Past this the API rejects the request outright, and the user
  // used to see the raw 400 ("prompt is too long: 312035 tokens > 200000
  // maximum") after having waited through the entire parse.
  //
  // For scale: a 41-page guide extracts to ~35k characters, and a 700-page
  // one to ~1.25M. This admits several hundred pages, which is far past any
  // document that describes a single procedure.
  const MAX_STRUCTURED_TEXT_CHARS = 600_000;

  // Below this there is nothing to build an SOP from - the rejection is a few
  // lines down. Shared with the parser so it can skip the image pass on a
  // document it already knows will be thrown away; if these two drift apart,
  // the effect is silently paying for images nobody receives.
  const MIN_STRUCTURED_TEXT_CHARS = 50;

  // Phase timing, logged unconditionally.
  //
  // Everything up to the model call happens before a single byte reaches the
  // browser, so when this function runs out of time the request simply ends
  // with no response and no thrown error - the client cannot tell a slow
  // parse from a slow generation from a crash. These two lines are what turn
  // that into an answerable question in the runtime logs, and they cost one
  // log line per upload.
  const startedAt = Date.now();

  let structuredText: string;
  let unattachedMedia: string[];
  let imagesTruncated: ImageTruncation | null;
  try {
    if (fileKind === "pdf") {
      const result = await parsePdfToStructuredText(buffer, user.id, options.extractImages, {
        min: MIN_STRUCTURED_TEXT_CHARS,
        max: MAX_STRUCTURED_TEXT_CHARS,
      });
      structuredText = result.structuredText;
      unattachedMedia = result.extractedImageUrls;
      imagesTruncated = result.imagesTruncated;
    } else if (fileKind === "docx") {
      const result = await parseDocxToStructuredText(buffer, user.id, options.extractImages);
      structuredText = result.structuredText;
      unattachedMedia = result.extractedImageUrls;
      imagesTruncated = result.imagesTruncated;
    } else {
      const result = await parsePptxToStructuredText(buffer, user.id, options.extractImages);
      structuredText = result.structuredText;
      unattachedMedia = result.extractedImageUrls;
      imagesTruncated = result.imagesTruncated;
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    return { error: `Could not read "${fileName}": ${msg}` };
  }

  // Cleaned here, at the point extraction hands the text on, rather than only
  // at the database boundary. This value becomes the draft's `rawContent`, and
  // it is also what goes to Claude in the user message below: a NUL in the
  // prompt is not an error, but it is noise the model does not need to see.
  // The write-side guards stay in place regardless. See src/lib/jsonb-safe.ts.
  structuredText = stripJsonbUnsafeString(structuredText);

  console.log(
    `[document-extraction] parsed kind=${fileKind} ms=${Date.now() - startedAt} ` +
      `chars=${structuredText.length} images=${unattachedMedia.length}`
  );

  if (!structuredText.trim() || structuredText.trim().length < MIN_STRUCTURED_TEXT_CHARS) {
    return {
      error: `"${fileName}" doesn't contain enough readable text to generate an SOP. If this is a scanned/image-only document, it isn't supported yet.`,
    };
  }

  if (structuredText.length > MAX_STRUCTURED_TEXT_CHARS) {
    return {
      error: `"${fileName}" is too long to turn into one SOP. Split it into sections and upload them separately, or upload just the chapter that describes the process.`,
    };
  }

  try {
    // Streamed rather than awaited whole, so a caller can render the SOP as
    // it is written instead of holding a spinner for the full generation, and
    // so a long response stays off the SDK's non-streaming HTTP timeout.
    const stream = client.messages.stream({
      model: "claude-sonnet-4-6",
      max_tokens: 8192,
      // Cache breakpoint. This prompt is several thousand tokens and
      // byte-identical on every document upload, so after the first one it is
      // a cache read rather than a fresh prefill: cheaper, and a shorter wait
      // before the first output token. Tools render ahead of the system block,
      // so the same entry covers both. See src/lib/sop-generation.ts, which
      // does the same for the transcript/text path.
      system: [
        {
          type: "text",
          text: DOCUMENT_EXTRACT_SYSTEM_PROMPT_BASE,
          cache_control: { type: "ephemeral" },
        },
      ],
      tools: [onProgress ? SOP_EXTRACTION_TOOL_EAGER : SOP_EXTRACTION_TOOL],
      tool_choice: { type: "tool", name: SOP_EXTRACTION_TOOL.name },
      messages: [
        {
          role: "user",
          content: `Here is the extracted content of "${fileName}":\n\n${structuredText}`,
        },
      ],
    });

    const { parsed, truncated } = await consumeSopToolStream(stream, onProgress);

    if (truncated) {
      console.error(`extractDocumentSop: response truncated at max_tokens for "${fileName}"`);
      return {
        error: `"${fileName}" produced too long an SOP to generate in one pass. Try splitting it into smaller documents.`,
      };
    }
    if (!parsed) {
      return { error: "Unexpected response from the AI. Please try again." };
    }

    if (parsed.error) {
      return {
        error: `No clear process was found in "${fileName}". It may not describe a repeatable workflow.`,
      };
    }

    if (!parsed.title || !Array.isArray(parsed.steps) || parsed.steps.length === 0) {
      return {
        error: `The SOP generated from "${fileName}" is incomplete. The document may not have enough procedural detail.`,
      };
    }

    // Assigns stable ids, resolves decision branches, stamps fileName onto
    // sourceDocRef (Claude only supplies page/section - fileName is added
    // here so it can't be hallucinated), and converts due/details into the
    // sla/richText fields the editor actually reads.
    const steps: SopStep[] = toSopSteps(parsed.steps, fileName);

    const inputType: InputType = "document";
    const draft: SopDraft = {
      title: parsed.title,
      trigger: parsed.trigger ?? null,
      steps,
      roles: Array.isArray(parsed.roles) ? parsed.roles : [],
      // "notes" backs the editor's whole-process "Description" field.
      // Step-specific context (timing, exceptions, caveats) lives on each
      // step's `richText` instead - see the "details RULES" above.
      notes: parsed.description?.trim() || null,
      definitions: Array.isArray(parsed.definitions) ? parsed.definitions : [],
      inputType,
      rawContent: structuredText,
      unattachedMedia,
      imageNotice: describeImageTruncation(imagesTruncated, unattachedMedia.length),
    };

    console.log(`[document-extraction] generated ms=${Date.now() - startedAt}`);
    return { draft };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    return { error: `Generation failed: ${msg}` };
  }
}
