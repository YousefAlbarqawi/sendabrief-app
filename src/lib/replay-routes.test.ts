import { describe, it, expect } from "vitest";
import { isReplayAllowed } from "./replay-routes";

/**
 * Tests for the session-replay route exclusions.
 *
 * This is the most safety-critical logic added with behavioural analytics. If
 * `isReplayAllowed` returns true for the wrong path, session replay captures a
 * customer's own SOP library, or an SOP that someone else shared with a third
 * party who has no relationship with us and could not consent. That is a data
 * incident, not a bug, so the exclusions are asserted rather than trusted.
 *
 * Prefix matching is deliberately strict: `/sharealike` must not be treated as
 * `/share`, and `/dashboards-are-great` must not be treated as `/dashboard`.
 */

describe("session replay exclusions", () => {
  it("allows recording on public marketing pages", () => {
    const allowed = [
      "/",
      "/pricing",
      "/about",
      "/docs",
      "/alternatives",
      "/compare/sendabrief-vs-scribe",
      "/solutions",
      "/solutions/document-to-sop",
      "/templates",
      "/templates/month-end-close",
      "/blog",
      "/blog/sop-vs-runbook",
      "/tools",
      "/tools/sop-format",
      "/try",
      "/terms",
      "/privacy",
      "/refund",
    ];
    for (const p of allowed) {
      expect(isReplayAllowed(p), `${p} should be recordable`).toBe(true);
    }
  });

  it("never records a customer's own workspace", () => {
    for (const p of [
      "/dashboard",
      "/dashboard/",
      "/dashboard/sops",
      "/dashboard/sops/abc-123",
      "/dashboard/settings/billing",
      "/dashboard/team",
    ]) {
      expect(isReplayAllowed(p), `${p} must NOT be recorded`).toBe(false);
    }
  });

  it("never records an SOP shared with a third party", () => {
    // These recipients have no account with us and cannot meaningfully consent.
    for (const p of [
      "/share/tok_abc",
      "/embed/tok_abc",
      "/client/tok_abc",
      "/task/tok_abc",
    ]) {
      expect(isReplayAllowed(p), `${p} must NOT be recorded`).toBe(false);
    }
  });

  it("never records credential or claim flows", () => {
    for (const p of [
      "/login",
      "/signup",
      "/reset-password",
      "/update-password",
      "/claim",
      "/invite/tok_abc",
      "/no-workspace",
    ]) {
      expect(isReplayAllowed(p), `${p} must NOT be recorded`).toBe(false);
    }
  });

  it("matches on path segments, not string prefixes", () => {
    // A marketing page whose name merely starts with an excluded word must not
    // be silently excluded, and more importantly the reverse must hold: an
    // excluded route must not be allowed because of a near-miss comparison.
    expect(isReplayAllowed("/sharing-guide")).toBe(true);
    expect(isReplayAllowed("/taskmaster")).toBe(true);
    expect(isReplayAllowed("/share")).toBe(false);
    expect(isReplayAllowed("/share/anything")).toBe(false);
  });
});
