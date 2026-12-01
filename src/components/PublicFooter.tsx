import Image from "next/image";
import Link from "next/link";
import styles from "./PublicFooter.module.css";
import { TrackedCtaLink } from "@/components/TrackedCtaLink";
import { CHROME_STORE_URL } from "@/lib/chrome-extension";

export function PublicFooter(): JSX.Element {
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <div className={styles.brand}>
          <Link href="/" className={styles.logo}>
            <Image
              src="/logo.png"
              alt="Sendabrief logo"
              width={38}
              height={30}
              style={{ objectFit: "contain" }}
            />
            <span className={styles.wordmark}>Sendabrief</span>
          </Link>
          <p className={styles.tagline}>
            Where your SOPs get written, approved, and kept current.
          </p>
          {/*
            Reciprocal badge. Startup Fame's free "Verified" listing requires the
            badge to be live on this site before they review and publish. Plain
            <img> rather than next/image: the asset is on their origin, and
            adding a remotePattern for one footer badge is not worth the config.
            Explicit width/height keep it out of the CLS budget.
          */}
          <a
            href="https://startupfa.me/s/sendabrief?utm_source=sendabrief.com"
            target="_blank"
            rel="noopener noreferrer"
            className={styles.badge}
          >
            <img
              src="https://startupfa.me/badges/featured-badge-small.webp"
              alt="Sendabrief - Featured on Startup Fame"
              width={224}
              height={36}
              loading="lazy"
            />
          </a>
        </div>

        <nav className={styles.links}>
          <div className={styles.linkGroup}>
            <span className={styles.groupLabel}>Product</span>
            <TrackedCtaLink href="/try" location="footer" className={styles.link}>Try it free</TrackedCtaLink>
            <Link href="/pricing" className={styles.link}>Pricing</Link>
            <Link href="/solutions" className={styles.link}>How it works</Link>
            <Link href="/why-sendabrief" className={styles.link}>Why Sendabrief</Link>
            <a
              href={CHROME_STORE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.link}
            >
              Chrome extension
            </a>
            <Link href="/alternatives" className={styles.link}>Compare</Link>
            <Link href="/industries" className={styles.link}>Industries</Link>
            <Link href="/tools" className={styles.link}>Free tools</Link>
            <Link href="/templates" className={styles.link}>Free templates</Link>
            <Link href="/blog" className={styles.link}>Writing</Link>
            <Link href="/docs" className={styles.link}>Docs</Link>
            <Link href="/about" className={styles.link}>About</Link>
            <Link href="/what-changed" className={styles.link}>What changed</Link>
            <Link href="/signup" className={styles.link}>Sign up</Link>
            <Link href="/login" className={styles.link}>Log in</Link>
          </div>
          <div className={styles.linkGroup}>
            <span className={styles.groupLabel}>Legal</span>
            <Link href="/terms" className={styles.link}>Terms of Service</Link>
            <Link href="/privacy" className={styles.link}>Privacy Policy</Link>
            <Link href="/refund" className={styles.link}>Refund Policy</Link>
          </div>
          <div className={styles.linkGroup}>
            <span className={styles.groupLabel}>Support</span>
            <a href="mailto:support@sendabrief.com" className={styles.link}>
              support@sendabrief.com
            </a>
          </div>
        </nav>
      </div>

      <div className={styles.bottom}>
        <p>© {new Date().getFullYear()} Sendabrief. All rights reserved.</p>
        <p>Payments processed by <a href="https://lemonsqueezy.com" target="_blank" rel="noopener noreferrer">Lemon Squeezy</a>.</p>
      </div>
    </footer>
  );
}
