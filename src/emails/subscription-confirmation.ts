import { emailBase, emailButton } from "./base";

export type PlanName = "Sendabrief Pro";

// Mirrors the Pro feature list on /pricing - keep these in sync. Omits
// "Same 5 ways to create an SOP as Free" since that's parity with Free, not
// a Pro-exclusive highlight worth leading a trial/confirmation email with.
const PLAN_HIGHLIGHTS: Record<PlanName, string[]> = {
  "Sendabrief Pro": [
    "Unlimited SOPs and team members",
    "Draft approval workflow, teams & roles, per-SOP access grants",
    "Guest task assignments, tags & folders",
    "Version history and conflict detection",
    "SOP view analytics and translation",
    "Exports without the Sendabrief footer, under your own branding",
    "Embeds and white-labelled client portal sharing",
    "API access, webhooks, and priority support",
  ],
};

function renderHighlights(planName: PlanName): string {
  const highlights = PLAN_HIGHLIGHTS[planName] ?? [];

  return highlights
    .map(
      (item) => `
    <tr>
      <td style="padding:5px 0;font-size:14px;color:#475569;line-height:1.5;">
        <span style="color:#22c55e;margin-right:8px;">&#10003;</span>${item}
      </td>
    </tr>`
    )
    .join("");
}

function highlightsTable(planName: PlanName): string {
  return `
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation"
      style="margin-bottom:28px;background:#f8fafc;border-radius:10px;padding:16px 20px;border:1px solid #e2e8f0;">
      <tr><td>
        <table width="100%" cellpadding="0" cellspacing="0" role="presentation">
          ${renderHighlights(planName)}
        </table>
      </td></tr>
    </table>`;
}

/**
 * Subscription confirmation email sent after a Lemon Squeezy
 * subscription_created webhook fires for a non-trial subscription (or once
 * a trial has already converted to paid and a fresh subscription starts).
 */
export function subscriptionConfirmationEmail({
  planName,
  nextBillingDate,
  billingUrl,
}: {
  planName: PlanName;
  nextBillingDate: string; // Human-readable, e.g. "June 20, 2026"
  billingUrl: string;
}): string {
  const content = `
    <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#0f172a;letter-spacing:-.02em;line-height:1.25;">
      You're on the ${planName} plan
    </h1>
    <p style="margin:0 0 24px;font-size:14px;color:#64748b;line-height:1.7;">
      Your subscription is active. Here's what's included:
    </p>

    ${highlightsTable(planName)}

    <!-- Billing info -->
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation"
      style="margin-bottom:28px;">
      <tr>
        <td style="font-size:13px;color:#94a3b8;padding-bottom:4px;">Next billing date</td>
      </tr>
      <tr>
        <td style="font-size:15px;font-weight:600;color:#0f172a;">${nextBillingDate}</td>
      </tr>
    </table>

    ${emailButton(billingUrl, "View billing settings")}

    <p style="margin:24px 0 0;font-size:12px;color:#94a3b8;line-height:1.6;">
      You can cancel anytime from billing settings. You'll keep access until the end of your billing period.
    </p>
  `;

  return emailBase({
    preheader: `Your ${planName} plan is active. Next billing date: ${nextBillingDate}.`,
    content,
  });
}

/**
 * Trial-start email sent when a Lemon Squeezy subscription_created webhook
 * fires with status "on_trial". A separate function rather than params on
 * subscriptionConfirmationEmail because the two differ in H1, preheader,
 * subject, intro copy, the billing-info rows, and the closing note - five
 * ternaries in one template literal is harder to read than two functions
 * sharing the highlights table.
 *
 * No "trial converted to paid" counterpart: Lemon Squeezy is merchant of
 * record and sends its own charge receipt at conversion, and this email
 * already states the exact date and amount up front.
 */
export function subscriptionTrialStartedEmail({
  planName,
  trialEndsDate,
  billingUrl,
}: {
  planName: PlanName;
  trialEndsDate: string; // Human-readable, e.g. "August 18, 2026"
  billingUrl: string;
}): string {
  const content = `
    <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#0f172a;letter-spacing:-.02em;line-height:1.25;">
      Your 14-day free trial has started
    </h1>
    <p style="margin:0 0 24px;font-size:14px;color:#64748b;line-height:1.7;">
      You have full access to everything in ${planName}, starting now. Here's what that includes:
    </p>

    ${highlightsTable(planName)}

    <!-- Billing info -->
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation"
      style="margin-bottom:28px;">
      <tr>
        <td style="font-size:13px;color:#94a3b8;padding-bottom:4px;">Trial ends</td>
      </tr>
      <tr>
        <td style="font-size:15px;font-weight:600;color:#0f172a;padding-bottom:14px;">${trialEndsDate}</td>
      </tr>
      <tr>
        <td style="font-size:13px;color:#94a3b8;padding-bottom:4px;">Then</td>
      </tr>
      <tr>
        <td style="font-size:15px;font-weight:600;color:#0f172a;">$49/month</td>
      </tr>
    </table>

    ${emailButton(billingUrl, "View billing settings")}

    <p style="margin:24px 0 0;font-size:12px;color:#94a3b8;line-height:1.6;">
      Cancel any time before ${trialEndsDate} from billing settings and you won't be charged - cancelling ends your Pro access right away. Your SOPs are always preserved.
    </p>
  `;

  return emailBase({
    preheader: `Full Pro access until ${trialEndsDate}. Your card isn't charged until then.`,
    content,
  });
}
