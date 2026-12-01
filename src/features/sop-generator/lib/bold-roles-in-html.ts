import { splitByTerms } from "./term-matching";

/** Bolds every occurrence of a role name inside a sanitized HTML string
 *  destined for `dangerouslySetInnerHTML` (a step's rich-text `richText`
 *  details). Operates on the raw string rather than parsing a DOM (no
 *  DOMParser - keeps this SSR-safe, since dangerouslySetInnerHTML content
 *  must match between server and client render or React flags a hydration
 *  mismatch) by splitting on tags and only substituting within text
 *  segments, never inside a tag or attribute. Matching is whole-word, and
 *  case-sensitive for acronyms - see `term-matching`. */
export function boldRolesInHtml(html: string, roles: string[]): string {
  if (!html) return html;
  const entries = roles.map((r) => ({ match: r.trim() })).filter((e) => e.match);
  if (entries.length === 0) return html;

  return html
    .split(/(<[^>]+>)/)
    .map((segment) => {
      if (segment.startsWith("<")) return segment;
      return splitByTerms(segment, entries)
        .map((part) => (part.entry ? `<strong>${part.text}</strong>` : part.text))
        .join("");
    })
    .join("");
}
