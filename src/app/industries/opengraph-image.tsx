import { renderOgCard, OG_SIZE, OG_CONTENT_TYPE } from "@/lib/og-card";

export const runtime = "edge";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOgCard({
    eyebrow: "By industry",
    title: "The process your industry already runs on, written down",
    subtitle: "Hospitality, agencies, manufacturing, retail, professional services, field service",
    chips: [
      "Real templates per industry",
      "One review pipeline",
    ],
  });
}
