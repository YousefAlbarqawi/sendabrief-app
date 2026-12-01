import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { planForVariantId } from "./lemonsqueezy";

describe("planForVariantId", () => {
  const ORIGINAL_ENV = { ...process.env };

  beforeEach(() => {
    process.env.LS_VARIANT_ID_PRO = "1000";
    process.env.LS_VARIANT_ID_PRO_TEST = "2000";
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it("resolves the live Pro variant id to 'pro'", () => {
    expect(planForVariantId("1000")).toBe("pro");
    expect(planForVariantId(1000)).toBe("pro");
  });

  it("resolves the test-mode Pro variant id to 'pro'", () => {
    expect(planForVariantId("2000")).toBe("pro");
  });

  it("returns null for an unrelated or retired variant id", () => {
    // e.g. an old Starter/Team/Agency variant from before the pricing collapse
    expect(planForVariantId("999")).toBeNull();
  });

  it("returns null for '' / 0 rather than matching an unset env var", () => {
    delete process.env.LS_VARIANT_ID_PRO;
    delete process.env.LS_VARIANT_ID_PRO_TEST;
    expect(planForVariantId("")).toBeNull();
    expect(planForVariantId(0)).toBeNull();
  });

  it("returns null (not 'free') when both env vars are unset - never silently downgrades", () => {
    delete process.env.LS_VARIANT_ID_PRO;
    delete process.env.LS_VARIANT_ID_PRO_TEST;
    expect(planForVariantId("1000")).toBeNull();
  });

  it("reads env vars at call time, not at module import time", () => {
    process.env.LS_VARIANT_ID_PRO = "3000";
    expect(planForVariantId("3000")).toBe("pro");
    expect(planForVariantId("1000")).toBeNull();
  });
});
