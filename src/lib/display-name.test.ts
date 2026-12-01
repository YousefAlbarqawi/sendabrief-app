import { describe, it, expect } from "vitest";
import { displayName, displayInitials } from "./display-name";

describe("displayName", () => {
  it("prefers a real name", () => {
    expect(displayName("Jamie Smith", "j.smith@acme.com")).toBe("Jamie Smith");
  });

  it("falls back to the email prefix, as every surface did before names existed", () => {
    expect(displayName(null, "j.smith@acme.com")).toBe("j.smith");
    expect(displayName(undefined, "j.smith@acme.com")).toBe("j.smith");
    expect(displayName("   ", "j.smith@acme.com")).toBe("j.smith");
  });

  it("never renders an empty label", () => {
    expect(displayName(null, null)).toBe("Someone");
    expect(displayName(null, "")).toBe("Someone");
  });

  it("tolerates an address with no @", () => {
    expect(displayName(null, "someuserid")).toBe("someuserid");
  });
});

describe("displayInitials", () => {
  it("uses first and last initial when a full name is available", () => {
    expect(displayInitials("Jamie Smith", "j@acme.com")).toBe("JS");
    expect(displayInitials("Jamie Ann Smith", "j@acme.com")).toBe("JS");
  });

  it("uses the first two letters of a single-word name", () => {
    expect(displayInitials("Jamie", "j@acme.com")).toBe("JA");
  });

  it("matches the old email-prefix behaviour when there is no name", () => {
    expect(displayInitials(null, "j.smith@acme.com")).toBe("J.");
    expect(displayInitials(null, "smith@acme.com")).toBe("SM");
  });

  it("handles extra whitespace between name parts", () => {
    expect(displayInitials("  Jamie   Smith  ", "j@acme.com")).toBe("JS");
  });
});
