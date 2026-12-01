"use client";

import { useState, useEffect, useCallback } from "react";
import { getSopTranslations } from "@/app/actions/get-sop-translations";
import { translateSop } from "@/app/actions/translate-sop";
import { UpgradePrompt } from "@/components/UpgradePrompt";
import { SopTranslationReview } from "@/features/sop-translation/components/SopTranslationReview";
import { SUPPORTED_LOCALES, localeLabel } from "@/lib/sop-translation-locales";
import { getPlanLimits } from "@/lib/plan-gates";
import type { SopTranslationRow } from "@/app/actions/get-sop-translations";
import type { SopDraft } from "@/features/sop-generator/types";
import type { PlanTier } from "@/types/supabase";
import styles from "./SopTranslationsPanel.module.css";

interface SopTranslationsPanelProps {
  sopId: string;
  plan: PlanTier;
  canApprove: boolean;
  canEdit: boolean;
  currentDraft: SopDraft;
  /** Lets the parent show this translation's content in the Steps tab as a
   *  client-side-only preview (not persisted, resets on refresh). */
  onPreviewAsOriginal?: (translation: SopTranslationRow) => void;
}

function statusBadgeClass(status: SopTranslationRow["status"]): string {
  if (status === "published") return styles.badgePublished;
  if (status === "stale") return styles.badgeStale;
  return styles.badgePendingReview;
}

function statusLabel(status: SopTranslationRow["status"]): string {
  if (status === "published") return "Published";
  if (status === "stale") return "Needs re-review";
  return "Pending review";
}

export function SopTranslationsPanel({
  sopId,
  plan,
  canApprove,
  canEdit,
  currentDraft,
  onPreviewAsOriginal,
}: SopTranslationsPanelProps): JSX.Element {
  const canUse = getPlanLimits(plan).translations;

  const [translations, setTranslations] = useState<SopTranslationRow[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedLocale, setSelectedLocale] = useState(SUPPORTED_LOCALES[0].code);
  const [translating, setTranslating] = useState(false);
  const [translateError, setTranslateError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const loadTranslations = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const result = await getSopTranslations(sopId);
    setLoading(false);
    if (result.error) {
      setLoadError(result.error);
      return;
    }
    setTranslations(result.translations ?? []);
  }, [sopId]);

  useEffect(() => {
    if (!canUse) return;
    void loadTranslations();
  }, [canUse, loadTranslations]);

  const handleTranslate = useCallback(async () => {
    setTranslating(true);
    setTranslateError(null);
    const result = await translateSop(sopId, selectedLocale);
    setTranslating(false);
    if (result.error) {
      setTranslateError(result.error);
      return;
    }
    if (result.translationId) {
      setExpandedId(result.translationId);
      void loadTranslations();
    }
  }, [sopId, selectedLocale, loadTranslations]);

  const handleToggleRow = useCallback((id: string) => {
    setExpandedId((prev) => (prev === id ? null : id));
  }, []);

  if (!canUse) {
    return (
      <div className={styles.upgradeWrap}>
        <UpgradePrompt feature="translations" requiredPlan="pro" />
      </div>
    );
  }

  return (
    <div className={styles.panel}>
      {canEdit && (
        <div className={styles.createRow}>
          <select
            className={styles.select}
            value={selectedLocale}
            onChange={(e) => setSelectedLocale(e.target.value)}
            aria-label="Language to translate into"
          >
            {SUPPORTED_LOCALES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
          <button type="button" className={styles.translateBtn} onClick={handleTranslate} disabled={translating}>
            {translating ? "Translating…" : "Translate"}
          </button>
        </div>
      )}

      {translateError && <p className={styles.errorBanner}>{translateError}</p>}

      {loading ? (
        <p className={styles.loadingState}>Loading translations…</p>
      ) : loadError ? (
        <p className={styles.errorBanner}>{loadError}</p>
      ) : !translations || translations.length === 0 ? (
        <p className={styles.emptyState}>
          No translations yet. Pick a language above and click Translate to generate an AI first draft. It will need review before it&apos;s visible to readers.
        </p>
      ) : (
        <div className={styles.list}>
          {translations.map((t) => (
            <div key={t.id} className={styles.row}>
              <button type="button" className={styles.rowHeader} onClick={() => handleToggleRow(t.id)} aria-expanded={expandedId === t.id}>
                <span className={styles.rowLeft}>
                  <span className={styles.localeLabel}>{localeLabel(t.locale)}</span>
                  <span className={`${styles.badge} ${statusBadgeClass(t.status)}`}>{statusLabel(t.status)}</span>
                </span>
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
                  className={`${styles.chevron} ${expandedId === t.id ? styles.chevronOpen : ""}`}
                >
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>
              {expandedId === t.id && (
                <SopTranslationReview
                  translation={t}
                  currentDraft={currentDraft}
                  canApprove={canApprove}
                  onApproved={() => void loadTranslations()}
                  onDeleted={() => {
                    setExpandedId(null);
                    void loadTranslations();
                  }}
                  onPreviewAsOriginal={onPreviewAsOriginal}
                />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default SopTranslationsPanel;
