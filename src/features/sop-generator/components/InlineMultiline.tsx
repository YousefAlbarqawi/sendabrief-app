"use client";

import { useRef, useLayoutEffect } from "react";
import styles from "@/features/sop-detail/components/SopDetail.module.css";

/**
 * The auto-growing single-line-looking textarea the draft editor uses for its
 * title, description, and trigger.
 *
 * Lives in its own file rather than inside SopDraftEditor because the /try
 * streaming preview renders the same field, read-only, while the SOP is still
 * being written (see StreamingSopPreview). Two copies of this markup would
 * drift, and the whole point of that preview is that it is not a lookalike.
 */

const EditHintIcon = (): JSX.Element => (
  <svg
    className={styles.inlineEditIcon}
    width="11"
    height="11"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
  </svg>
);

interface InlineMultilineProps {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  /** Renders the same field with editing suppressed. `onChange` is ignored. */
  readOnly?: boolean;
}

export function InlineMultiline({
  value,
  onChange,
  placeholder,
  ariaLabel,
  className,
  readOnly,
}: InlineMultilineProps): JSX.Element {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  return (
    <span className={styles.inlineWrap}>
      <textarea
        ref={ref}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") (e.target as HTMLTextAreaElement).blur();
        }}
        placeholder={placeholder}
        aria-label={ariaLabel}
        rows={1}
        readOnly={readOnly}
        // Read-only fields are still part of the layout but should not be a
        // tab stop: there is nothing to type into yet.
        tabIndex={readOnly ? -1 : undefined}
        className={`${styles.inlineField} ${styles.inlineFieldMultiline}${className ? ` ${className}` : ""}`}
      />
      <EditHintIcon />
    </span>
  );
}

export default InlineMultiline;
