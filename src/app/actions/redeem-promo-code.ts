"use server";

import { createClient } from "@supabase/supabase-js";
import { createClient as createUserClient } from "@/lib/supabase/server";
import { getWorkspace } from "@/app/actions/get-workspace";
import type { PlanTier } from "@/types/supabase";

export interface RedeemPromoResult {
  success: boolean;
  error?: string;
  /** Plan tier granted, set on success */
  planTier?: PlanTier;
  /** ISO string of when free access expires */
  expiresAt?: string;
}

function adminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

export async function redeemPromoCode(
  rawCode: string
): Promise<RedeemPromoResult> {
  // ── Auth check ────────────────────────────────────────────────────────────
  const supabase = await createUserClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return { success: false, error: "Not authenticated." };

  // ── Workspace check ───────────────────────────────────────────────────────
  const { workspace, error: wsError } = await getWorkspace();
  if (wsError || !workspace) {
    return { success: false, error: wsError ?? "Could not load workspace." };
  }

  // Only workspace owners can redeem promo codes
  if (workspace.owner_id !== user.id) {
    return {
      success: false,
      error: "Only the workspace owner can redeem promo codes.",
    };
  }

  const admin = adminClient();
  const code = rawCode.trim().toUpperCase();

  // ── Look up the promo code ────────────────────────────────────────────────
  const { data: promo, error: promoError } = await admin
    .from("promo_codes")
    .select("*")
    .eq("code", code)
    .single();

  if (promoError || !promo) {
    return { success: false, error: "Invalid promo code." };
  }

  // ── Check expiry ──────────────────────────────────────────────────────────
  if (promo.expires_at && new Date(promo.expires_at) < new Date()) {
    return { success: false, error: "This promo code has expired." };
  }

  // ── Check max uses ────────────────────────────────────────────────────────
  if (promo.max_uses !== null && promo.uses_count >= promo.max_uses) {
    return {
      success: false,
      error: "This promo code has reached its usage limit.",
    };
  }

  // ── Check if workspace already redeemed this code ─────────────────────────
  const { data: existing } = await admin
    .from("promo_redemptions")
    .select("id")
    .eq("promo_code_id", promo.id)
    .eq("workspace_id", workspace.id)
    .single();

  if (existing) {
    return {
      success: false,
      error: "This promo code has already been redeemed for your workspace.",
    };
  }

  // ── Guard: don't override an active paid subscription ────────────────────
  // Allow redemption if on free plan, or if promo grants a higher tier
  const PLAN_ORDER: Record<string, number> = {
    free: 0,
    pro: 1,
  };
  const currentOrder = PLAN_ORDER[workspace.plan] ?? 0;
  const promoOrder = PLAN_ORDER[promo.plan_tier] ?? 0;

  const hasActivePaidSub =
    !!workspace.lemonsqueezy_subscription_id && workspace.plan !== "free";

  if (hasActivePaidSub && promoOrder <= currentOrder) {
    return {
      success: false,
      error:
        "You already have an active paid subscription at this or a higher tier.",
    };
  }

  // ── Calculate expiry ──────────────────────────────────────────────────────
  const expiresAt = new Date();
  expiresAt.setMonth(expiresAt.getMonth() + promo.free_months);
  const expiresAtIso = expiresAt.toISOString();

  // ── Apply: update workspace plan ──────────────────────────────────────────
  const { error: updateError } = await admin
    .from("workspaces")
    .update({
      plan: promo.plan_tier as PlanTier,
      plan_expires_at: expiresAtIso,
    })
    .eq("id", workspace.id);

  if (updateError) {
    console.error("[redeemPromoCode] workspace update failed", updateError);
    return {
      success: false,
      error: "Failed to apply promo code. Please try again.",
    };
  }

  // ── Record redemption ─────────────────────────────────────────────────────
  await admin.from("promo_redemptions").insert({
    promo_code_id: promo.id,
    workspace_id: workspace.id,
  });

  // ── Increment uses_count ──────────────────────────────────────────────────
  await admin
    .from("promo_codes")
    .update({ uses_count: promo.uses_count + 1 })
    .eq("id", promo.id);

  return {
    success: true,
    planTier: promo.plan_tier as PlanTier,
    expiresAt: expiresAtIso,
  };
}
