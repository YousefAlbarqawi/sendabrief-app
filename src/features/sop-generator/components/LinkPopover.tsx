"use client";

/**
 * Anchored editor for a single external link (the URL/text pair behind an
 * <a> tag). Replaces the old window.prompt() flow, which couldn't show the
 * current URL when editing, couldn't offer "remove link", validated nothing,
 * and stole focus in a way that lost the caret on cancel.
 *
 * Deliberately dumb: it owns only its own field state and reports back. All
 * DOM/selection work stays in RichTextEditor, which is the only place that
 * knows where the caret was.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, Link2Off, Check } from "lucide-react";
import { normalizeLinkUrl } from "@/features/sop-generator/lib/link-url";
import styles from "@/features/sop-detail/components/SopDetail.module.css";

export interface LinkPopoverPosition {
  /** Offsets in px, relative to the editor wrapper's padding box. */
  top: number;
  left: number;
}

export interface LinkPopoverSubmit {
  href: string;
  /** Link text. Ignored by the caller when an existing selection is wrapped. */
  text: string;
}

export interface LinkPopoverProps {
  position: LinkPopoverPosition;
  /** Prefilled href when editing an existing link, empty when inserting. */
  initialUrl: string;
  /** Prefilled text. Empty means "use the URL label". */
  initialText: string;
  /**
   * Whether the text field is editable. False when a real selection is being
   * wrapped: the selected content (which can include formatting or an image)
   * becomes the link body, so offering a text field there would be a lie.
   */
  allowTextEdit: boolean;
  /** True when an existing link is being edited, which enables Remove. */
  editing: boolean;
  onSubmit: (result: LinkPopoverSubmit) => void;
  onRemove: () => void;
  onDismiss: () => void;
}

export function LinkPopover({
  position,
  initialUrl,
  initialText,
  allowTextEdit,
  editing,
  onSubmit,
  onRemove,
  onDismiss,
}: LinkPopoverProps): JSX.Element {
  const rootRef = useRef<HTMLDivElement>(null);
  const urlInputRef = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState(initialUrl);
  const [text, setText] = useState(initialText);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    urlInputRef.current?.focus();
    urlInputRef.current?.select();
  }, []);

  // Dismiss on outside pointerdown (not click) so the editor's own selection
  // is not clobbered before the popover has read it.
  useEffect(() => {
    const onPointerDown = (e: PointerEvent): void => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) onDismiss();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [onDismiss]);

  const submit = useCallback(() => {
    const normalized = normalizeLinkUrl(url);
    if (!normalized) {
      setError("Enter a web address like stripe.com/docs or an email address.");
      return;
    }
    onSubmit({ href: normalized.href, text: text.trim() || normalized.label });
  }, [onSubmit, text, url]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        submit();
      } else if (e.key === "Escape") {
        e.preventDefault();
        onDismiss();
      }
    },
    [onDismiss, submit]
  );

  const existingHref = editing ? normalizeLinkUrl(initialUrl)?.href ?? "" : "";

  return (
    <div
      ref={rootRef}
      className={styles.linkPopover}
      style={{ top: position.top, left: position.left }}
      role="dialog"
      aria-label={editing ? "Edit link" : "Insert link"}
      onKeyDown={handleKeyDown}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <label className={styles.linkPopoverLabel} htmlFor="rte-link-url">
        Web address
      </label>
      <input
        id="rte-link-url"
        ref={urlInputRef}
        type="text"
        className={styles.linkPopoverInput}
        value={url}
        onChange={(e) => {
          setUrl(e.target.value);
          setError(null);
        }}
        placeholder="stripe.com/docs"
        autoComplete="off"
        spellCheck={false}
      />

      {allowTextEdit && (
        <>
          <label className={styles.linkPopoverLabel} htmlFor="rte-link-text">
            Text to show
          </label>
          <input
            id="rte-link-text"
            type="text"
            className={styles.linkPopoverInput}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Leave empty to show the address"
            autoComplete="off"
          />
        </>
      )}

      <p className={styles.linkPopoverHint}>Links to another site open in a new tab.</p>

      {error && <p className={styles.linkPopoverError}>{error}</p>}

      {/* Actions on the existing link sit on their own row. Four buttons on
          one line overflowed the popover as soon as "Remove" and "Open"
          appeared, which is exactly the state you are in while editing. */}
      {editing && (
        <div className={styles.linkPopoverManageRow}>
          <button type="button" className={styles.linkPopoverGhostBtn} onClick={onRemove}>
            <Link2Off size={12} aria-hidden="true" /> Remove
          </button>
          {existingHref && (
            <a
              href={existingHref}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className={styles.linkPopoverGhostBtn}
              title={existingHref}
            >
              <ExternalLink size={12} aria-hidden="true" /> Open
            </a>
          )}
        </div>
      )}

      <div className={styles.linkPopoverActions}>
        <button type="button" className={styles.linkPopoverGhostBtn} onClick={onDismiss}>
          Cancel
        </button>
        <button type="button" className={styles.linkPopoverPrimaryBtn} onClick={submit}>
          <Check size={12} aria-hidden="true" /> {editing ? "Save" : "Add link"}
        </button>
      </div>
    </div>
  );
}

export default LinkPopover;
