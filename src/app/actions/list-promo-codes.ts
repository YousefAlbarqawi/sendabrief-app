"use server";

import { createClient as createAdminClient } from "@supabase/supabase-js";
import { requireAdmin } from "@/lib/require-admin";

export interface PromoCodeRow {
  id: string;
  code: string;
  plan_tier: string;
  free_months: number;
  expires_at: string | null;
  max_uses: number | null;
  uses_count: number;
  created_at: string;
}

export interface ListPromoCodesResult {
  codes?: PromoCodeRow[];
  error?: string;
}

export async function listPromoCodes(): Promise<ListPromoCodesResult> {
  const denied = await requireAdmin();
  if (denied) return denied;

  const admin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const { data, error } = await admin
    .from("promo_codes")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("[listPromoCodes]", error);
    return { error: `Failed to load promo codes: ${error.message}` };
  }

  return { codes: (data ?? []) as PromoCodeRow[] };
}
