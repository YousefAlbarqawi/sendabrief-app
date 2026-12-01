import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import PptxParser from "node-pptx-parser";
import JSZip from "jszip";
import {
  createImageBudget,
  uploadExtractedImage,
  type ImageTruncation,
} from "@/lib/document-parsers/upload-media";

export interface PptxParseResult {
  /** Structured markdown-ish text: "=== Slide N ===" blocks, "## " slide
   *  titles, "- " bullet lines, and "[text](url)" markdown for external
   *  hyperlinks found on that slide. Contains no image references -
   *  extracted images are returned separately via `extractedImageUrls` as
   *  unattached media, never placed inline or mapped to a specific step. */
  structuredText: string;
  /** All images successfully extracted and uploaded, in slide order. Empty
   *  when the caller passes `extractImages: false`. */
  extractedImageUrls: string[];
  /** Which limit stopped extraction early, or null if every image in the
   *  deck was taken. Same caps as the PDF and DOCX parsers, from
   *  upload-media. */
  imagesTruncated: ImageTruncation | null;
}

const EXT_CONTENT_TYPE: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
};

/** Resolves a PPTX relationship target (e.g. "../media/image1.png",
 *  relative to the dir the .rels file lives alongside) into a path inside
 *  the archive (e.g. "ppt/media/image1.png"). */
function resolveRelTarget(fromDir: string, target: string): string {
  const parts = fromDir.split("/").filter(Boolean);
  for (const part of target.split("/").filter(Boolean)) {
    if (part === "..") parts.pop();
    else if (part !== ".") parts.push(part);
  }
  return parts.join("/");
}

/**
 * Extracts every embedded picture from each slide, keyed by that slide's
 * archive path (e.g. "ppt/slides/slide3.xml") so it can be matched back up
 * against node-pptx-parser's per-slide text output below. Raster formats
 * only (png/jpg/gif/webp) - vector formats PowerPoint sometimes embeds
 * (emf/wmf) have no browser-renderable equivalent, so they're skipped
 * rather than uploaded as an unusable file.
 */
async function extractSlideImages(
  buffer: Buffer,
  userId: string
): Promise<{ bySlide: Map<string, string[]>; truncated: ImageTruncation | null }> {
  const zip = await JSZip.loadAsync(buffer);
  const bySlide = new Map<string, string[]>();
  const budget = createImageBudget();

  const slidePaths = Object.keys(zip.files).filter((p) =>
    /^ppt\/slides\/slide\d+\.xml$/.test(p)
  );

  for (const slidePath of slidePaths) {
    if (budget.isExhausted()) break;

    const slideXml = await zip.file(slidePath)?.async("string");
    if (!slideXml) continue;

    const relsPath = slidePath.replace("ppt/slides/", "ppt/slides/_rels/") + ".rels";
    const relsXml = await zip.file(relsPath)?.async("string");

    const relTargetById = new Map<string, string>();
    if (relsXml) {
      const relRe = /<Relationship\b[^>]*\bId="(rId\d+)"[^>]*\bTarget="([^"]+)"[^>]*\/>/g;
      let relMatch: RegExpExecArray | null;
      while ((relMatch = relRe.exec(relsXml)) !== null) {
        relTargetById.set(relMatch[1], relMatch[2]);
      }
    }
    if (relTargetById.size === 0) continue;

    // Picture references appear in the slide's own document order.
    const embedIds: string[] = [];
    const embedRe = /r:embed="(rId\d+)"/g;
    let embedMatch: RegExpExecArray | null;
    while ((embedMatch = embedRe.exec(slideXml)) !== null) {
      embedIds.push(embedMatch[1]);
    }
    if (embedIds.length === 0) continue;

    const urls: string[] = [];
    for (const rId of embedIds) {
      // One slide can carry many pictures, so the cap is enforced per image
      // as well as per slide.
      if (budget.isExhausted()) break;

      const target = relTargetById.get(rId);
      if (!target) continue;

      const ext = target.split(".").pop()?.toLowerCase() ?? "";
      const contentType = EXT_CONTENT_TYPE[ext];
      if (!contentType) continue;

      const mediaPath = resolveRelTarget("ppt/slides", target);
      const mediaEntry = zip.file(mediaPath);
      if (!mediaEntry) continue;

      const data = await mediaEntry.async("nodebuffer");
      // Charged before uploading: the archive entry is already the final
      // image, so its length is the real cost.
      if (!budget.tryTake(data.length)) break;

      const url = await uploadExtractedImage(data, contentType, userId);
      if (url) urls.push(url);
    }

    if (urls.length > 0) bySlide.set(slidePath, urls);
  }

  return { bySlide, truncated: budget.truncated };
}

/** Decodes the small set of XML entities OOXML uses in run text and
 *  relationship targets - good enough for slide XML, not a general
 *  XML-unescaper. */
function decodeXmlEntities(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

/**
 * Extracts external (http/https) hyperlinks from each slide, keyed by that
 * slide's archive path, as {text, url} pairs in document order. A run's
 * hyperlink is stored as "<a:hlinkClick r:id="rIdN"/>" inside that run's
 * properties, resolved via the same per-slide .rels file extractSlideImages
 * uses - for a hyperlink relationship the Target IS the external URL
 * directly, so no resolveRelTarget zip-path resolution is needed here.
 */
async function extractSlideLinks(buffer: Buffer): Promise<Map<string, Array<{ text: string; url: string }>>> {
  const zip = await JSZip.loadAsync(buffer);
  const bySlide = new Map<string, Array<{ text: string; url: string }>>();

  const slidePaths = Object.keys(zip.files).filter((p) =>
    /^ppt\/slides\/slide\d+\.xml$/.test(p)
  );

  for (const slidePath of slidePaths) {
    const slideXml = await zip.file(slidePath)?.async("string");
    if (!slideXml) continue;

    const relsPath = slidePath.replace("ppt/slides/", "ppt/slides/_rels/") + ".rels";
    const relsXml = await zip.file(relsPath)?.async("string");
    if (!relsXml) continue;

    const urlById = new Map<string, string>();
    const relRe = /<Relationship\b[^>]*\bId="(rId\d+)"[^>]*\bTarget="([^"]+)"[^>]*\/>/g;
    let relMatch: RegExpExecArray | null;
    while ((relMatch = relRe.exec(relsXml)) !== null) {
      const target = decodeXmlEntities(relMatch[2]);
      if (/^https?:\/\//i.test(target)) urlById.set(relMatch[1], target);
    }
    if (urlById.size === 0) continue;

    const links: Array<{ text: string; url: string }> = [];
    const runRe = /<a:r>[\s\S]*?<\/a:r>/g;
    let runMatch: RegExpExecArray | null;
    while ((runMatch = runRe.exec(slideXml)) !== null) {
      const run = runMatch[0];
      const rIdMatch = /<a:hlinkClick\b[^>]*\br:id="(rId\d+)"/.exec(run);
      if (!rIdMatch) continue;
      const url = urlById.get(rIdMatch[1]);
      if (!url) continue;

      const textMatch = /<a:t>([^<]*)<\/a:t>/.exec(run);
      const text = textMatch ? decodeXmlEntities(textMatch[1]).trim() : "";
      if (text) links.push({ text, url });
    }

    if (links.length > 0) bySlide.set(slidePath, links);
  }

  return bySlide;
}

/** Wraps the first occurrence of each link's display text in a slide's
 *  bullet lines with "[text](url)" markdown. Best-effort exact-substring
 *  match - node-pptx-parser's plain-text output isn't guaranteed to line up
 *  character-for-character with the raw run text a link was extracted
 *  from, but for the common case (a URL or label appearing once, verbatim)
 *  this finds it. A link whose text can't be matched in any line is simply
 *  dropped rather than guessed at. */
function applyLinksToLines(lines: string[], links: Array<{ text: string; url: string }>): string[] {
  let result = lines;
  for (const { text, url } of links) {
    let applied = false;
    result = result.map((line) => {
      if (applied || !line.includes(text)) return line;
      applied = true;
      return line.replace(text, `[${text}](${url})`);
    });
  }
  return result;
}

/**
 * PPTX structure extraction via node-pptx-parser (slide title + bullet
 * text), plus our own jszip pass to pull embedded pictures per slide (see
 * extractSlideImages) when `extractImages` is true. Images are returned as
 * a flat list, never inlined into the structured text.
 *
 * node-pptx-parser requires a filesystem path (it reads the pptx as a zip
 * from disk), so the caller's buffer is written to a scratch temp file for
 * the duration of parsing, then removed.
 */
export async function parsePptxToStructuredText(
  buffer: Buffer,
  userId: string,
  extractImages: boolean
): Promise<PptxParseResult> {
  const tmpPath = path.join(os.tmpdir(), `sop-upload-${crypto.randomUUID()}.pptx`);
  await fs.writeFile(tmpPath, buffer);

  try {
    const [slides, imagesBySlide, linksBySlide] = await Promise.all([
      new PptxParser(tmpPath).extractText(),
      extractImages
        ? extractSlideImages(buffer, userId)
        : Promise.resolve({ bySlide: new Map<string, string[]>(), truncated: null }),
      extractSlideLinks(buffer),
    ]);

    const extractedImageUrls: string[] = [];
    const blocks = slides
      .map((slide, i) => {
        const rawLines = (slide.text ?? []).map((t) => t.trim()).filter(Boolean);
        const lines = applyLinksToLines(rawLines, linksBySlide.get(slide.path) ?? []);
        const imageUrls = imagesBySlide.bySlide.get(slide.path) ?? [];
        extractedImageUrls.push(...imageUrls);
        if (lines.length === 0) return null;

        // First line of a slide is very commonly its title in PPTX layouts;
        // mark it as a heading so downstream extraction treats it as a
        // section boundary, matching Whale's "headings -> sections" mapping.
        const [first, ...rest] = lines;
        const bodyLines = first ? [`## ${first}`, ...rest.map((l) => `- ${l}`)] : [];
        return `=== Slide ${i + 1} ===\n${bodyLines.join("\n")}`;
      })
      .filter((b): b is string => Boolean(b));

    return {
      structuredText: blocks.join("\n\n"),
      extractedImageUrls,
      imagesTruncated: imagesBySlide.truncated,
    };
  } finally {
    await fs.unlink(tmpPath).catch(() => undefined);
  }
}
