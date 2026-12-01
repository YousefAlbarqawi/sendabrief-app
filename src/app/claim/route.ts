import { NextResponse } from "next/server";
import { claimAnonDraft } from "@/app/actions/anon/anon-draft";

/**
 * Post-signup landing spot for the /try flow. Claims the parked anonymous
 * draft (if any) and hands off to onboarding.
 *
 * A route handler rather than a page: claimAnonDraft deletes a cookie, which
 * Next only allows from a Server Action or Route Handler.
 *
 * This used to redirect straight to the claimed SOP. It now goes through
 * `/dashboard/welcome`, which shows the same "it is saved, open it" line at
 * the top and then asks the one personalisation question. The SOP is still
 * one click away, and the alternative was that every visitor arriving from
 * /try skipped onboarding entirely and got a library with no tailoring, for
 * the sake of saving them a single click on a page they wanted to reach.
 *
 * When there is no parked draft (cookie expired, already claimed, at the free
 * limit) they fall through to the ordinary cold flow.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const result = await claimAnonDraft();
  const destination = result.sopId
    ? `/dashboard/welcome?claimed=${encodeURIComponent(result.sopId)}`
    : "/dashboard/welcome";
  return NextResponse.redirect(new URL(destination, request.url));
}
