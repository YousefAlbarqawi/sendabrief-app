"use client";

import { useState } from "react";
import { TeamsListClient } from "@/features/settings/components/TeamsListClient";
import { TeamClient } from "@/features/settings/components/TeamClient";
import { PendingDraftsList } from "@/features/settings/components/PendingDraftsList";
import { GuestsClient } from "@/features/settings/components/GuestsClient";
import type { TeamListRow } from "@/app/actions/get-teams";
import type { MemberRecord, PendingInvite } from "@/app/actions/get-members";
import type { PendingDraftRow } from "@/app/actions/get-pending-drafts";
import type { GuestMemberRow } from "@/app/actions/get-guest-members";
import styles from "./team.module.css";

type Tab = "teams" | "members" | "approvals" | "guests";

interface TeamAreaTabsProps {
  teams: TeamListRow[];
  members: MemberRecord[];
  pendingInvites: PendingInvite[];
  pendingDrafts: PendingDraftRow[];
  guests: GuestMemberRow[];
  isOwnerOrAdmin: boolean;
  isWorkspaceOwner: boolean;
  currentUserId: string;
  /**
   * False on a plan without teams. The Teams and Members tabs still render as
   * a locked preview; Guests and Approvals are hidden, since both would be
   * permanently empty in a one-person workspace.
   */
  canUseTeams: boolean;
}

export function TeamAreaTabs({
  teams,
  members,
  pendingInvites,
  pendingDrafts,
  guests,
  isOwnerOrAdmin,
  isWorkspaceOwner,
  currentUserId,
  canUseTeams,
}: TeamAreaTabsProps): JSX.Element {
  const [tab, setTab] = useState<Tab>(canUseTeams ? "teams" : "members");
  const noPermissionMemberEmails = members.filter((m) => m.hasNoPermissions).map((m) => m.email);

  return (
    <div>
      <nav className={styles.tabs} aria-label="Team sections">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "teams"}
          className={`${styles.tab} ${tab === "teams" ? styles.tabActive : ""}`}
          onClick={() => setTab("teams")}
        >
          Teams
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "members"}
          className={`${styles.tab} ${tab === "members" ? styles.tabActive : ""}`}
          onClick={() => setTab("members")}
        >
          Members
        </button>
        {canUseTeams && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === "guests"}
            className={`${styles.tab} ${tab === "guests" ? styles.tabActive : ""}`}
            onClick={() => setTab("guests")}
          >
            Guests
          </button>
        )}
        {canUseTeams && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === "approvals"}
            className={`${styles.tab} ${tab === "approvals" ? styles.tabActive : ""}`}
            onClick={() => setTab("approvals")}
          >
            Approvals
            {pendingDrafts.length > 0 && <span className={styles.tabCount}>{pendingDrafts.length}</span>}
          </button>
        )}
      </nav>

      {tab === "teams" ? (
        <TeamsListClient
          teams={teams}
          canManage={isOwnerOrAdmin}
          canUseTeams={canUseTeams}
          noPermissionMemberEmails={noPermissionMemberEmails}
        />
      ) : tab === "members" ? (
        <TeamClient
          members={members}
          pendingInvites={pendingInvites}
          isOwner={isOwnerOrAdmin}
          isWorkspaceOwner={isWorkspaceOwner}
          currentUserId={currentUserId}
          canInviteOnPlan={canUseTeams}
        />
      ) : tab === "guests" ? (
        <GuestsClient guests={guests} />
      ) : (
        <PendingDraftsList
          drafts={pendingDrafts}
          emptyLabel="No procedure edits are waiting for review."
        />
      )}
    </div>
  );
}
