import type { ReactNode } from "react";
import type { SopDefinition } from "@/types/supabase";
import { splitByTerms } from "./term-matching";

/** Wraps every occurrence of a defined term in `text` with a `<dfn>` that
 *  shows its definition as a native tooltip (title attribute), so the
 *  Definitions section isn't the only place a term's meaning surfaces -
 *  readers get it right where the term is actually used, in step text and
 *  notes. Matching is whole-word, and case-sensitive for acronyms, so a term
 *  like "IT" doesn't light up inside "monitoring" - see `term-matching`. */
export function highlightDefinitions(
  text: string,
  definitions: SopDefinition[],
  className: string
): ReactNode {
  if (!text) return text;

  const terms = definitions
    .map((d) => ({ match: d.term.trim(), definition: d.definition.trim() }))
    .filter((d) => d.match && d.definition);

  if (terms.length === 0) return text;

  const segments = splitByTerms(text, terms);
  if (segments.length === 1 && !segments[0].entry) return text;

  return segments.map((segment, i) => {
    const entry = segment.entry;
    if (!entry) return segment.text;
    return (
      <dfn key={i} className={className} title={entry.definition}>
        {segment.text}
      </dfn>
    );
  });
}
