import { renderOgCard, OG_SIZE, OG_CONTENT_TYPE } from "@/lib/og-card";

export const runtime = "edge";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOgCard({
    eyebrow: "Try it free",
    title: "Generate an SOP right now, no account",
    subtitle: "See the whole thing before you sign up. No credit card.",
    chips: ["Screen recording", "Describe it", "Document", "Meeting", "Manual"],
  });
}
