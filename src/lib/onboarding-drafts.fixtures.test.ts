import { describe, it, expect } from "vitest";
import { ROLE_META } from "@/features/onboarding/roles-meta";
import { suggestionsForRole } from "@/features/onboarding/roles";
import { getPrebuiltDraft } from "./onboarding-drafts";

/**
 * Guards the pre-generated onboarding drafts against the two ways they rot:
 * the suggestion lists changing without a rebuild, and a rebuild producing a
 * draft the editor cannot render.
 *
 * Both are silent failures in production otherwise. A missing draft sends the
 * visitor down the fallback path and quietly costs a model call; a draft with
 * a branch pointing at a step that does not exist renders a decision that
 * leads nowhere.
 *
 * Rebuild with: curl -X POST http://localhost:3000/api/dev/onboarding-drafts
 */

/** Every (process, department) pair onboarding can actually offer. */
const PAIRS = [...ROLE_META, null].flatMap((role) =>
  suggestionsForRole(role?.id ?? null).map((suggestion) => ({
    role: role?.id ?? "(no role)",
    department: role?.department || undefined,
    slug: suggestion.id,
  }))
);

describe("pre-generated onboarding drafts", () => {
  it("covers every suggestion each role is offered", () => {
    const missing = PAIRS.filter(
      (p) => !getPrebuiltDraft(p.slug, p.department)
    ).map((p) => `${p.slug} (${p.role})`);

    expect(missing).toEqual([]);
  });

  it.each(PAIRS)("$slug for $role is renderable", ({ slug, department }) => {
    const draft = getPrebuiltDraft(slug, department);
    if (!draft) return; // reported by the coverage test above

    expect(draft.title.trim()).not.toBe("");
    expect(draft.steps.length).toBeGreaterThan(2);

    // Orders are what every renderer prints and what branch targets resolve
    // through, so they have to be 1..n with no gaps.
    expect(draft.steps.map((s) => s.order)).toEqual(
      draft.steps.map((_, i) => i + 1)
    );

    // A branch may end the procedure (null) but must never point at a step
    // that is not in this draft.
    const ids = new Set(draft.steps.map((s) => s.id));
    for (const step of draft.steps) {
      for (const branch of step.branches ?? []) {
        if (branch.targetStepId !== null) {
          expect(ids.has(branch.targetStepId)).toBe(true);
        }
      }
    }

    // The house style the generation prompt enforces. A dash that slipped
    // through is now committed to the repository rather than being one bad
    // generation, so it is worth failing over.
    expect(JSON.stringify(draft)).not.toMatch(/[—–]/);
  });
});
