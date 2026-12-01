import { renderOgCard, OG_SIZE, OG_CONTENT_TYPE } from "@/lib/og-card";

export const runtime = "edge";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOgCard({
    eyebrow: "Comparison",
    title: "The best AI SOP generators",
    subtitle: "What each one costs at a team of 30",
    chips: ["$49 flat", "$199", "$249", "$310", "$390", "$450"],
  });
}
