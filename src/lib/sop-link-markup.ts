/**
 * The marker that makes a link inside a step point at another SOP instead of
 * at the web, plus the helpers for writing one.
 *
 * Split out from sop-links.ts on purpose: this half is imported by the editor
 * and the sanitizer, which run in the browser, while the other half pulls in
 * an HTML parser that only server/render code needs. Keeping them together
 * would ship the parser to every page with an editor on it.
 *
 * A `data-` attribute is the discriminator rather than a class: CSS-module
 * class names are hashed per build, while the HTML sitting in the database
 * outlives builds.
 */

/** Attribute that marks an anchor as a link to another SOP. */
export const SOP_LINK_ATTR = "data-sop-link";

/** Attribute a blocked or deleted link is rewritten to, so CSS can mute it. */
export const SOP_LINK_BLOCKED_ATTR = "data-sop-link-blocked";

/**
 * Carries the target's id on a blocked link when the reader is a signed-in
 * member, so the dashboard can offer "Request access". Never written for
 * public readers: on a share link or a client portal there is nobody to ask
 * and no account to ask with.
 */
export const SOP_LINK_REQUEST_ATTR = "data-sop-request";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isSopId(value: string | null | undefined): value is string {
  return !!value && UUID_RE.test(value);
}

/**
 * Href written into the markup at authoring time. Every render path rewrites
 * it for the reader (see sop-link-resolution.ts); it only matters for
 * consumers that never run the resolver, such as raw HTML read out of the
 * database.
 */
export function sopLinkFallbackHref(sopId: string): string {
  return `/dashboard/sops/${sopId}`;
}

/**
 * Should the sanitizer overwrite this SOP link's href with the fallback?
 *
 * Only for hrefs that are not in-app paths. Where a SOP link points is decided
 * per reader by the resolver (`/share/<token>` on a share page, `?sop=<id>` in
 * a client portal), and the sanitizer runs after that on every render, so
 * replacing every href here sent share-link readers to the dashboard instead
 * of the shared copy. An absolute href on a SOP link can only come from
 * hand-edited markup passing an outside destination off as an internal one,
 * and that is what still gets replaced.
 */
export function shouldReplaceSopLinkHref(href: string | null | undefined): boolean {
  if (!href) return true;
  // "//host" is protocol-relative: it starts with a slash but leaves the
  // site entirely, so it is an outside destination like any absolute URL.
  if (href.startsWith("//")) return true;
  return !href.startsWith("/") && !href.startsWith("?");
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** The anchor the editor inserts when a SOP is picked. */
export function buildSopLinkHtml(sopId: string, title: string): string {
  const text = escapeHtml(title.trim() || "Untitled SOP");
  return `<a ${SOP_LINK_ATTR}="${sopId}" href="${sopLinkFallbackHref(sopId)}">${text}</a>`;
}
