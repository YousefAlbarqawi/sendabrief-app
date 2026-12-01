import type { SopDefinition, SopStep } from "@/types/supabase";

/** The subset of a published sop_translations row that public read paths
 *  (share page, client portal) need — shared by both so their shapes never
 *  drift from each other. */
export interface SharedSopTranslation {
  locale: string;
  title: string;
  trigger: string | null;
  steps: SopStep[];
  roles: string[];
  notes: string | null;
  definitions: SopDefinition[];
}
