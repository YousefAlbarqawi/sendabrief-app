import { describe, it, expect } from "vitest";
import { getPlanLimits, FEATURE_LABELS, type PlanLimits } from "./plan-gates";

/**
 * The failure this guards against is a new flag being added to PlanLimits and
 * silently landing as `true` on Free, which gives away a paid feature with no
 * error anywhere. Adding a flag to the interface without adding it here fails
 * the exhaustiveness check below.
 */

/**
 * Every boolean flag Free is meant to include. Everything else must be off.
 *
 * `reviewCycles` was added on 2026-08-15: it is the mechanism behind the
 * product's central claim, and a free user who cannot try it has to take that
 * claim on faith. See the comment on `free.reviewCycles` in plan-gates.ts.
 */
const FREE_BOOLEAN_FLAGS = ["shareLinks", "exportDocs", "reviewCycles"] as const;

type BooleanFlag = {
  [K in keyof PlanLimits]: PlanLimits[K] extends boolean ? K : never;
}[keyof PlanLimits];

describe("plan gates", () => {
  const free = getPlanLimits("free");
  const pro = getPlanLimits("pro");

  const booleanFlags = (Object.keys(free) as (keyof PlanLimits)[]).filter(
    (key): key is BooleanFlag => typeof free[key] === "boolean"
  );

  it("keeps Free limited to share links, document export, and review cycles", () => {
    const enabled = booleanFlags.filter((flag) => free[flag]);
    expect(enabled.sort()).toEqual([...FREE_BOOLEAN_FLAGS].sort());
  });

  it("enables every flag on Pro", () => {
    for (const flag of booleanFlags) {
      expect(pro[flag]).toBe(true);
    }
  });

  it("caps Free SOPs and seats, and uncaps Pro", () => {
    expect(free.maxSops).toBe(5);
    expect(free.maxMembers).toBe(1);
    expect(pro.maxSops).toBe("unlimited");
    expect(pro.maxMembers).toBe("unlimited");
  });

  it("labels every flag, so upgrade prompts never render a blank feature", () => {
    for (const key of Object.keys(free) as (keyof PlanLimits)[]) {
      expect(FEATURE_LABELS[key]).toBeTruthy();
    }
  });
});
