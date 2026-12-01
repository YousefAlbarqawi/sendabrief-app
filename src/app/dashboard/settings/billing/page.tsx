import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getWorkspace } from "@/app/actions/get-workspace";
import { BillingClient } from "@/features/billing/components/BillingClient";
import { buildCheckoutUrl } from "@/lib/lemonsqueezy";

export const metadata: Metadata = { title: "Billing" };

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
const SUCCESS_URL = `${APP_URL}/dashboard/settings/billing?upgraded=1`;

// When LS_TEST_MODE=1, use test checkout UUIDs so live URLs are never touched during testing.
const TEST_MODE = process.env.LS_TEST_MODE === "1";

function checkoutUuid(live: string | undefined, test: string | undefined): string | undefined {
  return TEST_MODE ? (test ?? live) : live;
}

async function BillingData(): Promise<JSX.Element> {
  const [workspaceResult, supabase] = await Promise.all([
    getWorkspace(),
    createClient(),
  ]);

  if (workspaceResult.error || !workspaceResult.workspace) {
    return (
      <p style={{ fontSize: "0.875rem", color: "var(--muted-foreground)" }}>
        {workspaceResult.error ?? "Could not load billing information."}
      </p>
    );
  }

  const { workspace } = workspaceResult;
  const { data: { user } } = await supabase.auth.getUser();
  const userEmail = user?.email;

  if (user) {
    const workspaceId = await getActiveWorkspaceId(supabase, user.id);
    const ctx = workspaceId ? await getMemberContext(workspaceId, user.id) : null;
    if (ctx && !ctx.isOwnerOrAdmin) redirect("/dashboard/settings");
  }

  const PLANS = [
    {
      tier: "free" as const,
      label: "Free",
      price: "$0",
      period: "",
      variantId: null,
      checkoutUrl: null,
      features: [
        "5 SOPs saved",
        "1 user",
        "Scheduled review cycles, so a SOP can't quietly go out of date",
        "Free Chrome extension: capture a workflow click-by-click, no upgrade required",
        "Plus 4 more ways to create an SOP: meeting recording, document upload, describe (text or voice), or manual",
      ],
    },
    {
      // NOTE: LS_VARIANT_ID_PRO / LS_CHECKOUT_UUID_PRO (+ _TEST) must be set
      // once the Pro product/variant (with its 14-day free trial) is created
      // in the Lemon Squeezy dashboard; until then this evaluates to
      // null/null and the Pro card's CTA stays disabled.
      tier: "pro" as const,
      label: "Sendabrief Pro",
      price: "$49",
      period: "mo",
      variantId: (TEST_MODE ? process.env.LS_VARIANT_ID_PRO_TEST : process.env.LS_VARIANT_ID_PRO) ?? null,
      checkoutUrl: checkoutUuid(process.env.LS_CHECKOUT_UUID_PRO, process.env.LS_CHECKOUT_UUID_PRO_TEST)
        ? buildCheckoutUrl(checkoutUuid(process.env.LS_CHECKOUT_UUID_PRO, process.env.LS_CHECKOUT_UUID_PRO_TEST)!, workspace.id, userEmail, SUCCESS_URL)
        : null,
      features: [
        "Unlimited SOPs and team members",
        "Same 5 ways to create an SOP as Free, including free screen recording capture",
        "Draft approval workflow, teams & roles, per-SOP access grants",
        "Guest task assignments, tags & folders",
        "Version history and conflict detection",
        "SOP view analytics and translation",
        "Export without the Sendabrief footer, under your own branding",
        "Embeds and white-labelled client portal sharing",
        "API access, webhooks, and priority support",
      ],
    },
  ];

  return <BillingClient workspace={workspace} plans={PLANS} />;
}

export default function BillingPage(): JSX.Element {
  return (
    <Suspense
      fallback={
        <p style={{ fontSize: "0.875rem", color: "var(--muted-foreground)" }}>
          Loading billing…
        </p>
      }
    >
      <BillingData />
    </Suspense>
  );
}
