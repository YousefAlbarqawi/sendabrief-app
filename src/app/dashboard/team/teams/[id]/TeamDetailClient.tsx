"use client";

import { useState, useCallback, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { X, FileText, Loader2, Mail, Link2, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { updateTeam } from "@/app/actions/update-team";
import { deleteTeam } from "@/app/actions/delete-team";
import { addTeamMember } from "@/app/actions/add-team-member";
import { removeTeamMember } from "@/app/actions/remove-team-member";
import { addTeamSop } from "@/app/actions/add-team-sop";
import { addTeamSops } from "@/app/actions/add-team-sops";
import { getTeamLinkGaps, type TeamLinkGap } from "@/app/actions/get-team-link-gaps";
import { removeTeamSop } from "@/app/actions/remove-team-sop";
import { updateTeamMemberRole } from "@/app/actions/update-team-member-role";
import { cancelInvite } from "@/app/actions/remove-member";
import { getTeam } from "@/app/actions/get-team";
import type { TeamDetail } from "@/app/actions/get-team";
import type { MemberRecord, PendingInvite } from "@/app/actions/get-members";
import type { SopRow } from "@/app/actions/get-sops";
import type { InviteTeamMemberResult } from "@/app/actions/invite-team-member";
import type { TeamMemberRole } from "@/types/supabase";
import { PendingDraftsList } from "@/features/settings/components/PendingDraftsList";
import AddMemberModal from "./AddMemberModal";
import { displayName, displayInitials } from "@/lib/display-name";
import styles from "./team-detail.module.css";

type Tab = "members" | "procedures";

/**
 * Keyed on email rather than the display label so a person's colour stays put
 * when they set or change their name.
 */
function avatarColor(email: string): string {
  const colors = ["#6366f1", "#8b5cf6", "#ec4899", "#f59e0b", "#10b981", "#3b82f6", "#ef4444", "#14b8a6"];
  let hash = 0;
  for (let i = 0; i < email.length; i++) hash = email.charCodeAt(i) + ((hash << 5) - hash);
  return colors[Math.abs(hash) % colors.length];
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

interface TeamDetailClientProps {
  team: TeamDetail;
  workspaceMembers: MemberRecord[];
  workspaceSops: SopRow[];
}

export default function TeamDetailClient({
  team: initialTeam,
  workspaceMembers,
  workspaceSops,
}: TeamDetailClientProps): JSX.Element {
  const router = useRouter();
  const [team, setTeam] = useState(initialTeam);
  const [tab, setTab] = useState<Tab>("members");
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [addingMember, setAddingMember] = useState(false);
  const [addingSop, setAddingSop] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [showAddMemberModal, setShowAddMemberModal] = useState(false);
  const [savingPermUserId, setSavingPermUserId] = useState<string | null>(null);
  const [permError, setPermError] = useState<string | null>(null);
  const [pendingInvites, setPendingInvites] = useState<PendingInvite[]>(initialTeam.pendingInvites);
  const [cancellingInviteId, setCancellingInviteId] = useState<string | null>(null);
  const [copiedInviteId, setCopiedInviteId] = useState<string | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const availableMembers = useMemo(
    () => workspaceMembers.filter((m) => !team.members.some((tm) => tm.userId === m.user_id)),
    [workspaceMembers, team.members]
  );
  const availableSops = useMemo(
    () => workspaceSops.filter((s) => !team.procedures.some((tp) => tp.sopId === s.id)),
    [workspaceSops, team.procedures]
  );

  const canManage = team.canManage;
  const canEditTeam = team.canEditTeam;
  const canManageMembers = team.canManageMembers;

  const handleNameBlur = useCallback(
    async (e: React.FocusEvent<HTMLInputElement>) => {
      const value = e.target.value.trim();
      if (!value || value === team.name) {
        e.target.value = team.name;
        return;
      }
      const result = await updateTeam(team.id, { name: value });
      if (result.error) {
        setError(result.error);
        e.target.value = team.name;
        return;
      }
      setTeam((prev) => ({ ...prev, name: value }));
    },
    [team.id, team.name]
  );

  const handleDescBlur = useCallback(
    async (e: React.FocusEvent<HTMLInputElement>) => {
      const value = e.target.value.trim();
      if (value === (team.description ?? "")) return;
      const result = await updateTeam(team.id, { description: value || null });
      if (result.error) {
        setError(result.error);
        return;
      }
      setTeam((prev) => ({ ...prev, description: value || null }));
    },
    [team.id, team.description]
  );

  const handleDelete = useCallback(async () => {
    if (!confirm(`Delete "${team.name}"? This can't be undone.`)) return;
    setDeleting(true);
    const result = await deleteTeam(team.id);
    if (result.error) {
      setError(result.error);
      setDeleting(false);
      return;
    }
    router.push("/dashboard/team");
  }, [team.id, team.name, router]);

  const handleAddMember = useCallback(
    async (e: React.ChangeEvent<HTMLSelectElement>) => {
      const userId = e.target.value;
      if (!userId) return;
      e.target.value = "";
      setAddingMember(true);
      setError(null);
      const result = await addTeamMember(team.id, userId);
      setAddingMember(false);
      if (result.error) {
        setError(result.error);
        return;
      }
      const member = workspaceMembers.find((m) => m.user_id === userId);
      if (member) {
        setTeam((prev) => ({
          ...prev,
          members: [
            ...prev.members,
            { teamMemberId: `pending-${userId}`, userId, email: member.email, name: member.name, addedAt: new Date().toISOString(), role: "member" as const },
          ],
        }));
        router.refresh();
      }
    },
    [team.id, workspaceMembers, router]
  );

  const handleRemoveMember = useCallback(
    async (teamMemberId: string) => {
      setRemovingId(teamMemberId);
      const result = await removeTeamMember(team.id, teamMemberId);
      setRemovingId(null);
      if (result.error) {
        setError(result.error);
        return;
      }
      setTeam((prev) => ({ ...prev, members: prev.members.filter((m) => m.teamMemberId !== teamMemberId) }));
    },
    [team.id]
  );

  const handleChangeTeamRole = useCallback(
    async (teamMemberId: string, role: TeamMemberRole) => {
      setSavingPermUserId(teamMemberId);
      setPermError(null);
      const result = await updateTeamMemberRole(team.id, teamMemberId, role);
      setSavingPermUserId(null);
      if (result.error) {
        setPermError(result.error);
        return;
      }
      setTeam((prev) => ({
        ...prev,
        members: prev.members.map((m) => (m.teamMemberId === teamMemberId ? { ...m, role } : m)),
      }));
    },
    [team.id]
  );

  const handleMemberInvited = useCallback(
    async (result: InviteTeamMemberResult) => {
      if (!result.success) return;
      // Re-fetch this team's members/pending-invites rather than relying on
      // router.refresh() alone - this component's state was seeded once from
      // props and won't pick up new server data on its own.
      const fresh = await getTeam(team.id);
      if (fresh.team) {
        setTeam(fresh.team);
        setPendingInvites(fresh.team.pendingInvites);
      }
      router.refresh();
    },
    [team.id, router]
  );

  const handleCancelInvite = useCallback(async (inviteId: string) => {
    setCancellingInviteId(inviteId);
    const result = await cancelInvite(inviteId);
    setCancellingInviteId(null);
    if (result.error) {
      setError(result.error);
      return;
    }
    setPendingInvites((prev) => prev.filter((i) => i.id !== inviteId));
  }, []);

  const handleCopyInviteLink = useCallback(async (invite: PendingInvite) => {
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? window.location.origin;
    const url = `${siteUrl}/invite/${invite.token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedInviteId(invite.id);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopiedInviteId(null), 2000);
    } catch {
      // no-op - clipboard unavailable
    }
  }, []);

  /** Linked SOPs the team lacks after the last add, if any. */
  const [linkGaps, setLinkGaps] = useState<TeamLinkGap[]>([]);
  const [addingGaps, setAddingGaps] = useState(false);

  const handleAddSop = useCallback(
    async (e: React.ChangeEvent<HTMLSelectElement>) => {
      const sopId = e.target.value;
      if (!sopId) return;
      e.target.value = "";
      setAddingSop(true);
      setError(null);
      const result = await addTeamSop(team.id, sopId);
      setAddingSop(false);
      if (result.error) {
        setError(result.error);
        return;
      }
      const sop = workspaceSops.find((s) => s.id === sopId);
      if (sop) {
        setTeam((prev) => ({
          ...prev,
          procedures: [
            ...prev.procedures,
            { teamSopId: `pending-${sopId}`, sopId, title: sop.title, addedAt: new Date().toISOString() },
          ],
        }));
        router.refresh();
      }
      // The procedure may point at others this team cannot open, which its
      // members would read as inert text. Surfaced here, where adding the
      // rest is one click, rather than left for them to run into.
      const gapsResult = await getTeamLinkGaps(team.id, [sopId]);
      if ((gapsResult.gaps ?? []).length > 0) setLinkGaps(gapsResult.gaps ?? []);
    },
    [team.id, workspaceSops, router]
  );

  const handleAddLinkGaps = useCallback(async () => {
    if (linkGaps.length === 0) return;
    setAddingGaps(true);
    const result = await addTeamSops(team.id, linkGaps.map((gap) => gap.id));
    setAddingGaps(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setLinkGaps([]);
    router.refresh();
  }, [linkGaps, team.id, router]);

  const handleRemoveSop = useCallback(
    async (teamSopId: string) => {
      setRemovingId(teamSopId);
      const result = await removeTeamSop(team.id, teamSopId);
      setRemovingId(null);
      if (result.error) {
        setError(result.error);
        return;
      }
      setTeam((prev) => ({ ...prev, procedures: prev.procedures.filter((p) => p.teamSopId !== teamSopId) }));
    },
    [team.id]
  );

  return (
    <div className={styles.wrapper}>
      <div className={styles.headerRow}>
        <div style={{ flex: 1, minWidth: 0 }}>
          {!team.isTeamScopedMember && (
            <Link href="/dashboard/team" className={styles.backLink}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="15 18 9 12 15 6" />
              </svg>
              Teams
            </Link>
          )}
          <div className={styles.titleRow}>
            {canEditTeam ? (
              <input
                type="text"
                defaultValue={team.name}
                onBlur={handleNameBlur}
                className={styles.titleInput}
                aria-label="Team name"
              />
            ) : (
              <h1 className={styles.titleInput}>{team.name}</h1>
            )}
          </div>
          {canEditTeam ? (
            <input
              type="text"
              defaultValue={team.description ?? ""}
              onBlur={handleDescBlur}
              placeholder="Add a description for this team"
              className={styles.descInput}
              aria-label="Team description"
            />
          ) : (
            team.description && <p className={styles.descInput}>{team.description}</p>
          )}
        </div>
        {canManage && (
          <Button variant="outline" onClick={handleDelete} disabled={deleting} className={styles.deleteBtn}>
            {deleting ? "Deleting…" : "Delete team"}
          </Button>
        )}
      </div>

      {error && <p className={styles.errorText}>{error}</p>}

      <nav className={styles.tabs} aria-label="Team sections">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "members"}
          className={`${styles.tab} ${tab === "members" ? styles.tabActive : ""}`}
          onClick={() => setTab("members")}
        >
          Members
          <span className={styles.tabCount}>{team.members.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "procedures"}
          className={`${styles.tab} ${tab === "procedures" ? styles.tabActive : ""}`}
          onClick={() => setTab("procedures")}
        >
          Procedures
          <span className={styles.tabCount}>{team.procedures.length}</span>
        </button>
      </nav>

      {tab === "members" ? (
        <>
          {canManageMembers && (
            <div className={styles.addRow}>
              <Button type="button" onClick={() => setShowAddMemberModal(true)}>
                + Add member
              </Button>
              {availableMembers.length > 0 && (
                <select
                  className={styles.addSelect}
                  onChange={handleAddMember}
                  disabled={addingMember}
                  defaultValue=""
                  aria-label="Quick-add an existing workspace member"
                >
                  <option value="" disabled>
                    {addingMember ? "Adding…" : "…or quick-add a workspace member"}
                  </option>
                  {availableMembers.map((m) => (
                    <option key={m.user_id} value={m.user_id}>
                      {displayName(m.name, m.email)}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {canManageMembers && showAddMemberModal && (
            <AddMemberModal
              teamId={team.id}
              teamName={team.name}
              onClose={() => setShowAddMemberModal(false)}
              onAdded={handleMemberInvited}
            />
          )}

          {permError && <p className={styles.errorText}>{permError}</p>}

          {team.members.length === 0 ? (
            <div className={styles.emptyState}>No members on this team yet.</div>
          ) : (
            <div className={styles.list}>
              {team.members.map((m) => {
                const isSelf = m.userId === team.currentUserId;
                return (
                  <div key={m.teamMemberId} className={styles.rowWrap}>
                    <div className={styles.row}>
                      <div className={styles.rowLeft}>
                        <span className={styles.avatar} style={{ background: avatarColor(m.email) }}>
                          {displayInitials(m.name, m.email)}
                        </span>
                        <span className={styles.rowLabel}>{displayName(m.name, m.email)}</span>
                      </div>
                      <div className={styles.rowActions}>
                        {canManageMembers ? (
                          <select
                            className={styles.roleSelect}
                            value={m.role}
                            disabled={isSelf || savingPermUserId === m.teamMemberId}
                            onChange={(e) => handleChangeTeamRole(m.teamMemberId, e.target.value as TeamMemberRole)}
                            aria-label={
                              isSelf
                                ? "You can't change your own role"
                                : `${displayName(m.name, m.email)}'s role on this team`
                            }
                            title={isSelf ? "You can't change your own role" : undefined}
                          >
                            <option value="manager">Team Manager</option>
                            <option value="member">Team Member</option>
                            <option value="read_only">Read Only Member</option>
                          </select>
                        ) : (
                          <span className={styles.roleBadgeStatic}>
                            {m.role === "manager" ? "Team Manager" : m.role === "read_only" ? "Read Only" : "Team Member"}
                          </span>
                        )}
                        {canManageMembers && !isSelf && (
                          <button
                            type="button"
                            className={styles.removeBtn}
                            aria-label={`Remove ${displayName(m.name, m.email)} from team`}
                            onClick={() => handleRemoveMember(m.teamMemberId)}
                            disabled={removingId === m.teamMemberId}
                          >
                            {removingId === m.teamMemberId ? (
                              <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                            ) : (
                              <X size={14} aria-hidden="true" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {canManageMembers && team.pendingDrafts.length > 0 && (
            <>
              <h3 className={styles.subheading}>Pending approvals</h3>
              <PendingDraftsList drafts={team.pendingDrafts} />
            </>
          )}

          {canManageMembers && pendingInvites.length > 0 && (
            <>
              <h3 className={styles.subheading}>Pending invitations</h3>
              <div className={styles.list}>
                {pendingInvites.map((invite) => (
                  <div key={invite.id} className={styles.row}>
                    <div className={styles.rowLeft}>
                      <span className={styles.avatar} style={{ background: "#94a3b8" }}>
                        <Mail size={14} aria-hidden="true" />
                      </span>
                      <span className={styles.rowLabel}>{invite.email}</span>
                      <span className={styles.rowMeta}>Expires {formatDate(invite.expires_at)}</span>
                    </div>
                    <div className={styles.rowActions}>
                      <button
                        type="button"
                        className={styles.removeBtn}
                        aria-label="Copy invite link"
                        title={copiedInviteId === invite.id ? "Copied!" : "Copy invite link"}
                        onClick={() => handleCopyInviteLink(invite)}
                      >
                        {copiedInviteId === invite.id ? (
                          <Check size={14} aria-hidden="true" />
                        ) : (
                          <Link2 size={14} aria-hidden="true" />
                        )}
                      </button>
                      <button
                        type="button"
                        className={styles.removeBtn}
                        aria-label={`Cancel invite to ${invite.email}`}
                        title="Cancel invite"
                        onClick={() => handleCancelInvite(invite.id)}
                        disabled={cancellingInviteId === invite.id}
                      >
                        {cancellingInviteId === invite.id ? (
                          <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                        ) : (
                          <X size={14} aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      ) : (
        <>
          {canManage && (
            <div className={styles.addRow}>
              <select
                className={styles.addSelect}
                onChange={handleAddSop}
                disabled={addingSop || availableSops.length === 0}
                defaultValue=""
                aria-label="Add procedure to this team"
              >
                <option value="" disabled>
                  {addingSop
                    ? "Adding…"
                    : availableSops.length === 0
                    ? "No more procedures to add"
                    : "+ Add procedure…"}
                </option>
                {availableSops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          {linkGaps.length > 0 && (
            <div className={styles.linkGapWarning}>
              <p className={styles.linkGapText}>
                That procedure links to{" "}
                {linkGaps.length === 1 ? "1 SOP" : `${linkGaps.length} SOPs`} this team cannot
                see: {linkGaps.map((gap) => gap.title).join(", ")}. People on this team will see
                those links as plain text.
              </p>
              <button
                type="button"
                className={styles.linkGapBtn}
                onClick={handleAddLinkGaps}
                disabled={addingGaps}
              >
                {addingGaps
                  ? "Adding…"
                  : linkGaps.length === 1
                  ? "Add it to this team too"
                  : "Add them to this team too"}
              </button>
            </div>
          )}

          {team.procedures.length === 0 ? (
            <div className={styles.emptyState}>No procedures assigned to this team yet.</div>
          ) : (
            <div className={styles.list}>
              {team.procedures.map((p) => (
                <div key={p.teamSopId} className={styles.row}>
                  <div className={styles.rowLeft}>
                    <span className={styles.rowIcon}>
                      <FileText size={14} aria-hidden="true" />
                    </span>
                    <span className={styles.rowLabel}>{p.title}</span>
                  </div>
                  {canManage && (
                    <button
                      type="button"
                      className={styles.removeBtn}
                      aria-label={`Remove ${p.title} from team`}
                      onClick={() => handleRemoveSop(p.teamSopId)}
                      disabled={removingId === p.teamSopId}
                    >
                      {removingId === p.teamSopId ? (
                        <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                      ) : (
                        <X size={14} aria-hidden="true" />
                      )}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
