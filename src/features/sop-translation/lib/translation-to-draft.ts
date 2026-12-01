import type { SopTranslationRow } from "@/app/actions/get-sop-translations";
import type { SopDraft } from "@/features/sop-generator/types";

/** Same shape as VersionHistoryPanel's versionToDraft — diffing/preview only
 *  read title/trigger/steps/roles/notes/definitions, so inputType/rawContent
 *  are placeholders. */
export function translationToDraft(row: SopTranslationRow): SopDraft {
  return {
    title: row.title,
    trigger: row.trigger,
    steps: row.steps,
    roles: row.roles,
    notes: row.notes,
    definitions: row.definitions,
    inputType: "manual",
    rawContent: "",
    unattachedMedia: [],
  };
}
