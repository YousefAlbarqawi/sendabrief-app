import { renderOgCard, OG_SIZE, OG_CONTENT_TYPE } from "@/lib/og-card";

export const runtime = "edge";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOgCard({
    eyebrow: "Alternatives",
    title: "SOP software, compared honestly",
    subtitle: "Where each tool wins, and when to buy something else",
    chips: [
      "Scribe",
      "Tango",
      "Whale",
      "Trainual",
      "SweetProcess",
    ],
  });
}
