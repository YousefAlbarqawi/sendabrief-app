import { describe, expect, it } from "vitest";
import { createImageBudget, MAX_EXTRACTED_IMAGES, MAX_EXTRACTED_IMAGE_BYTES } from "@/lib/document-parsers/upload-media";

describe("createImageBudget", () => {
  it("stops at the count cap", () => {
    const b = createImageBudget();
    for (let i = 0; i < MAX_EXTRACTED_IMAGES; i++) expect(b.tryTake(1024)).toBe(true);
    expect(b.tryTake(1024)).toBe(false);
    expect(b.truncated).toBe("count");
    expect(b.isExhausted()).toBe(true);
  });

  it("stops at the byte cap before the count cap", () => {
    const b = createImageBudget();
    const big = 20 * 1024 * 1024;
    expect(b.tryTake(big)).toBe(true);
    expect(b.tryTake(big)).toBe(true);
    expect(b.tryTake(big)).toBe(false); // 60MB > 50MB
    expect(b.truncated).toBe("bytes");
  });

  it("never reports truncation when everything fits", () => {
    const b = createImageBudget();
    for (let i = 0; i < 10; i++) expect(b.tryTake(1024)).toBe(true);
    expect(b.truncated).toBeNull();
    expect(b.isExhausted()).toBe(false);
  });

  it("keeps the first reason when both caps would bind", () => {
    const b = createImageBudget();
    for (let i = 0; i < MAX_EXTRACTED_IMAGES; i++) b.tryTake(1);
    b.tryTake(MAX_EXTRACTED_IMAGE_BYTES * 2);
    expect(b.truncated).toBe("count");
  });

  it("does not consume budget on a refusal", () => {
    const b = createImageBudget();
    expect(b.tryTake(MAX_EXTRACTED_IMAGE_BYTES + 1)).toBe(false);
    expect(b.truncated).toBe("bytes");
  });
});
