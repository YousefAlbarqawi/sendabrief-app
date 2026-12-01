"use client";

import { useState, useMemo } from "react";
import { SopContentPreview } from "@/features/sop-detail/components/SopContentPreview";
import { localeNativeLabel } from "@/lib/sop-translation-locales";
import { PopupCta } from "@/components/marketing/PopupCta";
import type { SharedSopRow } from "@/app/actions/get-sop-by-share-token";
import type { SopDraft } from "@/features/sop-generator/types";
import styles from "./share.module.css";

function sopToDraft(sop: SharedSopRow): SopDraft {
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

function translationToDraft(translation: SharedSopRow["translations"][number]): SopDraft {
  return {
    title: translation.title,
    trigger: translation.trigger,
    steps: translation.steps,
    roles: translation.roles,
    notes: translation.notes,
    definitions: translation.definitions,
    inputType: "manual",
    rawContent: "",
    unattachedMedia: [],
  };
}

interface SharePageContentProps {
  sop: SharedSopRow;
}

export function SharePageContent({ sop }: SharePageContentProps): JSX.Element {
  const [locale, setLocale] = useState<string>("");

  const draft = useMemo(() => {
    const translation = locale ? sop.translations.find((t) => t.locale === locale) : undefined;
    return translation ? translationToDraft(translation) : sopToDraft(sop);
  }, [sop, locale]);

  return (
    <>
      {sop.translations.length > 0 && (
        <div className={styles.languageSwitcher}>
          <label htmlFor="share-language-select" className={styles.languageSwitcherLabel}>
            Language
          </label>
          <select
            id="share-language-select"
            className={styles.languageSelect}
            value={locale}
            onChange={(e) => setLocale(e.target.value)}
          >
            <option value="">English (original)</option>
            {sop.translations.map((t) => (
              <option key={t.locale} value={t.locale}>
                {localeNativeLabel(t.locale)}
              </option>
            ))}
          </select>
        </div>
      )}
      <SopContentPreview draft={draft} linkSurface="share" />
      <PopupCta
        storageKey="sendabrief:popup-share"
        variant="share_exit"
        scrollTargetId="share-footer-callout"
        headline="Want a SOP like this for your own process?"
        subhead="This was generated in minutes, not hours. Record your screen, describe a process, upload a document, or paste a transcript, and Sendabrief writes the steps for you. Free, no credit card."
        ctaLabel="Create My Free SOP"
        ctaHref="/try"
        declineLabel="No thanks"
      />
    </>
  );
}

export default SharePageContent;
