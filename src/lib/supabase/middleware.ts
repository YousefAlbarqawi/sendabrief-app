import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/types/supabase";

export async function updateSession(request: NextRequest) {
  // Pass through without auth check if Supabase is not yet configured
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Refresh session — do not remove
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isPublicRoute =
    pathname === "/" ||
    // API routes authenticate themselves and return JSON (e.g. 401) - they must
    // never be redirected to /login. External callers (webhooks: Resend,
    // LemonSqueezy) have no session and would otherwise get a 307 to /login.
    pathname.startsWith("/api") ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/signup") ||
    pathname.startsWith("/reset-password") ||
    pathname.startsWith("/update-password") ||
    pathname.startsWith("/auth") ||
    // Invite page handles both logged-out and logged-in states itself, and
    // needs the token to survive an unauthenticated visit so it can build
    // its own login/signup links with ?redirect=/invite/[token].
    pathname.startsWith("/invite") ||
    // The no-signup generator. Redirecting this to /login would defeat the
    // entire point of it — it exists so a visitor can get a real SOP before
    // they have an account.
    pathname.startsWith("/try") ||
    pathname.startsWith("/pricing") ||
    pathname.startsWith("/terms") ||
    pathname.startsWith("/privacy") ||
    pathname.startsWith("/refund") ||
    pathname.startsWith("/about") ||
    pathname.startsWith("/docs") ||
    // Public marketing content. These MUST be listed here: without an entry a
    // logged-out visitor is 307'd to /login, which for a search or AI crawler
    // means the page it indexes is the login redirect, not the content. Any new
    // public marketing route needs adding here in the same change that creates
    // it, since the page will otherwise build and typecheck perfectly and still
    // be unreachable.
    pathname.startsWith("/why-sendabrief") ||
    // Exists to be crawled: it is the dated correction page that overwrites
    // stale claims held in search and LLM caches, it is advertised at priority
    // 0.8 in sitemap.ts, and llms.txt tells models to read it first. Shipped
    // 2026-08-21 without this entry, so every crawler got a 307 to /login and
    // the page did the exact opposite of its job.
    pathname.startsWith("/what-changed") ||
    pathname.startsWith("/alternatives") ||
    pathname.startsWith("/best-ai-sop-generators") ||
    pathname.startsWith("/compare") ||
    pathname.startsWith("/solutions") ||
    pathname.startsWith("/industries") ||
    pathname.startsWith("/blog") ||
    pathname.startsWith("/templates") ||
    pathname.startsWith("/tools") ||
    pathname.startsWith("/share") ||
    pathname.startsWith("/embed") ||
    // Pre-existing gap found during verification: the client portal
    // (`client_access_tokens`) and guest task magic links
    // (`guest_task_assignments`) are both documented and built as no-login,
    // token-gated views, but neither was ever added to this allowlist -
    // every unauthenticated visit was silently redirected to /login.
    pathname.startsWith("/client") ||
    pathname.startsWith("/task") ||
    // Local dev harnesses (src/app/dev/*). They exist to exercise screens that
    // are otherwise only reachable behind a session, which is exactly what
    // makes them undebuggable without this. Gated on NODE_ENV rather than
    // trusted to the pages themselves: on a deployed server this whole clause
    // is false, and the pages 404 on their own as well.
    (process.env.NODE_ENV !== "production" && pathname.startsWith("/dev/"));

  if (!user && !isPublicRoute) {
    const url = request.nextUrl.clone();
    const originalPath = `${pathname}${url.search}`;
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("redirect", originalPath);
    return NextResponse.redirect(url);
  }

  if (user && (pathname.startsWith("/login") || pathname.startsWith("/signup"))) {
    const url = request.nextUrl.clone();
    const redirectParam = url.searchParams.get("redirect");
    // Only follow same-origin relative paths (never "//host" or absolute URLs) to avoid an open redirect.
    const isSafeRelativePath = !!redirectParam && redirectParam.startsWith("/") && !redirectParam.startsWith("//");
    if (isSafeRelativePath) {
      const target = new URL(redirectParam, url.origin);
      url.pathname = target.pathname;
      url.search = target.search;
    } else {
      url.pathname = "/dashboard";
      url.search = "";
    }
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}
