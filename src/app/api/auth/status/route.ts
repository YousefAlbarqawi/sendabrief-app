import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * "Is this browser signed in yet?"
 *
 * Exists for one job: the tab someone signed up in needs to notice when they
 * confirm their email in a different tab, so it can carry on into onboarding
 * instead of sitting on "check your email" forever while the newly opened tab
 * gets the whole experience.
 *
 * A route handler rather than a Server Action, deliberately. Server Actions
 * POST to the current page URL, and middleware redirects an authenticated
 * request away from `/signup` - which is exactly the state this poll is
 * waiting to detect, so the call would start getting 307'd at the moment it
 * finally had something to report. `/api` is exempt from that redirect.
 *
 * Returns a single boolean and nothing else. No email, no id, no session
 * detail: this endpoint is reachable by anyone, and it must not become a way
 * to ask questions about an account.
 */

export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return NextResponse.json(
    // A confirmed email is the actual condition. A user record can exist while
    // still unconfirmed, and treating that as done would send someone into the
    // app in the exact state this screen is waiting on.
    { ready: !!user?.email_confirmed_at },
    { headers: { "Cache-Control": "no-store" } }
  );
}
