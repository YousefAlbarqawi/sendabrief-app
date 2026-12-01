"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import {
  trackPopupShown,
  trackPopupSignupClicked,
  trackPopupDismissed,
  type PopupTrigger,
} from "@/lib/analytics";
import styles from "./PopupCta.module.css";

/**
 * Single-CTA exit-intent popup for marketing surfaces that have no in-progress
 * draft to save (blog posts, shared SOP links). Unlike ConversionPopup (the
 * /try generator's popup), there is nothing to email a link back to here, so
 * this skips the email-capture step entirely and points straight at the one
 * action that matters: getting the visitor into /try. See the popups skill's
 * frequency-capping and accessibility rules — snooze, focus trap, Esc, and
 * the mobile bottom-sheet layout in PopupCta.module.css all follow it.
 *
 * `storageKey` namespaces the snooze/seen flags per placement so dismissing
 * the blog popup doesn't suppress the shared-SOP one or vice versa, and
 * `scrollTargetId` is the mobile fallback for exit intent (which needs a
 * mouse to leave through the top of the viewport) — the same pattern
 * ConversionPopup uses for its FAQ-scroll trigger.
 */

interface PopupCtaProps {
  storageKey: string;
  variant: string;
  headline: string;
  subhead: string;
  ctaLabel: string;
  ctaHref: string;
  declineLabel: string;
  scrollTargetId?: string;
  armDelayMs?: number;
}

const SNOOZE_DAYS = 14;
const DEFAULT_ARM_DELAY_MS = 6000;
const SCROLL_VISIBILITY_THRESHOLD = 0.2;

function isSuppressed(storageKey: string): boolean {
  try {
    const snoozeUntil = window.localStorage.getItem(`${storageKey}:snooze`);
    if (snoozeUntil && Date.now() < Number(snoozeUntil)) return true;
    return false;
  } catch {
    return false;
  }
}

function snooze(storageKey: string): void {
  try {
    const until = Date.now() + SNOOZE_DAYS * 24 * 60 * 60 * 1000;
    window.localStorage.setItem(`${storageKey}:snooze`, String(until));
  } catch {
    // Worst case it can show again this session.
  }
}

export function PopupCta({
  storageKey,
  variant,
  headline,
  subhead,
  ctaLabel,
  ctaHref,
  declineLabel,
  scrollTargetId,
  armDelayMs = DEFAULT_ARM_DELAY_MS,
}: PopupCtaProps): JSX.Element | null {
  const [visible, setVisible] = useState(false);
  const [trigger, setTrigger] = useState<PopupTrigger | null>(null);
  const firedRef = useRef(false);
  const modalRef = useRef<HTMLDivElement | null>(null);

  const open = useCallback(
    (firedBy: PopupTrigger) => {
      if (firedRef.current) return;
      firedRef.current = true;
      setTrigger(firedBy);
      setVisible(true);
      trackPopupShown(variant, firedBy);
    },
    [variant]
  );

  useEffect(() => {
    if (isSuppressed(storageKey)) return;

    let cancelled = false;
    let armed = false;
    const armTimer = window.setTimeout(() => {
      armed = true;
    }, armDelayMs);

    function onMouseLeave(e: MouseEvent): void {
      if (!armed || firedRef.current) return;
      if (e.clientY <= 0) open("exit_intent");
    }
    document.addEventListener("mouseleave", onMouseLeave);

    let observer: IntersectionObserver | null = null;
    const target = scrollTargetId ? document.getElementById(scrollTargetId) : null;
    if (target) {
      observer = new IntersectionObserver(
        (entries) => {
          if (!armed || firedRef.current) return;
          if (entries.some((entry) => entry.isIntersecting)) open("scroll");
        },
        { threshold: SCROLL_VISIBILITY_THRESHOLD }
      );
      observer.observe(target);
    }

    const supabase = createClient();
    void supabase.auth.getSession().then(({ data }) => {
      if (!cancelled && data.session) {
        // Existing user — undo the listeners just attached, never show.
        window.clearTimeout(armTimer);
        document.removeEventListener("mouseleave", onMouseLeave);
        observer?.disconnect();
      }
    });

    return () => {
      cancelled = true;
      window.clearTimeout(armTimer);
      document.removeEventListener("mouseleave", onMouseLeave);
      observer?.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!visible) return;
    function onKeyDown(e: KeyboardEvent): void {
      if (e.key === "Escape") {
        dismiss();
        return;
      }
      if (e.key !== "Tab") return;
      const focusable = modalRef.current?.querySelectorAll<HTMLElement>(
        'button, [href], input, [tabindex]:not([tabindex="-1"])'
      );
      if (!focusable || focusable.length === 0) return;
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
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  function dismiss(): void {
    if (trigger) trackPopupDismissed(variant, trigger);
    snooze(storageKey);
    setVisible(false);
  }

  function handleCtaClick(): void {
    trackPopupSignupClicked(variant);
  }

  if (!visible) return null;

  return (
    <div className={styles.overlay} onClick={dismiss} role="presentation">
      <div
        ref={modalRef}
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="popup-cta-headline"
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" className={styles.close} onClick={dismiss} aria-label="Close">
          <X />
        </button>
        <div className={styles.body}>
          <h2 id="popup-cta-headline" className={styles.headline}>
            {headline}
          </h2>
          <p className={styles.subhead}>{subhead}</p>
          <Button asChild size="lg" className={styles.submit} onClick={handleCtaClick}>
            <Link href={ctaHref}>{ctaLabel}</Link>
          </Button>
          <button type="button" className={styles.decline} onClick={dismiss}>
            {declineLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
