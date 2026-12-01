import { describe, it, expect } from "vitest";
import { COMPARISONS } from "./comparison-data";
import { SOLUTIONS } from "./solutions-data";
import { TEMPLATES } from "./templates-data";
import { POSTS } from "./blog";
import { INDUSTRIES } from "./industries-data";

/**
 * Integrity checks for the marketing content data files.
 *
 * These catch the mistakes that a build and a typecheck both pass silently:
 * a template branch pointing at a step that does not exist, a duplicate slug
 * quietly shadowing a page, a missing meta description, or a competitor claim
 * reintroducing something the research established is false.
 *
 * The banned-phrase checks are the important ones. Commit ba176e4 deleted this
 * whole content surface because it made claims the product could not support,
 * so the specific fabrications are asserted against here rather than trusted to
 * reviewer memory.
 */

describe("template step branches", () => {
  it("only reference steps that exist", () => {
    for (const template of TEMPLATES) {
      const stepNumbers = new Set(template.steps.map((s) => s.n));
      for (const step of template.steps) {
        for (const branch of step.branches ?? []) {
          if (branch.targetStep === null) continue;
          expect(
            stepNumbers.has(branch.targetStep),
            `${template.slug} step ${step.n} branch "${branch.label}" targets step ${branch.targetStep}, which does not exist`
          ).toBe(true);
        }
      }
    }
  });

  it("number steps consecutively from 1", () => {
    for (const template of TEMPLATES) {
      const numbers = template.steps.map((s) => s.n);
      expect(numbers, `${template.slug} step numbering`).toEqual(
        Array.from({ length: numbers.length }, (_, i) => i + 1)
      );
    }
  });

  it("name a role on every step", () => {
    for (const template of TEMPLATES) {
      for (const step of template.steps) {
        expect(step.role.trim().length, `${template.slug} step ${step.n}`).toBeGreaterThan(0);
      }
    }
  });

  it("declare every role used by a step", () => {
    for (const template of TEMPLATES) {
      for (const step of template.steps) {
        expect(
          template.roles.includes(step.role),
          `${template.slug} step ${step.n} uses role "${step.role}", which is not in the declared roles list`
        ).toBe(true);
      }
    }
  });
});

describe("slugs", () => {
  it("are unique within each collection", () => {
    const collections: Array<[string, ReadonlyArray<{ slug: string }>]> = [
      ["comparisons", COMPARISONS],
      ["solutions", SOLUTIONS],
      ["templates", TEMPLATES],
      ["posts", POSTS],
      ["industries", INDUSTRIES],
    ];
    for (const [name, items] of collections) {
      const slugs = items.map((i) => i.slug);
      expect(new Set(slugs).size, `${name} has a duplicate slug`).toBe(slugs.length);
    }
  });

  it("are URL safe", () => {
    const all = [...COMPARISONS, ...SOLUTIONS, ...TEMPLATES, ...POSTS, ...INDUSTRIES];
    for (const item of all) {
      expect(item.slug, `slug "${item.slug}"`).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
  });
});

describe("metadata", () => {
  it("is present and within sensible length on every page", () => {
    const pages = [
      ...COMPARISONS.map((c) => ({ slug: c.slug, title: c.metaTitle, desc: c.metaDescription })),
      ...SOLUTIONS.map((s) => ({ slug: s.slug, title: s.metaTitle, desc: s.metaDescription })),
      ...TEMPLATES.map((t) => ({ slug: t.slug, title: t.metaTitle, desc: t.metaDescription })),
      ...POSTS.map((p) => ({ slug: p.slug, title: p.metaTitle, desc: p.metaDescription })),
      ...INDUSTRIES.map((i) => ({ slug: i.slug, title: i.metaTitle, desc: i.metaDescription })),
    ];
    // Real SERP limits, not generous ones. The first version of this test
    // allowed 320 characters of description, which let 26 of 27 pages ship with
    // descriptions Google truncates. Titles get " | Sendabrief" (13 chars)
    // appended by the layout template, so the budget here is 60 minus that.
    const TITLE_MAX = 47;
    const DESC_MAX = 158;
    for (const page of pages) {
      expect(page.title.length, `${page.slug} meta title empty`).toBeGreaterThan(10);
      expect(
        page.title.length,
        `${page.slug} meta title is ${page.title.length} chars, over ${TITLE_MAX} (plus " | Sendabrief" would exceed the ~60 char SERP limit)`
      ).toBeLessThanOrEqual(TITLE_MAX);
      expect(page.desc.length, `${page.slug} meta description too short`).toBeGreaterThan(70);
      expect(
        page.desc.length,
        `${page.slug} meta description is ${page.desc.length} chars, over ${DESC_MAX} and will be truncated in the SERP`
      ).toBeLessThanOrEqual(DESC_MAX);
    }
  });
});

describe("no em dashes in content data", () => {
  it("holds across every collection", () => {
    const blob = JSON.stringify([COMPARISONS, SOLUTIONS, TEMPLATES, POSTS, INDUSTRIES]);
    expect(blob).not.toContain("—");
    expect(blob).not.toContain("–");
  });
});

describe("claims the research established are false", () => {
  /**
   * Each of these was either a fabrication in the deleted marketing copy, or a
   * competitor claim the 2026-08-07 research disproved. See
   * competitor-profiles/_summary.md.
   */
  const banned: ReadonlyArray<[RegExp, string]> = [
    [/chat screenshot/i, "no chat-screenshot input exists"],
    [/whatsapp|imessage|telegram/i, "no chat-app import exists"],
    [/\$19\b/, "the $19 tier never existed"],
    [/watermark/i, "free exports carry a footer credit, not a watermark"],
    [/paddle/i, "billing is Lemon Squeezy only"],
    [/only sendabrief (can |)turn/i, "Whale, Hinto, and Guidde also do meeting to SOP"],
  ];

  it("do not appear anywhere in the content data", () => {
    const blob = JSON.stringify([COMPARISONS, SOLUTIONS, TEMPLATES, POSTS, INDUSTRIES]);
    for (const [pattern, why] of banned) {
      expect(pattern.test(blob), `banned claim matched ${pattern}: ${why}`).toBe(false);
    }
  });

  it("never describes an OAuth meeting-platform import as available", () => {
    const blob = JSON.stringify([COMPARISONS, SOLUTIONS, TEMPLATES, POSTS, INDUSTRIES]);
    // The meeting solution page and Whale comparison both discuss the absence
    // of OAuth import, so the assertion targets the affirmative phrasing only.
    expect(/connect your (zoom|google|teams|microsoft)/i.test(blob)).toBe(false);
    expect(/oauth (import|integration) (is |)available/i.test(blob)).toBe(false);
  });
});

describe("comparison pages stay honest", () => {
  it("credit every competitor with real strengths", () => {
    for (const c of COMPARISONS) {
      // A comparison page claiming we win on every axis reads as untrustworthy
      // and is less likely to be cited. Two is the floor.
      expect(
        c.theirStrengths.length,
        `${c.slug} lists too few competitor strengths`
      ).toBeGreaterThanOrEqual(2);
    }
  });

  it("state Sendabrief's price as $49 flat in the cost comparison", () => {
    for (const c of COMPARISONS) {
      expect(c.costAt30.us, `${c.slug} our cost`).toContain("49");
    }
  });

  it("explain where the competitor figure came from", () => {
    for (const c of COMPARISONS) {
      expect(c.costAt30.note.length, `${c.slug} cost note`).toBeGreaterThan(30);
    }
  });
});

describe("solutions pages", () => {
  it("state real limitations", () => {
    for (const s of SOLUTIONS) {
      expect(s.limits.length, `${s.slug} lists no limits`).toBeGreaterThanOrEqual(2);
    }
  });

  it("describe at least two steps", () => {
    for (const s of SOLUTIONS) {
      expect(s.steps.length, `${s.slug} steps`).toBeGreaterThanOrEqual(2);
    }
  });
});

describe("industry pages", () => {
  it("only link templates that actually exist", () => {
    const templateSlugs = new Set(TEMPLATES.map((t) => t.slug));
    for (const industry of INDUSTRIES) {
      for (const templateSlug of industry.templates) {
        expect(
          templateSlugs.has(templateSlug),
          `${industry.slug} links template "${templateSlug}", which does not exist in templates-data.ts`
        ).toBe(true);
      }
    }
  });

  it("recommend a creation method that actually exists", () => {
    const solutionSlugs = new Set(SOLUTIONS.map((s) => s.slug));
    for (const industry of INDUSTRIES) {
      expect(
        solutionSlugs.has(industry.recommendedMethod.slug),
        `${industry.slug} recommends method "${industry.recommendedMethod.slug}", which does not exist in solutions-data.ts`
      ).toBe(true);
    }
  });

  it("state real limitations", () => {
    for (const industry of INDUSTRIES) {
      expect(industry.notIdealIf.length, `${industry.slug} lists no limits`).toBeGreaterThanOrEqual(2);
    }
  });

  it("name real recurring processes and pain points", () => {
    for (const industry of INDUSTRIES) {
      expect(industry.painPoints.length, `${industry.slug} pain points`).toBeGreaterThanOrEqual(2);
      expect(industry.commonProcesses.length, `${industry.slug} common processes`).toBeGreaterThanOrEqual(2);
      expect(industry.templates.length, `${industry.slug} has no linked templates`).toBeGreaterThanOrEqual(1);
    }
  });
});
