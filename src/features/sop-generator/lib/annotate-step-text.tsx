import type { ReactNode } from "react";
import type { SopDefinition } from "@/types/supabase";
import { splitByTerms } from "./term-matching";

function cleanRoles(roles: string[]): string[] {
  return roles.map((r) => r.trim()).filter(Boolean);
}

type AnnotationEntry =
  | { match: string; kind: "definition"; definition: string }
  | { match: string; kind: "role" };

/** Combines definition-term tooltips and role-name bolding into a single
 *  pass over plain text (a step's "details" body, when there's no richer
 *  `richText`), so both annotations can coexist - splitting the *result* of
 *  one by the other's pattern would corrupt already-wrapped elements.
 *  Definitions win on overlap since a term is rarely also a role name.
 *  Matching is whole-word, and case-sensitive for acronyms - see
 *  `term-matching`. */
export function annotateStepText(
  text: string,
  definitions: SopDefinition[],
  roles: string[],
  definitionClassName: string
): ReactNode {
  if (!text) return text;

  const defTerms = definitions
    .map((d) => ({ term: d.term.trim(), definition: d.definition.trim() }))
    .filter((d) => d.term && d.definition);
  const roleNames = cleanRoles(roles);

  if (defTerms.length === 0 && roleNames.length === 0) return text;

  const entries: AnnotationEntry[] = [
    ...defTerms.map((d) => ({ match: d.term, kind: "definition" as const, definition: d.definition })),
    ...roleNames.map((r) => ({ match: r, kind: "role" as const })),
  ];

  const segments = splitByTerms(text, entries);
  if (segments.length === 1 && !segments[0].entry) return text;

  return segments.map((segment, i) => {
    const entry = segment.entry;
    if (!entry) return segment.text;
    if (entry.kind === "definition") {
      return (
        <dfn key={i} className={definitionClassName} title={entry.definition}>
          {segment.text}
        </dfn>
      );
    }
    return <strong key={i}>{segment.text}</strong>;
  });
}
