"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, useCallback, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { trackCtaClick } from "@/lib/analytics";
import styles from "./PublicNav.module.css";

export function PublicNavClient(): JSX.Element {
  const [open, setOpen] = useState(false);

  /**
   * Resolved in the browser rather than passed down from the server, so that
   * every page carrying this nav stays statically renderable. See PublicNav
   * for why that matters.
   *
   * `getSession` reads the session straight out of the auth cookie that
   * @supabase/ssr writes, so the usual case costs no network request. An
   * expired access token is the exception: that triggers a refresh call, and
   * the nav simply stays logged-out until it returns. Starting at `false`
   * means the prerendered HTML and the first client render agree, which keeps
   * hydration quiet.
   */
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  useEffect(() => {
    let active = true;

    createClient()
      .auth.getSession()
      .then(({ data: { session } }) => {
        if (active) setIsLoggedIn(!!session?.user);
      })
      .catch(() => {
        // A failed session lookup just means the logged-out nav stays up.
        // There is nothing useful to tell a marketing visitor about it.
      });

    return () => {
      active = false;
    };
  }, []);

  const toggle = useCallback(() => setOpen((v) => !v), []);
  const close = useCallback(() => setOpen(false), []);

  return (
    <header className={styles.nav}>
      <div className={styles.inner}>
        <Link href="/" className={styles.logo} onClick={close}>
          <Image
            src="/logo.png"
            alt="Sendabrief logo"
            width={56}
            height={44}
            style={{ objectFit: "contain" }}
            priority
          />
          <span className={styles.wordmark}>Sendabrief</span>
        </Link>

        {/* Desktop nav */}
        <nav className={styles.links}>
          <Link href="/solutions" className={styles.link}>How it works</Link>
          <Link href="/why-sendabrief" className={styles.link}>Why Sendabrief</Link>
          <Link href="/templates" className={styles.link}>Templates</Link>
          <Link href="/tools" className={styles.link}>Free tools</Link>
          <Link href="/pricing" className={styles.link}>Pricing</Link>
          {isLoggedIn ? (
            <Button asChild size="sm">
              <Link href="/dashboard">Go to dashboard</Link>
            </Button>
          ) : (
            <>
              <Link href="/login" className={styles.link}>Log in</Link>
              <Button asChild size="sm">
                <Link href="/try" onClick={() => trackCtaClick("nav-desktop", "/try")}>
                  Try it free
                </Link>
              </Button>
            </>
          )}
        </nav>

        {/* Hamburger button, mobile only */}
        <button
          className={styles.hamburger}
          onClick={toggle}
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
        >
          <span className={`${styles.bar} ${open ? styles.barTop : ""}`} />
          <span className={`${styles.bar} ${open ? styles.barMid : ""}`} />
          <span className={`${styles.bar} ${open ? styles.barBot : ""}`} />
        </button>
      </div>

      {/* Mobile drawer */}
      {open && (
        <nav className={styles.drawer}>
          <Link href="/solutions" className={styles.drawerLink} onClick={close}>How it works</Link>
          <Link href="/why-sendabrief" className={styles.drawerLink} onClick={close}>Why Sendabrief</Link>
          <Link href="/templates" className={styles.drawerLink} onClick={close}>Templates</Link>
          <Link href="/tools" className={styles.drawerLink} onClick={close}>Free tools</Link>
          <Link href="/pricing" className={styles.drawerLink} onClick={close}>Pricing</Link>
          {isLoggedIn ? (
            <div className={styles.drawerCta}>
              <Button asChild size="sm" className="w-full">
                <Link href="/dashboard" onClick={close}>Go to dashboard</Link>
              </Button>
            </div>
          ) : (
            <>
              <Link href="/login" className={styles.drawerLink} onClick={close}>Log in</Link>
              <div className={styles.drawerCta}>
                <Button asChild size="sm" className="w-full">
                  <Link
                    href="/try"
                    onClick={() => {
                      trackCtaClick("nav-mobile", "/try");
                      close();
                    }}
                  >
                    Try it free
                  </Link>
                </Button>
              </div>
            </>
          )}
        </nav>
      )}
    </header>
  );
}
