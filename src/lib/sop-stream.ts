/**
 * Shared streaming for both SOP extraction pipelines.
 *
 * Every SOP generation is one forced tool call whose arguments the model
 * writes over tens of seconds. This module owns the part that is identical
 * either side of it: reading the tool call as it is written, turning each
 * prefix into something renderable, and recovering the finished object.
 * src/lib/sop-generation.ts (transcript, text, voice) and
 * src/lib/document-extraction.ts (PDF, Word, PowerPoint) differ in prompt,
 * schema extras and error copy, not in any of this.
 */

import type Anthropic from "@anthropic-ai/sdk";
import type { SopDefinition, SopStepType } from "@/types/supabase";
import { detailsToRichText, type ClaudeSOPStep } from "@/lib/sop-step-parsing";
import { parsePartialJson } from "@/lib/partial-json";

/** Floor between progress callbacks. The model emits JSON a few characters at
 *  a time; forwarding every delta would be hundreds of messages a second for
 *  no visible gain. A step appearing always flushes immediately regardless. */
const PROGRESS_INTERVAL_MS = 150;

/** A step as it exists mid-generation: enough to render, not yet parsed into
 *  a real SopStep (no ids, branch targets unresolved, text possibly
 *  half-written). Carries every field the draft editor shows on a step, so a
 *  preview can render the same row rather than an approximation of it. */
export interface SopGenerationStepPreview {
  order: number;
  text: string;
  type?: SopStepType;
  /** The model's "due"; becomes the step's `sla` in the finished draft. */
  due?: string | null;
  /** The model's "details", already through the same markdown-to-HTML pass
   *  the finished draft uses, so the preview renders the identical body. */
  richText?: string | null;
  /** A decision's answers. `targetOrder` is the model's own numbering: it can
   *  point at a step that has not been written yet, since a decision is
   *  usually drafted before the branches it leads to. */
  branches?: Array<{ label: string; targetOrder: number | null }>;
}

/** Partial SOP, emitted repeatedly while the model is still writing. */
export interface SopGenerationProgress {
  title?: string;
  /** The model's "description"; becomes the draft's `notes`. */
  description?: string | null;
  trigger?: string | null;
  steps: SopGenerationStepPreview[];
  /** Written last, after every step, so this fills in at the very end. */
  definitions: SopDefinition[];
}

/** The tool call's arguments. Both prompts emit this same shape. */
export interface StreamedSopResponse {
  title?: string;
  description?: string | null;
  trigger?: string | null;
  steps?: ClaudeSOPStep[];
  roles?: string[];
  definitions?: SopDefinition[];
  error?: string;
}

/**
 * The subset of the SDK's message stream this needs: the raw events, and the
 * assembled message at the end.
 */
type SopToolStream = AsyncIterable<Anthropic.MessageStreamEvent> & {
  finalMessage: () => Promise<Anthropic.Message>;
};

export interface ConsumedSopStream {
  /** The tool call's arguments, or null if the response carried no tool use. */
  parsed: StreamedSopResponse | null;
  /** True when the model ran out of output tokens mid-SOP. */
  truncated: boolean;
}

/**
 * Pulls whatever is renderable out of a half-written tool call.
 *
 * Steps are kept only while they have both an order and some text, so a step
 * object that has just opened doesn't flash an empty row into the UI.
 */
export function toSopProgress(
  partial: StreamedSopResponse | null
): SopGenerationProgress | null {
  if (!partial) return null;

  const steps = Array.isArray(partial.steps)
    ? partial.steps
        .filter((s): s is ClaudeSOPStep => !!s && typeof s.order === "number" && !!s.text)
        .map((s) => ({
          order: s.order,
          text: s.text,
          type: s.type,
          due: s.due ?? null,
          // Same conversion toSopSteps runs, so the body the preview shows is
          // byte-for-byte the body the finished step will carry.
          richText: s.details ? detailsToRichText(s.details) : null,
          // A branch with no label yet is an empty row; wait for its text.
          branches: Array.isArray(s.branches)
            ? s.branches
                .filter((b) => !!b?.label)
                .map((b) => ({ label: b.label!, targetOrder: b.targetOrder ?? null }))
            : undefined,
        }))
    : [];

  // A definition with no term yet is an empty row: it would flash a blank
  // glossary line into the section for one tick and then fill.
  const definitions = Array.isArray(partial.definitions)
    ? partial.definitions.filter((d) => !!d?.term)
    : [];

  if (!partial.title && steps.length === 0) return null;

  return {
    title: partial.title,
    description: partial.description ?? null,
    trigger: partial.trigger ?? null,
    steps,
    definitions,
  };
}

/**
 * Last-resort read of a tool call the SDK could not parse. Returns null
 * unless what survives is a real SOP, so a half-written one is reported as a
 * failure rather than handed over as if it were finished.
 */
function salvageFromBuffer(streamedJson: string): StreamedSopResponse | null {
  const salvaged = parsePartialJson<StreamedSopResponse>(streamedJson);
  if (!salvaged?.title || !Array.isArray(salvaged.steps) || salvaged.steps.length < 2) {
    return null;
  }
  return salvaged;
}

/**
 * Reads a forced SOP tool call to completion, reporting the SOP as it is
 * written when a caller is watching.
 *
 * Callers that pass `onProgress` should also use the eager-input-streaming
 * variant of their tool: without it the API buffers the whole tool call and
 * releases it in one burst at the end, which defeats the point. The cost of
 * eager streaming is that the arguments are no longer guaranteed to parse,
 * which is what the salvage path below covers.
 */
export async function consumeSopToolStream(
  stream: SopToolStream,
  onProgress?: (progress: SopGenerationProgress) => void
): Promise<ConsumedSopStream> {
  /** Everything the tool call has emitted, for the salvage path below. */
  let streamedJson = "";
  let streamedStopReason: string | null = null;

  if (onProgress) {
    let lastEmit = 0;
    let lastStepCount = 0;

    for await (const event of stream) {
      if (event.type === "message_delta" && event.delta.stop_reason) {
        streamedStopReason = event.delta.stop_reason;
        continue;
      }
      if (event.type !== "content_block_delta" || event.delta.type !== "input_json_delta") {
        continue;
      }
      streamedJson += event.delta.partial_json;

      const progress = toSopProgress(parsePartialJson<StreamedSopResponse>(streamedJson));
      if (!progress) continue;

      // A new step always flushes, so steps land the moment they exist;
      // between steps, the text filling in is throttled.
      const now = Date.now();
      const stepAppeared = progress.steps.length !== lastStepCount;
      if (!stepAppeared && now - lastEmit < PROGRESS_INTERVAL_MS) continue;

      lastStepCount = progress.steps.length;
      lastEmit = now;
      onProgress(progress);
    }
  }

  // Truncation is checked off the stream as well as the finished message,
  // because with eager streaming a truncated tool call can leave the SDK
  // unable to parse the block at all - and "too long" is a far more useful
  // thing to tell someone than a generic failure.
  if (streamedStopReason === "max_tokens") {
    return { parsed: null, truncated: true };
  }

  try {
    const message = await stream.finalMessage();
    if (message.stop_reason === "max_tokens") {
      return { parsed: null, truncated: true };
    }

    const toolBlock = message.content.find((b) => b.type === "tool_use");
    if (!toolBlock || toolBlock.type !== "tool_use") {
      return { parsed: null, truncated: false };
    }
    return { parsed: toolBlock.input as StreamedSopResponse, truncated: false };
  } catch (err) {
    // Only reachable on the eager path, and only when the emitted arguments
    // aren't valid JSON on their own. We watched the whole stream, so the
    // buffer is the same bytes the SDK just choked on: if the completed steps
    // in it stand up, use them rather than losing the generation.
    const salvaged = salvageFromBuffer(streamedJson);
    if (!salvaged) throw err;
    console.error("consumeSopToolStream: recovered a draft from the stream buffer", err);
    return { parsed: salvaged, truncated: false };
  }
}
