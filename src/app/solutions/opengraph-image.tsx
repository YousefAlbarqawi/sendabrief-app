import { renderOgCard, OG_SIZE, OG_CONTENT_TYPE } from "@/lib/og-card";

export const runtime = "edge";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOgCard({
    eyebrow: "How it works",
    title: "Start from whatever you already have",
    subtitle: "Screen walkthrough, spoken description, document, meeting, or by hand",
    chips: [
      "Five ways in",
      "One review pipeline",
    ],
  });
}
