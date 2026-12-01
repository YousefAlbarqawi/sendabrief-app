"use server";

import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@/lib/supabase/server";
import { getAuthedUser } from "@/lib/require-auth";
import type { SopStep } from "@/types/supabase";

const client = new Anthropic();
const MODEL = "claude-haiku-4-5";

export interface GenerateRecordingSummaryResult {
  title?: string;
  description?: string;
  error?: string;
}

interface ClaudeSummaryResponse {
  title?: string;
  description?: string;
}

/** Read-only look at a captured session's steps to suggest a title and
 *  description — does not mark the session as imported (see
 *  getRecordingSession in list-recording-sessions.ts for that). */
export async function generateRecordingSummary(
  sessionId: string
): Promise<GenerateRecordingSummaryResult> {
  const user = await getAuthedUser();
  if (!user) return { error: "Not authenticated." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("recording_sessions")
    .select("id, steps, user_id")
    .eq("id", sessionId)
    .eq("user_id", user.id)
    .single();

  if (error || !data) return { error: "Capture session not found." };

  const steps = (data.steps as SopStep[]) ?? [];
  if (steps.length === 0) return { error: "This session has no captured steps." };

  const stepList = steps.map((s, i) => `${i + 1}. ${s.text}`).join("\n");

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

Reply with ONLY a JSON object: {"title": "<concise process title, e.g. \\"Approve a client invoice in QuickBooks\\">", "description": "<one sentence describing what the process accomplishes and when someone would follow it>"}

Return ONLY valid JSON, no markdown, no preamble.`,
        },
      ],
    });

    const textBlock = message.content.find((b) => b.type === "text");
    if (!textBlock || textBlock.type !== "text") {
      return { error: "Failed to generate a title and description." };
    }

    const cleaned = textBlock.text
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();

    let parsed: ClaudeSummaryResponse;
    try {
      parsed = JSON.parse(cleaned) as ClaudeSummaryResponse;
    } catch {
      return { error: "Failed to generate a title and description." };
    }

    if (!parsed.title?.trim() || !parsed.description?.trim()) {
      return { error: "Failed to generate a title and description." };
    }

    return { title: parsed.title.trim(), description: parsed.description.trim() };
  } catch {
    return { error: "Failed to generate a title and description. Try again or enter them manually." };
  }
}
