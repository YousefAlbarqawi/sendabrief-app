import { getAuthedUser } from "@/lib/require-auth";
import {
  getPrebuiltDraft,
  draftProgressFrames,
  TEMPLATE_HEADER_PAUSE_MS,
  TEMPLATE_STEP_INTERVAL_MS,
} from "@/lib/onboarding-drafts";
import { sopStreamError, sopStreamResponse } from "@/lib/sop-stream-response";

/**
 * A suggested onboarding process, replayed from a pre-generated draft.
 *
 * Tapping a suggestion used to send a one-line prompt to the model and make
 * someone wait ~35 seconds for one of a fixed handful of procedures. The
 * answer is the same procedure the model produced for that exact prompt,
 * generated once ahead of time (see src/lib/onboarding-drafts.ts), streamed
 * over the same NDJSON protocol the live generations use so the screen
 * behaves identically at no cost.
 *
 * Deliberately a request rather than client-side data: the pre-built drafts
 * are a few hundred KB of finished procedures, and shipping all of them to
 * the browser to show one is exactly what `roles.ts` splits itself to avoid.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";


export async function POST(req: Request): Promise<Response> {
  if (!(await getAuthedUser())) {
    return sopStreamError("You must be signed in to do that.", 401);
  }

  let body: { slug?: unknown; department?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return sopStreamError("Invalid request.", 400);
  }

  const slug = typeof body.slug === "string" ? body.slug : "";
  const department = typeof body.department === "string" ? body.department : undefined;
  const draft = slug ? getPrebuiltDraft(slug, department) : null;

  // No pre-built draft means the caller should generate instead of failing,
  // which is what the 404 tells it to do.
  if (!draft) {
    return sopStreamError("No pre-built version of that process.", 404);
  }

  return sopStreamResponse(
    async (send) => {
      const frames = draftProgressFrames(draft);
      for (let i = 0; i < frames.length; i++) {
        send({ type: "progress", ...frames[i] });
        // Frame 0 is the header alone; the rest each add one step.
        await new Promise((resolve) =>
          setTimeout(resolve, i === 0 ? TEMPLATE_HEADER_PAUSE_MS : TEMPLATE_STEP_INTERVAL_MS)
        );
      }
      send({ type: "done", draft });
    },
    () => ({ type: "error", error: "Could not open that process. Please try again." })
  );
}
