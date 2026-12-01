import { renderOgCard, OG_SIZE, OG_CONTENT_TYPE } from "@/lib/og-card";

export const runtime = "edge";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOgCard({
    eyebrow: "Pricing",
    title: "$49/month flat. Unlimited members.",
    subtitle: "No per-seat fees, no usage meters, no AI credits to run out of.",
    chips: ["5 SOPs free, no card", "Review cycles on Free", "Cancel anytime"],
  });
}
