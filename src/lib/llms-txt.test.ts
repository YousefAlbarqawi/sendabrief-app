import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import sitemap from "@/app/sitemap";

/**
 * Keeps `public/llms.txt` and `public/llms-full.txt` in sync with the sitemap.
 *
 * These two files are what ChatGPT, Claude and Perplexity read to find out what
 * the site contains, and nothing regenerated them when pages were added. They
 * had drifted by eleven URLs: the whole /industries cluster,
 * /best-ai-sop-generators, three comparison pages, one blog post and one
 * template were live and indexed but invisible to any agent reading llms.txt.
 *
 * A page can be deliberately withheld from the AI surface, but that has to be
 * a decision recorded in EXCLUDED below, not an oversight.
 */

const FILES = ["public/llms.txt", "public/llms-full.txt"] as const;

/** Sitemap URLs intentionally absent from the llms files. Keep empty if possible. */
const EXCLUDED: ReadonlyArray<string> = [];

function listedUrls(file: string): Set<string> {
  const text = fs.readFileSync(path.join(process.cwd(), file), "utf8");
  const found = text.match(/https:\/\/sendabrief\.com[^\s)\],:]*/g) ?? [];
  return new Set(found.map((url) => url.replace(/\/$/, "")));
}

describe("llms.txt files", () => {
  for (const file of FILES) {
    it(`${file} lists every URL in the sitemap`, () => {
      const listed = listedUrls(file);
      const missing = sitemap()
        .map((entry) => entry.url.replace(/\/$/, ""))
        .filter((url) => !listed.has(url) && !EXCLUDED.includes(url));
      expect(missing, `${file} is missing ${missing.length} live URL(s)`).toEqual([]);
    });

    it(`${file} lists no URL that is not in the sitemap`, () => {
      const inSitemap = new Set(sitemap().map((entry) => entry.url.replace(/\/$/, "")));
      // The machine-readable pricing file is a static asset, not a page, so it
      // is cited in llms.txt but never in the sitemap.
      const allowed = new Set(["https://sendabrief.com/pricing.md"]);
      const stray = Array.from(listedUrls(file)).filter(
        (url) => !inSitemap.has(url) && !allowed.has(url)
      );
      expect(stray, `${file} points at URL(s) the site does not serve`).toEqual([]);
    });
  }
});
