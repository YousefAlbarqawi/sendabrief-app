"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

/**
 * Sets the signed-in user's display name.
 *
 * Needed because the signup name field only covers accounts created after it
 * shipped. Everyone who joined before, and anyone whose Google profile carried
 * an awkward name, would otherwise be permanently stuck with an email prefix on
 * every screen their colleagues can see. A name people cannot change is not
 * really a name.
 *
 * Deliberately scoped to the caller: it reads the user from the session and
 * updates that record, so there is no user id parameter that could be pointed
 * at somebody else's account. Middleware does not protect server actions, so
 * the auth check has to live here.
 */
export async function updateProfileName(
  name: string
): Promise<{ name?: string; error?: string }> {
  const supabase = await createClient();

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Not authenticated." };

  const trimmed = name.trim().replace(/\s+/g, " ");
  if (!trimmed) return { error: "Name is required." };
  if (trimmed.length > 80) return { error: "Name must be 80 characters or fewer." };

  const { error } = await supabase.auth.updateUser({
    data: { full_name: trimmed },
  });

  if (error) return { error: "Could not save your name. Please try again." };

  // The name is rendered by the dashboard layout and the team pages, which are
  // server-rendered, so without this the header keeps showing the old label
  // until a hard reload.
  revalidatePath("/dashboard", "layout");

  return { name: trimmed };
}
