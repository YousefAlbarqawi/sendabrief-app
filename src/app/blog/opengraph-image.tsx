import { renderOgCard, OG_SIZE, OG_CONTENT_TYPE } from "@/lib/og-card";

export const runtime = "edge";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOgCard({
    eyebrow: "Writing",
    title: "On getting process knowledge out of people's heads",
    subtitle: "A small number of long pieces, each worth reading even if you never buy anything.",
  });
}
