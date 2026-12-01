/**
 * Claude is instructed to return ONLY a JSON object, but occasionally wraps
 * it in a markdown code fence or adds a stray leading/trailing sentence of
 * commentary despite that instruction - either breaks a naive JSON.parse.
 * Strip fences, then slice to the substring between the first `{` and the
 * last `}` so stray prose around the object doesn't break parsing.
 */
export function extractJsonBlock(text: string): string {
  const unfenced = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  const start = unfenced.indexOf("{");
  const end = unfenced.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) return unfenced;
  return unfenced.slice(start, end + 1);
}
