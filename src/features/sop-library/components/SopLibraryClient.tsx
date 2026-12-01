"use client";

import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { MoreVertical, Trash2, Folder, FolderOpen, Tag, Pencil, Plus, X, Files } from "lucide-react";
import type { SopWithTags } from "@/app/actions/get-sops";
import type { FolderRow } from "@/app/actions/get-folders";
import type { InputType, PlanTier } from "@/types/supabase";
import { getPlanLimits } from "@/lib/plan-gates";
import { Button } from "@/components/ui/button";
import { LockedAction } from "@/components/LockedAction";
import { deleteSop } from "@/app/actions/delete-sop";
import { createFolder } from "@/app/actions/create-folder";
import { renameFolder } from "@/app/actions/rename-folder";
import { deleteFolder } from "@/app/actions/delete-folder";
import { moveSopToFolder } from "@/app/actions/move-sop-to-folder";
import { logSearchEvent } from "@/app/actions/log-search-event";
import { markSearchEventClicked } from "@/app/actions/mark-search-event-clicked";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import styles from "./SopLibrary.module.css";

type SopRow = SopWithTags;

// ── Folder tree helper ──────────────────────────────────────────────────────

interface FolderNode {
  folder: FolderRow;
  depth: number;
}

function buildFolderTree(folders: FolderRow[]): FolderNode[] {
  const byParent = new Map<string | null, FolderRow[]>();
  for (const folder of folders) {
    const list = byParent.get(folder.parent_folder_id) ?? [];
    list.push(folder);
    byParent.set(folder.parent_folder_id, list);
  }
  for (const list of Array.from(byParent.values())) {
    list.sort((a: FolderRow, b: FolderRow) => a.name.localeCompare(b.name));
  }
  const nodes: FolderNode[] = [];
  function walk(parentId: string | null, depth: number): void {
    for (const folder of byParent.get(parentId) ?? []) {
      nodes.push({ folder, depth });
      walk(folder.id, depth + 1);
    }
  }
  walk(null, 0);
  return nodes;
}

// ── Constants ──────────────────────────────────────────────────────────────

const INPUT_TYPE_LABELS: Record<InputType, string> = {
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

const badgeClass: Record<InputType, string> = {
  transcript: styles.badgeTranscript,
  audio: styles.badgeAudio,
  chat: styles.badgeChat,
  mixed: styles.badgeMixed,
  manual: styles.badgeManual,
  document: styles.badgeDocument,
  screen_recording: styles.badgeScreenRecording,
  text: styles.badgeText,
  meeting: styles.badgeMeeting,
};

const ALL_FILTERS: Array<{ label: string; value: InputType | "all" }> = [
  { label: "All", value: "all" },
  { label: "Manual", value: "manual" },
  { label: "Document", value: "document" },
  { label: "Text", value: "text" },
  { label: "Meeting", value: "meeting" },
  { label: "Screen Recording", value: "screen_recording" },
];

type SortKey = "newest" | "oldest" | "az" | "za";

const SORT_OPTIONS: Array<{ label: string; value: SortKey }> = [
  { label: "Newest first", value: "newest" },
  { label: "Oldest first", value: "oldest" },
  { label: "A → Z", value: "az" },
  { label: "Z → A", value: "za" },
];

// ── Helpers ────────────────────────────────────────────────────────────────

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

function sortSops(sops: SopRow[], key: SortKey): SopRow[] {
  const copy = [...sops];
  switch (key) {
    case "newest":
      return copy.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    case "oldest":
      return copy.sort((a, b) => a.updated_at.localeCompare(b.updated_at));
    case "az":
      return copy.sort((a, b) => a.title.localeCompare(b.title));
    case "za":
      return copy.sort((a, b) => b.title.localeCompare(a.title));
  }
}

// ── Debounce hook ──────────────────────────────────────────────────────────

function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

// ── Freshness ──────────────────────────────────────────────────────────────

type FreshnessLevel = "reviewDue" | "stale" | "aging" | "fresh";

/** A SOP on an explicit review cadence is judged by its scheduled due date;
 *  one with no cadence falls back to the age-based heuristic. */
function getFreshness(sop: Pick<SopRow, "verified_at" | "review_cadence" | "review_due_at">): FreshnessLevel {
  if (sop.review_cadence !== "none" && sop.review_due_at) {
    return new Date(sop.review_due_at).getTime() <= Date.now() ? "reviewDue" : "fresh";
  }
  const ageMs = Date.now() - new Date(sop.verified_at).getTime();
  const ageDays = ageMs / 86_400_000;
  if (ageDays > 90) return "stale";
  if (ageDays > 60) return "aging";
  return "fresh";
}

const FRESHNESS_LABELS: Record<FreshnessLevel, string | null> = {
  reviewDue: "Review due",
  stale: "Outdated",
  aging: "Check validity",
  fresh: null,
};

const freshnessClass: Record<FreshnessLevel, string | null> = {
  reviewDue: styles.badgeReviewDue,
  stale: styles.badgeStale,
  aging: styles.badgeAging,
  fresh: null,
};

// ── SopCard ────────────────────────────────────────────────────────────────

interface SopCardProps {
  sop: SopRow;
  canDelete: boolean;
  canOrganize: boolean;
  onDeleteRequest: (id: string, title: string) => void;
  onMoveRequest: (id: string, title: string, folderId: string | null) => void;
  onOpen: (sopId: string) => void;
}

function SopCard({ sop, canDelete, canOrganize, onDeleteRequest, onMoveRequest, onOpen }: SopCardProps): JSX.Element {
  const router = useRouter();
  const firstStep = sop.steps[0]?.text ?? null;
  const freshness = getFreshness(sop);
  const freshnessLabel = FRESHNESS_LABELS[freshness];
  const freshnessCls = freshnessClass[freshness];

  const handleCardClick = useCallback(() => {
    onOpen(sop.id);
    router.push(`/dashboard/sops/${sop.id}`);
  }, [sop.id, router, onOpen]);

  const handleCardKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      onOpen(sop.id);
      router.push(`/dashboard/sops/${sop.id}`);
    },
    [sop.id, router, onOpen]
  );

  return (
    <div
      className={styles.card}
      onClick={handleCardClick}
      onKeyDown={handleCardKeyDown}
      role="link"
      tabIndex={0}
      aria-label={`Open ${sop.title}`}
    >
      {/* ── Desktop/tablet: unchanged original layout - title, then badges
           + kebab together on the right. ── */}
      <div className={`${styles.cardTop} ${styles.cardTopDesktop}`}>
        <span className={styles.cardTitle}>{sop.title}</span>
        <div className={styles.cardBadges}>
          <span className={`${styles.badge} ${badgeClass[sop.input_type]}`}>
            {INPUT_TYPE_LABELS[sop.input_type]}
          </span>
          {freshnessLabel && freshnessCls && (
            <span className={`${styles.badge} ${freshnessCls}`}>
              {freshnessLabel}
            </span>
          )}
          {(canDelete || canOrganize) && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className={styles.cardKebabBtn}
                  aria-label={`Options for ${sop.title}`}
                  onClick={(e) => e.stopPropagation()}
                >
                  <MoreVertical size={14} strokeWidth={2.5} />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                {canOrganize && (
                  <DropdownMenuItem onClick={() => onMoveRequest(sop.id, sop.title, sop.folder_id)}>
                    <Folder size={14} strokeWidth={2.25} />
                    Move to folder
                  </DropdownMenuItem>
                )}
                {canDelete && (
                  <DropdownMenuItem
                    destructive
                    onClick={() => onDeleteRequest(sop.id, sop.title)}
                  >
                    <Trash2 size={14} strokeWidth={2.25} />
                    Delete
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      {/* ── Mobile only: title gets the full row (with just the kebab menu),
           badges move to their own row below so the title isn't cramped. ── */}
      <div className={`${styles.cardTop} ${styles.cardTopMobile}`}>
        <span className={styles.cardTitle}>{sop.title}</span>
        {(canDelete || canOrganize) && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className={styles.cardKebabBtn}
                aria-label={`Options for ${sop.title}`}
                onClick={(e) => e.stopPropagation()}
              >
                <MoreVertical size={14} strokeWidth={2.5} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
              {canOrganize && (
                <DropdownMenuItem onClick={() => onMoveRequest(sop.id, sop.title, sop.folder_id)}>
                  <Folder size={14} strokeWidth={2.25} />
                  Move to folder
                </DropdownMenuItem>
              )}
              {canDelete && (
                <DropdownMenuItem
                  destructive
                  onClick={() => onDeleteRequest(sop.id, sop.title)}
                >
                  <Trash2 size={14} strokeWidth={2.25} />
                  Delete
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <div className={`${styles.cardBadges} ${styles.cardBadgesMobile}`}>
        <span className={`${styles.badge} ${badgeClass[sop.input_type]}`}>
          {INPUT_TYPE_LABELS[sop.input_type]}
        </span>
        {freshnessLabel && freshnessCls && (
          <span className={`${styles.badge} ${freshnessCls}`}>
            {freshnessLabel}
          </span>
        )}
      </div>

      {sop.tags.length > 0 && (
        <div className={styles.cardTagRow}>
          {sop.tags.map((tag) => (
            <span key={tag.id} className={styles.cardTagChip}>
              <Tag size={10} aria-hidden="true" /> {tag.name}
            </span>
          ))}
        </div>
      )}

      {sop.notes ? (
        <p className={styles.cardDescription}>{sop.notes}</p>
      ) : firstStep ? (
        <p className={styles.cardStepPreview}>Step 1: {firstStep}</p>
      ) : null}

      <div className={styles.cardMeta}>
        <span className={styles.cardMetaItem}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M9 11l3 3L22 4" />
            <path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11" />
          </svg>
          {sop.steps.length} step{sop.steps.length !== 1 ? "s" : ""}
        </span>

        <span className={styles.cardMetaItem} style={{ marginLeft: "auto" }}>
          <span title={formatDate(sop.updated_at)}>{relativeTime(sop.updated_at)}</span>
        </span>
      </div>
    </div>
  );
}

// ── SopLibraryClient ───────────────────────────────────────────────────────

interface SopLibraryClientProps {
  sops: SopRow[];
  folders: FolderRow[];
  canCreate: boolean;
  canDelete: boolean;
  canManageFolders: boolean;
  /** Owner/admin whose plan has no folders: the rail shows a locked control. */
  foldersLocked?: boolean;
  plan: PlanTier;
}

type FolderFilter = "all" | "unfiled" | string;

export function SopLibraryClient({
  sops,
  folders,
  canCreate,
  canDelete,
  canManageFolders,
  foldersLocked = false,
  plan,
}: SopLibraryClientProps): JSX.Element {
  const limits = getPlanLimits(plan);
  const router = useRouter();
  const searchParams = useSearchParams();
  const [showSubmittedBanner, setShowSubmittedBanner] = useState(
    () => searchParams.get("submitted") === "1"
  );
  const [query, setQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<InputType | "all">("all");
  const [sortKey, setSortKey] = useState<SortKey>("newest");
  const [pendingDelete, setPendingDelete] = useState<{ id: string; title: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  // ── Folders ────────────────────────────────────────────────────────────
  const [folderFilter, setFolderFilter] = useState<FolderFilter>("all");
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [newFolderParentId, setNewFolderParentId] = useState<string | null>(null);
  const [folderSaving, setFolderSaving] = useState(false);
  const [folderError, setFolderError] = useState<string | null>(null);
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingFolderName, setEditingFolderName] = useState("");
  const [pendingDeleteFolderId, setPendingDeleteFolderId] = useState<string | null>(null);

  // ── Tags ───────────────────────────────────────────────────────────────
  const [activeTags, setActiveTags] = useState<Set<string>>(new Set());

  // ── Move to folder ───────────────────────────────────────────────────────
  const [movingSop, setMovingSop] = useState<{ id: string; title: string; folderId: string | null } | null>(null);
  const [moveSaving, setMoveSaving] = useState(false);
  const [moveError, setMoveError] = useState<string | null>(null);

  const folderTree = useMemo(() => buildFolderTree(folders), [folders]);
  const sopCountByFolder = useMemo(() => {
    const counts = new Map<string, number>();
    for (const sop of sops) {
      if (!sop.folder_id) continue;
      counts.set(sop.folder_id, (counts.get(sop.folder_id) ?? 0) + 1);
    }
    return counts;
  }, [sops]);
  const unfiledCount = useMemo(() => sops.filter((s) => !s.folder_id).length, [sops]);

  const allTagNames = useMemo(() => {
    const set = new Set<string>();
    for (const sop of sops) {
      for (const tag of sop.tags) set.add(tag.name);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [sops]);

  const handleToggleTagFilter = useCallback((name: string) => {
    setActiveTags((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }, []);

  const handleCreateFolder = useCallback(async () => {
    const name = newFolderName.trim();
    if (!name) return;
    setFolderSaving(true);
    setFolderError(null);
    const result = await createFolder(name, newFolderParentId);
    setFolderSaving(false);
    if (result.error || !result.id) {
      setFolderError(result.error ?? "Failed to create folder.");
      return;
    }
    setNewFolderName("");
    setNewFolderOpen(false);
    router.refresh();
  }, [newFolderName, newFolderParentId, router]);

  const handleStartRenameFolder = useCallback((folder: FolderRow) => {
    setEditingFolderId(folder.id);
    setEditingFolderName(folder.name);
  }, []);

  const handleConfirmRenameFolder = useCallback(async () => {
    if (!editingFolderId) return;
    const name = editingFolderName.trim();
    if (!name) return;
    setFolderSaving(true);
    setFolderError(null);
    const result = await renameFolder(editingFolderId, name);
    setFolderSaving(false);
    if (result.error) {
      setFolderError(result.error);
      return;
    }
    setEditingFolderId(null);
    router.refresh();
  }, [editingFolderId, editingFolderName, router]);

  const handleConfirmDeleteFolder = useCallback(async () => {
    if (!pendingDeleteFolderId) return;
    setFolderSaving(true);
    setFolderError(null);
    const result = await deleteFolder(pendingDeleteFolderId);
    setFolderSaving(false);
    if (result.error) {
      setFolderError(result.error);
      return;
    }
    if (folderFilter === pendingDeleteFolderId) setFolderFilter("all");
    setPendingDeleteFolderId(null);
    router.refresh();
  }, [pendingDeleteFolderId, folderFilter, router]);

  const handleMoveRequest = useCallback((id: string, title: string, folderId: string | null) => {
    setMoveError(null);
    setMovingSop({ id, title, folderId });
  }, []);

  const handleConfirmMove = useCallback(
    async (folderId: string | null) => {
      if (!movingSop) return;
      setMoveSaving(true);
      setMoveError(null);
      const result = await moveSopToFolder(movingSop.id, folderId);
      setMoveSaving(false);
      if (result.error) {
        setMoveError(result.error);
        return;
      }
      setMovingSop(null);
      router.refresh();
    },
    [movingSop, router]
  );

  const debouncedQuery = useDebounce(query, 300);

  // "/" focuses search; Escape cancels a pending delete
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent): void {
      const onInput =
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA";
      if (e.key === "/" && !onInput) {
        e.preventDefault();
        searchRef.current?.focus();
      }
      if (e.key === "Escape" && pendingDelete && !isDeleting) {
        setPendingDelete(null);
        setDeleteError(null);
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [pendingDelete, isDeleting]);

  const handleQueryChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => setQuery(e.target.value),
    []
  );
  const handleClear = useCallback(() => setQuery(""), []);
  const handleFilterChange = useCallback(
    (value: InputType | "all") => setActiveFilter(value),
    []
  );
  const handleSortChange = useCallback(
    (e: React.ChangeEvent<HTMLSelectElement>) => setSortKey(e.target.value as SortKey),
    []
  );

  const filtered = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    const base = sops.filter((sop) => {
      const matchesFilter =
        activeFilter === "all" || sop.input_type === activeFilter;
      if (!matchesFilter) return false;

      const matchesFolder =
        folderFilter === "all"
          ? true
          : folderFilter === "unfiled"
          ? !sop.folder_id
          : sop.folder_id === folderFilter;
      if (!matchesFolder) return false;

      const matchesTags =
        activeTags.size === 0 || sop.tags.some((t) => activeTags.has(t.name));
      if (!matchesTags) return false;

      if (!q) return true;
      return (
        sop.title.toLowerCase().includes(q) ||
        (sop.trigger ?? "").toLowerCase().includes(q) ||
        sop.roles.some((r) => r.toLowerCase().includes(q)) ||
        sop.steps.some((s) => s.text.toLowerCase().includes(q)) ||
        sop.tags.some((t) => t.name.toLowerCase().includes(q))
      );
    });
    return sortSops(base, sortKey);
  }, [sops, debouncedQuery, activeFilter, sortKey, folderFilter, activeTags]);

  // ── Search analytics ─────────────────────────────────────────────────────
  // Logged independent of the type/folder/tag filters above, so a "zero
  // results" signal reflects the search term itself, not an unrelated active
  // filter narrowing an otherwise-matching library.
  const searchMatchCount = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    if (!q) return 0;
    return sops.filter(
      (sop) =>
        sop.title.toLowerCase().includes(q) ||
        (sop.trigger ?? "").toLowerCase().includes(q) ||
        sop.roles.some((r) => r.toLowerCase().includes(q)) ||
        sop.steps.some((s) => s.text.toLowerCase().includes(q)) ||
        sop.tags.some((t) => t.name.toLowerCase().includes(q))
    ).length;
  }, [sops, debouncedQuery]);

  const searchEventIdRef = useRef<string | null>(null);
  useEffect(() => {
    const q = debouncedQuery.trim();
    searchEventIdRef.current = null;
    if (!q) return;
    let cancelled = false;
    logSearchEvent(q, searchMatchCount).then((result) => {
      if (!cancelled && result.eventId) searchEventIdRef.current = result.eventId;
    });
    return () => {
      cancelled = true;
    };
  }, [debouncedQuery, searchMatchCount]);

  const handleCardOpen = useCallback((sopId: string) => {
    if (searchEventIdRef.current) {
      void markSearchEventClicked(searchEventIdRef.current, sopId);
    }
  }, []);

  const handleDeleteRequest = useCallback((id: string, title: string) => {
    setDeleteError(null);
    setPendingDelete({ id, title });
  }, []);

  const handleCancelDelete = useCallback(() => {
    if (isDeleting) return;
    setPendingDelete(null);
    setDeleteError(null);
  }, [isDeleting]);

  const handleConfirmDelete = useCallback(async () => {
    if (!pendingDelete) return;
    setIsDeleting(true);
    setDeleteError(null);
    const result = await deleteSop(pendingDelete.id);
    setIsDeleting(false);
    if (result.error) {
      setDeleteError(result.error);
      return;
    }
    setPendingDelete(null);
    router.refresh();
  }, [pendingDelete, router]);

  const handleDismissBanner = useCallback(() => setShowSubmittedBanner(false), []);

  const submittedBanner = showSubmittedBanner ? (
    <div className={styles.submittedBanner} role="status">
      <span>Submitted for review. A Manager will approve or reject it.</span>
      <button
        type="button"
        className={styles.submittedBannerDismiss}
        onClick={handleDismissBanner}
        aria-label="Dismiss"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
          <path d="M18 6L6 18M6 6l12 12" />
        </svg>
      </button>
    </div>
  ) : null;

  const resultLabel = useMemo((): string => {
    const count = filtered.length;
    const noun = count === 1 ? "SOP" : "SOPs";
    const isFiltered = debouncedQuery || activeFilter !== "all";
    if (!isFiltered) return `${count} ${noun} in your library`;
    const parts: string[] = [];
    if (activeFilter !== "all") parts.push(INPUT_TYPE_LABELS[activeFilter]);
    if (debouncedQuery) parts.push(`"${debouncedQuery}"`);
    return `${count} ${noun} matching ${parts.join(" · ")}`;
  }, [filtered.length, debouncedQuery, activeFilter]);

  if (sops.length === 0 && folders.length === 0 && !canManageFolders) {
    return (
      <div className={styles.empty}>
        {submittedBanner}
        <p className={styles.emptyTitle}>No SOPs yet</p>
        <p className={styles.emptyBody}>
          {canCreate
            ? "Generate your first SOP from a meeting transcript, chat, or voice note."
            : "Ask your workspace owner, a Manager, or an Editor to create your first SOP."}
        </p>
        {canCreate && (
          <Button asChild variant="outline">
            <Link href="/dashboard/sops/new">Generate your first SOP</Link>
          </Button>
        )}
      </div>
    );
  }

  return (
    <>
      {submittedBanner}

      <div className={styles.libraryLayout}>
        <aside className={styles.folderRail}>
          <button
            type="button"
            className={`${styles.folderRailItem} ${folderFilter === "all" ? styles.folderRailItemActive : ""}`}
            onClick={() => setFolderFilter("all")}
          >
            <FolderOpen size={14} aria-hidden="true" />
            All SOPs
            <span className={styles.folderRailCount}>{sops.length}</span>
          </button>
          {folders.length > 0 && (
            <button
              type="button"
              className={`${styles.folderRailItem} ${folderFilter === "unfiled" ? styles.folderRailItemActive : ""}`}
              onClick={() => setFolderFilter("unfiled")}
            >
              <Folder size={14} aria-hidden="true" />
              Unfiled
              <span className={styles.folderRailCount}>{unfiledCount}</span>
            </button>
          )}
          {folderTree.map(({ folder, depth }) => (
            <div key={folder.id} className={styles.folderRailRow} style={{ paddingLeft: `${depth * 0.875}rem` }}>
              {editingFolderId === folder.id ? (
                <div className={styles.folderRailEditRow}>
                  <input
                    type="text"
                    className={styles.folderRailEditInput}
                    value={editingFolderName}
                    onChange={(e) => setEditingFolderName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleConfirmRenameFolder();
                      if (e.key === "Escape") setEditingFolderId(null);
                    }}
                    autoFocus
                  />
                  <button type="button" className={styles.folderRailEditBtn} onClick={handleConfirmRenameFolder} disabled={folderSaving} aria-label="Save">
                    <Plus size={12} aria-hidden="true" />
                  </button>
                  <button type="button" className={styles.folderRailEditBtn} onClick={() => setEditingFolderId(null)} aria-label="Cancel">
                    <X size={12} aria-hidden="true" />
                  </button>
                </div>
              ) : pendingDeleteFolderId === folder.id ? (
                <div className={styles.folderRailEditRow}>
                  <span className={styles.folderRailDeleteConfirm}>Delete &quot;{folder.name}&quot;?</span>
                  <button type="button" className={styles.folderRailEditBtn} onClick={handleConfirmDeleteFolder} disabled={folderSaving} aria-label="Confirm delete">
                    Yes
                  </button>
                  <button type="button" className={styles.folderRailEditBtn} onClick={() => setPendingDeleteFolderId(null)} aria-label="Cancel">
                    No
                  </button>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    className={`${styles.folderRailItem} ${folderFilter === folder.id ? styles.folderRailItemActive : ""}`}
                    onClick={() => setFolderFilter(folder.id)}
                  >
                    <Folder size={14} aria-hidden="true" />
                    {folder.name}
                    <span className={styles.folderRailCount}>{sopCountByFolder.get(folder.id) ?? 0}</span>
                  </button>
                  {canManageFolders && (
                    <div className={styles.folderRailActions}>
                      <button type="button" className={styles.folderRailActionBtn} onClick={() => handleStartRenameFolder(folder)} aria-label={`Rename ${folder.name}`}>
                        <Pencil size={11} aria-hidden="true" />
                      </button>
                      <button type="button" className={styles.folderRailActionBtn} onClick={() => setPendingDeleteFolderId(folder.id)} aria-label={`Delete ${folder.name}`}>
                        <Trash2 size={11} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          ))}

          {canManageFolders && (
            <div className={styles.folderRailNew}>
              {newFolderOpen ? (
                <div className={styles.folderRailEditRow}>
                  <input
                    type="text"
                    className={styles.folderRailEditInput}
                    placeholder="Folder name"
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleCreateFolder();
                      if (e.key === "Escape") setNewFolderOpen(false);
                    }}
                    autoFocus
                  />
                  <button type="button" className={styles.folderRailEditBtn} onClick={handleCreateFolder} disabled={folderSaving} aria-label="Create">
                    <Plus size={12} aria-hidden="true" />
                  </button>
                  <button type="button" className={styles.folderRailEditBtn} onClick={() => setNewFolderOpen(false)} aria-label="Cancel">
                    <X size={12} aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className={styles.folderRailNewBtn}
                  onClick={() => {
                    setNewFolderParentId(null);
                    setNewFolderOpen(true);
                  }}
                >
                  <Plus size={13} aria-hidden="true" /> New folder
                </button>
              )}
              {folderError && <p className={styles.deleteError}>{folderError}</p>}
            </div>
          )}

          {/* Owner/admin on a plan without folders: the rail still shows what
              the feature is, locked, instead of an empty column. */}
          {foldersLocked && (
            <div className={styles.folderRailNew}>
              <LockedAction feature="tagsAndFolders">New folder</LockedAction>
            </div>
          )}
        </aside>

        <div className={styles.libraryMain}>
      {/* Search + sort toolbar */}
      <div className={styles.toolbar}>
        <div className={styles.searchBar}>
          <svg className={styles.searchIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="11" cy="11" r="8" />
            <path d="M21 21l-4.35-4.35" />
          </svg>
          <input
            ref={searchRef}
            type="search"
            className={styles.searchInput}
            placeholder="Search SOPs…"
            value={query}
            onChange={handleQueryChange}
            aria-label="Search SOPs"
          />
          {query && (
            <button
              type="button"
              className={styles.clearBtn}
              onClick={handleClear}
              aria-label="Clear search"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>

        {/* Mobile only: compact dropdown instead of the chip row below */}
        <select
          className={`${styles.filterSelect} ${styles.filterSelectMobile}`}
          value={activeFilter}
          onChange={(e) => handleFilterChange(e.target.value as InputType | "all")}
          aria-label="Filter by type"
        >
          {ALL_FILTERS.map(({ label, value }) => (
            <option key={value} value={value}>
              {value === "all" ? "All types" : label}
            </option>
          ))}
        </select>

        <select
          className={styles.sortSelect}
          value={sortKey}
          onChange={handleSortChange}
          aria-label="Sort SOPs"
        >
          {SORT_OPTIONS.map(({ label, value }) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </div>

      {/* Desktop/tablet only: original filter chip row */}
      <div className={`${styles.filterRow} ${styles.filterRowDesktop}`} role="group" aria-label="Filter by type">
        <span className={styles.filterLabel}>Filter:</span>
        {ALL_FILTERS.map(({ label, value }) => (
          <button
            key={value}
            type="button"
            className={`${styles.filterChip} ${activeFilter === value ? styles.filterChipActive : ""}`}
            onClick={() => handleFilterChange(value)}
            aria-pressed={activeFilter === value}
          >
            {label}
          </button>
        ))}
      </div>

      {limits.tagsAndFolders && allTagNames.length > 0 && (
        <div className={styles.filterRow} role="group" aria-label="Filter by tag">
          <span className={styles.filterLabel}>Tags:</span>
          {allTagNames.map((name) => (
            <button
              key={name}
              type="button"
              className={`${styles.filterChip} ${activeTags.has(name) ? styles.filterChipActive : ""}`}
              onClick={() => handleToggleTagFilter(name)}
              aria-pressed={activeTags.has(name)}
            >
              {name}
            </button>
          ))}
        </div>
      )}

      {/* Results meta */}
      <p className={styles.resultsMeta}>{resultLabel}</p>

      {/* Grid */}
      {filtered.length > 0 ? (
        <div className={styles.grid} role="list">
          {filtered.map((sop) => (
            <div key={sop.id} role="listitem">
              <SopCard
                sop={sop}
                canDelete={canDelete}
                canOrganize={canDelete && limits.tagsAndFolders}
                onDeleteRequest={handleDeleteRequest}
                onMoveRequest={handleMoveRequest}
                onOpen={handleCardOpen}
              />
            </div>
          ))}
        </div>
      ) : sops.length === 0 ? (
        <div className={styles.empty}>
          <p className={styles.emptyTitle}>No SOPs yet</p>
          <p className={styles.emptyBody}>
            {canCreate
              ? "Generate your first SOP from a meeting transcript, chat, or voice note."
              : "Ask your workspace owner, a Manager, or an Editor to create your first SOP."}
          </p>
          {canCreate && (
            <Button asChild variant="outline">
              <Link href="/dashboard/sops/new">Generate your first SOP</Link>
            </Button>
          )}
        </div>
      ) : (
        <div className={styles.empty}>
          <p className={styles.emptyTitle}>No results found</p>
          <p className={styles.emptyBody}>
            Try a different search term or clear the filter.
          </p>
        </div>
      )}
        </div>
      </div>

      {/* Move to folder */}
      {movingSop && (
        <div
          className={styles.deleteOverlay}
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget && !moveSaving) setMovingSop(null);
          }}
        >
          <div className={styles.deleteDialog}>
            <h2 className={styles.deleteTitle}>
              <Files size={16} strokeWidth={2.25} className={styles.moveDialogTitleIcon} aria-hidden="true" />
              Move &quot;{movingSop.title}&quot;
            </h2>
            <div className={styles.moveFolderList}>
              {movingSop.folderId !== null && (
                <button
                  type="button"
                  className={styles.moveFolderOption}
                  onClick={() => handleConfirmMove(null)}
                  disabled={moveSaving}
                >
                  <Files size={14} strokeWidth={2.25} aria-hidden="true" />
                  Unfiled
                </button>
              )}
              {folderTree
                .filter(({ folder }) => folder.id !== movingSop.folderId)
                .map(({ folder, depth }) => (
                  <button
                    key={folder.id}
                    type="button"
                    className={styles.moveFolderOption}
                    style={{ paddingLeft: `${0.875 + depth * 0.875}rem` }}
                    onClick={() => handleConfirmMove(folder.id)}
                    disabled={moveSaving}
                  >
                    <Folder size={14} strokeWidth={2.25} aria-hidden="true" />
                    {folder.name}
                  </button>
                ))}
            </div>
            {moveError && <p className={styles.deleteError} role="alert">{moveError}</p>}
            <div className={styles.deleteActions}>
              <button
                type="button"
                className={styles.deleteBtnCancel}
                onClick={() => setMovingSop(null)}
                disabled={moveSaving}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation */}
      {pendingDelete && (
        <div
          className={styles.deleteOverlay}
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-sop-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleCancelDelete();
          }}
        >
          <div className={styles.deleteDialog}>
            <h2 id="delete-sop-title" className={styles.deleteTitle}>
              Delete this SOP?
            </h2>
            <p className={styles.deleteBody}>
              <strong>{pendingDelete.title}</strong> will be permanently deleted. This can&apos;t be undone.
            </p>
            {deleteError && (
              <p className={styles.deleteError} role="alert">{deleteError}</p>
            )}
            <div className={styles.deleteActions}>
              <button
                type="button"
                className={styles.deleteBtnCancel}
                onClick={handleCancelDelete}
                disabled={isDeleting}
              >
                Cancel
              </button>
              <button
                type="button"
                className={styles.deleteBtnConfirm}
                onClick={handleConfirmDelete}
                disabled={isDeleting}
              >
                {isDeleting ? "Deleting…" : "Delete SOP"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
