"use server";

import { createClient as createAdminClient } from "@supabase/supabase-js";
import { requireAdmin } from "@/lib/require-admin";

export interface DeletePromoCodeResult {
  success: boolean;
  error?: string;
}

export async function deletePromoCode(id: string): Promise<DeletePromoCodeResult> {
  const denied = await requireAdmin();
  if (denied) return { success: false, error: denied.error };

  const admin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const { error } = await admin.from("promo_codes").delete().eq("id", id);

  if (error) return { success: false, error: "Failed to delete promo code." };

  return { success: true };
}
