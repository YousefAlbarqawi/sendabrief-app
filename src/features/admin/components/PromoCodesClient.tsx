"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2, Plus, Copy, Check } from "lucide-react";
import { createPromoCode } from "@/app/actions/create-promo-code";
import { deletePromoCode } from "@/app/actions/delete-promo-code";
import type { PromoCodeRow } from "@/app/actions/list-promo-codes";
import styles from "./PromoCodesClient.module.css";

// ── Types ──────────────────────────────────────────────────────────────────────

interface PromoCodesClientProps {
  initialCodes: PromoCodeRow[];
}

interface FormState {
  code: string;
  plan_tier: string;
  free_months: string;
  expires_at: string;
  max_uses: string;
}

const EMPTY_FORM: FormState = {
  code: "",
  plan_tier: "pro",
  free_months: "2",
  expires_at: "",
  max_uses: "",
};

const PLAN_LABELS: Record<string, string> = {
  pro: "Sendabrief Pro",
};

// ── Helpers ────────────────────────────────────────────────────────────────────

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function isExpired(expiresAt: string | null): boolean {
  return !!expiresAt && new Date(expiresAt) < new Date();
}

// ── Component ──────────────────────────────────────────────────────────────────

export function PromoCodesClient({ initialCodes }: PromoCodesClientProps): JSX.Element {
  const router = useRouter();

  const [codes, setCodes] = useState<PromoCodeRow[]>(initialCodes);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // ── Handlers ────────────────────────────────────────────────────────────────

  const handleFieldChange = useCallback(
    (field: keyof FormState, value: string) => {
      setForm((prev) => ({ ...prev, [field]: field === "code" ? value.toUpperCase() : value }));
      setCreateError(null);
    },
    []
  );

  const handleCreate = useCallback(async () => {
    setIsCreating(true);
    setCreateError(null);

    const result = await createPromoCode({
      code: form.code,
      plan_tier: form.plan_tier,
      free_months: parseInt(form.free_months, 10) || 2,
      expires_at: form.expires_at ? new Date(form.expires_at).toISOString() : null,
      max_uses: form.max_uses ? parseInt(form.max_uses, 10) : null,
    });

    if (result.success) {
      setForm(EMPTY_FORM);
      router.refresh();
      // router.refresh() re-runs the server component and passes fresh initialCodes,
      // but the client state won't update until remount. To show the new row immediately,
      // optimistically prepend a placeholder and let the refresh reconcile.
      setCodes((prev) => [
        {
          id: crypto.randomUUID(),
          code: form.code.trim().toUpperCase(),
          plan_tier: form.plan_tier,
          free_months: parseInt(form.free_months, 10) || 2,
          expires_at: form.expires_at
            ? new Date(form.expires_at).toISOString()
            : null,
          max_uses: form.max_uses ? parseInt(form.max_uses, 10) : null,
          uses_count: 0,
          created_at: new Date().toISOString(),
        },
        ...prev,
      ]);
    } else {
      setCreateError(result.error ?? "Failed to create code.");
    }

    setIsCreating(false);
  }, [form, router]);

  const handleDelete = useCallback(
    async (id: string) => {
      setDeletingId(id);
      const result = await deletePromoCode(id);
      if (result.success) {
        setCodes((prev) => prev.filter((c) => c.id !== id));
      }
      setDeletingId(null);
    },
    []
  );

  const handleCopy = useCallback((code: string, id: string) => {
    void navigator.clipboard.writeText(code);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  }, []);

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.title}>Promo Codes</h1>
        <p className={styles.subtitle}>
          Create codes that grant users free plan access for a limited period.
          Share them manually - users enter the code on their billing page.
        </p>
      </div>

      {/* ── Create form ──────────────────────────────────────────────── */}
      <section className={styles.createSection}>
        <h2 className={styles.sectionTitle}>
          <Plus size={15} aria-hidden /> New code
        </h2>

        <div className={styles.formGrid}>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="promo-code">Code</label>
            <input
              id="promo-code"
              className={styles.input}
              type="text"
              value={form.code}
              onChange={(e) => handleFieldChange("code", e.target.value)}
              placeholder="PRODUCTHUNT"
              maxLength={32}
              style={{ textTransform: "uppercase", letterSpacing: "0.05em" }}
            />
            <span className={styles.hint}>Letters, numbers, hyphens, underscores only.</span>
          </div>

          <div className={styles.field}>
            <label className={styles.label} htmlFor="promo-plan">Plan</label>
            <select
              id="promo-plan"
              className={styles.select}
              value={form.plan_tier}
              onChange={(e) => handleFieldChange("plan_tier", e.target.value)}
            >
              <option value="pro">Sendabrief Pro</option>
            </select>
          </div>

          <div className={styles.field}>
            <label className={styles.label} htmlFor="promo-months">Free months</label>
            <input
              id="promo-months"
              className={styles.input}
              type="number"
              min={1}
              max={24}
              value={form.free_months}
              onChange={(e) => handleFieldChange("free_months", e.target.value)}
            />
          </div>

          <div className={styles.field}>
            <label className={styles.label} htmlFor="promo-expires">
              Code expires on <span className={styles.optional}>(optional)</span>
            </label>
            <input
              id="promo-expires"
              className={styles.input}
              type="date"
              value={form.expires_at}
              onChange={(e) => handleFieldChange("expires_at", e.target.value)}
            />
            <span className={styles.hint}>After this date, the code can no longer be redeemed.</span>
          </div>

          <div className={styles.field}>
            <label className={styles.label} htmlFor="promo-maxuses">
              Max redemptions <span className={styles.optional}>(optional, blank = unlimited)</span>
            </label>
            <input
              id="promo-maxuses"
              className={styles.input}
              type="number"
              min={1}
              value={form.max_uses}
              onChange={(e) => handleFieldChange("max_uses", e.target.value)}
              placeholder="Unlimited"
            />
          </div>
        </div>

        {createError && <p className={styles.formError}>{createError}</p>}

        <button
          className={styles.btnCreate}
          onClick={() => void handleCreate()}
          disabled={isCreating || !form.code.trim()}
        >
          {isCreating ? "Creating…" : "Create code"}
        </button>
      </section>

      {/* ── Existing codes table ─────────────────────────────────────── */}
      <section className={styles.tableSection}>
        <h2 className={styles.sectionTitle}>All codes ({codes.length})</h2>

        {codes.length === 0 ? (
          <p className={styles.empty}>No promo codes yet. Create one above.</p>
        ) : (
          <div className={styles.tableWrapper}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th className={styles.th}>Code</th>
                  <th className={styles.th}>Plan</th>
                  <th className={styles.th}>Free months</th>
                  <th className={styles.th}>Uses</th>
                  <th className={styles.th}>Code expires</th>
                  <th className={styles.th}>Created</th>
                  <th className={styles.th} aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {codes.map((c) => {
                  const expired = isExpired(c.expires_at);
                  return (
                    <tr key={c.id} className={expired ? styles.rowExpired : styles.row}>
                      <td className={styles.td}>
                        <span className={styles.codeCell}>
                          <code className={styles.code}>{c.code}</code>
                          <button
                            className={styles.btnCopy}
                            onClick={() => handleCopy(c.code, c.id)}
                            title="Copy code"
                            aria-label={`Copy ${c.code}`}
                          >
                            {copiedId === c.id ? <Check size={13} /> : <Copy size={13} />}
                          </button>
                        </span>
                      </td>
                      <td className={styles.td}>
                        <span className={`${styles.planPill} ${styles[`pill_${c.plan_tier}`]}`}>
                          {PLAN_LABELS[c.plan_tier] ?? c.plan_tier}
                        </span>
                      </td>
                      <td className={styles.td}>{c.free_months}mo</td>
                      <td className={styles.td}>
                        {c.uses_count}
                        {c.max_uses !== null ? ` / ${c.max_uses}` : ""}
                      </td>
                      <td className={styles.td}>
                        {c.expires_at ? (
                          <span className={expired ? styles.expiredLabel : undefined}>
                            {formatDate(c.expires_at)}
                            {expired && " (expired)"}
                          </span>
                        ) : (
                          <span className={styles.muted}>Never</span>
                        )}
                      </td>
                      <td className={styles.td}>
                        <span className={styles.muted}>{formatDate(c.created_at)}</span>
                      </td>
                      <td className={styles.tdAction}>
                        <button
                          className={styles.btnDelete}
                          onClick={() => void handleDelete(c.id)}
                          disabled={deletingId === c.id}
                          title="Delete code"
                          aria-label={`Delete ${c.code}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
