/**
 * Fetches a remote image (screenshots, extracted-document images, rich-text
 * images) into a buffer + pixel dimensions, shared by the PDF and Word
 * export templates so each image is fetched once and both renderers get a
 * consistent size.
 *
 * Scoped to png/jpg - the two formats both @react-pdf/renderer's Image and
 * docx's ImageRun actually accept. Anything else (webp, svg, gif) is skipped
 * rather than failing the whole export; a missing screenshot in a PDF is a
 * far smaller problem than a 500 on the whole document.
 */

import imageSize from "image-size";

export interface ExportImageAsset {
  buffer: Buffer;
  width: number;
  height: number;
  format: "png" | "jpg";
}

const MAX_BYTES = 8 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 8000;

function toSupportedFormat(type: string | undefined): "png" | "jpg" | null {
  if (type === "png") return "png";
  if (type === "jpg" || type === "jpeg") return "jpg";
  return null;
}

async function fetchOne(url: string): Promise<ExportImageAsset | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (!res.ok) return null;

    const arrayBuffer = await res.arrayBuffer();
    if (arrayBuffer.byteLength > MAX_BYTES) return null;

    const buffer = Buffer.from(arrayBuffer);
    const dimensions = imageSize(buffer);
    const format = toSupportedFormat(dimensions.type);
    if (!format || !dimensions.width || !dimensions.height) return null;

    return { buffer, width: dimensions.width, height: dimensions.height, format };
  } catch {
    return null;
  }
}

/** Fetches every URL in parallel; failures resolve to a missing map entry rather than throwing. */
export async function fetchExportImages(urls: readonly string[]): Promise<Map<string, ExportImageAsset>> {
  const unique = Array.from(new Set(urls));
  const results = await Promise.all(unique.map((url) => fetchOne(url)));
  const map = new Map<string, ExportImageAsset>();
  results.forEach((asset, i) => {
    if (asset) map.set(unique[i], asset);
  });
  return map;
}
