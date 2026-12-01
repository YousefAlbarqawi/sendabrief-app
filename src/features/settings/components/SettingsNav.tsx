"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { PlanTier } from "@/types/supabase";
import styles from "./SettingsNav.module.css";

interface SettingsNavProps {
  isOwnerOrAdmin: boolean;
  canUseApi: boolean;
  canShareWithClients: boolean;
  plan: PlanTier;
}

export function SettingsNav({ isOwnerOrAdmin, canUseApi, canShareWithClients, plan }: SettingsNavProps): JSX.Element {
  const pathname = usePathname();
  const isPro = plan === "pro";

  const navItems = [
    { label: "Account", href: "/dashboard/settings", show: true },
    { label: "Billing", href: "/dashboard/settings/billing", show: isOwnerOrAdmin },
    { label: "API", href: "/dashboard/settings/api", show: isPro && (isOwnerOrAdmin || canUseApi) },
    { label: "Webhooks", href: "/dashboard/settings/webhooks", show: isPro && (isOwnerOrAdmin || canUseApi) },
    {
      label: "Client sharing",
      href: "/dashboard/settings/client-sharing",
      // Visible on every plan, unlike API and Webhooks: the client portal is a
      // feature an agency on Free would want and never otherwise discover. The
      // page itself renders its own locked state, and createClientToken is
      // server-gated either way.
      show: isOwnerOrAdmin || canShareWithClients,
    },
  ].filter((item) => item.show);

  return (
    <nav className={styles.nav} aria-label="Settings navigation">
      {navItems.map(({ label, href }) => {
        const isActive =
          href === "/dashboard/settings"
            ? pathname === "/dashboard/settings"
            : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className={`${styles.tab} ${isActive ? styles.tabActive : ""}`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
