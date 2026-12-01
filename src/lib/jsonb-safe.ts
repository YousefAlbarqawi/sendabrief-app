/**
 * Strips the two characters PostgreSQL refuses to store in a `jsonb` column.
 *
 * Both are hard errors, not warnings, and both abort the whole INSERT:
 *
 *   select '{"t":"a\u0000b"}'::jsonb
 *     ERROR 22P05: unsupported Unicode escape sequence
 *     DETAIL: \u0000 cannot be converted to text.
 *
 *   select '{"t":"a\ud800b"}'::jsonb
 *     ERROR 22P02: invalid input syntax for type json
 *     DETAIL: Unicode low surrogate must follow a high surrogate.
 *
 * Verified against the production database on 2026-08-29.
 *
 * Why this exists, and why it is applied at the write boundary rather than
 * trusted to the model: PDF and DOCX text extraction routinely emits NUL
 * bytes, and a truncated multi-byte read leaves an unpaired surrogate. Neither
 * is visible in the editor, neither breaks anything client-side, and both
 * destroy the row on the way to Postgres.
 *
 * This was a real, measured failure. On 2026-08-25 a visitor generated an SOP
 * from an uploaded document, then clicked "Save to a free account" six times
 * and submitted the email-capture popup four times. `anonymous_usage` recorded
 * all ten attempts, so both server actions ran and both rate-limit RPCs passed,
 * but neither `anonymous_sops` nor `popup_leads` gained a row: every insert
 * failed on the draft jsonb. They left after thirteen minutes. That was the
 * highest-intent visitor in the entire session-replay dataset, and the product
 * had no way to keep them.
 *
 * Only these two characters are removed. The rest of the C0 control range is
 * legal in `jsonb` (Postgres stores it escaped), so stripping it would silently
 * alter a customer's document to no purpose.
 */

/**
 * NUL, plus any surrogate code unit that is not part of a valid pair.
 *
 * The alternation order matters: valid pairs are matched first and rewritten to
 * themselves, so only the surrogates left over are seen by the later branches.
 */
const JSONB_UNSAFE = /[\uD800-\uDBFF][\uDC00-\uDFFF]|(\u0000|[\uD800-\uDBFF]|[\uDC00-\uDFFF])/g;

/** Removes NUL and lone surrogates from a single string. */
export function stripJsonbUnsafeString(input: string): string {
  // Fast path. The overwhelming majority of strings are clean, and this saves
  // rebuilding every title and step body on every save.
  if (!JSONB_UNSAFE.test(input)) {
    JSONB_UNSAFE.lastIndex = 0;
    return input;
  }
  JSONB_UNSAFE.lastIndex = 0;
  // `pair` is a well-formed surrogate pair and is kept verbatim; the capture
  // group only fires for the unpaired and NUL cases, which are dropped.
  return input.replace(JSONB_UNSAFE, (pair, unsafe: string | undefined) =>
    unsafe === undefined ? pair : ""
  );
}

/**
 * Deep-strips every string in a JSON-shaped value, returning a new value.
 *
 * Non-destructive: the input is never mutated, so a caller can still render the
 * draft it already has on screen while the sanitised copy goes to the database.
 *
 * Object keys are sanitised too. A key holding a NUL fails the insert exactly
 * as a value would, and a step id is close enough to extracted text to be worth
 * covering.
 */
export function stripJsonbUnsafe<T>(value: T): T {
  if (typeof value === "string") {
    return stripJsonbUnsafeString(value) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => stripJsonbUnsafe(item)) as unknown as T;
  }
  // Dates, null and the primitives pass through untouched. `typeof null` is
  // "object", so the null check has to come first.
  if (value === null || typeof value !== "object" || value instanceof Date) {
    return value;
  }
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    out[stripJsonbUnsafeString(key)] = stripJsonbUnsafe(item);
  }
  return out as unknown as T;
}
