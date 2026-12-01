"use client";

import { PopupCta } from "@/components/marketing/PopupCta";

/**
 * Exit-intent popup for blog posts. No draft exists on this page (unlike
 * /try), so there's nothing to email a link back to — the CTA goes straight
 * to /try. `scrollTargetId` mirrors ConversionPopup's FAQ-scroll fallback for
 * touch devices: reaching the closing CTA section without clicking it is the
 * same "about to leave" signal exit intent gives on desktop.
 */
export function BlogExitPopup(): JSX.Element | null {
  return (
    <PopupCta
      storageKey="sendabrief:popup-blog"
      variant="blog_exit"
      scrollTargetId="blog-article-footer"
      headline="Stop writing SOPs from scratch"
      subhead="Record your screen, describe a process, upload a document, or paste a transcript. Sendabrief turns it into a structured, step-by-step SOP in under a minute, free, no account needed."
      ctaLabel="Generate My First SOP"
      ctaHref="/try"
      declineLabel="No thanks, I'll keep reading"
    />
  );
}
