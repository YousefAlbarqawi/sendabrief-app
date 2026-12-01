"use server";

import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getPlanLimits } from "@/lib/plan-gates";
import type { SopDraft } from "@/features/sop-generator/types";
import type { Database, PlanTier } from "@/types/supabase";

type SopRow = Database["public"]["Tables"]["sops"]["Row"];

export interface ConflictingSop {
  id: string;
  title: string;
  trigger: string | null;
  steps: SopRow["steps"];
  roles: string[];
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface DetectConflictResult {
  /** Plan doesn't include conflict detection - caller should proceed with normal save */
  skipped?: boolean;
  conflict?: ConflictingSop;
  /** Claude's plain-English explanation of why this was flagged */
  reason?: string;
  error?: string;
}

interface ClaudeConflictResponse {
  match: number | null;
  reason: string | null;
}

const client = new Anthropic();

type SopSummaryRow = Pick<SopRow, "id" | "title" | "trigger" | "steps" | "roles" | "notes" | "created_at" | "updated_at">;

function buildExistingSummary(sop: SopSummaryRow, index: number): string {
  const stepSnippet = sop.steps
    .slice(0, 3)
    .map((s) => s.text.slice(0, 80))
    .join(" | ");
  return `[${index}] id="${sop.id}" title="${sop.title}" trigger="${sop.trigger ?? "none"}" roles="${sop.roles.join(", ")}" steps=${sop.steps.length} first_steps="${stepSnippet}"`;
}

function buildNewDraftSummary(draft: SopDraft): string {
  const stepSnippet = draft.steps
    .slice(0, 3)
    .map((s) => s.text.slice(0, 80))
    .join(" | ");
  return `title="${draft.title}" trigger="${draft.trigger ?? "none"}" roles="${draft.roles.join(", ")}" steps=${draft.steps.length} first_steps="${stepSnippet}"`;
}

export async function detectSopConflict(
  draft: SopDraft
): Promise<DetectConflictResult> {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "Not authenticated." };
  }

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);

  if (!workspaceId) {
    return { error: "Could not determine workspace." };
  }

  // Conflict detection is a Pro feature
  const { data: workspace, error: wsError } = await supabase
    .from("workspaces")
    .select("plan")
    .eq("id", workspaceId as string)
    .single();

  if (wsError || !workspace) {
    return { error: "Could not load workspace plan." };
  }

  if (!getPlanLimits((workspace.plan ?? "free") as PlanTier).conflictDetection) {
    return { skipped: true };
  }

  const { data: existingSops, error: fetchError } = await supabase
    .from("sops")
    .select("id, title, trigger, steps, roles, notes, created_at, updated_at")
    .eq("workspace_id", workspaceId as string)
    .order("updated_at", { ascending: false });

  if (fetchError) {
    return { error: "Could not fetch existing SOPs." };
  }

  if (!existingSops || existingSops.length === 0) {
    return {};
  }

  const summaries = existingSops
    .map((s, i) => buildExistingSummary(s, i))
    .join("\n");

  const newSummary = buildNewDraftSummary(draft);

  if (!process.env.ANTHROPIC_API_KEY) {
    return { skipped: true };
  }

  try {
    const message = await client.messages.create({
      model: "claude-haiku-4-5",
      max_tokens: 128,
      messages: [
        {
          role: "user",
          content: `You are a duplicate-process detector for a SOP library. Given a new SOP draft and a list of existing SOPs, determine if the new draft describes substantially the same process as any existing SOP.

Compare based on: process purpose, trigger conditions, roles involved, and step sequence. Ignore minor wording differences. Only flag a match when it's clearly the same real-world workflow.

New draft:
${newSummary}

Existing SOPs:
${summaries}

Reply with ONLY a JSON object:
- If a conflict exists: {"match": <index number>, "reason": "<one concise sentence explaining why these are the same process>"}
- If no conflict: {"match": null, "reason": null}

Do NOT flag as conflicts: different departments doing similar things, generic overlapping steps, or processes with different triggers. Return ONLY valid JSON.`,
        },
      ],
    });

    const textBlock = message.content.find((b) => b.type === "text");
    if (!textBlock || textBlock.type !== "text") return {};

    let parsed: ClaudeConflictResponse;
    try {
      const cleaned = textBlock.text
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/, "")
        .trim();
      parsed = JSON.parse(cleaned) as ClaudeConflictResponse;
    } catch {
      return {};
    }

    if (parsed.match === null || parsed.match === undefined) return {};

    const matched = existingSops[parsed.match];
    if (!matched) return {};

    return {
      conflict: {
        id: matched.id,
        title: matched.title,
        trigger: matched.trigger,
        steps: matched.steps,
        roles: matched.roles,
        notes: matched.notes,
        created_at: matched.created_at,
        updated_at: matched.updated_at,
      },
      reason: parsed.reason ?? undefined,
    };
  } catch {
    // Conflict detection failure is non-fatal - let the user save normally
    return { skipped: true };
  }
}
