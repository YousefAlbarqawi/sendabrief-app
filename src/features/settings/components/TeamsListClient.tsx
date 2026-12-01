"use client";

import { useMemo, useState, useCallback } from "react";
import Link from "next/link";
import { Search, Users, FileText, UsersRound, Plus, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SuggestedTeams } from "./SuggestedTeams";
import { LockedAction } from "@/components/LockedAction";
import type { TeamListRow } from "@/app/actions/get-teams";
import styles from "./TeamsList.module.css";

interface TeamsListClientProps {
  teams: TeamListRow[];
  /** Whether the viewer can create/manage teams (owner/admin). Defaults to true. */
  canManage?: boolean;
  /** False when the workspace plan has no teams: controls render locked. */
  canUseTeams?: boolean;
  /** Members/guests with neither API nor client-sharing access granted. Owner/admin only. */
  noPermissionMemberEmails?: string[];
}

export function TeamsListClient({
  teams: initialTeams,
  canManage = true,
  canUseTeams = true,
  noPermissionMemberEmails = [],
}: TeamsListClientProps): JSX.Element {
  const [teams, setTeams] = useState(initialTeams);
  const [query, setQuery] = useState("");
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const handleCreated = useCallback((team: TeamListRow) => {
    setTeams((prev) => [...prev, team]);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return teams;
    return teams.filter(
      (t) => t.name.toLowerCase().includes(q) || (t.description ?? "").toLowerCase().includes(q)
    );
  }, [teams, query]);

  return (
    <div>
      {canManage && noPermissionMemberEmails.length > 0 && !bannerDismissed && (
        <div className={styles.unassignedBanner} role="status">
          <AlertTriangle size={16} className={styles.unassignedBannerIcon} aria-hidden="true" />
          <p className={styles.unassignedBannerText}>
            <strong>
              {noPermissionMemberEmails.length} member{noPermissionMemberEmails.length === 1 ? "" : "s"}
            </strong>{" "}
            {noPermissionMemberEmails.length === 1 ? "doesn't" : "don't"} have API or client-sharing access yet:{" "}
            {noPermissionMemberEmails.join(", ")}. Grant access from their team page if they need it.
          </p>
          <button
            type="button"
            className={styles.unassignedBannerDismiss}
            onClick={() => setBannerDismissed(true)}
            aria-label="Dismiss"
          >
            &times;
          </button>
        </div>
      )}

      <div className={styles.header}>
        <div className={styles.searchWrap}>
          <Search size={15} className={styles.searchIcon} aria-hidden="true" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search teams…"
            className={styles.searchInput}
            aria-label="Search teams"
          />
        </div>
        {canManage && (canUseTeams ? (
          <Button asChild className={styles.createBtn}>
            <Link href="/dashboard/team/teams/new">
              <Plus size={15} strokeWidth={2.5} style={{ marginRight: "0.375rem" }} />
              Create Team
            </Link>
          </Button>
        ) : (
          <LockedAction feature="teams">Create Team</LockedAction>
        ))}
      </div>

      {/* Suggested teams are one-click creators, so they are hidden rather
          than locked: three more dead buttons would be noise next to the one
          locked control that already makes the point. */}
      {canManage && canUseTeams && (
        <SuggestedTeams existingNames={teams.map((t) => t.name)} onCreated={handleCreated} />
      )}

      {teams.length > 0 && (
        <p className={styles.count}>
          {filtered.length} {filtered.length === 1 ? "team" : "teams"}
          {query ? ` matching "${query}"` : ""}
        </p>
      )}

      {teams.length === 0 ? (
        <div className={styles.emptyState}>
          <span className={styles.emptyIconWrap}>
            <UsersRound size={22} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <p className={styles.emptyTitle}>There aren&apos;t any teams yet</p>
          <p className={styles.emptyBody}>
            {canUseTeams
              ? "A team controls which procedures a group of people can see. Pick one above, or create your own to start organizing access."
              : "A team controls which procedures a group of people can see, so Sales never has to scroll past Finance's month-end close. Teams come with Sendabrief Pro."}
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className={styles.emptyState}>
          <span className={styles.emptyIconWrap}>
            <Search size={20} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <p className={styles.emptyTitle}>No teams match &quot;{query}&quot;</p>
        </div>
      ) : (
        <div className={styles.grid}>
          {filtered.map((team) => (
            <Link key={team.id} href={`/dashboard/team/teams/${team.id}`} className={styles.card}>
              <span className={styles.cardIconWrap}>
                <Users size={18} strokeWidth={1.75} aria-hidden="true" />
              </span>
              <p className={styles.cardName}>{team.name}</p>
              <p className={styles.cardDesc}>
                {team.description || "No description"}
              </p>
              <div className={styles.cardMeta}>
                <span className={styles.cardMetaItem}>
                  <Users size={13} aria-hidden="true" />
                  {team.memberCount} {team.memberCount === 1 ? "member" : "members"}
                </span>
                <span className={styles.cardMetaItem}>
                  <FileText size={13} aria-hidden="true" />
                  {team.procedureCount} {team.procedureCount === 1 ? "procedure" : "procedures"}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
