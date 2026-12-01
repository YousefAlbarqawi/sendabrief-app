import { describe, it, expect, beforeEach } from "vitest";
import { isInternalTraffic, syncInternalTrafficFlag } from "./internal-traffic";

/**
 * Tests for the per-device analytics exclusion.
 *
 * Both directions matter and fail silently. If the flag never sets, founder
 * browsing keeps polluting the numbers exactly as before. If it sets when it
 * should not, real visitors stop being counted and the analytics quietly
 * under-report with nothing on screen to say so.
 *
 * The suite runs in the node environment with a hand-rolled `window`, rather than
 * pulling in jsdom for a module that touches exactly two browser APIs. The stub
 * is deliberately dumb: it stores strings and returns a search string, which is
 * the entire surface the module uses.
 */

const KEY = "sendabrief:internal-traffic";

const store = new Map<string, string>();
let search = "";

const storage = {
  getItem: (k: string): string | null => store.get(k) ?? null,
  setItem: (k: string, v: string): void => void store.set(k, v),
  removeItem: (k: string): void => void store.delete(k),
};

Object.defineProperty(globalThis, "window", {
  writable: true,
  value: {
    localStorage: storage,
    get location(): { search: string } {
      return { search };
    },
  },
});

function setSearch(next: string): void {
  search = next;
}

beforeEach(() => {
  store.clear();
  setSearch("");
});

describe("isInternalTraffic", () => {
  it("defaults to counting the visit", () => {
    expect(isInternalTraffic()).toBe(false);
  });

  it("is true only for the exact stored marker", () => {
    store.set(KEY, "1");
    expect(isInternalTraffic()).toBe(true);

    store.set(KEY, "true");
    expect(isInternalTraffic()).toBe(false);
  });
});

describe("syncInternalTrafficFlag", () => {
  it("marks the device from ?internal=1 and takes effect immediately", () => {
    setSearch("?internal=1");
    // Same call, same page load: marking a device must not need a reload, or the
    // pageview that set the flag is itself recorded.
    expect(syncInternalTrafficFlag()).toBe(true);
    expect(store.get(KEY)).toBe("1");
  });

  it("persists across later navigations without the parameter", () => {
    setSearch("?internal=1");
    syncInternalTrafficFlag();
    setSearch("?utm_source=newsletter");
    expect(syncInternalTrafficFlag()).toBe(true);
  });

  it("unmarks the device from ?internal=0", () => {
    store.set(KEY, "1");
    setSearch("?internal=0");
    expect(syncInternalTrafficFlag()).toBe(false);
    expect(store.has(KEY)).toBe(false);
  });

  it("ignores other values rather than guessing", () => {
    setSearch("?internal=yes");
    expect(syncInternalTrafficFlag()).toBe(false);

    store.set(KEY, "1");
    setSearch("?internal=yes");
    expect(syncInternalTrafficFlag()).toBe(true);
  });
});
