import type { InputType } from "@/types/supabase";
import { runSopGeneration } from "@/lib/sop-generation";
import { consumeAnonGeneration, checkAnonLength } from "@/lib/anon-guard";
import { sopStreamError, sopStreamResponse } from "@/lib/sop-stream-response";

/**
 * Public, no-signup SOP generation for /try, streamed.
 *
 * This replaces the generateAnonSop Server Action. A Server Action can only
 * return once, so the visitor watched a spinner for the whole generation —
 * which is dominated by output tokens and therefore takes as long as the SOP
 * is long. A Route Handler can stream, so the same generation now shows the
 * title within a second or two and each step as it is written. The model is
 * unchanged; only the wait is.
 *
 * Wire format is the shared NDJSON protocol in src/lib/anon-sop-response.ts.
 *
 * Scoped to text-shaped input only — a typed description, a voice
 * transcription, or a pasted meeting transcript. Documents and recordings
 * have their own endpoints.
 */
export const runtime = "nodejs";
// See /api/sops/document: 300s is the Hobby maximum under fluid compute and
// covers the streamed response too. 60 was the legacy limit, and a full SOP
// generation measured at 72s, so it killed the request mid-stream.
export const maxDuration = 300;
/** Never cached or prerendered: every request spends money and consumes quota. */
export const dynamic = "force-dynamic";

type AnonInputType = Extract<InputType, "text" | "audio" | "transcript">;

const INPUT_TYPES: ReadonlySet<string> = new Set<AnonInputType>([
  "text",
  "audio",
  "transcript",
]);

export async function POST(req: Request): Promise<Response> {
  let body: { content?: unknown; inputType?: unknown };
  try {
    body = (await req.json()) as { content?: unknown; inputType?: unknown };
  } catch {
    return sopStreamError("Invalid request.", 400);
  }

  const content = typeof body.content === "string" ? body.content.trim() : "";
  const inputType =
    typeof body.inputType === "string" && INPUT_TYPES.has(body.inputType)
      ? (body.inputType as AnonInputType)
      : null;

  if (!content) {
    return sopStreamError("Please describe the process you want documented.", 400);
  }
  if (!inputType) {
    return sopStreamError("Invalid request.", 400);
  }

  // Order matters and is the same as the Server Action's: size first (free to
  // check), then quota, then any work. This is the only path in the app that
  // spends money on a paid model with no account behind it.
  const lengthError = checkAnonLength(
    content,
    inputType === "transcript" ? "transcript" : "text"
  );
  if (lengthError) return sopStreamError(lengthError, 413);

  const guard = await consumeAnonGeneration();
  if (!guard.ok) return sopStreamError(guard.error ?? "Daily limit reached.", 429);

  return sopStreamResponse(
    async (send) => {
      const result = await runSopGeneration(content, inputType, undefined, (progress) =>
        send({ type: "progress", ...progress })
      );

      if (result.error || !result.draft) {
        send({
          type: "error",
          error: result.error ?? "Generation failed. Please try again.",
          remaining: guard.remaining,
        });
        return;
      }
      send({ type: "done", draft: result.draft, remaining: guard.remaining });
    },
    () => ({
      type: "error",
      error: "Generation failed. Please try again.",
      remaining: guard.remaining,
    })
  );
}
