"use server";

import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@/lib/supabase/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { canEditSop } from "@/lib/sop-permissions";
import { getPlanLimits } from "@/lib/plan-gates";
import { isSupportedLocale, localeLabel } from "@/lib/sop-translation-locales";
import { extractJsonBlock } from "@/lib/parse-claude-json";
import type { SopDefinition, SopGrantRole, SopStep } from "@/types/supabase";

const client = new Anthropic();

/** A translation is roughly the same size as its input, so the budget has to
 *  cover the whole SOP payload plus expansion into the target language. Well
 *  under Haiku 4.5's 64k output ceiling, but generous enough that only truly
 *  oversized procedures hit it. */
const MAX_TRANSLATION_OUTPUT_TOKENS = 32000;

export interface TranslateSopResult {
  translationId?: string;
  error?: string;
  upgradeRequired?: true;
}

interface TranslatableBranchPayload {
  id: string;
  label: string;
}

interface TranslatableStepPayload {
  id: string;
  text: string;
  richText?: string;
  sla?: string;
  narrationTranscript?: string;
  branches?: TranslatableBranchPayload[];
}

interface TranslatableDefinitionPayload {
  term: string;
  definition: string;
}

interface TranslatablePayload {
  title: string;
  trigger: string | null;
  notes: string | null;
  steps: TranslatableStepPayload[];
  roles: string[];
  definitions: TranslatableDefinitionPayload[];
}

interface ClaudeTranslationResponse {
  title?: string;
  trigger?: string | null;
  notes?: string | null;
  steps?: TranslatableStepPayload[];
  roles?: string[];
  definitions?: TranslatableDefinitionPayload[];
}

/** Stable key for matching a step in Claude's response back to the original
 *  — the step's own `id` when present, otherwise its array position. Never
 *  persisted; only used to line up the request/response pair for this call. */
function stepKey(step: SopStep, index: number): string {
  return step.id ?? `__idx_${index}`;
}

function buildTranslationSystemPrompt(languageLabel: string): string {
  return `You are a professional technical translator translating a Standard Operating Procedure (SOP) into ${languageLabel}.

You will receive a JSON object with the translatable fields of an SOP. Translate every human-readable string value into ${languageLabel}, preserving meaning precisely. This is procedural/safety-relevant content, so accuracy matters far more than fluency or embellishment.

STRICT RULES:
- NEVER use an em dash (—) or en dash (–) in any translated value, even if the target language commonly uses one. Use a colon, comma, parentheses, or full stop instead.
- Preserve every "id" field EXACTLY as given: never translate, alter, or omit an id.
- Preserve the exact number and order of items in every array.
- For "richText" fields: this is HTML containing only <p>, <ul>, <li>, <strong>, <a href="...">, <br> tags. Translate ONLY the visible text content between tags. Never translate, add, remove, or alter any tag name or attribute (including href URLs).
- For "definitions": NEVER translate the "term" field (it is an acronym/abbreviation, kept as-is). Only translate "definition" (its plain-language expansion).
- If a field is null or absent, omit it from your response: never invent content that wasn't in the input.
- Return ONLY a JSON object with this exact shape. No markdown fences, no commentary, no preamble.
{"title": "...", "trigger": "..." or null, "notes": "..." or null, "steps": [{"id": "...", "text": "...", "richText": "...", "sla": "...", "narrationTranscript": "...", "branches": [{"id": "...", "label": "..."}]}], "roles": ["..."], "definitions": [{"term": "...", "definition": "..."}]}
Only include the optional per-step fields (richText/sla/narrationTranscript/branches) that were actually present in the corresponding input step.`;
}

function buildTranslatablePayload(sop: {
  title: string;
  trigger: string | null;
  notes: string | null;
  steps: SopStep[];
  roles: string[];
  definitions: SopDefinition[];
}): TranslatablePayload {
  return {
    title: sop.title,
    trigger: sop.trigger,
    notes: sop.notes,
    steps: sop.steps.map((step, index) => {
      const payload: TranslatableStepPayload = { id: stepKey(step, index), text: step.text };
      if (step.richText) payload.richText = step.richText;
      if (step.sla) payload.sla = step.sla;
      if (step.narrationTranscript) payload.narrationTranscript = step.narrationTranscript;
      if (step.branches && step.branches.length > 0) {
        payload.branches = step.branches.map((b) => ({ id: b.id, label: b.label }));
      }
      return payload;
    }),
    roles: sop.roles,
    definitions: sop.definitions,
  };
}

/** Merges Claude's translated fields onto a deep copy of the original steps
 *  — never trusts the AI response for anything but the translatable string
 *  fields it was asked for. Order, type, branch targets, and all media
 *  fields always come from the source, matched back by `stepKey`. */
function mergeStepsWithTranslation(
  originalSteps: SopStep[],
  translatedSteps: TranslatableStepPayload[]
): SopStep[] {
  const byKey = new Map(translatedSteps.map((t) => [t.id, t]));

  return originalSteps.map((step, index) => {
    const translated = byKey.get(stepKey(step, index));
    if (!translated) return { ...step };

    const merged: SopStep = { ...step };
    if (translated.text?.trim()) merged.text = translated.text.trim();
    if (step.richText && translated.richText?.trim()) merged.richText = translated.richText.trim();
    if (step.sla && translated.sla?.trim()) merged.sla = translated.sla.trim();
    if (step.narrationTranscript && translated.narrationTranscript?.trim()) {
      merged.narrationTranscript = translated.narrationTranscript.trim();
    }
    if (step.branches && step.branches.length > 0) {
      const labelById = new Map((translated.branches ?? []).map((b) => [b.id, b.label]));
      merged.branches = step.branches.map((b) => ({
        ...b,
        label: labelById.get(b.id)?.trim() || b.label,
      }));
    }
    return merged;
  });
}

function mergeDefinitionsWithTranslation(
  originalDefinitions: SopDefinition[],
  translatedDefinitions: TranslatableDefinitionPayload[]
): SopDefinition[] {
  const definitionByTerm = new Map(translatedDefinitions.map((d) => [d.term, d.definition]));
  return originalDefinitions.map((d) => ({
    term: d.term,
    definition: definitionByTerm.get(d.term)?.trim() || d.definition,
  }));
}

export async function translateSop(sopId: string, locale: string): Promise<TranslateSopResult> {
  if (!isSupportedLocale(locale)) {
    return { error: "Unsupported language." };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return { error: "You must be signed in." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx) return { error: "Could not determine workspace." };

  const { data: workspace, error: wsError } = await supabase
    .from("workspaces")
    .select("plan")
    .eq("id", workspaceId)
    .single();
  if (wsError || !workspace) return { error: "Could not load workspace plan." };

  if (!getPlanLimits(workspace.plan).translations) {
    return { error: "SOP translation is available on the Sendabrief Pro plan.", upgradeRequired: true };
  }

  const [{ data: sop, error: sopError }, { data: sopTeams }, { data: grantRow }] = await Promise.all([
    supabase
      .from("sops")
      .select("id, title, trigger, steps, roles, notes, definitions, content_version")
      .eq("id", sopId)
      .eq("workspace_id", workspaceId)
      .single(),
    supabase.from("team_sops").select("team_id").eq("sop_id", sopId),
    supabase.from("sop_grants").select("role").eq("sop_id", sopId).eq("user_id", user.id).maybeSingle(),
  ]);

  if (sopError || !sop) return { error: "SOP not found." };

  const sopTeamIds = (sopTeams ?? []).map((row) => row.team_id);
  const grantRole = (grantRow?.role ?? null) as SopGrantRole | null;

  if (!canEditSop(ctx, sopTeamIds, grantRole)) {
    return { error: "You don't have permission to translate this procedure." };
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return { error: "Anthropic API key is not configured. Add ANTHROPIC_API_KEY to .env.local." };
  }

  const payload = buildTranslatablePayload(sop);

  let parsed: ClaudeTranslationResponse;
  try {
    // Streamed so a long procedure can use a large output budget without
    // tripping the SDK's non-streaming request-duration guard.
    const message = await client.messages
      .stream({
        model: "claude-haiku-4-5",
        max_tokens: MAX_TRANSLATION_OUTPUT_TOKENS,
        system: buildTranslationSystemPrompt(localeLabel(locale)),
        messages: [{ role: "user", content: JSON.stringify(payload) }],
      })
      .finalMessage();

    // A truncated reply is invalid JSON, so catch it here rather than letting
    // JSON.parse surface it as an unreadable "Expected ',' or ']'" error.
    if (message.stop_reason === "max_tokens") {
      return {
        error: "This procedure is too long to translate in one pass. Try splitting it into shorter procedures.",
      };
    }

    const textBlock = message.content.find((b) => b.type === "text");
    if (!textBlock || textBlock.type !== "text") {
      return { error: "Unexpected response from the translation model. Please try again." };
    }

    parsed = JSON.parse(extractJsonBlock(textBlock.text)) as ClaudeTranslationResponse;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    return { error: `Translation failed: ${msg}` };
  }

  if (!parsed.title?.trim() || !Array.isArray(parsed.steps)) {
    return { error: "Translation response was incomplete. Please try again." };
  }

  const translatedSteps = mergeStepsWithTranslation(sop.steps, parsed.steps);
  const translatedDefinitions = mergeDefinitionsWithTranslation(sop.definitions, parsed.definitions ?? []);
  const translatedRoles =
    Array.isArray(parsed.roles) && parsed.roles.length === sop.roles.length ? parsed.roles : sop.roles;

  const admin = getAdminClient();
  const { data: inserted, error: upsertError } = await admin
    .from("sop_translations")
    .upsert(
      {
        sop_id: sop.id,
        workspace_id: workspaceId,
        locale,
        title: parsed.title.trim(),
        trigger: parsed.trigger?.trim() || null,
        steps: translatedSteps,
        roles: translatedRoles,
        notes: parsed.notes?.trim() || null,
        definitions: translatedDefinitions,
        status: "pending_review",
        source_content_version: sop.content_version,
        translated_by: user.id,
        reviewed_by: null,
        reviewed_at: null,
      },
      { onConflict: "sop_id,locale" }
    )
    .select("id")
    .single();

  if (upsertError || !inserted) {
    return { error: "Failed to save translation." };
  }

  return { translationId: inserted.id };
}
