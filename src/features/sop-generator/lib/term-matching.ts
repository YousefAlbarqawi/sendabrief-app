/** Shared term scanner behind role bolding and definition tooltips.
 *
 *  Two rules keep short names like the "IT" role from lighting up half a
 *  document:
 *
 *  1. Whole-word only. A term whose first/last character is a word character
 *     only matches when the neighbouring character isn't one, so "IT" no
 *     longer matches inside "monitoring" or "edit".
 *  2. All-caps terms ("IT", "QA", "SLA") match case-sensitively, because the
 *     lowercase form is almost always the ordinary English word rather than
 *     the acronym. Mixed-case terms ("Sales Manager") stay case-insensitive.
 *
 *  Matching runs through an explicit `exec` loop with manual boundary checks
 *  rather than lookbehind assertions, which older Safari (< 16.4) rejects at
 *  regex-construction time - and this code runs during render, so a syntax
 *  error there would blank the page. */

/** Word characters for boundary checks. Spelled out rather than using `\p{L}`
 *  because this file compiles down to an ES5 target, where the `u` flag isn't
 *  available; the ranges cover Latin (incl. accents), Greek, Cyrillic, Hebrew,
 *  Arabic and CJK, which is what SOP content uses in practice. */
const WORD_CHAR =
  /[A-Za-z0-9_À-ɏͰ-ϿЀ-ӿ֐-׿؀-ۿ぀-ヿ一-鿿가-힯]/;

export function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export type TermEntry = { match: string };

export type TermSegment<T extends TermEntry> = { text: string; entry?: T };

function isAcronym(term: string): boolean {
  return /[A-ZÀ-ÞΑ-ΩА-Я]/.test(term) && term === term.toUpperCase();
}

/** Builds a case-insensitive alternative by hand (`[sS]ales`) instead of using
 *  the `i` flag, so acronym alternatives in the same pattern stay
 *  case-sensitive. */
function alternative(term: string): string {
  if (isAcronym(term)) return escapeRegExp(term);
  return term
    .split("")
    .map((ch) => {
      const lower = ch.toLowerCase();
      const upper = ch.toUpperCase();
      // Skip chars whose case mapping isn't a single unit (e.g. "ß" -> "SS")
      // and surrogate halves, which have no case of their own.
      if (lower === upper || lower.length !== 1 || upper.length !== 1) {
        return escapeRegExp(ch);
      }
      return `[${escapeRegExp(lower)}${escapeRegExp(upper)}]`;
    })
    .join("");
}

function isWordChar(ch: string | undefined): boolean {
  return ch !== undefined && WORD_CHAR.test(ch);
}

function hasWordBoundaries(text: string, start: number, matched: string): boolean {
  const end = start + matched.length;
  if (isWordChar(matched[0]) && isWordChar(text[start - 1])) return false;
  if (isWordChar(matched[matched.length - 1]) && isWordChar(text[end])) return false;
  return true;
}

/** Splits `text` into alternating plain and matched segments. Entries are tried
 *  longest-first so "Tier 2" wins over "Tier". */
export function splitByTerms<T extends TermEntry>(text: string, entries: T[]): TermSegment<T>[] {
  const cleaned = entries.filter((e) => e.match.trim().length > 0);
  if (!text || cleaned.length === 0) return [{ text }];

  const ordered = [...cleaned].sort((a, b) => b.match.length - a.match.length);
  const pattern = new RegExp(ordered.map((e) => alternative(e.match)).join("|"), "g");

  const exact = new Map<string, T>();
  const lower = new Map<string, T>();
  for (const entry of ordered) {
    const key = entry.match;
    if (isAcronym(key)) {
      if (!exact.has(key)) exact.set(key, entry);
    } else if (!lower.has(key.toLowerCase())) {
      lower.set(key.toLowerCase(), entry);
    }
  }

  const segments: TermSegment<T>[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    const matched = match[0];
    if (matched.length === 0) {
      pattern.lastIndex += 1;
      continue;
    }
    const entry = exact.get(matched) ?? lower.get(matched.toLowerCase());
    if (!entry || !hasWordBoundaries(text, match.index, matched)) {
      // Rewind so a shorter alternative can still match inside this span.
      pattern.lastIndex = match.index + 1;
      continue;
    }
    if (match.index > cursor) segments.push({ text: text.slice(cursor, match.index) });
    segments.push({ text: matched, entry });
    cursor = match.index + matched.length;
    pattern.lastIndex = cursor;
  }

  if (cursor < text.length) segments.push({ text: text.slice(cursor) });
  return segments;
}
