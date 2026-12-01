"use client";

import { useState, useCallback, useEffect, useTransition, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  Play,
  Pencil,
  Share2,
  ClipboardCheck,
  FileDown,
  FileSymlink,
  Trash2,
  ShieldCheck,
  Check,
  GitBranch,
  Flag,
  Clock,
  Paperclip,
  AlertTriangle,
  X,
  Loader2,
  ExternalLink,
  CornerDownRight,
  Workflow,
  Users,
  UserPlus,
  Folder,
  Tag,
  MoreHorizontal,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { SopRow } from "@/app/actions/get-sop";
import type { SopDraft } from "@/features/sop-generator/types";
import type { PlanTier, SopStep, SopGrantRole } from "@/types/supabase";
import type { TeamListRow } from "@/app/actions/get-teams";
import type { GuestMemberRow } from "@/app/actions/get-guest-members";
import type { FolderRow } from "@/app/actions/get-folders";
import type { TagRow } from "@/app/actions/get-tags";
import { deleteSop } from "@/app/actions/delete-sop";
import { generateShareToken } from "@/app/actions/generate-share-token";
import { getLinkedSopStatus, type LinkedSopStatus } from "@/app/actions/get-linked-sop-status";
import { shareLinkedSops } from "@/app/actions/share-linked-sops";
import { revokeShareToken } from "@/app/actions/revoke-share-token";
import { acknowledgeSop } from "@/app/actions/acknowledge-sop";
import { verifySop } from "@/app/actions/verify-sop";
import { getSopTeams, type SopTeamRow } from "@/app/actions/get-sop-teams";
import { addTeamSop } from "@/app/actions/add-team-sop";
import { addTeamSops } from "@/app/actions/add-team-sops";
import { getTeamLinkGaps, type TeamLinkGap } from "@/app/actions/get-team-link-gaps";
import { removeTeamSop } from "@/app/actions/remove-team-sop";
import { submitSopDraft } from "@/app/actions/submit-sop-draft";
import { assignSopTask, assignSopTaskToNewGuest, assignSopTasksBulk } from "@/app/actions/assign-sop-task";
import { getGuestLinkGaps, type GuestLinkGap } from "@/app/actions/get-guest-link-gaps";
import { getSopTasks, type SopTaskRow } from "@/app/actions/get-sop-tasks";
import { moveSopToFolder } from "@/app/actions/move-sop-to-folder";
import { addTagToSop } from "@/app/actions/add-tag-to-sop";
import { removeTagFromSop } from "@/app/actions/remove-tag-from-sop";
import { setReviewCycle } from "@/app/actions/set-review-cycle";
import { setSopRequireReview } from "@/app/actions/set-sop-require-review";
import { getSopGrants, type SopGrantRow } from "@/app/actions/get-sop-grants";
import { grantSopAccess } from "@/app/actions/grant-sop-access";
import { grantSopAccessBulk } from "@/app/actions/grant-sop-access-bulk";
import { getMemberLinkGaps, type MemberLinkGap } from "@/app/actions/get-member-link-gaps";
import { revokeSopAccess } from "@/app/actions/revoke-sop-access";
import { logRunEvent } from "@/app/actions/log-run-event";
import { computeReviewDueAt, CADENCE_LABELS, CADENCE_OPTIONS } from "@/lib/review-cadence";
import type { MemberRecord } from "@/app/actions/get-members";
import { displayName } from "@/lib/display-name";
import { getPlanLimits, type PlanLimits } from "@/lib/plan-gates";
import { stepType, stepDisplayTitle, isDanglingTarget } from "@/features/sop-generator/lib/step-flow";
import { sanitizeStepHtml } from "@/features/sop-generator/lib/sanitize-html";
import {
  pickResolvedRichText,
  type ResolvedRichTextMap,
} from "@/lib/resolved-rich-text";
import type { SopBacklink } from "@/app/actions/get-sop-backlinks";
import type { SopAccessRequestRow } from "@/app/actions/get-sop-access-requests";
import { requestSopAccess } from "@/app/actions/request-sop-access";
import { resolveSopAccessRequest } from "@/app/actions/resolve-sop-access-request";
import { trackSopLinkFollowed } from "@/lib/analytics";
import { renderableStepRichText } from "@/lib/redundant-rich-text";
import { highlightDefinitions } from "@/features/sop-generator/lib/highlight-definitions";
import { boldRolesInHtml } from "@/features/sop-generator/lib/bold-roles-in-html";
import StepFlowchart from "@/features/sop-generator/components/StepFlowchart";
import SopRunView from "@/features/sop-detail/components/SopRunView";
import SopDraftEditor from "@/features/sop-generator/components/SopDraftEditor";
import { useStepJump } from "@/features/sop-generator/hooks/useStepJump";
import VersionHistoryPanel from "@/features/conflict-resolution/components/VersionHistoryPanel";
import { SopAnalyticsPanel } from "@/features/sop-analytics/components/SopAnalyticsPanel";
import { SopTranslationsPanel } from "@/features/sop-translation/components/SopTranslationsPanel";
import { localeLabel } from "@/lib/sop-translation-locales";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { UpgradePrompt, LockIcon } from "@/components/UpgradePrompt";
import { UpgradeModal } from "@/components/UpgradeModal";
import styles from "./SopDetail.module.css";
import type { SopTranslationRow } from "@/app/actions/get-sop-translations";

// ── Exported type used by the server page to pass ack data ─────────────────

export interface UserAck {
  acknowledgedAt: string;
  contentVersion: number;
}

interface SopDetailClientProps {
  sop: SopRow;
  plan: PlanTier;
  initialUserAck: UserAck | null;
  brandLogoUrl: string | null;
  brandColor: string | null;
  brandName: string | null;
  teams: TeamListRow[];
  canManageTeams: boolean;
  /** Can delete this SOP (Owner/account-wide Manager only - team Managers cannot). */
  canDelete: boolean;
  /** Can publish edits live-instant (Owner/Manager, or a team Manager for this SOP). */
  canApprove: boolean;
  /** Can edit at all - if false but this differs from canApprove, edits are held for review instead of publishing. */
  canEdit: boolean;
  initialPendingDraft: { id: string; submittedAt: string } | null;
  guests: GuestMemberRow[];
  folders: FolderRow[];
  allTags: TagRow[];
  initialTags: { id: string; name: string }[];
  members: MemberRecord[];
  /** Per-step rich text with SOP links already resolved for this reader. */
  resolvedRichText?: ResolvedRichTextMap;
  /** Other SOPs whose steps link to this one. */
  backlinks?: SopBacklink[];
  /** Pending "request access" rows for this SOP. Owner/manager only. */
  accessRequests?: SopAccessRequestRow[];
  /** The signed-in user, so the access list can exclude them. */
  currentUserId?: string | null;
}

// ── Constants ────────────────────────────────────────────────────────────────

const INPUT_TYPE_LABELS: Record<string, string> = {
  transcript: "Transcript",
  audio: "Audio",
  chat: "Chat",
  mixed: "Mixed",
  manual: "Manual",
  document: "Document",
  screen_recording: "Screen recording",
  meeting: "Meeting",
};

const badgeClass: Record<string, string> = {
  transcript: styles.badgeTranscript,
  audio: styles.badgeAudio,
  chat: styles.badgeChat,
  meeting: styles.badgeMeeting,
};

const AGING_DAYS = 30;
const STALE_DAYS = 90;

type Tab = "steps" | "history" | "analytics" | "translations";

// ── Helpers ──────────────────────────────────────────────────────────────────

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return formatDate(iso);
}

function daysSince(iso: string): number {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
}

/** Flattens the folder tree into an indented, depth-first option list for a <select>. */
function buildFolderOptions(folders: FolderRow[]): { id: string; label: string }[] {
  const byParent = new Map<string | null, FolderRow[]>();
  for (const folder of folders) {
    const key = folder.parent_folder_id;
    const list = byParent.get(key) ?? [];
    list.push(folder);
    byParent.set(key, list);
  }
  for (const list of Array.from(byParent.values())) {
    list.sort((a: FolderRow, b: FolderRow) => a.name.localeCompare(b.name));
  }

  const options: { id: string; label: string }[] = [];
  function walk(parentId: string | null, depth: number): void {
    for (const folder of byParent.get(parentId) ?? []) {
      options.push({ id: folder.id, label: `${"· ".repeat(depth)}${folder.name}` });
      walk(folder.id, depth + 1);
    }
  }
  walk(null, 0);
  return options;
}

function rowToDraft(sop: SopRow): SopDraft {
  return {
    title: sop.title,
    trigger: sop.trigger,
    steps: sop.steps,
    roles: sop.roles,
    notes: sop.notes,
    definitions: sop.definitions,
    inputType: sop.input_type,
    rawContent: "",
    unattachedMedia: sop.unattached_media,
  };
}

function stepKey(step: SopStep, index: number): string {
  return step.id ?? `idx-${index}`;
}

// ── Component ────────────────────────────────────────────────────────────────

export function SopDetailClient({
  sop: initialSop,
  plan,
  initialUserAck,
  teams,
  canManageTeams,
  canDelete,
  canApprove,
  canEdit,
  initialPendingDraft,
  guests,
  folders,
  allTags,
  initialTags,
  members,
  resolvedRichText,
  backlinks = [],
  accessRequests = [],
  currentUserId = null,
}: SopDetailClientProps): JSX.Element {
  const router = useRouter();
  const limits = getPlanLimits(plan);

  const [sop, setSop] = useState<SopRow>(initialSop);
  /** Which locked control the user last clicked, if any. Drives the prompt below the header. */
  const [lockedFeature, setLockedFeature] = useState<keyof PlanLimits | null>(null);
  // SOPs this one links to, loaded when the Share panel opens so the author
  // can be told which of those links will be dead for a public reader.
  const [linkedSopTargets, setLinkedSopTargets] = useState<LinkedSopStatus[]>([]);
  const [linkedSopsSharing, setLinkedSopsSharing] = useState(false);
  const [linkedSopsError, setLinkedSopsError] = useState<string | null>(null);
  /** The SOP id behind a blocked link the reader clicked, if any. */
  const [accessRequestTarget, setAccessRequestTarget] = useState<string | null>(null);
  const [accessRequestState, setAccessRequestState] = useState<"idle" | "sending" | "sent">("idle");
  const [accessRequestError, setAccessRequestError] = useState<string | null>(null);
  const [pendingRequests, setPendingRequests] = useState<SopAccessRequestRow[]>(accessRequests);
  const [resolvingRequestId, setResolvingRequestId] = useState<string | null>(null);
  /** Linked SOPs the team just assigned this SOP does not have. */
  const [teamLinkGaps, setTeamLinkGaps] = useState<{ teamId: string; teamName: string; gaps: TeamLinkGap[] } | null>(null);
  const [teamGapsAdding, setTeamGapsAdding] = useState(false);
  /** Linked SOPs the member just granted access still cannot open. */
  const [memberLinkGaps, setMemberLinkGaps] = useState<{ userId: string; name: string; gaps: MemberLinkGap[] } | null>(null);
  const [memberGapsGranting, setMemberGapsGranting] = useState(false);
  /** Linked SOPs the guest just assigned this task has no task for. */
  const [guestLinkGaps, setGuestLinkGaps] = useState<{ guestId: string; label: string; gaps: GuestLinkGap[] } | null>(null);
  const [guestGapsAssigning, setGuestGapsAssigning] = useState(false);
  /** Live (unrevoked) task per guest for this SOP, including completion. */
  const [taskByGuestId, setTaskByGuestId] = useState<Map<string, SopTaskRow>>(new Map());
  const [mode, setMode] = useState<"read" | "edit">("read");
  const [tab, setTab] = useState<Tab>("steps");
  // Client-side-only preview: shows a published translation's content as if
  // it were the original, without touching the DB. Resets on refresh/nav
  // away since it's plain component state, never persisted.
  const [previewTranslation, setPreviewTranslation] = useState<SopTranslationRow | null>(null);
  const [runMode, setRunMode] = useState(false);
  /** Steps completed on the current run's path, reported by the walkthrough.
   *  Not a share of the whole SOP: a branching procedure never puts every
   *  step on one path. */
  const [runDone, setRunDone] = useState(0);
  const [showFlowchart, setShowFlowchart] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<number>>(
    () => new Set(sop.steps.map((_, i) => i).filter((i) => i !== 0))
  );

  const [ack, setAck] = useState<UserAck | null>(initialUserAck);
  const [ackLoading, setAckLoading] = useState(false);
  const [ackError, setAckError] = useState<string | null>(null);

  const [verifyLoading, setVerifyLoading] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const [shareOpen, setShareOpen] = useState(false);
  const [shareToken, setShareToken] = useState<string | null>(sop.share_token);
  const [shareLoading, setShareLoading] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [embedCopied, setEmbedCopied] = useState(false);

  const [pendingDraft, setPendingDraft] = useState(initialPendingDraft);

  const [teamsOpen, setTeamsOpen] = useState(false);
  const [sopTeams, setSopTeams] = useState<SopTeamRow[]>([]);
  const [teamsLoading, setTeamsLoading] = useState(false);
  const [teamsError, setTeamsError] = useState<string | null>(null);
  const [savingTeamId, setSavingTeamId] = useState<string | null>(null);

  const [accessOpen, setAccessOpen] = useState(false);
  const [sopGrants, setSopGrants] = useState<SopGrantRow[]>([]);
  const [accessLoading, setAccessLoading] = useState(false);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [grantingAccess, setGrantingAccess] = useState(false);
  const [revokingGrantUserId, setRevokingGrantUserId] = useState<string | null>(null);
  const [selectedGrantUserId, setSelectedGrantUserId] = useState("");
  const [selectedGrantRole, setSelectedGrantRole] = useState<SopGrantRole>("editor");

  const [organizeOpen, setOrganizeOpen] = useState(false);
  const [sopFolderId, setSopFolderId] = useState<string | null>(sop.folder_id);
  const [folderSaving, setFolderSaving] = useState(false);
  const [sopTagList, setSopTagList] = useState<{ id: string; name: string }[]>(initialTags);
  const [newTagInput, setNewTagInput] = useState("");
  const [tagSaving, setTagSaving] = useState(false);
  const [tagDropdownOpen, setTagDropdownOpen] = useState(false);
  const [organizeError, setOrganizeError] = useState<string | null>(null);
  const [reviewCycleOpen, setReviewCycleOpen] = useState(false);
  const [reviewCadence, setReviewCadenceState] = useState(sop.review_cadence);
  const [assignedVerifierId, setAssignedVerifierId] = useState<string | null>(sop.assigned_verifier_id);
  const [reviewSaving, setReviewSaving] = useState(false);
  const [reviewCycleError, setReviewCycleError] = useState<string | null>(null);
  const [requireReview, setRequireReview] = useState(sop.require_review);
  const [requireReviewSaving, setRequireReviewSaving] = useState(false);

  const [assignOpen, setAssignOpen] = useState(false);
  const [localGuests, setLocalGuests] = useState<GuestMemberRow[]>(guests);
  const [assignedGuestIds, setAssignedGuestIds] = useState<Set<string>>(new Set());
  const [assignLoading, setAssignLoading] = useState(false);
  const [assignError, setAssignError] = useState<string | null>(null);
  const [assigningGuestId, setAssigningGuestId] = useState<string | null>(null);
  const [newGuestName, setNewGuestName] = useState("");
  const [newGuestEmail, setNewGuestEmail] = useState("");
  const [assigningNewGuest, setAssigningNewGuest] = useState(false);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [isDeleting, startDelete] = useTransition();

  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

  const [isSaving, startSave] = useTransition();
  const [saveError, setSaveError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);

  const shareInputRef = useRef<HTMLInputElement>(null);

  // Read-mode content: overlays a previewed translation's translatable
  // fields onto the real SOP. Media, id, timestamps, and everything else
  // always come from `sop` regardless — only edit mode (which always uses
  // `sop` directly, never `content`) can actually change the real record.
  const content = useMemo(() => {
    if (!previewTranslation) return sop;
    return {
      ...sop,
      title: previewTranslation.title,
      trigger: previewTranslation.trigger,
      steps: previewTranslation.steps,
      roles: previewTranslation.roles,
      notes: previewTranslation.notes,
      definitions: previewTranslation.definitions,
    };
  }, [sop, previewTranslation]);

  const stepCount = content.steps.length;

  const shareUrl = useMemo(
    () => (shareToken ? `${typeof window !== "undefined" ? window.location.origin : ""}/share/${shareToken}` : null),
    [shareToken]
  );

  const embedUrl = useMemo(
    () => (shareToken ? `${typeof window !== "undefined" ? window.location.origin : ""}/embed/${shareToken}` : null),
    [shareToken]
  );

  const embedSnippet = useMemo(
    () => (embedUrl ? `<iframe src="${embedUrl}" width="100%" height="600" style="border:0"></iframe>` : null),
    [embedUrl]
  );

  // ── Locked controls (features this plan doesn't include) ─────────────────
  //
  // These render in place of the real control rather than being hidden, so a
  // Free user can see what the workspace would gain. Every one is a dead end
  // by design: it opens an upgrade prompt and never calls the action behind
  // it, which stays server-gated regardless.

  const lockedToolbarBtn = useCallback(
    (feature: keyof PlanLimits, Icon: LucideIcon, label: string) => (
      <button
        type="button"
        className={`${styles.shareBtn} ${styles.shareBtnLocked}`}
        onClick={() => setLockedFeature(feature)}
        aria-haspopup="dialog"
      >
        <Icon size={14} aria-hidden="true" /> {label}
        <LockIcon size={11} />
      </button>
    ),
    []
  );

  const lockedMenuItem = useCallback(
    (feature: keyof PlanLimits, Icon: LucideIcon, label: string) => (
      <DropdownMenuItem onSelect={() => setLockedFeature(feature)}>
        <Icon size={14} aria-hidden="true" /> {label}
        <span className={styles.menuItemLock} aria-hidden="true">
          <LockIcon size={11} />
        </span>
      </DropdownMenuItem>
    ),
    []
  );

  const stale = useMemo(() => {
    if (sop.review_cadence !== "none" && sop.review_due_at) {
      return new Date(sop.review_due_at).getTime() <= Date.now() ? "reviewDue" as const : null;
    }
    const days = daysSince(sop.verified_at);
    if (days >= STALE_DAYS) return "stale" as const;
    if (days >= AGING_DAYS) return "aging" as const;
    return null;
  }, [sop.verified_at, sop.review_cadence, sop.review_due_at]);

  const folderOptions = useMemo(() => buildFolderOptions(folders), [folders]);
  const currentFolderName = useMemo(
    () => folders.find((f) => f.id === sopFolderId)?.name ?? null,
    [folders, sopFolderId]
  );
  const tagSuggestions = useMemo(
    () => allTags.filter((t) => !sopTagList.some((existing) => existing.id === t.id)),
    [allTags, sopTagList]
  );
  const filteredTagSuggestions = useMemo(() => {
    const query = newTagInput.trim().toLowerCase();
    if (!query) return tagSuggestions;
    return tagSuggestions.filter((t) => t.name.toLowerCase().includes(query));
  }, [tagSuggestions, newTagInput]);

  // ── Step collapse ───────────────────────────────────────────────────────

  const toggleStep = useCallback((i: number) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  }, []);

  const allCollapsed = collapsed.size === stepCount;
  const toggleCollapseAll = useCallback(() => {
    setCollapsed(allCollapsed ? new Set() : new Set(content.steps.map((_, i) => i)));
  }, [allCollapsed, content.steps]);

  // ── Following a branch to its target step ───────────────────────────────

  const contentStepsRef = useRef(content.steps);
  contentStepsRef.current = content.steps;

  const expandBeforeJump = useCallback((key: string) => {
    const index = contentStepsRef.current.findIndex((s, i) => stepKey(s, i) === key);
    if (index === -1) return;
    setCollapsed((prev) => {
      if (!prev.has(index)) return prev;
      const next = new Set(prev);
      next.delete(index);
      return next;
    });
  }, []);

  const { registerStepNode, jumpToStep, isFlashed } = useStepJump(expandBeforeJump);

  // ── Run mode ────────────────────────────────────────────────────────────

  const startRun = useCallback(() => {
    setRunMode(true);
    setRunDone(0);
    setAckError(null);
  }, []);

  const exitRun = useCallback(() => {
    if (limits.sopAnalytics && stepCount > 0) {
      void logRunEvent(sop.id, stepCount, runDone, false);
    }
    setRunMode(false);
  }, [limits.sopAnalytics, sop.id, stepCount, runDone]);

  /** The walkthrough reports its own progress: a run's "steps done" is how
   *  far along the answered path the reader got, not how many boxes on the
   *  full document are ticked. */
  const handleRunProgress = useCallback((doneCount: number) => {
    setRunDone(doneCount);
  }, []);

  const handleFinishRun = useCallback(
    async (doneCount: number) => {
      if (!limits.sopAnalytics) {
        setRunMode(false);
        return;
      }
      setAckLoading(true);
      setAckError(null);
      const result = await acknowledgeSop(sop.id);
      setAckLoading(false);
      if (result.error) {
        setAckError(result.error);
        return;
      }
      setAck({ acknowledgedAt: result.acknowledgedAt!, contentVersion: result.contentVersion! });
      if (stepCount > 0) {
        void logRunEvent(sop.id, stepCount, doneCount, true);
      }
      setRunMode(false);
    },
    [limits.sopAnalytics, sop.id, stepCount]
  );

  // Escape leaves the run, the way it closes any other focused surface.
  // An open image lightbox swallows the key first, so the first Escape closes
  // the image and the second leaves the run.
  useEffect(() => {
    if (!runMode) return;
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === "Escape") exitRun();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [runMode, exitRun]);

  // ── Mark as read (independent of run mode) ─────────────────────────────

  const handleAcknowledge = useCallback(async () => {
    setAckLoading(true);
    setAckError(null);
    const result = await acknowledgeSop(sop.id);
    setAckLoading(false);
    if (result.error) {
      setAckError(result.error);
      return;
    }
    setAck({ acknowledgedAt: result.acknowledgedAt!, contentVersion: result.contentVersion! });
  }, [sop.id]);

  const ackState: "confirmed" | "stale" | "default" = !ack
    ? "default"
    : ack.contentVersion === sop.content_version
      ? "confirmed"
      : "stale";

  // ── Verify / mark as current ─────────────────────────────────────────────

  const handleVerify = useCallback(async () => {
    setVerifyLoading(true);
    setVerifyError(null);
    const result = await verifySop(sop.id);
    setVerifyLoading(false);
    if (result.error) {
      setVerifyError(result.error);
      return;
    }
    if (result.verifiedAt) {
      const dueAt = computeReviewDueAt(result.verifiedAt, sop.review_cadence);
      setSop((prev) => ({ ...prev, verified_at: result.verifiedAt!, review_due_at: dueAt }));
    }
  }, [sop.id, sop.review_cadence]);

  const unsharedLinkedSops = useMemo(
    () => linkedSopTargets.filter((target) => !target.shared),
    [linkedSopTargets]
  );

  // ── Share ────────────────────────────────────────────────────────────────

  const handleGenerateShare = useCallback(async () => {
    setShareError(null);
    setShareLoading(true);
    const result = await generateShareToken(sop.id);
    setShareLoading(false);
    if (result.error) {
      setShareError(result.upgradeRequired ? "upgrade_required" : result.error);
      return;
    }
    setShareToken(result.shareToken ?? null);
  }, [sop.id]);

  const handleOpenShare = useCallback(() => {
    setShareOpen(true);
    setShareError(null);
    // Loaded when the panel opens rather than with the page: most visits never
    // open it, and the answer can change under you (someone else shares the
    // linked SOP) between page load and the moment it matters.
    setLinkedSopsError(null);
    void getLinkedSopStatus(sop.id).then((result) => {
      setLinkedSopTargets(result.targets ?? []);
    });
    if (shareToken) return;
    void handleGenerateShare();
  }, [shareToken, handleGenerateShare, sop.id]);

  const handleShareLinkedSops = useCallback(async () => {
    const ids = linkedSopTargets.filter((t) => !t.shared).map((t) => t.id);
    if (ids.length === 0) return;
    setLinkedSopsSharing(true);
    setLinkedSopsError(null);
    const result = await shareLinkedSops(ids);
    setLinkedSopsSharing(false);
    if (result.error) {
      setLinkedSopsError(result.error);
      return;
    }
    setLinkedSopTargets((prev) => prev.map((t) => ({ ...t, shared: true })));
  }, [linkedSopTargets]);

  const handleRevokeShare = useCallback(async () => {
    setShareLoading(true);
    const result = await revokeShareToken(sop.id);
    setShareLoading(false);
    if (result.error) {
      setShareError(result.error);
      return;
    }
    setShareToken(null);
    setShareError(null);
  }, [sop.id]);

  const handleCopyShareLink = useCallback(() => {
    if (!shareUrl) return;
    navigator.clipboard.writeText(shareUrl).then(() => {
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 1800);
    });
  }, [shareUrl]);

  const handleCopyEmbedSnippet = useCallback(() => {
    if (!embedSnippet) return;
    navigator.clipboard.writeText(embedSnippet).then(() => {
      setEmbedCopied(true);
      setTimeout(() => setEmbedCopied(false), 1800);
    });
  }, [embedSnippet]);

  // ── Teams ────────────────────────────────────────────────────────────────

  const handleOpenTeams = useCallback(async () => {
    setTeamsOpen(true);
    setTeamsError(null);
    setTeamsLoading(true);
    const result = await getSopTeams(sop.id);
    setTeamsLoading(false);
    if (result.error) {
      setTeamsError(result.error);
      return;
    }
    setSopTeams(result.teams ?? []);
  }, [sop.id]);

  const handleToggleTeam = useCallback(
    async (teamId: string) => {
      const existing = sopTeams.find((t) => t.teamId === teamId);
      setSavingTeamId(teamId);
      setTeamsError(null);
      if (existing) {
        const result = await removeTeamSop(teamId, existing.teamSopId);
        setSavingTeamId(null);
        if (result.error) {
          setTeamsError(result.error);
          return;
        }
        setSopTeams((prev) => prev.filter((t) => t.teamId !== teamId));
      } else {
        const result = await addTeamSop(teamId, sop.id);
        setSavingTeamId(null);
        if (result.error) {
          setTeamsError(result.error);
          return;
        }
        const team = teams.find((t) => t.id === teamId);
        if (team) {
          setSopTeams((prev) => [
            ...prev,
            { teamSopId: `pending-${teamId}`, teamId, teamName: team.name },
          ]);
        }
        // Assigning a SOP to a team without the SOPs it links to hands that
        // team a procedure with dead references in it, since a team-scoped
        // member sees those links as inert text. Checked right after the
        // assignment, where the fix is still one click.
        void getTeamLinkGaps(teamId, [sop.id]).then((result) => {
          const gaps = result.gaps ?? [];
          if (gaps.length === 0 || !team) return;
          setTeamLinkGaps({ teamId, teamName: team.name, gaps });
        });
      }
    },
    [sopTeams, sop.id, teams]
  );

  const handleAddTeamLinkGaps = useCallback(async () => {
    if (!teamLinkGaps) return;
    setTeamGapsAdding(true);
    const result = await addTeamSops(
      teamLinkGaps.teamId,
      teamLinkGaps.gaps.map((gap) => gap.id)
    );
    setTeamGapsAdding(false);
    if (result.error) {
      setTeamsError(result.error);
      return;
    }
    setTeamLinkGaps(null);
  }, [teamLinkGaps]);

  // ── Individual access (per-user SOP grants) ─────────────────────────────────

  /**
   * Who an individual grant can actually change something for.
   *
   * Excludes the person doing the granting: they are an owner or manager (the
   * panel is theirs alone), so they already see every SOP and a grant to
   * themselves is a row that does nothing.
   *
   * Also excludes anyone who is not team-scoped. Owners, managers, and editors
   * have account-wide visibility, and a member who belongs to no team is
   * unrestricted too (see getVisibleSopIds) - offering to "grant" them access
   * they already have reads as though it were doing something.
   */
  const availableGrantMembers = useMemo(
    () =>
      members.filter(
        (m) =>
          m.user_id !== currentUserId &&
          m.isTeamScoped &&
          !sopGrants.some((g) => g.userId === m.user_id)
      ),
    [members, sopGrants, currentUserId]
  );

  /** Nobody in this workspace has restricted visibility to widen. */
  const noRestrictedMembers = useMemo(
    () => members.every((m) => m.user_id === currentUserId || !m.isTeamScoped),
    [members, currentUserId]
  );

  /**
   * Is there another *member* who could be asked to confirm they read this?
   *
   * Members only, deliberately. Acknowledgement is a member-level record
   * (sop_acknowledgements is keyed by user_id) and the analytics coverage it
   * feeds counts members; a guest has no account and confirms their reading
   * by completing their task instead. Counting guests here made a workspace
   * of one show "Mark as read" the moment a task was assigned, and tied the
   * bar's visibility to the viewer's role, since guests only load for
   * owners and managers.
   */
  const hasAudience = members.length > 1;

  const handleOpenAccess = useCallback(async () => {
    setAccessOpen(true);
    setAccessError(null);
    setAccessLoading(true);
    const result = await getSopGrants(sop.id);
    setAccessLoading(false);
    if (result.error) {
      setAccessError(result.error);
      return;
    }
    setSopGrants(result.grants ?? []);
  }, [sop.id]);

  const handleGrantAccess = useCallback(async () => {
    if (!selectedGrantUserId) return;
    setGrantingAccess(true);
    setAccessError(null);
    const result = await grantSopAccess(sop.id, selectedGrantUserId, selectedGrantRole);
    setGrantingAccess(false);
    if (result.error) {
      setAccessError(result.error);
      return;
    }
    setSopGrants((prev) => [
      ...prev,
      { userId: selectedGrantUserId, role: selectedGrantRole, addedAt: new Date().toISOString() },
    ]);
    const grantedUserId = selectedGrantUserId;
    setSelectedGrantUserId("");

    // Access to one procedure is not access to the ones it points at. Checked
    // against that person's own visibility, which an owner cannot eyeball:
    // everything looks reachable from an account that can see everything.
    void getMemberLinkGaps(sop.id, grantedUserId).then((gapResult) => {
      const gaps = gapResult.gaps ?? [];
      if (gaps.length === 0) return;
      const member = members.find((m) => m.user_id === grantedUserId);
      setMemberLinkGaps({
        userId: grantedUserId,
        name: member ? displayName(member.name, member.email) : "They",
        gaps,
      });
    });
  }, [sop.id, selectedGrantUserId, selectedGrantRole, members]);

  const handleGrantMemberLinkGaps = useCallback(async () => {
    if (!memberLinkGaps) return;
    setMemberGapsGranting(true);
    const result = await grantSopAccessBulk(
      memberLinkGaps.gaps.map((gap) => gap.id),
      memberLinkGaps.userId
    );
    setMemberGapsGranting(false);
    if (result.error) {
      setAccessError(result.error);
      return;
    }
    setMemberLinkGaps(null);
  }, [memberLinkGaps]);

  const handleRevokeAccess = useCallback(
    async (userId: string) => {
      setRevokingGrantUserId(userId);
      setAccessError(null);
      const result = await revokeSopAccess(sop.id, userId);
      setRevokingGrantUserId(null);
      if (result.error) {
        setAccessError(result.error);
        return;
      }
      setSopGrants((prev) => prev.filter((g) => g.userId !== userId));
    },
    [sop.id]
  );

  // ── Organize (folder + tags) ────────────────────────────────────────────

  const handleMoveFolder = useCallback(
    async (folderId: string | null) => {
      const previous = sopFolderId;
      setSopFolderId(folderId);
      setFolderSaving(true);
      setOrganizeError(null);
      const result = await moveSopToFolder(sop.id, folderId);
      setFolderSaving(false);
      if (result.error) {
        setSopFolderId(previous);
        setOrganizeError(result.error);
      }
    },
    [sop.id, sopFolderId]
  );

  const handleAddTag = useCallback(
    async (rawName?: string) => {
      const name = (rawName ?? newTagInput).trim();
      if (!name) return;
      if (sopTagList.some((t) => t.name.toLowerCase() === name.toLowerCase())) {
        setNewTagInput("");
        setTagDropdownOpen(false);
        return;
      }
      setTagSaving(true);
      setOrganizeError(null);
      const result = await addTagToSop(sop.id, name);
      setTagSaving(false);
      if (result.error || !result.tagId || !result.tagName) {
        setOrganizeError(result.error ?? "Failed to add tag.");
        return;
      }
      setSopTagList((prev) => [...prev, { id: result.tagId!, name: result.tagName! }]);
      setNewTagInput("");
      setTagDropdownOpen(false);
    },
    [newTagInput, sop.id, sopTagList]
  );

  const handleRemoveTag = useCallback(
    async (tagId: string) => {
      const previous = sopTagList;
      setSopTagList((prev) => prev.filter((t) => t.id !== tagId));
      const result = await removeTagFromSop(sop.id, tagId);
      if (result.error) {
        setSopTagList(previous);
        setOrganizeError(result.error);
      }
    },
    [sop.id, sopTagList]
  );

  const handleSetReviewCycle = useCallback(
    async (cadence: typeof reviewCadence, verifierId: string | null) => {
      const previousCadence = reviewCadence;
      const previousVerifier = assignedVerifierId;
      setReviewCadenceState(cadence);
      setAssignedVerifierId(verifierId);
      setReviewSaving(true);
      setReviewCycleError(null);
      const result = await setReviewCycle(sop.id, cadence, verifierId);
      setReviewSaving(false);
      if (result.error) {
        setReviewCadenceState(previousCadence);
        setAssignedVerifierId(previousVerifier);
        setReviewCycleError(result.error);
        return;
      }
      setSop((prev) => ({
        ...prev,
        review_cadence: cadence,
        assigned_verifier_id: verifierId,
        review_due_at: result.reviewDueAt ?? null,
      }));
    },
    [sop.id, reviewCadence, assignedVerifierId]
  );

  const handleToggleRequireReview = useCallback(
    async (checked: boolean) => {
      const previous = requireReview;
      setRequireReview(checked);
      setRequireReviewSaving(true);
      setReviewCycleError(null);
      const result = await setSopRequireReview(sop.id, checked);
      setRequireReviewSaving(false);
      if (result.error) {
        setRequireReview(previous);
        setReviewCycleError(result.error);
        return;
      }
      setSop((prev) => ({ ...prev, require_review: checked }));
    },
    [sop.id, requireReview]
  );

  // ── Assign as Task (guests) ─────────────────────────────────────────────

  const handleOpenAssign = useCallback(async () => {
    setAssignOpen(true);
    setAssignError(null);
    setAssignLoading(true);
    const result = await getSopTasks(sop.id);
    setAssignLoading(false);
    if (result.error) {
      setAssignError(result.error);
      return;
    }
    const liveTasks = (result.tasks ?? []).filter((t) => !t.revokedAt);
    setAssignedGuestIds(new Set(liveTasks.map((t) => t.guestMemberId)));
    // Completion was already being fetched and thrown away, which is why a
    // finished task was invisible everywhere in the app.
    setTaskByGuestId(
      new Map(liveTasks.map((task) => [task.guestMemberId, task] as const))
    );
  }, [sop.id]);

  const handleAssignTask = useCallback(
    async (guestId: string) => {
      setAssigningGuestId(guestId);
      setAssignError(null);
      const result = await assignSopTask(sop.id, guestId);
      setAssigningGuestId(null);
      if (result.error) {
        setAssignError(result.error);
        return;
      }
      setAssignedGuestIds((prev) => new Set(prev).add(guestId));
      void checkGuestLinkGaps(guestId);
    },
    // checkGuestLinkGaps is declared below and is stable for this component's
    // lifetime; listing it here would need it hoisted above two other handlers
    // for no behavioural gain.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sop.id]
  );

  const handleAssignNewGuest = useCallback(async () => {
    const trimmedEmail = newGuestEmail.trim();
    if (!trimmedEmail) {
      setAssignError("Enter an email address.");
      return;
    }
    setAssigningNewGuest(true);
    setAssignError(null);
    const result = await assignSopTaskToNewGuest(sop.id, trimmedEmail, newGuestName.trim() || undefined);
    setAssigningNewGuest(false);
    if (result.error && !result.success) {
      setAssignError(result.error);
      return;
    }
    const newGuest = result.guest;
    if (newGuest) {
      setLocalGuests((prev) =>
        prev.some((g) => g.id === newGuest.id)
          ? prev
          : [
              {
                id: newGuest.id,
                name: newGuest.name,
                email: newGuest.email,
                accessExpiresAt: newGuest.accessExpiresAt,
                createdAt: new Date().toISOString(),
                taskCount: 1,
              },
              ...prev,
            ]
      );
      setAssignedGuestIds((prev) => new Set(prev).add(newGuest.id));
      void checkGuestLinkGaps(newGuest.id, newGuest.email);
    }
    if (result.error) setAssignError(result.error);
    setNewGuestName("");
    setNewGuestEmail("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sop.id, newGuestEmail, newGuestName]);

  // A guest has no library: the only SOPs they can open are the ones assigned
  // to them, so a link to anything else reads as inert text mid-procedure.
  const checkGuestLinkGaps = useCallback(
    async (guestId: string, fallbackLabel?: string) => {
      const result = await getGuestLinkGaps(sop.id, guestId);
      const gaps = result.gaps ?? [];
      if (gaps.length === 0) return;
      const guest = localGuests.find((g) => g.id === guestId);
      setGuestLinkGaps({
        guestId,
        label: guest?.name || guest?.email || fallbackLabel || "This guest",
        gaps,
      });
    },
    [sop.id, localGuests]
  );

  const handleAssignGuestLinkGaps = useCallback(async () => {
    if (!guestLinkGaps) return;
    setGuestGapsAssigning(true);
    const result = await assignSopTasksBulk(
      guestLinkGaps.gaps.map((gap) => gap.id),
      guestLinkGaps.guestId
    );
    setGuestGapsAssigning(false);
    if (result.error && !result.success) {
      setAssignError(result.error);
      return;
    }
    setGuestLinkGaps(null);
  }, [guestLinkGaps]);

  // ── Edit / save ──────────────────────────────────────────────────────────

  const handleSave = useCallback(
    (draft: SopDraft) => {
      setSaveError(null);
      startSave(async () => {
        const result = await submitSopDraft(sop.id, draft);
        if (result.error) {
          setSaveError(result.error);
          return;
        }

        if (!result.appliedDirectly) {
          // Held for review - keep showing the current live content, just
          // flag that a draft is now pending.
          setMode("read");
          setPendingDraft(
            result.draftId ? { id: result.draftId, submittedAt: new Date().toISOString() } : null
          );
          return;
        }

        setSop((prev) => ({
          ...prev,
          title: draft.title,
          trigger: draft.trigger,
          steps: draft.steps,
          roles: draft.roles,
          notes: draft.notes,
          definitions: draft.definitions,
          content_version: prev.content_version + 1,
          updated_at: new Date().toISOString(),
        }));
        setMode("read");
        setCollapsed(new Set(draft.steps.map((_, i) => i).filter((i) => i !== 0)));
        setJustSaved(true);
        setTimeout(() => setJustSaved(false), 3000);
        router.refresh();
      });
    },
    [sop.id, router]
  );

  const handleRestored = useCallback((draft: SopDraft) => {
    setSop((prev) => ({
      ...prev,
      title: draft.title,
      trigger: draft.trigger,
      steps: draft.steps,
      roles: draft.roles,
      notes: draft.notes,
      definitions: draft.definitions,
      content_version: prev.content_version + 1,
    }));
    setTab("steps");
    router.refresh();
  }, [router]);

  // ── Delete ───────────────────────────────────────────────────────────────

  // Counted only, never intercepted: the link is an ordinary in-app
  // navigation and stays one. A link this reader cannot open was rewritten
  // server-side to a <span>, so it cannot be matched here.
  const handleSopLinkClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest?.("a[data-sop-link]")) {
      trackSopLinkFollowed("dashboard");
      return;
    }
    // A link to a SOP outside this reader's teams renders as inert text
    // carrying the target id. Clicking it is how they ask for access, which
    // beats hunting for whoever owns the other team.
    const blocked = target.closest?.("[data-sop-request]");
    const requestId = blocked?.getAttribute("data-sop-request");
    if (requestId) {
      setAccessRequestTarget(requestId);
      setAccessRequestState("idle");
      setAccessRequestError(null);
    }
  }, []);

  const handleSendAccessRequest = useCallback(async () => {
    if (!accessRequestTarget) return;
    setAccessRequestState("sending");
    setAccessRequestError(null);
    const result = await requestSopAccess(accessRequestTarget);
    if (result.error) {
      setAccessRequestState("idle");
      setAccessRequestError(result.error);
      return;
    }
    setAccessRequestState("sent");
  }, [accessRequestTarget]);

  const handleResolveAccessRequest = useCallback(
    async (requestId: string, decision: "approved" | "denied") => {
      setResolvingRequestId(requestId);
      const result = await resolveSopAccessRequest(requestId, decision);
      setResolvingRequestId(null);
      if (result.error) return;
      setPendingRequests((prev) => prev.filter((request) => request.id !== requestId));
    },
    []
  );

  const handleDelete = useCallback(() => {
    startDelete(async () => {
      const result = await deleteSop(sop.id);
      if (!result.error) {
        router.push("/dashboard/sops");
      }
    });
  }, [sop.id, router]);

  // ── Edit mode render ─────────────────────────────────────────────────────

  if (mode === "edit") {
    return (
      <div className={styles.page}>
        <Link href="/dashboard/sops" className={styles.backLink}>
          <ChevronLeft size={14} aria-hidden="true" /> Back to SOPs
        </Link>
        {saveError && (
          <div className={styles.errorBanner}>
            <span>{saveError}</span>
            <button type="button" className={styles.errorDismiss} onClick={() => setSaveError(null)} aria-label="Dismiss">
              <X size={14} />
            </button>
          </div>
        )}
        <SopDraftEditor
          draft={rowToDraft(sop)}
          onStartOver={() => setMode("read")}
          onSave={handleSave}
          isSaving={isSaving}
          cancelLabel="Cancel"
          saveLabel="Save changes"
          savingLabel="Saving…"
          sopLinking={{
            currentSopId: sop.id,
            locked: !limits.sopLinks,
            onLockedClick: () => setLockedFeature("sopLinks"),
          }}
        />
        {/* Edit mode returns before the read-mode render below, so the paywall
            modal needs its own mount here or a locked click would do nothing. */}
        {lockedFeature && (
          <UpgradeModal feature={lockedFeature} onClose={() => setLockedFeature(null)} />
        )}
      </div>
    );
  }

  // ── Run mode render ──────────────────────────────────────────────────────
  //
  // Running a procedure is its own mode, not a variation of reading one: it
  // takes the whole screen and shows the one step being worked on and nothing
  // else. Everything the page carries for readers and owners - tabs, sharing,
  // access, folders, review cycles, roles, glossary, images, banners - is
  // gone until the run ends, because none of it is the task.

  if (runMode) {
    return (
      <div className={styles.page} aria-label={`Running ${content.title}`}>
        {/* SopRunView carries the same chrome the page reads in - description,
            trigger, cards, glossary - because a run is this document being
            worked, not a different one. The assigned-task page runs a SOP
            through the same component, so an assignee sees this screen too.
            Keyed on the content being run so switching to a translation
            preview starts a clean run rather than resuming a position in a
            different document. */}
        <SopRunView
          title={content.title}
          notes={content.notes}
          trigger={content.trigger}
          steps={content.steps}
          roles={content.roles}
          definitions={content.definitions}
          resolvedRichText={resolvedRichText}
          doneCount={runDone}
          exitLabel="Exit run"
          exitIcon={<X size={15} aria-hidden="true" />}
          onExit={exitRun}
          walkthroughKey={previewTranslation?.id ?? "original"}
          onFinish={handleFinishRun}
          onProgress={handleRunProgress}
          finishLabel="Finish and mark as read"
          finishing={ackLoading}
          finishError={ackError}
        />
      </div>
    );
  }

  // ── Read mode render ──────────────────────────────────────────────────────

  return (
    <div className={styles.page} onClick={handleSopLinkClick}>
      <Link href="/dashboard/sops" className={styles.backLink}>
        <ChevronLeft size={14} aria-hidden="true" /> Back to SOPs
      </Link>

      <div className={styles.header}>
        <div className={styles.headerLeft}>
          <h1 className={styles.title}>{content.title}</h1>
          {content.notes && (
            <p className={styles.description}>
              {highlightDefinitions(content.notes, content.definitions, styles.glossaryTerm)}
            </p>
          )}
          <div className={styles.statStrip}>
            <span className={`${styles.badge} ${badgeClass[sop.input_type] ?? ""}`}>
              {INPUT_TYPE_LABELS[sop.input_type] ?? sop.input_type}
            </span>
            <span className={styles.statDivider} />
            <span className={styles.statItem}>{stepCount} step{stepCount !== 1 ? "s" : ""}</span>
            <span className={styles.statDivider} />
            <span className={styles.statItem}>Updated {relativeTime(sop.updated_at)}</span>
            {justSaved && (
              <span className={styles.savedBadge}>
                <Check size={12} strokeWidth={3} aria-hidden="true" /> Saved
              </span>
            )}
          </div>
          {(currentFolderName || sopTagList.length > 0) && (
            <div className={styles.metaChipRow}>
              {currentFolderName && (
                <span className={styles.folderChip}>
                  <Folder size={11} aria-hidden="true" /> {currentFolderName}
                </span>
              )}
              {sopTagList.map((tag) => (
                <span key={tag.id} className={styles.tagChip}>
                  <Tag size={11} aria-hidden="true" /> {tag.name}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* ── Full action row: desktop/tablet only ── */}
        <div className={`${styles.headerActions} ${styles.headerActionsDesktop}`}>
          {limits.sopAnalytics && (
            <Button type="button" variant="outline" size="sm" onClick={startRun} disabled={stepCount === 0}>
              <Play size={14} aria-hidden="true" /> Start
            </Button>
          )}
          {canEdit && (
            <Button type="button" variant="outline" size="sm" onClick={() => { setPreviewTranslation(null); setMode("edit"); }}>
              <Pencil size={14} aria-hidden="true" /> Edit
            </Button>
          )}
          {limits.shareLinks && (
            <button
              type="button"
              className={`${styles.shareBtn} ${shareToken ? styles.shareBtnActive : ""}`}
              onClick={handleOpenShare}
            >
              <Share2 size={14} aria-hidden="true" /> Share
              {shareToken && <span className={styles.shareBtnDot} aria-hidden="true" />}
            </button>
          )}
          {canManageTeams && (limits.teams ? (
            <button type="button" className={styles.shareBtn} onClick={handleOpenTeams}>
              <Users size={14} aria-hidden="true" /> Teams
            </button>
          ) : lockedToolbarBtn("teams", Users, "Teams"))}
          {canManageTeams && (limits.sopGrants ? (
            <button type="button" className={styles.shareBtn} onClick={handleOpenAccess}>
              <UserPlus size={14} aria-hidden="true" /> Access
            </button>
          ) : lockedToolbarBtn("sopGrants", UserPlus, "Access"))}
          {canManageTeams && (limits.guestTasks ? (
            <button type="button" className={styles.shareBtn} onClick={handleOpenAssign}>
              <UserPlus size={14} aria-hidden="true" /> Assign as Task
            </button>
          ) : lockedToolbarBtn("guestTasks", UserPlus, "Assign as Task"))}
          {canEdit && (limits.tagsAndFolders ? (
            <button type="button" className={styles.shareBtn} onClick={() => setOrganizeOpen(true)}>
              <Folder size={14} aria-hidden="true" /> Organize
            </button>
          ) : lockedToolbarBtn("tagsAndFolders", Folder, "Organize"))}
          {canManageTeams && (limits.reviewCycles ? (
            <button type="button" className={styles.shareBtn} onClick={() => setReviewCycleOpen(true)}>
              <Clock size={14} aria-hidden="true" /> Review cycle
            </button>
          ) : lockedToolbarBtn("reviewCycles", Clock, "Review cycle"))}
          {canDelete && (
            <Button type="button" variant="ghost" size="sm" onClick={() => setDeleteOpen(true)}>
              <Trash2 size={14} aria-hidden="true" />
            </Button>
          )}
        </div>

        {/* ── Condensed action row: mobile only. Primary actions stay visible,
             everything else lives behind "More" so the header doesn't turn
             into a wall of buttons on a small screen. ── */}
        <div className={`${styles.headerActions} ${styles.headerActionsMobile}`}>
          {limits.sopAnalytics && (
            <Button type="button" variant="outline" size="sm" onClick={startRun} disabled={stepCount === 0}>
              <Play size={14} aria-hidden="true" /> Start
            </Button>
          )}
          {limits.shareLinks && (
            <button
              type="button"
              className={`${styles.shareBtn} ${shareToken ? styles.shareBtnActive : ""}`}
              onClick={handleOpenShare}
            >
              <Share2 size={14} aria-hidden="true" /> Share
              {shareToken && <span className={styles.shareBtnDot} aria-hidden="true" />}
            </button>
          )}
          {(canEdit || canManageTeams || canDelete) && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" className={styles.moreBtn} aria-label="More actions">
                  <MoreHorizontal size={16} aria-hidden="true" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {canEdit && (
                  <DropdownMenuItem onSelect={() => { setPreviewTranslation(null); setMode("edit"); }}>
                    <Pencil size={14} aria-hidden="true" /> Edit
                  </DropdownMenuItem>
                )}
                {canManageTeams && (limits.teams ? (
                  <DropdownMenuItem onSelect={handleOpenTeams}>
                    <Users size={14} aria-hidden="true" /> Teams
                  </DropdownMenuItem>
                ) : lockedMenuItem("teams", Users, "Teams"))}
                {canManageTeams && (limits.sopGrants ? (
                  <DropdownMenuItem onSelect={handleOpenAccess}>
                    <UserPlus size={14} aria-hidden="true" /> Access
                  </DropdownMenuItem>
                ) : lockedMenuItem("sopGrants", UserPlus, "Access"))}
                {canManageTeams && (limits.guestTasks ? (
                  <DropdownMenuItem onSelect={handleOpenAssign}>
                    <UserPlus size={14} aria-hidden="true" /> Assign as Task
                  </DropdownMenuItem>
                ) : lockedMenuItem("guestTasks", UserPlus, "Assign as Task"))}
                {canEdit && (limits.tagsAndFolders ? (
                  <DropdownMenuItem onSelect={() => setOrganizeOpen(true)}>
                    <Folder size={14} aria-hidden="true" /> Organize
                  </DropdownMenuItem>
                ) : lockedMenuItem("tagsAndFolders", Folder, "Organize"))}
                {canManageTeams && (limits.reviewCycles ? (
                  <DropdownMenuItem onSelect={() => setReviewCycleOpen(true)}>
                    <Clock size={14} aria-hidden="true" /> Review cycle
                  </DropdownMenuItem>
                ) : lockedMenuItem("reviewCycles", Clock, "Review cycle"))}
                {canDelete && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem destructive onSelect={() => setDeleteOpen(true)}>
                      <Trash2 size={14} aria-hidden="true" /> Delete
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      {lockedFeature && (
        <UpgradeModal feature={lockedFeature} onClose={() => setLockedFeature(null)} />
      )}

      {pendingDraft && (
        <div className={styles.stalenessBar}>
          <AlertTriangle size={16} className={styles.stalenessBarIcon} aria-hidden="true" />
          <span className={styles.stalenessBarText}>
            <strong>Your edit is pending review.</strong> A Team Manager or Manager needs to
            approve it before it goes live.
          </span>
        </div>
      )}

      {stale && (
        <div className={`${styles.stalenessBar} ${stale === "aging" ? styles.stalenessBarAging : ""}`}>
          <AlertTriangle
            size={16}
            className={stale === "aging" ? styles.stalenessBarAgingIcon : styles.stalenessBarIcon}
            aria-hidden="true"
          />
          <span className={styles.stalenessBarText}>
            <strong>
              {stale === "reviewDue"
                ? "This SOP is due for review."
                : stale === "stale"
                ? "This SOP may be outdated."
                : "Getting old."}
            </strong>{" "}
            {stale === "reviewDue"
              ? `Scheduled review (${CADENCE_LABELS[sop.review_cadence].toLowerCase()}) came due ${formatDate(sop.review_due_at!)}.`
              : `Last verified ${formatDate(sop.verified_at)} (${daysSince(sop.verified_at)} days ago).`}
            {verifyError && <span className={styles.ackError}> {verifyError}</span>}
          </span>
          <div className={styles.stalenessBarActions}>
            <button type="button" className={styles.markCurrentBtn} onClick={handleVerify} disabled={verifyLoading}>
              {verifyLoading ? <Loader2 size={13} className={styles.spinIcon} aria-hidden="true" /> : <ShieldCheck size={13} aria-hidden="true" />}
              Mark as current
            </button>
          </div>
        </div>
      )}

      {limits.sopAnalytics && hasAudience && (
        <>
          {ackState === "confirmed" && ack && (
            <div className={styles.ackBarConfirmed}>
              <Check size={14} strokeWidth={3} aria-hidden="true" />
              Read <span className={styles.ackBarWhen}>· {relativeTime(ack.acknowledgedAt)}</span>
            </div>
          )}
          {ackState === "stale" && (
            <div className={styles.ackBarStale}>
              <div className={styles.ackBarStaleLeft}>
                <AlertTriangle size={15} aria-hidden="true" />
                <span>You read an earlier version of this SOP.</span>
              </div>
              <button type="button" className={`${styles.ackBtn} ${styles.ackBtnStale}`} onClick={handleAcknowledge} disabled={ackLoading}>
                {ackLoading ? <Loader2 size={13} className={styles.ackSpinner} aria-hidden="true" /> : <Check size={13} aria-hidden="true" />}
                Mark as read
              </button>
            </div>
          )}
          {ackState === "default" && (
            <div className={styles.ackBarDefault}>
              <span className={styles.ackBarHint}>Confirm you&apos;ve read this SOP.</span>
              <button type="button" className={styles.ackBtn} onClick={handleAcknowledge} disabled={ackLoading}>
                {ackLoading ? <Loader2 size={13} className={styles.ackSpinner} aria-hidden="true" /> : <Check size={13} aria-hidden="true" />}
                Mark as read
              </button>
              {ackError && <p className={styles.ackError}>{ackError}</p>}
            </div>
          )}
        </>
      )}

      {previewTranslation && (
        <div className={styles.previewBanner}>
          <span>
            Previewing the <strong>{localeLabel(previewTranslation.locale)}</strong> translation as the original. Not saved, resets on refresh.
          </span>
          <span className={styles.previewBannerActions}>
            <button type="button" className={styles.editCopyBtn} onClick={() => setPreviewTranslation(null)}>
              Exit preview
            </button>
          </span>
        </div>
      )}

      <div className={styles.tabBar}>
        <button type="button" className={`${styles.tabBtn} ${tab === "steps" ? styles.tabBtnActive : ""}`} onClick={() => setTab("steps")}>
          Steps
        </button>
        {/* Shown on every plan, unlike the other Pro tabs. Snapshots are
            written whatever the plan, so a Free workspace already has history
            waiting: the panel shows how much, locked, rather than hiding the
            fact that it exists. Reading and restoring stay server-gated. */}
        <button type="button" className={`${styles.tabBtn} ${tab === "history" ? styles.tabBtnActive : ""}`} onClick={() => setTab("history")}>
          Version History
          {!limits.versionHistory && (
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-label="Pro feature"
              className={styles.tabLockIcon}
            >
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
          )}
        </button>
        <button type="button" className={`${styles.tabBtn} ${tab === "analytics" ? styles.tabBtnActive : ""}`} onClick={() => setTab("analytics")}>
          Analytics
          {!limits.sopAnalytics && (
            <span className={styles.tabLockIcon} aria-label="Sendabrief Pro feature">
              <LockIcon size={12} />
            </span>
          )}
        </button>
        {limits.translations && (
          <button type="button" className={`${styles.tabBtn} ${tab === "translations" ? styles.tabBtnActive : ""}`} onClick={() => setTab("translations")}>
            Translations
          </button>
        )}
      </div>

      {tab === "history" && (
        <VersionHistoryPanel sopId={sop.id} plan={plan} canRestore={canApprove} onRestored={handleRestored} currentDraft={rowToDraft(sop)} />
      )}

      {tab === "analytics" && <SopAnalyticsPanel sopId={sop.id} plan={plan} />}

      {tab === "translations" && (
        <SopTranslationsPanel
          sopId={sop.id}
          plan={plan}
          canApprove={canApprove}
          canEdit={canEdit}
          currentDraft={rowToDraft(sop)}
          onPreviewAsOriginal={(translation) => {
            setPreviewTranslation(translation);
            setTab("steps");
          }}
        />
      )}

      {tab === "steps" && (
        <div className={styles.cardGroup}>
          <div className={styles.card}>
            {content.trigger && (
              <div className={styles.section}>
                <p className={styles.sectionLabel}>Trigger</p>
                <p className={styles.sectionText}>{content.trigger}</p>
              </div>
            )}

            <div className={styles.section}>
              <div className={styles.sectionLabelRow}>
                <p className={styles.sectionLabel}>Steps ({stepCount})</p>
                <div className={styles.sectionLabelActions}>
                  <button type="button" className={styles.collapseAllBtn} onClick={() => setShowFlowchart((v) => !v)}>
                    <Workflow size={13} aria-hidden="true" /> {showFlowchart ? "Hide flow" : "Show flow"}
                  </button>
                  <button type="button" className={styles.collapseAllBtn} onClick={toggleCollapseAll}>
                    {allCollapsed ? <ChevronDown size={13} aria-hidden="true" /> : <ChevronUp size={13} aria-hidden="true" />}
                    {allCollapsed ? "Expand all" : "Collapse all"}
                  </button>
                </div>
              </div>

              {showFlowchart && (
                <div className={styles.flowchartPanel}>
                  <StepFlowchart steps={content.steps} />
                </div>
              )}

              {stepCount === 0 ? (
                <p className={styles.sectionEmpty}>No steps yet.</p>
              ) : (
                <ol className={styles.stepList}>
                  {content.steps.map((step, i) => {
                    const type = stepType(step);
                    const key = stepKey(step, i);
                    const isLast = i === content.steps.length - 1;
                    // null for SOPs saved before redundant bodies were
                    // stripped on write - those steps read as title-only.
                    const richText = renderableStepRichText(step);
                    // The header already prints the step title, so a step
                    // with nothing but a title has no body to open: showing
                    // one repeated the title back at the reader.
                    const hasDetails =
                      !!richText ||
                      !!step.screenshotUrl ||
                      !!step.extractedMediaUrl ||
                      !!step.narrationTranscript ||
                      !!step.sourceDocRef ||
                      type === "decision";
                    const isOpen = hasDetails && !collapsed.has(i);

                    return (
                      <li
                        key={key}
                        ref={(node) => {
                          registerStepNode(key, node);
                        }}
                        className={`${styles.stepItem}${isFlashed(key) ? ` ${styles.stepItemFlash}` : ""}`}
                      >
                        <div className={styles.stepTrack}>
                          <span
                            className={`${styles.stepNumber} ${
                              type === "decision" ? styles.stepNumberDecision : type === "end" ? styles.stepNumberEnd : ""
                            }`}
                            aria-hidden="true"
                          >
                            {/* Hovering swaps the type icon for the step's
                                number, which branch targets are written in. */}
                            {type === "decision" || type === "end" ? (
                              <>
                                <span className={styles.stepBadgeIcon}>
                                  {type === "decision" ? <GitBranch size={12} strokeWidth={2.5} /> : <Flag size={12} strokeWidth={2.5} />}
                                </span>
                                <span className={styles.stepBadgeOrder}>{step.order}</span>
                              </>
                            ) : (
                              step.order
                            )}
                          </span>
                          {!isLast && <span className={styles.stepConnector} aria-hidden="true" />}
                        </div>

                        <div className={styles.stepBody}>
                          <button
                            type="button"
                            className={styles.stepHeaderRow}
                            onClick={() => hasDetails && toggleStep(i)}
                            aria-expanded={hasDetails ? isOpen : undefined}
                          >
                            <span className={styles.stepTitle}>
                              {highlightDefinitions(stepDisplayTitle(step), content.definitions, styles.glossaryTerm)}
                              {type === "end" && <span className={styles.stepEndBadge}> · End</span>}
                            </span>
                            {step.sla && (
                              <>
                                <span className={styles.stepHeaderBreak} aria-hidden="true" />
                                <span className={styles.stepSlaBadge}>
                                  <Clock size={11} aria-hidden="true" /> {step.sla}
                                </span>
                              </>
                            )}
                            {hasDetails && (isOpen ? <ChevronUp size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />)}
                          </button>

                          {isOpen && (
                            <div className={styles.stepDetails}>
                              {richText && (
                                <div
                                  className={`${styles.stepTextBlock} ${styles.stepText}`}
                                  dangerouslySetInnerHTML={{
                                    __html: boldRolesInHtml(
                                      sanitizeStepHtml(
                                        pickResolvedRichText(
                                          resolvedRichText,
                                          stepKey(step, i),
                                          richText
                                        )
                                      ),
                                      content.roles
                                    ),
                                  }}
                                />
                              )}

                              {step.screenshotUrl && (
                                <button
                                  type="button"
                                  className={styles.stepScreenshotWrap}
                                  onClick={() => setLightboxImage(step.screenshotUrl!)}
                                  aria-label="View larger image"
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img src={step.screenshotUrl} alt="" className={styles.stepScreenshot} />
                                </button>
                              )}

                              {!step.screenshotUrl && step.extractedMediaUrl && (
                                <button
                                  type="button"
                                  className={styles.stepScreenshotWrap}
                                  onClick={() => setLightboxImage(step.extractedMediaUrl!)}
                                  aria-label="View larger image"
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img src={step.extractedMediaUrl} alt="" className={styles.stepScreenshot} />
                                </button>
                              )}

                              {step.narrationTranscript && (
                                <p className={styles.stepNarration}>
                                  <span className={styles.stepNarrationLabel}>Narration </span>
                                  {step.narrationTranscript}
                                </p>
                              )}

                              {step.sourceDocRef && (
                                <p className={styles.stepSourceRef}>
                                  <Paperclip size={11} aria-hidden="true" /> From {step.sourceDocRef.fileName}
                                  {step.sourceDocRef.page ? `, page ${step.sourceDocRef.page}` : ""}
                                  {step.sourceDocRef.section ? `: ${step.sourceDocRef.section}` : ""}
                                </p>
                              )}

                              {type === "decision" && (
                                <div className={styles.flowBranchList}>
                                  {(step.branches ?? []).map((branch) => {
                                    const dangling = isDanglingTarget(content.steps, branch.targetStepId);
                                    const target = content.steps.find((s) => s.id === branch.targetStepId);
                                    return (
                                      <div key={branch.id} className={styles.flowBranchRow}>
                                        <CornerDownRight size={12} strokeWidth={2.25} className={styles.flowBranchIcon} aria-hidden="true" />
                                        <span className={styles.flowBranchLabel}>{branch.label.trim() || "Untitled answer"}</span>
                                        {dangling ? (
                                          <span className={styles.flowBranchWarning}>
                                            <AlertTriangle size={11} strokeWidth={2.25} aria-hidden="true" />
                                            Deleted step
                                          </span>
                                        ) : branch.targetStepId === null ? (
                                          <span className={styles.flowBranchTargetPill}>
                                            <Flag size={10} strokeWidth={2.5} aria-hidden="true" />
                                            Ends procedure
                                          </span>
                                        ) : (
                                          /* Clicking the target pill follows
                                             the branch: scrolls to that step
                                             and flashes it. */
                                          <button
                                            type="button"
                                            className={`${styles.flowBranchTargetPill} ${styles.flowBranchTargetJump}`}
                                            onClick={() =>
                                              jumpToStep(
                                                target ? stepKey(target, content.steps.indexOf(target)) : null
                                              )
                                            }
                                            aria-label={target ? `Go to step ${target.order}: ${stepDisplayTitle(target)}` : undefined}
                                            title={target ? `Go to step ${target.order}` : undefined}
                                          >
                                            <span className={styles.flowBranchTargetNum}>{target?.order}</span>
                                            {target ? stepDisplayTitle(target) : ""}
                                          </button>
                                        )}
                                      </div>
                                    );
                                  })}
                                  {(step.branches ?? []).length === 0 && (
                                    <p className={styles.flowBranchEmpty}>No answers added yet</p>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          </div>

          {content.roles.length > 0 && (
            <div className={styles.printGroup}>
              <div className={styles.section}>
                <p className={styles.sectionLabel}>Roles</p>
                <div className={styles.rolesRow}>
                  {content.roles.map((role) => (
                    <span key={role} className={styles.roleChip}>{role}</span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {sop.unattached_media.length > 0 && (
            <div className={styles.printGroup}>
              <div className={styles.section}>
                <p className={styles.sectionLabel}>
                  {sop.unattached_media.length} {sop.unattached_media.length === 1 ? "Image" : "Images"}
                </p>
                <div className={styles.attachmentsGrid}>
                  {sop.unattached_media.map((url) => (
                    <div key={url} className={styles.attachmentCard}>
                      <button
                        type="button"
                        className={styles.attachmentThumbWrap}
                        onClick={() => setLightboxImage(url)}
                        aria-label="View larger image"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={url} alt="Extracted from source document" className={styles.attachmentThumb} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {content.definitions.length > 0 && (
            <div className={styles.printGroup}>
              <div className={styles.section}>
                <p className={styles.sectionLabel}>Definitions</p>
                <dl className={styles.definitionsList}>
                  {content.definitions.map((d) => (
                    <div key={d.term} className={styles.definitionRow}>
                      <dt className={styles.definitionTerm}>{d.term}:</dt>
                      <dd className={styles.definitionText}>{d.definition}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          )}

          {backlinks.length > 0 && (
            <div className={styles.printGroup}>
              <div className={styles.section}>
                <p className={styles.sectionLabel}>Linked from</p>
                {/* The reverse of the links inside this SOP's steps: which
                    other procedures depend on this one. Worth seeing before
                    rewriting or deleting it. */}
                <div className={styles.backlinkList}>
                  {backlinks.map((backlink) => (
                    <Link
                      key={backlink.id}
                      href={`/dashboard/sops/${backlink.id}`}
                      className={styles.backlinkChip}
                    >
                      <FileSymlink size={12} aria-hidden="true" /> {backlink.title}
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          )}

          {pendingRequests.length > 0 && (
            <div className={styles.printGroup}>
              <div className={styles.section}>
                <p className={styles.sectionLabel}>Access requests</p>
                {/* Someone hit a link to this SOP from a procedure they can
                    open, and could not follow it. Approving grants read-only
                    access to this SOP alone. */}
                <ul className={styles.accessRequestList}>
                  {pendingRequests.map((request) => (
                    <li key={request.id} className={styles.accessRequestRow}>
                      <span className={styles.accessRequestName}>{request.requesterName}</span>
                      <button
                        type="button"
                        className={styles.accessRequestApprove}
                        onClick={() => handleResolveAccessRequest(request.id, "approved")}
                        disabled={resolvingRequestId === request.id}
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        className={styles.accessRequestDeny}
                        onClick={() => handleResolveAccessRequest(request.id, "denied")}
                        disabled={resolvingRequestId === request.id}
                      >
                        Deny
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {limits.exportDocs && (
            <div className={styles.cardFooter}>
              <div className={styles.cardFooterActions}>
                {/* Both routes send Content-Disposition: attachment, so the
                    browser downloads without navigating. target="_blank" was
                    opening a tab that had nothing to show and stayed blank. */}
                <a href={`/api/sops/${sop.id}/pdf`} download className={styles.copyBtn}>
                  <FileDown size={13} aria-hidden="true" /> Export PDF
                </a>
                <a href={`/api/sops/${sop.id}/docx`} download className={styles.copyBtn}>
                  <FileDown size={13} aria-hidden="true" /> Export Word
                </a>
              </div>
            </div>
          )}
        </div>
      )}

      {shareOpen && (
        <div className={styles.shareOverlay} onClick={() => setShareOpen(false)}>
          <div className={styles.sharePanel} onClick={(e) => e.stopPropagation()}>
            <div className={styles.sharePanelHeader}>
              <span className={styles.sharePanelTitle}>
                <Share2 size={16} aria-hidden="true" /> Share this SOP
              </span>
              <button type="button" className={styles.sharePanelClose} onClick={() => setShareOpen(false)} aria-label="Close">
                <X size={16} />
              </button>
            </div>

            {shareError === "upgrade_required" ? (
              <UpgradePrompt feature="shareLinks" requiredPlan="pro" />
            ) : shareLoading && !shareToken ? (
              <div className={styles.shareGenerating}>
                <Loader2 size={16} className={styles.shareSpinner} aria-hidden="true" /> Generating link…
              </div>
            ) : shareToken && shareUrl ? (
              <div className={styles.shareBody}>
                <p className={styles.shareBodyLabel}>Anyone with this link can view a read-only copy of this SOP.</p>
                <div className={styles.shareLinkRow}>
                  <input ref={shareInputRef} type="text" readOnly value={shareUrl} className={styles.shareLinkInput} onFocus={(e) => e.target.select()} />
                  <button type="button" className={`${styles.shareCopyBtn} ${shareCopied ? styles.shareCopyBtnCopied : ""}`} onClick={handleCopyShareLink}>
                    {shareCopied ? "Copied" : "Copy"}
                  </button>
                </div>
                {shareError && shareError !== "upgrade_required" && <p className={styles.shareErrorText}>{shareError}</p>}
                <div className={styles.shareFooterRow}>
                  <span className={styles.shareLiveIndicator}>
                    <span className={styles.shareLiveDot} aria-hidden="true" /> Live
                  </span>
                  <a href={shareUrl} target="_blank" rel="noreferrer" className={styles.shareOpenBtn} aria-label="Open in new tab">
                    <ExternalLink size={14} />
                  </a>
                  <button type="button" className={styles.shareRevokeBtn} onClick={handleRevokeShare} disabled={shareLoading}>
                    Revoke link
                  </button>
                </div>

                {unsharedLinkedSops.length > 0 && (
                  /* A SOP link only resolves on a share link or an embed if its
                     target is shared too. Without this the author publishes a
                     procedure whose links quietly read as plain text to
                     everyone outside the workspace. */
                  <div className={styles.shareLinkWarning}>
                    <p className={styles.shareLinkWarningText}>
                      {unsharedLinkedSops.length === 1
                        ? "This SOP links to 1 SOP that has no share link"
                        : `This SOP links to ${unsharedLinkedSops.length} SOPs that have no share link`}
                      : {unsharedLinkedSops.map((t) => t.title).join(", ")}. Readers of this link
                      will see those as plain text.
                    </p>
                    <button
                      type="button"
                      className={styles.shareLinkWarningBtn}
                      onClick={handleShareLinkedSops}
                      disabled={linkedSopsSharing}
                    >
                      {linkedSopsSharing ? (
                        <Loader2 size={13} className={styles.spinIcon} aria-hidden="true" />
                      ) : (
                        <Share2 size={13} aria-hidden="true" />
                      )}
                      {unsharedLinkedSops.length === 1 ? "Share it too" : "Share them too"}
                    </button>
                    {linkedSopsError && <p className={styles.shareErrorText}>{linkedSopsError}</p>}
                  </div>
                )}

                {limits.embeds && (
                  <div className={styles.shareEmbedSection}>
                    <p className={styles.shareBodyLabel}>Embed this SOP on another site.</p>
                    <div className={styles.shareLinkRow}>
                      <input
                        type="text"
                        readOnly
                        value={embedSnippet ?? ""}
                        className={styles.shareLinkInput}
                        onFocus={(e) => e.target.select()}
                      />
                      <button
                        type="button"
                        className={`${styles.shareCopyBtn} ${embedCopied ? styles.shareCopyBtnCopied : ""}`}
                        onClick={handleCopyEmbedSnippet}
                      >
                        {embedCopied ? "Copied" : "Copy"}
                      </button>
                    </div>
                    <p className={styles.shareBodyLabel}>
                      Revoking the link above also disables the embed - both use the same token.
                    </p>
                    <p className={styles.shareBodyLabel}>
                      Tools that embed by URL instead of HTML (Notion, Confluence) can use this link
                      directly: {embedUrl}
                    </p>
                  </div>
                )}
              </div>
            ) : shareError ? (
              <p className={styles.shareErrorText}>{shareError}</p>
            ) : (
              <div className={styles.shareBody}>
                <p className={styles.shareBodyLabel}>
                  Link revoked. Anyone with the old link can no longer view this SOP.
                </p>
                <button type="button" className={styles.shareCopyBtn} onClick={handleGenerateShare}>
                  Generate new link
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {teamsOpen && (
        <div className={styles.shareOverlay} onClick={() => setTeamsOpen(false)}>
          <div className={styles.sharePanel} onClick={(e) => e.stopPropagation()}>
            <div className={styles.sharePanelHeader}>
              <span className={styles.sharePanelTitle}>
                <Users size={16} aria-hidden="true" /> Teams
              </span>
              <button type="button" className={styles.sharePanelClose} onClick={() => setTeamsOpen(false)} aria-label="Close">
                <X size={16} />
              </button>
            </div>

            {teamsLoading ? (
              <div className={styles.shareGenerating}>
                <Loader2 size={16} className={styles.shareSpinner} aria-hidden="true" /> Loading teams…
              </div>
            ) : teams.length === 0 ? (
              <p className={styles.shareBodyLabel}>No teams yet. Create one from the Team page first.</p>
            ) : (
              <div className={styles.shareBody}>
                <p className={styles.shareBodyLabel}>Choose which teams can see this procedure.</p>
                <ul className={styles.teamsCheckList}>
                  {teams.map((team) => {
                    const checked = sopTeams.some((t) => t.teamId === team.id);
                    return (
                      <li key={team.id} className={styles.teamsCheckRow}>
                        <label className={styles.teamsCheckLabel}>
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={savingTeamId === team.id}
                            onChange={() => handleToggleTeam(team.id)}
                          />
                          {team.name}
                        </label>
                        {savingTeamId === team.id && (
                          <Loader2 size={13} className={styles.shareSpinner} aria-hidden="true" />
                        )}
                      </li>
                    );
                  })}
                </ul>
                {teamLinkGaps && (
                  <div className={styles.shareLinkWarning}>
                    <p className={styles.shareLinkWarningText}>
                      This SOP links to{" "}
                      {teamLinkGaps.gaps.length === 1
                        ? "1 SOP"
                        : `${teamLinkGaps.gaps.length} SOPs`}{" "}
                      {teamLinkGaps.teamName} cannot see:{" "}
                      {teamLinkGaps.gaps.map((gap) => gap.title).join(", ")}. People on that team
                      will see those links as plain text.
                    </p>
                    <button
                      type="button"
                      className={styles.shareLinkWarningBtn}
                      onClick={handleAddTeamLinkGaps}
                      disabled={teamGapsAdding}
                    >
                      {teamGapsAdding ? (
                        <Loader2 size={13} className={styles.spinIcon} aria-hidden="true" />
                      ) : (
                        <Users size={13} aria-hidden="true" />
                      )}
                      {teamLinkGaps.gaps.length === 1
                        ? `Give ${teamLinkGaps.teamName} that SOP too`
                        : `Give ${teamLinkGaps.teamName} those SOPs too`}
                    </button>
                  </div>
                )}
                {teamsError && <p className={styles.shareErrorText}>{teamsError}</p>}
              </div>
            )}
          </div>
        </div>
      )}

      {accessOpen && (
        <div className={styles.shareOverlay} onClick={() => setAccessOpen(false)}>
          <div className={styles.sharePanel} onClick={(e) => e.stopPropagation()}>
            <div className={styles.sharePanelHeader}>
              <span className={styles.sharePanelTitle}>
                <UserPlus size={16} aria-hidden="true" /> Individual access
              </span>
              <button type="button" className={styles.sharePanelClose} onClick={() => setAccessOpen(false)} aria-label="Close">
                <X size={16} />
              </button>
            </div>

            {accessLoading ? (
              <div className={styles.shareGenerating}>
                <Loader2 size={16} className={styles.shareSpinner} aria-hidden="true" /> Loading access…
              </div>
            ) : (
              <div className={styles.shareBody}>
                <p className={styles.shareBodyLabel}>
                  Grant one person access to this SOP without adding them to a team. Read only can
                  view; Editor can edit (submitting for review unless they can already approve);
                  Manager can edit and approve, same as a team Manager.
                </p>

                {availableGrantMembers.length === 0 && noRestrictedMembers && (
                  /* Nobody here has restricted visibility, so there is nothing
                     a grant could widen. Said plainly rather than showing an
                     empty picker that looks broken. */
                  <p className={styles.emptyMetaHint}>
                    Everyone in this workspace already sees every SOP. Individual grants apply to
                    members scoped to a team.
                  </p>
                )}

                {availableGrantMembers.length > 0 && (
                  <div className={styles.shareLinkRow}>
                    <select
                      className={styles.folderSelect}
                      value={selectedGrantUserId}
                      disabled={grantingAccess}
                      onChange={(e) => setSelectedGrantUserId(e.target.value)}
                    >
                      <option value="">Choose a person…</option>
                      {availableGrantMembers.map((m) => (
                        <option key={m.user_id} value={m.user_id}>{m.email}</option>
                      ))}
                    </select>
                    <select
                      className={styles.folderSelect}
                      value={selectedGrantRole}
                      disabled={grantingAccess}
                      onChange={(e) => setSelectedGrantRole(e.target.value as SopGrantRole)}
                    >
                      <option value="manager">Manager</option>
                      <option value="editor">Editor</option>
                      <option value="read_only">Read only</option>
                    </select>
                    <button
                      type="button"
                      className={styles.shareCopyBtn}
                      onClick={handleGrantAccess}
                      disabled={grantingAccess || !selectedGrantUserId}
                    >
                      {grantingAccess ? "Granting…" : "Grant"}
                    </button>
                  </div>
                )}

                {memberLinkGaps && (
                  /* Access to one procedure is not access to the ones it
                     points at: without these, the person reads inert text
                     halfway through the steps you just gave them. */
                  <div className={styles.shareLinkWarning}>
                    <p className={styles.shareLinkWarningText}>
                      This SOP links to{" "}
                      {memberLinkGaps.gaps.length === 1
                        ? "1 SOP"
                        : `${memberLinkGaps.gaps.length} SOPs`}{" "}
                      {memberLinkGaps.name} still cannot open:{" "}
                      {memberLinkGaps.gaps.map((gap) => gap.title).join(", ")}. Those links will
                      show as plain text for them.
                    </p>
                    <button
                      type="button"
                      className={styles.shareLinkWarningBtn}
                      onClick={handleGrantMemberLinkGaps}
                      disabled={memberGapsGranting}
                    >
                      {memberGapsGranting ? (
                        <Loader2 size={13} className={styles.spinIcon} aria-hidden="true" />
                      ) : (
                        <UserPlus size={13} aria-hidden="true" />
                      )}
                      {memberLinkGaps.gaps.length === 1
                        ? "Give read access to that one too"
                        : "Give read access to those too"}
                    </button>
                  </div>
                )}

                {sopGrants.length === 0 ? (
                  <p className={styles.emptyMetaHint}>No individual grants yet.</p>
                ) : (
                  <ul className={styles.teamsCheckList}>
                    {sopGrants.map((grant) => {
                      const email = members.find((m) => m.user_id === grant.userId)?.email ?? grant.userId;
                      return (
                        <li key={grant.userId} className={styles.teamsCheckRow}>
                          <span className={styles.teamsCheckLabel}>
                            {email} <span className={styles.emptyMetaHint}>({grant.role})</span>
                          </span>
                          {revokingGrantUserId === grant.userId ? (
                            <Loader2 size={13} className={styles.shareSpinner} aria-hidden="true" />
                          ) : (
                            <button
                              type="button"
                              className={styles.shareRevokeBtn}
                              onClick={() => handleRevokeAccess(grant.userId)}
                            >
                              Revoke
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}

                {accessError && <p className={styles.shareErrorText}>{accessError}</p>}
              </div>
            )}
          </div>
        </div>
      )}

      {organizeOpen && (
        <div className={styles.shareOverlay} onClick={() => setOrganizeOpen(false)}>
          <div className={styles.sharePanel} onClick={(e) => e.stopPropagation()}>
            <div className={styles.sharePanelHeader}>
              <span className={styles.sharePanelTitle}>
                <Folder size={16} aria-hidden="true" /> Organize
              </span>
              <button type="button" className={styles.sharePanelClose} onClick={() => setOrganizeOpen(false)} aria-label="Close">
                <X size={16} />
              </button>
            </div>

            <div className={styles.shareBody}>
              <p className={styles.organizeSectionLabel}>Folder</p>
              {folderOptions.length === 0 ? (
                <p className={styles.emptyMetaHint}>No folders yet. Create one from the SOPs library.</p>
              ) : (
                <select
                  className={styles.folderSelect}
                  value={sopFolderId ?? ""}
                  disabled={folderSaving}
                  onChange={(e) => handleMoveFolder(e.target.value || null)}
                >
                  <option value="">Unfiled</option>
                  {folderOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>{opt.label}</option>
                  ))}
                </select>
              )}

              <p className={styles.organizeSectionLabel}>Tags</p>
              {sopTagList.length > 0 ? (
                <div className={styles.metaChipRow}>
                  {sopTagList.map((tag) => (
                    <span key={tag.id} className={styles.tagChip}>
                      <Tag size={11} aria-hidden="true" /> {tag.name}
                      <button
                        type="button"
                        className={styles.tagChipRemove}
                        onClick={() => handleRemoveTag(tag.id)}
                        aria-label={`Remove tag ${tag.name}`}
                      >
                        <X size={11} aria-hidden="true" />
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <p className={styles.emptyMetaHint}>No tags yet.</p>
              )}
              <div className={styles.tagAddRow}>
                <div className={styles.tagAddInputWrap}>
                  <input
                    type="text"
                    className={styles.tagAddInput}
                    placeholder="Add a tag…"
                    value={newTagInput}
                    onFocus={() => setTagDropdownOpen(true)}
                    onChange={(e) => {
                      setNewTagInput(e.target.value);
                      setTagDropdownOpen(true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddTag();
                      } else if (e.key === "Escape") {
                        setTagDropdownOpen(false);
                      }
                    }}
                    onBlur={() => {
                      // Delay so a click on a dropdown option registers before it unmounts.
                      window.setTimeout(() => setTagDropdownOpen(false), 150);
                    }}
                    disabled={tagSaving}
                  />
                  {tagDropdownOpen && filteredTagSuggestions.length > 0 && (
                    <ul className={styles.tagSuggestionList} role="listbox">
                      {filteredTagSuggestions.map((tag) => (
                        <li key={tag.id}>
                          <button
                            type="button"
                            className={styles.tagSuggestionOption}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => handleAddTag(tag.name)}
                            disabled={tagSaving}
                          >
                            <Tag size={11} aria-hidden="true" /> {tag.name}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <button
                  type="button"
                  className={styles.markCurrentBtn}
                  onClick={() => handleAddTag()}
                  disabled={tagSaving || !newTagInput.trim()}
                >
                  {tagSaving ? <Loader2 size={13} className={styles.shareSpinner} aria-hidden="true" /> : "Add"}
                </button>
              </div>

              {organizeError && <p className={styles.shareErrorText}>{organizeError}</p>}
            </div>
          </div>
        </div>
      )}

      {reviewCycleOpen && (
        <div className={styles.shareOverlay} onClick={() => setReviewCycleOpen(false)}>
          <div className={styles.sharePanel} onClick={(e) => e.stopPropagation()}>
            <div className={styles.sharePanelHeader}>
              <span className={styles.sharePanelTitle}>
                <Clock size={16} aria-hidden="true" /> Review cycle
              </span>
              <button type="button" className={styles.sharePanelClose} onClick={() => setReviewCycleOpen(false)} aria-label="Close">
                <X size={16} />
              </button>
            </div>

            <div className={styles.shareBody}>
              <p className={styles.emptyMetaHint} style={{ marginBottom: "0.5rem" }}>
                Prompt someone to periodically re-confirm this SOP is still accurate, regardless of edits or reads.
              </p>
              <select
                className={styles.folderSelect}
                style={{ marginBottom: "0.5rem" }}
                value={reviewCadence}
                disabled={reviewSaving}
                onChange={(e) => handleSetReviewCycle(e.target.value as typeof reviewCadence, assignedVerifierId)}
              >
                {CADENCE_OPTIONS.map((c) => (
                  <option key={c} value={c}>{CADENCE_LABELS[c]}</option>
                ))}
              </select>
              {reviewCadence !== "none" && (
                <select
                  className={styles.folderSelect}
                  value={assignedVerifierId ?? ""}
                  disabled={reviewSaving}
                  onChange={(e) => handleSetReviewCycle(reviewCadence, e.target.value || null)}
                >
                  <option value="">No verifier assigned (any admin can confirm)</option>
                  {members.map((m) => (
                    <option key={m.user_id} value={m.user_id}>{m.email}</option>
                  ))}
                </select>
              )}

              {/* Review cycles are Free, but forcing a second approval is the
                  draft-approval feature and stays Pro. This panel is now
                  reachable on Free, so the control has to be visibly locked
                  rather than live-but-refusing. */}
              <div className={styles.shareEmbedSection}>
                {limits.draftApproval ? (
                  <label className={styles.teamsCheckLabel}>
                    <input
                      type="checkbox"
                      checked={requireReview}
                      disabled={requireReviewSaving}
                      onChange={(e) => handleToggleRequireReview(e.target.checked)}
                    />
                    Always require a second approval for changes to this SOP
                  </label>
                ) : (
                  <button
                    type="button"
                    className={styles.teamsCheckLabel}
                    onClick={() => setLockedFeature("draftApproval")}
                    aria-haspopup="dialog"
                  >
                    <LockIcon size={11} />{" "}
                    Always require a second approval for changes to this SOP
                  </button>
                )}
                <p className={styles.emptyMetaHint}>
                  When on, even Owner/Manager edits go through review first, so the person who
                  submits a change can&apos;t also approve it.
                </p>
              </div>

              {reviewCycleError && <p className={styles.shareErrorText}>{reviewCycleError}</p>}
            </div>
          </div>
        </div>
      )}

      {assignOpen && (
        <div className={styles.shareOverlay} onClick={() => setAssignOpen(false)}>
          <div className={styles.sharePanel} onClick={(e) => e.stopPropagation()}>
            <div className={styles.sharePanelHeader}>
              <span className={styles.sharePanelTitle}>
                <UserPlus size={16} aria-hidden="true" /> Assign as Task
              </span>
              <button type="button" className={styles.sharePanelClose} onClick={() => setAssignOpen(false)} aria-label="Close">
                <X size={16} />
              </button>
            </div>

            <div className={styles.shareBody}>
              <p className={styles.shareBodyLabel}>
                Send a one-off link to complete this procedure - no login needed. Type an email below
                to send it to someone new, or pick from people you&apos;ve already assigned tasks to.
              </p>

              <div className={styles.teamsCheckRow} style={{ gap: "0.5rem" }}>
                <input
                  type="text"
                  className={styles.assignInput}
                  placeholder="Name (optional)"
                  value={newGuestName}
                  onChange={(e) => setNewGuestName(e.target.value)}
                  disabled={assigningNewGuest}
                  style={{ flex: 1 }}
                />
                <input
                  type="email"
                  className={styles.assignInput}
                  placeholder="email@example.com"
                  value={newGuestEmail}
                  onChange={(e) => setNewGuestEmail(e.target.value)}
                  disabled={assigningNewGuest}
                  style={{ flex: 1 }}
                />
                <button
                  type="button"
                  className={styles.markCurrentBtn}
                  onClick={handleAssignNewGuest}
                  disabled={assigningNewGuest || !newGuestEmail.trim()}
                >
                  {assigningNewGuest ? "Sending…" : "Send"}
                </button>
              </div>

              {assignLoading ? (
                <div className={styles.shareGenerating}>
                  <Loader2 size={16} className={styles.shareSpinner} aria-hidden="true" /> Loading…
                </div>
              ) : localGuests.length > 0 ? (
                <ul className={styles.teamsCheckList}>
                  {localGuests.map((guest) => {
                    const assigned = assignedGuestIds.has(guest.id);
                    return (
                      <li key={guest.id} className={styles.teamsCheckRow}>
                        <span className={styles.shareBodyLabel} style={{ margin: 0 }}>
                          {guest.name ? `${guest.name} (${guest.email})` : guest.email}
                        </span>
                        {assigningGuestId === guest.id ? (
                          <Loader2 size={13} className={styles.shareSpinner} aria-hidden="true" />
                        ) : assigned ? (
                          (() => {
                            const task = taskByGuestId.get(guest.id);
                            return task?.completedAt ? (
                              <span className={styles.taskDoneBadge}>
                                <Check size={12} strokeWidth={3} aria-hidden="true" />
                                Completed {relativeTime(task.completedAt)}
                              </span>
                            ) : (
                              <span className={styles.taskPendingBadge}>
                                Assigned{task ? ` ${relativeTime(task.createdAt)}` : ""}
                              </span>
                            );
                          })()
                        ) : (
                          <button
                            type="button"
                            className={styles.markCurrentBtn}
                            onClick={() => handleAssignTask(guest.id)}
                          >
                            Assign
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : null}
              {guestLinkGaps && (
                /* A guest has no library: the linked procedures are only
                   reachable for them if they are assigned too. */
                <div className={styles.shareLinkWarning}>
                  <p className={styles.shareLinkWarningText}>
                    This SOP links to{" "}
                    {guestLinkGaps.gaps.length === 1
                      ? "1 SOP"
                      : `${guestLinkGaps.gaps.length} SOPs`}{" "}
                    {guestLinkGaps.label} has no task for:{" "}
                    {guestLinkGaps.gaps.map((gap) => gap.title).join(", ")}. Those links will show
                    as plain text for them.
                  </p>
                  <button
                    type="button"
                    className={styles.shareLinkWarningBtn}
                    onClick={handleAssignGuestLinkGaps}
                    disabled={guestGapsAssigning}
                  >
                    {guestGapsAssigning ? (
                      <Loader2 size={13} className={styles.spinIcon} aria-hidden="true" />
                    ) : (
                      <ClipboardCheck size={13} aria-hidden="true" />
                    )}
                    {guestLinkGaps.gaps.length === 1
                      ? "Assign that one too"
                      : "Assign those too"}
                  </button>
                </div>
              )}
              {assignError && <p className={styles.shareErrorText}>{assignError}</p>}
            </div>
          </div>
        </div>
      )}

      {accessRequestTarget && (
        <div className={styles.overlay} onClick={() => setAccessRequestTarget(null)}>
          <div className={styles.dialog} onClick={(e) => e.stopPropagation()}>
            <div className={styles.dialogIcon}>
              <FileSymlink size={20} aria-hidden="true" />
            </div>
            <p className={styles.dialogTitle}>
              {accessRequestState === "sent" ? "Request sent" : "Request access to this SOP?"}
            </p>
            <p className={styles.dialogBody}>
              {accessRequestState === "sent"
                ? "The workspace owner and managers have been asked. You will see the SOP here once someone approves it."
                : "This step links to a SOP outside your teams. Asking sends the workspace owner and managers a request for read access to that one SOP."}
            </p>
            {accessRequestError && <p className={styles.shareErrorText}>{accessRequestError}</p>}
            <div className={styles.dialogActions}>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setAccessRequestTarget(null)}
              >
                {accessRequestState === "sent" ? "Close" : "Cancel"}
              </Button>
              {accessRequestState !== "sent" && (
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSendAccessRequest}
                  disabled={accessRequestState === "sending"}
                >
                  {accessRequestState === "sending" ? (
                    <Loader2 size={13} className={styles.spinIcon} aria-hidden="true" />
                  ) : null}
                  Request access
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {deleteOpen && (
        <div className={styles.overlay} onClick={() => setDeleteOpen(false)}>
          <div className={styles.dialog} onClick={(e) => e.stopPropagation()}>
            <div className={styles.dialogIcon}>
              <Trash2 size={20} aria-hidden="true" />
            </div>
            <p className={styles.dialogTitle}>Delete this SOP?</p>
            <p className={styles.dialogBody}>
              &quot;{sop.title}&quot; and its version history will be permanently deleted. This can&apos;t be undone.
            </p>
            {backlinks.length > 0 && (
              /* Deleting a SOP other procedures point at leaves dead links in
                 their steps, so the count is shown before the decision, not
                 discovered afterwards. */
              <p className={styles.dialogWarning}>
                {backlinks.length === 1
                  ? "1 other SOP links to this one"
                  : `${backlinks.length} other SOPs link to this one`}
                : {backlinks.map((b) => b.title).join(", ")}. Those links will stop working.
              </p>
            )}
            <div className={styles.dialogActions}>
              <Button type="button" variant="outline" size="sm" onClick={() => setDeleteOpen(false)}>
                Cancel
              </Button>
              <Button type="button" variant="destructive" size="sm" onClick={handleDelete} disabled={isDeleting}>
                {isDeleting ? <Loader2 size={13} className={styles.spinIcon} aria-hidden="true" /> : <Trash2 size={13} aria-hidden="true" />}
                Delete
              </Button>
            </div>
          </div>
        </div>
      )}

      {lightboxImage && (
        <div className={styles.overlay} onClick={() => setLightboxImage(null)}>
          <div className={styles.lightbox} onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className={styles.lightboxClose}
              onClick={() => setLightboxImage(null)}
              aria-label="Close"
            >
              <X size={18} aria-hidden="true" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={lightboxImage} alt="Enlarged view" className={styles.lightboxImage} />
          </div>
        </div>
      )}
    </div>
  );
}
