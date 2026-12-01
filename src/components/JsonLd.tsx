import type { JSX } from "react";
import { CHROME_STORE_URL, CHROME_EXTENSION_VERSION } from "@/lib/chrome-extension";

interface JsonLdProps {
  data: Record<string, unknown> | Array<Record<string, unknown>>;
}

export function JsonLd({ data }: JsonLdProps): JSX.Element {
  // Escape "<" so a value containing "</script>" (or "<!--") can't break out of
  // the script element. Required because we inject raw HTML here.
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: json }}
    />
  );
}

const BASE_URL = "https://sendabrief.com";

export const organizationSchema = {
  "@context": "https://schema.org",
  "@type": "Organization",
  "@id": `${BASE_URL}/#organization`,
  name: "Sendabrief",
  url: BASE_URL,
  logo: `${BASE_URL}/logo.png`,
  description:
    "Sendabrief turns screen walkthroughs, spoken or typed descriptions, documents, and meeting recordings into structured Standard Operating Procedures (SOPs), then keeps them approved and current with review cycles.",
  foundingDate: "2025",
  /**
   * Every profile that is us, somewhere else. `sameAs` is the only machine
   * readable statement that these pages describe one entity rather than several
   * that happen to share a word, and that matters more here than it usually
   * would: as of 2026-08-17, search caches and AI assistants were describing a
   * version of this product that stopped existing in July 2026. Consolidating
   * the entity is what lets a current third-party profile outweigh a stale one
   * instead of being read as a different company.
   *
   * Add a URL here only once it is live and states something accurate. A profile
   * listed as sameAs while carrying old copy actively vouches for that copy.
   */
  sameAs: [
    "https://x.com/sendabrief",
    "https://www.linkedin.com/company/sendabrief",
    "https://www.producthunt.com/products/sendabrief",
    "https://www.g2.com/products/sendabrief/reviews",
    CHROME_STORE_URL,
  ],
  contactPoint: {
    "@type": "ContactPoint",
    contactType: "customer support",
    email: "support@sendabrief.com",
    availableLanguage: ["English"],
  },
} as const;

export const websiteSchema = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${BASE_URL}/#website`,
  url: BASE_URL,
  name: "Sendabrief",
  description: "Where your SOPs get written, approved, and kept current. Write them by hand or build them from recordings, documents, meetings, and screen walkthroughs.",
  publisher: { "@id": `${BASE_URL}/#organization` },
  inLanguage: "en-US",
} as const;

export const softwareApplicationSchema = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  "@id": `${BASE_URL}/#software`,
  name: "Sendabrief",
  applicationCategory: "BusinessApplication",
  applicationSubCategory: "DocumentationSoftware",
  operatingSystem: "Web",
  url: BASE_URL,
  description:
    "AI-powered SOP generator that converts browser screen walkthroughs, spoken or typed descriptions, uploaded documents, and meeting recordings and transcripts into structured Standard Operating Procedures, with an approval workflow and scheduled review cycles.",
  featureList: [
    "Capture a browser walkthrough click-by-click with the Chrome extension",
    "Describe a process by typing or talking and get a structured SOP",
    "Extract an SOP from an uploaded PDF, Word, or PowerPoint file",
    "Turn a meeting transcript or uploaded recording into an SOP",
    "Write SOPs by hand with decision branches and inline screenshots",
    "Draft approval workflow with per-team and per-SOP roles",
    "Scheduled review cycles and read confirmation tracking",
    "Search and run analytics, including zero-result gap detection",
    "PDF and Word export with your own branding",
    "Share links, embeds, and white-labeled client portals",
    "REST API and signed webhooks",
  ],
  offers: [
    {
      "@type": "Offer",
      name: "Free",
      price: "0",
      priceCurrency: "USD",
      description: "5 SOPs total, 1 user, scheduled review cycles, no credit card required",
    },
    {
      "@type": "Offer",
      name: "Sendabrief Pro",
      price: "49",
      priceCurrency: "USD",
      description:
        "Unlimited SOPs and members, flat monthly rate with no per-seat fees, 14-day free trial",
    },
  ],
  // NOTE: no `aggregateRating`, because there are no published reviews to aggregate,
  // and inventing one violates Google's structured data policy on top of
  // being a claim we can't back up. Add it only from real review data.
  publisher: { "@id": `${BASE_URL}/#organization` },
} as const;

/**
 * The Chrome extension as its own installable product, separate from the web
 * app above. It has a distinct install surface (the Chrome Web Store) and its
 * own query intent ("sop generator chrome extension"), so describing it inside
 * the web app's featureList would leave the listing itself unlinked in
 * structured data. `isPartOf` ties the two together.
 *
 * No `aggregateRating` here either, for the same reason as the web app: the
 * store rating is Google's data, not ours to restate as our own review count.
 */
export const chromeExtensionSchema = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  "@id": `${BASE_URL}/#chrome-extension`,
  name: "Sendabrief: SOP Generator & Screen Recorder",
  applicationCategory: "BrowserApplication",
  operatingSystem: "Chrome",
  browserRequirements: "Requires Chrome 114 or later, or a Chromium browser with Chrome Web Store support.",
  description:
    "Chrome extension that turns a browser workflow into a step-by-step SOP. Every click becomes a numbered step with an annotated screenshot and optional voice narration attached. No video is recorded, and emails, phone numbers, card numbers, and national ID numbers are redacted in the browser before upload.",
  url: CHROME_STORE_URL,
  installUrl: CHROME_STORE_URL,
  downloadUrl: CHROME_STORE_URL,
  softwareVersion: CHROME_EXTENSION_VERSION,
  featureList: [
    "One annotated screenshot per click, with the clicked element highlighted",
    "Optional live voice narration, transcribed and matched to the step it describes",
    "PII redaction in the browser before any screenshot is uploaded",
    "Saved recordings list in the side panel",
    "Works without an account through sendabrief.com/try",
  ],
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
    description: "Free on every plan, including the free tier",
  },
  isPartOf: { "@id": `${BASE_URL}/#software` },
  publisher: { "@id": `${BASE_URL}/#organization` },
} as const;

export const howToSchema = {
  "@context": "https://schema.org",
  "@type": "HowTo",
  name: "How to turn a process into an SOP with Sendabrief",
  description:
    "Convert a browser walkthrough, a spoken description, an uploaded document, or a meeting recording into a structured, approved Standard Operating Procedure.",
  tool: [
    {
      "@type": "HowToTool",
      name: "A browser walkthrough, a spoken description, a document, or a meeting recording or transcript",
    },
    { "@type": "HowToTool", name: "Sendabrief account (free)" },
  ],
  step: [
    {
      "@type": "HowToStep",
      position: 1,
      name: "Provide the source",
      text: "Capture a browser walkthrough with the Chrome extension, describe the process by typing or talking, upload a PDF, Word, or PowerPoint file, paste a meeting transcript or upload the recording, or write it by hand.",
    },
    {
      "@type": "HowToStep",
      position: 2,
      name: "Sendabrief drafts the SOP",
      text: "The AI extracts the process into numbered steps with roles, a trigger, and if/then decision branches, using only what was present in the source.",
    },
    {
      "@type": "HowToStep",
      position: 3,
      name: "Review and approve",
      text: "The draft goes to an approver, who reviews a before/after diff, resolves any duplicate detected against the existing library, and approves it into the searchable team library.",
    },
  ],
} as const;

interface HowToInput {
  readonly name: string;
  readonly description: string;
  readonly steps: ReadonlyArray<{ readonly name: string; readonly text: string }>;
}

/**
 * Per-page HowTo, for the /solutions pages. The exported `howToSchema` above is
 * the single whole-product one used on the homepage; this builds a scoped one
 * for a specific creation method, where the steps differ per page.
 */
export function buildHowToSchema(input: HowToInput): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: input.name,
    description: input.description,
    step: input.steps.map((s, i) => ({
      "@type": "HowToStep",
      position: i + 1,
      name: s.name,
      text: s.text,
    })),
  };
}

interface FaqItem {
  readonly q: string;
  readonly a: string;
}

export function buildFaqSchema(faqs: ReadonlyArray<FaqItem>): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
}

interface Crumb {
  name: string;
  url: string;
}

export function buildBreadcrumbSchema(items: ReadonlyArray<Crumb>): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      item: c.url,
    })),
  };
}

interface ArticleInput {
  readonly url: string;
  readonly headline: string;
  readonly description: string;
  readonly datePublished: string;
  readonly dateModified?: string;
  readonly image?: string;
  readonly authorName?: string;
  readonly authorUrl?: string;
  readonly about?: ReadonlyArray<string>;
  readonly keywords?: ReadonlyArray<string>;
}

export function buildArticleSchema(input: ArticleInput): Record<string, unknown> {
  const image = input.image ?? `${BASE_URL}/opengraph-image`;
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: input.headline,
    description: input.description,
    url: input.url,
    mainEntityOfPage: { "@type": "WebPage", "@id": input.url },
    image: [image],
    datePublished: input.datePublished,
    dateModified: input.dateModified ?? input.datePublished,
    inLanguage: "en-US",
    author: {
      "@type": "Person",
      name: input.authorName ?? "The Sendabrief Team",
      url: input.authorUrl ?? `${BASE_URL}/about`,
    },
    publisher: { "@id": `${BASE_URL}/#organization` },
    ...(input.about ? { about: input.about.map((name) => ({ "@type": "Thing", name })) } : {}),
    ...(input.keywords ? { keywords: input.keywords.join(", ") } : {}),
  };
}

interface ReviewInput {
  readonly itemName: string;
  readonly itemCategory?: string;
  readonly ratingValue: number;
  readonly bestRating?: number;
  readonly worstRating?: number;
  readonly reviewBody: string;
  readonly url: string;
  readonly datePublished: string;
}

export function buildReviewSchema(input: ReviewInput): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Review",
    itemReviewed: {
      "@type": "SoftwareApplication",
      name: input.itemName,
      applicationCategory: input.itemCategory ?? "BusinessApplication",
    },
    reviewRating: {
      "@type": "Rating",
      ratingValue: input.ratingValue,
      bestRating: input.bestRating ?? 5,
      worstRating: input.worstRating ?? 1,
    },
    name: `${input.itemName} review`,
    reviewBody: input.reviewBody,
    url: input.url,
    datePublished: input.datePublished,
    author: {
      "@type": "Organization",
      name: "Sendabrief",
      url: BASE_URL,
    },
    publisher: { "@id": `${BASE_URL}/#organization` },
  };
}

interface PricingPlan {
  readonly name: string;
  readonly price: string;
  readonly description: string;
  readonly url: string;
}

export function buildPricingProductSchema(
  plans: ReadonlyArray<PricingPlan>
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: "Sendabrief",
    description:
      "AI-powered SOP generator that turns browser walkthroughs, spoken or typed descriptions, uploaded documents, and meeting recordings and transcripts into structured Standard Operating Procedures.",
    brand: { "@type": "Brand", name: "Sendabrief" },
    url: `${BASE_URL}/pricing`,
    image: `${BASE_URL}/opengraph-image`,
    offers: {
      "@type": "AggregateOffer",
      priceCurrency: "USD",
      lowPrice: plans.reduce(
        (lo, p) => Math.min(lo, Number(p.price.replace(/[^0-9.]/g, ""))),
        Number.POSITIVE_INFINITY
      ),
      highPrice: plans.reduce(
        (hi, p) => Math.max(hi, Number(p.price.replace(/[^0-9.]/g, ""))),
        0
      ),
      offerCount: plans.length,
      offers: plans.map((p) => ({
        "@type": "Offer",
        name: p.name,
        description: p.description,
        price: p.price.replace(/[^0-9.]/g, ""),
        priceCurrency: "USD",
        url: `${BASE_URL}${p.url}`,
        availability: "https://schema.org/InStock",
        priceSpecification: {
          "@type": "UnitPriceSpecification",
          price: p.price.replace(/[^0-9.]/g, ""),
          priceCurrency: "USD",
          billingDuration: "P1M",
          unitText: "MONTH",
        },
      })),
    },
  };
}

interface WebApplicationInput {
  readonly name: string;
  readonly url: string;
  readonly description: string;
  readonly features: ReadonlyArray<string>;
}

export function buildWebApplicationSchema(
  input: WebApplicationInput
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: input.name,
    url: input.url,
    description: input.description,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    browserRequirements: "Requires JavaScript. Modern browser.",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
    featureList: input.features,
    publisher: { "@id": `${BASE_URL}/#organization` },
  };
}

interface ItemListInput {
  readonly url: string;
  readonly name: string;
  readonly items: ReadonlyArray<{ readonly name: string; readonly url: string }>;
}

export function buildItemListSchema(input: ItemListInput): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: input.name,
    url: input.url,
    itemListElement: input.items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.name,
      url: it.url,
    })),
  };
}
