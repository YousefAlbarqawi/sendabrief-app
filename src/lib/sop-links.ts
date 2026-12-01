/**
 * SOP-to-SOP links ("branching"): a step can point at another SOP instead of
 * repeating its steps.
 *
 * The marker is a `data-sop-link="<sop uuid>"` attribute on an ordinary
 * anchor. That attribute, not a class, is what separates an in-app SOP link
 * from a plain link to another website:
 *   - CSS-module class names are hashed per build, while the HTML in the
 *     database outlives builds, so a class is not a safe discriminator.
 *   - The sanitizer, the renderers, and the exporters all need the same
 *     answer to "is this a SOP link?" without agreeing on styling.
 *
 * The anchor's own href is only ever a fallback for consumers that never run
 * the resolver (raw HTML copied out of the database). Every render path
 * rewrites it: where a link resolves to depends entirely on who is reading -
 * a workspace member, someone on a share link, an embed, or a client portal.
 */

import { parse, type HTMLElement } from "node-html-parser";

import {
  SOP_LINK_ATTR,
  SOP_LINK_BLOCKED_ATTR,
  SOP_LINK_REQUEST_ATTR,
  escapeHtml,
  isSopId,
} from "@/lib/sop-link-markup";

export {
  SOP_LINK_ATTR,
  SOP_LINK_BLOCKED_ATTR,
  SOP_LINK_REQUEST_ATTR,
  buildSopLinkHtml,
  isSopId,
  sopLinkFallbackHref,
} from "@/lib/sop-link-markup";

// ── Extraction ────────────────────────────────────────────────────────────────

/**
 * Every SOP id linked from a blob of rich-text HTML. Parsed rather than
 * regexed: this feeds a database write, and an attribute inside a quoted
 * string or a stray `>` in text content is exactly the kind of thing a
 * regex gets wrong.
 */
export function extractSopLinkIds(html: string | null | undefined): string[] {
  if (!html) return [];
  const root = parse(html);
  const ids = new Set<string>();
  for (const anchor of root.querySelectorAll(`a[${SOP_LINK_ATTR}]`)) {
    const id = anchor.getAttribute(SOP_LINK_ATTR);
    if (isSopId(id)) ids.add(id.toLowerCase());
  }
  return Array.from(ids);
}

/** Same, across every field of a SOP that can hold rich text. */
export function extractSopLinkIdsFromContent(content: {
  steps?: Array<{ richText?: string | null }> | null;
  notes?: string | null;
}): string[] {
  const ids = new Set<string>();
  for (const step of content.steps ?? []) {
    for (const id of extractSopLinkIds(step.richText)) ids.add(id);
  }
  for (const id of extractSopLinkIds(content.notes)) ids.add(id);
  return Array.from(ids);
}

// ── Resolution ────────────────────────────────────────────────────────────────

export type SopLinkMode = "link" | "blocked" | "missing";

export interface ResolvedSopLink {
  mode: SopLinkMode;
  /** Where the link should point for this reader. Only set when mode is "link". */
  url?: string;
  /** Current title of the target, when the reader is allowed to know it. */
  title?: string;
  /** Whether following the link leaves the current page/frame. */
  external?: boolean;
  /**
   * Blocked links only: the reader can ask an owner/manager for access to
   * this SOP. Set for signed-in members, never for public readers.
   */
  requestable?: boolean;
}

export type SopLinkResolutions = Record<string, ResolvedSopLink>;

/**
 * Rewrites every SOP-link anchor in already-sanitized HTML for one reader.
 *
 * Runs after sanitizeStepHtml, never before: the output deliberately contains
 * markup the sanitizer's allowlist would strip context from, and re-running
 * the sanitizer over it would be pointless work on trusted, escaped output.
 *
 * A target the reader cannot open degrades to plain muted text rather than a
 * dead link. The link text itself is kept: it was written by the SOP's own
 * author inside the SOP's own body, so hiding it would corrupt the sentence
 * it sits in without protecting anything the reader is not already reading.
 */
export function applySopLinkResolution(
  html: string,
  resolutions: SopLinkResolutions | null | undefined
): string {
  if (!html || !html.includes(SOP_LINK_ATTR)) return html;
  const root = parse(html);
  const anchors = root.querySelectorAll(`a[${SOP_LINK_ATTR}]`);
  if (anchors.length === 0) return html;

  for (const anchor of anchors) {
    const rawId = anchor.getAttribute(SOP_LINK_ATTR);
    const id = isSopId(rawId) ? rawId.toLowerCase() : null;
    const resolved: ResolvedSopLink = (id && resolutions?.[id]) || { mode: "missing" };
    rewriteAnchor(anchor, id, resolved);
  }

  return root.toString();
}

function rewriteAnchor(anchor: HTMLElement, id: string | null, resolved: ResolvedSopLink): void {
  const authoredText = anchor.innerHTML;
  const label = resolved.title ? escapeHtml(resolved.title) : authoredText;

  if (resolved.mode === "link" && resolved.url) {
    anchor.setAttribute("href", resolved.url);
    anchor.setAttribute(SOP_LINK_ATTR, id ?? "");
    if (resolved.external) {
      anchor.setAttribute("target", "_blank");
      anchor.setAttribute("rel", "noopener noreferrer");
    } else {
      anchor.removeAttribute("target");
      anchor.removeAttribute("rel");
    }
    anchor.set_content(label);
    return;
  }

  const reason =
    resolved.mode === "missing"
      ? "This SOP has been deleted"
      : resolved.requestable
      ? "You do not have access to this SOP. Click to request it."
      : "You do not have access to this SOP";
  const requestAttr =
    resolved.requestable && id ? ` ${SOP_LINK_REQUEST_ATTR}="${id}"` : "";
  const span = parse(
    `<span ${SOP_LINK_BLOCKED_ATTR}="${resolved.mode}"${requestAttr} title="${escapeHtml(reason)}">${label}</span>`
  );
  anchor.replaceWith(span);
}
