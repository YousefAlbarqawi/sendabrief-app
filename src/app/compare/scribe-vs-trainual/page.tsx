import type { Metadata } from "next";
import type { JSX } from "react";
import { notFound } from "next/navigation";
import { VersusPage } from "@/features/versus/components/VersusPage";
import { getVersus } from "@/lib/versus-data";

/**
 * Scribe vs Trainual.
 *
 * A static route rather than an entry in `/compare/[slug]`, because that
 * dynamic route is driven by COMPARISONS, whose shape (theirStrengths,
 * ourStrengths, costAt30.us) assumes one side is us. A static segment also takes
 * precedence over the dynamic one, so this claims the exact URL that already
 * carries the ranking history.
 *
 * Prerendered: nothing on the page is per-request.
 */

const SLUG = "scribe-vs-trainual";
const data = getVersus(SLUG);

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: data?.metaTitle ?? "Scribe vs Trainual",
  description: data?.metaDescription ?? "",
  alternates: { canonical: `https://sendabrief.com/compare/${SLUG}` },
  openGraph: {
    title: data?.metaTitle ?? "Scribe vs Trainual",
    description: data?.metaDescription ?? "",
    url: `https://sendabrief.com/compare/${SLUG}`,
    type: "article",
  },
};

export default function Page(): JSX.Element {
  if (!data) notFound();
  return <VersusPage data={data} />;
}
