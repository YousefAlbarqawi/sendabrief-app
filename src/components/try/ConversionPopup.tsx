"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";
import { capturePopupLead } from "@/app/actions/anon/capture-popup-lead";
import { DRAFT_STORED_EVENT, hasActiveDraft, readStoredDraft } from "@/lib/try-engagement";
import {
  trackPopupShown,
  trackPopupEmailSubmitted,
  trackPopupSignupClicked,
  trackPopupDismissed,
  type PopupTrigger,
} from "@/lib/analytics";
import styles from "./ConversionPopup.module.css";

/**
 * Exit-intent + scroll-trigger email capture for the /try free generator.
 *
 * The scroll trigger fires specifically on scrolling into the FAQ section
 * below the result (see FAQ_SECTION_ID), not an arbitrary page-scroll depth.
 * A visitor who already has a generated draft and keeps scrolling down past
 * it into "before you start" FAQ copy is reading justification to leave
 * rather than continuing to use what they made — a real hesitation signal,
 * unlike scrolling that happens as a normal part of filling in the
 * generator itself (which sits above the fold, before the FAQ). Neither
 * trigger fires the instant a draft appears — that read as an interruption,
 * cutting off the moment of seeing the result — only once the visitor has
 * shown a sign of drifting away from it.
 *
 * Deliberately decoupled from AnonGenerator's internal state (method,
 * generating, result) rather than reading it directly: this fires on visitor
 * *behaviour* (about to leave, or scrolled into the FAQ), not on generator
 * lifecycle, so it works the same regardless of which of the five input
 * methods is active. The one piece of generator state it does need —
 * whether an actual draft exists right now — is checked live via
 * `hasActiveDraft()` (see src/lib/try-engagement.ts) at the moment each
 * trigger fires, rather than cached at mount, so the copy's "don't lose this
 * SOP" framing is never shown to someone with no SOP in progress.
 *
 * Re-armed on every fresh generation (DRAFT_STORED_EVENT): a visitor who
 * generates a second draft this session — e.g. after "Start Over" — gets
 * live listeners again, including overriding an earlier dismiss/submit in
 * the same session, so testing (and real repeat use) isn't permanently
 * silenced by the first draft's outcome. Only a live Supabase session
 * (an existing user landed on /try directly) suppresses it outright — that,
 * and landing on this exact page load via the popup's own "link back" email
 * (?draft=<lead id>), since a visitor who already gave an email and already
 * has the draft back has nothing left to be asked for on this visit.
 *
 * Copy variant is assigned once per browser and stored, so a visitor who
 * triggers the popup across multiple /try sessions sees consistent copy and
 * the stored variant stays meaningful for comparing conversion rates.
 */

const LEAD_KEY = "sendabrief:popup-lead";
const SNOOZE_KEY = "sendabrief:popup-snooze-until";
const VARIANT_KEY = "sendabrief:popup-variant";
const SNOOZE_DAYS = 14;
/** Minimum time after a draft appears before either trigger is allowed to fire. */
const ARM_DELAY_MS = 8000;
/** id of the FAQ section in src/app/try/page.tsx — see the scroll-trigger comment above. */
const FAQ_SECTION_ID = "try-faq";
/** How much of the FAQ section must be on-screen to count as "scrolled into it". */
const FAQ_VISIBILITY_THRESHOLD = 0.2;

type Variant = "save_link" | "unlock_unlimited";

const COPY: Record<
  Variant,
  { headline: string; subhead: string; cta: string; decline: string }
> = {
  save_link: {
    headline: "Don't lose this SOP",
    subhead:
      "We'll email you a link back to this draft, plus a short guide on turning it into a process your team actually follows. No spam.",
    cta: "Email Me the Link",
    decline: "No thanks, I'll keep going",
  },
  unlock_unlimited: {
    headline: "Free accounts save 5 SOPs and keep them current. Pro saves unlimited.",
    subhead:
      "We'll email you a link back to this draft, so it's not gone if you close the tab. No spam.",
    cta: "Email Me the Link",
    decline: "Maybe later",
  },
};

function readVariant(): Variant {
  try {
    const stored = window.localStorage.getItem(VARIANT_KEY);
    if (stored === "save_link" || stored === "unlock_unlimited") return stored;
    const assigned: Variant = Math.random() < 0.5 ? "save_link" : "unlock_unlimited";
    window.localStorage.setItem(VARIANT_KEY, assigned);
    return assigned;
  } catch {
    return "save_link";
  }
}

function isSuppressed(): boolean {
  try {
    if (window.localStorage.getItem(LEAD_KEY) === "captured") return true;
    const snoozeUntil = window.localStorage.getItem(SNOOZE_KEY);
    if (snoozeUntil && Date.now() < Number(snoozeUntil)) return true;
    return false;
  } catch {
    // Storage blocked (private browsing): fail open rather than never showing.
    return false;
  }
}

function snooze(): void {
  try {
    const until = Date.now() + SNOOZE_DAYS * 24 * 60 * 60 * 1000;
    window.localStorage.setItem(SNOOZE_KEY, String(until));
  } catch {
    // Nothing to do — worst case it can show again this session.
  }
}

function markCaptured(): void {
  try {
    window.localStorage.setItem(LEAD_KEY, "captured");
  } catch {
    // Non-fatal: the server-side rate limit still stops repeat submissions.
  }
}

type Stage = "email" | "submitting" | "success" | "error";

export function ConversionPopup(): JSX.Element | null {
  const [visible, setVisible] = useState(false);
  const [trigger, setTrigger] = useState<PopupTrigger | null>(null);
  const [variant, setVariant] = useState<Variant | null>(null);
  const [stage, setStage] = useState<Stage>("email");
  const [email, setEmail] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const firedRef = useRef(false);
  const modalRef = useRef<HTMLDivElement | null>(null);

  // Landed via the popup's own "link back" email (?draft=<lead id> — see
  // capture-popup-lead.ts / get-popup-lead-draft.ts): they already gave an
  // email and already got a draft back, so asking again on this same visit
  // is pure annoyance. Scoped to this page load only — a fresh /try visit
  // without the param goes through the normal triggers again.
  const cameFromEmailLink = useSearchParams().get("draft") !== null;

  const open = useCallback((firedBy: PopupTrigger) => {
    if (firedRef.current) return;
    firedRef.current = true;
    const v = readVariant();
    setVariant(v);
    setTrigger(firedBy);
    setVisible(true);
    trackPopupShown(v, firedBy);
  }, []);

  // Attaches the mouseleave + FAQ-scroll listeners and returns a cleanup fn.
  // Pulled out into its own function so a fresh draft can re-attach a live
  // set of listeners, not just reset a flag: if isSuppressed() bailed out
  // the *first* time (an earlier dismiss this session set a 14-day snooze,
  // or a lead was already captured), no listeners existed at all, and
  // resetting firedRef alone would have nothing to trigger. skipSuppressionCheck
  // is true only on the draft-triggered re-arm — a fresh generation is
  // itself a strong enough "still interested, still testing this" signal to
  // override a snooze/capture from earlier in the same session. The
  // logged-in check always applies regardless.
  const armListeners = useCallback(
    (skipSuppressionCheck: boolean): (() => void) | undefined => {
      if (!skipSuppressionCheck && isSuppressed()) return undefined;

      let cancelled = false;
      let armed = false;
      const armTimer = window.setTimeout(() => {
        armed = true;
      }, ARM_DELAY_MS);

      // Desktop-only signal: a touch device has no mouse to leave through the
      // top of the viewport, so this listener is harmless dead weight there
      // rather than a false trigger.
      function onMouseLeave(e: MouseEvent): void {
        if (!armed || firedRef.current || !hasActiveDraft()) return;
        if (e.clientY <= 0) {
          open("exit_intent");
        }
      }

      document.addEventListener("mouseleave", onMouseLeave);

      // FAQ section may not exist yet on first paint (unlikely on this page,
      // but defensive) — re-queried lazily rather than failing silently.
      const faqEl = document.getElementById(FAQ_SECTION_ID);
      let observer: IntersectionObserver | null = null;
      if (faqEl) {
        observer = new IntersectionObserver(
          (entries) => {
            if (!armed || firedRef.current || !hasActiveDraft()) return;
            if (entries.some((entry) => entry.isIntersecting)) {
              open("scroll");
            }
          },
          { threshold: FAQ_VISIBILITY_THRESHOLD }
        );
        observer.observe(faqEl);
      }

      const supabase = createClient();
      void supabase.auth.getSession().then(({ data }) => {
        if (!cancelled && data.session) {
          // existing user — undo the listeners just attached, never show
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
    },
    [open]
  );

  useEffect(() => {
    if (cameFromEmailLink) return;
    const cleanup = armListeners(false);
    return () => cleanup?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-arms on every fresh generation, so a visitor who makes a second draft
  // this session (e.g. after "Start Over") gets prompted again instead of
  // the popup staying spent from the first one — including when the first
  // draft's popup was dismissed (snoozed) or submitted (captured) already.
  useEffect(() => {
    if (cameFromEmailLink) return;
    let cleanup: (() => void) | undefined;
    function onDraftStored(): void {
      cleanup?.();
      firedRef.current = false;
      setVisible(false);
      setStage("email");
      setEmail("");
      setErrorMessage(null);
      cleanup = armListeners(true);
    }
    window.addEventListener(DRAFT_STORED_EVENT, onDraftStored);
    return () => {
      window.removeEventListener(DRAFT_STORED_EVENT, onDraftStored);
      cleanup?.();
    };
  }, [armListeners, cameFromEmailLink]);

  // Keeps Tab from leaving the modal while it's open, per the popups skill's
  // accessibility rule ("focus trap while open") — otherwise a keyboard user
  // tabs straight into the page behind the overlay.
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
    if (variant && trigger) trackPopupDismissed(variant, trigger);
    snooze();
    setVisible(false);
  }

  async function handleSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!variant || !trigger) return;
    setStage("submitting");
    setErrorMessage(null);
    const result = await capturePopupLead(email, variant, trigger, readStoredDraft());
    if (!result.ok) {
      setStage("error");
      setErrorMessage(result.error ?? "Something went wrong.");
      return;
    }
    markCaptured();
    trackPopupEmailSubmitted(variant, trigger);
    setStage("success");
  }

  function handleSignupClick(): void {
    if (variant) trackPopupSignupClicked(variant);
  }

  if (!visible || !variant) return null;
  const copy = COPY[variant];

  return (
    <div className={styles.overlay} onClick={dismiss} role="presentation">
      <div
        ref={modalRef}
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="popup-headline"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className={styles.close}
          onClick={dismiss}
          aria-label="Close"
        >
          <X />
        </button>

        {stage === "success" ? (
          <div className={styles.body}>
            <h2 id="popup-headline" className={styles.headline}>
              Check your inbox
            </h2>
            <p className={styles.subhead}>
              We sent the link. Ready to claim your free account now so this SOP
              is actually saved?
            </p>
            <Button asChild size="lg" className={styles.submit} onClick={handleSignupClick}>
              <Link href="/signup">Create My Free Account</Link>
            </Button>
            <button type="button" className={styles.decline} onClick={dismiss}>
              I&rsquo;ll do it later
            </button>
          </div>
        ) : (
          <form className={styles.body} onSubmit={handleSubmit}>
            <h2 id="popup-headline" className={styles.headline}>
              {copy.headline}
            </h2>
            <p className={styles.subhead}>{copy.subhead}</p>

            <Input
              type="email"
              required
              autoFocus
              placeholder="you@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={stage === "submitting"}
              aria-label="Email address"
            />
            {stage === "error" && errorMessage && (
              <p className={styles.error}>{errorMessage}</p>
            )}

            <p className={styles.privacy}>
              One email, no spam. See our{" "}
              <Link href="/privacy" target="_blank" rel="noopener noreferrer">
                privacy policy
              </Link>
              .
            </p>

            <Button
              type="submit"
              size="lg"
              className={styles.submit}
              disabled={stage === "submitting"}
            >
              {stage === "submitting" ? "Sending…" : copy.cta}
            </Button>
            <button type="button" className={styles.decline} onClick={dismiss}>
              {copy.decline}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
