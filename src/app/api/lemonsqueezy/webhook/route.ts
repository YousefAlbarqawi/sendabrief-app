import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { verifyLsSignature, planForVariantId, type LsWebhookPayload } from "@/lib/lemonsqueezy";
import { sendEmail } from "@/lib/resend";
import {
  subscriptionConfirmationEmail,
  subscriptionTrialStartedEmail,
  type PlanName,
} from "@/emails/subscription-confirmation";
import type { PlanTier } from "@/types/supabase";

function adminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

// Plan tier ordering - used to detect upgrades vs downgrades. With a single
// paid tier, the only possible "downgrade" is pro → free, which is already
// handled by cancellation (CANCELLED_EVENT / DEACTIVATE_EVENTS below) rather
// than a variant change - so the scheduled-downgrade branch below this map
// is unreachable in normal operation now, but left in place as a harmless
// safety net in case Lemon Squeezy ever fires subscription_updated with a
// lower-ranked plan for some other reason.
const PLAN_ORDER: Record<string, number> = {
  free: 0,
  pro: 1,
};

// Events that activate or update a paid plan
const ACTIVATE_EVENTS = new Set([
  "subscription_created",
  "subscription_updated",
  "subscription_resumed",
  "subscription_unpaused",
]);

// Cancellation: user still in grace period - keep plan until ends_at
const CANCELLED_EVENT = "subscription_cancelled";

// Expired or paused: remove access immediately
const DEACTIVATE_EVENTS = new Set([
  "subscription_expired",
  "subscription_paused",
]);

const ALL_HANDLED = new Set([
  "subscription_created",
  "subscription_updated",
  "subscription_resumed",
  "subscription_unpaused",
  "subscription_cancelled",
  "subscription_expired",
  "subscription_paused",
  // Safety net: apply a scheduled downgrade if LS fires payment success
  // at renewal without a corresponding subscription_updated event
  "subscription_payment_success",
]);

function formatLsDate(iso: string | null | undefined, fallback: string): string {
  return iso
    ? new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })
    : fallback;
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const secret = process.env.LS_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "Webhook secret not configured" }, { status: 500 });
  }

  const rawBody = await req.text();
  const sigHeader = req.headers.get("x-signature") ?? "";

  if (!verifyLsSignature(rawBody, sigHeader, secret)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let payload: LsWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as LsWebhookPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { meta, data } = payload;
  const eventName = meta.event_name;

  if (!ALL_HANDLED.has(eventName)) {
    return NextResponse.json({ received: true });
  }

  const workspaceId = meta.custom_data?.workspace_id;
  if (!workspaceId) {
    return NextResponse.json({ error: "Missing workspace_id in custom_data" }, { status: 400 });
  }

  const supabase = adminClient();
  const { variant_id, customer_id, ends_at, renews_at, trial_ends_at, status, cancelled } = data.attributes;
  // user_email from payload is used as fallback when owner lookup fails
  const user_email = data.attributes.user_email;
  const subscriptionId = data.id;
  const customerId = String(customer_id);

  if (ACTIVATE_EVENTS.has(eventName)) {
    // Trust status over event name for terminal failed-payment states: some
    // store configurations settle on status "unpaid" via subscription_updated
    // instead of ever firing subscription_expired. Without this, a failed
    // trial-conversion (or renewal) charge would get silently re-pinned to
    // plan: 'pro' forever by the "apply immediately" write below.
    if (status === "unpaid") {
      const { error } = await supabase
        .from("workspaces")
        .update({
          plan: "free" as PlanTier,
          lemonsqueezy_customer_id: customerId,
          // Cleared, not set to subscriptionId: a dead subscription id left
          // on a free-plan workspace makes hasSub (billing UI), cancelSubscription(),
          // and changeSubscriptionPlan() all believe there's a live subscription
          // to act on, sending users into a dead end ("No paid subscription to
          // change/cancel") instead of a fresh checkout.
          lemonsqueezy_subscription_id: null,
          plan_expires_at: null,
          scheduled_plan: null,
          trial_ends_at: null,
        })
        .eq("id", workspaceId);

      if (error) {
        console.error(`[ls/webhook] ${eventName} (status=unpaid) DB update failed:`, error.message);
        return NextResponse.json({ error: "DB update failed" }, { status: 500 });
      }

      return NextResponse.json({ received: true });
    }

    // LS fires subscription_updated with cancelled: true immediately after
    // EVERY cancellation, regardless of whether subscription_cancelled also
    // fires - this is a confirmation of the cancellation, not an activation,
    // and must not fall into the "apply immediately" write below. That write
    // unconditionally sets plan: newPlan (back to 'pro'), which would
    // silently undo cancelSubscription()'s (or CANCELLED_EVENT's) immediate
    // revert-to-free for a mid-trial cancellation on every single cancel.
    // Route it through the identical immediate-vs-grace-period logic as
    // CANCELLED_EVENT instead of duplicating it and risking drift.
    if (cancelled) {
      const wasStillOnTrial = trial_ends_at ? new Date(trial_ends_at) > new Date() : false;
      console.log(
        `[ls/webhook] ${eventName} (cancelled=true) workspace=${workspaceId} subscription=${subscriptionId} payload.trial_ends_at=${trial_ends_at ?? "null"} wasStillOnTrial=${wasStillOnTrial}`
      );

      const { error } = await supabase
        .from("workspaces")
        .update(
          wasStillOnTrial
            ? {
                plan: "free" as PlanTier,
                lemonsqueezy_customer_id: customerId,
                lemonsqueezy_subscription_id: null,
                plan_expires_at: null,
                scheduled_plan: null,
                trial_ends_at: null,
              }
            : {
                lemonsqueezy_customer_id: customerId,
                lemonsqueezy_subscription_id: subscriptionId,
                plan_expires_at: ends_at,
                scheduled_plan: null,
                trial_ends_at: trial_ends_at ?? null,
              }
        )
        .eq("id", workspaceId);

      if (error) {
        console.error(`[ls/webhook] ${eventName} (cancelled=true) DB update failed:`, error.message);
        return NextResponse.json({ error: "DB update failed" }, { status: 500 });
      }

      return NextResponse.json({ received: true });
    }

    const newPlan = planForVariantId(variant_id);
    if (!newPlan) {
      console.error(
        `[ls/webhook] Unknown variant_id ${variant_id} on ${eventName} - LS_VARIANT_ID_PRO/_TEST misconfigured or a retired variant was checked out.`
      );
      // 500 so LS retries: better a retried webhook than silently writing
      // plan 'free' for a customer who just paid.
      return NextResponse.json({ error: "Unknown variant" }, { status: 500 });
    }

    // For subscription_updated: detect downgrade vs upgrade.
    // Downgrades must not take effect immediately - the user paid for the
    // current period and keeps access until renews_at.
    // Strategy:
    //   - Downgrade detected (new rank < current rank) AND plan_expires_at is not
    //     already in the past → schedule: keep current plan, set plan_expires_at = renews_at.
    //   - Everything else (upgrade, new sub, reactivation, or downgrade at renewal
    //     when plan_expires_at is now in the past) → apply immediately.
    if (eventName === "subscription_updated") {
      const { data: ws } = await supabase
        .from("workspaces")
        .select("plan, plan_expires_at")
        .eq("id", workspaceId)
        .single();

      const currentPlan: PlanTier = (ws?.plan as PlanTier) ?? "free";
      const isDowngrade = (PLAN_ORDER[newPlan] ?? 0) < (PLAN_ORDER[currentPlan] ?? 0);

      // plan_expires_at is in the past when we're at the renewal billing cycle
      const expiryIsElapsed =
        ws?.plan_expires_at ? new Date(ws.plan_expires_at) <= new Date() : false;

      if (isDowngrade && !expiryIsElapsed) {
        // Schedule downgrade: keep current plan, mark expiry at next renewal
        const { error } = await supabase
          .from("workspaces")
          .update({
            lemonsqueezy_customer_id: customerId,
            lemonsqueezy_subscription_id: subscriptionId,
            plan_expires_at: renews_at, // keep access until period end
            scheduled_plan: newPlan,    // what the plan becomes after expiry
            trial_ends_at: trial_ends_at ?? null,
            // plan stays as-is (currentPlan)
          })
          .eq("id", workspaceId);

        if (error) {
          console.error("[ls/webhook] subscription_updated (downgrade schedule) DB update failed:", error.message);
          return NextResponse.json({ error: "DB update failed" }, { status: 500 });
        }

        console.log(`[ls/webhook] Downgrade scheduled: ${currentPlan} → ${newPlan}, access until ${renews_at}`);
        return NextResponse.json({ received: true });
      }
      // else: upgrade, or renewal billing cycle where the downgrade now applies → fall through
    }

    // Upgrade / new subscription / reactivation / downgrade taking effect at renewal
    const { error } = await supabase
      .from("workspaces")
      .update({
        plan: newPlan,
        lemonsqueezy_customer_id: customerId,
        lemonsqueezy_subscription_id: subscriptionId,
        // cancelled=true is handled above and returns early, so this path
        // only ever runs for a genuine activation - plan_expires_at is
        // always cleared here.
        plan_expires_at: null,
        scheduled_plan: null, // clear any pending downgrade
        // Mirror the payload verbatim rather than trying to clear it on
        // conversion: LS keeps trial_ends_at populated (as a past date)
        // after a trial converts to paid, so every consumer already has to
        // compare against now() rather than null-check.
        trial_ends_at: trial_ends_at ?? null,
      })
      .eq("id", workspaceId);

    if (error) {
      console.error(`[ls/webhook] ${eventName} DB update failed:`, error.message);
      return NextResponse.json({ error: "DB update failed" }, { status: 500 });
    }

    // Send subscription confirmation email only on new subscriptions
    if (eventName === "subscription_created") {
      const planName: PlanName = "Sendabrief Pro";
      const isTrialStart = status === "on_trial" && !!trial_ends_at;

      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://sendabrief.com";
      const billingUrl = `${siteUrl}/dashboard/settings/billing`;

      // Resolve recipient: look up the workspace owner's auth email (authoritative),
      // fall back to the billing email supplied at checkout.
      //
      // Awaited deliberately, not fire-and-forget: this is a Vercel serverless
      // function, which can freeze execution the instant the response is
      // returned. An un-awaited `void (async () => {...})()` here is a race -
      // it may or may not finish sending before the instance is killed. LS's
      // webhook timeout has plenty of headroom for one email send, so we pay
      // a few hundred ms of response latency in exchange for the send
      // actually completing every time.
      try {
        const { data: ws } = await supabase
          .from("workspaces")
          .select("owner_id")
          .eq("id", workspaceId)
          .single();

        let recipientEmail: string | null = user_email ?? null;

        if (ws?.owner_id) {
          const { data: { user: ownerUser } } = await supabase.auth.admin.getUserById(ws.owner_id);
          if (ownerUser?.email) recipientEmail = ownerUser.email;
        }

        if (recipientEmail) {
          if (isTrialStart) {
            await sendEmail({
              to: recipientEmail,
              subject: "Your 14-day Sendabrief Pro trial has started",
              html: subscriptionTrialStartedEmail({
                planName,
                trialEndsDate: formatLsDate(trial_ends_at, "in 14 days"),
                billingUrl,
              }),
            });
          } else {
            await sendEmail({
              to: recipientEmail,
              subject: `You're on the ${planName} plan`,
              html: subscriptionConfirmationEmail({
                planName,
                nextBillingDate: formatLsDate(renews_at, "your next billing date"),
                billingUrl,
              }),
            });
          }
        }
      } catch (err) {
        console.error("[ls/webhook] Subscription confirmation email error:", err);
      }
    }

  } else if (eventName === CANCELLED_EVENT) {
    // If the subscription was still within its trial window when cancelled,
    // no charge was ever taken - revoke Pro access immediately rather than
    // granting the remaining trial days (see cancelSubscription() for the
    // same logic on the in-app cancel path). A genuine paid-period
    // cancellation still keeps access until ends_at - that's the "grace
    // period" branch below, unchanged.
    const wasStillOnTrial = trial_ends_at ? new Date(trial_ends_at) > new Date() : false;
    console.log(
      `[ls/webhook] ${eventName} workspace=${workspaceId} subscription=${subscriptionId} payload.trial_ends_at=${trial_ends_at ?? "null"} payload.status=${status} wasStillOnTrial=${wasStillOnTrial}`
    );

    const { error } = await supabase
      .from("workspaces")
      .update(
        wasStillOnTrial
          ? {
              plan: "free" as PlanTier,
              lemonsqueezy_customer_id: customerId,
              // Cleared - see the status === "unpaid" branch above for why.
              lemonsqueezy_subscription_id: null,
              plan_expires_at: null,
              scheduled_plan: null,
              trial_ends_at: null,
            }
          : {
              lemonsqueezy_customer_id: customerId,
              lemonsqueezy_subscription_id: subscriptionId,
              plan_expires_at: ends_at,
              scheduled_plan: null,
              trial_ends_at: trial_ends_at ?? null,
            }
      )
      .eq("id", workspaceId);

    if (error) {
      console.error(`[ls/webhook] ${eventName} DB update failed:`, error.message);
      return NextResponse.json({ error: "DB update failed" }, { status: 500 });
    }

  } else if (DEACTIVATE_EVENTS.has(eventName)) {
    // Expired or paused - downgrade to free immediately
    const { error } = await supabase
      .from("workspaces")
      .update({
        plan: "free" as PlanTier,
        lemonsqueezy_customer_id: customerId,
        // Cleared - see the status === "unpaid" branch above for why.
        lemonsqueezy_subscription_id: null,
        plan_expires_at: null,
        scheduled_plan: null,
        trial_ends_at: null,
      })
      .eq("id", workspaceId);

    if (error) {
      console.error(`[ls/webhook] ${eventName} DB update failed:`, error.message);
      return NextResponse.json({ error: "DB update failed" }, { status: 500 });
    }

  } else if (eventName === "subscription_payment_success") {
    // Safety net: if a scheduled downgrade exists and plan_expires_at has elapsed,
    // apply it now. This covers the case where LS fires a payment event at renewal
    // without a corresponding subscription_updated event.
    const { data: ws } = await supabase
      .from("workspaces")
      .select("plan, plan_expires_at, scheduled_plan")
      .eq("id", workspaceId)
      .single();

    const hasScheduledDowngrade = !!ws?.scheduled_plan;
    const expiryIsElapsed = ws?.plan_expires_at
      ? new Date(ws.plan_expires_at) <= new Date()
      : false;

    if (hasScheduledDowngrade && expiryIsElapsed) {
      const newPlan = ws!.scheduled_plan as PlanTier;
      const { error } = await supabase
        .from("workspaces")
        .update({
          plan: newPlan,
          plan_expires_at: null,
          scheduled_plan: null,
        })
        .eq("id", workspaceId);

      if (error) {
        console.error("[ls/webhook] subscription_payment_success scheduled downgrade failed:", error.message);
        return NextResponse.json({ error: "DB update failed" }, { status: 500 });
      }

      console.log(`[ls/webhook] Scheduled downgrade applied via payment_success: → ${newPlan}`);
    }
    // No-op if no scheduled downgrade or expiry hasn't elapsed yet
  }

  return NextResponse.json({ received: true });
}
