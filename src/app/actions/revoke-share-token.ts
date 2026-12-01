"use server";

import { createClient } from "@/lib/supabase/server";

interface RevokeShareTokenResult {
  error?: string;
}

export async function revokeShareToken(
  sopId: string
): Promise<RevokeShareTokenResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Not authenticated." };
  }

  const { error } = await supabase
    .from("sops")
    .update({ share_token: null })
    .eq("id", sopId);

  if (error) {
    return { error: "Failed to revoke share link. Please try again." };
  }

  return {};
}
