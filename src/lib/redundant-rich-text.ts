/**
 * A step carries a plain-text title (`text`) and an optional rich-text body
 * (`richText`). Several producers - the AI generation prompts, the template
 * exporter, the free sop-format tool - emit a body that only restates the
 * title, which every renderer then shows *instead of* the title (the
 * richText branch wins), so the step reads as its own duplicate and exports
 * carry a paragraph that says nothing new.
 *
 * These helpers detect that case and drop the body. A body is only treated
 * as redundant when its visible text matches the title and it carries no
 * payload of its own - links, images, video, or tables are always kept even
 * when their surrounding text matches, since dropping them would lose
 * content rather than remove a duplicate.
 */

/** Markup that carries content the plain title cannot: dropping the body
 *  would lose it, so its presence disqualifies the body from removal. */
const PAYLOAD_TAG = /<\s*(a|img|video|source|table|iframe)\b/i;

const NAMED_ENTITIES: Record<string, string> = {
  "&nbsp;": " ",
  "&quot;": '"',
  "&apos;": "'",
  "&lt;": "<",
  "&gt;": ">",
};

function decodeEntities(value: string): string {
  const named = value.replace(/&nbsp;|&quot;|&apos;|&lt;|&gt;/gi, (m) => NAMED_ENTITIES[m.toLowerCase()]);
  const numeric = named.replace(/&#(x[0-9a-f]+|\d+);/gi, (_m, code: string) => {
    const point = code.toLowerCase().startsWith("x")
      ? Number.parseInt(code.slice(1), 16)
      : Number.parseInt(code, 10);
    return Number.isFinite(point) ? String.fromCodePoint(point) : _m;
  });
  // Last, so an escaped "&amp;lt;" does not decode twice into a "<".
  return numeric.replace(/&amp;/gi, "&");
}

/** Visible text of a rich-text body, with tags removed and whitespace
 *  collapsed - block boundaries become single spaces so "<p>a</p><p>b</p>"
 *  compares as "a b" rather than "ab". */
function htmlToPlainText(html: string): string {
  return decodeEntities(html.replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

/** Comparison form. Deliberately forgiving about the cosmetic differences
 *  between a step title and a body restating it, because that is exactly
 *  how the AI writes the duplicate: the title without end punctuation, the
 *  body as a sentence ending in a full stop, sometimes wrapped in quotes,
 *  sometimes with a "Owner:" prefix whose space moved when tags were
 *  stripped. Case, whitespace, curly punctuation, wrapping quotes, and
 *  trailing sentence punctuation are all ignored; wording is not. */
function normalize(value: string): string {
  return value
    // Curly quotes/apostrophes and dashes to their ASCII equivalents, so a
    // body typed through the editor still matches a plainly-typed title.
    .replace(/[\u2018\u2019\u201b]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\s+/g, " ")
    .replace(/\s+([:;,.!?])/g, "$1")
    .trim()
    .replace(/^["'`]+|["'`]+$/g, "")
    .replace(/[.!?;:,\s]+$/g, "")
    .trim()
    .toLowerCase();
}

/** A step often reads "Owner: file the invoice" while its body drops (or
 *  adds) the role prefix. Both readings are produced so a body that differs
 *  only by that prefix still counts as a restatement. Only a short,
 *  sentence-free prefix qualifies, so a real sentence containing a colon
 *  ("Note: only after the client replies...") is never truncated into a
 *  false match. */
function comparisonForms(value: string): string[] {
  const full = normalize(value);
  const colon = full.indexOf(":");
  if (colon > 0 && colon <= 40) {
    const rest = full.slice(colon + 1).trim();
    if (rest) return [full, rest];
  }
  return [full];
}

/**
 * True when the body adds nothing over the step title - either it is empty
 * markup, or its visible text is the title again.
 */
export function richTextRestatesStepText(
  richText: string | null | undefined,
  text: string
): boolean {
  if (!richText || !richText.trim()) return false;
  if (PAYLOAD_TAG.test(richText)) return false;

  const body = htmlToPlainText(richText);
  if (!body) return true;

  // Only the title is read both ways: a body carrying a role prefix the
  // title lacks ("Manager: approve") says something the title does not, so
  // it stays.
  const normalizedBody = normalize(body);
  return comparisonForms(text).includes(normalizedBody);
}

/** The body to render for a step, or `null` when it only restates the title.
 *  Renderers call this instead of reading `.richText` directly so SOPs saved
 *  before the write-side cleanup stop showing the duplicate too. */
export function renderableStepRichText(
  step: { text: string; richText?: string | null }
): string | null {
  if (!step.richText) return null;
  return richTextRestatesStepText(step.richText, step.text) ? null : step.richText;
}

/** Drops redundant bodies from a step array, leaving every other field
 *  untouched. Applied on the write paths so the redundancy is not persisted. */
export function stripRedundantRichText<T extends { text: string; richText?: string }>(
  steps: T[]
): T[] {
  return steps.map((step) => {
    if (!richTextRestatesStepText(step.richText, step.text)) return step;
    const rest = { ...step };
    delete rest.richText;
    return rest;
  });
}
