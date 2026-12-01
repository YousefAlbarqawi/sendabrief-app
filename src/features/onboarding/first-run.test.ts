import { describe, it, expect } from "vitest";
import { resolveFirstRunSurface } from "./first-run";
import type { SopWithTags } from "@/app/actions/get-sops";
import type { WorkspaceRow } from "@/app/actions/get-workspace";

/**
 * The failure this guards against is showing first-run prompting to someone
 * who is not a new user. That is worse than showing nothing, because it reads
 * as the product having lost track of who it is talking to.
 */

const OWNER = "user-1";

function workspace(overrides: Partial<WorkspaceRow> = {}): WorkspaceRow {
  return {
    id: "ws-1",
    name: "Acme",
    owner_id: OWNER,
    plan: "free",
    created_at: new Date().toISOString(),
    lemonsqueezy_customer_id: null,
    lemonsqueezy_subscription_id: null,
    plan_expires_at: null,
    scheduled_plan: null,
    trial_ends_at: null,
    onboarding_skipped: false,
    onboarding_role: null,
    onboarding_process: null,
    onboarding_started_at: null,
    onboarding_completed_at: null,
    resume_dismissed_at: null,
    checklist_dismissed_at: null,
    total_sops_created: 0,
    brand_logo_url: null,
    brand_color: null,
    brand_name: null,
    ...overrides,
  } as WorkspaceRow;
}

function sop(overrides: Partial<SopWithTags> = {}): SopWithTags {
  return {
    id: "sop-1",
    workspace_id: "ws-1",
    title: "Month-end close",
    share_token: null,
    ...overrides,
  } as SopWithTags;
}

const base = { userId: OWNER, canCreateSops: true };

describe("first-run surface", () => {
  it("shows nothing to an invited member, even mid-onboarding", () => {
    const result = resolveFirstRunSurface({
      ...base,
      userId: "someone-else",
      workspace: workspace({ onboarding_started_at: new Date().toISOString() }),
      sops: [],
    });
    expect(result.kind).toBe("none");
  });

  it("shows nothing to a role that cannot create SOPs", () => {
    const result = resolveFirstRunSurface({
      ...base,
      canCreateSops: false,
      workspace: workspace({ onboarding_started_at: new Date().toISOString() }),
      sops: [],
    });
    expect(result.kind).toBe("none");
  });

  it("shows nothing before the flow has been started at all", () => {
    // The dashboard's own empty state covers this case already.
    const result = resolveFirstRunSurface({ ...base, workspace: workspace(), sops: [] });
    expect(result.kind).toBe("none");
  });

  it("offers a resume, naming the process, after they left mid-flow", () => {
    const result = resolveFirstRunSurface({
      ...base,
      workspace: workspace({
        onboarding_started_at: new Date().toISOString(),
        onboarding_process: "Month-end close",
      }),
      sops: [],
    });
    expect(result).toMatchObject({
      kind: "resume",
      processLabel: "Month-end close",
      gap: "same_day",
    });
  });

  it("reports a cold return as a later gap", () => {
    const threeDaysAgo = new Date(Date.now() - 72 * 3_600_000).toISOString();
    const result = resolveFirstRunSurface({
      ...base,
      workspace: workspace({ onboarding_started_at: threeDaysAgo }),
      sops: [],
    });
    expect(result).toMatchObject({ kind: "resume", gap: "later" });
  });

  it("stops offering the resume after an explicit skip", () => {
    // Found in a browser walkthrough: pressing skip and landing on a
    // dashboard still offering to resume makes the skip look broken.
    const result = resolveFirstRunSurface({
      ...base,
      workspace: workspace({
        onboarding_started_at: new Date().toISOString(),
        onboarding_process: "Employee onboarding, first week",
        onboarding_skipped: true,
      }),
      sops: [],
    });
    expect(result.kind).toBe("none");
  });

  it("stops offering the resume once they said not now", () => {
    const result = resolveFirstRunSurface({
      ...base,
      workspace: workspace({
        onboarding_started_at: new Date().toISOString(),
        resume_dismissed_at: new Date().toISOString(),
      }),
      sops: [],
    });
    expect(result.kind).toBe("none");
  });

  it("switches to the checklist once a SOP exists, with the first item ticked", () => {
    const result = resolveFirstRunSurface({ ...base, workspace: workspace(), sops: [sop()] });
    expect(result.kind).toBe("checklist");
    if (result.kind !== "checklist") return;
    expect(result.items.map((i) => i.done)).toEqual([true, false, false]);
  });

  it("ticks the share item once a share link exists", () => {
    const result = resolveFirstRunSurface({
      ...base,
      workspace: workspace(),
      sops: [sop({ share_token: "tok" })],
    });
    if (result.kind !== "checklist") throw new Error("expected checklist");
    expect(result.items[1].done).toBe(true);
  });

  it("disappears once every item is done rather than lingering as a full green list", () => {
    const result = resolveFirstRunSurface({
      ...base,
      workspace: workspace(),
      sops: [sop({ share_token: "tok" }), sop({ id: "sop-2" })],
    });
    expect(result.kind).toBe("none");
  });

  it("stops for someone with a real library, whatever the flags say", () => {
    const many = Array.from({ length: 4 }, (_, i) => sop({ id: `sop-${i}` }));
    const result = resolveFirstRunSurface({ ...base, workspace: workspace(), sops: many });
    expect(result.kind).toBe("none");
  });

  it("stops once the checklist is dismissed", () => {
    const result = resolveFirstRunSurface({
      ...base,
      workspace: workspace({ checklist_dismissed_at: new Date().toISOString() }),
      sops: [sop()],
    });
    expect(result.kind).toBe("none");
  });
});
