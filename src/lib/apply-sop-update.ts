import type { SupabaseClient } from "@supabase/supabase-js";
import type { SopDraft } from "@/features/sop-generator/types";
import type { Database } from "@/types/supabase";
import { dispatchWebhookEvent } from "@/lib/webhooks";
import { SOP_API_SELECT, getTagsForSopIds, toApiSop, type SopApiRow } from "@/lib/api-sop";
import { syncSopLinks } from "@/lib/sync-sop-links";
import { stripRedundantRichText } from "@/lib/redundant-rich-text";
import { stripJsonbUnsafe } from "@/lib/jsonb-safe";

type SopVersionInsert = Database["public"]["Tables"]["sop_versions"]["Insert"];
type SopInsert = Database["public"]["Tables"]["sops"]["Insert"];

export interface ApplySopUpdateResult {
  error?: string;
}

export interface ApplySopCreateResult {
  id?: string;
  error?: string;
}

/**
 * Inserts a brand-new SOP from an approved "new SOP" draft (sop_drafts row
 * with a null sop_id). Sibling to applySopUpdate — that one overwrites an
 * existing SOP, this one creates one. Shared by save-sop.ts (instant path
 * for Owner/Manager) and approve-sop-draft.ts (Editor's draft, once
 * approved).
 */
export async function applySopCreate(
  supabase: SupabaseClient<Database>,
  workspaceId: string,
  draft: SopDraft
): Promise<ApplySopCreateResult> {
  // stripJsonbUnsafe wraps the whole payload rather than the text fields one
  // by one: every field here lands in a jsonb or text column, and a NUL in any
  // of them fails the insert outright. See src/lib/jsonb-safe.ts.
  const payload: SopInsert = stripJsonbUnsafe({
    workspace_id: workspaceId,
    title: draft.title,
    trigger: draft.trigger,
    // Last write-side guard: a step body that only restates the step title
    // renders instead of it, so it never reaches storage - whichever editor
    // or import path produced it.
    steps: stripRedundantRichText(draft.steps),
    roles: draft.roles,
    notes: draft.notes,
    definitions: draft.definitions,
    input_type: draft.inputType,
    unattached_media: draft.unattachedMedia ?? [],
  });

  const { data, error: insertError } = await supabase
    .from("sops")
    .insert(payload)
    .select(SOP_API_SELECT)
    .single();

  if (insertError || !data) {
    return { error: "Failed to create SOP. Please try again." };
  }

  await supabase.rpc("increment_workspace_sop_count", {
    p_workspace_id: workspaceId,
  });

  // Awaited, not fired off: the SOP detail page renders backlinks straight
  // after this returns, and an index written a beat later would show the
  // page as unlinked right when the author expects to see their link.
  await syncSopLinks(supabase, workspaceId, data.id, draft);

  // Webhook payload shape must match the REST API's response shape exactly
  // (see toApiSop) - a brand-new SOP has no tags yet.
  void dispatchWebhookEvent(workspaceId, "sop.created", toApiSop(data as SopApiRow, []));

  return { id: data.id };
}

/**
 * Snapshots the SOP's current live content into sop_versions, then
 * overwrites it with the given draft. Shared by the direct-edit path
 * (update-sop-with-version.ts, for editors who can bypass review) and the
 * approve-draft path (approve-sop-draft.ts) — both end in the exact same
 * "apply this content and record what it replaced" operation.
 */
export async function applySopUpdate(
  supabase: SupabaseClient<Database>,
  workspaceId: string,
  sopId: string,
  draft: SopDraft,
  userId: string | null
): Promise<ApplySopUpdateResult> {
  const { data: current, error: fetchError } = await supabase
    .from("sops")
    .select("*")
    .eq("id", sopId)
    .eq("workspace_id", workspaceId)
    .single();

  if (fetchError || !current) {
    return { error: "SOP not found or access denied." };
  }

  const { count, error: countError } = await supabase
    .from("sop_versions")
    .select("id", { count: "exact", head: true })
    .eq("sop_id", sopId);

  if (countError) {
    return { error: "Could not read version history." };
  }

  const nextVersion = (count ?? 0) + 1;

  const snapshot: SopVersionInsert = {
    sop_id: sopId,
    workspace_id: workspaceId,
    version_number: nextVersion,
    title: current.title,
    trigger: current.trigger,
    steps: current.steps,
    roles: current.roles,
    notes: current.notes,
    definitions: current.definitions,
    unattached_media: current.unattached_media,
    created_by: userId,
  };

  const { error: versionError } = await supabase.from("sop_versions").insert(snapshot);
  if (versionError) {
    return { error: "Failed to save version snapshot." };
  }

  const { data: updated, error: updateError } = await supabase
    .from("sops")
    // Sanitised for the same reason as the create payload above. The
    // `snapshot` insert before it is not: that content comes back out of
    // Postgres, so it is already storable by definition.
    .update(
      stripJsonbUnsafe({
        title: draft.title,
        trigger: draft.trigger,
        steps: stripRedundantRichText(draft.steps),
        roles: draft.roles,
        notes: draft.notes,
        definitions: draft.definitions,
        input_type: draft.inputType,
        unattached_media: draft.unattachedMedia ?? [],
        // Content was touched — reset verified_at so staleness clock restarts
        verified_at: new Date().toISOString(),
      })
    )
    .eq("id", sopId)
    .eq("workspace_id", workspaceId)
    .select(SOP_API_SELECT)
    .single();

  if (updateError || !updated) {
    return { error: "Failed to update SOP. Please try again." };
  }

  await syncSopLinks(supabase, workspaceId, sopId, draft);

  // Webhook payload shape must match the REST API's response shape exactly
  // (see toApiSop), rather than a hand-built object that drifts from it.
  const tagsBySopId = await getTagsForSopIds(supabase, [sopId]);
  void dispatchWebhookEvent(
    workspaceId,
    "sop.updated",
    toApiSop(updated as SopApiRow, tagsBySopId.get(sopId) ?? [])
  );

  return {};
}
