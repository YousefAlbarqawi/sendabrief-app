"use client";

import { PopupCta } from "@/components/marketing/PopupCta";

interface IndustriesExitPopupProps {
  scrollTargetId: string;
}

/**
 * Exit-intent popup shared by the industries hub and industry detail pages,
 * same pattern as `TemplatesExitPopup`: one storageKey across both so
 * dismissing on one doesn't re-prompt on the other in the same visit.
 * `scrollTargetId` differs per page since each has a different closing
 * section to anchor the mobile fallback to.
 */
export function IndustriesExitPopup({ scrollTargetId }: IndustriesExitPopupProps): JSX.Element | null {
  return (
    <PopupCta
      storageKey="sendabrief:popup-industries"
      variant="industries_exit"
      scrollTargetId={scrollTargetId}
      headline="Still writing this one by hand?"
      subhead="Record your screen, describe a process, upload a document, or paste a transcript, and get a first draft with your real steps and roles already in it. Free, no account needed."
      ctaLabel="Generate My Own SOP"
      ctaHref="/try"
      declineLabel="No thanks, I'll keep browsing"
    />
  );
}
