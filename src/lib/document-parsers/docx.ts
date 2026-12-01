import mammoth from "mammoth";
import {
  createImageBudget,
  uploadExtractedImage,
  type ImageTruncation,
} from "@/lib/document-parsers/upload-media";

export interface DocxParseResult {
  /** Structured markdown-ish text: # / ## headings, "- " lists, tables as
   *  pipe-delimited rows, and "[text](url)" markdown for external
   *  hyperlinks, inline at the position they appear. Contains no image
   *  references - extracted images are returned separately via
   *  `extractedImageUrls` as unattached media, never placed inline or
   *  mapped to a specific step. */
  structuredText: string;
  /** All images successfully extracted and uploaded, in document order.
   *  Empty when the caller passes `extractImages: false`. */
  extractedImageUrls: string[];
  /** Which limit stopped extraction early, or null if every image in the
   *  document was taken. Same caps as the PDF and PPTX parsers, from
   *  upload-media. */
  imagesTruncated: ImageTruncation | null;
}

/**
 * Parses a DOCX buffer into structured text + (optionally) uploads any
 * embedded images to the sop-document-media bucket (scoped to userId's
 * folder), returning their long-lived signed URLs as a flat list.
 */
export async function parseDocxToStructuredText(
  buffer: Buffer,
  userId: string,
  extractImages: boolean
): Promise<DocxParseResult> {
  const extractedImageUrls: string[] = [];
  const budget = createImageBudget();

  // Even when not extracting, mammoth still needs an image handler (its
  // default behaviour otherwise base64-inlines images into the HTML) - just
  // drop the image without uploading it.
  const imageHandler = mammoth.images.imgElement(async (image) => {
    if (!extractImages || budget.isExhausted()) return { src: "" };
    try {
      const contentBuffer = await image.readAsBuffer();
      // Charged before uploading: unlike the PDF path there is no re-encode
      // step, so the buffer's own length is the real cost.
      if (!budget.tryTake(contentBuffer.length)) return { src: "" };
      const url = await uploadExtractedImage(contentBuffer, image.contentType, userId);
      if (url) extractedImageUrls.push(url);
      return { src: "" };
    } catch {
      return { src: "" };
    }
  });

  // .docx is a zip archive - a truncated upload, a half-synced cloud file
  // (OneDrive/Google Drive placeholder that hasn't finished downloading), or
  // a mislabelled file won't start with the zip signature. Catching this
  // before mammoth/jszip gives a clear message instead of a raw internal
  // jszip error like "Bug : uncompressed data size mismatch".
  if (buffer.length < 4 || buffer.readUInt32LE(0) !== 0x04034b50) {
    throw new Error(
      "This doesn't look like a valid .docx file - it may be corrupted, only partially downloaded (e.g. a cloud-synced file that hasn't fully downloaded), or a different format renamed to .docx. Try re-saving a fresh copy and uploading that."
    );
  }

  let html: string;
  try {
    ({ value: html } = await mammoth.convertToHtml({ buffer }, { convertImage: imageHandler }));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/uncompressed data size mismatch|corrupted zip|end of data reached/i.test(msg)) {
      throw new Error(
        "This .docx file appears to be incomplete or corrupted internally. This can happen with cloud-synced files that haven't fully downloaded, or files exported by some third-party tools. Try re-saving a fresh copy from Word and re-uploading."
      );
    }
    throw err;
  }

  const structuredText = htmlToStructuredText(html);

  return { structuredText, extractedImageUrls, imagesTruncated: budget.truncated };
}

/**
 * Lightweight, purpose-built HTML -> structured text converter for
 * mammoth's output shape (headings, paragraphs, lists, tables, our image
 * markers). Not a general HTML parser - mammoth's output is predictable
 * enough that a tag-stripping pass is sufficient and avoids pulling in a
 * full DOM library for server-side use.
 */
function htmlToStructuredText(html: string): string {
  let text = html;

  // Images resolve to an empty src (see imageHandler above) - strip the
  // resulting empty <img> tags outright rather than leaving any marker.
  text = text.replace(/<img[^>]*>/gi, "");

  // Hyperlinks -> "[text](url)" markdown, external links only (mammoth keeps
  // mailto:/internal-bookmark hrefs too, which aren't worth preserving as a
  // link - drop the wrapper and keep just the visible text for those).
  // Runs before headings/tables/paragraphs below since they each strip
  // remaining tags from their inner fragments - by then the <a> needs to
  // already be plain "[text](url)" text, not a tag.
  text = text.replace(
    /<a\b[^>]*\bhref="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi,
    (_m, href: string, inner: string) => {
      const url = href.trim();
      const label = stripInline(inner).trim();
      if (!label) return "";
      return /^https?:\/\//i.test(url) ? `[${label}](${url})` : label;
    }
  );

  // Headings -> markdown-style, preserving level.
  // (Using [\s\S] instead of the `s` (dotAll) regex flag - dotAll requires
  // a newer TS target than this project compiles with.)
  text = text.replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_m, level: string, inner: string) => {
    const hashes = "#".repeat(Number(level));
    return `\n${hashes} ${stripInline(inner)}\n`;
  });

  // Table rows -> pipe-delimited lines, kept together so Claude can
  // recognise + preserve them as tabular content.
  text = text.replace(/<table[^>]*>([\s\S]*?)<\/table>/gi, (_m, tableInner: string) => {
    const rows: string[] = [];
    const rowRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
    let rowMatch: RegExpExecArray | null;
    while ((rowMatch = rowRe.exec(tableInner)) !== null) {
      const cells: string[] = [];
      const cellRe = /<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi;
      let cellMatch: RegExpExecArray | null;
      while ((cellMatch = cellRe.exec(rowMatch[1])) !== null) {
        cells.push(stripInline(cellMatch[1]).trim());
      }
      rows.push(`| ${cells.join(" | ")} |`);
    }
    return `\n${rows.join("\n")}\n`;
  });

  // List items -> "- item" lines (ordered vs unordered both become "-";
  // numbering is re-derived by the AI step, not load-bearing here).
  text = text.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_m, inner: string) => `- ${stripInline(inner)}`);

  // Paragraphs -> plain lines.
  text = text.replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, (_m, inner: string) => `${stripInline(inner)}`);

  // Strip any remaining block wrappers (ul/ol/div) and normalise whitespace.
  text = text.replace(/<\/?(ul|ol|div)[^>]*>/gi, "\n");
  text = stripInline(text);
  text = text.replace(/\n{3,}/g, "\n\n").trim();

  return text;
}

function stripInline(fragment: string): string {
  return fragment
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ");
}
