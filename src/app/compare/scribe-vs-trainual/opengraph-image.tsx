import { renderOgCard, OG_SIZE, OG_CONTENT_TYPE } from "@/lib/og-card";

export const runtime = "edge";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOgCard({
    eyebrow: "Comparison",
    title: "Scribe vs Trainual",
    subtitle: "Which to pick, and when to run both",
    chips: ["Cost at 30 people", "Capture", "Training", "Walkthroughs"],
  });
}
