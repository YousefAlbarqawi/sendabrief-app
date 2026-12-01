/**
 * Shared Supabase service-role client for server-side operations.
 *
 * Use ONLY in Server Actions and Route Handlers - never in client components
 * or anywhere the value could be serialised and sent to the browser.
 */

import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/supabase";

/**
 * Returns a fresh Supabase client authenticated with the service-role key.
 * The client bypasses Row Level Security - callers are responsible for
 * scoping all queries to the correct workspace_id.
 */
export function getAdminClient() {
  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}
