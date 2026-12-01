import { describe, it, expect } from "vitest";
import { suggestEmailCorrection } from "./email-suggestion";

describe("suggestEmailCorrection", () => {
  it("corrects the common single-character typos", () => {
    expect(suggestEmailCorrection("a@gmial.com")).toBe("a@gmail.com");
    expect(suggestEmailCorrection("a@gmai.com")).toBe("a@gmail.com");
    expect(suggestEmailCorrection("a@hotmial.com")).toBe("a@hotmail.com");
    expect(suggestEmailCorrection("a@outlok.com")).toBe("a@outlook.com");
    expect(suggestEmailCorrection("a@yahooo.com")).toBe("a@yahoo.com");
    expect(suggestEmailCorrection("a@icloud.co")).toBe("a@icloud.com");
  });

  it("stays silent on addresses that are already correct", () => {
    expect(suggestEmailCorrection("a@gmail.com")).toBeNull();
    expect(suggestEmailCorrection("A@Gmail.com")).toBeNull();
    expect(suggestEmailCorrection("a@proton.me")).toBeNull();
  });

  it("leaves unrelated company domains alone", () => {
    // The failure mode that matters: "correcting" a real domain is worse than
    // missing a typo, so anything more than one edit away must be left alone.
    expect(suggestEmailCorrection("a@sendabrief.com")).toBeNull();
    expect(suggestEmailCorrection("a@acme.co.uk")).toBeNull();
    expect(suggestEmailCorrection("a@mail.com")).toBeNull();
  });

  it("returns null for incomplete input", () => {
    expect(suggestEmailCorrection("")).toBeNull();
    expect(suggestEmailCorrection("a")).toBeNull();
    expect(suggestEmailCorrection("a@")).toBeNull();
    expect(suggestEmailCorrection("@gmial.com")).toBeNull();
    expect(suggestEmailCorrection("a@gmial")).toBeNull();
  });

  it("preserves the local part and normalises case", () => {
    expect(suggestEmailCorrection("First.Last+tag@gmial.com")).toBe(
      "first.last+tag@gmail.com"
    );
  });
});
