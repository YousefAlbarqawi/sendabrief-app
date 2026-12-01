"use server";

import { createClient as createAdminClient } from "@supabase/supabase-js";
import { requireAdmin } from "@/lib/require-admin";

export interface CreatePromoCodeInput {
  code: string;
  plan_tier: string;
  free_months: number;
  /** ISO string or null */
  expires_at: string | null;
  /** null = unlimited */
  max_uses: number | null;
}

export interface CreatePromoCodeResult {
  success: boolean;
  error?: string;
}

const VALID_TIERS = new Set(["pro"]);

export async function createPromoCode(
  input: CreatePromoCodeInput
): Promise<CreatePromoCodeResult> {
  const denied = await requireAdmin();
  if (denied) return { success: false, error: denied.error };

  // ── Validate ────────────────────────────────────────────────────────────────
  const code = input.code.trim().toUpperCase();
  if (!code || code.length < 3) {
    return { success: false, error: "Code must be at least 3 characters." };
  }
  if (!/^[A-Z0-9_-]+$/.test(code)) {
    return {
      success: false,
      error: "Code may only contain letters, numbers, hyphens, and underscores.",
    };
  }
  if (!VALID_TIERS.has(input.plan_tier)) {
    return { success: false, error: "Invalid plan tier." };
  }
  if (input.free_months < 1 || input.free_months > 24) {
    return { success: false, error: "Free months must be between 1 and 24." };
  }

  const admin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const { error } = await admin.from("promo_codes").insert({
    code,
    plan_tier: input.plan_tier,
    free_months: input.free_months,
    expires_at: input.expires_at ?? null,
    max_uses: input.max_uses ?? null,
  });

  if (error) {
    if (error.code === "23505") {
      return { success: false, error: `Code "${code}" already exists.` };
    }
    return { success: false, error: "Failed to create promo code." };
  }

  return { success: true };
}
