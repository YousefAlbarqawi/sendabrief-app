"use client";

import { PopupCta } from "@/components/marketing/PopupCta";

/**
 * Exit-intent popup for the tools hub. No scroll target: the page is a short
 * hero-plus-three-cards layout with no natural "reached the end" section, so
 * this relies on exit intent alone (desktop) rather than forcing an
 * artificial scroll anchor onto a page too short to need one.
 */
export function ToolsExitPopup(): JSX.Element | null {
  return (
    <PopupCta
      storageKey="sendabrief:popup-tools"
      variant="tools_exit"
      headline="Looking for the fastest way to a finished SOP?"
      subhead="Rather not type the whole thing out? Record your screen, describe a process, upload a document, or paste a transcript, and Sendabrief writes the first draft for you. Free, no account needed."
      ctaLabel="Generate a SOP Free"
      ctaHref="/try"
      declineLabel="No thanks"
    />
  );
}
