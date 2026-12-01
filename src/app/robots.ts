import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/share/"],
        disallow: [
          "/dashboard/",
          "/api/",
          "/auth/",
          "/no-workspace/",
          "/invite/",
          "/reset-password/",
          "/update-password/",
          "/client/",
          "/task/",
          "/embed/",
          "/claim",
        ],
      },
      {
        userAgent: [
          "GPTBot",
          "ChatGPT-User",
          "OAI-SearchBot",
          "anthropic-ai",
          "Claude-Web",
          "ClaudeBot",
          "PerplexityBot",
          "Perplexity-User",
          "Google-Extended",
          "Applebot-Extended",
          "CCBot",
        ],
        allow: "/",
      },
    ],
    sitemap: "https://sendabrief.com/sitemap.xml",
    // No `host` directive. Search Console reported one issue against every
    // robots.txt variant it fetched, and `Host` is the only non-standard line in
    // the file: it is a Yandex extension, and Google's parser supports only
    // user-agent, allow, disallow, and sitemap. It was doing nothing except
    // generating that warning. The canonical host is already declared where it
    // actually counts, in the per-page canonical tags and the sitemap.
  };
}
