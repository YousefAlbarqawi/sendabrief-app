import type { InputType } from "@/types/supabase";
import type { SopGenerationContext } from "@/lib/sop-context";
import { getAuthedUser } from "@/lib/require-auth";
import { runSopGeneration } from "@/lib/sop-generation";
import { sopStreamError, sopStreamResponse } from "@/lib/sop-stream-response";

/**
 * Signed-in SOP generation, streamed.
 *
 * Replaces the generateSop Server Action for the same reason the public /try
 * flow stopped using one: a Server Action returns once, so the wait is a
 * spinner no matter how long the model takes. The prompt, model and parsing
 * are unchanged and still shared with /try via src/lib/sop-generation.ts.
 *
 * Auth is enforced here rather than assumed, exactly as the action did:
 * middleware does not protect route handlers any more than it protects
 * Server Actions (see src/lib/require-auth.ts).
 *
 * Wire format is the shared NDJSON protocol in src/lib/sop-stream-response.ts.
 */
export const runtime = "nodejs";
// See /api/sops/document: 300s is the Hobby maximum under fluid compute and
// covers the streamed response too. 60 was the legacy limit, and a full SOP
// generation measured at 72s, so it killed the request mid-stream.
export const maxDuration = 300;
/** Never cached or prerendered: every request spends money on a paid model. */
export const dynamic = "force-dynamic";

const INPUT_TYPES: ReadonlySet<string> = new Set<InputType>([
  "text",
  "audio",
  "transcript",
  "meeting",
  "chat",
]);

const PURPOSES = new Set(["reference", "training", "compliance", "handoff"]);
const DETAIL_LEVELS = new Set(["brief", "standard", "detailed"]);

/**
 * Rebuilds the generation context field by field, rather than passing the
 * request body through.
 *
 * Every one of these values is interpolated into the system prompt, so this
 * is the boundary where a caller stops being able to put arbitrary text there:
 * unknown keys are dropped, enums must match, and strings are trimmed and
 * length-capped. The Server Action this replaces took a typed argument and
 * never had to think about it; a route handler takes JSON from the network.
 */
function parseContext(input: unknown): SopGenerationContext | undefined {
  if (!input || typeof input !== "object") return undefined;
  const raw = input as Record<string, unknown>;

  const text = (value: unknown, max = 200): string | undefined => {
    if (typeof value !== "string") return undefined;
    const trimmed = value.trim().slice(0, max);
    return trimmed || undefined;
  };

  const context: SopGenerationContext = {
    department: text(raw.department),
    category: text(raw.category),
    audience: text(raw.audience),
    focusHint: text(raw.focusHint, 500),
    customPurpose: text(raw.customPurpose, 500),
    purpose:
      typeof raw.purpose === "string" && PURPOSES.has(raw.purpose)
        ? (raw.purpose as SopGenerationContext["purpose"])
        : undefined,
    detailLevel:
      typeof raw.detailLevel === "string" && DETAIL_LEVELS.has(raw.detailLevel)
        ? (raw.detailLevel as SopGenerationContext["detailLevel"])
        : undefined,
    tools: Array.isArray(raw.tools)
      ? raw.tools
          .map((t) => text(t, 80))
          .filter((t): t is string => !!t)
          .slice(0, 20)
      : undefined,
  };

  return Object.values(context).some((v) => v !== undefined) ? context : undefined;
}

export async function POST(req: Request): Promise<Response> {
  if (!(await getAuthedUser())) {
    return sopStreamError("You must be signed in to do that.", 401);
  }

  let body: { content?: unknown; inputType?: unknown; context?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return sopStreamError("Invalid request.", 400);
  }

  const content = typeof body.content === "string" ? body.content : "";
  const inputType =
    typeof body.inputType === "string" && INPUT_TYPES.has(body.inputType)
      ? (body.inputType as InputType)
      : null;
  if (!inputType) {
    return sopStreamError("Invalid request.", 400);
  }

  const context = parseContext(body.context);

  return sopStreamResponse(
    async (send) => {
      const result = await runSopGeneration(content, inputType, context, (progress) =>
        send({ type: "progress", ...progress })
      );

      if (result.error || !result.draft) {
        send({ type: "error", error: result.error ?? "Generation failed. Please try again." });
        return;
      }
      send({ type: "done", draft: result.draft });
    },
    () => ({ type: "error", error: "Generation failed. Please try again." })
  );
}
