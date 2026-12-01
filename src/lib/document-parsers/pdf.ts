import { PNG } from "pngjs";
import path from "path";
import {
  createImageBudget,
  createUploadSlots,
  uploadExtractedImage,
  type ImageBudget,
  type ImageTruncation,
  type UploadSlots,
} from "@/lib/document-parsers/upload-media";

// pdf.js falls back to Helvetica/Times/etc. metrics for PDFs that don't
// embed their own fonts, and warns on every such page ("Ensure that the
// standardFontDataUrl API parameter is provided") unless told where its
// bundled AFM data lives. Point it at the copy pdfjs-dist ships. The Node
// build's font loader passes this straight to `fs.readFile`, which wants a
// plain filesystem path here, not a "file://" URL string.
const STANDARD_FONT_DATA_URL = path.join(process.cwd(), "node_modules/pdfjs-dist/standard_fonts") + "/";

export interface PdfParseResult {
  /** Markdown-ish text with "=== Page N ===" markers and "## " heading
   *  heuristics. Contains no image references - extracted images are
   *  returned separately via `extractedImageUrls` as unattached media,
   *  never placed inline or mapped to a specific step. */
  structuredText: string;
  /** All images successfully extracted and uploaded, in page order. Empty
   *  when the caller passes `extractImages: false`. */
  extractedImageUrls: string[];
  /** Which limit stopped extraction early, or null if every image in the
   *  document was taken. Lets the caller tell the user why images are
   *  missing rather than leaving them to notice on their own. */
  imagesTruncated: ImageTruncation | null;
}

/** Minimal shape of the decoded image data pdf.js stores in `page.objs`
 *  once an image XObject has been processed - see pdf.mjs's `putBinaryImage`,
 *  which switches on the same `kind`/`data`/`width`/`height` fields to paint
 *  onto a canvas. We read the same raw buffer instead of painting it. */
interface DecodedPdfImage {
  data: Uint8ClampedArray | Uint8Array;
  width: number;
  height: number;
  kind: number;
}

// Mirrors pdfjs-dist's `ImageKind` enum (GRAYSCALE_1BPP / RGB_24BPP /
// RGBA_32BPP) - inlined so we don't depend on importing a value from a
// dynamically-imported module purely for two numeric constants.
const IMAGE_KIND_RGB_24BPP = 2;
const IMAGE_KIND_RGBA_32BPP = 3;

// Images smaller than this in either dimension are almost always bullets,
// icons, or decorative glyphs, not a diagram/screenshot worth attaching to
// a step - skip them rather than cluttering steps with noise.
const MIN_IMAGE_DIMENSION = 60;

function isDecodedPdfImage(img: unknown): img is DecodedPdfImage {
  if (!img || typeof img !== "object") return false;
  const candidate = img as Partial<DecodedPdfImage>;
  return (
    !!candidate.data &&
    typeof candidate.width === "number" &&
    typeof candidate.height === "number" &&
    typeof candidate.kind === "number"
  );
}

/** Encodes pdf.js's decoded RGB/RGBA pixel buffer into a PNG file buffer.
 *  GRAYSCALE_1BPP (packed 1-bit line art, e.g. fax-style scans) is skipped
 *  rather than hand-rolling a bit-unpacker - real-world screenshots and
 *  diagrams always decode to RGB or RGBA. */
function encodeToPng(img: DecodedPdfImage): Buffer | null {
  const { width, height, kind, data } = img;
  const png = new PNG({ width, height });

  if (kind === IMAGE_KIND_RGBA_32BPP) {
    if (data.length < width * height * 4) return null;
    png.data.set(data.subarray(0, width * height * 4));
  } else if (kind === IMAGE_KIND_RGB_24BPP) {
    if (data.length < width * height * 3) return null;
    for (let i = 0, j = 0; i < width * height; i++, j += 3) {
      png.data[i * 4] = data[j];
      png.data[i * 4 + 1] = data[j + 1];
      png.data[i * 4 + 2] = data[j + 2];
      png.data[i * 4 + 3] = 255;
    }
  } else {
    return null;
  }

  return PNG.sync.write(png);
}

/** A PDF "Link" annotation with an external (http/https) URL action, in the
 *  page's default (unrotated) user-space coordinates - the same space
 *  pdf.js's text item transforms use, which is what makes position-based
 *  correlation below possible. */
interface PdfLinkAnnotation {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  url: string;
}

/** Reads every Link annotation on a page that points at an external URL.
 *  Internal links (page jumps, bookmarks) and any non-http(s) scheme are
 *  skipped - they're not something a reader could act on outside the PDF. */
async function getPageLinkAnnotations(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  page: any
): Promise<PdfLinkAnnotation[]> {
  const annotations = await page.getAnnotations();
  const links: PdfLinkAnnotation[] = [];

  for (const a of annotations) {
    if (a.subtype !== "Link") continue;
    const url: unknown = a.url;
    if (typeof url !== "string" || !/^https?:\/\//i.test(url)) continue;

    const rect: unknown = a.rect;
    if (!Array.isArray(rect) || rect.length !== 4 || rect.some((n) => typeof n !== "number")) continue;
    const [rx1, ry1, rx2, ry2] = rect as number[];
    links.push({
      x1: Math.min(rx1, rx2),
      y1: Math.min(ry1, ry2),
      x2: Math.max(rx1, rx2),
      y2: Math.max(ry1, ry2),
      url,
    });
  }

  return links;
}

/** Finds the link annotation (if any) whose rect a text item falls inside,
 *  by comparing the item's vertical center and horizontal span against each
 *  link's rect - a best-effort heuristic since pdf.js doesn't associate
 *  text items with annotations directly. Padding on the y-axis absorbs
 *  small baseline/rect mismatches that are common in real PDFs. */
function findLinkForItem(
  item: { x: number; y: number; width: number; height: number },
  links: PdfLinkAnnotation[]
): PdfLinkAnnotation | null {
  const itemX1 = item.x;
  const itemX2 = item.x + item.width;
  const itemYCenter = item.y + item.height / 2;
  const yPad = item.height * 0.6;

  for (const link of links) {
    if (itemYCenter < link.y1 - yPad || itemYCenter > link.y2 + yPad) continue;
    if (itemX2 < link.x1 || itemX1 > link.x2) continue;
    return link;
  }
  return null;
}

/** `page.objs.get` takes a callback and has no failure path: an image object
 *  that never resolves would hang the whole request until the function is
 *  killed, with no response ever written. Give up on one rather than lose the
 *  document - a skipped image costs the user an attachment, not the SOP. */
const OBJECT_RESOLVE_TIMEOUT_MS = 10_000;

/** How many images may be encoded and uploading at once. Each upload is two
 *  Supabase round trips, so this is the difference between a long illustrated
 *  PDF finishing inside the function's time limit and not finishing at all.
 *  It also bounds peak memory: at most this many encoded PNGs are alive. */
const IMAGE_UPLOAD_CONCURRENCY = 6;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function getPageObject(page: any, objId: string): Promise<unknown> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), OBJECT_RESOLVE_TIMEOUT_MS);
    page.objs.get(objId, (obj: unknown) => {
      clearTimeout(timer);
      resolve(obj);
    });
  });
}

/** Finds every embedded raster image on a page by walking its operator list
 *  for paintImageXObject calls and reading the resolved pixel data back out
 *  of `page.objs`. No canvas/DOM involved - this reads the same raw buffer
 *  pdf.js would otherwise paint, and re-encodes it ourselves.
 *
 *  Uploads are *started* here and appended to `out` as pending promises,
 *  rather than awaited: that lets one page's images upload while later pages
 *  are still being parsed, which is where nearly all the wall time went when
 *  this ran one image at a time.
 *
 *  The slot is acquired before `encodeToPng`, not before the upload, for two
 *  reasons. It caps how many encoded PNGs exist at once, and - less obvious -
 *  the decoded pixel data belongs to the page, which the caller cleans up as
 *  soon as this returns. Encoding has to happen while the page is still
 *  alive, so it cannot be deferred into the upload task. */
async function queuePageImageUploads(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  page: any,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  pdfjs: any,
  userId: string,
  slots: UploadSlots,
  budget: ImageBudget,
  out: Promise<string | null>[]
): Promise<void> {
  const opList = await page.getOperatorList();
  const seen = new Set<string>();

  for (let i = 0; i < opList.fnArray.length; i++) {
    // Checked inside the loop as well as by the caller: one page of a
    // generated report can carry hundreds of images on its own, and one
    // full-page scan can blow the byte budget by itself.
    if (budget.isExhausted()) return;

    const fn = opList.fnArray[i];
    if (fn !== pdfjs.OPS.paintImageXObject && fn !== pdfjs.OPS.paintImageXObjectRepeat) continue;

    const objId = opList.argsArray[i]?.[0];
    if (typeof objId !== "string" || seen.has(objId)) continue;
    seen.add(objId);

    const img: unknown = await getPageObject(page, objId);
    if (!isDecodedPdfImage(img)) continue;
    if (img.width < MIN_IMAGE_DIMENSION || img.height < MIN_IMAGE_DIMENSION) continue;

    await slots.acquire();
    const pngBuffer = encodeToPng(img);
    if (!pngBuffer) {
      slots.release();
      continue;
    }
    // Charged after encoding because that is the first point the real size
    // is known. A refusal here is terminal, so stop rather than skip on:
    // nothing later in the document is going to fit either.
    if (!budget.tryTake(pngBuffer.length)) {
      slots.release();
      return;
    }

    out.push(
      uploadExtractedImage(pngBuffer, "image/png", userId)
        // An upload that rejects outright is the same outcome as one that
        // fails softly and returns null: skip the image, keep the document.
        .catch(() => null)
        .finally(() => slots.release())
    );
  }
}

/**
 * PDF structure extraction using pdfjs-dist (legacy Node build).
 *
 * pdfjs-dist doesn't give us semantic headings directly - it gives raw text
 * items with font metrics. We approximate heading detection with a simple
 * heuristic (items noticeably larger than the page's typical font size,
 * short, standalone) and mark them with a "## " prefix so the structure is
 * visible to the downstream Claude extraction step, mirroring how DOCX
 * headings arrive as HTML <h1>/<h2> tags. This is a best-effort heuristic,
 * not true PDF structure parsing (PDFs have no required semantic tagging).
 *
 * Output is a single markdown-ish text block with "=== Page N ===" markers
 * per page, so the downstream extraction can populate `sourceDocRef.page`.
 * Embedded images are never inlined into this text or mapped to a specific
 * step/page line - they're returned separately as `extractedImageUrls` and
 * surface in the editor as unattached attachments the user places manually.
 *
 * External (http/https) hyperlinks ARE inlined, as "[text](url)" markdown
 * spans at the position the linked text appears - see getPageLinkAnnotations
 * and findLinkForItem. Claude is instructed to carry these verbatim into a
 * step's "details" (see DOCUMENT_EXTRACT_SYSTEM_PROMPT_BASE), which
 * detailsToRichText renders as a real <a> link.
 */
/**
 * Puts the browser globals pdf.js expects (`DOMMatrix`, `ImageData`,
 * `Path2D`, `navigator`) on `globalThis` before pdf.js itself is imported.
 *
 * pdf.js v6 has its own version of this, but it is unreliable in a deployed
 * Next.js function and its failure mode is a hard crash on import: pdf.mjs
 * evaluates `const SCALE_MATRIX = new DOMMatrix()` at module top level, so a
 * missing polyfill surfaces to the user as "DOMMatrix is not defined" on any
 * PDF upload.
 *
 * Its bootstrap loads `@napi-rs/canvas` through `createRequire(...)("...")`,
 * which is opaque to the build's static dependency tracing, and the package
 * is only an *optional* dependency of pdfjs-dist. Nothing guarantees its
 * native binary is traced into the deployed function even when it installed
 * fine at build time - and it was not: see the outputFileTracingIncludes
 * comment in next.config.mjs for how that was confirmed. Every runtime hit
 * the same crash regardless of Node version; the bootstrap swallows the
 * failed require with a `warn()` and carries on to the throwing line.
 *
 * A plain top-of-function `import` is a static specifier the tracer follows,
 * which is also why `@napi-rs/canvas` is a direct dependency here rather than
 * an inherited optional one. It must stay listed in
 * `serverComponentsExternalPackages` (next.config.mjs) - the package is a
 * native `.node` addon that cannot be bundled.
 *
 * Assigning globals is safe to repeat and safe against a runtime that has
 * these natively (a future Node, or an edge runtime): each is only set when
 * absent, matching what pdf.js's own bootstrap does.
 */
async function installPdfDomGlobals(): Promise<void> {
  const g = globalThis as Record<string, unknown>;
  if (g.DOMMatrix && g.ImageData && g.Path2D) return;

  const canvas = await import("@napi-rs/canvas");
  g.DOMMatrix ??= canvas.DOMMatrix;
  g.ImageData ??= canvas.ImageData;
  g.Path2D ??= canvas.Path2D;

  // pdf.js reads `navigator.language`; Node only grew a `navigator` global in
  // v21, and pdf.js's own fallback is behind the same broken bootstrap.
  const nav = g.navigator as { language?: string } | undefined;
  if (!nav?.language) {
    g.navigator = { language: "en-US", platform: "", userAgent: "" };
  }
}

export async function parsePdfToStructuredText(
  buffer: Buffer,
  userId: string,
  extractImages: boolean,
  /** The window of extracted-text lengths the caller can actually do
   *  something with. Text outside it means the document is getting rejected
   *  either way, so the image pass is skipped rather than paid for. Omit to
   *  always extract. */
  textBudget?: { min: number; max: number }
): Promise<PdfParseResult> {
  // MUST run before the pdfjs import below - see installPdfDomGlobals.
  await installPdfDomGlobals();

  // Legacy build works outside a DOM/worker environment (Node route handlers).
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");

  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    useWorkerFetch: false,
    disableFontFace: true,
    standardFontDataUrl: STANDARD_FONT_DATA_URL,
  });

  const doc = await loadingTask.promise;
  const pageBlocks: string[] = [];
  // Pending uploads, in page order, collected across every page and awaited
  // once at the end so they overlap each other and the remaining parsing.
  const pendingUploads: Promise<string | null>[] = [];
  const uploadSlots = createUploadSlots(IMAGE_UPLOAD_CONCURRENCY);

  type RawTextItem = {
    str?: unknown;
    height?: unknown;
    hasEOL?: unknown;
    width?: unknown;
    transform?: unknown;
  };
  type TextItem = { str: string; height: number; hasEOL?: boolean; x: number; y: number; width: number };

  try {
    for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
      const page = await doc.getPage(pageNum);
      const content = await page.getTextContent();
      const pageLinks = await getPageLinkAnnotations(page);

      const rawItems = content.items as unknown as RawTextItem[];
      const items: TextItem[] = rawItems
        .filter((i) => typeof i.str === "string")
        .map((i) => {
          const transform = Array.isArray(i.transform) ? (i.transform as number[]) : null;
          return {
            str: i.str as string,
            height: typeof i.height === "number" ? i.height : 0,
            hasEOL: Boolean(i.hasEOL),
            x: transform ? transform[4] : 0,
            y: transform ? transform[5] : 0,
            width: typeof i.width === "number" ? i.width : 0,
          };
        });

      const heights = items.map((i) => i.height).filter((h) => h > 0);
      const medianHeight = heights.length
        ? heights.slice().sort((a, b) => a - b)[Math.floor(heights.length / 2)]
        : 0;

      const lines: string[] = [];
      let currentLine = "";
      let currentLineIsHeading = false;
      // Tracks the link (if any) the previous item fell inside, so a link
      // spanning several adjacent text items (common - pdf.js splits runs
      // for kerning) becomes one "[text](url)" span, not one per item.
      let openLinkUrl: string | null = null;

      const closeLink = () => {
        if (openLinkUrl) {
          currentLine += "]";
          currentLine += `(${openLinkUrl})`;
          openLinkUrl = null;
        }
      };

      for (const item of items) {
        const text = item.str;
        const isLikelyHeading =
          medianHeight > 0 &&
          item.height > medianHeight * 1.25 &&
          text.trim().length > 0 &&
          text.trim().length < 90;

        const link = findLinkForItem(item, pageLinks);
        if (link?.url !== openLinkUrl) {
          closeLink();
          if (link) {
            currentLine += "[";
            openLinkUrl = link.url;
          }
        }

        currentLine += text;
        if (isLikelyHeading) currentLineIsHeading = true;

        if (item.hasEOL) {
          closeLink();
          const trimmed = currentLine.trim();
          if (trimmed) {
            lines.push(currentLineIsHeading ? `## ${trimmed}` : trimmed);
          }
          currentLine = "";
          currentLineIsHeading = false;
        }
      }
      closeLink();
      if (currentLine.trim()) {
        lines.push(currentLineIsHeading ? `## ${currentLine.trim()}` : currentLine.trim());
      }

      if (lines.length > 0) {
        pageBlocks.push(`=== Page ${pageNum} ===\n${lines.join("\n")}`);
      }

      page.cleanup();
    }

    const structuredText = pageBlocks.join("\n\n");

    // Second pass for images, deliberately after all the text.
    //
    // Text extraction is cheap and image extraction is not: on a 700-page
    // 24 MB PDF, measured, the text pass took 2.3s and the image pass took
    // 150s and pushed 1.2 GB into Storage. Ordering is the whole trick; a
    // single interleaved pass cannot make this decision because it does not
    // know the total until it has already done the work.
    //
    // Both ends of the budget matter, and the lower one is the more
    // expensive mistake. Too much text means the model will reject the
    // document for length. Too little means it gets rejected as unreadable,
    // and that is the scanned-document case: no text worth having, and every
    // page a full-size scan, so it is simultaneously the heaviest document
    // to extract and the one guaranteed to be thrown away. Those page-sized
    // scans are not useful attachments either, being the page itself rather
    // than a diagram.
    const textIsUsable =
      textBudget === undefined ||
      (structuredText.length >= textBudget.min && structuredText.length <= textBudget.max);

    const budget: ImageBudget = createImageBudget();

    if (extractImages && textIsUsable) {
      for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
        if (budget.isExhausted()) break;
        const page = await doc.getPage(pageNum);
        await queuePageImageUploads(page, pdfjs, userId, uploadSlots, budget, pendingUploads);
        page.cleanup();
      }
    }

    // The encoded PNGs are plain buffers by now, independent of the pages
    // above, so these can settle after the document is torn down.
    const extractedImageUrls = (await Promise.all(pendingUploads)).filter(
      (url): url is string => url !== null
    );

    return { structuredText, extractedImageUrls, imagesTruncated: budget.truncated };
  } finally {
    await doc.cleanup();
  }
}
