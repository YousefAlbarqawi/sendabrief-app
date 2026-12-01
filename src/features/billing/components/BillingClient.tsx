"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, X, Info, ArrowDown, Clock } from "lucide-react";
import { useSearchParams, useRouter } from "next/navigation";
import type { WorkspaceRow } from "@/app/actions/get-workspace";
import type { PlanTier } from "@/types/supabase";
import { cancelSubscription } from "@/app/actions/cancel-subscription";
import { changeSubscriptionPlan } from "@/app/actions/change-subscription-plan";
import styles from "./Billing.module.css";

// ── Types ──────────────────────────────────────────────────────────────────

interface Plan {
  tier: PlanTier;
  label: string;
  price: string;
  period: string;
  features: string[];
  variantId: string | null;
  checkoutUrl: string | null;
}

interface BillingClientProps {
  workspace: WorkspaceRow;
  plans: Plan[];
}

// ── Helpers ────────────────────────────────────────────────────────────────

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

const PLAN_LABELS: Record<PlanTier, string> = {
  free: "Free",
  pro: "Sendabrief Pro",
};

const PLAN_ORDER: Record<PlanTier, number> = {
  free: 0,
  pro: 1,
};

// ── Cancel Confirmation Modal ──────────────────────────────────────────────

interface CancelModalProps {
  endsAt: string | null;
  isOnTrial: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
  isCancelling: boolean;
}

function CancelModal({ endsAt, isOnTrial, onConfirm, onDismiss, isCancelling }: CancelModalProps): JSX.Element {
  const overlayRef = useRef<HTMLDivElement>(null);

  const handleBackdropClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target === overlayRef.current) onDismiss();
  }, [onDismiss]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onDismiss(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onDismiss]);

  return (
    <div className={styles.overlay} ref={overlayRef} onClick={handleBackdropClick} role="dialog" aria-modal="true" aria-labelledby="cancel-dialog-title">
      <div className={styles.modal}>
        <div className={styles.modalIcon} aria-hidden><AlertTriangle size={24} /></div>
        <h2 className={styles.modalTitle} id="cancel-dialog-title">Cancel subscription?</h2>
        <p className={styles.modalBody}>
          {isOnTrial
            ? <>Your Pro access ends <strong>immediately</strong> - you won&apos;t be charged, and your workspace moves to the Free plan right away.</>
            : endsAt
              ? <>You&apos;ll keep full access until <strong>{formatDate(endsAt)}</strong>. After that, your workspace moves to the Free plan.</>
              : <>You&apos;ll keep full access until the end of your current billing period. After that, your workspace moves to the Free plan.</>
          }
        </p>
        <p className={styles.modalNote}>
          Your data is always preserved. On the Free plan you can view all existing SOPs but cannot save new ones beyond the 5-SOP limit. Scheduled review cycles keep running, since they are included on Free.
        </p>
        <div className={styles.modalActions}>
          <button className={styles.btnModalCancel} onClick={onDismiss} disabled={isCancelling}>
            Keep subscription
          </button>
          <button className={styles.btnModalConfirm} onClick={onConfirm} disabled={isCancelling}>
            {isCancelling ? "Cancelling…" : "Yes, cancel"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Change Plan Confirmation Modal ─────────────────────────────────────────

interface ChangePlanModalProps {
  fromPlan: string;
  toPlan: string;
  isDowngrade: boolean;
  renewsAt: string | null;
  onConfirm: () => void;
  onDismiss: () => void;
  isChanging: boolean;
}

function ChangePlanModal({ fromPlan, toPlan, isDowngrade, renewsAt, onConfirm, onDismiss, isChanging }: ChangePlanModalProps): JSX.Element {
  const overlayRef = useRef<HTMLDivElement>(null);

  const handleBackdropClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target === overlayRef.current) onDismiss();
  }, [onDismiss]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onDismiss(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onDismiss]);

  return (
    <div className={styles.overlay} ref={overlayRef} onClick={handleBackdropClick} role="dialog" aria-modal="true" aria-labelledby="change-plan-dialog-title">
      <div className={styles.modal}>
        <div className={styles.modalIcon} aria-hidden>{isDowngrade ? "↓" : "↑"}</div>
        <h2 className={styles.modalTitle} id="change-plan-dialog-title">
          {isDowngrade ? "Downgrade" : "Upgrade"} to {toPlan}?
        </h2>
        <p className={styles.modalBody}>
          {isDowngrade
            ? <>You&apos;re moving from <strong>{fromPlan}</strong> to <strong>{toPlan}</strong>. You keep full {fromPlan} access until your next billing date{renewsAt ? <> (<strong>{formatDate(renewsAt)}</strong>)</> : ""}, then {toPlan} begins.</>
            : <>You&apos;re moving from <strong>{fromPlan}</strong> to <strong>{toPlan}</strong>. The upgrade takes effect immediately and you&apos;ll be charged the prorated difference.</>
          }
        </p>
        {isDowngrade && (
          <p className={styles.modalNote}>
            Features exclusive to {fromPlan} will become unavailable when {toPlan} begins.
          </p>
        )}
        <div className={styles.modalActions}>
          <button className={styles.btnModalCancel} onClick={onDismiss} disabled={isChanging}>
            Keep {fromPlan}
          </button>
          <button
            className={isDowngrade ? styles.btnModalDowngrade : styles.btnModalUpgrade}
            onClick={onConfirm}
            disabled={isChanging}
          >
            {isChanging ? "Updating…" : `Yes, ${isDowngrade ? "downgrade" : "upgrade"}`}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Component ─────────────────────────────────────────────────────────────

export function BillingClient({ workspace, plans }: BillingClientProps): JSX.Element {
  const searchParams = useSearchParams();
  const router = useRouter();
  const upgraded = searchParams.get("upgraded") === "1";

  // Cancel flow state
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [wasCancelled, setWasCancelled] = useState(false);
  const [cancelledEndsAt, setCancelledEndsAt] = useState<string | null>(null);

  // Change plan flow state
  const [changePlanTarget, setChangePlanTarget] = useState<Plan | null>(null);
  const [isChangingPlan, setIsChangingPlan] = useState(false);
  // Optimistic downgrade state: { toPlan, expiresAt }
  const [pendingDowngrade, setPendingDowngrade] = useState<{ toPlan: string; expiresAt: string | null } | null>(null);

  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!upgraded) return;
    const timer = setTimeout(() => {
      router.replace(window.location.pathname, { scroll: false });
    }, 6000);
    return () => clearTimeout(timer);
  }, [upgraded, router]);

  // ── Derived state ──────────────────────────────────────────────────────

  const currentPlan = workspace.plan;
  const hasSub = !!workspace.lemonsqueezy_subscription_id;

  // Cancelled: plan_expires_at set, no scheduled_plan (or wasCancelled this session).
  // Requires hasSub - without it, a promo-code-granted plan (which sets
  // plan_expires_at with no subscription) would incorrectly read as cancelled.
  const cancelExpiresAt = cancelledEndsAt ?? workspace.plan_expires_at;
  const isCancelled =
    hasSub &&
    currentPlan !== "free" &&
    (wasCancelled || (!workspace.scheduled_plan && !!cancelExpiresAt));

  // On trial. workspace.trial_ends_at is display-only (access already rides on
  // `plan`, which is 'pro' for the whole trial - see migration 052), so this
  // must compare against now rather than just null-check: Lemon Squeezy keeps
  // trial_ends_at populated as a past date after a trial converts to paid.
  // isCancelled wins so cancelling *during* a trial shows one banner, not two.
  const trialEndsAt = workspace.trial_ends_at;
  const isOnTrial =
    currentPlan === "pro" &&
    !!trialEndsAt &&
    new Date(trialEndsAt) > new Date() &&
    !isCancelled;

  // Downgrade scheduled: scheduled_plan set in DB, or pendingDowngrade set this session
  const scheduledPlan: string | null =
    pendingDowngrade?.toPlan ?? workspace.scheduled_plan ?? null;
  const downgradeExpiresAt: string | null =
    pendingDowngrade?.expiresAt ?? (workspace.scheduled_plan ? workspace.plan_expires_at : null);
  const isDowngradeScheduled = currentPlan !== "free" && !!scheduledPlan && !isCancelled;

  // Active paid: has sub, not cancelled, no downgrade pending
  const isActivePaid = hasSub && currentPlan !== "free" && !isCancelled && !isDowngradeScheduled;

  // ── Handlers ───────────────────────────────────────────────────────────

  const handleUpgrade = useCallback((plan: Plan) => {
    if (!plan.checkoutUrl) return;
    window.open(plan.checkoutUrl, "_blank", "noopener");
  }, []);

  const handleChangePlan = useCallback((plan: Plan) => {
    setActionError(null);
    setChangePlanTarget(plan);
  }, []);

  const handleChangePlanDismiss = useCallback(() => {
    if (!isChangingPlan) setChangePlanTarget(null);
  }, [isChangingPlan]);

  const handleChangePlanConfirm = useCallback(async () => {
    if (!changePlanTarget?.variantId) return;
    const targetPlan = changePlanTarget;
    setIsChangingPlan(true);
    try {
      if (!targetPlan.variantId) return;
      const result = await changeSubscriptionPlan(targetPlan.variantId);
      if (result.success) {
        setChangePlanTarget(null);
        const isDown = (PLAN_ORDER[targetPlan.tier] ?? 0) < (PLAN_ORDER[currentPlan] ?? 0);
        if (isDown) {
          // Optimistic: show downgrade-scheduled state immediately
          // We don't know the exact renews_at without another fetch; show generic message
          setPendingDowngrade({ toPlan: targetPlan.tier, expiresAt: null });
        }
        router.refresh();
      } else {
        setActionError(result.error ?? "Plan change failed. Please try again.");
        setChangePlanTarget(null);
      }
    } catch {
      setActionError("Something went wrong. Please try again.");
      setChangePlanTarget(null);
    } finally {
      setIsChangingPlan(false);
    }
  }, [changePlanTarget, currentPlan, router]);

  const handleCancelClick = useCallback(() => {
    setActionError(null);
    setShowCancelModal(true);
  }, []);

  const handleCancelDismiss = useCallback(() => {
    if (!isCancelling) setShowCancelModal(false);
  }, [isCancelling]);

  const handleCancelConfirm = useCallback(async () => {
    setIsCancelling(true);
    setActionError(null);
    try {
      const result = await cancelSubscription();
      if (result.success) {
        setShowCancelModal(false);
        // Immediate (mid-trial) cancellation flips plan straight to 'free' -
        // skip the optimistic "cancelled, access until X" overlay, since
        // there's no grace period to show; router.refresh() picks up the
        // fresh Free-plan state directly.
        if (!result.immediate) {
          setWasCancelled(true);
          setCancelledEndsAt(result.endsAt ?? null);
        }
        router.refresh();
      } else {
        setActionError(result.error ?? "Something went wrong. Please try again.");
        setShowCancelModal(false);
      }
    } catch {
      setActionError("Something went wrong. Please try again.");
      setShowCancelModal(false);
    } finally {
      setIsCancelling(false);
    }
  }, [router]);

  const modalEndsAt = workspace.plan_expires_at ?? null;

  // ── Render ─────────────────────────────────────────────────────────────

  return (
    <div className={styles.page}>

      {/* Upgrade success banner */}
      {upgraded && (
        <div className={styles.successBanner}>
          <span className={styles.successIcon}><Check size={16} aria-hidden="true" /></span>
          Payment successful. Your plan has been upgraded. It may take a few seconds to reflect.
        </div>
      )}

      {/* Action error banner */}
      {actionError && (
        <div className={styles.errorBanner}>
          <span className={styles.errorIcon}><X size={16} aria-hidden="true" /></span>
          {actionError}
        </div>
      )}

      {/* Current plan banner */}
      <div className={styles.currentBanner}>
        <div className={styles.bannerLeft}>
          <span className={styles.bannerLabel}>Current plan</span>
          <span className={`${styles.planBadge} ${styles[`badge_${currentPlan}`]}`}>
            {PLAN_LABELS[currentPlan]}
          </span>
          {isOnTrial && trialEndsAt && (
            <span className={styles.trialTag}>Free trial · ends {formatDate(trialEndsAt)}</span>
          )}
          {isCancelled && (
            <span className={styles.cancelledTag}>
              Cancels {cancelExpiresAt ? formatDate(cancelExpiresAt) : "at period end"}
            </span>
          )}
          {isDowngradeScheduled && (
            <span className={styles.downgradeTag}>
              Moves to {PLAN_LABELS[scheduledPlan as PlanTier] ?? scheduledPlan}{" "}
              {downgradeExpiresAt ? `on ${formatDate(downgradeExpiresAt)}` : "at next billing date"}
            </span>
          )}
        </div>
        <div className={styles.bannerRight}>
          {isCancelled && cancelExpiresAt && (
            <p className={styles.bannerNote}>Full access until {formatDate(cancelExpiresAt)}</p>
          )}
          {isActivePaid && (
            <button className={styles.btnCancelSub} onClick={handleCancelClick}>
              Cancel subscription
            </button>
          )}
          {isDowngradeScheduled && (
            <button className={styles.btnCancelSub} onClick={handleCancelClick}>
              Cancel subscription
            </button>
          )}
        </div>
      </div>

      {/* Free trial notice */}
      {isOnTrial && trialEndsAt && (
        <div className={styles.trialNotice}>
          <span className={styles.trialNoticeIcon} aria-hidden><Clock size={16} /></span>
          <p>
            You&apos;re on a <strong>14-day free trial</strong> of Sendabrief Pro, with full access
            to everything. Your trial ends <strong>{formatDate(trialEndsAt)}</strong>, when your
            card is charged <strong>$49</strong> and billing continues monthly. Cancel any time
            before then and you won&apos;t be charged - cancelling ends your Pro access
            immediately.
          </p>
        </div>
      )}

      {/* Cancellation notice */}
      {isCancelled && (
        <div className={styles.cancelNotice}>
          <span className={styles.cancelNoticeIcon} aria-hidden><Info size={16} /></span>
          <p>
            Your subscription has been cancelled.{" "}
            {cancelExpiresAt
              ? <>You have full access until <strong>{formatDate(cancelExpiresAt)}</strong>, after which your workspace moves to the Free plan.</>
              : <>You&apos;ll keep access until the end of your billing period.</>
            }
            {" "}Your existing SOPs are always preserved.
          </p>
        </div>
      )}

      {/* Downgrade scheduled notice */}
      {isDowngradeScheduled && (
        <div className={styles.downgradeNotice}>
          <span className={styles.downgradeNoticeIcon} aria-hidden><ArrowDown size={16} /></span>
          <p>
            Your plan is changing to <strong>{PLAN_LABELS[scheduledPlan as PlanTier] ?? scheduledPlan}</strong>.{" "}
            {downgradeExpiresAt
              ? <>You keep full <strong>{PLAN_LABELS[currentPlan]}</strong> access until <strong>{formatDate(downgradeExpiresAt)}</strong>.</>
              : <>You keep full <strong>{PLAN_LABELS[currentPlan]}</strong> access until your next billing date.</>
            }
          </p>
        </div>
      )}

      {/* Plan cards */}
      <div className={styles.grid}>
        {plans.map((plan) => {
          const isCurrent = plan.tier === currentPlan;
          const planOrder = PLAN_ORDER[plan.tier] ?? 0;
          const currentOrder = PLAN_ORDER[currentPlan] ?? 0;
          const isPlanDowngrade = planOrder < currentOrder;
          const isPlanUpgrade = planOrder > currentOrder;
          // Show downgrade arrow on the card that matches the scheduled plan
          const isScheduledTarget = scheduledPlan === plan.tier;

          return (
            <div
              key={plan.tier}
              className={`${styles.card} ${isCurrent ? styles.cardCurrent : ""} ${isScheduledTarget ? styles.cardScheduled : ""}`}
            >
              {isCurrent && !isScheduledTarget && <span className={styles.currentTag}>Current</span>}
              {isScheduledTarget && <span className={styles.scheduledTag}>Starts at next billing</span>}

              <div className={styles.cardHeader}>
                <h2 className={styles.planName}>{plan.label}</h2>
                <div className={styles.priceRow}>
                  <span className={styles.price}>{plan.price}</span>
                  {plan.period && <span className={styles.period}>/{plan.period}</span>}
                </div>
              </div>

              <ul className={styles.features}>
                {plan.features.map((f) => (
                  <li key={f} className={styles.featureItem}>
                    <span className={styles.check} aria-hidden><Check size={14} /></span>
                    {f}
                  </li>
                ))}
              </ul>

              <div className={styles.cardFooter}>
                {plan.tier === "free" ? (
                  <button className={styles.btnFree} disabled>Always free</button>

                ) : isCurrent && isCancelled ? (
                  <button className={styles.btnCurrent} disabled>Cancels at period end</button>

                ) : isCurrent && isDowngradeScheduled ? (
                  <button className={styles.btnCurrent} disabled>Active until {downgradeExpiresAt ? formatDate(downgradeExpiresAt) : "next billing"}</button>

                ) : isCurrent ? (
                  <button className={styles.btnCurrent} disabled>Current plan</button>

                ) : isScheduledTarget ? (
                  <button className={styles.btnScheduled} disabled>Scheduled</button>

                ) : isPlanDowngrade && hasSub && !isCancelled && plan.variantId ? (
                  <button className={styles.btnDowngrade} onClick={() => handleChangePlan(plan)}>
                    Downgrade
                  </button>

                ) : isPlanUpgrade && hasSub && !isCancelled && plan.variantId ? (
                  <button className={styles.btnUpgrade} onClick={() => handleChangePlan(plan)}>
                    Upgrade
                  </button>

                ) : isPlanUpgrade && plan.checkoutUrl ? (
                  <button className={styles.btnUpgrade} onClick={() => handleUpgrade(plan)}>
                    {plan.tier === "pro" ? "Start 14-day free trial" : "Upgrade"}
                  </button>

                ) : (
                  <button className={styles.btnOutline} disabled>
                    {isPlanDowngrade ? "Downgrade" : "Upgrade"}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <p className={styles.footnote}>
        Payments processed securely by{" "}
        <a href="https://lemonsqueezy.com" target="_blank" rel="noopener noreferrer" className={styles.link}>
          Lemon Squeezy
        </a>
        . Questions about your subscription?{" "}
        <a href="mailto:support@sendabrief.com" className={styles.link}>Contact support</a>.
      </p>

      {showCancelModal && (
        <CancelModal
          endsAt={modalEndsAt}
          isOnTrial={isOnTrial}
          onConfirm={handleCancelConfirm}
          onDismiss={handleCancelDismiss}
          isCancelling={isCancelling}
        />
      )}

      {changePlanTarget && (
        <ChangePlanModal
          fromPlan={PLAN_LABELS[currentPlan]}
          toPlan={PLAN_LABELS[changePlanTarget.tier]}
          isDowngrade={(PLAN_ORDER[changePlanTarget.tier] ?? 0) < (PLAN_ORDER[currentPlan] ?? 0)}
          renewsAt={workspace.plan_expires_at}
          onConfirm={handleChangePlanConfirm}
          onDismiss={handleChangePlanDismiss}
          isChanging={isChangingPlan}
        />
      )}
    </div>
  );
}
