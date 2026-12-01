import { getIndustry, INDUSTRIES } from "@/lib/industries-data";
import { renderOgCard, OG_SIZE, OG_CONTENT_TYPE } from "@/lib/og-card";

export const runtime = "edge";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export function generateStaticParams(): Array<{ slug: string }> {
  return INDUSTRIES.map((i) => ({ slug: i.slug }));
}

export default function Image({ params }: { params: { slug: string } }) {
  const i = getIndustry(params.slug);
  if (!i) {
    return renderOgCard({
      eyebrow: "By industry",
      title: "The process your industry already runs on, written down",
    });
  }

  return renderOgCard({
    eyebrow: i.name,
    title: i.h1,
    chips: ["Free templates included", "One review pipeline"],
  });
}
