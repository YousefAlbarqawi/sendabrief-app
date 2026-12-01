"use client";

import { PopupCta } from "@/components/marketing/PopupCta";

interface TemplatesExitPopupProps {
  scrollTargetId: string;
}

/**
 * Exit-intent popup shared by the templates hub and template detail pages
 * (same storageKey, so dismissing on one doesn't get asked again on the
 * other in the same visit — a visitor browsing several templates in one
 * session is one audience, not several). `scrollTargetId` differs per page
 * since each has a different closing section to anchor the mobile fallback to.
 */
export function TemplatesExitPopup({ scrollTargetId }: TemplatesExitPopupProps): JSX.Element | null {
  return (
    <PopupCta
      storageKey="sendabrief:popup-templates"
      variant="templates_exit"
      scrollTargetId={scrollTargetId}
      headline="Copying and rewriting this by hand?"
      subhead="Record your screen, describe a process, upload a document, or paste a transcript, and get a first draft with your real steps and roles already in it. Free, no account needed."
      ctaLabel="Generate My Own SOP"
      ctaHref="/try"
      declineLabel="No thanks, I'll keep browsing"
    />
  );
}
