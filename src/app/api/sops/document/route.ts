import { createClient } from "@/lib/supabase/server";
import { getAuthedUser } from "@/lib/require-auth";
import { runDocumentExtraction } from "@/lib/document-extraction";
import { MAX_DOCUMENT_BYTES, megabytes } from "@/lib/upload-limits";
import { sopStreamError, sopStreamResponse } from "@/lib/sop-stream-response";

/**
 * Signed-in document -> SOP extraction, streamed.
 *
 * Replaces the extractDocumentSop Server Action, and keeps every check it
 * carried: auth, the storage key belonging to the caller, and the size
 * ceiling (the browser's own limit is not a control, since the endpoint can
 * be called directly). Parsing and extraction are unchanged, and still shared
 * with /try via src/lib/document-extraction.ts.
 *
 * Wire format is the shared NDJSON protocol in src/lib/sop-stream-response.ts.
 */
export const runtime = "nodejs";
// 300s is the Hobby plan's default *and* maximum under fluid compute, and
// this covers the request end to end, streamed response included. The old
// value of 60 was the legacy pre-fluid limit and was the real cause of
// "Generation stopped before it finished": a measured run on a 41-page PDF
// spent 1.3s parsing and 72s generating, so the function was killed
// mid-stream, before it could write a terminal message the client could
// report. Generation time scales with output length, so anything that writes
// a whole SOP needs the headroom, not just this route.
export const maxDuration = 300;
export const dynamic = "force-dynamic";

const BUCKET = "sop-document-uploads";

export async function POST(req: Request): Promise<Response> {
  const user = await getAuthedUser();
  if (!user) {
    return sopStreamError("You must be signed in to do that.", 401);
  }

  let body: { storageKey?: unknown; fileName?: unknown; extractImages?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return sopStreamError("Invalid request.", 400);
  }

  const storageKey = typeof body.storageKey === "string" ? body.storageKey : "";
  const fileName =
    typeof body.fileName === "string" && body.fileName.trim()
      ? body.fileName.trim()
      : storageKey.split("/").pop() || "document.pdf";
  // Defaults to true, matching the Server Action's default argument.
  const extractImages = body.extractImages !== false;

  if (!storageKey.startsWith(`${user.id}/`)) {
    return sopStreamError("Access denied.", 403);
  }

  const supabase = await createClient();
  const { data: fileBlob, error: downloadError } = await supabase.storage
    .from(BUCKET)
    .download(storageKey);

  if (downloadError || !fileBlob) {
    return sopStreamError("Could not retrieve the uploaded file. Please try again.", 404);
  }

  // Best-effort cleanup regardless of outcome below. The `.catch` is not
  // optional: an unhandled rejection here (a network blip in Storage is
  // enough) takes down the whole invocation, and because that happens after
  // the 200 is sent the browser just sees a stream that stops with no
  // terminal message - indistinguishable from a timeout.
  void supabase.storage
    .from(BUCKET)
    .remove([storageKey])
    .catch((err: unknown) => {
      console.error("[sops/document] cleanup failed", err);
    });

  if (fileBlob.size > MAX_DOCUMENT_BYTES) {
    return sopStreamError(
      `That file is over the ${megabytes(MAX_DOCUMENT_BYTES)} MB limit.`,
      413
    );
  }

  const buffer = Buffer.from(await fileBlob.arrayBuffer());

  return sopStreamResponse(
    async (send) => {
      const result = await runDocumentExtraction(
        buffer,
        fileName,
        { extractImages, ownerId: user.id },
        (progress) => send({ type: "progress", ...progress })
      );

      if (result.error || !result.draft) {
        send({ type: "error", error: result.error ?? "Could not read that file." });
        return;
      }
      send({ type: "done", draft: result.draft });
    },
    (err) => {
      const msg = err instanceof Error ? err.message : "Unknown error";
      console.error("[sops/document] failed", msg);
      return { type: "error", error: `Could not read that file: ${msg}` };
    }
  );
}
