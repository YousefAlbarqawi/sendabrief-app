"use client";

import { useState, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { saveSop } from "@/app/actions/save-sop";
import type { ReviewScheduleSelection } from "@/features/sop-generator/components/ReviewScheduleField";
import { detectSopConflict } from "@/app/actions/detect-sop-conflict";
import { updateSopWithVersion } from "@/app/actions/update-sop-with-version";
import { completeOnboarding } from "@/app/actions/onboarding";
import { trackFirstSopSaved } from "@/lib/analytics";
import type { SopDraft } from "@/features/sop-generator/types";
import type { ConflictingSop } from "@/app/actions/detect-sop-conflict";
import type { TryMethod } from "@/lib/analytics";

interface SopDraftFlowOptions {
  /** Overrides the URL flag. Only the text page needs this, because it also
   *  reads `onboarding` for its own layout. */
  isFirstSop?: boolean;
  /** Which of the five inputs this page is, for the activation breakdown. */
  method?: TryMethod;
}

/**
 * Draft/save/conflict-resolution state machine shared by every dedicated
 * input page (manual/document/recording). Extracted so each page's route
 * doesn't re-implement identical save + conflict-detection wiring.
 *
 * Also the single place the activation event fires. It lives here rather
 * than in each input page for the same reason the save logic does: five
 * copies of an activation event drift, and a drifted activation number is
 * worse than none because it still looks authoritative.
 */
export function useSopDraftFlow(options: SopDraftFlowOptions = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { method = "describe" } = options;

  // Read from the URL rather than threaded through five clients. Onboarding
  // already marks its handoffs with `?onboarding=1` (the same flag that hides
  // the dashboard chrome), so every input page gets correct attribution
  // without each one having to remember to pass it.
  const fromOnboarding = options.isFirstSop ?? searchParams.get("onboarding") === "1";

  const [draft, setDraft] = useState<SopDraft | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isDetecting, setIsDetecting] = useState(false);

  const [pendingDraft, setPendingDraft] = useState<SopDraft | null>(null);
  const [pendingReview, setPendingReview] = useState<ReviewScheduleSelection | null>(null);
  const [conflictingSop, setConflictingSop] = useState<ConflictingSop | null>(null);
  const [conflictReason, setConflictReason] = useState<string | undefined>(undefined);
  const [isUpdating, setIsUpdating] = useState(false);

  const handleDraftReady = useCallback((d: SopDraft) => {
    setDraft(d);
    setSaveError(null);
    // No scroll. This used to jump to the top, which was right when a draft
    // replaced a small spinner: the document appeared somewhere the reader
    // was not looking. Every input now streams the document into the slot the
    // editor takes over, so by the time it lands the reader is already looking
    // at it, and moving the page is a jolt at the exact moment they were
    // reading the last step.
  }, []);

  const handleStartOver = useCallback(() => {
    setDraft(null);
    setSaveError(null);
  }, []);

  /**
   * Shared post-save landing, used by the plain save and by "save as new"
   * out of the conflict modal, so a first SOP saved through the conflict
   * path is not silently missed by activation.
   *
   * A first SOP lands on the SOP itself rather than the library list. The
   * list is the right destination for someone with a library; for someone
   * with exactly one document, it is a page showing a single row and no
   * indication of what to do next.
   */
  const afterSave = useCallback(
    async (result: { id?: string; draftId?: string }) => {
      if (result.draftId) {
        router.push("/dashboard/sops?submitted=1");
        return;
      }

      const isFirst = "isFirstSop" in result && (result as { isFirstSop?: boolean }).isFirstSop;

      if (isFirst && result.id) {
        trackFirstSopSaved(method, fromOnboarding ? "onboarding" : "self_serve");
        // Awaited, not fire-and-forget. An un-awaited call here is cancelled
        // by the navigation on the next line: verified in a browser, where
        // the SOP saved correctly and `onboarding_completed_at` stayed null
        // every time. The failure is silent and only shows up later as a
        // resume prompt for someone who already finished.
        await completeOnboarding().catch(() => {
          // Bookkeeping only. Never block someone from reaching their SOP.
        });
        router.push(`/dashboard/sops/${result.id}?first=1`);
        return;
      }

      router.push(result.id ? `/dashboard/sops/${result.id}` : "/dashboard/sops");
    },
    [router, method, fromOnboarding]
  );

  const handleSave = useCallback(
    async (edited: SopDraft, review?: ReviewScheduleSelection | null) => {
      setSaveError(null);
      setIsDetecting(true);
      setIsSaving(true);
      const conflictResult = await detectSopConflict(edited);
      setIsDetecting(false);

      if (conflictResult.error) {
        setIsSaving(false);
        setSaveError(conflictResult.error);
        return;
      }

      if (!conflictResult.skipped && conflictResult.conflict) {
        setPendingDraft(edited);
        // Carried alongside the draft so "save as new" out of the conflict
        // modal keeps the schedule the user chose, rather than silently
        // dropping it on the one path that detours through a dialog.
        setPendingReview(review ?? null);
        setConflictingSop(conflictResult.conflict);
        setConflictReason(conflictResult.reason);
        setIsSaving(false);
        return;
      }

      const result = await saveSop(edited, review ?? null);
      if (result.error) {
        setIsSaving(false);
        setSaveError(result.error);
        return;
      }
      // Stay "saving" through navigation: setIsSaving(false) here would
      // re-enable the button while afterSave's router.push (and, for a
      // first SOP, the awaited completeOnboarding call) is still pending,
      // letting a second click fire a duplicate save mid-navigation.
      await afterSave(result);
    },
    [afterSave]
  );

  const handleUpdateExisting = useCallback(async () => {
    if (!pendingDraft || !conflictingSop) return;
    setIsUpdating(true);
    const result = await updateSopWithVersion(conflictingSop.id, pendingDraft);
    if (result.error) {
      setIsUpdating(false);
      setConflictingSop(null);
      setPendingDraft(null);
      setSaveError(result.error);
      return;
    }
    router.push(`/dashboard/sops/${result.id}`);
  }, [pendingDraft, conflictingSop, router]);

  const handleSaveAsNew = useCallback(async () => {
    if (!pendingDraft) return;
    setIsUpdating(true);
    const result = await saveSop(pendingDraft, pendingReview);
    if (result.error) {
      setIsUpdating(false);
      setConflictingSop(null);
      setPendingDraft(null);
      setSaveError(result.error);
      return;
    }
    await afterSave(result);
  }, [pendingDraft, pendingReview, afterSave]);

  const handleDiscardConflict = useCallback(() => {
    setConflictingSop(null);
    setPendingDraft(null);
    setPendingReview(null);
    setConflictReason(undefined);
  }, []);

  return {
    draft,
    isSaving,
    saveError,
    isDetecting,
    pendingDraft,
    conflictingSop,
    conflictReason,
    isUpdating,
    handleDraftReady,
    handleStartOver,
    handleSave,
    handleUpdateExisting,
    handleSaveAsNew,
    handleDiscardConflict,
  };
}
