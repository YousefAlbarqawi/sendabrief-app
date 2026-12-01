import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/supabase";
import type { SopDraft } from "@/features/sop-generator/types";
import { extractSopLinkIdsFromContent } from "@/lib/sop-links";
import { getAdminClient } from "@/lib/supabase/admin";

/**
 * Rebuilds the sop_links index for one SOP from the links actually present
 * in its rich text.
 *
 * Called on every content write (create, direct edit, approved draft), so the
 * table can never drift from the markup: a link the author deleted stops
 * counting as a backlink, and a link they added starts counting immediately.
 * Full replace rather than a diff - a SOP has a handful of links, and
 * "delete then insert what is there now" has no partial-failure state where
 * the index half-describes the document.
 *
 * Targets are filtered against the same workspace. A cross-workspace id can
 * only arrive by hand-editing HTML, and honouring it would let one workspace
 * probe another's SOP titles through the resolver.
 */
export async function syncSopLinks(
  supabase: SupabaseClient<Database>,
  workspaceId: string,
  sopId: string,
  draft: Pick<SopDraft, "steps" | "notes">
): Promise<void> {
  const linkedIds = extractSopLinkIdsFromContent({
    steps: draft.steps,
    notes: draft.notes,
  }).filter((id) => id !== sopId);

  let validTargetIds: string[] = [];
  if (linkedIds.length > 0) {
    const { data: targets } = await supabase
      .from("sops")
      .select("id")
      .eq("workspace_id", workspaceId)
      .in("id", linkedIds);
    validTargetIds = (targets ?? []).map((row) => row.id);
  }

  // The index is written with the admin client: sop_links is read-only to
  // authenticated users by policy (same shape as team_sops), and the caller's
  // right to change this SOP's content was already established upstream.
  // Target ids are validated against the workspace above, with the caller's
  // own client, so this cannot be used to write a link they could not read.
  const admin = getAdminClient();
  const { error: deleteError } = await admin
    .from("sop_links")
    .delete()
    .eq("source_sop_id", sopId);
  if (deleteError) {
    // Logged, never thrown: a broken index degrades backlinks and warnings,
    // but failing the save would lose the author's actual edit. Silence was
    // how an empty index went unnoticed once already.
    console.error("[sync-sop-links] delete failed", deleteError);
    return;
  }

  if (validTargetIds.length === 0) return;

  const { error: insertError } = await admin.from("sop_links").insert(
    validTargetIds.map((targetId) => ({
      workspace_id: workspaceId,
      source_sop_id: sopId,
      target_sop_id: targetId,
    }))
  );
  if (insertError) console.error("[sync-sop-links] insert failed", insertError);
}
