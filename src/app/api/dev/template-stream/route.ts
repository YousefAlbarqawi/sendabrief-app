import {
  getPrebuiltDraft,
  draftProgressFrames,
  TEMPLATE_HEADER_PAUSE_MS,
  TEMPLATE_STEP_INTERVAL_MS,
} from "@/lib/onboarding-drafts";
import { sopStreamError, sopStreamResponse } from "@/lib/sop-stream-response";

/**
 * The template replay, without the auth check. Development only.
 *
 * /api/sops/template is behind auth, and onboarding is behind auth, so there
 * is no way to watch the replay render except by being signed in. This serves
 * the identical stream to the dev harness at /dev/template-preview, which
 * renders the identical component, so the client half can be observed and
 * debugged on its own.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";


export async function POST(req: Request): Promise<Response> {
  if (process.env.NODE_ENV === "production") {
    return new Response("Not found", { status: 404 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    slug?: unknown;
    department?: unknown;
  };
  const slug = typeof body.slug === "string" ? body.slug : "";
  const department = typeof body.department === "string" ? body.department : undefined;
  const draft = slug ? getPrebuiltDraft(slug, department) : null;

  if (!draft) return sopStreamError("No pre-built version of that process.", 404);

  return sopStreamResponse(
    async (send) => {
      const frames = draftProgressFrames(draft);
      for (let i = 0; i < frames.length; i++) {
        send({ type: "progress", ...frames[i] });
        await new Promise((resolve) =>
          setTimeout(resolve, i === 0 ? TEMPLATE_HEADER_PAUSE_MS : TEMPLATE_STEP_INTERVAL_MS)
        );
      }
      send({ type: "done", draft });
    },
    () => ({ type: "error", error: "Could not open that process." })
  );
}
