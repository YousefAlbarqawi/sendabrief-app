"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { LogOut, ChevronDown, Menu } from "lucide-react";
import { signOut } from "@/app/actions/auth";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { displayName, displayInitials } from "@/lib/display-name";
import styles from "./DashboardHeader.module.css";

interface DashboardHeaderProps {
  userEmail: string;
  /** Mobile hamburger toggle, provided by DashboardShell */
  onMenuToggle?: () => void;
  /** Null for accounts created before the signup name field. */
  userName?: string | null;
}

export function DashboardHeader({ userEmail, userName, onMenuToggle }: DashboardHeaderProps): JSX.Element {
  const router = useRouter();

  const handleSignOut = useCallback(async () => {
    await signOut();
    router.push("/login");
    router.refresh();
  }, [router]);

  const initials = displayInitials(userName, userEmail);
  const username = displayName(userName, userEmail);

  return (
    <header className={styles.header}>
      <div className={styles.left}>
        {/* Hamburger, mobile only */}
        {onMenuToggle && (
          <button
            className={styles.menuBtn}
            onClick={onMenuToggle}
            aria-label="Open navigation menu"
          >
            <Menu className={styles.menuIcon} />
          </button>
        )}
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button aria-label="User menu" className={styles.trigger}>
            <div className={styles.avatar}>{initials}</div>
            <span className={styles.username}>{username}</span>
            <ChevronDown className={styles.chevron} />
          </button>
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end" className={styles.dropdownWidth}>
          <DropdownMenuLabel>
            <div className={styles.dropdownUserInfo}>
              <div className={styles.dropdownAvatar}>{initials}</div>
              <div className={styles.dropdownMeta}>
                <span className={styles.dropdownName}>{username}</span>
                <span className={styles.dropdownEmail}>{userEmail}</span>
              </div>
            </div>
          </DropdownMenuLabel>

          <DropdownMenuSeparator />

          <DropdownMenuItem destructive onSelect={handleSignOut} style={{ cursor: "pointer" }}>
            <LogOut style={{ width: "1rem", height: "1rem", flexShrink: 0 }} />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
