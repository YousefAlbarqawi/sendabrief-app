import { renderOgCard, OG_SIZE, OG_CONTENT_TYPE } from "@/lib/og-card";
import { HANDBOOK_SECTIONS } from "@/lib/employee-handbook-data";

/**
 * Own OG card rather than inheriting the `/templates` one, because the shared
 * card says "SOP templates" and this page is a handbook. The chips carry the
 * two things a searcher wants confirmed before they click: it is complete, and
 * it is not behind a form.
 */

export const runtime = "edge";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOgCard({
    eyebrow: "Free sample",
    title: "Employee handbook sample",
    subtitle: "Every section written out in full, with the decisions marked. Nothing gated.",
    chips: [`${HANDBOOK_SECTIONS.length} sections`, "No signup", "Adapt it with counsel"],
  });
}
