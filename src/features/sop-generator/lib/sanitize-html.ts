/**
 * Allowlist-based sanitizer for step/notes rich-text HTML.
 *
 * Scope matches the "core rich-text" feature set: bold/italic/underline,
 * headers, bulleted/numbered lists, callout boxes, links, images, simple
 * tables, and direct-file video embeds. Everything else (scripts, iframes,
 * event handlers, style attributes, forms, etc.) is stripped. Iframes are
 * deliberately excluded even for video — embedding arbitrary third-party
 * frames is a real clickjacking/XSS-adjacent surface, so video support is
 * scoped to direct <video src> file URLs only (see RichTextEditor).
 *
 * Used both when a step is about to be saved (defense in depth — the
 * editor only ever produces allowlisted markup, but paste/execCommand
 * can smuggle in arbitrary HTML) and whenever richText is rendered.
 */

import DOMPurify from "dompurify";
import {
  SOP_LINK_ATTR,
  SOP_LINK_BLOCKED_ATTR,
  SOP_LINK_REQUEST_ATTR,
  isSopId,
  shouldReplaceSopLinkHref,
  sopLinkFallbackHref,
} from "@/lib/sop-link-markup";

const ALLOWED_TAGS = [
  "b",
  "strong",
  "i",
  "em",
  "u",
  "h2",
  "h3",
  "ul",
  "ol",
  "li",
  "br",
  "p",
  "div",
  "span",
  "a",
  "img",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
  "video",
  "source",
];

const ALLOWED_ATTR = [
  "href",
  "target",
  "rel",
  "src",
  "alt",
  "class",
  "controls",
  "type",
  "colspan",
  "rowspan",
  // Marks an anchor as a link to another SOP rather than to the web. Listed
  // explicitly (ALLOW_DATA_ATTR stays off) so these are the only data-*
  // attributes that survive, and the id is re-validated below.
  SOP_LINK_ATTR,
  // Written by the link resolver in place of a link the reader cannot open.
  // Sanitizing runs after that rewrite on some surfaces, so the marker and
  // its explanatory tooltip have to survive it. Cosmetic either way: it
  // carries no href and no behaviour.
  SOP_LINK_BLOCKED_ATTR,
  SOP_LINK_REQUEST_ATTR,
  "title",
];

let purifier: typeof DOMPurify | null = null;

function getPurifier(): typeof DOMPurify | null {
  if (typeof window === "undefined") return null;
  if (!purifier) {
    purifier = DOMPurify;
    purifier.addHook("afterSanitizeAttributes", (node) => {
      if (node.tagName !== "A") return;

      const sopId = node.getAttribute(SOP_LINK_ATTR);
      if (sopId !== null) {
        // A SOP link stays in-app, so it never gets target/rel: that would
        // open a new tab for what is a normal in-product navigation. An id
        // that is not a real SOP id is demoted to an ordinary link rather
        // than trusted as a marker.
        if (isSopId(sopId)) {
          // This hook runs after the per-reader rewrite on every render, so
          // it must leave in-app hrefs alone (see shouldReplaceSopLinkHref).
          if (shouldReplaceSopLinkHref(node.getAttribute("href"))) {
            node.setAttribute("href", sopLinkFallbackHref(sopId.toLowerCase()));
          }
          node.removeAttribute("target");
          node.removeAttribute("rel");
          return;
        }
        node.removeAttribute(SOP_LINK_ATTR);
      }

      node.setAttribute("target", "_blank");
      node.setAttribute("rel", "noopener noreferrer nofollow");
    });
  }
  return purifier;
}

/** Sanitize rich-text HTML down to the allowlisted "core rich-text" tag set. */
export function sanitizeStepHtml(dirty: string): string {
  const dompurify = getPurifier();
  if (!dompurify) {
    // Server-side / no DOM available (e.g. SSR pass). Callers that need
    // sanitized output at render time only ever run client-side (the
    // draft editor and its consumers are all "use client"), so this
    // path just returns the input unsanitized-but-unused as a guard
    // against build-time crashes rather than a real sanitize step.
    return dirty;
  }
  return dompurify.sanitize(dirty, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
  });
}
