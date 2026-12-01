import type { InputType, SopDefinition, SopStep } from "@/types/supabase";

export type { InputType, SopDefinition };

export interface SopDraft {
  title: string;
  trigger: string | null;
  steps: SopStep[];
  roles: string[];
  notes: string | null;
  definitions: SopDefinition[];
  inputType: InputType;
  rawContent: string;
  /** Images extracted from an uploaded document that haven't been attached
   *  to a specific step yet (or deleted). Only populated by the document
   *  upload flow; the user attaches/deletes these manually in the editor -
   *  nothing here is ever auto-placed. */
  unattachedMedia?: string[];
  /** Why some of the source document's images are missing from
   *  `unattachedMedia`, when extraction stopped at a limit rather than
   *  running out of images. Shown next to the attachments in the editor so
   *  the absence is explained rather than silent.
   *
   *  Transient: this describes one extraction run, not the SOP, and is
   *  deliberately absent from every table. Nothing persists a draft by
   *  spreading it (save-sop, update-sop and submit-sop-draft all map columns
   *  by hand), so it cannot reach the database by accident. */
  imageNotice?: string;
}

export interface GenerateSopResult {
  draft?: SopDraft;
  error?: string;
}
