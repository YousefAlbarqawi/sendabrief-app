/**
 * The published Chrome Web Store listing for the Sendabrief extension.
 *
 * Single source for both halves of the extension's public identity:
 *  - the item ID, which is what `chrome.runtime.sendMessage` addresses when a
 *    page pings the extension (see useExtensionConnection.ts), and
 *  - the store URL every "get the extension" CTA points at.
 *
 * The ID is pinned by the `key` in extension/manifest.json, so it is the same
 * for an unpacked local build and the published item. That is why the store
 * URL is built from the ID rather than the listing slug: renaming the listing
 * cannot break the link.
 */

/** Chrome Web Store item ID. Stable across releases and unpacked reloads. */
export const CHROME_EXTENSION_ID = "dfebnekdaakmpigfbglmhdilbicjlkko";

/** Public listing. The slug is cosmetic; the ID is what resolves it. */
export const CHROME_STORE_URL = `https://chromewebstore.google.com/detail/sendabrief-sop-generator/${CHROME_EXTENSION_ID}`;

/** Published version. Only used in structured data, so it is cosmetic if it
 *  lags, but bump it with extension/manifest.json's "version". */
export const CHROME_EXTENSION_VERSION = "0.1.2";

/**
 * The extension ID the browser handshake should address.
 *
 * Prefers NEXT_PUBLIC_SENDABRIEF_EXTENSION_ID so a local unpacked build with a
 * different key can be pointed at, and falls back to the published ID so a
 * deployment that never set the env var still detects the store version
 * instead of silently reporting "unsupported browser" to everyone.
 */
export function getExtensionId(): string {
  return process.env.NEXT_PUBLIC_SENDABRIEF_EXTENSION_ID || CHROME_EXTENSION_ID;
}

/**
 * The only origin the published extension will talk to.
 *
 * extension/scripts/package.mjs strips every localhost entry out of
 * `externally_connectable` when it builds the store package, so the Web Store
 * build can be reached from production and nowhere else. The unpacked build in
 * extension/ keeps localhost — and, because both are signed by the same `key`,
 * they share an extension ID and Chrome will not run them side by side.
 */
export const STORE_CONNECTABLE_ORIGIN = "https://sendabrief.com";

/**
 * Explains an unreachable extension when the page itself is the reason.
 *
 * Returns null in the normal case (production, or a browser that can't run the
 * extension at all). Off production it is the single most likely cause of a
 * handshake that never completes no matter how many times the page reloads,
 * and without saying so the UI just repeats "install it" at someone who
 * already did.
 */
export function offOriginHint(): string | null {
  if (typeof window === "undefined") return null;
  if (window.location.origin === STORE_CONNECTABLE_ORIGIN) return null;
  return `The Chrome Web Store build only connects to ${STORE_CONNECTABLE_ORIGIN}. On ${window.location.origin} it cannot be reached at all — load the unpacked development build instead, and disable the store copy first, since both share one extension ID.`;
}

/**
 * Whether this browser can install the extension at all.
 *
 * Needed because a missing `chrome.runtime` has two very different causes, and
 * they need opposite messages: a non-Chromium browser can never connect, while
 * Chrome exposes `chrome.runtime` to a page only when a matching
 * `externally_connectable` extension was already installed *at page load*. So
 * a visitor who installs the extension and returns to the open tab has no
 * runtime object until they reload — the "I've installed it" case, where
 * telling them to switch browsers would be wrong.
 */
export function isChromiumBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  const brands = (
    navigator as Navigator & { userAgentData?: { brands?: Array<{ brand: string }> } }
  ).userAgentData?.brands;
  if (brands?.length) {
    return brands.some((b) => /Chrom(e|ium)|Microsoft Edge/i.test(b.brand));
  }
  return /Chrome\/|Chromium\/|Edg\//.test(navigator.userAgent);
}
