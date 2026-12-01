"use server";

import { createClient } from "@/lib/supabase/server";

export interface ChangePasswordResult {
  error?: string;
}

export async function changePassword(
  newPassword: string,
  confirmPassword: string
): Promise<ChangePasswordResult> {
  if (newPassword.length < 8) return { error: "Password must be at least 8 characters." };
  if (newPassword !== confirmPassword) return { error: "Passwords do not match." };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: newPassword });

  if (error) return { error: error.message };

  return {};
}
