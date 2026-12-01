/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  compress: true,
  // Required by the PostHog proxy in `rewrites()` below. Next.js otherwise
  // 308-redirects trailing-slash variants of the proxied paths, which the
  // PostHog client sees as a failed request rather than following.
  skipTrailingSlashRedirect: true,
  // `node-pptx-parser` (document upload input) pulls in `unzipper`, which has
  // an optional, never-actually-used `require("@aws-sdk/client-s3")` for its
  // S3-source feature. Webpack tries to statically resolve it anyway.
  // Treating it as a server-external package skips bundling it (it runs fine
  // as a plain Node `require` at runtime in the Server Action), so we don't
  // need to install the unused AWS SDK just to satisfy the bundler.
  //
  // `pdfjs-dist` needs the same treatment: at runtime it dynamically imports
  // its sibling `pdf.worker.mjs` file to set up a fallback worker, but
  // webpack only bundles the entry module into `.next/server/vendor-chunks/`
  // and leaves the worker file behind, so that dynamic import 404s. Marking
  // it external makes it a plain `require` from `node_modules` at runtime,
  // where the worker file sits right next to it.
  //
  // `mammoth` (docx parsing) pulls in `jszip`, which decompresses each zip
  // entry asynchronously across multiple event-loop ticks via `setImmediate`
  // (its `FlateWorker`/`DataWorker` chunked inflate). Under Turbopack's
  // bundled/transpiled module this chunked processing corrupts output for
  // larger entries specifically - reproduced locally: a docx's small parts
  // (images, settings.xml) decompressed fine while its biggest XML parts
  // (document.xml, styles.xml, numbering.xml) threw jszip's "uncompressed
  // data size mismatch" every time, even though the input bytes were
  // verified byte-identical to the source file all the way through Storage
  // upload/download. Requiring it unbundled via plain Node `require` (as
  // this same option already does for unzipper/node-pptx-parser/pdfjs-dist)
  // avoids the bundler entirely.
  // `@napi-rs/canvas` is a native `.node` addon, which webpack cannot bundle
  // at all. It is here because `src/lib/document-parsers/pdf.ts` imports it
  // directly to polyfill `DOMMatrix` before loading pdfjs-dist - read the
  // comment on `installPdfDomGlobals` there before removing either.
  experimental: {
    serverComponentsExternalPackages: [
      "unzipper",
      "node-pptx-parser",
      "pdfjs-dist",
      "@napi-rs/canvas",
      "mammoth",
      "jszip",
    ],
    // Force the PDF runtime files into the deployed serverless functions.
    //
    // Marking a package external stops webpack bundling it, but the deploy
    // still only ships what the file tracer statically found, and the tracer
    // finds almost nothing here: verified by reading
    // `.next/server/app/api/anon/document/route.js.nft.json` after a build,
    // where all of `pdfjs-dist` traced to the single file `pdf.mjs` and
    // `@napi-rs/canvas` did not appear at all. Everything below is loaded in
    // a way the tracer cannot see:
    //
    //  - `@napi-rs/canvas` is a native addon whose real binary lives in a
    //    separate per-platform package (`@napi-rs/canvas-linux-x64-gnu` on
    //    Vercel) picked at runtime. Without it there is no `DOMMatrix`, and
    //    pdf.mjs throws "DOMMatrix is not defined" while merely being
    //    imported. This was the production-only PDF upload failure.
    //  - `standard_fonts/` is read from disk by path at runtime (see
    //    STANDARD_FONT_DATA_URL in src/lib/document-parsers/pdf.ts).
    //  - `pdf.worker.mjs` is a dynamic import from pdf.mjs's own directory.
    //
    // The `canvas*` glob matches every platform package, but npm only
    // installs the one matching the build machine, so this costs one binary,
    // not ten. Both document routes need identical treatment; they are the
    // only two entry points that parse an uploaded file.
    outputFileTracingIncludes: {
      "/api/sops/document": [
        "./node_modules/@napi-rs/canvas*/**",
        "./node_modules/pdfjs-dist/legacy/build/**",
        "./node_modules/pdfjs-dist/standard_fonts/**",
      ],
      "/api/anon/document": [
        "./node_modules/@napi-rs/canvas*/**",
        "./node_modules/pdfjs-dist/legacy/build/**",
        "./node_modules/pdfjs-dist/standard_fonts/**",
      ],
    },
  },
  images: {
    remotePatterns: [],
    formats: ["image/avif", "image/webp"],
  },
  // The standalone SEO/content surface (blog, comparisons, industries,
  // solutions, use-cases, ROI calculator and the one-off landing pages) was
  // retired in ba176e4. Those URLs had inbound links and index coverage, so
  // they 301 to the page that now carries that message instead of 404ing.
  //
  // IMPORTANT when rebuilding any of this content: remove the route from this
  // list in the same change that adds the page, or the redirect silently wins
  // and the new page is unreachable in production while still building and
  // typechecking cleanly. `/alternatives` and `/compare/:slug` were rebuilt
  // and removed from the list for exactly that reason.
  async redirects() {
    const toHome = [
      // "/best-ai-sop-generators" was removed from this list on 2026-08-08 and
      // rebuilt as a real page. It was the single biggest entry point on the
      // site, 63 visitors in 30 days and effectively all from search, and this
      // redirect was sending every one of them to a homepage that answers a
      // different question than the one they typed.
      // "/process-documentation-software", "/stop-writing-sops",
      // "/use-cases/agency" and "/use-cases/operations" were moved out of this
      // array on 2026-08-22 into `toTopical` below. See the note there.
      //
      // "/use-cases" deliberately stays. page-tasks.md R2 proposed sending it
      // to /solutions or /industries, and the measured queries overrule that:
      // 47 of its 71 impressions are the brand query "sendabrief" at position
      // 5.7 (Search Console, 90 days to 2026-08-20). A brand search belongs on
      // the homepage. The topical argument does not apply to a URL Google is
      // treating as a brand result.
      "/free/transcript-to-sop",
      "/use-cases",
      "/use-cases/:slug",
    ];

    /**
     * Retired URLs that had a topic, sent to the live page that carries it.
     *
     * Added 2026-08-22. All four were in `toHome`, and redirecting a topical
     * page to the homepage tells Google the topic has no home: the homepage
     * discards the signal where a relevant target transfers it. Same reasoning
     * that moved /ai-sop-generator off /try in seo-tasks TASK 1.
     *
     * Order matters. These are spread ahead of `toHome` in the return below,
     * because "/use-cases/:slug" would otherwise match "/use-cases/agency"
     * first and send it home, and the build would still pass.
     *
     * Figures are Search Console, 90 days to 2026-08-20.
     */
    const toTopical = [
      // 49 impressions at position 50.3, on "process recording software" (10,
      // 65.5), "process documentation software" (9, 80.2) and "procedure
      // documentation software" (7, 63.3). "process documentation" is 1,600/mo
      // at KD 4 (DataForSEO 2026-08-20) and this is the page we have on
      // exactly that, sitting at 4 impressions and position 51.5, so it is the
      // one that needs the signal.
      //
      // Caveat worth re-reading on 2026-11-20: 26 of those 49 impressions end
      // in the word "software", which is product intent an explainer post
      // cannot serve. /best-ai-sop-generators is the software page and would
      // serve them better, but it is mid-climb until 2026-10-03 and already
      // absorbing the 1,960 impressions of /ai-sop-generator, so piling a
      // second redirect on it now would muddy that measurement. If the software
      // intent has not stuck here by 2026-11-20, repoint it there.
      ["/process-documentation-software", "/blog/process-documentation-best-practices"],
      // 30 impressions at 37.6. The page argued you should not have to sit down
      // and write SOPs, which is what /try lets someone do without an account.
      ["/stop-writing-sops", "/try"],
      // 31 impressions at 53.9. /industries/marketing-agencies is the live
      // equivalent and holds 47 impressions at 48.6.
      ["/use-cases/agency", "/industries/marketing-agencies"],
      // 19 impressions at 32.7, no query-level rows survive anonymization.
      // /solutions is the hub that replaced the use-case surface.
      ["/use-cases/operations", "/solutions"],
      // R1: this one was a 404, not a redirect, on a URL Google still indexes
      // with 10 impressions at position 52.5. A 404 on an indexed URL throws
      // away whatever equity it had. The industry page was never rebuilt, so
      // the hub is the honest destination rather than a page that does not
      // exist.
      ["/industries/real-estate", "/industries"],
    ];

    /**
     * Per-slug redirects for URLs that were live before this rebuild.
     *
     * These are NOT covered by the blanket entries above, because `/compare/:slug`,
     * `/solutions/:slug`, and `/blog/:slug` had to be removed from that list so the
     * rebuilt pages at those paths could work. Removing them orphaned every old
     * slug, which would 404 on deploy and throw away whatever equity it had.
     *
     * Discovered by diffing the live sitemap against the new one, not from the
     * commit message. Each destination is the closest honest equivalent:
     *
     *  - Meeting-platform pages (zoom, teams, meet, transcript, loom) all map to
     *    the meeting-recording page, which is the real capability they described.
     *  - Chat pages (whatsapp, slack) have NO equivalent, because that input never
     *    existed in the shipped product. They go to the solutions hub rather than
     *    to a page that would imply the feature exists.
     *  - Competitor pages for tools we no longer compare against (Otter,
     *    Fireflies, Fathom, Notion, ChatGPT, Process Street) go to the
     *    alternatives hub, which is a genuine answer to "how do you compare".
     */
    const oldSlugs = [
      // Short shortcut for the admin index, which lives inside the dashboard
      // shell so it keeps the sidebar and header. The sidebar links straight to
      // the canonical path; this only exists so typing /admin works.
      ["/admin", "/dashboard/admin"],
      // Repointed 2026-08-22. The comment that stood here argued that the
      // singular "ai sop generator" is someone looking for the tool rather than
      // a comparison, so /try served it better. Measurement does not support
      // that. This retired path still holds 1,960 impressions; /try holds 55;
      // and /best-ai-sop-generators is the page that actually ranks for these
      // queries at 2,036 impressions and average position 72.9 (Search Console,
      // 90 days to 2026-08-20). The two were also splitting the same terms
      // between them: "ai sop generator" 210 impressions across both for 0
      // clicks, "sop builder" 220, "sop generator" 155, "sop creator" 134,
      // "sop maker" 115. Send the accumulated relevance to the page that earns
      // the impressions rather than to the one that does not.
      ["/ai-sop-generator", "/best-ai-sop-generators"],
      // Search Console (2026-08-13): 457 impressions, position 60.7, still
      // indexed under the old URL. "/blog/what-is-an-sop" is the live page
      // answering the same query and already ranks better (position 33.3),
      // so send the old URL's equity there instead of home.
      ["/what-is-an-sop", "/blog/what-is-an-sop"],
      // Meeting inputs: a real equivalent exists.
      ["/solutions/zoom-to-sop", "/solutions/meeting-recording-to-sop"],
      ["/solutions/teams-to-sop", "/solutions/meeting-recording-to-sop"],
      ["/solutions/google-meet-to-sop", "/solutions/meeting-recording-to-sop"],
      ["/solutions/transcript-to-sop", "/solutions/meeting-recording-to-sop"],
      ["/solutions/loom-to-sop", "/solutions/meeting-recording-to-sop"],
      // Voice is part of the describe-it input.
      ["/solutions/voice-note-to-sop", "/solutions/describe-a-process-to-sop"],
      // Chat inputs never shipped. No equivalent page; send to the hub.
      ["/solutions/whatsapp-to-sop", "/solutions"],
      ["/solutions/slack-to-sop", "/solutions"],
      // Competitors we no longer profile individually.
      ["/compare/sendabrief-vs-otter", "/alternatives"],
      ["/compare/sendabrief-vs-fireflies", "/alternatives"],
      ["/compare/sendabrief-vs-fathom", "/alternatives"],
      ["/compare/sendabrief-vs-loom-ai", "/alternatives"],
      ["/compare/sendabrief-vs-notion", "/alternatives"],
      ["/compare/sendabrief-vs-notion-ai", "/alternatives"],
      ["/compare/sendabrief-vs-chatgpt", "/alternatives"],
      // "/compare/sendabrief-vs-process-street" was removed from this list on
      // 2026-08-15 and rebuilt as a real page, for the same reason as
      // tango-vs-scribe below: the redirect was sending a specific comparison
      // query to a hub that does not answer it. Process Street now publishes no
      // pricing at all (contact sales on all three tiers, verified in a
      // rendered browser on 2026-08-15), which is exactly the kind of thing
      // someone comparing the two is searching for and cannot find on the
      // vendor's own site.
      // "/compare/tango-vs-scribe" was removed from this list on 2026-08-08 and
      // rebuilt as a real page. Search Console showed it averaging position 49.2
      // on "tango vs scribe", the second-best non-brand position on the site,
      // while being redirected away to a hub that does not answer that query.
      // Old posts with direct successors.
      ["/blog/how-to-create-an-sop", "/blog/how-to-write-an-sop"],
      ["/blog/how-to-turn-zoom-recording-into-sop", "/solutions/meeting-recording-to-sop"],
      // The old "7-step framework" post maps onto the new 7-part format tool.
      ["/blog/sop-template-7-step-framework", "/tools/sop-format"],
    ];

    return [
      // Ahead of `toHome`, so "/use-cases/agency" is not swallowed by the
      // "/use-cases/:slug" wildcard below it.
      ...toTopical.map(([source, destination]) => ({ source, destination, permanent: true })),
      ...toHome.map((source) => ({ source, destination: "/", permanent: true })),
      ...oldSlugs.map(([source, destination]) => ({ source, destination, permanent: true })),
      { source: "/sop-roi-calculator", destination: "/pricing", permanent: true },
      // The old comparison hub lived at /compare with no page of its own at
      // that path now, so point it at the rebuilt hub rather than home.
      { source: "/compare", destination: "/alternatives", permanent: true },
    ];
  },

  /**
   * First-party proxy for PostHog.
   *
   * PostHog's own domains are on EasyPrivacy, which is on by default in uBlock
   * Origin, AdGuard and Brave, so both the script and the ingestion POSTs are
   * blocked for a meaningful share of visitors. Serving both from this origin
   * leaves no third-party domain for a domain-based filter to match.
   *
   * The path is deliberately not `/ingest`, `/analytics`, `/track` or
   * `/collect`: those are themselves on filter lists now, so the obvious names
   * defeat the point. `/sb-m` is boring and app-specific. If it ever starts
   * getting filtered, changing it here and in NEXT_PUBLIC_POSTHOG_HOST is the
   * whole fix.
   *
   * Two things this depends on and that will break silently if changed:
   *
   *  - `skipTrailingSlashRedirect` below. Without it Next.js 308-redirects some
   *    of PostHog's paths and the client treats that as a failed request.
   *  - The asset host is a *different* domain from the ingestion host
   *    (`eu-assets` vs `eu`), so the `/static/` rule must come first. If the
   *    catch-all matched first, array.js would 404 and nothing would load.
   *
   * These are `afterFiles` (the default for a plain array), so a real route at
   * the same path would still win. Nothing lives at /sb-m, which is the point.
   */
  async rewrites() {
    return [
      { source: "/sb-m/static/:path*", destination: "https://eu-assets.i.posthog.com/static/:path*" },
      { source: "/sb-m/:path*", destination: "https://eu.i.posthog.com/:path*" },
    ];
  },

  async headers() {
    return [
      {
        // NOTE: /embed/* also matches this and gets these headers from
        // Next.js's static header config, in addition to whatever
        // middleware.ts sets. See middleware.ts for why the override lives
        // there instead of a second, path-scoped entry here.
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          // Force HTTPS for 2 years incl. subdomains (safe: site is HTTPS-only).
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          // Lock down powerful features. Microphone is allowed same-origin for
          // the in-app voice recorder; everything else is denied.
          {
            key: "Permissions-Policy",
            value: "camera=(), geolocation=(), microphone=(self), payment=(), usb=(), interest-cohort=()",
          },
          // Conservative CSP: blocks clickjacking, <base> hijacking and plugin
          // (object/embed) injection without constraining scripts/styles, so it
          // can't break the app. Tighten to a nonce-based script-src later.
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'",
          },
        ],
      },
      {
        source: "/sitemap.xml",
        headers: [
          { key: "Cache-Control", value: "public, max-age=3600, s-maxage=3600" },
        ],
      },
      {
        source: "/robots.txt",
        headers: [
          { key: "Cache-Control", value: "public, max-age=3600, s-maxage=3600" },
        ],
      },
    ];
  },
};

export default nextConfig;
