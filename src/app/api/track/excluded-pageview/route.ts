import { NextResponse } from "next/server";
import { cookies } from "next/headers";

/**
 * Pageviews for routes where the browser is opted out of PostHog entirely.
 *
 * `syncRecordingForRoute` (src/lib/posthog-client.ts) calls `opt_out_capturing()`
 * on every replay-excluded route, because `stopSessionRecording()` alone was a
 * verified production leak: the recorder restarts itself whenever remote config
 * is re-evaluated, which a client-side `$pageview` triggers. Opting out is the
 * only primitive that holds, and it is the right call on `/dashboard`, `/share`,
 * `/client` and friends, which show customer content.
 *
 * The cost landed somewhere it was not intended: `/signup` and `/login` have no
 * pageviews at all. Measured 2026-08-29, since the 2026-08-09 epoch: zero for
 * `/signup`, one for `/login`. So the single page every conversion must pass
 * through is the one page with no data on it, and a visitor who reaches the
 * signup form and leaves is indistinguishable from one who never got there.
 * That gap hid a real loss: on 2026-08-26 a visitor parked a draft, landed on
 * `/signup`, and was gone ten seconds later. The only evidence is an
 * `anonymous_sops` row with a null `claimed_at`.
 *
 * This route closes that gap without touching the opt-out. The event is sent
 * from the server, so no recorder exists to restart and nothing on the page can
 * be captured: a pageview is emitted, a session replay is not, and credentials
 * on screen stay unrecorded by construction.
 *
 * Called from a client component on mount rather than rendered inline in the
 * page, deliberately. `/signup` is a server component, and Next.js prefetches
 * RSC payloads for links in the viewport, so capturing during render would
 * count every hover over a "Sign up" button as a visit.
 */

/**
 * Paths this route will emit an event for.
 *
 * An allowlist, not a passthrough: without it this becomes an open endpoint for
 * writing arbitrary pageviews into the project. Only the auth routes qualify,
 * because only they are both replay-excluded and free of customer content.
 * `/dashboard`, `/share`, `/client`, `/task` and `/claim` are deliberately
 * absent and must stay that way.
 */
const ALLOWED = new Set(["/signup", "/login"]);

const CAPTURE_ENDPOINT = "https://eu.i.posthog.com/i/v0/e/";

interface Body {
  pathname?: unknown;
  /** Referrer as the browser saw it, since the server only sees its own origin. */
  referrer?: unknown;
}

/**
 * Recovers the identifiers posthog-js persisted while the visitor was still on
 * a tracked route.
 *
 * This is what stitches a `/signup` view onto the same person and the same
 * session as the `/try` visit that preceded it. Without it the event still
 * lands, but as an orphan, which would answer "how many reached signup" while
 * losing "which of them had just generated an SOP", and the second question is
 * the one worth asking.
 */
function readPostHogCookie(token: string): { distinctId?: string; sessionId?: string } {
  const raw = cookies().get(`ph_${token}_posthog`)?.value;
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as {
      distinct_id?: unknown;
      $sesid?: unknown;
    };
    const distinctId =
      typeof parsed.distinct_id === "string" ? parsed.distinct_id : undefined;
    // $sesid is [lastActivityTs, sessionId, startTs].
    const sesid = parsed.$sesid;
    const sessionId =
      Array.isArray(sesid) && typeof sesid[1] === "string" ? sesid[1] : undefined;
    return { distinctId, sessionId };
  } catch {
    // A malformed cookie is not worth failing the request over; the event goes
    // out unstitched instead.
    return {};
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  const token = process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim();
  // Inert without configuration, matching initPostHog rather than throwing.
  if (!token) return NextResponse.json({ ok: true });

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const pathname = typeof body.pathname === "string" ? body.pathname : "";
  if (!ALLOWED.has(pathname)) {
    return NextResponse.json({ error: "Path not tracked" }, { status: 400 });
  }

  const { distinctId, sessionId } = readPostHogCookie(token);

  const properties: Record<string, unknown> = {
    $current_url: `https://sendabrief.com${pathname}`,
    $pathname: pathname,
    // Marks the event as server-emitted so it can be told apart from an
    // ordinary client pageview when reading the funnel.
    server_side: true,
  };
  if (sessionId) properties.$session_id = sessionId;
  if (typeof body.referrer === "string" && body.referrer.length > 0) {
    properties.$referrer = body.referrer;
  }

  try {
    await fetch(CAPTURE_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: token,
        event: "$pageview",
        // Falling back to the path keeps the event rather than dropping it. It
        // cannot be stitched to a person, but "someone reached signup" is still
        // the fact being measured.
        distinct_id: distinctId ?? `anon-${pathname}`,
        properties,
        timestamp: new Date().toISOString(),
      }),
      cache: "no-store",
    });
  } catch (err) {
    // Analytics must never surface as a broken page. The caller ignores the
    // response either way.
    console.error("[excluded-pageview] capture failed", err);
  }

  return NextResponse.json({ ok: true });
}
