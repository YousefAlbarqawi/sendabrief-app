import { describe, expect, it } from "vitest";
import {
  applySopLinkResolution,
  buildSopLinkHtml,
  extractSopLinkIds,
  extractSopLinkIdsFromContent,
} from "./sop-links";
import { shouldReplaceSopLinkHref } from "./sop-link-markup";

const TARGET = "11111111-2222-4333-8444-555555555555";
const OTHER = "99999999-8888-4777-8666-555555555555";

describe("extractSopLinkIds", () => {
  it("finds SOP links and ignores plain web links", () => {
    const html = `${buildSopLinkHtml(TARGET, "Refund policy")}<a href="https://stripe.com">Stripe</a>`;
    expect(extractSopLinkIds(html)).toEqual([TARGET]);
  });

  it("dedupes repeats and skips malformed ids", () => {
    const html = `${buildSopLinkHtml(TARGET, "A")}${buildSopLinkHtml(TARGET, "A again")}<a data-sop-link="nope">x</a>`;
    expect(extractSopLinkIds(html)).toEqual([TARGET]);
  });

  it("reads every rich-text field of a SOP", () => {
    const ids = extractSopLinkIdsFromContent({
      steps: [{ richText: buildSopLinkHtml(TARGET, "A") }, { richText: null }],
      notes: buildSopLinkHtml(OTHER, "B"),
    });
    expect(ids.sort()).toEqual([TARGET, OTHER].sort());
  });

  it("escapes titles so a crafted SOP title cannot inject markup", () => {
    const html = buildSopLinkHtml(TARGET, '<img src=x onerror="alert(1)">');
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
  });
});

describe("applySopLinkResolution", () => {
  it("points the link at the reader's own URL and refreshes the title", () => {
    const html = `<p>See ${buildSopLinkHtml(TARGET, "Old title")} first.</p>`;
    const out = applySopLinkResolution(html, {
      [TARGET]: { mode: "link", url: "/share/abc", title: "Refund policy" },
    });
    expect(out).toContain('href="/share/abc"');
    expect(out).toContain("Refund policy");
    expect(out).not.toContain("Old title");
  });

  it("degrades an unreachable target to inert text, never a dead link", () => {
    const html = buildSopLinkHtml(TARGET, "Payroll run");
    const out = applySopLinkResolution(html, { [TARGET]: { mode: "blocked" } });
    expect(out).not.toContain("<a");
    expect(out).toContain("Payroll run");
    expect(out).toContain('data-sop-link-blocked="blocked"');
  });

  it("treats an unresolved id as a deleted SOP", () => {
    const out = applySopLinkResolution(buildSopLinkHtml(TARGET, "Gone"), {});
    expect(out).toContain('data-sop-link-blocked="missing"');
  });

  it("marks links that leave the current frame", () => {
    const out = applySopLinkResolution(buildSopLinkHtml(TARGET, "T"), {
      [TARGET]: { mode: "link", url: "https://app.example/share/x", external: true },
    });
    expect(out).toContain('target="_blank"');
    expect(out).toContain('rel="noopener noreferrer"');
  });

  it("leaves plain web links untouched", () => {
    const html = '<p><a href="https://stripe.com" target="_blank">Stripe</a></p>';
    expect(applySopLinkResolution(html, {})).toBe(html);
  });
});

describe("shouldReplaceSopLinkHref", () => {
  it("leaves per-reader URLs the resolver wrote", () => {
    // The regression this guards: overwriting these sent a share-link reader
    // to /dashboard/sops/<id> instead of the shared copy of the linked SOP.
    expect(shouldReplaceSopLinkHref("/share/abc-123")).toBe(false);
    expect(shouldReplaceSopLinkHref("/embed/abc-123")).toBe(false);
    expect(shouldReplaceSopLinkHref("?sop=abc-123")).toBe(false);
    expect(shouldReplaceSopLinkHref("/dashboard/sops/abc-123")).toBe(false);
  });

  it("replaces an outside destination posing as a SOP link", () => {
    expect(shouldReplaceSopLinkHref("https://evil.example/phish")).toBe(true);
    expect(shouldReplaceSopLinkHref("//evil.example")).toBe(true);
    expect(shouldReplaceSopLinkHref("")).toBe(true);
    expect(shouldReplaceSopLinkHref(null)).toBe(true);
  });
});
