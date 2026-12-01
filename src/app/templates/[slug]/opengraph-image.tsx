import { getTemplate, TEMPLATES } from "@/lib/templates-data";
import { renderOgCard, OG_SIZE, OG_CONTENT_TYPE } from "@/lib/og-card";

export const runtime = "edge";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export function generateStaticParams(): Array<{ slug: string }> {
  return TEMPLATES.map((t) => ({ slug: t.slug }));
}

export default function Image({ params }: { params: { slug: string } }) {
  const t = getTemplate(params.slug);
  if (!t) {
    return renderOgCard({
      eyebrow: "Free template",
      title: "SOP templates that are actually finished",
    });
  }

  const decisions = t.steps.filter((s) => s.branches && s.branches.length > 0).length;
  return renderOgCard({
    eyebrow: "Free SOP template",
    title: t.title,
    subtitle: "Complete procedure with roles and decision branches. Nothing gated.",
    chips: [`${t.steps.length} steps`, `${decisions} decision points`, "No signup"],
  });
}
