import { getComparison, COMPARISONS } from "@/lib/comparison-data";
import { renderOgCard, OG_SIZE, OG_CONTENT_TYPE } from "@/lib/og-card";

export const runtime = "edge";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

/** Pre-render one card per comparison rather than generating on request. */
export function generateStaticParams(): Array<{ slug: string }> {
  return COMPARISONS.map((c) => ({ slug: c.slug }));
}

export default function Image({ params }: { params: { slug: string } }) {
  const c = getComparison(params.slug);
  if (!c) {
    return renderOgCard({
      eyebrow: "Comparison",
      title: "SOP software, compared honestly",
    });
  }

  return renderOgCard({
    eyebrow: "Comparison",
    title: `Sendabrief vs ${c.name}`,
    // The cost line is the most useful thing a shared card can carry: it is
    // concrete, verifiable, and the strongest claim on the page.
    subtitle: `For a team of 30: ${c.name} ${c.costAt30.them}, Sendabrief ${c.costAt30.us}`,
    chips: ["Where each one wins", "Side by side", "Verified August 2026"],
  });
}
