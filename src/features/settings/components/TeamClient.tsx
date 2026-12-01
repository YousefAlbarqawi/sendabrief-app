"use client";

import { useState, useCallback, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { inviteMember } from "@/app/actions/invite-member";
import { removeMember, cancelInvite } from "@/app/actions/remove-member";
import { updateMemberPermissions } from "@/app/actions/update-member-permissions";
import { transferOwnership } from "@/app/actions/transfer-ownership";
import type { MemberRecord, PendingInvite } from "@/app/actions/get-members";
import { displayName, displayInitials } from "@/lib/display-name";
import { LockedAction } from "@/components/LockedAction";
import type { MemberRole } from "@/types/supabase";
import styles from "./Team.module.css";

// ── Types ─────────────────────────────────────────────────────────────────

interface TeamClientProps {
  members: MemberRecord[];
  pendingInvites: PendingInvite[];
  /** Owner or Manager - can remove members and edit permissions. */
  isOwner: boolean;
  /** Only the workspace owner can grant Manager and invite directly as Manager. */
  isWorkspaceOwner: boolean;
  currentUserId: string;
  /** False when the plan has no seats to spare: the invite form renders locked. */
  canInviteOnPlan?: boolean;
}

// ── Helpers ────────────────────────────────────────────────────────────────

/**
 * Avatar colour is keyed on email, not on the display label, on purpose: it has
 * to stay stable when someone sets or changes their name, otherwise a person's
 * colour shifts under their colleagues and stops being a recognition cue.
 */
function avatarColor(email: string): string {
  const colors = [
    "#6366f1", "#8b5cf6", "#ec4899", "#f59e0b",
    "#10b981", "#3b82f6", "#ef4444", "#14b8a6",
  ];
  let hash = 0;
  for (let i = 0; i < email.length; i++) hash = email.charCodeAt(i) + ((hash << 5) - hash);
  return colors[Math.abs(hash) % colors.length];
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function roleLabel(role: MemberRole): string {
  if (role === "owner") return "Owner";
  if (role === "manager") return "Manager";
  if (role === "editor") return "Editor";
  return "Member";
}

// ── Component ─────────────────────────────────────────────────────────────

export function TeamClient({
  members: initialMembers,
  pendingInvites: initialInvites,
  isOwner,
  isWorkspaceOwner,
  currentUserId,
  canInviteOnPlan = true,
}: TeamClientProps): JSX.Element {
  const router = useRouter();
  const [members, setMembers] = useState(initialMembers);
  const [pendingInvites, setPendingInvites] = useState(initialInvites);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviting, setInviting] = useState(false);
  const [inviteError, setInviteError] = useState("");
  const [inviteSuccess, setInviteSuccess] = useState("");
  const [fallbackUrl, setFallbackUrl] = useState("");
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savingPermId, setSavingPermId] = useState<string | null>(null);
  const [transferringId, setTransferringId] = useState<string | null>(null);
  const [transferError, setTransferError] = useState("");
  const successTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const sortedMembers = useMemo(() => {
    const rank: Record<MemberRole, number> = { owner: 0, manager: 1, editor: 2, member: 3 };
    // Sorts on the label that is actually rendered, so the list reads
    // alphabetically to the person looking at it. Sorting on email while
    // showing names produces an order that appears random.
    return [...members].sort(
      (a, b) =>
        rank[a.role] - rank[b.role] ||
        displayName(a.name, a.email).localeCompare(displayName(b.name, b.email))
    );
  }, [members]);
  const eligibleOwnerTargets = useMemo(
    () => members.filter((m) => m.role === "manager"),
    [members]
  );
  const canInvite = isWorkspaceOwner;

  const showSuccess = useCallback((msg: string) => {
    setInviteSuccess(msg);
    if (successTimer.current) clearTimeout(successTimer.current);
    successTimer.current = setTimeout(() => setInviteSuccess(""), 4000);
  }, []);

  const handleInvite = useCallback(async () => {
    if (!inviteEmail.trim() || inviting) return;
    setInviting(true);
    setInviteError("");
    setFallbackUrl("");
    const result = await inviteMember(inviteEmail.trim(), "member");
    setInviting(false);

    if (result.error && !result.success) {
      setInviteError(result.error);
      return;
    }

    setInviteEmail("");

    // Email sent successfully
    if (result.success && !result.error) {
      showSuccess("Invite sent!");
      router.refresh();
      return;
    }

    // Email failed but invite was created - show fallback link
    if (result.success && result.error && result.inviteUrl) {
      setFallbackUrl(result.inviteUrl);
      setInviteError(result.error);
      router.refresh();
    }
  }, [inviteEmail, inviting, showSuccess, router]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => { if (e.key === "Enter") handleInvite(); },
    [handleInvite]
  );

  const handleRemove = useCallback(async (memberId: string) => {
    setRemovingId(memberId);
    const result = await removeMember(memberId);
    setRemovingId(null);
    if (result.error) {
      setInviteError(result.error);
    } else {
      setMembers((prev) => prev.filter((m) => m.id !== memberId));
    }
  }, []);

  const handleCancelInvite = useCallback(async (inviteId: string) => {
    setCancellingId(inviteId);
    const result = await cancelInvite(inviteId);
    setCancellingId(null);
    if (result.error) {
      setInviteError(result.error);
    } else {
      setPendingInvites((prev) => prev.filter((i) => i.id !== inviteId));
    }
  }, []);

  const handleTransferOwnership = useCallback(async (member: MemberRecord) => {
    // Names the person, then the address, because ownership transfer is
    // irreversible and "Jamie Smith" alone is not enough to confirm against
    // when two colleagues share a first name.
    if (!confirm(`Make ${displayName(member.name, member.email)} (${member.email}) the workspace owner? You'll become a Manager instead.`)) return;
    setTransferringId(member.user_id);
    setTransferError("");
    const result = await transferOwnership(member.user_id);
    setTransferringId(null);
    if (result.error) {
      setTransferError(result.error);
      return;
    }
    router.refresh();
  }, [router]);

  const handleChangeRole = useCallback(async (member: MemberRecord, role: MemberRole) => {
    if (role === "owner") return;
    setSavingPermId(member.id);
    setInviteError("");
    const result = await updateMemberPermissions({ memberId: member.id, role });
    setSavingPermId(null);
    if (result.error) {
      setInviteError(result.error);
      return;
    }
    setMembers((prev) => prev.map((m) => (m.id === member.id ? { ...m, role } : m)));
  }, []);

  const handleTogglePermission = useCallback(
    async (member: MemberRecord, key: "can_use_api" | "can_share_with_clients") => {
      const nextValue = !member[key];
      setSavingPermId(member.id);
      setInviteError("");
      const result = await updateMemberPermissions(
        key === "can_use_api"
          ? { memberId: member.id, canUseApi: nextValue }
          : { memberId: member.id, canShareWithClients: nextValue }
      );
      setSavingPermId(null);
      if (result.error) {
        setInviteError(result.error);
        return;
      }
      setMembers((prev) => prev.map((m) => (m.id === member.id ? { ...m, [key]: nextValue } : m)));
    },
    []
  );

  const handleCopyLink = useCallback(async (invite: PendingInvite) => {
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? window.location.origin;
    const url = `${siteUrl}/invite/${invite.token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(invite.id);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Fallback: select text
    }
  }, []);

  // ── Render ────────────────────────────────────────────────────────────

  return (
    <div className={styles.page}>

      {/* ── Members section ── */}
      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>Members</h2>
          <p className={styles.sectionDesc}>
            {members.length} member{members.length !== 1 ? "s" : ""}. Manager and Editor are
            unlimited and don&apos;t count against your plan&apos;s seat limit.
          </p>
        </div>

        {transferError && <p className={styles.fieldError}>{transferError}</p>}
        {inviteError && <p className={styles.fieldError}>{inviteError}</p>}

        <div className={styles.card}>
          <ul className={styles.memberList}>
            {sortedMembers.map((member) => (
              <li key={member.id} className={styles.memberRowWrap}>
                <div className={styles.memberRow}>
                  <div
                    className={styles.avatar}
                    style={{ background: avatarColor(member.email) }}
                    aria-hidden
                  >
                    {displayInitials(member.name, member.email)}
                  </div>
                  <div className={styles.memberInfo}>
                    <span className={styles.memberName}>
                      {displayName(member.name, member.email)}
                    </span>
                    {/* The address stays, demoted. Workspace admin is the one
                        place it is still operational: invites, removals and
                        support requests are all keyed on it, and two people
                        called Jamie need telling apart. */}
                    <span className={styles.memberEmail}>{member.email}</span>
                    <span className={styles.joinedDate}>
                      {member.role === "owner" ? "Workspace owner" : `Joined ${formatDate(member.joined_at)}`}
                    </span>
                    {member.teamNames.length > 0 && (
                      <span className={styles.memberTeams}>{member.teamNames.join(", ")}</span>
                    )}
                  </div>
                  <div className={styles.memberRowRight}>
                    {isWorkspaceOwner && member.role !== "owner" && member.user_id !== currentUserId ? (
                      <select
                        className={styles.roleSelectInline}
                        value={member.role}
                        disabled={savingPermId === member.id}
                        onChange={(e) => handleChangeRole(member, e.target.value as MemberRole)}
                        aria-label={`${displayName(member.name, member.email)}'s account-wide role`}
                      >
                        <option value="member">Member</option>
                        <option value="editor">Editor</option>
                        <option value="manager">Manager</option>
                      </select>
                    ) : (
                      <span
                        className={`${styles.roleBadge} ${
                          member.role === "owner" ? styles.roleOwner : styles.roleAdmin
                        }`}
                      >
                        {roleLabel(member.role)}
                      </span>
                    )}
                    {isWorkspaceOwner && member.role === "manager" && member.user_id !== currentUserId && (
                      <button
                        className={styles.linkBtn}
                        onClick={() => handleTransferOwnership(member)}
                        disabled={transferringId === member.user_id}
                      >
                        {transferringId === member.user_id ? "Transferring…" : "Make owner"}
                      </button>
                    )}
                    {isOwner && member.role !== "owner" && member.user_id !== currentUserId && (
                      <button
                        className={styles.removeBtn}
                        onClick={() => handleRemove(member.id)}
                        disabled={removingId === member.id}
                        aria-label={`Remove ${displayName(member.name, member.email)}`}
                        title="Remove member"
                      >
                        {removingId === member.id ? <SpinnerIcon /> : <XIcon />}
                      </button>
                    )}
                  </div>
                </div>
                {isOwner && member.role !== "owner" && member.role !== "manager" && (
                  <div className={styles.permRow}>
                    <label className={styles.permToggle}>
                      <input
                        type="checkbox"
                        checked={member.can_use_api}
                        disabled={savingPermId === member.id}
                        onChange={() => handleTogglePermission(member, "can_use_api")}
                      />
                      API access
                    </label>
                    <label className={styles.permToggle}>
                      <input
                        type="checkbox"
                        checked={member.can_share_with_clients}
                        disabled={savingPermId === member.id}
                        onChange={() => handleTogglePermission(member, "can_share_with_clients")}
                      />
                      Client sharing
                    </label>
                  </div>
                )}
              </li>
            ))}
          </ul>

          {members.length === 0 && (
            <p className={styles.emptyState}>No members yet.</p>
          )}
          {eligibleOwnerTargets.length === 0 && isWorkspaceOwner && (
            <p className={styles.hint}>
              Promote a member to Manager to be able to transfer ownership to them later.
            </p>
          )}
        </div>
      </section>

      {/* ── Invite section: owner only - regular members can also join via a team invite ── */}
      {isWorkspaceOwner && (
        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Invite a member</h2>
            <p className={styles.sectionDesc}>
              {canInviteOnPlan
                ? "Invites here join the whole workspace directly. To scope someone to a specific team instead, invite them from a team on the Teams tab."
                : "Your plan covers one person. Sendabrief Pro is a flat $49/month for the whole workspace, however many people you add, with no per-seat fees."}
            </p>
          </div>

          <div className={styles.card}>
            {canInviteOnPlan ? (
              <div className={styles.inviteRow}>
                <input
                  type="email"
                  className={styles.input}
                  placeholder="teammate@company.com"
                  value={inviteEmail}
                  onChange={(e) => { setInviteEmail(e.target.value); setInviteError(""); setFallbackUrl(""); }}
                  onKeyDown={handleKeyDown}
                  disabled={!canInvite || inviting}
                  autoComplete="email"
                />
                <button
                  className={styles.btnPrimary}
                  onClick={handleInvite}
                  disabled={!canInvite || inviting || !inviteEmail.trim()}
                >
                  {inviting ? "Sending…" : "Send invite"}
                </button>
              </div>
            ) : (
              /* The seat cap is enforced in inviteMember either way. The email
                 field is replaced rather than disabled so nobody types an
                 address and hits a wall at the end. */
              <LockedAction feature="maxMembers">Send invite</LockedAction>
            )}

            {inviteSuccess && <p className={styles.fieldSuccess}><CheckIcon /> {inviteSuccess}</p>}

            {/* Fallback: email failed but invite was created */}
            {fallbackUrl && (
              <div className={styles.fallbackBox}>
                <p className={styles.fallbackTitle}>Email couldn&apos;t be sent - share this link manually:</p>
                <div className={styles.fallbackRow}>
                  <input
                    className={styles.fallbackInput}
                    value={fallbackUrl}
                    readOnly
                    onFocus={(e) => e.target.select()}
                  />
                  <button
                    className={styles.copyBtn}
                    onClick={() => { navigator.clipboard.writeText(fallbackUrl); showSuccess("Link copied!"); }}
                  >
                    Copy
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ── Pending invites section ── */}
      {isOwner && pendingInvites.length > 0 && (
        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Pending invitations</h2>
            <p className={styles.sectionDesc}>These invites expire 7 days after sending.</p>
          </div>

          <div className={styles.card}>
            <ul className={styles.memberList}>
              {pendingInvites.map((invite) => (
                <li key={invite.id} className={styles.memberRow}>
                  <div className={styles.avatar} style={{ background: "#94a3b8" }} aria-hidden>
                    <MailIcon />
                  </div>
                  <div className={styles.memberInfo}>
                    <span className={styles.memberEmail}>{invite.email}</span>
                    <span className={styles.joinedDate}>Expires {formatDate(invite.expires_at)}</span>
                  </div>
                  <span className={`${styles.roleBadge} ${styles.rolePending}`}>pending</span>

                  {/* Copy invite link */}
                  <button
                    className={`${styles.iconBtn} ${copiedId === invite.id ? styles.iconBtnCopied : ""}`}
                    onClick={() => handleCopyLink(invite)}
                    aria-label="Copy invite link"
                    title={copiedId === invite.id ? "Copied!" : "Copy invite link"}
                  >
                    {copiedId === invite.id ? <CheckIcon /> : <LinkIcon />}
                  </button>

                  {/* Cancel invite */}
                  <button
                    className={styles.removeBtn}
                    onClick={() => handleCancelInvite(invite.id)}
                    disabled={cancellingId === invite.id}
                    aria-label={`Cancel invite to ${invite.email}`}
                    title="Cancel invite"
                  >
                    {cancellingId === invite.id ? <SpinnerIcon /> : <XIcon />}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

    </div>
  );
}

// ── Icons ──────────────────────────────────────────────────────────────────

function XIcon(): JSX.Element {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
      <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
    </svg>
  );
}

function CheckIcon(): JSX.Element {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <polyline points="20 6 9 17 4 12"/>
    </svg>
  );
}

function LinkIcon(): JSX.Element {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>
    </svg>
  );
}


function MailIcon(): JSX.Element {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <rect x="2" y="4" width="20" height="16" rx="2"/><path d="m2 7 10 7 10-7"/>
    </svg>
  );
}

function SpinnerIcon(): JSX.Element {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden className={styles.spin}>
      <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
    </svg>
  );
}
