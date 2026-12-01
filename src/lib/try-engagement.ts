/**
 * Shared storage for the /try generator's in-progress draft.
 *
 * localStorage, not sessionStorage: the popup's email link opens in a new
 * tab (or a separate mail-client window), which has no access to the
 * originating tab's sessionStorage — the draft would look lost even though
 * nothing was deleted. An explicit expiry (7 days) does the job
 * sessionStorage's tab-scoping used to: an abandoned draft still doesn't
 * reappear on an unrelated visit weeks later.
 */

import type { SopDraft } from "@/features/sop-generator/types";

/**
 * Fired whenever a fresh draft is stored (a real generation, not a clear).
 * ConversionPopup listens for this to re-arm itself, so a visitor who
 * generates a second draft in the same session — e.g. after "Start Over" —
 * gets the popup again rather than it staying spent from the first draft.
 */
export const DRAFT_STORED_EVENT = "sendabrief:try-draft-stored";

export const DRAFT_STORAGE_KEY = "sendabrief:try-draft";
/** How long a parked draft stays recoverable, matching the popup's "link back" email promise. */
const DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

interface StoredDraft {
  draft: SopDraft;
  expiresAt: number;
}

export function readStoredDraft(): SopDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const stored = JSON.parse(raw) as StoredDraft;
    if (!stored.expiresAt || Date.now() > stored.expiresAt) {
      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
      return null;
    }
    return stored.draft;
  } catch {
    return null;
  }
}

export function storeDraft(draft: SopDraft | null): void {
  if (typeof window === "undefined") return;
  try {
    if (draft) {
      const stored: StoredDraft = { draft, expiresAt: Date.now() + DRAFT_TTL_MS };
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(stored));
      window.dispatchEvent(new Event(DRAFT_STORED_EVENT));
    } else {
      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    }
  } catch {
    // Storage full or blocked — the safety net just doesn't apply.
  }
}

/** Whether a non-expired draft is sitting in storage right now. */
export function hasActiveDraft(): boolean {
  return readStoredDraft() !== null;
}
