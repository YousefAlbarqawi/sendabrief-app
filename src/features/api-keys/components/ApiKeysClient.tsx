"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { createApiKey } from "@/app/actions/create-api-key";
import { MAX_ACTIVE_API_KEYS } from "@/lib/api-constants";
import { revokeApiKey } from "@/app/actions/revoke-api-key";
import type { ApiKeyRecord } from "@/app/actions/get-api-keys";
import type { PlanTier } from "@/types/supabase";
import styles from "./ApiKeys.module.css";

// ── Types ──────────────────────────────────────────────────────────────────

interface ApiKeysClientProps {
  plan: PlanTier;
  initialKeys: ApiKeyRecord[];
}

// ── Helpers ────────────────────────────────────────────────────────────────

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function relativeTime(iso: string): string {
  const diff  = Date.now() - new Date(iso).getTime();
  const mins  = Math.floor(diff / 60_000);
  const hours = Math.floor(diff / 3_600_000);
  const days  = Math.floor(diff / 86_400_000);
  if (mins  < 1)  return "just now";
  if (mins  < 60) return `${mins}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days  < 30) return `${days}d ago`;
  return formatDate(iso);
}

const BASE_URL = "https://sendabrief.com/api/v1";

// ── Component ──────────────────────────────────────────────────────────────

export function ApiKeysClient({ plan, initialKeys }: ApiKeysClientProps): JSX.Element {
  const [keys, setKeys]                       = useState<ApiKeyRecord[]>(initialKeys);
  const [newKeyName, setNewKeyName]           = useState("");
  const [creating, setCreating]               = useState(false);
  const [createError, setCreateError]         = useState("");
  const [revealedKey, setRevealedKey]         = useState<string | null>(null);
  const [copied, setCopied]                   = useState(false);
  const [confirmRevokeId, setConfirmRevokeId] = useState<string | null>(null);
  const [revoking, setRevoking]               = useState<string | null>(null);
  const [revokeError, setRevokeError]         = useState("");
  const [urlCopied, setUrlCopied]             = useState<string | null>(null);

  const copyTimer    = useRef<ReturnType<typeof setTimeout> | null>(null);
  const urlCopyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (copyTimer.current)    clearTimeout(copyTimer.current);
      if (urlCopyTimer.current) clearTimeout(urlCopyTimer.current);
    };
  }, []);

  // Escape key cancels active revoke confirmation
  useEffect(() => {
    if (!confirmRevokeId) return;
    const handler = (e: KeyboardEvent): void => {
      if (e.key === "Escape") { setConfirmRevokeId(null); setRevokeError(""); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [confirmRevokeId]);

  // ── Derived ───────────────────────────────────────────────────────────

  const activeKeys    = keys.filter((k) => !k.revokedAt);
  const revokedKeys   = keys.filter((k) => k.revokedAt);
  const atLimit       = activeKeys.length >= MAX_ACTIVE_API_KEYS;
  const nameCharCount = newKeyName.length;

  // ── Create key ────────────────────────────────────────────────────────

  const handleCreate = useCallback(async (): Promise<void> => {
    setCreateError("");
    const name = newKeyName.trim();
    if (!name)    { setCreateError("Enter a name for this key."); return; }
    if (creating) return;
    setCreating(true);

    const result = await createApiKey(name);
    setCreating(false);

    if (result.error) { setCreateError(result.error); return; }

    setRevealedKey(result.rawKey!);
    setNewKeyName("");

    const newRecord: ApiKeyRecord = {
      id:         result.id!,
      name:       result.name!,
      keyPrefix:  result.keyPrefix!,
      createdAt:  result.createdAt!,
      lastUsedAt: null,
      revokedAt:  null,
    };
    setKeys((prev) => [newRecord, ...prev]);
  }, [newKeyName, creating]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent): void => { if (e.key === "Enter") handleCreate(); },
    [handleCreate]
  );

  // ── Copy raw key ─────────────────────────────────────────────────────

  const handleCopy = useCallback(async (): Promise<void> => {
    if (!revealedKey) return;
    await navigator.clipboard.writeText(revealedKey);
    setCopied(true);
    if (copyTimer.current) clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopied(false), 2000);
  }, [revealedKey]);

  // Select all text when clicking the raw key code element
  const handleKeyCodeClick = useCallback((e: React.MouseEvent<HTMLElement>): void => {
    const range = document.createRange();
    range.selectNodeContents(e.currentTarget);
    const sel = window.getSelection();
    if (sel) { sel.removeAllRanges(); sel.addRange(range); }
  }, []);

  // ── Copy endpoint URL ─────────────────────────────────────────────────

  const handleCopyUrl = useCallback(async (path: string): Promise<void> => {
    await navigator.clipboard.writeText(`${BASE_URL}${path}`);
    setUrlCopied(path);
    if (urlCopyTimer.current) clearTimeout(urlCopyTimer.current);
    urlCopyTimer.current = setTimeout(() => setUrlCopied(null), 2000);
  }, []);

  // ── Revoke key ────────────────────────────────────────────────────────

  const handleRevokeConfirm = useCallback(async (): Promise<void> => {
    if (!confirmRevokeId || revoking) return;
    setRevokeError("");
    setRevoking(confirmRevokeId);

    const result = await revokeApiKey(confirmRevokeId);
    setRevoking(null);

    if (result.error) { setRevokeError(result.error); return; }

    const now = new Date().toISOString();
    setKeys((prev) =>
      prev.map((k) => k.id === confirmRevokeId ? { ...k, revokedAt: now } : k)
    );
    setConfirmRevokeId(null);
  }, [confirmRevokeId, revoking]);

  // ── Render ────────────────────────────────────────────────────────────

  if (plan !== "pro") {
    return (
      <div className={styles.card}>
        <div className={styles.upgradeBlock}>
          <span className={styles.upgradeLock} aria-hidden="true"><LockIcon /></span>
          <div>
            <p className={styles.upgradeTitle}>Sendabrief Pro required</p>
            <p className={styles.upgradeBody}>
              REST API access is available on the Sendabrief Pro plan. Upgrade to generate API keys
              and integrate Sendabrief with your own tools and workflows.
            </p>
          </div>
          <a href="/dashboard/settings/billing" className={styles.upgradeBtn}>
            Upgrade to Pro
          </a>
        </div>
      </div>
    );
  }

  return (
    <div>
      {/* ── Create new key ── */}
      <div className={styles.card}>
        <div className={styles.cardTitleRow}>
          <h3 className={styles.cardTitle}>Create new API key</h3>
          <span className={`${styles.keyCountBadge} ${atLimit ? styles.keyCountAtLimit : ""}`}>
            {activeKeys.length} / {MAX_ACTIVE_API_KEYS} active keys
          </span>
        </div>
        <p className={styles.cardDesc}>
          Give the key a descriptive name so you can identify it later (e.g. &quot;Zapier integration&quot;).
        </p>

        {atLimit ? (
          <p className={styles.limitWarning}>
            You&apos;ve reached the limit of {MAX_ACTIVE_API_KEYS} active keys. Revoke an existing key to create a new one.
          </p>
        ) : (
          <>
            <div className={styles.createRow}>
              <div className={styles.inputWrapper}>
                <input
                  className={styles.input}
                  type="text"
                  value={newKeyName}
                  onChange={(e) => { setNewKeyName(e.target.value); setCreateError(""); }}
                  onKeyDown={handleKeyDown}
                  placeholder="e.g. Zapier integration"
                  maxLength={80}
                  aria-label="API key name"
                  disabled={creating}
                />
                <span className={`${styles.charCounter} ${nameCharCount >= 60 ? styles.charCounterWarn : ""}`}>
                  {nameCharCount}/80
                </span>
              </div>
              <button
                className={styles.btnPrimary}
                onClick={handleCreate}
                disabled={creating || !newKeyName.trim()}
              >
                {creating ? "Creating…" : "Create key"}
              </button>
            </div>
            {createError && <p className={styles.fieldError}>{createError}</p>}
          </>
        )}
      </div>

      {/* ── Revealed key banner ── */}
      {revealedKey && (
        <div className={styles.revealBanner} role="alert" aria-live="assertive">
          <div className={styles.revealHeader}>
            <KeyIcon />
            <strong>Copy your API key - it won&apos;t be shown again</strong>
          </div>
          <p className={styles.revealHint}>
            Store this key somewhere safe. Once you dismiss this message, you cannot retrieve it.
          </p>
          <div className={styles.revealKeyRow}>
            <code
              className={styles.revealKeyCode}
              onClick={handleKeyCodeClick}
              title="Click to select all"
            >
              {revealedKey}
            </code>
            <button
              className={`${styles.copyBtn} ${copied ? styles.copyBtnCopied : ""}`}
              onClick={handleCopy}
              aria-label="Copy API key"
            >
              {copied ? <><CheckIcon /> Copied</> : <><CopyIcon /> Copy</>}
            </button>
          </div>
          <button
            className={styles.revealDismiss}
            onClick={() => { setRevealedKey(null); setCopied(false); }}
          >
            I&apos;ve saved my key - dismiss
          </button>
        </div>
      )}

      {/* ── Active keys table ── */}
      <div className={styles.card}>
        <h3 className={styles.cardTitle}>Active keys</h3>
        {activeKeys.length === 0 ? (
          <div className={styles.emptyState}>
            <span className={styles.emptyIcon} aria-hidden="true"><KeyEmptyIcon /></span>
            <p className={styles.emptyTitle}>No active keys yet</p>
            <p className={styles.emptyDesc}>Create your first key above to start using the API.</p>
          </div>
        ) : (
          <div className={styles.tableWrapper}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th className={styles.th}>Name</th>
                  <th className={styles.th}>Prefix</th>
                  <th className={styles.th}>Created</th>
                  <th className={styles.th}>Last used</th>
                  <th className={styles.th} />
                </tr>
              </thead>
              <tbody>
                {activeKeys.map((key) => (
                  <tr key={key.id} className={styles.tr}>
                    <td className={`${styles.td} ${styles.tdName}`}>
                      <span className={styles.keyName}>{key.name}</span>
                    </td>
                    <td className={`${styles.td} ${styles.tdPrefix}`}>
                      <code className={styles.keyPrefix}>{key.keyPrefix}…</code>
                    </td>
                    <td className={`${styles.td} ${styles.tdCreated}`}>
                      <span title={key.createdAt}>{formatDate(key.createdAt)}</span>
                    </td>
                    <td className={`${styles.td} ${styles.tdLastUsed}`}>
                      {key.lastUsedAt ? (
                        <span title={key.lastUsedAt}>{relativeTime(key.lastUsedAt)}</span>
                      ) : (
                        <span className={styles.neverUsedBadge} title="This key has never made a request">
                          <ClockIcon /> Never used
                        </span>
                      )}
                    </td>
                    <td className={`${styles.td} ${styles.tdActions}`}>
                      {confirmRevokeId === key.id ? (
                        <span className={styles.confirmRow}>
                          <span className={styles.confirmLabel}>Revoke?</span>
                          <button
                            className={styles.btnDangerSm}
                            onClick={handleRevokeConfirm}
                            disabled={revoking === key.id}
                          >
                            {revoking === key.id ? "Revoking…" : "Confirm"}
                          </button>
                          <button
                            className={styles.btnGhostSm}
                            onClick={() => { setConfirmRevokeId(null); setRevokeError(""); }}
                          >
                            Cancel
                          </button>
                        </span>
                      ) : (
                        <button
                          className={styles.btnRevoke}
                          onClick={() => setConfirmRevokeId(key.id)}
                          aria-label={`Revoke key ${key.name}`}
                        >
                          Revoke
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {revokeError && <p className={styles.fieldError}>{revokeError}</p>}
      </div>

      {/* ── Revoked keys ── */}
      {revokedKeys.length > 0 && (
        <div className={styles.card}>
          <h3 className={`${styles.cardTitle} ${styles.cardTitleMuted}`}>
            Revoked keys ({revokedKeys.length})
          </h3>
          <div className={styles.tableWrapper}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th className={styles.th}>Name</th>
                  <th className={styles.th}>Prefix</th>
                  <th className={styles.th}>Revoked</th>
                </tr>
              </thead>
              <tbody>
                {revokedKeys.map((key) => (
                  <tr key={key.id} className={`${styles.tr} ${styles.trRevoked}`}>
                    <td className={styles.td}>
                      <span className={styles.keyNameRevoked}>{key.name}</span>
                    </td>
                    <td className={styles.td}>
                      <code className={styles.keyPrefixRevoked}>{key.keyPrefix}…</code>
                    </td>
                    <td className={styles.td}>
                      <span title={key.revokedAt!}>{formatDate(key.revokedAt!)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── API reference ── */}
      <div className={styles.card}>
        <h3 className={styles.cardTitle}>API reference</h3>
        <p className={styles.cardDesc}>
          Base URL: <code className={styles.inlineCode}>{BASE_URL}</code>
        </p>
        <p className={styles.cardDesc}>
          Authenticate every request with an{" "}
          <code className={styles.inlineCode}>Authorization: Bearer &lt;key&gt;</code> header.
        </p>

        <div className={styles.endpointList}>
          <EndpointRow method="GET"    path="/sops"         desc="List SOPs (supports ?page=&amp;limit=)"             onCopy={handleCopyUrl} copiedPath={urlCopied} />
          <EndpointRow method="POST"   path="/sops"         desc="Create a SOP from structured JSON"                  onCopy={handleCopyUrl} copiedPath={urlCopied} />
          <EndpointRow method="GET"    path="/sops/:id"     desc="Get a single SOP by ID"                             onCopy={handleCopyUrl} copiedPath={urlCopied} />
          <EndpointRow method="PATCH"  path="/sops/:id"     desc="Partially update title, steps, roles, description"  onCopy={handleCopyUrl} copiedPath={urlCopied} />
          <EndpointRow method="DELETE" path="/sops/:id"     desc="Delete a SOP"                                       onCopy={handleCopyUrl} copiedPath={urlCopied} />
          <EndpointRow method="GET"    path="/webhooks"     desc="List registered webhooks"                          onCopy={handleCopyUrl} copiedPath={urlCopied} />
          <EndpointRow method="POST"   path="/webhooks"     desc="Register a webhook endpoint"                       onCopy={handleCopyUrl} copiedPath={urlCopied} />
          <EndpointRow method="PATCH"  path="/webhooks/:id" desc="Update a webhook's URL, events, or enabled state"  onCopy={handleCopyUrl} copiedPath={urlCopied} />
          <EndpointRow method="DELETE" path="/webhooks/:id" desc="Unsubscribe and delete a webhook"                  onCopy={handleCopyUrl} copiedPath={urlCopied} />
        </div>

        <details className={styles.details}>
          <summary className={styles.detailsSummary}>POST /sops - body schema</summary>
          <pre className={styles.codeBlock}>{POST_BODY_EXAMPLE}</pre>
        </details>

        <details className={styles.details}>
          <summary className={styles.detailsSummary}>Quick start - curl examples</summary>
          <pre className={styles.codeBlock}>{CURL_EXAMPLES}</pre>
        </details>

        <p className={styles.rateLimitNote}>
          Rate limit: <strong>100 requests / minute</strong> per key.
          Excess requests receive a{" "}
          <code className={styles.inlineCode}>429 Too Many Requests</code> response with{" "}
          <code className={styles.inlineCode}>X-RateLimit-Remaining</code> and{" "}
          <code className={styles.inlineCode}>X-RateLimit-Reset</code> headers.
        </p>
      </div>
    </div>
  );
}

// ── EndpointRow ────────────────────────────────────────────────────────────

type HttpMethod = "GET" | "POST" | "PATCH" | "DELETE";

interface EndpointRowProps {
  method:     HttpMethod;
  path:       string;
  desc:       string;
  onCopy:     (path: string) => void;
  copiedPath: string | null;
}

const METHOD_STYLE: Record<HttpMethod, string> = {
  GET:    styles.methodGet,
  POST:   styles.methodPost,
  PATCH:  styles.methodPatch,
  DELETE: styles.methodDelete,
};

function EndpointRow({ method, path, desc, onCopy, copiedPath }: EndpointRowProps): JSX.Element {
  const isCopied = copiedPath === path;
  return (
    <div className={styles.endpointRow}>
      <span className={`${styles.methodBadge} ${METHOD_STYLE[method]}`}>{method}</span>
      <code className={styles.endpointPath}>{path}</code>
      <span className={styles.endpointDesc}>{desc}</span>
      <button
        className={`${styles.endpointCopyBtn} ${isCopied ? styles.endpointCopyBtnCopied : ""}`}
        onClick={() => onCopy(path)}
        aria-label={`Copy URL for ${method} ${path}`}
        title="Copy full URL"
      >
        {isCopied ? <CheckIcon /> : <CopyIcon />}
      </button>
    </div>
  );
}

// ── Static content ─────────────────────────────────────────────────────────

const POST_BODY_EXAMPLE = `{
  "title": "Onboard a new client",
  "trigger": "When a contract is signed",
  "steps": [
    { "text": "Send welcome email" },
    { "text": "Schedule kickoff call" }
  ],
  "roles": ["Account Manager"],
  "description": "Optional free-text description",
  "input_type": "transcript"
}`;

const CURL_EXAMPLES = `# List SOPs
curl https://sendabrief.com/api/v1/sops \\
  -H "Authorization: Bearer sb_your_key_here"

# Get a single SOP
curl https://sendabrief.com/api/v1/sops/<id> \\
  -H "Authorization: Bearer sb_your_key_here"

# Create a SOP
curl -X POST https://sendabrief.com/api/v1/sops \\
  -H "Authorization: Bearer sb_your_key_here" \\
  -H "Content-Type: application/json" \\
  -d '{"title":"My SOP","steps":[{"text":"Step one"}]}'

# Partial update
curl -X PATCH https://sendabrief.com/api/v1/sops/<id> \\
  -H "Authorization: Bearer sb_your_key_here" \\
  -H "Content-Type: application/json" \\
  -d '{"title":"Updated title"}'

# Delete a SOP
curl -X DELETE https://sendabrief.com/api/v1/sops/<id> \\
  -H "Authorization: Bearer sb_your_key_here"

# Register a webhook
curl -X POST https://sendabrief.com/api/v1/webhooks \\
  -H "Authorization: Bearer sb_your_key_here" \\
  -H "Content-Type: application/json" \\
  -d '{"url":"https://your-endpoint.example.com/hooks","events":["sop.created"]}'`;

// ── Icons ──────────────────────────────────────────────────────────────────

function LockIcon(): JSX.Element {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
      <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
    </svg>
  );
}

function KeyIcon(): JSX.Element {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0 3 3L22 7l-3-3m-3.5 3.5L19 4"/>
    </svg>
  );
}

function KeyEmptyIcon(): JSX.Element {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0 3 3L22 7l-3-3m-3.5 3.5L19 4"/>
    </svg>
  );
}

function CopyIcon(): JSX.Element {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
    </svg>
  );
}

function CheckIcon(): JSX.Element {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <polyline points="20 6 9 17 4 12"/>
    </svg>
  );
}

function ClockIcon(): JSX.Element {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="10"/>
      <polyline points="12 6 12 12 16 14"/>
    </svg>
  );
}
