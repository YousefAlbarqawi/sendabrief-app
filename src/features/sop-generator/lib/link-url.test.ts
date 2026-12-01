import { describe, expect, it } from "vitest";
import { normalizeLinkUrl, shortenForDisplay } from "./link-url";

describe("normalizeLinkUrl", () => {
  it("adds https to a bare host so it is not treated as an in-app path", () => {
    expect(normalizeLinkUrl("stripe.com/docs")?.href).toBe("https://stripe.com/docs");
  });

  it("keeps an explicit scheme", () => {
    expect(normalizeLinkUrl("http://example.com/a")?.href).toBe("http://example.com/a");
  });

  it("turns a bare email address into mailto", () => {
    expect(normalizeLinkUrl("ops@acme.co")?.href).toBe("mailto:ops@acme.co");
  });

  it("rejects script-bearing schemes", () => {
    expect(normalizeLinkUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeLinkUrl("data:text/html,<script>")).toBeNull();
    expect(normalizeLinkUrl("  ")).toBeNull();
  });

  it("labels a link by host and path, without the scheme or www", () => {
    expect(normalizeLinkUrl("https://www.notion.so/team/handbook/")?.label).toBe(
      "notion.so/team/handbook"
    );
    expect(normalizeLinkUrl("ops@acme.co")?.label).toBe("ops@acme.co");
  });
});

describe("shortenForDisplay", () => {
  it("truncates long addresses", () => {
    const long = `https://example.com/${"a".repeat(80)}`;
    expect(shortenForDisplay(long).length).toBeLessThanOrEqual(44);
  });

  it("leaves short addresses intact", () => {
    expect(shortenForDisplay("https://example.com/docs")).toBe("example.com/docs");
  });
});
