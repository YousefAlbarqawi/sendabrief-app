import type { SopDraft } from "@/features/sop-generator/types";
import type { SopGenerationProgress } from "@/lib/sop-stream";

/**
 * The NDJSON wire format both public /try generation endpoints speak.
 *
 * One JSON object per line:
 *   {"type":"progress","title":…,"steps":[…],…}   repeatedly, while writing
 *   {"type":"done","draft":…,"remaining":n}       exactly once, or
 *   {"type":"error","error":"…","remaining":n}
 *
 * SSE would also work; NDJSON is chosen because there are no event types to
 * dispatch on and the client is a plain fetch reader rather than EventSource
 * (which cannot POST a body).
 *
 * Kept in one module so /api/anon/generate (typed and pasted input) and
 * /api/anon/document (uploaded files) cannot drift apart: the browser reads
 * both with the same parser.
 */

export type SopStreamMessage =
  | ({ type: "progress" } & SopGenerationProgress)
  | { type: "done"; draft: SopDraft; remaining?: number }
  | { type: "error"; error: string; remaining?: number };

const HEADERS = {
  "content-type": "application/x-ndjson; charset=utf-8",
  "cache-control": "no-store, no-transform",
  // Stops an intermediary from buffering the whole response and undoing the
  // entire point of streaming it.
  "x-accel-buffering": "no",
} as const;

/**
 * A single-line error, for failures that happen before streaming starts
 * (bad request, over quota, unreadable upload) and therefore still carry a
 * meaningful HTTP status.
 */
export function sopStreamError(error: string, status: number): Response {
  return new Response(JSON.stringify({ type: "error", error } satisfies SopStreamMessage) + "\n", {
    status,
    headers: HEADERS,
  });
}

/**
 * Opens the stream and hands `run` a `send` for the messages above. Anything
 * `run` throws becomes a terminal error message rather than a dropped
 * connection: by this point the response is already a 200, so a thrown error
 * would otherwise leave the browser with a stream that simply stops.
 */
export function sopStreamResponse(
  run: (send: (message: SopStreamMessage) => void) => Promise<void>,
  onError: (err: unknown) => SopStreamMessage
): Response {
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (message: SopStreamMessage): void => {
        controller.enqueue(encoder.encode(JSON.stringify(message) + "\n"));
      };
      try {
        await run(send);
      } catch (err) {
        send(onError(err));
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, { headers: HEADERS });
}
