import { renderOgCard, OG_SIZE, OG_CONTENT_TYPE } from "@/lib/og-card";

export const runtime = "edge";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOgCard({
    eyebrow: "Free templates",
    title: "SOP templates that are actually finished",
    subtitle: "Complete procedures with roles and decision branches. Nothing gated.",
    chips: [
      "No signup",
      "No email capture",
    ],
  });
}
