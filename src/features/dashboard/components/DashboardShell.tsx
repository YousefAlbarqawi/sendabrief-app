"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import Image from "next/image";
import { DashboardSidebar } from "./DashboardSidebar";
import { DashboardHeader } from "./DashboardHeader";
import { ExtensionConnectionProvider } from "@/features/sop-generator/hooks/ExtensionConnectionProvider";
import type { PlanTier } from "@/types/supabase";
import styles from "./DashboardShell.module.css";

interface DashboardShellProps {
  plan: PlanTier;
  userEmail: string;
  /** Null for accounts created before the signup name field. */
  userName?: string | null;
  /** Computed on the server in the dashboard layout. Controls the Admin tab. */
  isAdmin?: boolean;
  /** Where the "Team" nav tab should link - a team-scoped member's own team page, or the teams list. */
  teamHref: string;
  children: React.ReactNode;
}

const SIDEBAR_COLLAPSED_KEY = "sidebar-collapsed";

/**
 * Routes that render without the dashboard chrome.
 *
 * Onboarding asks for one decision per screen, and the sidebar argues with
 * that: it offers five destinations, a collapse control, and an upgrade card,
 * to someone who has not yet made a single SOP and has nothing to navigate
 * between. The nav is also misleading at that moment, since every tab leads
 * to an empty version of itself.
 *
 * Done here rather than by moving the route out of /dashboard, because the
 * URL is referenced by the resume card, the /claim redirect, the signup
 * redirect, and two emails. A layout concern should not force a URL change.
 */
const FOCUSED_ROUTES = ["/dashboard/welcome"];

/**
 * The creation routes are focused too, but only while onboarding is driving
 * them (`?onboarding=1`).
 *
 * Onboarding hands off to the real `/dashboard/sops/new/*` pages, so without
 * this the sidebar reappears the moment generation starts, one click from
 * Settings, while an unsaved draft is on screen. The draft editor does keep a
 * localStorage recovery copy, so a stray click is not actually destructive,
 * but "your work is probably still there when you come back" is not a good
 * enough reason to put five exits next to someone's first SOP.
 *
 * Once the SOP is saved the destination is `/dashboard/sops/[id]`, which is
 * not in this set, so the chrome comes back exactly when onboarding ends.
 */
const FOCUSED_WHEN_ONBOARDING = "/dashboard/sops/new";

export function DashboardShell({
  plan,
  userEmail,
  userName,
  isAdmin = false,
  teamHref,
  children,
}: DashboardShellProps): JSX.Element {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const focused =
    FOCUSED_ROUTES.includes(pathname) ||
    (pathname.startsWith(FOCUSED_WHEN_ONBOARDING) && searchParams.get("onboarding") === "1");

  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  /**
   * Sends the content pane back to the top on every route change.
   *
   * The dashboard scrolls inside `.main`, not on the document: the shell is a
   * viewport-height clipping box, so the window has nothing to scroll.
   * The App Router's scroll handling acts on the document, which here is
   * already at the top and never moves, so `.main` kept whatever offset the
   * previous page left behind. Navigating from a long page to a shorter one
   * therefore landed mid-page, or, once the browser clamped the offset to the
   * new maximum, on a screen of the bottom padding with the content above the
   * viewport: the blank band that goes away the moment you scroll.
   *
   * Anchored navigations are left alone, since jumping to the top is the exact
   * opposite of what a link to a fragment was asking for.
   */
  const mainRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (window.location.hash) return;
    mainRef.current?.scrollTo({ top: 0, behavior: "auto" });
  }, [pathname]);

  useEffect(() => {
    setCollapsed(localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "true");
  }, []);

  const handleToggle = useCallback(() => setMobileOpen((v) => !v), []);
  const handleClose  = useCallback(() => setMobileOpen(false), []);
  const handleCollapseToggle = useCallback(() => {
    setCollapsed((v) => {
      const next = !v;
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
      return next;
    });
  }, []);

  if (focused) {
    return (
      <ExtensionConnectionProvider>
        <div className={styles.focusedShell}>
          {/* Wordmark only. Not a link: the single most likely misclick here
              is someone tapping the logo out of habit and landing on an empty
              dashboard, which is the one place onboarding is trying to stop
              them reaching before they have anything in it. The flow's own
              skip link is the deliberate way out. */}
          <div className={styles.focusedBar}>
            <Image
              src="/logo.png"
              alt=""
              width={70}
              height={56}
              style={{ objectFit: "contain", flexShrink: 0 }}
              priority
            />
            <span className={styles.focusedWordmark}>Sendabrief</span>
          </div>
          <main className={styles.focusedMain}>{children}</main>
        </div>
      </ExtensionConnectionProvider>
    );
  }

  return (
    <ExtensionConnectionProvider>
      <div className={styles.shell}>
        <DashboardSidebar
          plan={plan}
          isAdmin={isAdmin}
          teamHref={teamHref}
          mobileOpen={mobileOpen}
          onClose={handleClose}
          collapsed={collapsed}
          onCollapseToggle={handleCollapseToggle}
        />

        <div className={styles.right}>
          <DashboardHeader
            userEmail={userEmail}
            userName={userName}
            onMenuToggle={handleToggle}
          />
          <main className={styles.main} ref={mainRef}>
            {children}
          </main>
        </div>
      </div>
    </ExtensionConnectionProvider>
  );
}
