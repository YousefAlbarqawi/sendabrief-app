import type { Metadata } from "next";
import { PageBackground } from "@/components/PageBackground";
import { PublicNav } from "@/components/PublicNav";
import { PublicFooter } from "@/components/PublicFooter";
import { HomeHero } from "@/components/home/HomeHero";
import { HomeInputs } from "@/components/home/HomeInputs";
import { HomeProblem } from "@/components/home/HomeProblem";
import { HomeHowItWorks } from "@/components/home/HomeHowItWorks";
import { HomeObjection } from "@/components/home/HomeObjection";
import { HomeGovernance } from "@/components/home/HomeGovernance";
import { HomeComparison } from "@/components/home/HomeComparison";
import { HomePricing } from "@/components/home/HomePricing";
import { HomeFaq, HOME_FAQS } from "@/components/home/HomeFaq";
import { HomeFinalCta } from "@/components/home/HomeFinalCta";
import {
  JsonLd,
  softwareApplicationSchema,
  chromeExtensionSchema,
  howToSchema,
  buildFaqSchema,
} from "@/components/JsonLd";
import { getSiteStats } from "@/app/actions/get-site-stats";
import { PageAnalytics } from "@/components/PageAnalytics";

export const metadata: Metadata = {
  // Shorter than the og:title version below because this one has to survive
  // Google's SERP truncation. Trimmed by dropping "where ... get" rather than
  // the conjunction: the earlier 58-character version cut the "and" instead,
  // which fit but read as a dropped word rather than a deliberate line.
  title: "Sendabrief: SOPs written, approved, and kept current",
  // Under 158 characters. The longer version was cut at "review schedule",
  // which lost the price and the free tier, the two lines that earn the click.
  description:
    "Generate, approve, and re-review SOPs in one place, from a screen walkthrough, a document, or a meeting. $49/mo flat, no per-seat fees. 5 SOPs free, no card.",
  alternates: { canonical: "https://sendabrief.com/" },
  keywords: [
    "AI SOP generator",
    "SOP software",
    "standard operating procedure software",
    "process documentation software",
    "meeting recording to SOP",
    "document to SOP",
    "screen recording to SOP",
    "SOP approval workflow",
    "SOP review cycles",
    "process documentation for operations teams",
  ],
  openGraph: {
    title: "Sendabrief: where SOPs get written, approved, and kept current",
    description:
      "Record it, upload it, talk it through, or write it by hand. You end up with a numbered SOP with steps, roles, and decision branches, behind an approval gate and a review schedule so it never quietly goes out of date. $49/mo flat, unlimited members. 5 SOPs free, no card.",
    url: "https://sendabrief.com/",
    type: "website",
  },
};

/**
 * Generate this page ahead of the request instead of on every hit.
 *
 * Nothing on the homepage is per-visitor: the nav resolves its signed-in state
 * in the browser, and `getSiteStats` is a site-wide count. Without this the
 * page was rendered from scratch for every visitor, with two uncached Supabase
 * COUNT(*) queries in front of first paint, and could never be served from the
 * CDN. An hour is far finer-grained than the counters need.
 */
export const revalidate = 3600;

const speakableSchema = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  name: "Sendabrief: where SOPs get written, approved, and kept current",
  speakable: {
    "@type": "SpeakableSpecification",
    cssSelector: ["h1", "h2", "p"],
  },
  url: "https://sendabrief.com/",
} as const;

/**
 * Homepage.
 *
 * With the standalone SEO pages retired, this page carries the whole
 * top-of-funnel, so it has to serve two visitors at once: someone ready to
 * sign up (one primary CTA above the fold, repeated at every decision point)
 * and someone still researching (objection handling, differentiation, pricing
 * and FAQ inline rather than one click away).
 *
 * Section order maps to the questions a cold visitor asks, in order:
 * what is this → what can I start from → is this my situation → how does it
 * work → does it stay accurate → will the output be usable → why not the
 * alternatives → what does it cost → anything else → decide.
 *
 * Governance sits directly after How It Works because the h1 now promises
 * three things ("written, approved, and kept current") and only the first two
 * are proven above it: the inputs section proves "written", How It Works step
 * three proves "approved", and Governance is the only proof of "kept current".
 * It can't move any higher than this, since its own framing ("after the SOP
 * exists") assumes the creation flow has already been explained.
 */
export default async function Home(): Promise<JSX.Element> {
  const stats = await getSiteStats();

  return (
    <>
      <JsonLd
        data={[
          softwareApplicationSchema,
          chromeExtensionSchema,
          howToSchema,
          buildFaqSchema(HOME_FAQS),
          speakableSchema,
        ]}
      />
      <PageBackground />
      <PublicNav />

      <PageAnalytics pageType="home" />
      <main>
        <HomeHero stats={stats} />
        <HomeInputs />
        <HomeProblem />
        <HomeHowItWorks />
        <HomeGovernance />
        <HomeObjection />
        <HomeComparison />
        <HomePricing />
        <HomeFaq />
        <HomeFinalCta />
      </main>

      <PublicFooter />
    </>
  );
}
