import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

/**
 * Guards the metadata written by hand in `src/app/**\/page.tsx`.
 *
 * `marketing-content.test.ts` already enforces title and description limits for
 * the pages driven by data files (comparisons, solutions, templates, posts,
 * industries). Nothing covered the static pages, which is how the homepage
 * shipped a 227-character description, /docs shipped
 * "API Documentation | Sendabrief | Sendabrief", and /terms shipped an og:url
 * pointing at the homepage.
 *
 * The parsing here is deliberately shallow: it reads the source text rather
 * than importing the modules, because importing a page pulls in React server
 * components and their whole dependency tree. A page whose title is not a
 * plain string literal (a dynamic route, or a `title: { absolute: ... }`) is
 * skipped by the title checks on purpose.
 */

const APP_DIR = path.join(process.cwd(), "src", "app");
/** Appended by the root layout to every string title. */
const TITLE_SUFFIX = " | Sendabrief";
/** Roughly where Google truncates a title in the SERP. */
const TITLE_MAX = 60;
/** Roughly where Google truncates a description in the SERP. */
const DESC_MAX = 158;

/**
 * Routes whose title deliberately runs past TITLE_MAX, with the reason.
 *
 * Truncation is a real cost, so an entry here is a considered trade, never a
 * way to quiet the suite. Each one names the decision and the date it should
 * be revisited, so an override cannot outlive its justification silently.
 */
const TITLE_OVERSIZE_ALLOWED: Readonly<Record<string, string>> = {
  // TASK 1 in .agents/seo-tasks.md, done 2026-08-22. This is the site's
  // biggest entry point (2,036 impressions) and the title was rewritten to
  // lead with "sop software" (its top query at 221 impressions, 1,000/mo at
  // KD 0) while keeping the generator terms that still earn 210. Trimming to
  // 60 means dropping either the lead phrase or "AI SOP generators", and the
  // playbook's rule is 4 to 6 weeks untouched so the change can be attributed.
  // Revisit after 2026-09-19, the same date the /blog/what-is-an-sop hold ends.
  "/best-ai-sop-generators":
    "TASK 1 retarget, mid-measurement until 2026-09-19",
};

interface PageMeta {
  readonly route: string;
  readonly source: string;
  /** The literal passed to `title:`, when it is a plain string. */
  readonly title: string | null;
  /** True for `title: { absolute: "..." }`, which skips the layout suffix. */
  readonly absoluteTitle: string | null;
  readonly description: string | null;
  readonly noindex: boolean;
  readonly overridesOpenGraph: boolean;
  readonly openGraphUrl: string | null;
  readonly canonical: string | null;
}

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (entry.name === "page.tsx") out.push(full);
  }
  return out;
}

/**
 * Reads a string literal off `key:`, joining the `"a" + "b"` continuations
 * Prettier produces on long lines. Returns null for anything else.
 */
function readString(key: string, text: string): string | null {
  const re = new RegExp(`${key}\\s*:\\s*((?:"(?:[^"\\\\]|\\\\.)*"\\s*\\+?\\s*)+)`);
  const match = text.match(re);
  if (!match) return null;
  return match[1]
    .split(/"\s*\+\s*"/)
    .join("")
    .replace(/^\s*"|"\s*$/g, "")
    .replace(/\\"/g, '"');
}

function parse(file: string): PageMeta | null {
  const source = fs.readFileSync(file, "utf8");
  const start = source.indexOf("export const metadata");
  if (start < 0) return null;

  const end = source.indexOf("\n};", start);
  const block = source.slice(start, end > 0 ? end : source.length);
  const ogIndex = block.search(/openGraph\s*:/);
  const top = ogIndex > 0 ? block.slice(0, ogIndex) : block;
  const og = ogIndex > 0 ? block.slice(ogIndex) : "";

  const absolute = top.match(/title\s*:\s*\{\s*absolute\s*:\s*"((?:[^"\\]|\\.)*)"/);

  return {
    route:
      "/" +
      path
        .relative(APP_DIR, path.dirname(file))
        .split(path.sep)
        .filter((segment) => !segment.startsWith("("))
        .join("/"),
    source,
    title: absolute ? null : readString("title", top),
    absoluteTitle: absolute ? absolute[1] : null,
    description: readString("description", top),
    noindex: /index:\s*false/.test(block),
    overridesOpenGraph: ogIndex > 0,
    openGraphUrl: readString("url", og),
    canonical: readString("canonical", top),
  };
}

const PAGES = walk(APP_DIR)
  .map(parse)
  .filter((page): page is PageMeta => page !== null);

const INDEXABLE = PAGES.filter((page) => !page.noindex);

describe("static page metadata", () => {
  it("finds pages to check", () => {
    expect(PAGES.length).toBeGreaterThan(20);
  });

  it("never repeats the brand the layout template already appends", () => {
    for (const page of PAGES) {
      if (page.title === null || page.route === "/") continue;
      expect(
        page.title,
        `${page.route} title "${page.title}" renders as "${page.title}${TITLE_SUFFIX}". Drop the brand, or use title: { absolute: "..." }`
      ).not.toMatch(/sendabrief/i);
    }
  });

  it("keeps rendered titles inside the SERP limit", () => {
    for (const page of PAGES) {
      // The root `page.tsx` sits in the same route segment as the layout that
      // defines the template, so Next does not append the suffix there.
      // Verified against the rendered <title> of "/".
      const suffix = page.route === "/" ? "" : TITLE_SUFFIX;
      const rendered = page.absoluteTitle ?? (page.title === null ? null : page.title + suffix);
      if (rendered === null) continue;
      if (page.route in TITLE_OVERSIZE_ALLOWED) continue;
      expect(
        rendered.length,
        `${page.route} renders a ${rendered.length} char title: "${rendered}"`
      ).toBeLessThanOrEqual(TITLE_MAX);
    }
  });

  it("retires a title override once the title no longer needs one", () => {
    for (const route of Object.keys(TITLE_OVERSIZE_ALLOWED)) {
      const page = PAGES.find((p) => p.route === route);
      expect(page, `${route} is in TITLE_OVERSIZE_ALLOWED but has no page`).toBeDefined();
      if (!page) continue;
      const suffix = page.route === "/" ? "" : TITLE_SUFFIX;
      const rendered = page.absoluteTitle ?? (page.title === null ? null : page.title + suffix);
      if (rendered === null) continue;
      // Fails when the title has since been shortened, so the exception is
      // deleted with the change that made it unnecessary rather than lingering
      // as permission nobody remembers granting.
      expect(
        rendered.length,
        `${route} now renders ${rendered.length} chars and fits. Delete its TITLE_OVERSIZE_ALLOWED entry.`
      ).toBeGreaterThan(TITLE_MAX);
    }
  });

  it("keeps descriptions inside the SERP limit", () => {
    for (const page of INDEXABLE) {
      if (page.description === null) continue;
      expect(
        page.description.length,
        `${page.route} description is ${page.description.length} chars and will be truncated`
      ).toBeLessThanOrEqual(DESC_MAX);
    }
  });

  it("restates an og:image on every page that overrides openGraph", () => {
    for (const page of INDEXABLE) {
      if (!page.overridesOpenGraph) continue;
      const hasOwnCard = fs.existsSync(
        path.join(APP_DIR, page.route === "/" ? "" : page.route, "opengraph-image.tsx")
      );
      if (hasOwnCard) continue;
      expect(
        page.source,
        `${page.route} overrides openGraph without images and has no opengraph-image.tsx, so it ships no og:image (Next replaces the object rather than merging it)`
      ).toMatch(/images:/);
    }
  });

  it("points og:url at the page's own canonical", () => {
    for (const page of INDEXABLE) {
      if (page.canonical === null || page.openGraphUrl === null) continue;
      const canonical = page.canonical.replace(/\/$/, "");
      expect(
        page.openGraphUrl.replace(/\/$/, ""),
        `${page.route} og:url disagrees with its canonical`
      ).toBe(canonical);
    }
  });

  it("gives every indexable page with a canonical its own openGraph block", () => {
    for (const page of INDEXABLE) {
      if (page.canonical === null) continue;
      // Inheriting the root block means og:url, og:title and og:description all
      // describe the homepage instead of this page.
      expect(
        page.overridesOpenGraph,
        `${page.route} inherits the root openGraph block, so a shared link renders the homepage card`
      ).toBe(true);
    }
  });
});
