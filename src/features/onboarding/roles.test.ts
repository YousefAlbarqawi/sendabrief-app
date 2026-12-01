import { describe, it, expect } from "vitest";
import { TEMPLATES } from "@/lib/templates-data";
import { ROLE_META, parseRole, departmentForRole, promptForSuggestion } from "./roles-meta";
import { suggestionsForRole, SUGGESTION_SLUGS_FOR_TEST } from "./roles";

/**
 * The point of these tests is drift, not logic.
 *
 * The suggestions are template slugs written by hand, and templates get
 * renamed and deleted. Without this, a renamed slug silently degrades every
 * role to the universal fallback list and the personalisation quietly stops
 * being personal, with nothing failing to tell anyone.
 */
describe("onboarding role suggestions", () => {
  const validSlugs = new Set(TEMPLATES.map((t) => t.slug));

  it("every suggested slug resolves to a real template", () => {
    const broken: string[] = [];
    for (const [roleId, slugs] of Object.entries(SUGGESTION_SLUGS_FOR_TEST)) {
      for (const slug of slugs) {
        if (!validSlugs.has(slug)) broken.push(`${roleId}: ${slug}`);
      }
    }
    expect(broken).toEqual([]);
  });

  it("gives every role five suggestions, including the ones with none of their own", () => {
    for (const role of ROLE_META) {
      expect(suggestionsForRole(role.id)).toHaveLength(5);
    }
    // Skipped step 1 falls back to the universal list rather than an empty screen.
    expect(suggestionsForRole(null)).toHaveLength(5);
  });

  it("never repeats a suggestion within one role", () => {
    for (const role of ROLE_META) {
      const ids = suggestionsForRole(role.id).map((s) => s.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("gives different roles genuinely different first suggestions", () => {
    // If this ever collapses to one shared list, the question stopped earning
    // its place and should be deleted rather than kept as decoration.
    const finance = suggestionsForRole("finance")[0].id;
    const people = suggestionsForRole("people")[0].id;
    const it = suggestionsForRole("it")[0].id;
    expect(new Set([finance, people, it]).size).toBe(3);
  });

  it("maps a role to a department Claude can use, and 'other' to nothing", () => {
    expect(departmentForRole("finance")).toBe("Finance");
    // An empty department must read as absent, not as an empty prompt block.
    expect(departmentForRole("other")).toBeUndefined();
    expect(departmentForRole(null)).toBeUndefined();
  });

  it("rejects an unknown stored role rather than trusting it", () => {
    expect(parseRole("finance")).toBe("finance");
    expect(parseRole("marketing")).toBeNull();
    expect(parseRole(null)).toBeNull();
    expect(parseRole("")).toBeNull();
  });

  it("builds a prompt naming the process and when it runs", () => {
    const prompt = promptForSuggestion(suggestionsForRole("finance")[0]);
    expect(prompt).toContain("Month");
    expect(prompt.length).toBeGreaterThan(40);
  });
});
