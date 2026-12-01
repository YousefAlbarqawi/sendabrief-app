import { getSolution, SOLUTIONS } from "@/lib/solutions-data";
import { renderOgCard, OG_SIZE, OG_CONTENT_TYPE } from "@/lib/og-card";

export const runtime = "edge";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export function generateStaticParams(): Array<{ slug: string }> {
  return SOLUTIONS.map((s) => ({ slug: s.slug }));
}

export default function Image({ params }: { params: { slug: string } }) {
  const s = getSolution(params.slug);
  if (!s) {
    return renderOgCard({
      eyebrow: "How it works",
      title: "Start from whatever you already have",
    });
  }

  // The h1s are keyword-first ("Screen recording to SOP: click through it
  // once…") so search traffic sees its own query. On the card that prefix is
  // already the eyebrow, so drop it when the two match exactly.
  const [prefix, ...rest] = s.h1.split(": ");
  const title =
    rest.length > 0 && prefix.toLowerCase() === s.label.toLowerCase()
      ? rest.join(": ")
      : s.h1;

  return renderOgCard({
    eyebrow: s.label,
    title,
    chips: ["Free on every plan", "One review pipeline"],
  });
}
