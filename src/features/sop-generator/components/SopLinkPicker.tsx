"use client";

/**
 * Picker for linking a step to another SOP.
 *
 * Sits in the same place, and behaves the same way, as the web-link popover
 * next to it: a SOP link is an inline link inside a step's text, not a step
 * of its own. The difference is what it points at, so the difference the user
 * sees is the picker (search your own SOPs) rather than a URL field.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, Link2Off, Loader2, Search } from "lucide-react";
import {
  searchLinkableSops,
  type LinkableSop,
} from "@/app/actions/search-linkable-sops";
import type { LinkPopoverPosition } from "@/features/sop-generator/components/LinkPopover";
import styles from "@/features/sop-detail/components/SopDetail.module.css";

const SEARCH_DEBOUNCE_MS = 250;

export interface SopLinkPickerProps {
  position: LinkPopoverPosition;
  /** The SOP being edited, excluded from results so it cannot link to itself. */
  currentSopId: string | null;
  /** Title of the SOP this link already points at, when editing one. */
  editingTitle: string | null;
  /** Id of the SOP this link already points at, when editing one. */
  editingSopId: string | null;
  onPick: (sop: LinkableSop) => void;
  onUnlink: () => void;
  onDismiss: () => void;
}

export function SopLinkPicker({
  position,
  currentSopId,
  editingTitle,
  editingSopId,
  onPick,
  onUnlink,
  onDismiss,
}: SopLinkPickerProps): JSX.Element {
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<LinkableSop[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [highlighted, setHighlighted] = useState(0);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent): void => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) onDismiss();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [onDismiss]);

  // Debounced so typing a title doesn't fire a query per keystroke. The
  // empty query is a real search too: it returns the most recently updated
  // SOPs, which is the list someone wants before they know what to type.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(() => {
      void searchLinkableSops(query, currentSopId).then((result) => {
        if (cancelled) return;
        setLoading(false);
        setError(result.error ?? null);
        setResults(result.sops ?? []);
        setHighlighted(0);
      });
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [currentSopId, query]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onDismiss();
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlighted((i) => Math.min(i + 1, Math.max(results.length - 1, 0)));
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlighted((i) => Math.max(i - 1, 0));
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        const picked = results[highlighted];
        if (picked) onPick(picked);
      }
    },
    [highlighted, onDismiss, onPick, results]
  );

  return (
    <div
      ref={rootRef}
      className={styles.linkPopover}
      style={{ top: position.top, left: position.left }}
      role="dialog"
      aria-label={editingSopId ? "Edit SOP link" : "Link to another SOP"}
      onKeyDown={handleKeyDown}
    >
      {editingSopId && (
        <div className={styles.sopPickerCurrent}>
          <span className={styles.sopPickerCurrentTitle}>{editingTitle || "Linked SOP"}</span>
          <a
            href={`/dashboard/sops/${editingSopId}`}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.linkPopoverGhostBtn}
          >
            <ExternalLink size={12} aria-hidden="true" /> Open
          </a>
          <button type="button" className={styles.linkPopoverGhostBtn} onClick={onUnlink}>
            <Link2Off size={12} aria-hidden="true" /> Unlink
          </button>
        </div>
      )}

      <label className={styles.linkPopoverLabel} htmlFor="rte-sop-search">
        {editingSopId ? "Point this link at a different SOP" : "Search your SOPs"}
      </label>
      <div className={styles.sopPickerSearchRow}>
        <Search size={13} className={styles.sopPickerSearchIcon} aria-hidden="true" />
        <input
          id="rte-sop-search"
          ref={inputRef}
          type="text"
          className={`${styles.linkPopoverInput} ${styles.sopPickerInput}`}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Title of the SOP"
          autoComplete="off"
        />
      </div>

      {error && <p className={styles.linkPopoverError}>{error}</p>}

      <ul className={styles.sopPickerList} role="listbox" aria-label="Matching SOPs">
        {loading && (
          <li className={styles.sopPickerStatus}>
            <Loader2 size={12} className={styles.sopPickerSpinner} aria-hidden="true" /> Searching…
          </li>
        )}
        {!loading && !error && results.length === 0 && (
          <li className={styles.sopPickerStatus}>
            {query.trim() ? "No SOP matches that title." : "No other SOPs to link to yet."}
          </li>
        )}
        {!loading &&
          results.map((sop, i) => (
            <li key={sop.id}>
              <button
                type="button"
                role="option"
                aria-selected={i === highlighted}
                className={`${styles.sopPickerOption}${
                  i === highlighted ? ` ${styles.sopPickerOptionActive}` : ""
                }`}
                onMouseEnter={() => setHighlighted(i)}
                onClick={() => onPick(sop)}
              >
                {sop.title}
              </button>
            </li>
          ))}
      </ul>
    </div>
  );
}

export default SopLinkPicker;
