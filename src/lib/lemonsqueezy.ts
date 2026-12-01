import { createHmac, timingSafeEqual } from "crypto";
import type { PlanTier } from "@/types/supabase";

type SubscriptionStatus =
  | "on_trial"
  | "active"
  | "paused"
  | "past_due"
  | "unpaid"
  | "cancelled"
  | "expired";

export interface LsWebhookPayload {
  meta: {
    event_name:
      | "subscription_created"
      | "subscription_updated"
      | "subscription_cancelled"
      | "subscription_resumed"
      | "subscription_expired"
      | "subscription_paused"
      | "subscription_unpaused"
      | "subscription_payment_success"
      | "subscription_payment_failed"
      | "subscription_payment_recovered"
      | "order_created"
      | "order_refunded"
      | "license_key_created"
      | "license_key_updated";
    custom_data?: { workspace_id?: string };
  };
  data: {
    type: string;
    id: string;
    attributes: {
      status: SubscriptionStatus;
      customer_id: number;
      variant_id: number;
      product_id: number;
      cancelled: boolean;
      ends_at: string | null;
      renews_at: string | null;
      trial_ends_at: string | null;
      test_mode: boolean;
      /** Billing email supplied at checkout - present on subscription_created */
      user_email?: string | null;
      user_name?: string | null;
    };
  };
}

/**
 * Verifies a Lemon Squeezy webhook signature.
 * Header: X-Signature - HMAC-SHA256 hex digest of the raw body.
 * Comparison is done on the hex strings as UTF-8 bytes (matching LS reference implementation).
 */
export function verifyLsSignature(
  rawBody: string,
  signatureHeader: string,
  secret: string
): boolean {
  try {
    const digest = Buffer.from(
      createHmac("sha256", secret).update(rawBody).digest("hex"),
      "utf8"
    );
    const signature = Buffer.from(signatureHeader, "utf8");
    if (digest.length !== signature.length) return false;
    return timingSafeEqual(digest, signature);
  } catch {
    return false;
  }
}

/**
 * Resolves a Lemon Squeezy variant ID to a plan tier, reading env vars at
 * call time (not import time) so a var added on Vercel takes effect on the
 * next request rather than the next build.
 *
 * Returns null - rather than defaulting to "free" - for anything that isn't
 * the configured Pro variant. A silent "unknown variant -> free" fallback
 * would downgrade a paying customer to free with no error the moment
 * LS_VARIANT_ID_PRO is ever missing or a retired variant is checked out;
 * forcing callers to handle null makes that failure loud instead.
 */
export function planForVariantId(variantId: string | number): PlanTier | null {
  const id = String(variantId);
  if (id && (id === process.env.LS_VARIANT_ID_PRO || id === process.env.LS_VARIANT_ID_PRO_TEST)) {
    return "pro";
  }
  return null;
}

/**
 * Builds a Lemon Squeezy hosted checkout URL.
 * Passes workspace_id as custom data, pre-fills email, and redirects back after payment.
 */
export function buildCheckoutUrl(
  variantId: string,
  workspaceId: string,
  userEmail?: string,
  redirectUrl?: string
): string {
  const store = process.env.LS_STORE_SLUG ?? "";
  const url = new URL(`https://${store}.lemonsqueezy.com/checkout/buy/${variantId}`);
  url.searchParams.set("checkout[custom][workspace_id]", workspaceId);
  if (userEmail) url.searchParams.set("checkout[email]", userEmail);
  if (redirectUrl) url.searchParams.set("redirect_url", redirectUrl);
  return url.toString();
}
