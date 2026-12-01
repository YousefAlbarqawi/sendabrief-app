"use client";

import { PopupCta } from "@/components/marketing/PopupCta";

interface CompareExitPopupProps {
  competitorName: string;
}

/**
 * Exit-intent popup for the "Sendabrief vs X" comparison pages (compare/[slug],
 * driven by COMPARISONS). Unlike VersusPage's third-party comparisons — where
 * we're deliberately not one of the two products and the pitch stays a single
 * quiet aside — Sendabrief is one of the two products being weighed here, so a
 * direct pitch at the moment of leaving is in scope. Headline is personalized
 * with the competitor's name since the visitor arrived comparing that exact
 * pair, which the generic /try copy elsewhere doesn't have the context to do.
 */
export function CompareExitPopup({ competitorName }: CompareExitPopupProps): JSX.Element | null {
  return (
    <PopupCta
      storageKey="sendabrief:popup-compare"
      variant="compare_exit"
      scrollTargetId="compare-related"
      headline={`Still deciding between Sendabrief and ${competitorName}?`}
      subhead="See it yourself: record your screen, describe a process, upload a document, or paste a transcript, and get a real SOP back in under a minute. Free, no account needed."
      ctaLabel="Try It Free, No Signup"
      ctaHref="/try"
      declineLabel="No thanks"
    />
  );
}
