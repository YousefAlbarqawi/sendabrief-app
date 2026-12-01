"use client";

import { PopupCta } from "@/components/marketing/PopupCta";

/**
 * Exit-intent popup for visitors leaving the pricing page without picking a
 * plan. Points at the Free plan rather than the trial: someone still
 * hesitating on pricing is not close to a card number, and Free removes the
 * one objection (cost) that a pricing page itself cannot.
 */
export function PricingExitPopup(): JSX.Element | null {
  return (
    <PopupCta
      storageKey="sendabrief:popup-pricing"
      variant="pricing_exit"
      scrollTargetId="pricing-bottom-cta"
      headline="Not ready to commit?"
      subhead="Start on the Free plan: 5 SOPs and review cycles, no credit card. Upgrade only once your team actually outgrows it."
      ctaLabel="Start Free"
      ctaHref="/signup"
      declineLabel="Maybe later"
    />
  );
}
