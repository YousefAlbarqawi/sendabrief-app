/**
 * POST /api/extension/sessions
 *
 * Receives one finished capture session from the Chrome extension: an
 * ordered array of clicks, each with a DOM label, a PII-redacted annotated
 * screenshot (data URL), the highlight box, and — if narration was on — the
 * *whole session's* raw narration transcript (one continuous recording,
 * transcribed once; see api/extension/transcribe/route.ts and offscreen.ts).
 *
 * Narration isn't matched to a step until it gets here. If present, one
 * Claude Haiku call (assignNarrationToSteps) is given the full transcript
 * plus the ordered list of clicks and segments the narration across them by
 * content — matching live chunk-arrival timing to steps was a poor
 * approximation of what was actually being narrated when. Per step, a second
 * Claude Haiku call (generateStepText) turns the label + structured context
 * (and that step's assigned narration slice, if any) into plain-language
 * instruction text, further cleaning the narration itself in the process —
 * live ASR is full of filler words and disfluencies, so the "Narration:"
 * caption shown in the review editor is Haiku's cleaned version, not the raw
 * one. Haiku sees the label/context/narration only — never the raw image —
 * per the "no AI reading screenshot pixels directly" rule. The screenshot
 * itself is uploaded as-is to Supabase Storage and referenced from the step
 * so the review editor can show it.
 *
 * Real API route (not a Server Action) because the extension is a different
 * origin — Server Actions are same-app POST-only RPCs, not a public HTTP API.
 * Auth: bearer extension token, see src/lib/extension-auth.ts.
 */

import Anthropic from "@anthropic-ai/sdk";
import type { NextRequest } from "next/server";
import { getAdminClient } from "@/lib/supabase/admin";
import {
  validateExtensionToken,
  extApiError,
  extApiOk,
  EXTENSION_CORS_HEADERS,
} from "@/lib/extension-auth";
import { recordingReviewPath } from "@/lib/recording-review-path";
import type { SopStep } from "@/types/supabase";

export const runtime = "nodejs";

const BUCKET = "sop-recording-screenshots";

/** Anonymous captures are capped tighter than signed-in ones: every step is a
 *  screenshot upload, and this is the only path that writes to Storage
 *  without an account behind it. */
const ANON_MAX_RECORDING_STEPS = 60;
const ANON_RECORDING_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const HAIKU_MODEL = "claude-haiku-4-5";

interface IncomingStep {
  label: string;
  /** data:image/... base64 screenshot, already PII-redacted client-side. */
  screenshot?: string;
  annotationBox?: { x: number; y: number; width: number; height: number };
  /** Populated server-side from assignNarrationToSteps before generateStepText
   *  runs — the extension no longer sends this per step (see IncomingSession
   *  .rawNarrationTranscript below). */
  narrationTranscript?: string;
  /** Page title / URL at time of click — extra context for Haiku, not stored. */
  pageContext?: string;
  /** Synthetic "Navigate to <url>" step seeded when recording starts — use
   *  the label verbatim instead of running it through Haiku, which would
   *  otherwise paraphrase a URL as if it were a clicked element. */
  isNavigation?: boolean;
}

interface IncomingSession {
  title?: string;
  sourceUrl?: string;
  /** The whole recording session's narration audio, transcribed once as a
   *  single file — absent if narration was off, or nothing was said. */
  rawNarrationTranscript?: string;
  steps: IncomingStep[];
}

const client = new Anthropic();

const STEP_TEXT_SYSTEM_PROMPT = `You turn a single captured click from a screen-recording SOP tool into one plain-language instruction step, and, when the person narrated what they were doing out loud, clean up that narration too.

Style rules for the instruction (match Tango/Scribe conventions):
- Subject-first active imperative: "Click '<label>'" or "Open the <label> menu" etc.
- One short sentence, no filler, no meta-commentary.
- NEVER use an em dash (—) or en dash (–). Use a colon, comma, or full stop instead.
- When narration is provided, prefer what the person actually said/intended over a generic paraphrase of the raw DOM label. The label is fallback context, not the primary source, whenever narration disagrees or adds detail.
- Never invent details not present in the label, page context, or narration.
- Never include any typed text or field values: none were captured, and none should be implied.

Rules for cleaning narration (only when narration is provided, and it is live speech-to-text over a few seconds of audio, so it's often full of filler words and disfluencies):
- Remove filler words ("um", "uh", "like", "so yeah") and disfluencies (false starts, stutters, repeated words).
- Fix grammar; keep it concise.
- Preserve the person's own words and meaning: do not generalize it into the instruction's wording, do not add anything they didn't say.
- If the narration is empty, silence mis-transcribed as noise, or has no usable content, omit "cleanedNarration" entirely.

Respond with ONLY a JSON object, no markdown code fences, no preamble:
{"instruction": "...", "cleanedNarration": "..."}
Omit the "cleanedNarration" key entirely if there was no usable narration.`;

interface StepTextResult {
  text: string;
  cleanedNarration?: string;
}

function parseStepTextResponse(raw: string, label: string): StepTextResult {
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/.exec(raw.trim());
  const jsonText = fenced ? fenced[1] : raw;
  try {
    const parsed = JSON.parse(jsonText) as { instruction?: string; cleanedNarration?: string };
    const text = parsed.instruction?.trim();
    if (!text) return { text: `Click "${label}"` };
    const cleanedNarration = parsed.cleanedNarration?.trim();
    return cleanedNarration ? { text, cleanedNarration } : { text };
  } catch {
    return { text: `Click "${label}"` };
  }
}

async function generateStepText(step: IncomingStep, index: number): Promise<StepTextResult> {
  const label = step.label?.trim() || `Element ${index + 1}`;
  const context = step.pageContext ? ` (on page: ${step.pageContext})` : "";
  const narration = step.narrationTranscript?.trim();
  const narrationLine = narration ? `\nSpoken narration during this click: "${narration}"` : "";
  try {
    const response = await client.messages.create({
      model: HAIKU_MODEL,
      max_tokens: 256,
      system: STEP_TEXT_SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: `Clicked element label: "${label}"${context}${narrationLine}`,
        },
      ],
    });
    const block = response.content.find((b) => b.type === "text");
    const raw = block && block.type === "text" ? block.text.trim() : "";
    return raw ? parseStepTextResponse(raw, label) : { text: `Click "${label}"` };
  } catch {
    // Haiku call failed — fall back to a mechanical instruction rather than
    // dropping the step; the user can still edit it in the review editor.
    return { text: `Click "${label}"` };
  }
}

const NARRATION_ASSIGNMENT_SYSTEM_PROMPT = `You are given a full speech-to-text transcript of someone narrating out loud while they clicked through a software workflow, plus the ordered list of elements they clicked.

The transcript is continuous and roughly follows the same order as the clicks, but speech and clicks were never precisely time-aligned, so treat this as a segmentation problem, not a timing one. Segment the transcript and assign each portion to whichever click it most plausibly describes, preserving order (narration for an earlier click should not be assigned to a later one, and vice versa). A click can get no narration at all if nothing was said about it, so don't force an assignment onto every click.

Never use an em dash (—) or en dash (–) in any assigned narration; use a colon, comma, or full stop.

While assigning, also clean up what you assign: remove filler words ("um", "uh", "like", "so yeah"), false starts, and stutters/repeats; fix grammar; keep it concise. Preserve the person's own words and intent: never invent anything they didn't say, and never assign the same spoken content to more than one click.

Respond with ONLY a JSON array of strings, exactly as many entries as there are clicks, in the same order as given. Use "" for any click with no narration. No markdown, no preamble, no extra keys.`;

/** One Claude call, given the whole session's raw narration transcript and
 *  the ordered list of clicks, returns a same-length array of per-click
 *  narration snippets (already cleaned; "" where nothing was said). Never
 *  throws — a failed or malformed response degrades to no narration for any
 *  step rather than blocking the upload, since screenshots + step text are
 *  independently useful without it. */
async function assignNarrationToSteps(
  steps: IncomingStep[],
  rawTranscript: string
): Promise<string[]> {
  const noNarration = () => steps.map(() => "");
  const clickList = steps
    .map((s, i) => {
      const label = s.label?.trim() || `Element ${i + 1}`;
      const context = s.pageContext ? ` (on page: ${s.pageContext})` : "";
      return `${i + 1}. "${label}"${context}`;
    })
    .join("\n");

  try {
    const response = await client.messages.create({
      model: HAIKU_MODEL,
      max_tokens: 4096,
      system: NARRATION_ASSIGNMENT_SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: `Clicks in order:\n${clickList}\n\nFull narration transcript:\n"${rawTranscript}"`,
        },
      ],
    });
    const block = response.content.find((b) => b.type === "text");
    const raw = block && block.type === "text" ? block.text.trim() : "";
    if (!raw) return noNarration();

    const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/.exec(raw);
    const parsed = JSON.parse(fenced ? fenced[1] : raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length !== steps.length) return noNarration();
    return parsed.map((v) => (typeof v === "string" ? v.trim() : ""));
  } catch {
    return noNarration();
  }
}

/** How many steps are processed at once.
 *
 *  Each step makes a Haiku call, a Storage upload, and a signed-URL call.
 *  Running them strictly in order made a session's upload time grow linearly
 *  at roughly two seconds a step, so a dozen clicks left the extension
 *  sitting on "Finishing…" for half a minute. Capped rather than unbounded
 *  so a 60-step anonymous session doesn't open 180 sockets at once or lean
 *  on the Anthropic rate limit: the SDK retries a 429, but generateStepText
 *  swallows a final failure into mechanical "Click ..." text, which is a
 *  silent quality loss rather than a visible error. */
const STEP_CONCURRENCY = 8;

/** Bounded-concurrency map. Results keep the input's order regardless of the
 *  order the work finishes in, which matters here because a step's position
 *  in the array IS its step number. */
async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    for (;;) {
      const index = cursor++;
      if (index >= items.length) return;
      results[index] = await fn(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}

/** Uploads one step's image and returns a signed URL for it. Returns
 *  undefined for anything that fails or isn't there: a step with no picture
 *  is still a usable step, so a Storage hiccup must not fail the session. */
async function uploadStepScreenshot(
  admin: ReturnType<typeof getAdminClient>,
  screenshot: string | undefined,
  opts: {
    isAnonymous: boolean;
    tokenId: string;
    userId: string | null;
    index: number;
    stamp: number;
  }
): Promise<string | undefined> {
  if (!screenshot) return undefined;
  const parsed = parseDataUrl(screenshot);
  if (!parsed) return undefined;

  // One timestamp for the whole session plus the step index: these run
  // concurrently now, so a per-step Date.now() is no longer a meaningful
  // discriminator, while the index always is.
  const path = opts.isAnonymous
    ? `anon/${opts.tokenId}/${opts.stamp}-${opts.index}.${parsed.ext}`
    : `${opts.userId}/${opts.stamp}-${opts.index}.${parsed.ext}`;

  const { error: uploadError } = await admin.storage
    .from(BUCKET)
    .upload(path, parsed.buffer, { contentType: parsed.mime, upsert: false });
  if (uploadError) return undefined;

  const { data: signed } = await admin.storage
    .from(BUCKET)
    .createSignedUrl(path, opts.isAnonymous ? 60 * 60 * 24 * 30 : 60 * 60 * 24 * 365);
  return signed?.signedUrl;
}

function parseDataUrl(dataUrl: string): { buffer: Buffer; mime: string; ext: string } | null {
  const match = /^data:(image\/(png|jpeg|jpg|webp));base64,(.+)$/.exec(dataUrl);
  if (!match) return null;
  const mime = match[1];
  const ext = match[2] === "jpg" ? "jpeg" : match[2];
  return { buffer: Buffer.from(match[3], "base64"), mime, ext };
}

export async function OPTIONS(): Promise<Response> {
  return new Response(null, { status: 204, headers: EXTENSION_CORS_HEADERS });
}

/**
 * GET /api/extension/sessions
 *
 * Lists this user's saved recording sessions for the extension's side panel,
 * so past recordings are found there instead of in a list on the web
 * dashboard's /dashboard/sops/new/recording page.
 */
export async function GET(req: NextRequest): Promise<Response> {
  const auth = await validateExtensionToken(req);
  if ("error" in auth) return extApiError(auth.error, auth.status);
  const { userId, tokenId, isAnonymous } = auth.ctx;

  const admin = getAdminClient();
  // An anonymous session has no user to scope by, so it's scoped to the token
  // that captured it — which is exactly as private, since the token is a
  // secret held only by that visitor's extension.
  const query = admin
    .from("recording_sessions")
    .select("id, title, steps, created_at, imported_at")
    .order("created_at", { ascending: false })
    .limit(50);
  const { data, error } = await (isAnonymous
    ? query.eq("anon_token_id", tokenId)
    : query.eq("user_id", userId!));

  if (error) return extApiError("Failed to load capture sessions.", 500);

  // One lookup for the whole list, not one per row: the answer depends on the
  // account, not the session, and the sessionId only ever changes the query
  // string. Opening any saved recording during onboarding should land in the
  // flow for the same reason a freshly finished one does.
  const reviewPathFor = await (async () => {
    const template = await recordingReviewPath("__ID__", {
      userId: userId ?? null,
      workspaceId: auth.ctx.workspaceId ?? null,
      isAnonymous,
    });
    return (id: string) => template.replace("__ID__", encodeURIComponent(id));
  })();

  return extApiOk({
    sessions: (data ?? []).map((row) => ({
      id: row.id,
      title: row.title,
      stepCount: Array.isArray(row.steps) ? (row.steps as SopStep[]).length : 0,
      createdAt: row.created_at,
      imported: row.imported_at != null,
      /** Absent on older deployments, so the extension keeps a fallback. */
      reviewPath: reviewPathFor(row.id),
    })),
  });
}

export async function POST(req: NextRequest): Promise<Response> {
  const auth = await validateExtensionToken(req);
  if ("error" in auth) return extApiError(auth.error, auth.status);
  const { userId, workspaceId, tokenId, isAnonymous } = auth.ctx;

  let body: IncomingSession;
  try {
    body = (await req.json()) as IncomingSession;
  } catch {
    return extApiError("Invalid JSON body.", 400);
  }

  if (!Array.isArray(body.steps) || body.steps.length === 0) {
    return extApiError("Session must include at least one step.", 400);
  }
  const maxSteps = isAnonymous ? ANON_MAX_RECORDING_STEPS : 200;
  if (body.steps.length > maxSteps) {
    return extApiError(`Session has too many steps (max ${maxSteps}).`, 400);
  }

  const admin = getAdminClient();

  const rawNarrationTranscript = body.rawNarrationTranscript?.trim();
  const assignedNarrations = rawNarrationTranscript
    ? await assignNarrationToSteps(body.steps, rawNarrationTranscript)
    : body.steps.map(() => "");

  // Steps are independent of one another, so they're processed concurrently
  // (see STEP_CONCURRENCY) and each step's Haiku call runs alongside its own
  // image upload rather than after it. mapWithConcurrency preserves order,
  // so `order: index + 1` below stays correct.
  const stamp = Date.now();
  const steps: SopStep[] = await mapWithConcurrency(
    body.steps,
    STEP_CONCURRENCY,
    async (rawStep, i) => {
      const incoming: IncomingStep = {
        ...rawStep,
        narrationTranscript: assignedNarrations[i] || undefined,
      };

      const [stepResult, screenshotUrl] = await Promise.all([
        incoming.isNavigation
          ? Promise.resolve<StepTextResult>({
              text: incoming.label?.trim() || "Navigate to the starting page",
            })
          : generateStepText(incoming, i),
        uploadStepScreenshot(admin, incoming.screenshot, {
          isAnonymous,
          tokenId,
          userId: userId ?? null,
          index: i,
          stamp,
        }),
      ]);

      // Prefer Haiku's cleaned narration; fall back to the raw transcript if
      // Haiku's call failed or returned no usable narration, rather than
      // dropping it — the raw version is still better than nothing.
      const narrationTranscript = stepResult.cleanedNarration ?? incoming.narrationTranscript;

      return {
        order: i + 1,
        text: stepResult.text,
        ...(screenshotUrl ? { screenshotUrl } : {}),
        ...(incoming.annotationBox ? { annotationBox: incoming.annotationBox } : {}),
        ...(narrationTranscript ? { narrationTranscript } : {}),
      };
    }
  );

  const title = body.title?.trim() || `Screen recording: ${new Date().toLocaleDateString()}`;

  const { data: inserted, error: insertError } = await admin
    .from("recording_sessions")
    .insert({
      user_id: userId,
      workspace_id: workspaceId,
      title,
      status: "completed",
      steps,
      source_url: body.sourceUrl ?? null,
      // Anonymous captures belong to the token that made them and expire on
      // their own; a signed-in one belongs to the user forever.
      ...(isAnonymous
        ? {
            anon_token_id: tokenId,
            expires_at: new Date(Date.now() + ANON_RECORDING_TTL_MS).toISOString(),
          }
        : {}),
    })
    .select("id")
    .single();

  if (insertError || !inserted) {
    return extApiError("Failed to save the recording session.", 500);
  }

  // Where the extension should open this recording. Decided here so the
  // destination can change without a Chrome Web Store review: see
  // lib/recording-review-path.ts.
  const reviewPath = await recordingReviewPath(inserted.id, {
    userId: userId ?? null,
    workspaceId: workspaceId ?? null,
    isAnonymous,
  });

  return extApiOk({ sessionId: inserted.id, stepCount: steps.length, isAnonymous, reviewPath });
}
