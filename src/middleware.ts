import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  const response = await updateSession(request);

  // /embed/[token] is a public, iframe-embeddable SOP view - it deliberately
  // needs to be frameable by any third-party origin, unlike the rest of the
  // app. next.config.mjs's headers() applies X-Frame-Options: SAMEORIGIN and
  // a same-origin-only CSP to every route as a static config; there's no way
  // to path-scope that away from within next.config.js itself reliably (a
  // second, more-specific headers() entry did not override the first one in
  // testing), so the override happens here instead, where per-request
  // pathname logic is straightforward.
  if (request.nextUrl.pathname.startsWith("/embed/")) {
    response.headers.set(
      "Content-Security-Policy",
      "frame-ancestors *; base-uri 'self'; object-src 'none'"
    );
    // next.config.mjs's static headers() only fills in a header if it's
    // *absent* on the response leaving middleware - deleting the key here
    // let next.config.mjs re-add "SAMEORIGIN" afterward (confirmed by
    // testing). Setting a non-standard value instead keeps the key
    // "present" so next.config doesn't touch it; browsers that understand
    // frame-ancestors (all current major browsers) ignore X-Frame-Options
    // entirely once a CSP frame-ancestors directive is present anyway, per
    // spec, so this value is never actually evaluated - it only exists to
    // block next.config's re-add.
    response.headers.set("X-Frame-Options", "ALLOWALL");
  }

  return response;
}

export const config = {
  matcher: [
    // `_vercel` is excluded because Vercel Web Analytics loads its collector
    // from /_vercel/insights/script.js. Without this exclusion the request
    // falls through to the auth check, gets a 307 to /login, and the browser
    // refuses the response ("MIME type ('text/html') is not executable"), so
    // analytics silently collects nothing for logged-out visitors. That is
    // every search visitor, and Vercel Web Analytics is the only analytics on
    // this site. Found by reading the browser console on a real page load.
    //
    // `sb-m` is excluded for exactly the same reason: it is the first-party
    // PostHog proxy defined in next.config.mjs's rewrites(). Middleware runs
    // before rewrites, so without this the proxy paths hit the auth check and
    // 307 to /login instead of reaching PostHog. Verified: /sb-m/static/array.js
    // returned 307 until this exclusion was added. If the proxy path in
    // next.config.mjs ever changes, it must change here in the same commit.
    "/((?!_next/static|_next/image|_vercel|sb-m|favicon.ico|sitemap.xml|robots.txt|manifest.webmanifest|opengraph-image|icon|.*\\.(?:svg|png|jpg|jpeg|gif|webp|xml|txt)$).*)",
  ],
};
