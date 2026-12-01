/**
 * URL handling for rich-text links to external destinations.
 *
 * Kept separate from the editor component so the same normalization runs in
 * both places a link can be created (toolbar insert and edit-an-existing-link)
 * and can be unit tested without a DOM. Only ever handles *external* links:
 * links to another SOP inside the app are a different marker entirely and
 * never pass through here.
 */

/** Schemes a typed link is allowed to use. Everything else is rejected. */
const SAFE_SCHEMES = ["http:", "https:", "mailto:", "tel:"];

const SCHEME_PREFIX = /^[a-z][a-z0-9+.-]*:/i;

export interface NormalizedLink {
  /** Href safe to write into the document. */
  href: string;
  /** Short human label, e.g. "stripe.com/docs". Used as fallback link text. */
  label: string;
}

/**
 * Turn whatever the user typed into a safe href, or null if it can't be one.
 *
 * A bare "stripe.com" gets https:// added (the overwhelmingly common case, and
 * without it the browser resolves it as a relative path inside the app). An
 * address that looks like an email gets mailto:. Anything with an unsafe
 * scheme (javascript:, data:, vbscript:) is rejected outright rather than
 * silently sanitized later, so the editor can tell the user why.
 */
export function normalizeLinkUrl(raw: string): NormalizedLink | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let candidate = trimmed;
  if (!SCHEME_PREFIX.test(candidate)) {
    candidate = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(candidate)
      ? `mailto:${candidate}`
      : `https://${candidate}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }

  if (!SAFE_SCHEMES.includes(parsed.protocol.toLowerCase())) return null;

  return { href: parsed.href, label: linkLabel(parsed) };
}

function linkLabel(parsed: URL): string {
  if (parsed.protocol === "mailto:" || parsed.protocol === "tel:") {
    return decodeURIComponent(parsed.pathname);
  }
  const host = parsed.host.replace(/^www\./, "");
  const path = parsed.pathname === "/" ? "" : parsed.pathname.replace(/\/$/, "");
  return `${host}${path}${parsed.search}`;
}

/** Compact form of an href for display inside the link popover. */
export function shortenForDisplay(href: string, maxLength = 44): string {
  let text = href;
  try {
    text = linkLabel(new URL(href));
  } catch {
    // Not parseable (e.g. a legacy value already in the document) - show raw.
  }
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text;
}
