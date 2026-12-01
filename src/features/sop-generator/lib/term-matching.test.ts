import { describe, expect, it } from "vitest";
import { splitByTerms } from "./term-matching";
import { boldRolesInHtml } from "./bold-roles-in-html";

const roles = (...names: string[]) => names.map((match) => ({ match }));

describe("splitByTerms", () => {
  it("matches a whole word only", () => {
    const segments = splitByTerms("IT owns monitoring and edits.", roles("IT"));
    expect(segments.filter((s) => s.entry).map((s) => s.text)).toEqual(["IT"]);
  });

  it("does not match the lowercase word for an acronym term", () => {
    const segments = splitByTerms("it is the IT team", roles("IT"));
    expect(segments.filter((s) => s.entry).map((s) => s.text)).toEqual(["IT"]);
  });

  it("stays case-insensitive for mixed-case terms", () => {
    const segments = splitByTerms("the sales manager signs off", roles("Sales Manager"));
    expect(segments.filter((s) => s.entry).map((s) => s.text)).toEqual(["sales manager"]);
  });

  it("prefers the longest term on overlap", () => {
    const segments = splitByTerms("Tier 2 support", roles("Tier", "Tier 2"));
    expect(segments.filter((s) => s.entry).map((s) => s.text)).toEqual(["Tier 2"]);
  });

  it("matches consecutive occurrences", () => {
    const segments = splitByTerms("IT, IT, IT", roles("IT"));
    expect(segments.filter((s) => s.entry)).toHaveLength(3);
  });

  it("still matches a term adjacent to punctuation", () => {
    const segments = splitByTerms("(IT) handles it.", roles("IT"));
    expect(segments.filter((s) => s.entry).map((s) => s.text)).toEqual(["IT"]);
  });

  it("preserves the original text when rejoined", () => {
    const text = "IT and monitoring: it, IT.";
    const segments = splitByTerms(text, roles("IT"));
    expect(segments.map((s) => s.text).join("")).toBe(text);
  });
});

describe("boldRolesInHtml", () => {
  it("bolds a role in text but not inside a longer word", () => {
    const html = boldRolesInHtml("<p>IT reviews monitoring output</p>", ["IT"]);
    expect(html).toBe("<p><strong>IT</strong> reviews monitoring output</p>");
  });

  it("leaves tags and attributes untouched", () => {
    const html = boldRolesInHtml('<a href="/it-docs" title="IT">IT</a>', ["IT"]);
    expect(html).toBe('<a href="/it-docs" title="IT"><strong>IT</strong></a>');
  });
});
