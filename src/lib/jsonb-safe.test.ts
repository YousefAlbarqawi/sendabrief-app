import { describe, it, expect } from "vitest";
import { stripJsonbUnsafe, stripJsonbUnsafeString } from "./jsonb-safe";

const NUL = String.fromCharCode(0);
const HIGH = "\uD800";
const LOW = "\uDC00";
/** A well-formed pair: U+10000, the first astral character. */
const PAIR = "𐀀";

describe("stripJsonbUnsafeString", () => {
  it("removes NUL", () => {
    expect(stripJsonbUnsafeString(`step${NUL} one`)).toBe("step one");
  });

  it("removes a lone high surrogate", () => {
    expect(stripJsonbUnsafeString(`a${HIGH}b`)).toBe("ab");
  });

  it("removes a lone low surrogate", () => {
    expect(stripJsonbUnsafeString(`a${LOW}b`)).toBe("ab");
  });

  it("keeps a valid surrogate pair intact", () => {
    expect(stripJsonbUnsafeString(`a${PAIR}b`)).toBe(`a${PAIR}b`);
  });

  it("keeps emoji, which are surrogate pairs", () => {
    expect(stripJsonbUnsafeString("ship it 🚀")).toBe("ship it 🚀");
  });

  it("keeps the rest of the C0 range, which jsonb stores escaped", () => {
    expect(stripJsonbUnsafeString("a\tb\nc")).toBe("a\tb\nc");
  });

  it("returns a clean string unchanged", () => {
    expect(stripJsonbUnsafeString("Approve the invoice")).toBe("Approve the invoice");
  });

  it("is not affected by regex lastIndex across repeated calls", () => {
    const dirty = `x${NUL}y`;
    expect(stripJsonbUnsafeString(dirty)).toBe("xy");
    expect(stripJsonbUnsafeString(dirty)).toBe("xy");
    expect(stripJsonbUnsafeString(dirty)).toBe("xy");
  });
});

describe("stripJsonbUnsafe", () => {
  it("strips through nested objects and arrays", () => {
    const draft = {
      title: `Month${NUL} end close`,
      steps: [
        { id: "s1", body: `Open the ledger${HIGH}` },
        { id: "s2", body: "Reconcile" },
      ],
      roles: [`Finance${NUL}`],
    };
    expect(stripJsonbUnsafe(draft)).toEqual({
      title: "Month end close",
      steps: [
        { id: "s1", body: "Open the ledger" },
        { id: "s2", body: "Reconcile" },
      ],
      roles: ["Finance"],
    });
  });

  it("sanitises object keys as well as values", () => {
    expect(stripJsonbUnsafe({ [`bad${NUL}key`]: "v" })).toEqual({ badkey: "v" });
  });

  it("leaves null, numbers and booleans alone", () => {
    const input = { trigger: null, count: 3, done: false };
    expect(stripJsonbUnsafe(input)).toEqual(input);
  });

  it("does not mutate the input", () => {
    const input = { title: `a${NUL}b` };
    const output = stripJsonbUnsafe(input);
    expect(input.title).toBe(`a${NUL}b`);
    expect(output.title).toBe("ab");
    expect(output).not.toBe(input);
  });

  /**
   * The shape that actually broke, kept as a regression case.
   *
   * Both halves of this were run against the production database on
   * 2026-08-29. The unsanitised JSON is rejected twice over:
   *
   *   NUL             -> 22P05 unsupported Unicode escape sequence
   *   lone surrogate  -> 22P02 Unicode low surrogate must follow a high surrogate
   *
   * The sanitised JSON casts to jsonb and round-trips its title. A unit test
   * cannot reach Postgres, so what it pins is the byte-level property that
   * decides the outcome there: no `\u0000` and no unpaired `\udXXX` escape
   * survives into the serialised payload.
   */
  it("makes a PDF-shaped draft storable, the 2026-08-25 regression", () => {
    const draft = {
      title: `Month${NUL}-end close`,
      trigger: null,
      steps: [
        { id: "s1", title: "Open the ledger", richText: `Reconcile${HIGH} the accounts` },
        { id: "s2", title: `Post${NUL} journals`, richText: "Then approve." },
      ],
      roles: [`Finance${NUL}`],
      inputType: "document",
      rawContent: `Extracted from PDF${NUL} text layer${LOW}`,
    };

    // What would have gone to Postgres before the fix, and been rejected.
    const before = JSON.stringify(draft);
    expect(before).toMatch(/\\u0000/);
    expect(before).toMatch(/\\ud800/i);

    const after = JSON.stringify(stripJsonbUnsafe(draft));
    expect(after).not.toMatch(/\\u0000/);
    expect(after).not.toMatch(/\\ud[89ab][0-9a-f]{2}/i);
    expect(after).not.toMatch(/\\ud[cdef][0-9a-f]{2}/i);

    // The content itself survives, minus the two illegal characters. A
    // sanitiser that stored an empty draft would pass the checks above and
    // still lose the visitor's work.
    const parsed = JSON.parse(after) as typeof draft;
    expect(parsed.title).toBe("Month-end close");
    expect(parsed.steps[1].title).toBe("Post journals");
    expect(parsed.steps[0].richText).toBe("Reconcile the accounts");
    expect(parsed.rawContent).toBe("Extracted from PDF text layer");
  });

  it("produces a value Postgres would accept, ie JSON.stringify is well-formed", () => {
    const dirty = { t: `a${NUL}${HIGH}b`, nested: [`${LOW}c`] };
    const json = JSON.stringify(stripJsonbUnsafe(dirty));
    expect(json).not.toMatch(/\\u0000/);
    // Well-formed stringify escapes lone surrogates as \udXXX; none should survive.
    expect(json).not.toMatch(/\\ud[89ab][0-9a-f]{2}/i);
    expect(json).not.toMatch(/\\ud[cdef][0-9a-f]{2}/i);
  });
});
