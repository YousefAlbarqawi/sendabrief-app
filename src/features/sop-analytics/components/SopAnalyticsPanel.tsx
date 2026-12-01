"use client";

/**
 * Task 22 - SOP Analytics panel (member awareness + acknowledgements)
 *
 * Four-tier member status:
 *   confirmed - acknowledged the current version (green, strong)
 *   stale     - acknowledged an older version (amber, warning)
 *   seen      - viewed but never confirmed (light blue)
 *   unseen    - never opened (grey)
 *
 * Coverage bar is based on confirmed acknowledgements, not raw views.
 */

import { useState, useEffect, useCallback, useMemo } from "react";
import { getSopAnalytics } from "@/app/actions/get-sop-analytics";
import { getRunInsights } from "@/app/actions/get-run-insights";
import { UpgradePrompt } from "@/components/UpgradePrompt";
import type { MemberViewStatus, SopAnalyticsResult } from "@/app/actions/get-sop-analytics";
import type { GetRunInsightsResult } from "@/app/actions/get-run-insights";
import type { PlanTier } from "@/types/supabase";
import { displayName, displayInitials } from "@/lib/display-name";
import styles from "./SopAnalytics.module.css";

// ── Props ──────────────────────────────────────────────────────────────────

interface SopAnalyticsPanelProps {
  sopId: string;
  plan: PlanTier;
}

// ── Helpers ────────────────────────────────────────────────────────────────

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function absoluteDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

function colorFromString(str: string): string {
  const colors = [
    "hsl(221 83% 53%)", "hsl(262 52% 47%)", "hsl(142 60% 33%)",
    "hsl(32 95% 44%)",  "hsl(346 77% 49%)", "hsl(190 90% 35%)",
  ];
  let hash = 0;
  for (let i = 0; i < str.length; i++) hash = str.charCodeAt(i) + ((hash << 5) - hash);
  return colors[Math.abs(hash) % colors.length];
}

// ── Tier badge ─────────────────────────────────────────────────────────────

interface TierBadgeProps {
  member: MemberViewStatus;
}

function TierBadge({ member }: TierBadgeProps): JSX.Element {
  const { tier, acknowledgedAt, seenAt } = member;

  if (tier === "confirmed") {
    return (
      <span className={styles.badgeConfirmed} title={`Confirmed on ${absoluteDate(acknowledgedAt!)}`}>
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="20 6 9 17 4 12" />
        </svg>
        Confirmed
        <span className={styles.badgeWhen}>{relativeTime(acknowledgedAt!)}</span>
      </span>
    );
  }

  if (tier === "stale") {
    return (
      <span className={styles.badgeStale} title={`Confirmed an older version on ${absoluteDate(acknowledgedAt!)}`}>
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
          <line x1="12" y1="9" x2="12" y2="13" />
          <line x1="12" y1="17" x2="12.01" y2="17" />
        </svg>
        Needs re-read
      </span>
    );
  }

  if (tier === "seen") {
    return (
      <span className={styles.badgeSeen} title={`Opened ${absoluteDate(seenAt!)}`}>
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
        Seen
        <span className={styles.badgeWhen}>{relativeTime(seenAt!)}</span>
      </span>
    );
  }

  return (
    <span className={styles.badgeUnseen}>
      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
        <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
        <line x1="1" y1="1" x2="23" y2="23" />
      </svg>
      Not seen
    </span>
  );
}

// ── Member row ─────────────────────────────────────────────────────────────

function MemberRow({ member }: { member: MemberViewStatus }): JSX.Element {
  // Colour stays keyed on email so it survives a name change.
  const bg   = useMemo(() => colorFromString(member.email), [member.email]);
  const abbr = useMemo(() => displayInitials(member.name, member.email), [member.name, member.email]);

  return (
    <div className={styles.memberRow} role="listitem">
      <div className={styles.memberAvatar} style={{ background: bg }} aria-hidden="true">
        {abbr}
      </div>
      <span className={styles.memberEmail}>{displayName(member.name, member.email)}</span>
      <TierBadge member={member} />
    </div>
  );
}

// ── Coverage bar ───────────────────────────────────────────────────────────

interface CoverageBarProps {
  confirmedCount: number;
  staleCount: number;
  totalMembers: number;
}

function CoverageBar({ confirmedCount, staleCount, totalMembers }: CoverageBarProps): JSX.Element {
  const pct       = totalMembers > 0 ? Math.round((confirmedCount / totalMembers) * 100) : 0;
  const stalePct  = totalMembers > 0 ? Math.round((staleCount / totalMembers) * 100) : 0;
  const allSeen   = confirmedCount === totalMembers && totalMembers > 0;
  const hasStale  = staleCount > 0;

  const labelText = (() => {
    if (totalMembers === 0) return "No team members yet";
    if (allSeen) return "All members have confirmed this SOP";
    if (confirmedCount === 0 && staleCount === 0) return "No members have confirmed yet";
    const parts: string[] = [];
    if (confirmedCount > 0) parts.push(`${confirmedCount} confirmed`);
    if (staleCount > 0)     parts.push(`${staleCount} need to re-read`);
    return parts.join(" · ") + ` of ${totalMembers}`;
  })();

  return (
    <div className={styles.coverageSummary}>
      <div className={styles.coverageHeader}>
        <span className={styles.coverageLabel}>{labelText}</span>
        <span className={`${styles.coveragePct} ${allSeen ? styles.coveragePctFull : hasStale ? styles.coveragePctStale : ""}`}>
          {pct}%
        </span>
      </div>
      {/* Stacked progress: confirmed (green) + stale (amber) */}
      <div className={styles.coverageTrack} aria-hidden="true">
        <div className={`${styles.coverageFill} ${allSeen ? styles.coverageFillFull : ""}`} style={{ width: `${pct}%` }} />
        <div className={styles.coverageFillStale} style={{ width: `${stalePct}%`, marginLeft: `${pct}%` }} />
      </div>
    </div>
  );
}

// ── Loading skeleton ────────────────────────────────────────────────────────

function AnalyticsSkeleton(): JSX.Element {
  return (
    <div className={styles.skeleton} aria-busy="true" aria-label="Loading analytics">
      <div className={styles.skeletonCoverage} />
      <div className={styles.skeletonList}>
        {[0, 1, 2].map((i) => <div key={i} className={styles.skeletonRow} />)}
      </div>
    </div>
  );
}

// ── Tier legend ────────────────────────────────────────────────────────────

interface TierLegendProps {
  confirmedCount: number;
  staleCount: number;
  seenCount: number;
  totalMembers: number;
  contentVersion: number;
  onRefresh: () => void;
  isRefreshing: boolean;
}

function TierLegend({ confirmedCount, staleCount, seenCount, totalMembers, contentVersion, onRefresh, isRefreshing }: TierLegendProps): JSX.Element {
  const unseenCount = totalMembers - confirmedCount - staleCount - seenCount;
  return (
    <div className={styles.legendRow}>
      <div className={styles.legendCounts}>
        {confirmedCount > 0 && (
          <span className={`${styles.legendChip} ${styles.legendConfirmed}`}>
            {confirmedCount} confirmed
          </span>
        )}
        {staleCount > 0 && (
          <span className={`${styles.legendChip} ${styles.legendStale}`}>
            {staleCount} needs re-read
          </span>
        )}
        {seenCount > 0 && (
          <span className={`${styles.legendChip} ${styles.legendSeen}`}>
            {seenCount} seen
          </span>
        )}
        {unseenCount > 0 && (
          <span className={`${styles.legendChip} ${styles.legendUnseen}`}>
            {unseenCount} unseen
          </span>
        )}
        <span className={styles.legendVersion} title="Current SOP version">
          v{contentVersion}
        </span>
      </div>
      <button
        type="button"
        className={`${styles.refreshBtn} ${isRefreshing ? styles.refreshBtnSpin : ""}`}
        onClick={onRefresh}
        disabled={isRefreshing}
        aria-label="Refresh analytics"
        title="Refresh"
      >
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="23 4 23 10 17 10" />
          <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
        </svg>
      </button>
    </div>
  );
}

// ── Run completion / drop-off ───────────────────────────────────────────────

function RunCompletion({ result }: { result: GetRunInsightsResult }): JSX.Element | null {
  const totalRuns = result.totalRuns ?? 0;
  if (totalRuns === 0) return null;

  const completedRuns = result.completedRuns ?? 0;
  const pct = Math.round((completedRuns / totalRuns) * 100);
  const dropOff = result.dropOffBySteps ?? [];

  return (
    <div className={styles.coverageSummary}>
      <div className={styles.coverageHeader}>
        <span className={styles.coverageLabel}>
          {completedRuns} of {totalRuns} &ldquo;Start&rdquo; walkthroughs finished
        </span>
        <span className={`${styles.coveragePct} ${pct === 100 ? styles.coveragePctFull : ""}`}>{pct}%</span>
      </div>
      <div className={styles.coverageTrack} aria-hidden="true">
        <div className={`${styles.coverageFill} ${pct === 100 ? styles.coverageFillFull : ""}`} style={{ width: `${pct}%` }} />
      </div>
      {dropOff.length > 0 && (
        <p className={styles.footerHint} style={{ marginTop: "0.625rem" }}>
          Drop-off:{" "}
          {dropOff.map((d, i) => (
            <span key={d.stepsCompleted}>
              {i > 0 && ", "}
              {d.count} stopped after step {d.stepsCompleted}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}

// ── SopAnalyticsPanel ──────────────────────────────────────────────────────

export function SopAnalyticsPanel({ sopId, plan }: SopAnalyticsPanelProps): JSX.Element {
  const [result, setResult]         = useState<SopAnalyticsResult | null>(null);
  const [loading, setLoading]       = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [runResult, setRunResult]   = useState<GetRunInsightsResult | null>(null);

  const fetchAnalytics = useCallback(async (mode: "initial" | "refresh"): Promise<void> => {
    if (mode === "refresh") setRefreshing(true);
    else setLoading(true);
    const data = await getSopAnalytics(sopId);
    setResult(data);
    if (mode === "refresh") setRefreshing(false);
    else setLoading(false);
  }, [sopId]);

  const handleRefresh = useCallback((): void => { void fetchAnalytics("refresh"); }, [fetchAnalytics]);

  useEffect(() => { void fetchAnalytics("initial"); }, [fetchAnalytics]);
  useEffect(() => { void getRunInsights(sopId).then(setRunResult); }, [sopId]);

  // Tier sort order: confirmed → stale → seen → unseen, then alpha within tier
  const TIER_ORDER: Record<string, number> = { confirmed: 0, stale: 1, seen: 2, unseen: 3 };

  const sortedMembers = useMemo(() => {
    if (!result?.members) return [];
    return [...result.members].sort((a, b) => {
      const diff = TIER_ORDER[a.tier] - TIER_ORDER[b.tier];
      return diff !== 0
        ? diff
        : displayName(a.name, a.email).localeCompare(displayName(b.name, b.email));
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result?.members]);

  // Plan gate - before any conditionals that would hide hooks
  const needsUpgrade = plan !== "pro";
  if (needsUpgrade) {
    return (
      <div className={styles.upgradeWrap}>
        <UpgradePrompt feature="sopAnalytics" requiredPlan="pro" />
      </div>
    );
  }

  if (loading) return <AnalyticsSkeleton />;

  if (!result || result.error) {
    return (
      <div className={styles.errorState}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
        <span>
          Could not load analytics.{" "}
          <button type="button" onClick={handleRefresh} className={styles.retryBtn}>Try again</button>
        </span>
      </div>
    );
  }

  // Solo workspace: owner is the only member - prompts them to invite.
  // The coverage bar, tier legend, and run insights are all "how much of the
  // team has read this", so with a team of one they chart the reader against
  // themselves. Only the invite prompt is shown until someone else exists.
  const isSolo = result.totalMembers <= 1;

  if (isSolo) {
    return (
      <div className={styles.panel}>
        <div className={styles.emptyMembers}>
          <p className={styles.emptyMembersText}>Nobody to track yet.</p>
          <p className={styles.emptyMembersSub}>
            Invite teammates from{" "}
            <a href="/dashboard/team" className={styles.emptyMembersLink}>Team</a>
            {" "}to see who has read this SOP and who is still on an older version.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.panel}>
      <CoverageBar
        confirmedCount={result.confirmedCount}
        staleCount={result.staleCount}
        totalMembers={result.totalMembers}
      />

      <TierLegend
        confirmedCount={result.confirmedCount}
        staleCount={result.staleCount}
        seenCount={result.seenCount}
        totalMembers={result.totalMembers}
        contentVersion={result.contentVersion}
        onRefresh={handleRefresh}
        isRefreshing={refreshing}
      />

      {runResult && !runResult.error && <RunCompletion result={runResult} />}

      <div className={styles.memberList} role="list" aria-label="Member acknowledgement status">
        {sortedMembers.map((m) => <MemberRow key={m.userId} member={m} />)}
      </div>

      <p className={styles.footerHint}>
        Views are recorded when a member opens this SOP. Confirmations require clicking &ldquo;Mark as read&rdquo;.
      </p>
    </div>
  );
}

export default SopAnalyticsPanel;
