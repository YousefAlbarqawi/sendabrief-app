import { FileText, Plus, Clock, TrendingUp, ArrowUpRight, Search, SearchX, MousePointerClick } from "lucide-react";
import Link from "next/link";
import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { getSops } from "@/app/actions/get-sops";
import { getWorkspace } from "@/app/actions/get-workspace";
import { getPlanLimits } from "@/lib/plan-gates";
import { getMostViewedSops } from "@/app/actions/get-most-viewed-sops";
import type { MostViewedSop, MostViewedSopsResult } from "@/app/actions/get-most-viewed-sops";
import type { SopRow } from "@/app/actions/get-sops";
import type { PlanTier } from "@/types/supabase";
import { getAuthedUser } from "@/lib/require-auth";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { createClient } from "@/lib/supabase/server";
import { getDueForReview } from "@/app/actions/get-due-for-review";
import { getSearchInsights } from "@/app/actions/get-search-insights";
import { NotifyReviewButton } from "@/features/dashboard/components/NotifyReviewButton";
import { VerificationDueBanner } from "@/components/VerificationDueBanner";
import { ClaimAnonDraft } from "@/features/dashboard/components/ClaimAnonDraft";
import FirstRunChecklist from "@/features/onboarding/components/FirstRunChecklist";
import ResumeCard from "@/features/onboarding/components/ResumeCard";
import { resolveFirstRunSurface } from "@/features/onboarding/first-run";
import { parseRole, suggestionsForRole } from "@/features/onboarding/roles";
import { displayName } from "@/lib/display-name";
import styles from "./dashboard.module.css";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false, follow: false } };

const INPUT_TYPE_LABELS: Record<SopRow["input_type"], string> = {
  transcript: "Transcript",
  audio: "Voice Note",
  chat: "Chat",
  mixed: "Multiple Sources",
  manual: "Manual",
  document: "Document",
  screen_recording: "Screen Recording",
  text: "Text",
  meeting: "Meeting",
};

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}): Promise<JSX.Element> {
  const params = await searchParams;
  const showWelcome = params.welcome === "1";

  const [{ sops = [] }, { workspace }] = await Promise.all([getSops(), getWorkspace()]);
  const plan: PlanTier = workspace?.plan ?? "free";
  const hasSopAnalytics = getPlanLimits(plan).sopAnalytics;

  const user = await getAuthedUser();
  const supabase = await createClient();
  const workspaceId = user ? await getActiveWorkspaceId(supabase, user.id) : null;
  const ctx = user && workspaceId ? await getMemberContext(workspaceId, user.id) : null;
  const canCreateSop = !!ctx?.isAccountWideViewer;

  const limits = getPlanLimits(plan);
  const atSopLimit =
    limits.maxSops !== "unlimited" &&
    (workspace?.total_sops_created ?? 0) >= limits.maxSops;

  const coverageResult: MostViewedSopsResult | null = hasSopAnalytics ? await getMostViewedSops() : null;
  const coverageSops: MostViewedSop[] = coverageResult?.sops ?? [];
  const totalMembers: number = coverageResult?.totalMembers ?? 0;

  const dueForReviewResult = await getDueForReview();
  const dueForReview = dueForReviewResult.sops ?? [];
  const myDueForReview = ctx?.isOwnerOrAdmin
    ? (await getDueForReview({ onlyMine: true })).sops ?? []
    : dueForReview;

  const searchInsights = hasSopAnalytics && ctx?.isOwnerOrAdmin ? await getSearchInsights() : null;

  const totalSops = sops.length;
  const recentSops = sops.slice(0, 5);

  const oneWeekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const thisWeekCount = sops.filter(
    (s) => new Date(s.created_at).getTime() > oneWeekAgo
  ).length;

  const lastUpdatedSop = sops[0] ?? null;

  // First-run prompting. Resolved in one helper because the branches (owner,
  // creator role, has SOPs, started, dismissed) interact, and the bad outcome
  // is showing a beginner's checklist to an established user.
  const firstRun = workspace
    ? resolveFirstRunSurface({
        workspace,
        userId: user?.id ?? "",
        sops,
        canCreateSops: canCreateSop,
      })
    : { kind: "none" as const };

  const firstName = displayName(
    (user?.user_metadata?.full_name as string | undefined) ?? null,
    user?.email
  ).split(" ")[0];

  // The empty state names processes from the function they told us they run.
  // If the answer changed nothing here, the question should not have been asked.
  const emptyStateSuggestions = suggestionsForRole(
    parseRole(workspace?.onboarding_role)
  ).slice(0, 3);

  return (
    <div className={styles.page}>
      {/* Claims a SOP generated on /try before this account existed. Renders
          nothing when there's no parked draft. */}
      <ClaimAnonDraft />
      {showWelcome && workspace && (
        <div className={styles.welcomeBanner}>
          <span>Welcome to <strong>{workspace.name}</strong>! You&apos;ve joined the workspace successfully.</span>
        </div>
      )}
      <VerificationDueBanner sops={myDueForReview} />
      {firstRun.kind === "resume" && (
        <ResumeCard processLabel={firstRun.processLabel} gap={firstRun.gap} />
      )}
      {firstRun.kind === "checklist" && (
        <FirstRunChecklist items={firstRun.items} firstName={firstName} />
      )}
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.pageTitle}>Dashboard</h1>
          <p className={styles.pageSubtitle}>Overview of your SOP library</p>
        </div>
        {canCreateSop &&
          (atSopLimit ? (
            <Link
              href="/dashboard/sops/new"
              className={styles.limitedNewBtn}
              title={`Free plan limit: ${limits.maxSops} SOPs. Upgrade to add more.`}
            >
              <Plus style={{ marginRight: "0.375rem", width: "1rem", height: "1rem" }} />
              New SOP
            </Link>
          ) : (
            <Button asChild>
              <Link href="/dashboard/sops/new">
                <Plus style={{ marginRight: "0.375rem", width: "1rem", height: "1rem" }} />
                New SOP
              </Link>
            </Button>
          ))}
      </div>

      {/* Stat cards */}
      <div className={styles.statGrid}>
        <StatCard
          title="Total SOPs"
          value={String(totalSops)}
          icon={FileText}
          description={totalSops === 1 ? "1 SOP in your library" : `${totalSops} SOPs in your library`}
          href="/dashboard/sops"
        />
        <StatCard
          title="This week"
          value={String(thisWeekCount)}
          icon={TrendingUp}
          description={
            thisWeekCount === 0
              ? "No new SOPs in the last 7 days"
              : thisWeekCount === 1
              ? "1 SOP created in the last 7 days"
              : `${thisWeekCount} SOPs created in the last 7 days`
          }
        />
        <StatCard
          title="Last updated"
          // Pre-existing: this rendered a bare "," as the value for an empty
          // library, which reads as a rendering fault on the very first screen
          // a new user sees.
          value={lastUpdatedSop ? relativeTime(lastUpdatedSop.updated_at) : "None"}
          icon={Clock}
          description={
            lastUpdatedSop
              ? lastUpdatedSop.title
              : "No activity yet"
          }
        />
      </div>

      {/* Empty state */}
      {totalSops === 0 && (
        <div className={styles.emptyCard}>
          <div className={styles.emptyBody}>
            <div className={styles.emptyIconWrap}>
              <FileText className={styles.emptyIcon} />
            </div>
            <div>
              <p className={styles.emptyTitle}>Nothing written down yet</p>
              <p className={styles.emptyText}>
                {canCreateSop
                  ? "Describe a process in a sentence, upload something you already have, or click through it on screen. You get a full draft to edit, not a blank page."
                  : "Ask your workspace owner, a Manager, or an Editor to create your first SOP."}
              </p>
            </div>
            {canCreateSop && (
              <>
                <Button asChild>
                  <Link href="/dashboard/sops/new">
                    <Plus style={{ marginRight: "0.375rem", width: "1rem", height: "1rem" }} />
                    Write your first SOP
                  </Link>
                </Button>
                {/* Named processes beat an abstract prompt: a person staring at
                    an empty library is usually stuck on what to write, not on
                    how. These come from the function they picked at signup. */}
                <div className={styles.emptySuggestions}>
                  <span className={styles.emptySuggestionsLabel}>Common places to start</span>
                  <div className={styles.emptySuggestionsRow}>
                    {emptyStateSuggestions.map((s) => (
                      <Link
                        key={s.id}
                        href={`/dashboard/sops/new/text?prompt=${encodeURIComponent(
                          `Write a standard operating procedure for: ${s.title}. It runs when: ${s.trigger}`
                        )}`}
                        className={styles.emptySuggestion}
                      >
                        {s.title}
                      </Link>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Recent activity */}
      {totalSops > 0 && (
        <div className={styles.section}>
          <h2 className={styles.sectionTitle}>Recent activity</h2>
          <div className={styles.activityList}>
            {recentSops.map((sop) => (
              <Link key={sop.id} href={`/dashboard/sops/${sop.id}`} className={styles.activityItem}>
                <span className={styles.activityItemTitle}>{sop.title}</span>
                <div className={styles.activityItemMeta}>
                  <span className={styles.activitySteps}>
                    {sop.steps.length} step{sop.steps.length !== 1 ? "s" : ""}
                  </span>
                  <span className={styles.activityBadge}>
                    {INPUT_TYPE_LABELS[sop.input_type]}
                  </span>
                  <span
                    className={styles.activityDate}
                    title={new Date(sop.updated_at).toLocaleString()}
                  >
                    {relativeTime(sop.updated_at)}
                  </span>
                </div>
              </Link>
            ))}
          </div>
          {totalSops > 5 && (
            <Link href="/dashboard/sops" className={styles.viewAll}>
              View all {totalSops} SOPs →
            </Link>
          )}
        </div>
      )}

      {/* Due for review */}
      {dueForReview.length > 0 && (
        <div className={styles.section}>
          <h2 className={styles.sectionTitle}>Due for review</h2>
          <p className={styles.sectionSubtitle}>
            {ctx?.isOwnerOrAdmin
              ? "SOPs whose scheduled re-verification has come due, across the workspace."
              : "SOPs assigned to you for scheduled re-verification."}
          </p>
          {ctx?.isOwnerOrAdmin && <NotifyReviewButton />}
          <div className={styles.activityList}>
            {dueForReview.map((sop) => (
              <Link key={sop.id} href={`/dashboard/sops/${sop.id}`} className={styles.activityItem}>
                <span className={styles.activityItemTitle}>{sop.title}</span>
                <div className={styles.activityItemMeta}>
                  {sop.assignedVerifierLabel && (
                    <span className={styles.activityBadge}>{sop.assignedVerifierLabel}</span>
                  )}
                  <span
                    className={styles.activityDate}
                    title={new Date(sop.reviewDueAt).toLocaleString()}
                  >
                    due {relativeTime(sop.reviewDueAt)}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Search insights, Pro admin only */}
      {searchInsights && !searchInsights.error && (searchInsights.totalSearches ?? 0) > 0 && (
        <div className={styles.section}>
          <h2 className={styles.sectionTitle}>Search insights</h2>
          <p className={styles.sectionSubtitle}>
            How your team searched the SOP library over the last 30 days, use this to spot documentation gaps and SOPs that are hard to find.
          </p>
          <div className={styles.statGrid}>
            <StatCard
              title="Total searches"
              value={String(searchInsights.totalSearches)}
              icon={Search}
              description="Searches run in the library (rapid keystrokes while typing count as one)"
            />
            <StatCard
              title="Zero results"
              value={String(searchInsights.zeroResultCount)}
              icon={SearchX}
              description="Matched no SOP at all, likely missing documentation"
            />
            <StatCard
              title="No click"
              value={String(searchInsights.noClickCount)}
              icon={MousePointerClick}
              description="Returned results, but nobody opened one; the right SOP may be hard to find or unclearly titled"
            />
          </div>
          {searchInsights.topZeroResultQueries && searchInsights.topZeroResultQueries.length > 0 && (
            <>
              <h3 className={styles.listLabel}>Most common searches with no results</h3>
              <p className={styles.sectionHint}>
                Nobody found an SOP for these queries. Consider writing one, or retitling/tagging an existing SOP to match how people search for it.
              </p>
              <div className={styles.activityList}>
                {searchInsights.topZeroResultQueries.map((q) => (
                  <div key={q.query} className={styles.activityItem}>
                    <span className={styles.activityItemTitle}>&quot;{q.query}&quot;</span>
                    <div className={styles.activityItemMeta}>
                      <span className={styles.activityBadge}>{q.count} search{q.count === 1 ? "" : "es"}</span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* SOP coverage, Pro only */}
      {hasSopAnalytics && coverageSops.length > 0 && totalMembers > 1 && (
        <div className={styles.section}>
          <h2 className={styles.sectionTitle}>SOP coverage</h2>
          <p className={styles.sectionSubtitle}>Who has confirmed the current version of each SOP</p>
          <div className={styles.coverageList}>
            {coverageSops.map((sop) => {
              const confirmedPct = totalMembers > 0
                ? Math.round((sop.confirmedCount / totalMembers) * 100)
                : 0;
              const stalePct = totalMembers > 0
                ? Math.round((sop.staleCount / totalMembers) * 100)
                : 0;
              const allConfirmed = sop.confirmedCount === totalMembers;
              const hasStale = sop.staleCount > 0;

              const statLabel = (() => {
                if (allConfirmed) return `${sop.confirmedCount}/${totalMembers}`;
                const parts: string[] = [];
                if (sop.confirmedCount > 0) parts.push(`${sop.confirmedCount} confirmed`);
                if (sop.staleCount > 0) parts.push(`${sop.staleCount} need re-read`);
                if (parts.length === 0) return `0/${totalMembers}`;
                return parts.join(" · ");
              })();

              return (
                <Link
                  key={sop.id}
                  href={`/dashboard/sops/${sop.id}`}
                  className={`${styles.coverageItem} ${hasStale && !allConfirmed ? styles.coverageItemStale : ""}`}
                >
                  <div className={styles.coverageItemTop}>
                    <span className={styles.coverageItemTitle}>{sop.title}</span>
                    <span className={`${styles.coverageItemStat} ${allConfirmed ? styles.coverageItemStatFull : hasStale ? styles.coverageItemStatStale : ""}`}>
                      {statLabel}
                    </span>
                  </div>
                  <div className={styles.coverageItemTrack} aria-hidden="true">
                    <div
                      className={`${styles.coverageItemFill} ${allConfirmed ? styles.coverageItemFillFull : ""}`}
                      style={{ width: `${confirmedPct}%` }}
                    />
                    {stalePct > 0 && (
                      <div
                        className={styles.coverageItemFillStale}
                        style={{ width: `${stalePct}%`, left: `${confirmedPct}%` }}
                      />
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

interface StatCardProps {
  title: string;
  value: string;
  icon: React.ElementType;
  description: string;
  href?: string;
}

function StatCard({ title, value, icon: Icon, description, href }: StatCardProps): JSX.Element {
  return (
    <div className={styles.statCard}>
      <div className={styles.statHead}>
        <span className={styles.statLabel}>{title}</span>
        <div className={styles.statIconWrap}>
          <Icon className={styles.statIcon} />
          {href && (
            <Link href={href} className={styles.statArrow} aria-label={`View ${title}`}>
              <ArrowUpRight style={{ width: "0.875rem", height: "0.875rem" }} />
            </Link>
          )}
        </div>
      </div>
      <div className={styles.statBody}>
        <p className={styles.statValue}>{value}</p>
        <p className={styles.statDesc}>{description}</p>
      </div>
    </div>
  );
}
