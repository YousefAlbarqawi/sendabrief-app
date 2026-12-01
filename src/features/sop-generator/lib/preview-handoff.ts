/**
 * Shared localStorage key for handing a single generated SopDraft off to a
 * new tab opened via `window.open` (localStorage, unlike sessionStorage, is
 * visible to a same-origin tab opened this way). One-time use: the receiving
 * tab reads and immediately deletes the entry - see PreviewDraftClient.
 */
export function previewDraftKey(id: string): string {
  return `sendabrief:sop-preview:${id}`;
}
