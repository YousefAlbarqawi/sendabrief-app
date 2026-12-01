import { describe, it, expect } from "vitest";
import { PAYWALL_COPY } from "./paywall-content";
import { FEATURE_LABELS, type PlanLimits } from "./plan-gates";

/**
 * The failure this guards against is a paywall that opens with a blank or
 * half-written pitch. The Record type already forces an entry per flag; these
 * check the entry is actually usable.
 */

describe("paywall copy", () => {
  const keys = Object.keys(FEATURE_LABELS) as (keyof PlanLimits)[];

  it("covers every plan flag", () => {
    expect(Object.keys(PAYWALL_COPY).sort()).toEqual([...keys].sort());
  });

  it("gives every feature a headline, a body, and three points", () => {
    for (const key of keys) {
      const copy = PAYWALL_COPY[key];
      expect(copy.headline.trim().length, `${key} headline`).toBeGreaterThan(10);
      expect(copy.body.trim().length, `${key} body`).toBeGreaterThan(20);
      expect(copy.points, `${key} points`).toHaveLength(3);
      for (const point of copy.points) {
        expect(point.trim().length, `${key} point`).toBeGreaterThan(5);
      }
    }
  });

  it("keeps headlines free of em dashes, matching the house copy rule", () => {
    for (const key of keys) {
      const { headline, body, points } = PAYWALL_COPY[key];
      for (const text of [headline, body, ...points]) {
        expect(text, `${key}`).not.toContain("—");
      }
    }
  });
});
