import { describe, it, expect } from "vitest";
import { parsePartialJson } from "./partial-json";

/**
 * The cases here are prefixes of a real SOP tool call, cut at the places a
 * stream actually lands mid-token: inside a string, after a key, after a
 * comma, mid-escape.
 */
describe("parsePartialJson", () => {
  it("parses complete JSON unchanged", () => {
    expect(parsePartialJson('{"title":"Onboarding","steps":[]}')).toEqual({
      title: "Onboarding",
      steps: [],
    });
  });

  it("closes an unterminated string", () => {
    expect(parsePartialJson('{"title":"Client Onboard')).toEqual({
      title: "Client Onboard",
    });
  });

  it("keeps the completed steps when the last one is half written", () => {
    const raw =
      '{"title":"X","steps":[{"order":1,"text":"Manager opens Jira"},{"order":2,"text":"Manager cre';
    expect(parsePartialJson(raw)).toEqual({
      title: "X",
      steps: [
        { order: 1, text: "Manager opens Jira" },
        { order: 2, text: "Manager cre" },
      ],
    });
  });

  it("drops a key that has no value yet", () => {
    expect(parsePartialJson('{"title":"X","trigger":')).toEqual({ title: "X" });
  });

  it("drops a trailing comma", () => {
    expect(parsePartialJson('{"title":"X",')).toEqual({ title: "X" });
  });

  it("drops an object that has only opened", () => {
    const raw = '{"steps":[{"order":1,"text":"Done"},{';
    expect(parsePartialJson(raw)).toEqual({
      steps: [{ order: 1, text: "Done" }, {}],
    });
  });

  it("handles a truncated escape sequence", () => {
    expect(parsePartialJson('{"text":"He said \\')).toEqual({ text: "He said " });
  });

  it("does not mistake structural characters inside strings", () => {
    expect(parsePartialJson('{"text":"a, b { c [ d","order":2')).toEqual({
      text: "a, b { c [ d",
      order: 2,
    });
  });

  it("returns null when there is nothing parseable yet", () => {
    expect(parsePartialJson("")).toBeNull();
    expect(parsePartialJson("   ")).toBeNull();
  });
});
