"use client";

import type { JSX } from "react";
import { FileDown, FileText } from "lucide-react";
import { trackTemplateDownload } from "@/lib/analytics";

/**
 * The template download links, instrumented.
 *
 * Exists as a client component purely so the click can be recorded. This answers
 * a question that was previously unanswerable and directly informs whether the
 * template library is worth expanding: does anyone actually take the file, or is
 * the page read and abandoned? The recorded `format` now also answers which of
 * the two files they take.
 *
 * PDF leads because it is the copy people hand to a shift lead, an auditor, or
 * a new starter. Word sits beside it for the editing the templates explicitly
 * ask for.
 *
 * Both are still plain anchors with `download`, so they behave exactly as
 * before for the user and work with middle-click and right-click-save.
 */
interface TrackedDownloadProps {
  readonly slug: string;
  readonly stepCount: number;
  /** Filled primary button. */
  readonly className: string;
  /** Outline button beside it. */
  readonly secondaryClassName: string;
}

export function TrackedDownload({
  slug,
  stepCount,
  className,
  secondaryClassName,
}: TrackedDownloadProps): JSX.Element {
  return (
    <>
      <a
        href={`/templates/${slug}/download/pdf`}
        className={className}
        download
        onClick={() => trackTemplateDownload(slug, "pdf")}
      >
        <FileText size={16} aria-hidden="true" />
        Download as PDF
        <span className="sr-only"> {stepCount} steps</span>
      </a>
      <a
        href={`/templates/${slug}/download`}
        className={secondaryClassName}
        download
        onClick={() => trackTemplateDownload(slug, "docx")}
      >
        <FileDown size={16} aria-hidden="true" />
        Download as Word (.docx)
        <span className="sr-only"> {stepCount} steps</span>
      </a>
    </>
  );
}
