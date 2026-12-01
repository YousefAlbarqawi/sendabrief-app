import { runDocumentExtraction } from "@/lib/document-extraction";
import { getAdminClient } from "@/lib/supabase/admin";
import { consumeAnonGeneration, ANON_MAX_DOCUMENT_BYTES } from "@/lib/anon-guard";
import { megabytes } from "@/lib/upload-limits";
import { sopStreamError, sopStreamResponse } from "@/lib/sop-stream-response";

/**
 * Document -> SOP extraction for the public, no-signup /try flow.
 *
 * Same shape as /api/anon/transcribe: the browser uploads to Storage with a
 * signed URL and posts only the key, because Vercel rejects Serverless
 * Function request bodies over 4.5 MB.
 *
 * Streamed, in the shared NDJSON protocol from src/lib/anon-sop-response.ts:
 * parsing the file is quick, but the extraction that follows takes as long as
 * the SOP is long, and the visitor used to sit on "Reading your document…"
 * for all of it and then have a finished draft appear at once.
 *
 * `extractImages: false` is not a simplification — image extraction writes
 * permanent objects into the public sop-document-media bucket, and there is
 * no acceptable way to let an anonymous visitor do that. The source file
 * itself is deleted immediately after parsing.
 */
export const runtime = "nodejs";
// See /api/sops/document: 300s is the Hobby maximum under fluid compute and
// covers the streamed response too. 60 was the legacy limit, and a full SOP
// generation measured at 72s, so it killed the request mid-stream.
export const maxDuration = 300;

const BUCKET = "sop-document-uploads";

export async function POST(req: Request): Promise<Response> {
  const guard = await consumeAnonGeneration();
  if (!guard.ok) {
    return sopStreamError(guard.error ?? "Daily limit reached.", 429);
  }

  let body: { path?: string; fileName?: string };
  try {
    body = (await req.json()) as { path?: string; fileName?: string };
  } catch {
    return sopStreamError("Invalid request.", 400);
  }

  const path = body.path;
  // Anonymous uploads only ever live under `anon/`; anything else would let a
  // caller name an arbitrary object in a shared bucket.
  if (!path || !path.startsWith("anon/")) {
    return sopStreamError("Invalid upload reference.", 400);
  }
  const fileName = body.fileName || path.split("/").pop() || "document.pdf";

  const admin = getAdminClient();
  const { data: blob, error: downloadError } = await admin.storage.from(BUCKET).download(path);

  // See the same call in /api/sops/document: an uncaught rejection here kills
  // the invocation mid-stream, which the browser cannot tell from a timeout.
  void admin.storage
    .from(BUCKET)
    .remove([path])
    .catch((err: unknown) => {
      console.error("[anon/document] cleanup failed", err);
    });

  if (downloadError || !blob) {
    return sopStreamError("Could not retrieve the uploaded file. Please try again.", 404);
  }
  if (blob.size === 0) {
    return sopStreamError("That file was empty.", 400);
  }
  if (blob.size > ANON_MAX_DOCUMENT_BYTES) {
    return sopStreamError(
      `That file is over the ${megabytes(ANON_MAX_DOCUMENT_BYTES)} MB limit.`,
      413
    );
  }

  const buffer = Buffer.from(await blob.arrayBuffer());

  return sopStreamResponse(
    async (send) => {
      const result = await runDocumentExtraction(
        buffer,
        fileName,
        { extractImages: false, ownerId: "anonymous" },
        (progress) => send({ type: "progress", ...progress })
      );

      if (result.error || !result.draft) {
        send({
          type: "error",
          error: result.error ?? "Could not read that file.",
          remaining: guard.remaining,
        });
        return;
      }
      send({ type: "done", draft: result.draft, remaining: guard.remaining });
    },
    (err) => {
      const msg = err instanceof Error ? err.message : "Unknown error";
      console.error("[anon/document] failed", msg);
      return {
        type: "error",
        error: `Could not read that file: ${msg}`,
        remaining: guard.remaining,
      };
    }
  );
}
