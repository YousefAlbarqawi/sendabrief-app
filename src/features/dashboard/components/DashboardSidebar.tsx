"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, FileText, Users, Settings, HelpCircle, X, PanelLeftClose, PanelLeftOpen, ShieldCheck } from "lucide-react";
import type { PlanTier } from "@/types/supabase";
import { getPlanLimits } from "@/lib/plan-gates";
import { LockIcon } from "@/components/UpgradePrompt";
import styles from "./DashboardSidebar.module.css";

interface NavItem {
  label: string;
  href: string;
  /** Prefix used to decide the active-tab highlight; falls back to href. */
  matchPrefix?: string;
  icon: React.ElementType;
  /** Reachable, but its contents need a plan the workspace isn't on. */
  locked?: boolean;
}

function buildNavItems(teamHref: string, plan: PlanTier, isAdmin: boolean): NavItem[] {
  return [
    { label: "Dashboard", href: "/dashboard",          icon: LayoutDashboard },
    { label: "SOPs",      href: "/dashboard/sops",     icon: FileText },
    // Shown on every plan. On Free the Team area is a locked preview of what
    // Pro adds (see dashboard/team/page.tsx), so hiding the nav item would
    // hide the pitch. The lock glyph marks it before the click.
    { label: "Team", href: teamHref, matchPrefix: "/dashboard/team", icon: Users, locked: !getPlanLimits(plan).teams },
    { label: "Settings",  href: "/dashboard/settings", icon: Settings },
    // Hiding this tab is presentation, not access control. Every admin route
    // checks isAdmin() server-side before it queries anything, so a non-admin
    // who guesses the URL is redirected regardless of what the sidebar shows.
    // The flag is computed in the dashboard layout on the server and passed down
    // as a boolean, so no admin email reaches the client bundle.
    ...(isAdmin
      ? [{ label: "Admin", href: "/dashboard/admin", matchPrefix: "/dashboard/admin", icon: ShieldCheck }]
      : []),
  ];
}

const PLAN_LABELS: Record<PlanTier, string> = {
  free: "Free",
  pro: "Sendabrief Pro",
};

interface DashboardSidebarProps {
  plan: PlanTier;
  /** Shows the Admin tab. Presentation only; the routes gate themselves. */
  isAdmin?: boolean;
  /** Where the "Team" nav tab should link. */
  teamHref: string;
  /** Mobile drawer open state, provided by DashboardShell */
  mobileOpen?: boolean;
  /** Close the mobile drawer */
  onClose?: () => void;
  /** Desktop icon-rail collapsed state, provided by DashboardShell */
  collapsed?: boolean;
  /** Toggle the desktop collapsed state */
  onCollapseToggle?: () => void;
}

const ANIM_DURATION = 250; // ms, must match CSS

export function DashboardSidebar({
  plan,
  isAdmin = false,
  teamHref,
  mobileOpen = false,
  onClose,
  collapsed = false,
  onCollapseToggle,
}: DashboardSidebarProps): JSX.Element {
  const pathname = usePathname();
  const [isClosing, setIsClosing] = useState(false);

  const handleClose = useCallback(() => {
    if (!onClose) return;
    setIsClosing(true);
    setTimeout(() => {
      setIsClosing(false);
      onClose();
    }, ANIM_DURATION);
  }, [onClose]);

  // Close drawer on route change
  useEffect(() => {
    if (!mobileOpen) return;
    handleClose();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // Close on Escape
  useEffect(() => {
    if (!mobileOpen) return;
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") handleClose(); };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [mobileOpen, handleClose]);

  const renderSidebar = (isCollapsed: boolean, showCollapseToggle: boolean) => (
    <aside className={`${styles.aside} ${isCollapsed ? styles.asideCollapsed : ""}`}>
      <div className={styles.logoArea}>
        <Link href="/dashboard" className={styles.logoLink} onClick={handleClose}>
          <Image src="/logo.png" alt="" width={70} height={56} style={{ objectFit: "contain", flexShrink: 0 }} priority />
          {!isCollapsed && <span className={styles.wordmark}>Sendabrief</span>}
        </Link>
        {onClose && (
          <button
            className={styles.closeBtn}
            onClick={handleClose}
            aria-label="Close menu"
          >
            <X className={styles.closeIcon} />
          </button>
        )}
      </div>

      {showCollapseToggle && onCollapseToggle && (
        <div className={styles.toggleArea}>
          <button
            className={styles.toggleBtn}
            onClick={onCollapseToggle}
            aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {isCollapsed ? (
              <PanelLeftOpen className={styles.navIcon} />
            ) : (
              <PanelLeftClose className={styles.navIcon} />
            )}
            {!isCollapsed && "Collapse"}
          </button>
        </div>
      )}

      <nav className={styles.nav}>
        {buildNavItems(teamHref, plan, isAdmin).map(({ label, href, matchPrefix, icon: Icon, locked }) => {
          const prefix = matchPrefix ?? href;
          const isActive =
            prefix === "/dashboard" ? pathname === "/dashboard" : pathname.startsWith(prefix);
          return (
            <Link
              key={href}
              href={href}
              className={`${styles.navLink} ${isActive ? styles.navLinkActive : ""}`}
              onClick={handleClose}
              title={isCollapsed ? label : undefined}
            >
              <Icon className={styles.navIcon} />
              {!isCollapsed && label}
              {!isCollapsed && locked && (
                <span className={styles.navLock} aria-label="Sendabrief Pro feature">
                  <LockIcon size={12} />
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className={styles.helpArea}>
        <a
          href="mailto:support@sendabrief.com"
          className={styles.helpLink}
          title={isCollapsed ? "Help & Support" : undefined}
        >
          <HelpCircle className={styles.navIcon} />
          {!isCollapsed && <>Help &amp; Support</>}
        </a>
      </div>

      {!isCollapsed && (
        <div className={styles.planCard}>
          <div className={styles.planInner}>
            <div className={styles.planTitle}>
              <span className={`${styles.planBadge} ${styles[`badge_${plan}`]}`}>
                {PLAN_LABELS[plan]}
              </span>
            </div>
            {plan === "free" && (
              <p className={styles.planDesc}>
                Upgrade to unlock unlimited SOPs and team collaboration.{" "}
                <Link href="/dashboard/settings/billing" className={styles.planLink} onClick={handleClose}>
                  Upgrade now
                </Link>
              </p>
            )}
            {plan !== "free" && (
              <p className={styles.planDesc}>
                <Link href="/dashboard/settings/billing" className={styles.planLink} onClick={handleClose}>
                  Manage billing
                </Link>
              </p>
            )}
          </div>
        </div>
      )}
    </aside>
  );

  return (
    <>
      {/* Desktop sidebar, always visible ≥768px */}
      <div className={`${styles.desktopWrapper} ${collapsed ? styles.desktopWrapperCollapsed : ""}`}>
        {renderSidebar(collapsed, true)}
      </div>

      {/* Mobile drawer, slide in/out from left */}
      {(mobileOpen || isClosing) && (
        <>
          {/* Backdrop */}
          <div
            className={`${styles.backdrop} ${isClosing ? styles.backdropClosing : ""}`}
            onClick={handleClose}
            aria-hidden="true"
          />
          {/* Drawer */}
          <div className={`${styles.drawer} ${isClosing ? styles.drawerClosing : ""}`}>
            {renderSidebar(false, false)}
          </div>
        </>
      )}
    </>
  );
}
