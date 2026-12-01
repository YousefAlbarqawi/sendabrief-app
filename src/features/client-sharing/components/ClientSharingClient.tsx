"use client";

import { useState, useCallback, useMemo } from "react";
import type { ClientTokenRow } from "@/app/actions/get-client-tokens";
import { createClientToken } from "@/app/actions/create-client-token";
import { revokeClientToken } from "@/app/actions/revoke-client-token";
import { setClientTokenSops } from "@/app/actions/set-client-token-sops";
import type { WorkspaceSopLinkMap } from "@/app/actions/get-workspace-sop-links";
import type { PlanTier } from "@/types/supabase";
import { getPlanLimits } from "@/lib/plan-gates";
import styles from "./ClientSharing.module.css";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface SopOption {
  id: string;
  title: string;
}

interface ClientSharingClientProps {
  plan: PlanTier;
  initialTokens: ClientTokenRow[];
  isOwner: boolean;
  sopOptions: SopOption[];
  /** Source SOP id -> SOPs it links to, for the out-of-scope link warning. */
  sopLinks: WorkspaceSopLinkMap;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function buildClientUrl(token: string): string {
  const base =
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ?? "https://sendabrief.com";
  return `${base}/client/${token}`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/**
 * SOPs the given selection links to but does not itself include.
 *
 * A client can only follow a SOP link to something inside the same link's
 * scope; anything outside renders as plain text in the portal. Surfacing that
 * here is the difference between the client seeing the whole procedure and
 * seeing a sentence with a dead reference in it.
 */
function outOfScopeTargets(
  selectedIds: string[],
  links: WorkspaceSopLinkMap,
  sopOptions: SopOption[]
): SopOption[] {
  if (selectedIds.length === 0) return [];
  const selected = new Set(selectedIds);
  const missing = new Set<string>();
  for (const sopId of selectedIds) {
    for (const targetId of links[sopId] ?? []) {
      if (!selected.has(targetId)) missing.add(targetId);
    }
  }
  return sopOptions.filter((sop) => missing.has(sop.id));
}

function ScopeGapWarning({
  targets,
  onAdd,
}: {
  targets: SopOption[];
  onAdd: () => void;
}): JSX.Element {
  return (
    <div className={styles.scopeGapWarning}>
      <p className={styles.scopeGapText}>
        {targets.length === 1
          ? "The selected SOPs link to 1 SOP outside this link"
          : `The selected SOPs link to ${targets.length} SOPs outside this link`}
        : {targets.map((sop) => sop.title).join(", ")}. Those links will show as plain text in
        the portal.
      </p>
      <button type="button" className={styles.scopeGapBtn} onClick={onAdd}>
        {targets.length === 1 ? "Add it to this link" : "Add them to this link"}
      </button>
    </div>
  );
}

// ── Component ─────────────────────────────────────────────────────────────────

export function ClientSharingClient({
  plan,
  initialTokens,
  isOwner,
  sopOptions,
  sopLinks,
}: ClientSharingClientProps): JSX.Element {
  const isPro = getPlanLimits(plan).clientWorkspaceSharing;

  const [tokens, setTokens] = useState<ClientTokenRow[]>(initialTokens);
  const [label, setLabel] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  /** ID of the token currently pending revoke confirmation. */
  const [revokeConfirmId, setRevokeConfirmId] = useState<string | null>(null);

  /** Create-time scope selection. */
  const [scopeMode, setScopeMode] = useState<"all" | "specific">("all");
  const [selectedSopIds, setSelectedSopIds] = useState<string[]>([]);

  /** Per-token "manage scope" editing state. */
  const [editingScopeId, setEditingScopeId] = useState<string | null>(null);
  const [scopeDraftIds, setScopeDraftIds] = useState<string[]>([]);
  const [savingScopeId, setSavingScopeId] = useState<string | null>(null);
  const [scopeSavedId, setScopeSavedId] = useState<string | null>(null);

  const createScopeGaps = useMemo(
    () =>
      scopeMode === "specific" ? outOfScopeTargets(selectedSopIds, sopLinks, sopOptions) : [],
    [scopeMode, selectedSopIds, sopLinks, sopOptions]
  );

  const editorScopeGaps = useMemo(
    () => outOfScopeTargets(scopeDraftIds, sopLinks, sopOptions),
    [scopeDraftIds, sopLinks, sopOptions]
  );

  const addCreateScopeGaps = useCallback(() => {
    setSelectedSopIds((prev) => [...prev, ...createScopeGaps.map((sop) => sop.id)]);
  }, [createScopeGaps]);

  const addEditorScopeGaps = useCallback(() => {
    setScopeDraftIds((prev) => [...prev, ...editorScopeGaps.map((sop) => sop.id)]);
  }, [editorScopeGaps]);

  const toggleSelectedSop = useCallback((sopId: string) => {
    setSelectedSopIds((prev) =>
      prev.includes(sopId) ? prev.filter((id) => id !== sopId) : [...prev, sopId]
    );
  }, []);

  const toggleScopeDraftSop = useCallback((sopId: string) => {
    setScopeDraftIds((prev) =>
      prev.includes(sopId) ? prev.filter((id) => id !== sopId) : [...prev, sopId]
    );
  }, []);

  const handleOpenScopeEditor = useCallback(
    (tokenRow: ClientTokenRow) => {
      setEditingScopeId(tokenRow.id);
      // Empty scopedSopIds means "entire workspace" - reflect that by
      // pre-checking every current SOP rather than showing all unchecked.
      setScopeDraftIds(
        tokenRow.scopedSopIds.length > 0
          ? tokenRow.scopedSopIds
          : sopOptions.map((sop) => sop.id)
      );
      setScopeSavedId(null);
    },
    [sopOptions]
  );

  const handleCloseScopeEditor = useCallback(() => {
    setEditingScopeId(null);
    setScopeDraftIds([]);
  }, []);

  const handleSaveScope = useCallback(
    async (tokenId: string) => {
      setSavingScopeId(tokenId);
      const result = await setClientTokenSops(tokenId, scopeDraftIds);
      setSavingScopeId(null);
      if (result.success) {
        setTokens((prev) =>
          prev.map((t) => (t.id === tokenId ? { ...t, scopedSopIds: scopeDraftIds } : t))
        );
        setEditingScopeId(null);
        setScopeSavedId(tokenId);
        setTimeout(() => setScopeSavedId((prev) => (prev === tokenId ? null : prev)), 2000);
      }
    },
    [scopeDraftIds]
  );

  const handleLabelChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => setLabel(e.target.value),
    []
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") handleCreate();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [label]
  );

  const handleCreate = useCallback(async () => {
    if (creating || !isPro || !isOwner) return;
    setCreating(true);
    setCreateError("");

    const scopedIds = scopeMode === "specific" ? selectedSopIds : undefined;
    const result = await createClientToken(label.trim() || "Client link", scopedIds);
    if (result.error || !result.token) {
      setCreateError(result.error ?? "Failed to create link.");
      setCreating(false);
      return;
    }

    const newRow: ClientTokenRow = {
      id: result.token.id,
      workspace_id: "",
      label: result.token.label,
      token: result.token.token,
      created_at: result.token.created_at,
      revoked_at: null,
      scopedSopIds: scopedIds ?? [],
    };
    setTokens((prev) => [newRow, ...prev]);
    setLabel("");
    setScopeMode("all");
    setSelectedSopIds([]);
    setCreating(false);
  }, [creating, isPro, isOwner, label, scopeMode, selectedSopIds]);

  const handleCopy = useCallback(async (tokenRow: ClientTokenRow) => {
    const url = buildClientUrl(tokenRow.token);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(tokenRow.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Clipboard API unavailable (e.g. insecure context) - silently fail
    }
  }, []);

  /** First click sets the confirm state; second click executes the revoke. */
  const handleRevokeClick = useCallback(
    async (tokenId: string) => {
      if (revokingId) return;

      // First click: ask for confirmation
      if (revokeConfirmId !== tokenId) {
        setRevokeConfirmId(tokenId);
        // Auto-cancel confirmation after 5 s if user doesn't act
        setTimeout(() => setRevokeConfirmId((prev) => (prev === tokenId ? null : prev)), 5000);
        return;
      }

      // Second click: confirmed - execute
      setRevokeConfirmId(null);
      setRevokingId(tokenId);
      const result = await revokeClientToken(tokenId);
      if (result.success) {
        setTokens((prev) => prev.filter((t) => t.id !== tokenId));
      }
      setRevokingId(null);
    },
    [revokingId, revokeConfirmId]
  );

  const handleRevokeCancelClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      setRevokeConfirmId(null);
    },
    []
  );

  // ── Upgrade prompt ─────────────────────────────────────────────────────────
  if (!isPro) {
    return (
      <div className={styles.upgradeWrap}>
        <div className={styles.upgradeIcon} aria-hidden="true">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <path
              d="M12 2l3 7h7l-5.5 4 2 7L12 16l-6.5 4 2-7L2 9h7l3-7z"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <h3 className={styles.upgradeTitle}>Sendabrief Pro required</h3>
        <p className={styles.upgradeBody}>
          Client workspace sharing lets you generate read-only links so clients
          can browse and download your SOPs without an account. Upgrade to
          Sendabrief Pro to unlock this feature.
        </p>
        <a href="/dashboard/settings/billing" className={styles.upgradeBtn}>
          Upgrade to Pro
        </a>
      </div>
    );
  }

  return (
    <div className={styles.root}>
      {/* Info banner */}
      <div className={styles.infoBanner}>
        <svg width="15" height="15" viewBox="0 0 15 15" fill="none" aria-hidden="true">
          <circle cx="7.5" cy="7.5" r="6.5" stroke="currentColor" strokeWidth="1.25"/>
          <path d="M7.5 6.5v4M7.5 5v-.5" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round"/>
        </svg>
        <span>
          Client links give anyone read-only access to your SOP library - no
          account required. They cannot edit, generate, or delete SOPs. Revoke
          a link at any time to cut off access immediately.
        </span>
      </div>

      {/* Create form */}
      {isOwner && (
        <div className={styles.createSection}>
          <h3 className={styles.sectionTitle}>Create a new client link</h3>
          <div className={styles.createRow}>
            <input
              className={styles.labelInput}
              type="text"
              placeholder="Label (e.g. Acme Corp)"
              value={label}
              onChange={handleLabelChange}
              onKeyDown={handleKeyDown}
              maxLength={80}
              aria-label="Client link label"
            />
            <button
              className={styles.createBtn}
              onClick={handleCreate}
              disabled={creating}
              type="button"
            >
              {creating ? "Creating…" : "Generate link"}
            </button>
          </div>
          {sopOptions.length > 0 && (
            <div className={styles.scopePicker}>
              <div className={styles.scopeModeRow}>
                <label className={styles.scopeModeOption}>
                  <input
                    type="radio"
                    name="scope-mode"
                    checked={scopeMode === "all"}
                    onChange={() => setScopeMode("all")}
                  />
                  Share entire workspace
                </label>
                <label className={styles.scopeModeOption}>
                  <input
                    type="radio"
                    name="scope-mode"
                    checked={scopeMode === "specific"}
                    onChange={() => setScopeMode("specific")}
                  />
                  Choose specific SOPs
                </label>
              </div>

              {scopeMode === "specific" && (
                <>
                  <div className={styles.scopeCheckList}>
                    {sopOptions.map((sop) => (
                      <label key={sop.id} className={styles.scopeCheckRow}>
                        <input
                          type="checkbox"
                          checked={selectedSopIds.includes(sop.id)}
                          onChange={() => toggleSelectedSop(sop.id)}
                        />
                        {sop.title}
                      </label>
                    ))}
                  </div>
                  {createScopeGaps.length > 0 && (
                    <ScopeGapWarning targets={createScopeGaps} onAdd={addCreateScopeGaps} />
                  )}
                </>
              )}
            </div>
          )}

          {createError && (
            <p className={styles.createError} role="alert">{createError}</p>
          )}
        </div>
      )}

      {/* Token list */}
      <div className={styles.listSection}>
        <h3 className={styles.sectionTitle}>
          Active links
          {tokens.length > 0 && (
            <span className={styles.count}>{tokens.length}</span>
          )}
        </h3>

        {tokens.length === 0 ? (
          <p className={styles.empty}>
            No client links yet. Generate one above to share your SOP library.
          </p>
        ) : (
          <ul className={styles.tokenList}>
            {tokens.map((t) => {
              const url = buildClientUrl(t.token);
              const isCopied = copiedId === t.id;
              const isRevoking = revokingId === t.id;
              const isConfirming = revokeConfirmId === t.id;

              const isEditingScope = editingScopeId === t.id;
              const isSavingScope = savingScopeId === t.id;
              const isScopeSaved = scopeSavedId === t.id;
              const scopeLabel =
                t.scopedSopIds.length === 0
                  ? "All SOPs"
                  : `${t.scopedSopIds.length} SOP${t.scopedSopIds.length === 1 ? "" : "s"}`;

              return (
                <li key={t.id} className={`${styles.tokenRow}${isConfirming ? ` ${styles.tokenRowConfirming}` : ""}`}>
                  <div className={styles.tokenInfo}>
                    <span className={styles.tokenLabel}>{t.label}</span>
                    <span className={styles.tokenUrl} title={url}>{url}</span>
                    <span className={styles.tokenMeta}>
                      Created {formatDate(t.created_at)} · {scopeLabel}
                      {isScopeSaved && <span className={styles.scopeSavedFlag}> · Saved</span>}
                    </span>
                  </div>

                  <div className={styles.tokenActions}>
                    {isOwner && sopOptions.length > 0 && (
                      <button
                        className={`${styles.copyBtn} ${styles.manageScopeBtn}`}
                        onClick={() =>
                          isEditingScope ? handleCloseScopeEditor() : handleOpenScopeEditor(t)
                        }
                        type="button"
                        aria-label={`Manage SOP scope for ${t.label}`}
                      >
                        {isEditingScope ? "Cancel" : "Manage scope"}
                      </button>
                    )}
                    <button
                      className={styles.copyBtn}
                      onClick={() => handleCopy(t)}
                      type="button"
                      aria-label={`Copy client link for ${t.label}`}
                    >
                      {isCopied ? (
                        <>
                          <svg width="13" height="13" viewBox="0 0 13 13" fill="none" aria-hidden="true">
                            <path d="M2 7l3 3 6-6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                          </svg>
                          Copied!
                        </>
                      ) : (
                        <>
                          <svg width="13" height="13" viewBox="0 0 13 13" fill="none" aria-hidden="true">
                            <rect x="4" y="4" width="8" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.25"/>
                            <path d="M9 4V2.5A1.5 1.5 0 007.5 1H2.5A1.5 1.5 0 001 2.5V8a1.5 1.5 0 001.5 1.5H4" stroke="currentColor" strokeWidth="1.25"/>
                          </svg>
                          Copy link
                        </>
                      )}
                    </button>

                    {isOwner && (
                      isConfirming ? (
                        <div className={styles.revokeConfirm}>
                          <span className={styles.revokeConfirmLabel}>Revoke this link?</span>
                          <button
                            className={styles.revokeConfirmYes}
                            onClick={() => handleRevokeClick(t.id)}
                            disabled={isRevoking}
                            type="button"
                            aria-label="Confirm revoke"
                          >
                            Yes, revoke
                          </button>
                          <button
                            className={styles.revokeConfirmNo}
                            onClick={handleRevokeCancelClick}
                            type="button"
                            aria-label="Cancel revoke"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          className={styles.revokeBtn}
                          onClick={() => handleRevokeClick(t.id)}
                          disabled={isRevoking}
                          type="button"
                          aria-label={`Revoke client link for ${t.label}`}
                        >
                          {isRevoking ? "Revoking…" : "Revoke"}
                        </button>
                      )
                    )}
                  </div>

                  {isEditingScope && (
                    <div className={styles.scopeEditor}>
                      <p className={styles.scopeEditorHint}>
                        Uncheck all SOPs to share the entire workspace.
                      </p>
                      <div className={styles.scopeCheckList}>
                        {sopOptions.map((sop) => (
                          <label key={sop.id} className={styles.scopeCheckRow}>
                            <input
                              type="checkbox"
                              checked={scopeDraftIds.includes(sop.id)}
                              onChange={() => toggleScopeDraftSop(sop.id)}
                            />
                            {sop.title}
                          </label>
                        ))}
                      </div>
                      {editorScopeGaps.length > 0 && (
                        <ScopeGapWarning targets={editorScopeGaps} onAdd={addEditorScopeGaps} />
                      )}
                      <div className={styles.scopeEditorActions}>
                        <button
                          className={styles.createBtn}
                          onClick={() => handleSaveScope(t.id)}
                          disabled={isSavingScope}
                          type="button"
                        >
                          {isSavingScope ? "Saving…" : "Save scope"}
                        </button>
                        <button
                          className={styles.revokeConfirmNo}
                          onClick={handleCloseScopeEditor}
                          type="button"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
