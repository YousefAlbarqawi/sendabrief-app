"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { createWebhook } from "@/app/actions/create-webhook";
import { updateWebhook } from "@/app/actions/update-webhook";
import { deleteWebhook } from "@/app/actions/delete-webhook";
import { revealWebhookSecret } from "@/app/actions/reveal-webhook-secret";
import { testWebhook } from "@/app/actions/test-webhook";
import { getWebhookDeliveries, type WebhookDeliveryRecord } from "@/app/actions/get-webhook-deliveries";
import { MAX_WEBHOOKS } from "@/lib/api-constants";
import { WEBHOOK_EVENTS, WEBHOOK_EVENT_LABELS, type WebhookEvent } from "@/lib/webhook-events";
import type { WebhookRecord } from "@/app/actions/get-webhooks";
import type { PlanTier } from "@/types/supabase";
import styles from "./Webhooks.module.css";

// ── Types ──────────────────────────────────────────────────────────────────

interface WebhooksClientProps {
  plan: PlanTier;
  initialWebhooks: WebhookRecord[];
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

// ── Component ──────────────────────────────────────────────────────────────

export function WebhooksClient({ plan, initialWebhooks }: WebhooksClientProps): JSX.Element {
  const [webhooks, setWebhooks]           = useState<WebhookRecord[]>(initialWebhooks);
  const [name, setName]                   = useState("");
  const [url, setUrl]                     = useState("");
  const [selectedEvents, setSelectedEvents] = useState<Set<WebhookEvent>>(new Set<WebhookEvent>(["sop.created"]));
  const [creating, setCreating]           = useState(false);
  const [createError, setCreateError]     = useState("");

  const [revealed, setRevealed]           = useState<{ name: string; secret: string } | null>(null);
  const [copied, setCopied]               = useState(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [inlineSecrets, setInlineSecrets] = useState<Record<string, string>>({});
  const [revealingId, setRevealingId]     = useState<string | null>(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId]           = useState<string | null>(null);
  const [rowError, setRowError]               = useState<Record<string, string>>({});

  const [togglingId, setTogglingId]       = useState<string | null>(null);
  const [testingId, setTestingId]         = useState<string | null>(null);
  const [testResult, setTestResult]       = useState<Record<string, { ok: boolean; message: string }>>({});

  const [expandedId, setExpandedId]       = useState<string | null>(null);
  const [deliveries, setDeliveries]       = useState<Record<string, WebhookDeliveryRecord[]>>({});
  const [loadingDeliveries, setLoadingDeliveries] = useState(false);

  useEffect(() => {
    return () => { if (copyTimer.current) clearTimeout(copyTimer.current); };
  }, []);

  const activeCount = webhooks.length;
  const atLimit     = activeCount >= MAX_WEBHOOKS;

  // ── Create ────────────────────────────────────────────────────────────

  const toggleEvent = useCallback((event: WebhookEvent): void => {
    setSelectedEvents((prev) => {
      const next = new Set(prev);
      if (next.has(event)) next.delete(event); else next.add(event);
      return next;
    });
  }, []);

  const handleCreate = useCallback(async (): Promise<void> => {
    setCreateError("");
    const trimmedName = name.trim();
    const trimmedUrl  = url.trim();
    if (!trimmedName) { setCreateError("Enter a name for this webhook."); return; }
    if (!trimmedUrl)  { setCreateError("Enter the endpoint URL."); return; }
    if (selectedEvents.size === 0) { setCreateError("Select at least one event."); return; }
    if (creating) return;
    setCreating(true);

    const result = await createWebhook(trimmedName, trimmedUrl, Array.from(selectedEvents));
    setCreating(false);

    if (result.error) { setCreateError(result.error); return; }

    setRevealed({ name: result.name!, secret: result.secret! });
    setName("");
    setUrl("");
    setSelectedEvents(new Set<WebhookEvent>(["sop.created"]));

    const newRecord: WebhookRecord = {
      id: result.id!,
      name: result.name!,
      url: result.url!,
      events: result.events!,
      enabled: true,
      createdAt: result.createdAt!,
      lastTriggeredAt: null,
      secretSuffix: result.secret!.slice(-4),
    };
    setWebhooks((prev) => [newRecord, ...prev]);
  }, [name, url, selectedEvents, creating]);

  const handleCopySecret = useCallback(async (secret: string): Promise<void> => {
    await navigator.clipboard.writeText(secret);
    setCopied(true);
    if (copyTimer.current) clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopied(false), 2000);
  }, []);

  // ── Row actions ───────────────────────────────────────────────────────

  const handleReveal = useCallback(async (id: string): Promise<void> => {
    if (inlineSecrets[id]) {
      setInlineSecrets((prev) => { const next = { ...prev }; delete next[id]; return next; });
      return;
    }
    setRevealingId(id);
    const result = await revealWebhookSecret(id);
    setRevealingId(null);
    if (result.error) {
      setRowError((prev) => ({ ...prev, [id]: result.error! }));
      return;
    }
    setInlineSecrets((prev) => ({ ...prev, [id]: result.secret! }));
  }, [inlineSecrets]);

  const handleToggleEnabled = useCallback(async (hook: WebhookRecord): Promise<void> => {
    setTogglingId(hook.id);
    const result = await updateWebhook({ id: hook.id, enabled: !hook.enabled });
    setTogglingId(null);
    if (result.error) {
      setRowError((prev) => ({ ...prev, [hook.id]: result.error! }));
      return;
    }
    setWebhooks((prev) => prev.map((w) => w.id === hook.id ? { ...w, enabled: !w.enabled } : w));
  }, []);

  const handleDeleteConfirm = useCallback(async (): Promise<void> => {
    if (!confirmDeleteId || deletingId) return;
    setDeletingId(confirmDeleteId);
    const result = await deleteWebhook(confirmDeleteId);
    setDeletingId(null);
    if (result.error) {
      setRowError((prev) => ({ ...prev, [confirmDeleteId]: result.error! }));
      return;
    }
    setWebhooks((prev) => prev.filter((w) => w.id !== confirmDeleteId));
    setConfirmDeleteId(null);
  }, [confirmDeleteId, deletingId]);

  const handleTest = useCallback(async (id: string): Promise<void> => {
    setTestingId(id);
    setTestResult((prev) => { const next = { ...prev }; delete next[id]; return next; });
    const result = await testWebhook(id);
    setTestingId(null);
    if (result.error) {
      setTestResult((prev) => ({ ...prev, [id]: { ok: false, message: result.error! } }));
      return;
    }
    setTestResult((prev) => ({
      ...prev,
      [id]: { ok: true, message: `Delivered (HTTP ${result.statusCode})` },
    }));
  }, []);

  const handleToggleDeliveries = useCallback(async (id: string): Promise<void> => {
    if (expandedId === id) { setExpandedId(null); return; }
    setExpandedId(id);
    if (deliveries[id]) return;
    setLoadingDeliveries(true);
    const result = await getWebhookDeliveries(id);
    setLoadingDeliveries(false);
    if (result.deliveries) {
      setDeliveries((prev) => ({ ...prev, [id]: result.deliveries! }));
    }
  }, [expandedId, deliveries]);

  // ── Render ────────────────────────────────────────────────────────────

  if (plan !== "pro") {
    return (
      <div className={styles.card}>
        <div className={styles.upgradeBlock}>
          <span className={styles.upgradeLock} aria-hidden="true"><LockIcon /></span>
          <div>
            <p className={styles.upgradeTitle}>Sendabrief Pro required</p>
            <p className={styles.upgradeBody}>
              Webhooks are available on the Sendabrief Pro plan. Upgrade to send SOP events to Zapier,
              your own services, or any other tool that accepts a POST request.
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
      {/* ── Create new webhook ── */}
      <div className={styles.card}>
        <div className={styles.cardTitleRow}>
          <h3 className={styles.cardTitle}>Add webhook endpoint</h3>
          <span className={`${styles.countBadge} ${atLimit ? styles.countAtLimit : ""}`}>
            {activeCount} / {MAX_WEBHOOKS} webhooks
          </span>
        </div>
        <p className={styles.cardDesc}>
          Sendabrief will POST a signed JSON payload to this URL whenever a subscribed event happens.
        </p>

        {atLimit ? (
          <p className={styles.limitWarning}>
            You&apos;ve reached the limit of {MAX_WEBHOOKS} webhooks. Delete one to add another.
          </p>
        ) : (
          <>
            <div className={styles.formGrid}>
              <input
                className={styles.input}
                type="text"
                value={name}
                onChange={(e) => { setName(e.target.value); setCreateError(""); }}
                placeholder="e.g. Zapier catch hook"
                maxLength={80}
                aria-label="Webhook name"
                disabled={creating}
              />
              <input
                className={styles.input}
                type="url"
                value={url}
                onChange={(e) => { setUrl(e.target.value); setCreateError(""); }}
                placeholder="https://hooks.zapier.com/..."
                aria-label="Webhook URL"
                disabled={creating}
              />
            </div>

            <div className={styles.eventList}>
              {WEBHOOK_EVENTS.map((event) => (
                <label key={event} className={styles.eventCheckbox}>
                  <input
                    type="checkbox"
                    checked={selectedEvents.has(event)}
                    onChange={() => toggleEvent(event)}
                    disabled={creating}
                  />
                  <span>{WEBHOOK_EVENT_LABELS[event]}</span>
                </label>
              ))}
            </div>

            <button
              className={styles.btnPrimary}
              onClick={handleCreate}
              disabled={creating || !name.trim() || !url.trim() || selectedEvents.size === 0}
            >
              {creating ? "Adding…" : "Add webhook"}
            </button>
            {createError && <p className={styles.fieldError}>{createError}</p>}
          </>
        )}
      </div>

      {/* ── Revealed secret banner ── */}
      {revealed && (
        <div className={styles.revealBanner} role="alert" aria-live="assertive">
          <div className={styles.revealHeader}>
            <KeyIcon />
            <strong>Signing secret for &quot;{revealed.name}&quot;</strong>
          </div>
          <p className={styles.revealHint}>
            Use this to verify the <code className={styles.inlineCode}>X-Sendabrief-Signature</code> header
            on incoming requests. You can view it again anytime from this page.
          </p>
          <div className={styles.revealKeyRow}>
            <code className={styles.revealKeyCode}>{revealed.secret}</code>
            <button
              className={`${styles.copyBtn} ${copied ? styles.copyBtnCopied : ""}`}
              onClick={() => handleCopySecret(revealed.secret)}
            >
              {copied ? <><CheckIcon /> Copied</> : <><CopyIcon /> Copy</>}
            </button>
          </div>
          <button className={styles.revealDismiss} onClick={() => { setRevealed(null); setCopied(false); }}>
            Dismiss
          </button>
        </div>
      )}

      {/* ── Webhook list ── */}
      <div className={styles.card}>
        <h3 className={styles.cardTitle}>Your webhooks</h3>
        {webhooks.length === 0 ? (
          <div className={styles.emptyState}>
            <span className={styles.emptyIcon} aria-hidden="true"><KeyEmptyIcon /></span>
            <p className={styles.emptyTitle}>No webhooks yet</p>
            <p className={styles.emptyDesc}>Add your first endpoint above to start receiving events.</p>
          </div>
        ) : (
          <div className={styles.list}>
            {webhooks.map((hook) => (
              <div key={hook.id} className={styles.hookRow}>
                <div className={styles.hookHeader}>
                  <div className={styles.hookHeaderMain}>
                    <span className={`${styles.statusDot} ${hook.enabled ? styles.statusOn : styles.statusOff}`} />
                    <span className={styles.hookName}>{hook.name}</span>
                    {!hook.enabled && <span className={styles.disabledBadge}>Disabled</span>}
                  </div>
                  <div className={styles.hookActions}>
                    <button
                      className={styles.btnGhostSm}
                      onClick={() => handleTest(hook.id)}
                      disabled={testingId === hook.id || !hook.enabled}
                      title={hook.enabled ? undefined : "Enable this webhook to send a test"}
                    >
                      {testingId === hook.id ? "Sending…" : "Send test"}
                    </button>
                    <button
                      className={styles.btnGhostSm}
                      onClick={() => handleToggleEnabled(hook)}
                      disabled={togglingId === hook.id}
                    >
                      {togglingId === hook.id ? "…" : hook.enabled ? "Disable" : "Enable"}
                    </button>
                    {confirmDeleteId === hook.id ? (
                      <span className={styles.confirmRow}>
                        <span className={styles.confirmLabel}>Delete?</span>
                        <button
                          className={styles.btnDangerSm}
                          onClick={handleDeleteConfirm}
                          disabled={deletingId === hook.id}
                        >
                          {deletingId === hook.id ? "Deleting…" : "Confirm"}
                        </button>
                        <button className={styles.btnGhostSm} onClick={() => setConfirmDeleteId(null)}>
                          Cancel
                        </button>
                      </span>
                    ) : (
                      <button className={styles.btnRevoke} onClick={() => setConfirmDeleteId(hook.id)}>
                        Delete
                      </button>
                    )}
                  </div>
                </div>

                <code className={styles.hookUrl}>{hook.url}</code>

                <div className={styles.eventBadges}>
                  {hook.events.map((event) => (
                    <span key={event} className={styles.eventBadge}>{event}</span>
                  ))}
                </div>

                <div className={styles.hookMeta}>
                  <span>Created {formatDate(hook.createdAt)}</span>
                  <span>
                    {hook.lastTriggeredAt
                      ? `Last triggered ${relativeTime(hook.lastTriggeredAt)}`
                      : "Never triggered"}
                  </span>
                  <button
                    className={styles.linkBtn}
                    onClick={() => handleReveal(hook.id)}
                    disabled={revealingId === hook.id}
                  >
                    {inlineSecrets[hook.id]
                      ? "Hide secret"
                      : revealingId === hook.id
                        ? "Loading…"
                        : `Reveal secret (…${hook.secretSuffix})`}
                  </button>
                  <button className={styles.linkBtn} onClick={() => handleToggleDeliveries(hook.id)}>
                    {expandedId === hook.id ? "Hide deliveries" : "Recent deliveries"}
                  </button>
                </div>

                {inlineSecrets[hook.id] && (
                  <div className={styles.revealKeyRow}>
                    <code className={styles.revealKeyCode}>{inlineSecrets[hook.id]}</code>
                    <button className={styles.copyBtn} onClick={() => handleCopySecret(inlineSecrets[hook.id])}>
                      <CopyIcon /> Copy
                    </button>
                  </div>
                )}

                {testResult[hook.id] && (
                  <p className={testResult[hook.id].ok ? styles.testSuccess : styles.fieldError}>
                    {testResult[hook.id].message}
                  </p>
                )}
                {rowError[hook.id] && <p className={styles.fieldError}>{rowError[hook.id]}</p>}

                {expandedId === hook.id && (
                  <div className={styles.deliveriesBox}>
                    {loadingDeliveries && !deliveries[hook.id] ? (
                      <p className={styles.cardDesc}>Loading…</p>
                    ) : (deliveries[hook.id] ?? []).length === 0 ? (
                      <p className={styles.cardDesc}>No deliveries yet.</p>
                    ) : (
                      (deliveries[hook.id] ?? []).map((d) => (
                        <div key={d.id} className={styles.deliveryRow}>
                          <span className={d.success ? styles.deliverySuccess : styles.deliveryFail}>
                            {d.success ? "✓" : "✗"}
                          </span>
                          <code className={styles.deliveryEvent}>{d.event}</code>
                          <span className={styles.deliveryMeta}>
                            {d.statusCode ? `HTTP ${d.statusCode}` : d.error ?? "No response"}
                          </span>
                          <span className={styles.deliveryTime}>{relativeTime(d.createdAt)}</span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Zapier ── */}
      <div className={styles.card}>
        <h3 className={styles.cardTitle}>Connect to Zapier</h3>
        <p className={styles.cardDesc}>
          Sendabrief&apos;s official Zapier integration wraps these same events (New/Updated/Deleted SOP,
          SOP Viewed, SOP Acknowledged) as native Zap triggers, plus Create SOP, Update SOP, and Find SOP
          actions, with no webhook URL required, just your API key.
        </p>
        <p className={styles.cardDesc}>
          In the meantime, you can wire this up today with Zapier&apos;s built-in{" "}
          <strong>Webhooks by Zapier</strong> app: create a Zap with a &quot;Catch Hook&quot; trigger, paste
          the URL it gives you into an endpoint above, and subscribe it to whichever events you need.
        </p>
        <details className={styles.details}>
          <summary className={styles.detailsSummary}>Manage webhooks via the API instead of this page</summary>
          <p className={styles.cardDesc} style={{ marginTop: "0.625rem" }}>
            Every action on this page is also available over the REST API with your{" "}
            <code className={styles.inlineCode}>Authorization: Bearer</code> key. This is what the Zapier
            integration&apos;s trigger subscribe/unsubscribe steps call under the hood.
          </p>
          <pre className={styles.codeBlock}>{WEBHOOK_API_EXAMPLE}</pre>
        </details>
      </div>

      {/* ── Docs ── */}
      <div className={styles.card}>
        <h3 className={styles.cardTitle}>Verifying webhook signatures</h3>
        <p className={styles.cardDesc}>
          Every request includes an <code className={styles.inlineCode}>X-Sendabrief-Signature</code> header:{" "}
          <code className={styles.inlineCode}>sha256=&lt;hex hmac&gt;</code>, computed over the raw request body
          using your signing secret. Recompute it and compare to verify the request came from Sendabrief.
        </p>
        <details className={styles.details}>
          <summary className={styles.detailsSummary}>Node.js verification example</summary>
          <pre className={styles.codeBlock}>{VERIFY_EXAMPLE}</pre>
        </details>
      </div>
    </div>
  );
}

// ── Static content ─────────────────────────────────────────────────────────

const WEBHOOK_API_EXAMPLE = `# List webhooks
curl https://sendabrief.com/api/v1/webhooks \\
  -H "Authorization: Bearer sb_your_key_here"

# Register one (Zapier's REST Hook subscribe step does this automatically)
curl -X POST https://sendabrief.com/api/v1/webhooks \\
  -H "Authorization: Bearer sb_your_key_here" \\
  -H "Content-Type: application/json" \\
  -d '{"name":"My integration","url":"https://example.com/hook","events":["sop.acknowledged"]}'

# Unsubscribe
curl -X DELETE https://sendabrief.com/api/v1/webhooks/<id> \\
  -H "Authorization: Bearer sb_your_key_here"`;

const VERIFY_EXAMPLE = `const crypto = require("crypto");

function isValidSignature(rawBody, signatureHeader, secret) {
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  return signatureHeader === \`sha256=\${expected}\`;
}`;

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
