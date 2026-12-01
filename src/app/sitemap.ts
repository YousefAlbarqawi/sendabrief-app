import type { MetadataRoute } from "next";
import { COMPARISONS } from "@/lib/comparison-data";
import { VERSUS } from "@/lib/versus-data";
import { SOLUTIONS } from "@/lib/solutions-data";
import { INDUSTRIES } from "@/lib/industries-data";
import { POSTS } from "@/lib/blog";
import { TEMPLATES } from "@/lib/templates-data";

/**
 * Static sitemap. Every public route belongs here; anything behind auth
 * (/dashboard, /client, /task, tokenised /share and /embed links) must not,
 * and is disallowed in robots.ts too.
 *
 * Comparison URLs are derived from `comparison-data.ts` rather than listed by
 * hand, so adding a competitor there cannot leave the sitemap stale.
 */
/**
 * Real content dates, not `new Date()`.
 *
 * Every entry used to report the build time as `lastModified`, which told
 * crawlers that all 30 URLs changed on every deploy. That is noise: it wastes
 * crawl budget and devalues the signal for the pages that genuinely did change.
 * These are the dates the content was actually written or last revised, and they
 * should be bumped when the content changes, not when the site rebuilds.
 */
const CONTENT_REVISED = {
  /** Marketing surface built and metadata revised. */
  marketing: new Date("2026-08-07"),
  /** Long-lived pages that only change when the product does. */
  product: new Date("2026-08-07"),
  /** Legal pages. Bump only on a real policy change. */
  legal: new Date("2026-08-06"),
  /**
   * The 2026-08-15 own-brand rewrite: competitor-defined framing removed from
   * the homepage, /pricing and the /solutions hub, and /why-sendabrief added.
   * Scoped to those four URLs on purpose. Reusing `marketing` here would have
   * re-dated every compare, template, industry and solution page that did not
   * change, which is the exact noise this constant exists to avoid.
   */
  positioning: new Date("2026-08-15"),
  /**
   * The 2026-08-16 metadata pass: titles and descriptions that had drifted from
   * what the pages actually say. /industries promised two industries that do not
   * exist, /tools claimed 22 templates against 20, /alternatives was titled as a
   * product page, /docs and /terms rendered the brand twice, four descriptions
   * were long enough to be truncated mid-claim, and /tools plus /tools/sop-format
   * shipped no og:image.
   *
   * Scoped to the thirteen URLs whose title, description or robots directive
   * changed. The body copy is untouched on all but /blog, but the SERP snippet is
   * what changed, and that is what a recrawl needs to pick up.
   */
  metadata: new Date("2026-08-16"),
  /**
   * The 2026-08-17 correction page. Its own constant because its date is load
   * bearing in a way the others are not: /what-changed exists to be newer than
   * the cached copy it corrects, so its `lastModified` must track the date the
   * corrections were last verified against the product, and nothing else.
   * Bump it together with `REVISED` in what-changed/page.tsx.
   */
  correction: new Date("2026-08-17"),
} as const;

export default function sitemap(): MetadataRoute.Sitemap {
  const base = "https://sendabrief.com";

  return [
    { url: base, lastModified: CONTENT_REVISED.metadata, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/try`, lastModified: CONTENT_REVISED.product, changeFrequency: "monthly", priority: 0.9 },
    { url: `${base}/pricing`, lastModified: CONTENT_REVISED.metadata, changeFrequency: "monthly", priority: 0.9 },
    // The own-brand argument page, and the nav slot that used to point at
    // /alternatives. Same priority as the comparison hub deliberately: the two
    // answer the same visitor question from opposite ends.
    { url: `${base}/why-sendabrief`, lastModified: CONTENT_REVISED.metadata, changeFrequency: "monthly", priority: 0.8 },
    // The dated correction page. Priority is high for a page nobody will search
    // for by name, because its audience is a crawler resolving a contradiction
    // between what it has cached and what the site now says, and priority is one
    // of the few levers that affects how soon it gets looked at.
    { url: `${base}/what-changed`, lastModified: CONTENT_REVISED.correction, changeFrequency: "monthly", priority: 0.8 },
    { url: `${base}/alternatives`, lastModified: CONTENT_REVISED.metadata, changeFrequency: "monthly", priority: 0.8 },
    // Highest-traffic entry point on the site, so priority matches its role
    // rather than its age.
    { url: `${base}/best-ai-sop-generators`, lastModified: CONTENT_REVISED.marketing, changeFrequency: "monthly", priority: 0.9 },
    // Third-party comparisons, where neither tool is us. Higher priority than
    // the sendabrief-vs pages because Search Console shows them at materially
    // better positions (45.1 and 49.2 against 60.9), which is the structural
    // advantage of a comparison the reader can see is not self-serving.
    ...VERSUS.map((v) => ({
      url: `${base}/compare/${v.slug}`,
      lastModified: CONTENT_REVISED.marketing,
      changeFrequency: "monthly" as const,
      priority: 0.9,
    })),
    ...COMPARISONS.map((c) => ({
      url: `${base}/compare/${c.slug}`,
      lastModified: CONTENT_REVISED.marketing,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    { url: `${base}/solutions`, lastModified: CONTENT_REVISED.positioning, changeFrequency: "monthly", priority: 0.8 },
    ...SOLUTIONS.map((s) => ({
      url: `${base}/solutions/${s.slug}`,
      lastModified: CONTENT_REVISED.marketing,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    { url: `${base}/industries`, lastModified: CONTENT_REVISED.metadata, changeFrequency: "monthly", priority: 0.7 },
    ...INDUSTRIES.map((i) => ({
      url: `${base}/industries/${i.slug}`,
      lastModified: CONTENT_REVISED.marketing,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
    { url: `${base}/tools`, lastModified: CONTENT_REVISED.metadata, changeFrequency: "monthly", priority: 0.8 },
    { url: `${base}/tools/sop-format`, lastModified: CONTENT_REVISED.metadata, changeFrequency: "monthly", priority: 0.8 },
    { url: `${base}/templates`, lastModified: CONTENT_REVISED.marketing, changeFrequency: "monthly", priority: 0.8 },
    ...TEMPLATES.map((t) => ({
      url: `${base}/templates/${t.slug}`,
      lastModified: CONTENT_REVISED.marketing,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    /* Static route under /templates, not a TEMPLATES entry, so it has to be
       listed by hand. It is a handbook rather than a procedure: see the header
       of src/lib/employee-handbook-data.ts. Priority sits above the individual
       SOP templates because the cluster behind it measures 21,700/mo at a
       median KD of 5 (DataForSEO 2026-08-20), the largest unclaimed one in the
       corpus. */
    { url: `${base}/templates/employee-handbook`, lastModified: CONTENT_REVISED.marketing, changeFrequency: "monthly", priority: 0.8 },
    { url: `${base}/blog`, lastModified: CONTENT_REVISED.metadata, changeFrequency: "weekly", priority: 0.7 },
    ...POSTS.map((p) => ({
      url: `${base}/blog/${p.slug}`,
      lastModified: new Date(p.dateModified ?? p.datePublished),
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
    { url: `${base}/docs`, lastModified: CONTENT_REVISED.metadata, changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/about`, lastModified: CONTENT_REVISED.metadata, changeFrequency: "monthly", priority: 0.6 },
    { url: `${base}/terms`, lastModified: CONTENT_REVISED.metadata, changeFrequency: "yearly", priority: 0.3 },
    { url: `${base}/privacy`, lastModified: CONTENT_REVISED.metadata, changeFrequency: "yearly", priority: 0.3 },
    { url: `${base}/refund`, lastModified: CONTENT_REVISED.metadata, changeFrequency: "yearly", priority: 0.3 },
  ];
}
