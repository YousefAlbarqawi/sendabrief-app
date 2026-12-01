"use client";

import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import Image from "next/image";
import {
  ChevronDown,
  ChevronUp,
  GitBranch,
  Flag,
  Clock,
  Paperclip,
  AlertTriangle,
  CornerDownRight,
  X,
} from "lucide-react";
import type { ClientWorkspaceData } from "@/app/actions/get-workspace-by-client-token";
import type { SopStep } from "@/types/supabase";
import {
  stepType,
  stepDisplayTitle,
  isDanglingTarget,
} from "@/features/sop-generator/lib/step-flow";
import { highlightDefinitions } from "@/features/sop-generator/lib/highlight-definitions";
import { boldRolesInHtml } from "@/features/sop-generator/lib/bold-roles-in-html";
import { sanitizeStepHtml } from "@/features/sop-generator/lib/sanitize-html";
import { localeNativeLabel } from "@/lib/sop-translation-locales";
import { trackSopLinkFollowed } from "@/lib/analytics";
import { renderableStepRichText } from "@/lib/redundant-rich-text";
import { useStepJump } from "@/features/sop-generator/hooks/useStepJump";
import styles from "./client-portal.module.css";

// ── Types ─────────────────────────────────────────────────────────────────────

interface ClientPortalClientProps {
  data: ClientWorkspaceData;
}

type Sop = ClientWorkspaceData["sops"][number];

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function stepKey(step: SopStep, index: number): string {
  return step.id ?? `idx-${index}`;
}

// ── SopDetailPanel ────────────────────────────────────────────────────────────

interface SopDetailPanelProps {
  sop: Sop;
  onClose: () => void;
}

function SopDetailPanel({ sop, onClose }: SopDetailPanelProps): JSX.Element {
  const panelRef = useRef<HTMLDivElement>(null);
  const [locale, setLocale] = useState<string>("");

  // Overlays a published translation's translatable fields onto the
  // original SOP — media (screenshots, unattached images) always come from
  // `sop` regardless of selected locale, since images have no text to translate.
  const content = useMemo(() => {
    const translation = locale ? sop.translations.find((t) => t.locale === locale) : undefined;
    if (!translation) return sop;
    return {
      ...sop,
      title: translation.title,
      trigger: translation.trigger,
      steps: translation.steps,
      roles: translation.roles,
      notes: translation.notes,
      definitions: translation.definitions,
    };
  }, [sop, locale]);

  const stepCount = content.steps.length;
  const [collapsed, setCollapsed] = useState<Set<number>>(
    () => new Set(content.steps.map((_, i) => i).filter((i) => i !== 0))
  );
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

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

  // ── Following a branch to its target step ────────────────────────────────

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

  // ── Focus trap + Escape key ──────────────────────────────────────────────
  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;

    // Move focus into the panel on open
    const firstFocusable = panelRef.current?.querySelector<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    firstFocusable?.focus();

    function handleKeyDown(e: KeyboardEvent): void {
      if (e.key === "Escape") {
        // Close the lightbox first if one is open - otherwise it closes the whole panel.
        setLightboxImage((current) => {
          if (current !== null) return current;
          onClose();
          return current;
        });
        return;
      }

      // Trap focus within the panel
      if (e.key !== "Tab" || !panelRef.current) return;
      const focusable = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => !el.hasAttribute("disabled"));

      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      previouslyFocused?.focus();
    };
  }, [onClose]);

  // Escape closes the lightbox rather than the panel when one is open - see handleKeyDown above.
  useEffect(() => {
    if (lightboxImage === null) return;
    function handleLightboxEscape(e: KeyboardEvent): void {
      if (e.key === "Escape") setLightboxImage(null);
    }
    document.addEventListener("keydown", handleLightboxEscape, { capture: true });
    return () => document.removeEventListener("keydown", handleLightboxEscape, { capture: true });
  }, [lightboxImage]);

  const handleBackdropClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (e.target === e.currentTarget) onClose();
    },
    [onClose]
  );

  return (
    <div
      className={styles.detailBackdrop}
      onClick={handleBackdropClick}
      role="dialog"
      aria-modal="true"
      aria-labelledby="sop-detail-title"
    >
      <div className={styles.detail} ref={panelRef}>
        {/* Header */}
        <div className={styles.detailHeader}>
          <h2 id="sop-detail-title" className={styles.detailTitle}>{content.title}</h2>
          <button
            className={styles.detailCloseBtn}
            onClick={onClose}
            aria-label="Close SOP detail"
            type="button"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <path d="M1 1l12 12M13 1L1 13" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round"/>
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className={styles.detailBody}>
          {/* Language switcher */}
          {sop.translations.length > 0 && (
            <div className={styles.languageSwitcher}>
              <label htmlFor={`client-language-select-${sop.id}`} className={styles.languageSwitcherLabel}>
                Language
              </label>
              <select
                id={`client-language-select-${sop.id}`}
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

          {/* Description */}
          {content.notes && (
            <p className={styles.detailDescription}>
              {highlightDefinitions(content.notes, content.definitions, styles.glossaryTerm)}
            </p>
          )}

          {/* Meta */}
          <p className={styles.detailMeta}>
            {stepCount} step{stepCount !== 1 ? "s" : ""} · Updated {formatDate(sop.updated_at)}
          </p>

          {/* Trigger */}
          {content.trigger && (
            <div className={styles.detailSection}>
              <span className={styles.detailSectionLabel}>Trigger</span>
              <p className={styles.detailSectionText}>{content.trigger}</p>
            </div>
          )}

          {/* Steps */}
          <div className={styles.detailSection}>
            <div className={styles.sectionLabelRow}>
              <span className={styles.detailSectionLabel}>Steps ({stepCount})</span>
              {stepCount > 0 && (
                <button type="button" className={styles.collapseAllBtn} onClick={toggleCollapseAll}>
                  {allCollapsed ? <ChevronDown size={13} aria-hidden="true" /> : <ChevronUp size={13} aria-hidden="true" />}
                  {allCollapsed ? "Expand all" : "Collapse all"}
                </button>
              )}
            </div>

            {stepCount === 0 ? (
              <p className={styles.detailSectionText}>No steps yet.</p>
            ) : (
              <ol className={styles.stepsList}>
                {content.steps.map((step, i) => {
                  const type = stepType(step);
                  const key = stepKey(step, i);
                  const isLast = i === content.steps.length - 1;
                  // null for SOPs saved before redundant bodies were stripped
                  // on write - those steps read as title-only.
                  const richText = renderableStepRichText(step);
                  // The header already prints the step title, so a step with
                  // nothing but a title has no body worth opening.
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
                                className={styles.stepTextBlock}
                                dangerouslySetInnerHTML={{
                                  __html: boldRolesInHtml(sanitizeStepHtml(richText), content.roles),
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
                                        /* Clicking the target pill follows the
                                           branch: scrolls to that step and
                                           flashes it. */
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

          {/* Roles */}
          {content.roles.length > 0 && (
            <div className={styles.detailSection}>
              <span className={styles.detailSectionLabel}>Roles</span>
              <div className={styles.roles}>
                {content.roles.map((role) => (
                  <span key={role} className={styles.roleChip}>{role}</span>
                ))}
              </div>
            </div>
          )}

          {/* Images */}
          {sop.unattached_media.length > 0 && (
            <div className={styles.detailSection}>
              <span className={styles.detailSectionLabel}>
                {sop.unattached_media.length} {sop.unattached_media.length === 1 ? "Image" : "Images"}
              </span>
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
          )}

          {/* Definitions */}
          {content.definitions.length > 0 && (
            <div className={styles.detailSection}>
              <span className={styles.detailSectionLabel}>Definitions</span>
              <dl className={styles.definitionsList}>
                {content.definitions.map((d) => (
                  <div key={d.term} className={styles.definitionRow}>
                    <dt className={styles.definitionTerm}>{d.term}:</dt>
                    <dd className={styles.definitionText}>{d.definition}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>
      </div>

      {/* Lightbox */}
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

// ── ClientPortalClient ────────────────────────────────────────────────────────

export function ClientPortalClient({ data }: ClientPortalClientProps): JSX.Element {
  const [rawSearch, setRawSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedSop, setSelectedSop] = useState<Sop | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const displayName = data.brandName || data.workspaceName;

  // Apply brand color as a CSS custom property if the workspace has one set
  const brandStyle = useMemo(
    () =>
      data.brandColor
        ? ({ "--brand-color": data.brandColor } as React.CSSProperties)
        : undefined,
    [data.brandColor]
  );

  // Debounced search - 300 ms per guidelines
  const handleSearchChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      setRawSearch(value);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => setDebouncedSearch(value), 300);
    },
    []
  );

  // Cleanup debounce timer on unmount
  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const filtered = useMemo(() => {
    const q = debouncedSearch.toLowerCase().trim();
    if (!q) return data.sops;
    return data.sops.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        (s.trigger ?? "").toLowerCase().includes(q) ||
        s.roles.some((r) => r.toLowerCase().includes(q))
    );
  }, [data.sops, debouncedSearch]);

  const handleSelectSop = useCallback((sop: Sop) => setSelectedSop(sop), []);
  const handleClose = useCallback(() => setSelectedSop(null), []);

  // A SOP link inside a step resolves to `?sop=<id>` on this same portal
  // (see sop-link-resolution.ts). Caught here and turned into a panel switch:
  // a full page load would throw away the reader's place and their language
  // choice for a link that never leaves this page. Links the token cannot
  // reach were already rewritten to plain text server-side, so anything that
  // arrives here is in `data.sops`.
  const handleContentClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const anchor = (e.target as HTMLElement).closest?.("a[data-sop-link]");
      if (!anchor) return;
      // Swallowed unconditionally. A SOP link that somehow still carries an
      // in-app href would otherwise send a signed-out client to the
      // dashboard and a sign-in page; staying put is the honest outcome.
      e.preventDefault();
      const targetId = anchor.getAttribute("data-sop-link");
      const target = data.sops.find((s) => s.id === targetId);
      if (!target) return;
      setSelectedSop(target);
      window.scrollTo({ top: 0 });
      trackSopLinkFollowed("client_portal");
    },
    [data.sops]
  );

  // Deep link: opening ?sop=<id> lands straight on that SOP's panel, which is
  // what a linked SOP shared by URL has to do.
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("sop");
    if (!requested) return;
    const target = data.sops.find((s) => s.id === requested);
    if (target) setSelectedSop(target);
  }, [data.sops]);

  return (
    <div className={styles.page} style={brandStyle} onClick={handleContentClick}>
      {/* Top bar */}
      <header className={styles.topbar}>
        <div className={styles.topbarBrand}>
          {data.brandLogoUrl && (
            <Image
              src={data.brandLogoUrl}
              alt={displayName}
              width={120}
              height={28}
              className={styles.topbarLogo}
              style={{ width: "auto", height: "1.75rem" }}
            />
          )}
          <span
            className={styles.topbarName}
            style={data.brandColor ? { color: data.brandColor } : undefined}
          >
            {displayName}
          </span>
        </div>
        <div className={styles.topbarBadge}>
          <span className={styles.topbarDot} aria-hidden="true" />
          Read-only
        </div>
      </header>

      {/* Main */}
      <main className={styles.main}>
        <div className={styles.pageHeader}>
          <h1 className={styles.pageTitle}>SOP Library</h1>
          <p className={styles.pageSubtitle}>
            Browse standard operating procedures shared by {displayName}.
          </p>
        </div>

        {/* Search */}
        <div className={styles.searchBar}>
          <svg className={styles.searchIcon} viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <circle cx="6.5" cy="6.5" r="5" stroke="currentColor" strokeWidth="1.5"/>
            <path d="M10 10l4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
          </svg>
          <input
            className={styles.searchInput}
            type="search"
            placeholder="Search SOPs…"
            value={rawSearch}
            onChange={handleSearchChange}
            aria-label="Search SOPs"
          />
          {rawSearch && (
            <button
              className={styles.clearBtn}
              onClick={() => { setRawSearch(""); setDebouncedSearch(""); }}
              aria-label="Clear search"
              type="button"
            >
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                <path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
              </svg>
            </button>
          )}
        </div>

        {/* Result count when searching */}
        {debouncedSearch && (
          <p className={styles.resultCount} aria-live="polite">
            {filtered.length === 0
              ? "No results"
              : `${filtered.length} result${filtered.length !== 1 ? "s" : ""}`}
          </p>
        )}

        {/* SOP grid */}
        {filtered.length === 0 ? (
          <p className={styles.empty}>
            {data.sops.length === 0
              ? "No SOPs have been published yet."
              : "No SOPs match your search."}
          </p>
        ) : (
          <div className={styles.grid}>
            {filtered.map((sop) => (
              <button
                key={sop.id}
                className={`${styles.card}${selectedSop?.id === sop.id ? ` ${styles.cardSelected}` : ""}`}
                onClick={() => handleSelectSop(sop)}
                type="button"
                aria-expanded={selectedSop?.id === sop.id}
              >
                <p className={styles.cardTitle}>{sop.title}</p>
                {sop.trigger && (
                  <p className={styles.cardTrigger}>{sop.trigger}</p>
                )}
                <div className={styles.cardMeta}>
                  <span>{sop.steps.length} step{sop.steps.length !== 1 ? "s" : ""}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatDate(sop.updated_at)}</span>
                </div>
              </button>
            ))}
          </div>
        )}
      </main>

      {/* Powered by */}
      <footer className={styles.poweredBy}>
        Powered by{" "}
        <a
          href="https://sendabrief.com"
          className={styles.poweredByLink}
          target="_blank"
          rel="noopener noreferrer"
        >
          Sendabrief
        </a>
      </footer>

      {/* Detail panel */}
      {selectedSop && (
        <SopDetailPanel sop={selectedSop} onClose={handleClose} />
      )}
    </div>
  );
}
