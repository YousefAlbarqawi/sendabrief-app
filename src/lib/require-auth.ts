import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { User } from "@supabase/supabase-js";

/**
 * Returns the authenticated user, or `null` if the request is not authenticated.
 *
 * Use this at the top of every Server Action that performs privileged work
 * (AI calls, DB writes, etc.). Server Actions are exposed as POST endpoints
 * whose action IDs are discoverable in the client bundle and are reachable by
 * posting to ANY matched route — including public ones — so middleware does
 * NOT protect them. Each action must enforce its own auth.
 *
 * `supabase.auth.getUser()` always makes a live network round-trip to
 * Supabase's Auth server to re-verify the JWT (that's what makes it safe to
 * trust, unlike the cookie-only `getSession()`). Wrapped in React `cache()`
 * so the layout, page, and every Server Action it calls during the same
 * request/render pass share one verified result instead of each paying for
 * their own round-trip.
 */
export const getAuthedUser = cache(async (): Promise<User | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user ?? null;
});
