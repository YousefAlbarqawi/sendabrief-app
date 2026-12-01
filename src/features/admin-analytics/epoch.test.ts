import { describe, it, expect, afterEach } from "vitest";
import {
  analyticsEpoch,
  analyticsWindow,
  internalCountryCode,
  toClickHouseDateTime,
} from "./epoch";

/**
 * Tests for the analytics reset floor.
 *
 * Worth asserting rather than eyeballing, because both failure modes are silent.
 * A window that quietly ignores the epoch shows pre-reset data under a label
 * saying it was reset, and a country code that is not two letters would be
 * interpolated straight into a HogQL string literal.
 */

const ORIGINAL_EPOCH = process.env.ANALYTICS_EPOCH;
const ORIGINAL_COUNTRY = process.env.ANALYTICS_INTERNAL_COUNTRY;

afterEach(() => {
  if (ORIGINAL_EPOCH === undefined) delete process.env.ANALYTICS_EPOCH;
  else process.env.ANALYTICS_EPOCH = ORIGINAL_EPOCH;
  if (ORIGINAL_COUNTRY === undefined) delete process.env.ANALYTICS_INTERNAL_COUNTRY;
  else process.env.ANALYTICS_INTERNAL_COUNTRY = ORIGINAL_COUNTRY;
});

describe("analyticsEpoch", () => {
  it("reads a valid ISO day from the environment", () => {
    process.env.ANALYTICS_EPOCH = "2027-01-15";
    expect(analyticsEpoch().toISOString()).toBe("2027-01-15T00:00:00.000Z");
  });

  it("falls back to the built-in date rather than to all time", () => {
    // The dangerous failure is a typo silently undoing the reset, so a bad value
    // must land on a real date, not on "no floor".
    for (const bad of ["", "nonsense", "15/01/2027", "2027-1-5"]) {
      process.env.ANALYTICS_EPOCH = bad;
      const epoch = analyticsEpoch();
      expect(Number.isNaN(epoch.getTime())).toBe(false);
      expect(epoch.getTime()).toBeGreaterThan(new Date("2026-01-01").getTime());
    }
  });
});

describe("analyticsWindow", () => {
  it("clamps to the epoch when the range reaches back further", () => {
    process.env.ANALYTICS_EPOCH = new Date(Date.now() - 3 * 86_400_000)
      .toISOString()
      .slice(0, 10);

    const period = analyticsWindow(90);
    expect(period.clampedToEpoch).toBe(true);
    expect(period.effectiveDays).toBeLessThanOrEqual(4);
    expect(period.sinceDay).toBe(process.env.ANALYTICS_EPOCH);
  });

  it("uses the range when the epoch is older than it", () => {
    process.env.ANALYTICS_EPOCH = "2020-01-01";
    const period = analyticsWindow(7);
    expect(period.clampedToEpoch).toBe(false);
    expect(period.effectiveDays).toBe(7);
  });

  it("never reports a zero-day window on the day of a reset", () => {
    process.env.ANALYTICS_EPOCH = new Date().toISOString().slice(0, 10);
    const period = analyticsWindow(30);
    expect(period.startsInFuture).toBe(false);
    expect(period.effectiveDays).toBeGreaterThanOrEqual(1);
  });

  it("reports a future epoch as not started, with zero days", () => {
    // The distinction the UI depends on: empty because counting has not begun,
    // not empty because nobody visited.
    process.env.ANALYTICS_EPOCH = new Date(Date.now() + 2 * 86_400_000)
      .toISOString()
      .slice(0, 10);

    const period = analyticsWindow(30);
    expect(period.startsInFuture).toBe(true);
    expect(period.clampedToEpoch).toBe(true);
    expect(period.effectiveDays).toBe(0);
    expect(period.since.getTime()).toBeGreaterThan(Date.now());
  });
});

describe("internalCountryCode", () => {
  it("accepts a two-letter code, case-insensitively", () => {
    process.env.ANALYTICS_INTERNAL_COUNTRY = "de";
    expect(internalCountryCode()).toBe("DE");
  });

  it("rejects anything that is not two letters", () => {
    // These reach a SQL string literal, so the guard matters more than the value.
    for (const bad of ["", "JOR", "J", "JO' OR '1'='1", "12"]) {
      process.env.ANALYTICS_INTERNAL_COUNTRY = bad;
      expect(internalCountryCode()).toBe("JO");
    }
  });
});

describe("toClickHouseDateTime", () => {
  it("emits a space-separated timestamp with no timezone suffix", () => {
    // toDateTime() rejects the T separator and the trailing Z, and the failure
    // takes out a whole panel rather than showing a wrong number.
    expect(toClickHouseDateTime(new Date("2026-08-08T09:30:15.500Z"))).toBe(
      "2026-08-08 09:30:15"
    );
  });
});
