/**
 * The shape the server hands a client component when a step's SOP links have
 * been resolved for the current reader, plus the one function needed to read
 * it back.
 *
 * Kept apart from resolve-sop-content-links.ts, which reaches for the admin
 * database client: importing that module from a client component would pull
 * server-only code into the browser bundle.
 */

export interface ResolvedRichText {
  /** The step's stored markup at the time it was resolved. */
  raw: string;
  /** That markup with every SOP link rewritten for this reader. */
  resolved: string;
}

export type ResolvedRichTextMap = Record<string, ResolvedRichText>;

/**
 * Picks the rendering for a step: the resolved copy while it still matches
 * the step's markup, and the raw markup once the user has edited it. Without
 * that comparison, an edit made since page load would keep rendering the
 * text it replaced.
 */
export function pickResolvedRichText(
  map: ResolvedRichTextMap | undefined,
  key: string,
  raw: string
): string {
  const entry = map?.[key];
  return entry && entry.raw === raw ? entry.resolved : raw;
}
