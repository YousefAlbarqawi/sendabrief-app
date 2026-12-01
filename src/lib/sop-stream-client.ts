import type { InputType } from "@/types/supabase";
import type { SopDraft } from "@/features/sop-generator/types";
import type { SopGenerationContext } from "@/lib/sop-context";
import type { SopGenerationProgress } from "@/lib/sop-stream";

/**
 * Browser half of every streamed SOP generation (see
 * src/lib/sop-stream-response.ts for the wire format the endpoints share).
 *
 * Reads the NDJSON body line by line and calls `onProgress` with each partial
 * SOP, then resolves with the same `{ draft, error, remaining }` shape the
 * Server Actions these replaced returned — so a call site keeps one await and
 * one result to branch on, and only gains the live preview.
 *
 * Four entry points over one reader: typed/pasted input and uploaded
 * documents, each in a public /try variant (IP quota, no account) and a
 * signed-in variant (auth, no quota).
 *
 * The type-only imports are erased at build time; no server module reaches
 * the client bundle through them.
 */

export interface SopStreamResult {
  draft?: SopDraft;
  error?: string;
  /** Free generations left today. Public /try only; never set when signed in. */
  remaining?: number;
}

export type SopProgressHandler = (progress: SopGenerationProgress) => void;

type StreamMessage =
  | ({ type: "progress" } & SopGenerationProgress)
  | { type: "done"; draft: SopDraft; remaining?: number }
  | { type: "error"; error: string; remaining?: number };

/** Typed input, a voice transcription, or a pasted meeting transcript. */
export async function streamAnonSop(
  content: string,
  inputType: "text" | "audio" | "transcript",
  onProgress: SopProgressHandler
): Promise<SopStreamResult> {
  return postAndRead(
    "/api/anon/generate",
    { content, inputType },
    onProgress,
    "Couldn't reach the generator. Check your connection and try again."
  );
}

/**
 * An uploaded PDF, Word or PowerPoint file, already in Storage under the key
 * a signed upload returned.
 */
export async function streamAnonDocumentSop(
  path: string,
  fileName: string,
  onProgress: SopProgressHandler
): Promise<SopStreamResult> {
  return postAndRead(
    "/api/anon/document",
    { path, fileName },
    onProgress,
    "Couldn't reach the generator. Check your connection and try again."
  );
}

/**
 * Signed-in generation from typed input, a voice transcription, a pasted
 * transcript or a chat export.
 */
export async function streamSop(
  content: string,
  inputType: InputType,
  context: SopGenerationContext | undefined,
  onProgress: SopProgressHandler
): Promise<SopStreamResult> {
  return postAndRead(
    "/api/sops/generate",
    { content, inputType, context },
    onProgress,
    "Couldn't reach the generator. Check your connection and try again."
  );
}

/**
 * Signed-in extraction from an uploaded document, already in Storage under
 * the key the upload returned.
 */
export async function streamDocumentSop(
  storageKey: string,
  fileName: string,
  options: { extractImages: boolean },
  onProgress: SopProgressHandler
): Promise<SopStreamResult> {
  return postAndRead(
    "/api/sops/document",
    { storageKey, fileName, extractImages: options.extractImages },
    onProgress,
    "Couldn't reach the generator. Check your connection and try again."
  );
}

/**
 * A suggested onboarding process, replayed from the draft the model already
 * produced for it. Same reader, same preview, no model call behind it.
 */
export async function streamTemplateSop(
  slug: string,
  department: string | undefined,
  onProgress: SopProgressHandler
): Promise<SopStreamResult> {
  return postAndRead(
    "/api/sops/template",
    { slug, department },
    onProgress,
    "Couldn't open that template. Check your connection and try again."
  );
}

async function postAndRead(
  url: string,
  body: Record<string, unknown>,
  onProgress: SopProgressHandler,
  unreachableError: string
): Promise<SopStreamResult> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    return { error: unreachableError };
  }

  if (!response.body) {
    return { error: "Generation failed. Please try again." };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let result: SopStreamResult | null = null;

  const handle = (line: string): void => {
    if (!line.trim()) return;
    let message: StreamMessage;
    try {
      message = JSON.parse(line) as StreamMessage;
    } catch {
      // A malformed line is not worth failing the whole generation over: the
      // terminal message is what decides the outcome.
      return;
    }
    if (message.type === "progress") {
      onProgress({
        title: message.title,
        description: message.description,
        trigger: message.trigger,
        steps: message.steps,
        definitions: message.definitions,
      });
    } else if (message.type === "done") {
      result = { draft: message.draft, remaining: message.remaining };
    } else {
      result = { error: message.error, remaining: message.remaining };
    }
  };

  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      // Everything before the last newline is a complete line; the remainder
      // is a partial one and stays buffered.
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) handle(line);
    }
    handle(buffer);
  } catch {
    return { error: "The connection dropped mid-generation. Please try again." };
  }

  // A stream that ends without a terminal message means the function was cut
  // off (timeout, deploy, network); the draft is not recoverable.
  return result ?? { error: "Generation stopped before it finished. Please try again." };
}
