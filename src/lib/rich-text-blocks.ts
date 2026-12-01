/**
 * Parses step/notes rich-text HTML (the "core rich-text" tag set allowlisted
 * by sanitizeStepHtml: b/strong, i/em, u, h2/h3, ul/ol/li, br, p/div/span, a,
 * img, table, video/source) into a plain intermediate representation that
 * both the PDF (@react-pdf/renderer) and Word (docx) export templates render
 * from - so the two exporters don't each re-implement HTML walking.
 *
 * sanitizeStepHtml itself only runs client-side (DOMPurify needs a DOM), so
 * exports parse the raw richText field directly with node-html-parser
 * instead - safe here because the output only ever feeds structured PDF/docx
 * builder calls, never re-rendered as HTML.
 *
 * Tables render as a flat "cell — cell — cell" line per row rather than a
 * real grid: the editor supports colspan/rowspan, and reproducing merged
 * cells faithfully in both @react-pdf/renderer's flexbox views and docx's
 * grid model isn't worth it for what is, in practice, rarely more than a
 * couple of rows inside a procedure step.
 */

import { parse, type HTMLElement, type Node as HtmlNode } from "node-html-parser";

export interface RichRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  href?: string;
}

export type RichBlock =
  | { kind: "paragraph"; runs: RichRun[] }
  | { kind: "heading"; level: 2 | 3; runs: RichRun[] }
  | { kind: "listItem"; ordered: boolean; index: number; runs: RichRun[] }
  | { kind: "image"; src: string }
  | { kind: "table"; rows: RichRun[][][] };

interface InlineCtx {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  href?: string;
}

const ELEMENT_NODE = 1;
const TEXT_NODE = 3;

function collectInlineNode(
  node: HtmlNode,
  ctx: InlineCtx,
  runs: RichRun[],
  onImage?: (src: string) => void
): void {
  if (node.nodeType === TEXT_NODE) {
    const text = (node as unknown as { text: string }).text;
    if (text) runs.push({ text, ...ctx });
    return;
  }
  if (node.nodeType !== ELEMENT_NODE) return;

  const el = node as HTMLElement;
  const tag = el.tagName?.toLowerCase();

  if (tag === "img") {
    const src = el.getAttribute("src");
    if (src && onImage) onImage(src);
    return;
  }
  if (tag === "br") {
    runs.push({ text: "\n", ...ctx });
    return;
  }
  if (tag === "video" || tag === "source") {
    // Direct-file video isn't representable in a static PDF/Word doc -
    // note its presence as a link instead of silently dropping it.
    const src = el.getAttribute("src");
    if (src) runs.push({ text: `[Video: ${src}]`, ...ctx });
    return;
  }

  const childCtx: InlineCtx =
    tag === "b" || tag === "strong"
      ? { ...ctx, bold: true }
      : tag === "i" || tag === "em"
      ? { ...ctx, italic: true }
      : tag === "u"
      ? { ...ctx, underline: true }
      : tag === "a"
      ? { ...ctx, href: el.getAttribute("href") ?? ctx.href }
      : ctx;

  for (const child of el.childNodes) {
    collectInlineNode(child, childCtx, runs, onImage);
  }
}

function collectInline(
  el: HTMLElement,
  runs: RichRun[],
  onImage?: (src: string) => void
): void {
  for (const child of el.childNodes) {
    collectInlineNode(child, {}, runs, onImage);
  }
}

function parseTableRows(table: HTMLElement): RichRun[][][] {
  const rows: RichRun[][][] = [];
  const trNodes = table.querySelectorAll("tr");
  for (const tr of trNodes) {
    const cells: RichRun[][] = [];
    for (const cell of tr.childNodes) {
      if (cell.nodeType !== ELEMENT_NODE) continue;
      const cellTag = (cell as HTMLElement).tagName?.toLowerCase();
      if (cellTag !== "td" && cellTag !== "th") continue;
      const cellRuns: RichRun[] = [];
      collectInline(cell as HTMLElement, cellRuns);
      cells.push(cellRuns);
    }
    if (cells.length) rows.push(cells);
  }
  return rows;
}

/** Parses rich-text HTML into an ordered list of blocks for export rendering. */
export function parseRichTextBlocks(html: string): RichBlock[] {
  const root = parse(html);
  const blocks: RichBlock[] = [];
  let current: RichRun[] = [];

  const flush = (): void => {
    if (current.some((r) => r.text.trim())) {
      blocks.push({ kind: "paragraph", runs: current });
    }
    current = [];
  };
  const onImage = (src: string): void => {
    flush();
    blocks.push({ kind: "image", src });
  };

  for (const child of root.childNodes) {
    if (child.nodeType === TEXT_NODE) {
      const text = (child as unknown as { text: string }).text;
      if (text.trim()) current.push({ text });
      continue;
    }
    if (child.nodeType !== ELEMENT_NODE) continue;

    const el = child as HTMLElement;
    const tag = el.tagName?.toLowerCase();

    switch (tag) {
      case "p":
      case "div":
        flush();
        collectInline(el, current, onImage);
        flush();
        break;

      case "h2":
      case "h3": {
        flush();
        const runs: RichRun[] = [];
        collectInline(el, runs);
        if (runs.length) blocks.push({ kind: "heading", level: tag === "h2" ? 2 : 3, runs });
        break;
      }

      case "ul":
      case "ol": {
        flush();
        let index = 0;
        for (const li of el.childNodes) {
          if (li.nodeType !== ELEMENT_NODE) continue;
          if ((li as HTMLElement).tagName?.toLowerCase() !== "li") continue;
          index += 1;
          const runs: RichRun[] = [];
          collectInline(li as HTMLElement, runs);
          if (runs.length) blocks.push({ kind: "listItem", ordered: tag === "ol", index, runs });
        }
        break;
      }

      case "img": {
        flush();
        const src = el.getAttribute("src");
        if (src) blocks.push({ kind: "image", src });
        break;
      }

      case "table": {
        flush();
        const rows = parseTableRows(el);
        if (rows.length) blocks.push({ kind: "table", rows });
        break;
      }

      case "br":
        current.push({ text: "\n" });
        break;

      default:
        // A stray inline tag (b/strong/i/em/u/a/span) at the top level -
        // the sanitizer's schema allows it even without a wrapping <p>.
        collectInlineNode(el, {}, current, onImage);
    }
  }
  flush();
  return blocks;
}

/** All image URLs referenced anywhere in a parsed block list, for prefetching. */
export function collectBlockImageUrls(blocks: RichBlock[]): string[] {
  return blocks.filter((b): b is Extract<RichBlock, { kind: "image" }> => b.kind === "image").map((b) => b.src);
}
