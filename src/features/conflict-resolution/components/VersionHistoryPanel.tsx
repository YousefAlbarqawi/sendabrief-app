"use client";

import { Fragment, useState, useCallback, useEffect, useRef, useMemo } from "react";
import { getSopVersions } from "@/app/actions/get-sop-versions";
import { getSopVersionSummary, type SopVersionStub } from "@/app/actions/get-sop-version-summary";
import { restoreSopVersion } from "@/app/actions/restore-sop-version";
import { UpgradePrompt } from "@/components/UpgradePrompt";
import { UpgradeModal } from "@/components/UpgradeModal";
import { SopContentPreview } from "@/features/sop-detail/components/SopContentPreview";
import { diffSopDraft } from "@/features/sop-review/lib/diff-sop";
import { SopDiffView } from "@/features/sop-review/components/SopDiffView";
import type { SopVersionRow } from "@/app/actions/get-sop-versions";
import type { SopDraft } from "@/features/sop-generator/types";
import type { PlanTier } from "@/types/supabase";
import { getPlanLimits, PLAN_LABELS } from "@/lib/plan-gates";
import styles from "./VersionHistoryPanel.module.css";

/** Sentinel id representing the live SOP's current content in compare selection. */
const CURRENT_ID = "__current__";

/** Diffing only reads title/trigger/steps/roles/notes/definitions — inputType
 *  and rawContent are irrelevant here, so a placeholder is fine. */
function versionToDraft(v: SopVersionRow): SopDraft {
  return {
    title: v.title,
    trigger: v.trigger,
    steps: v.steps,
    roles: v.roles,
    notes: v.notes,
    definitions: v.definitions,
    inputType: "manual",
    rawContent: "",
    unattachedMedia: v.unattached_media,
  };
}

function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 640px)");
    setIsMobile(mq.matches);
    const handler = (e: MediaQueryListEvent): void => setIsMobile(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);
  return isMobile;
}

// ── Types ──────────────────────────────────────────────────────────────────

interface VersionHistoryPanelProps {
  sopId: string;
  plan: PlanTier;
  /** Whether the current user is allowed to restore a previous version - same tier as approving/deleting this SOP. Restoring is still enforced server-side regardless. */
  canRestore: boolean;
  /** Called after a successful restore so the parent can update its displayed SOP */
  onRestored: (draft: SopDraft) => void;
  /** The SOP's live content, so it can be selected as one side of a comparison. */
  currentDraft: SopDraft;
}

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

// ── Restore confirmation dialog ────────────────────────────────────────────

interface RestoreDialogProps {
  version: SopVersionRow;
  isRestoring: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

function RestoreDialog({
  version,
  isRestoring,
  onConfirm,
  onCancel,
}: RestoreDialogProps): JSX.Element {
  useEffect(() => {
    function handleKey(e: KeyboardEvent): void {
      if (e.key === "Escape" && !isRestoring) onCancel();
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [isRestoring, onCancel]);

  return (
    <div
      className={styles.dialogOverlay}
      role="dialog"
      aria-modal="true"
      aria-labelledby="restore-dialog-title"
      onClick={(e) => { if (e.target === e.currentTarget && !isRestoring) onCancel(); }}
    >
      <div className={styles.dialog}>
        <div className={styles.dialogIcon} aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="1 4 1 10 7 10"/>
            <path d="M3.51 15a9 9 0 1 0 .49-3.51"/>
          </svg>
        </div>
        <p id="restore-dialog-title" className={styles.dialogTitle}>
          Restore version {version.version_number}?
        </p>
        <p className={styles.dialogBody}>
          The current SOP will be replaced with this version ({version.steps.length} {version.steps.length === 1 ? "step" : "steps"}, saved {formatDate(version.created_at)}). The current state will be saved to version history first, so nothing is permanently lost.
        </p>
        <div className={styles.dialogActions}>
          <button
            type="button"
            className={styles.dialogCancelBtn}
            onClick={onCancel}
            disabled={isRestoring}
          >
            Cancel
          </button>
          <button
            type="button"
            className={styles.dialogRestoreBtn}
            onClick={onConfirm}
            disabled={isRestoring}
          >
            {isRestoring ? (
              <>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={styles.spinIcon}>
                  <path d="M21 12a9 9 0 1 1-6.219-8.56"/>
                </svg>
                Restoring…
              </>
            ) : (
              "Restore this version"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Preview modal (mobile) ─────────────────────────────────────────────────

interface PreviewModalProps {
  version: SopVersionRow;
  canRestore: boolean;
  onClose: () => void;
  onRestore: (v: SopVersionRow) => void;
}

function PreviewModal({ version, canRestore, onClose, onRestore }: PreviewModalProps): JSX.Element {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function handleKey(e: KeyboardEvent): void {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", handleKey);
    };
  }, [onClose]);

  return (
    <div
      className={styles.previewModal}
      role="dialog"
      aria-modal="true"
      aria-label={`Preview version ${version.version_number}`}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className={styles.previewModalSheet} ref={scrollRef}>
        {/* Header */}
        <div className={styles.previewModalHeader}>
          <div className={styles.previewModalMeta}>
            <span className={styles.versionNumber}>v{version.version_number}</span>
            <span className={styles.versionDate}>{formatDate(version.created_at)}</span>
          </div>
          <button
            type="button"
            className={styles.previewModalClose}
            onClick={onClose}
            aria-label="Close preview"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* Content - identical rendering to the live SOP detail page */}
        <div className={styles.previewModalBody}>
          <SopContentPreview draft={versionToDraft(version)} />
        </div>

        {/* Footer action */}
        {canRestore && (
          <div className={styles.previewModalFooter}>
            <button
              type="button"
              className={styles.previewModalRestoreBtn}
              onClick={() => { onClose(); onRestore(version); }}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="1 4 1 10 7 10"/>
                <path d="M3.51 15a9 9 0 1 0 .49-3.51"/>
              </svg>
              Restore this version
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Version row ────────────────────────────────────────────────────────────

interface VersionRowProps {
  version: SopVersionRow;
  isLatest: boolean;
  canRestore: boolean;
  onRestore: (v: SopVersionRow) => void;
  onPreviewModal: (v: SopVersionRow) => void;
  compareMode: boolean;
  compareSelected: boolean;
  onToggleCompare: (id: string) => void;
}

function VersionRow({
  version,
  isLatest,
  canRestore,
  onRestore,
  onPreviewModal,
  compareMode,
  compareSelected,
  onToggleCompare,
}: VersionRowProps): JSX.Element {
  const [expanded, setExpanded] = useState(false);
  const isMobile = useIsMobile();

  const handlePreviewClick = useCallback((): void => {
    if (isMobile) {
      onPreviewModal(version);
    } else {
      setExpanded((v) => !v);
    }
  }, [isMobile, onPreviewModal, version]);

  return (
    <div className={`${styles.versionRow} ${compareSelected ? styles.versionRowSelected : ""}`}>
      <div className={styles.versionRowInner}>
        {compareMode && (
          <input
            type="checkbox"
            className={styles.compareCheckbox}
            checked={compareSelected}
            onChange={() => onToggleCompare(version.id)}
            aria-label={`Select v${version.version_number} to compare`}
          />
        )}
        <div className={styles.versionMain}>
        <div className={styles.versionMeta}>
          <span className={styles.versionNumber}>v{version.version_number}</span>
          <span className={styles.versionTitle}>{version.title}</span>
          {isLatest && <span className={styles.latestBadge}>latest snapshot</span>}
        </div>
        <div className={styles.versionDetails}>
          <span className={styles.versionStat}>{version.steps.length} steps</span>
          {version.roles.length > 0 && (
            <span className={styles.versionStat}>{version.roles.length} roles</span>
          )}
          <span
            className={styles.versionDate}
            title={formatDate(version.created_at)}
          >
            {relativeTime(version.created_at)}
          </span>
        </div>
        {!compareMode && (
          <div className={styles.versionActions}>
            <button
              type="button"
              className={styles.expandBtn}
              onClick={handlePreviewClick}
              aria-expanded={isMobile ? undefined : expanded}
              aria-label={expanded ? "Hide version steps" : "Preview version steps"}
            >
              {!isMobile && expanded ? "Hide preview" : "Preview"}
            </button>
            {canRestore && (
              <button
                type="button"
                className={styles.restoreBtn}
                onClick={() => onRestore(version)}
              >
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polyline points="1 4 1 10 7 10"/>
                  <path d="M3.51 15a9 9 0 1 0 .49-3.51"/>
                </svg>
                Restore
              </button>
            )}
          </div>
        )}
        </div>
      </div>

      {!isMobile && expanded && (
        <div className={styles.preview}>
          <SopContentPreview draft={versionToDraft(version)} />
        </div>
      )}
    </div>
  );
}

// ── Locked list (plans without version history) ────────────────────────────

interface LockedVersionListProps {
  stubs: SopVersionStub[] | null;
  isLoading: boolean;
  loadError: string | null;
  paywallRowId: string | null;
  onRowClick: (id: string) => void;
  onRetry: () => void;
}

/**
 * Stands in for the version list on a plan without version history. Shows one
 * locked row per saved snapshot, carrying its number and date and nothing
 * else: the rows come from getSopVersionSummary, which returns no version
 * content at all, so there is nothing here to read out of the DOM.
 *
 * The point is that snapshots are written on every plan, so a Free user
 * already has history sitting there. Showing them how much of it exists is a
 * far better upgrade case than an upgrade card for an abstraction.
 */
function LockedVersionList({
  stubs,
  isLoading,
  loadError,
  paywallRowId,
  onRowClick,
  onRetry,
}: LockedVersionListProps): JSX.Element {
  if (isLoading) {
    return (
      <div className={styles.loadingState} aria-label="Loading version history">
        <span className={styles.spinner} aria-hidden="true" />
        Loading history…
      </div>
    );
  }

  if (loadError) {
    return (
      <div className={styles.errorState}>
        <p>{loadError}</p>
        <button type="button" className={styles.retryBtn} onClick={onRetry}>
          Try again
        </button>
      </div>
    );
  }

  if (!stubs || stubs.length === 0) {
    return (
      <>
        <p className={styles.emptyState}>
          No earlier versions yet. Sendabrief saves a snapshot every time this SOP is
          edited, so history builds up as you work.
        </p>
        <UpgradePrompt feature="versionHistory" requiredPlan="pro" />
      </>
    );
  }

  const count = stubs.length;

  return (
    <>
      <div className={styles.versionList}>
        {stubs.map((stub) => (
          <Fragment key={stub.id}>
            <button
              type="button"
              className={`${styles.lockedRow} ${paywallRowId === stub.id ? styles.lockedRowActive : ""}`}
              onClick={() => onRowClick(stub.id)}
              aria-haspopup="dialog"
            >
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className={styles.lockedIcon}
              >
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
              <span className={styles.versionNumber}>Version {stub.versionNumber}</span>
              <span className={styles.versionDate}>{formatDate(stub.createdAt)}</span>
            </button>
          </Fragment>
        ))}
      </div>

      <p className={styles.lockedNote}>
        {count === 1
          ? "1 earlier version of this SOP is saved."
          : `${count} earlier versions of this SOP are saved.`}{" "}
        Upgrade to read any of them, see what changed, and roll back.
      </p>

      <UpgradePrompt feature="versionHistory" requiredPlan="pro" />
    </>
  );
}

// ── Main panel ─────────────────────────────────────────────────────────────

export default function VersionHistoryPanel({
  sopId,
  plan,
  canRestore,
  onRestored,
  currentDraft,
}: VersionHistoryPanelProps): JSX.Element {
  const [open, setOpen] = useState(false);
  const [versions, setVersions] = useState<SopVersionRow[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState<SopVersionRow | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [restoredFlash, setRestoredFlash] = useState(false);
  const [previewModalVersion, setPreviewModalVersion] = useState<SopVersionRow | null>(null);

  const [compareMode, setCompareMode] = useState(false);
  const [compareSelection, setCompareSelection] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);

  // Free-plan teaser: version stubs (number + date, no content) so the panel
  // can show that history exists instead of an unexplained upgrade card.
  // `paywallRowId` is the locked row the upgrade card is currently attached to.
  const [stubs, setStubs] = useState<SopVersionStub[] | null>(null);
  const [paywallRowId, setPaywallRowId] = useState<string | null>(null);

  const canUse = getPlanLimits(plan).versionHistory;

  const handleToggleCompareMode = useCallback(() => {
    setCompareMode((prev) => !prev);
    setCompareSelection([]);
  }, []);

  const handleToggleCompareSelect = useCallback((id: string) => {
    setCompareSelection((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  }, []);

  const labelFor = useCallback(
    (id: string): string =>
      id === CURRENT_ID ? "Current" : `v${versions?.find((v) => v.id === id)?.version_number ?? "?"}`,
    [versions]
  );

  const draftFor = useCallback(
    (id: string): SopDraft | null => {
      if (id === CURRENT_ID) return currentDraft;
      const v = versions?.find((v) => v.id === id);
      return v ? versionToDraft(v) : null;
    },
    [versions, currentDraft]
  );

  const versionNumberFor = useCallback(
    (id: string): number =>
      id === CURRENT_ID ? Infinity : versions?.find((v) => v.id === id)?.version_number ?? 0,
    [versions]
  );

  const compareResult = useMemo(() => {
    if (compareSelection.length !== 2) return null;
    const [a, b] = compareSelection;
    const [olderId, newerId] = versionNumberFor(a) <= versionNumberFor(b) ? [a, b] : [b, a];
    const before = draftFor(olderId);
    const after = draftFor(newerId);
    if (!before || !after) return null;
    return {
      diff: diffSopDraft(before, after),
      beforeLabel: labelFor(olderId),
      afterLabel: labelFor(newerId),
      before,
      after,
    };
  }, [compareSelection, versionNumberFor, draftFor, labelFor]);

  const loadVersions = useCallback(async () => {
    if (!canUse) return;
    setIsLoading(true);
    setLoadError(null);
    const result = await getSopVersions(sopId);
    setIsLoading(false);
    if (result.error) {
      setLoadError(result.error);
      return;
    }
    setVersions(result.versions ?? []);
  }, [sopId, canUse]);

  const loadStubs = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    const result = await getSopVersionSummary(sopId);
    setIsLoading(false);
    if (result.error) {
      setLoadError(result.error);
      return;
    }
    setStubs(result.versions ?? []);
  }, [sopId]);

  const handleToggle = useCallback(() => {
    const next = !open;
    setOpen(next);
    if (!next) return;
    if (canUse && versions === null) void loadVersions();
    if (!canUse && stubs === null) void loadStubs();
  }, [open, versions, stubs, canUse, loadVersions, loadStubs]);

  const handleLockedRowClick = useCallback((id: string) => setPaywallRowId(id), []);

  /** Count shown in the header badge - real rows on Pro, stubs on Free. */
  const savedCount = (canUse ? versions?.length : stubs?.length) ?? 0;

  // Stubs load on mount rather than on expand, so the header count is the
  // first thing a Free user sees. The whole point of the locked list is
  // telling them history is already there; making them expand a collapsed
  // panel to find that out would bury it. The query is metadata-only.
  useEffect(() => {
    if (!canUse && stubs === null) void loadStubs();
  }, [canUse, stubs, loadStubs]);

  const handleRestoreRequest = useCallback((v: SopVersionRow) => {
    setRestoreTarget(v);
    setRestoreError(null);
  }, []);

  const handleRestoreCancel = useCallback(() => {
    setRestoreTarget(null);
  }, []);

  const handleRestoreConfirm = useCallback(async () => {
    if (!restoreTarget) return;
    setIsRestoring(true);
    const result = await restoreSopVersion(sopId, restoreTarget.id);
    setIsRestoring(false);
    if (result.error) {
      setRestoreError(result.error);
      setRestoreTarget(null);
      return;
    }
    setRestoreTarget(null);
    if (result.draft) {
      onRestored(result.draft);
    }
    setRestoredFlash(true);
    setTimeout(() => setRestoredFlash(false), 3500);
    // Reload version list (current state was snapshotted, list has grown)
    void loadVersions();
  }, [restoreTarget, sopId, onRestored, loadVersions]);

  return (
    <div className={styles.panel}>
      {/* Paywall, opened by clicking any locked row */}
      {paywallRowId && (
        <UpgradeModal feature="versionHistory" onClose={() => setPaywallRowId(null)} />
      )}

      {/* Mobile preview modal */}
      {previewModalVersion && (
        <PreviewModal
          version={previewModalVersion}
          canRestore={canRestore}
          onClose={() => setPreviewModalVersion(null)}
          onRestore={handleRestoreRequest}
        />
      )}

      {/* Restore dialog */}
      {restoreTarget && canRestore && (
        <RestoreDialog
          version={restoreTarget}
          isRestoring={isRestoring}
          onConfirm={handleRestoreConfirm}
          onCancel={handleRestoreCancel}
        />
      )}

      {/* Panel header - always visible */}
      <button
        type="button"
        className={styles.toggle}
        onClick={handleToggle}
        aria-expanded={open}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="10"/>
          <polyline points="12 6 12 12 16 14"/>
        </svg>
        Version history
        {savedCount > 0 && <span className={styles.countBadge}>{savedCount}</span>}
        {!canUse && (
          <span className={styles.planBadge}>{PLAN_LABELS.pro}</span>
        )}
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={`${styles.chevron} ${open ? styles.chevronOpen : ""}`}
        >
          <polyline points="6 9 12 15 18 9"/>
        </svg>
      </button>

      {/* Restored flash */}
      {restoredFlash && (
        <div className={styles.restoredFlash} role="status" aria-live="polite">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="20 6 9 17 4 12"/>
          </svg>
          Version restored successfully
        </div>
      )}

      {/* Panel body */}
      {open && (
        <div className={styles.body}>
          {!canUse ? (
            <LockedVersionList
              stubs={stubs}
              isLoading={isLoading}
              loadError={loadError}
              paywallRowId={paywallRowId}
              onRowClick={handleLockedRowClick}
              onRetry={loadStubs}
            />
          ) : isLoading ? (
            <div className={styles.loadingState} aria-label="Loading version history">
              <span className={styles.spinner} aria-hidden="true" />
              Loading history…
            </div>
          ) : loadError ? (
            <div className={styles.errorState}>
              <p>{loadError}</p>
              <button type="button" className={styles.retryBtn} onClick={loadVersions}>
                Try again
              </button>
            </div>
          ) : restoreError ? (
            <div className={styles.errorState}>
              <p>{restoreError}</p>
              <button type="button" className={styles.retryBtn} onClick={() => setRestoreError(null)}>
                Dismiss
              </button>
            </div>
          ) : versions && versions.length === 0 ? (
            <p className={styles.emptyState}>
              No version history yet. Snapshots are created when you update this SOP through conflict resolution.
            </p>
          ) : (
            <>
              <div className={styles.compareToolbar}>
                <button type="button" className={styles.compareToggleBtn} onClick={handleToggleCompareMode}>
                  {compareMode ? "Cancel compare" : "Compare versions"}
                </button>
                {compareMode && (
                  <span className={styles.compareHint}>
                    {compareSelection.length === 0
                      ? "Select two versions to compare"
                      : compareSelection.length === 1
                      ? "Select one more"
                      : "2 selected"}
                  </span>
                )}
              </div>

              <div className={styles.versionList}>
                {compareMode && (
                  <div
                    className={`${styles.versionRow} ${styles.currentRow} ${
                      compareSelection.includes(CURRENT_ID) ? styles.versionRowSelected : ""
                    }`}
                  >
                    <div className={styles.versionRowInner}>
                      <input
                        type="checkbox"
                        className={styles.compareCheckbox}
                        checked={compareSelection.includes(CURRENT_ID)}
                        onChange={() => handleToggleCompareSelect(CURRENT_ID)}
                        aria-label="Select current live version to compare"
                      />
                      <div className={styles.versionMain}>
                        <div className={styles.versionMeta}>
                          <span className={styles.versionNumber}>Current</span>
                          <span className={styles.versionTitle}>{currentDraft.title}</span>
                          <span className={styles.latestBadge}>live now</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
                {versions?.map((v, i) => (
                  <VersionRow
                    key={v.id}
                    version={v}
                    isLatest={i === 0}
                    canRestore={canRestore}
                    onRestore={handleRestoreRequest}
                    onPreviewModal={setPreviewModalVersion}
                    compareMode={compareMode}
                    compareSelected={compareSelection.includes(v.id)}
                    onToggleCompare={handleToggleCompareSelect}
                  />
                ))}
              </div>

              {compareMode && compareSelection.length === 2 && (
                <div className={styles.compareBar}>
                  <button type="button" className={styles.compareViewBtn} onClick={() => setCompareOpen(true)}>
                    View diff
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Diff modal */}
      {compareOpen && compareResult && (
        <div
          className={styles.compareModal}
          role="dialog"
          aria-modal="true"
          aria-label={`Comparing ${compareResult.beforeLabel} to ${compareResult.afterLabel}`}
          onClick={(e) => { if (e.target === e.currentTarget) setCompareOpen(false); }}
        >
          <div className={styles.compareModalSheet}>
            <div className={styles.compareModalHeader}>
              <span className={styles.compareModalTitle}>
                {compareResult.beforeLabel} <span aria-hidden="true">→</span> {compareResult.afterLabel}
              </span>
              <button
                type="button"
                className={styles.previewModalClose}
                onClick={() => setCompareOpen(false)}
                aria-label="Close comparison"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
            <div className={styles.compareModalBody}>
              <SopDiffView
                diff={compareResult.diff}
                before={compareResult.before}
                after={compareResult.after}
                beforeLabel={compareResult.beforeLabel}
                afterLabel={compareResult.afterLabel}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
