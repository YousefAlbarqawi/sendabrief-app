"use server";

import Anthropic from "@anthropic-ai/sdk";
import { createHash } from "crypto";
import { getAdminClient } from "@/lib/supabase/admin";
import { consumeAnonGeneration } from "@/lib/anon-guard";
import { extractJsonBlock } from "@/lib/parse-claude-json";
import { markLastStepAsEnd } from "@/features/sop-generator/lib/mark-last-step-as-end";
import type { SopStep } from "@/types/supabase";
import type { SopDraft, GenerateSopResult } from "@/features/sop-generator/types";

/**
 * Turns an anonymous screen-recording capture into a SopDraft, for /try.
 *
 * Mirrors generate-recording-summary.ts, but scoped by the extension token
 * the page is holding rather than by a user id — the token is the only proof
 * of ownership an anonymous visitor has. It's hashed here and compared
 * against the stored hash, exactly as /api/extension/* does.
 *
 * The steps themselves are already structured by the extension, so unlike the
 * other inputs this makes one cheap Haiku call for a title and description
 * rather than a full extraction pass.
 */

const client = new Anthropic();
const MODEL = "claude-haiku-4-5";

interface SummaryResponse {
  title?: string;
  description?: string;
}

export async function buildAnonRecordingDraft(
  sessionId: string,
  rawToken: string
): Promise<GenerateSopResult & { remaining?: number }> {
  if (!rawToken.startsWith("sbext_")) {
    return { error: "That recording session is no longer connected. Reload and try again." };
  }

  const admin = getAdminClient();
  const tokenHash = createHash("sha256").update(rawToken).digest("hex");

  const { data: tokenRow } = await admin
    .from("extension_tokens")
    .select("id, user_id, revoked_at, expires_at")
    .eq("token_hash", tokenHash)
    .maybeSingle();

  // Must be an anonymous, live token. A signed-in token has its own flow and
  // must not be usable to pull sessions through the public endpoint.
  if (
    !tokenRow ||
    tokenRow.user_id !== null ||
    tokenRow.revoked_at ||
    (tokenRow.expires_at && new Date(tokenRow.expires_at) < new Date())
  ) {
    return { error: "That recording session has expired. Reload the page to reconnect." };
  }

  const { data: session } = await admin
    .from("recording_sessions")
    .select("id, steps, title")
    .eq("id", sessionId)
    .eq("anon_token_id", tokenRow.id)
    .maybeSingle();

  if (!session) return { error: "Recording not found." };

  const steps = (session.steps as SopStep[]) ?? [];
  if (steps.length === 0) return { error: "That recording has no captured steps." };

  // The model spend starts here, not at token minting or capture — connecting
  // the extension is free, turning a capture into a SOP is what counts.
  const guard = await consumeAnonGeneration();
  if (!guard.ok) return { error: guard.error };

  const stepList = steps.map((s, i) => `${i + 1}. ${s.text}`).join("\n");
  let title = session.title || "Screen recording";
  let description: string | null = null;

  try {
    const message = await client.messages.create({
      model: MODEL,
      max_tokens: 250,
      messages: [
        {
          role: "user",
          content: `You write a short title and a one-sentence description for a step-by-step SOP (standard operating procedure), based on the sequence of steps a screen recording captured.

Steps:
${stepList}

Reply with ONLY a JSON object: {"title": "<concise process title>", "description": "<one sentence describing what the process accomplishes and when someone would follow it>"}

Return ONLY valid JSON, no markdown, no preamble.`,
        },
      ],
    });

    const block = message.content.find((b) => b.type === "text");
    if (block && block.type === "text") {
      const parsed = JSON.parse(extractJsonBlock(block.text)) as SummaryResponse;
      if (parsed.title?.trim()) title = parsed.title.trim();
      if (parsed.description?.trim()) description = parsed.description.trim();
    }
  } catch (err) {
    // A failed title suggestion is cosmetic — the captured steps are the
    // valuable part, so fall through with the session's own title rather
    // than failing the whole import.
    console.error("[buildAnonRecordingDraft] summary failed", err);
  }

  const draft: SopDraft = {
    title,
    trigger: null,
    steps: markLastStepAsEnd(steps),
    roles: [],
    notes: description,
    definitions: [],
    inputType: "screen_recording",
    rawContent: "",
  };

  return { draft, remaining: guard.remaining };
}

export interface AnonRecordingSession {
  id: string;
  title: string;
  stepCount: number;
  createdAt: string;
}

/** Lists captures made by this anonymous token, newest first. */
export async function listAnonRecordingSessions(
  rawToken: string
): Promise<{ sessions?: AnonRecordingSession[]; error?: string }> {
  if (!rawToken.startsWith("sbext_")) return { sessions: [] };

  const admin = getAdminClient();
  const tokenHash = createHash("sha256").update(rawToken).digest("hex");

  const { data: tokenRow } = await admin
    .from("extension_tokens")
    .select("id, user_id")
    .eq("token_hash", tokenHash)
    .maybeSingle();

  if (!tokenRow || tokenRow.user_id !== null) return { sessions: [] };

  const { data } = await admin
    .from("recording_sessions")
    .select("id, title, steps, created_at")
    .eq("anon_token_id", tokenRow.id)
    .order("created_at", { ascending: false })
    .limit(20);

  return {
    sessions: (data ?? []).map((row) => ({
      id: row.id,
      title: row.title,
      stepCount: Array.isArray(row.steps) ? (row.steps as SopStep[]).length : 0,
      createdAt: row.created_at,
    })),
  };
}
