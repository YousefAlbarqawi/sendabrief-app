"use client";

import { PopupCta } from "@/components/marketing/PopupCta";

/**
 * Exit-intent popup for the SOP format builder tool. Own storageKey (not
 * shared with the tools hub) since this page ranks and gets landed on
 * directly from search — a visitor here may never see the hub at all.
 */
export function SopFormatExitPopup(): JSX.Element | null {
  return (
    <PopupCta
      storageKey="sendabrief:popup-sop-format"
      variant="sop_format_exit"
      scrollTargetId="sop-format-closing"
      headline="Filling this in by hand?"
      subhead="Record your screen, describe a process, upload a document, or paste a transcript, and get the steps written for you automatically. Free, no account needed."
      ctaLabel="Generate It Automatically"
      ctaHref="/try"
      declineLabel="No thanks, I'll finish manually"
    />
  );
}
