import { redirect } from "next/navigation";
import { Suspense } from "react";
import type { JSX } from "react";
import type { Metadata } from "next";
import { isAdmin } from "@/lib/require-admin";
import { AnalyticsPanel } from "@/features/admin-analytics/components/AnalyticsPanel";
import { getFirstPartyMetrics } from "@/features/admin-analytics/queries";
import { getPostHogMetrics } from "@/features/admin-analytics/posthog-api";
import { getVercelMetrics } from "@/features/admin-analytics/vercel-api";
import { buildInsights } from "@/features/admin-analytics/insights";
import { parseRange } from "@/features/admin-analytics/types";

export const metadata: Metadata = {
  title: "Analytics | Admin",
  robots: { index: false, follow: false },
};

/**
 * Nothing on this page may be served from a cache.
 *
 * On Next 14 an un-annotated `fetch` defaults to `force-cache`, and that default
 * reaches further than it looks: supabase-js issues plain GET requests through
 * the same patched global fetch, so the first-party panels were being read from
 * the Data Cache with no revalidation window and could sit unchanged
 * indefinitely. Only the `head: true` count queries stayed fresh, because Next
 * does not cache HEAD, which is why some numbers moved and others did not.
 *
 * Reading `searchParams` already forces dynamic rendering, but that governs the
 * Full Route Cache, not the Data Cache, so it does not help here.
 *
 * The Vercel and PostHog helpers each pass `cache: "no-store"` of their own.
 * This is the segment-wide floor, so a new data source cannot go stale by
 * forgetting to.
 */
export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

/**
 * Admin analytics.
 *
 * The gate is checked here, inside the data component, before any query runs.
 * It is not delegated to middleware: middleware does not protect server-side
 * data access, and this page reads cross-workspace aggregates with the
 * service-role client, which bypasses RLS entirely. A non-admin must never get
 * as far as a query.
 *
 * Redirects to /dashboard rather than rendering "forbidden", so the existence of
 * the page is not confirmed to a signed-in non-admin.
 */

interface PageProps {
  searchParams: { range?: string };
}

async function AnalyticsData({ searchParams }: PageProps): Promise<JSX.Element> {
  if (!(await isAdmin())) redirect("/dashboard");

  const rangeDays = parseRange(searchParams.range);

  // Independent sources, so fetch concurrently. Each helper contains its own
  // failures and surfaces them as a notice in the panel rather than taking the
  // page down.
  const [metrics, posthog, vercel] = await Promise.all([
    getFirstPartyMetrics(rangeDays),
    getPostHogMetrics(rangeDays),
    getVercelMetrics(rangeDays),
  ]);

  // Explanations are derived from the values just fetched, so they cannot drift
  // out of step with the numbers on screen.
  const insights = buildInsights(metrics, posthog, vercel, rangeDays);

  return (
    <AnalyticsPanel
      metrics={metrics}
      posthog={posthog}
      vercel={vercel}
      insights={insights}
    />
  );
}

export default function AdminAnalyticsPage({
  searchParams,
}: PageProps): JSX.Element {
  return (
    <Suspense
      fallback={
        <p style={{ fontSize: "0.875rem", color: "var(--muted-foreground)" }}>
          Loading analytics…
        </p>
      }
    >
      <AnalyticsData searchParams={searchParams} />
    </Suspense>
  );
}
