/**
 * Best-effort parsing of JSON that is still being streamed.
 *
 * Claude emits a tool call's arguments as a run of `input_json_delta` chunks,
 * so at any moment mid-generation we hold a *prefix* of a valid JSON object:
 * an unterminated string, a half-written key, brackets that were opened and
 * not yet closed. `JSON.parse` rejects all of it. This closes what is open,
 * drops whatever trailing fragment can't be salvaged, and parses the largest
 * valid document contained in that prefix.
 *
 * Used to show a visitor their SOP appearing step by step while the model is
 * still writing it (src/app/api/anon/generate/route.ts). Nothing durable is
 * ever built from the output: the finished draft always comes from the
 * complete, API-validated tool input.
 */

/**
 * Closes any string and brackets left open at the end of `input`, and trims a
 * trailing separator that would leave the document dangling. Returns the
 * repaired text, which may still be unparseable (a key with no value, say) -
 * `parsePartialJson` handles that by retrying against a shorter prefix.
 */
function closeOpenStructures(input: string): string {
  const closers: string[] = [];
  let inString = false;
  let escaped = false;

  for (const char of input) {
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (char === "\\") {
        escaped = true;
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }
    if (char === '"') inString = true;
    else if (char === "{") closers.push("}");
    else if (char === "[") closers.push("]");
    else if (char === "}" || char === "]") closers.pop();
  }

  let out = input;
  // A trailing backslash is the start of an escape sequence we never got the
  // rest of, so it can't be closed - drop it before terminating the string.
  if (inString && escaped) out = out.slice(0, -1);
  if (inString) out += '"';

  out = out.replace(/\s+$/, "");
  // `{"a": 1,` and `{"a":` are both mid-write; neither survives a parse.
  while (out.endsWith(",") || out.endsWith(":")) {
    out = out.slice(0, -1).replace(/\s+$/, "");
  }

  for (let i = closers.length - 1; i >= 0; i--) out += closers[i];
  return out;
}

/**
 * Index just past the last structural boundary outside a string, i.e. the
 * point we can safely truncate to when the tail can't be repaired. Returns
 * -1 when there is nothing left to cut back to.
 */
function lastSafeCut(input: string): number {
  let inString = false;
  let escaped = false;
  let cut = -1;

  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    // Cut *before* a comma (the item after it is the unsalvageable one) and
    // *after* an opening bracket (so an empty object/array remains).
    else if (char === ",") cut = i;
    else if (char === "{" || char === "[") cut = i + 1;
  }

  return cut;
}

/**
 * Parses the largest valid JSON value contained in a possibly-truncated
 * document, or null if there isn't one yet.
 */
export function parsePartialJson<T = unknown>(raw: string): T | null {
  let body = raw.trimEnd();
  if (!body) return null;

  // Each pass either parses or discards one trailing fragment. The cap is a
  // safety net against pathological input, not a real limit: in practice the
  // first or second attempt succeeds.
  for (let attempt = 0; attempt < 12; attempt++) {
    try {
      return JSON.parse(closeOpenStructures(body)) as T;
    } catch {
      const cut = lastSafeCut(body);
      if (cut < 0) return null;
      // Always shorten, so a boundary sitting at the very end can't stall.
      body = body.slice(0, Math.min(cut, body.length - 1));
    }
  }

  return null;
}
