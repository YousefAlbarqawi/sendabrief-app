import { describe, it, expect } from "vitest";
import {
  richTextRestatesStepText,
  renderableStepRichText,
  stripRedundantRichText,
} from "@/lib/redundant-rich-text";

describe("richTextRestatesStepText", () => {
  it("matches a body that is the title wrapped in markup", () => {
    expect(richTextRestatesStepText("<p>Send the invoice</p>", "Send the invoice")).toBe(true);
  });

  it("ignores case, whitespace and block boundaries", () => {
    expect(
      richTextRestatesStepText("<p>  send   the\ninvoice </p>", "Send the invoice")
    ).toBe(true);
  });

  it("matches the role-prefixed shape the templates emit", () => {
    expect(
      richTextRestatesStepText("<p><strong>Owner</strong>: File it</p>", "Owner: File it")
    ).toBe(true);
  });

  it("treats empty markup as redundant", () => {
    expect(richTextRestatesStepText("<p></p>", "Send the invoice")).toBe(true);
  });

  it("ignores trailing sentence punctuation and wrapping quotes", () => {
    expect(richTextRestatesStepText("<p>Send the invoice.</p>", "Send the invoice")).toBe(true);
    expect(richTextRestatesStepText("<p>Send the invoice!</p>", "Send the invoice:")).toBe(true);
    expect(richTextRestatesStepText('<p>"Send the invoice"</p>', "Send the invoice")).toBe(true);
  });

  it("ignores curly quotes and dashes", () => {
    expect(
      richTextRestatesStepText("<p>Check the client’s file — twice</p>", "Check the client's file - twice")
    ).toBe(true);
  });

  it("matches a body that drops the title's role prefix", () => {
    expect(richTextRestatesStepText("<p>File it</p>", "Owner: File it")).toBe(true);
  });

  it("keeps a body that adds a role the title lacks", () => {
    expect(richTextRestatesStepText("<p>Manager: File it</p>", "File it")).toBe(false);
  });

  it("does not truncate a real sentence at its colon", () => {
    expect(
      richTextRestatesStepText(
        "<p>only after the client replies</p>",
        "Send the reminder, but note this important caveat carefully: only after the client replies"
      )
    ).toBe(false);
  });

  it("keeps a body that adds detail", () => {
    expect(
      richTextRestatesStepText("<p>Send the invoice</p><p>Use the Q3 template.</p>", "Send the invoice")
    ).toBe(false);
  });

  it("keeps a body carrying a link, image, or table even when the text matches", () => {
    expect(
      richTextRestatesStepText('<p><a href="https://x.test">Send the invoice</a></p>', "Send the invoice")
    ).toBe(false);
    expect(
      richTextRestatesStepText('<p>Send the invoice</p><img src="/a.png" alt="" />', "Send the invoice")
    ).toBe(false);
  });

  it("decodes entities before comparing", () => {
    expect(richTextRestatesStepText("<p>Bill &amp; ship</p>", "Bill & ship")).toBe(true);
  });

  it("is false for a missing body", () => {
    expect(richTextRestatesStepText(undefined, "Send the invoice")).toBe(false);
    expect(richTextRestatesStepText("   ", "Send the invoice")).toBe(false);
  });
});

describe("renderableStepRichText", () => {
  it("returns null for a redundant body and the html otherwise", () => {
    expect(renderableStepRichText({ text: "Ship it", richText: "<p>Ship it</p>" })).toBeNull();
    expect(renderableStepRichText({ text: "Ship it", richText: "<p>Ship it fast</p>" })).toBe(
      "<p>Ship it fast</p>"
    );
    expect(renderableStepRichText({ text: "Ship it" })).toBeNull();
  });
});

describe("stripRedundantRichText", () => {
  it("drops only the redundant bodies and leaves other fields untouched", () => {
    const steps = [
      { order: 1, text: "Ship it", richText: "<p>Ship it</p>", sla: "Today" },
      { order: 2, text: "Invoice", richText: "<p>Invoice within 24h</p>" },
    ];

    expect(stripRedundantRichText(steps)).toEqual([
      { order: 1, text: "Ship it", sla: "Today" },
      { order: 2, text: "Invoice", richText: "<p>Invoice within 24h</p>" },
    ]);
  });
});
