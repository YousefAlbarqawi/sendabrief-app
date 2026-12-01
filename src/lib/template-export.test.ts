import { describe, it, expect } from "vitest";
import { Packer } from "docx";
import JSZip from "jszip";
import { buildSopDocxDocument } from "@/lib/sop-docx-template";
import { TEMPLATES, getTemplate } from "@/lib/templates-data";
import { templateToExportRow, templateExportSections } from "@/lib/template-to-sop";

/**
 * Guards the two things a downloaded template promises the page: the review
 * cadence and the adaptations travel with the file, in both formats, and the
 * description is the document's description rather than a wall of caveats.
 *
 * Worth a test because these live in `extraSections`, which the exporters
 * treat as optional: dropping the argument from a route would silently produce
 * a file missing its cadence, and nothing else would fail.
 *
 * Only the Word path is asserted end to end. The PDF template is a .tsx module
 * and this project's tsconfig leaves JSX untransformed for Next, which Vite
 * cannot parse, so importing it here fails at load. Both formats read the same
 * `extraSections` array, which the assertions below cover.
 */

const SLUG = "employee-offboarding-access-removal";

/** A .docx is a zip, so the document body has to be unpacked before its text
 *  can be asserted on. */
async function docxBodyText(buffer: Buffer): Promise<string> {
  const zip = await JSZip.loadAsync(buffer);
  return zip.file("word/document.xml")!.async("string");
}

describe("template exports", () => {
  it("gives every template a description that is not its meta description", () => {
    for (const t of TEMPLATES) {
      expect(t.description.trim().length).toBeGreaterThan(0);
      expect(t.description).not.toBe(t.metaDescription);
    }
  });

  it("uses the description as the document description", () => {
    const t = getTemplate(SLUG)!;
    expect(templateToExportRow(t).notes).toBe(t.description);
  });

  it("does not repeat a step's title inside its own body", () => {
    const t = getTemplate(SLUG)!;
    for (const step of templateToExportRow(t).steps) {
      // The exporters print `text` as the title and `richText` beneath it, so a
      // body containing the title prints the step twice.
      expect(step.richText ?? "").not.toContain(step.text);
    }
  });

  it("names the role once in a step title", () => {
    const t = getTemplate(SLUG)!;
    const row = templateToExportRow(t);
    row.steps.forEach((step, i) => {
      expect(step.text).toBe(t.steps[i].text);
      expect(step.text.startsWith(`${t.steps[i].role}: `)).toBe(false);
    });
  });

  it("carries the review cadence and the adaptations", () => {
    const t = getTemplate(SLUG)!;
    const [review, adapt] = templateExportSections(t);

    expect(review.label).toBe("Review cadence");
    expect(review.lines[0]).toBe(t.reviewCadence);
    expect(adapt.lines).toEqual(
      expect.arrayContaining(t.adaptations.map((a) => `- ${a}`))
    );
  });

  it("renders both sections into the Word file", async () => {
    const t = getTemplate(SLUG)!;
    const buffer = await Packer.toBuffer(
      buildSopDocxDocument({
        sop: templateToExportRow(t),
        plan: "free",
        brandColor: null,
        brandName: null,
        images: new Map(),
        extraSections: templateExportSections(t),
      })
    );
    const text = await docxBodyText(buffer);

    expect(text).toContain("REVIEW CADENCE");
    expect(text).toContain("CHANGE THESE BEFORE YOU USE IT");
    expect(text).toContain(t.reviewCadence.slice(0, 40));
  });
});
