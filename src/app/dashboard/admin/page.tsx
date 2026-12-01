import Link from "next/link";
import { redirect } from "next/navigation";
import type { JSX } from "react";
import type { Metadata } from "next";
import { isAdmin } from "@/lib/require-admin";
import styles from "./admin.module.css";

export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
};

/**
 * Admin index.
 *
 * Exists because the admin routes had no entry point: they were reachable only
 * by typing the URL, so the analytics panel was effectively hidden from the one
 * person meant to read it. The sidebar now shows an Admin tab for admins and it
 * lands here.
 *
 * The gate is checked here before anything renders, exactly as on the pages it
 * links to. A hidden sidebar tab is presentation; this is the access control.
 * Redirecting to /dashboard rather than rendering a forbidden page keeps the
 * existence of the area unconfirmed for a signed-in non-admin.
 *
 * `/admin` redirects here (see next.config.mjs) so the short URL works when
 * typed, while the canonical location stays inside the dashboard shell where the
 * sidebar and header are.
 */

interface AdminLink {
  readonly href: string;
  readonly title: string;
  readonly description: string;
}

const SECTIONS: ReadonlyArray<{
  readonly heading: string;
  readonly links: ReadonlyArray<AdminLink>;
}> = [
  {
    heading: "Measurement",
    links: [
      {
        href: "/dashboard/admin/analytics",
        title: "Analytics",
        description:
          "Funnel, activation, input mix, and product usage from the database, plus traffic and behaviour from PostHog and Vercel. Every number is explained underneath it.",
      },
    ],
  },
  {
    heading: "Billing",
    links: [
      {
        href: "/dashboard/admin/promo-codes",
        title: "Promo codes",
        description:
          "Create and revoke codes that grant Pro without a subscription. Worth remembering when reading revenue: these are why the Pro count and the paying count differ.",
      },
    ],
  },
];

/** Tools that live outside the app, collected here so they are one click away. */
const EXTERNAL: ReadonlyArray<AdminLink> = [
  {
    href: "https://search.google.com/search-console?resource_id=sc-domain%3Asendabrief.com",
    title: "Google Search Console",
    description: "Queries, impressions, indexing status, Core Web Vitals.",
  },
  {
    href: "https://www.bing.com/webmasters/home?siteUrl=https://sendabrief.com",
    title: "Bing Webmaster Tools",
    description:
      "Keyword research with real search volumes, which Search Console does not provide. Also Site Scan and IndexNow.",
  },
  {
    href: "https://eu.posthog.com/replay",
    title: "PostHog session replays",
    description:
      "Consented visitors only, and never on this dashboard or on anything shared with a customer.",
  },
  {
    href: "https://vercel.com/yousefalkhatib01-8509s-projects/sendabrief/analytics",
    title: "Vercel Analytics",
    description:
      "Counts every visitor including those who declined consent, so it is the right cross-check on PostHog.",
  },
];

async function AdminIndex(): Promise<JSX.Element> {
  if (!(await isAdmin())) redirect("/dashboard");

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>Admin</h1>
        <p className={styles.subtitle}>
          Everything here is visible only to admin accounts and is excluded from
          search indexing.
        </p>
      </header>

      {SECTIONS.map((section) => (
        <section key={section.heading} className={styles.section}>
          <h2 className={styles.sectionTitle}>{section.heading}</h2>
          <div className={styles.grid}>
            {section.links.map((link) => (
              <Link key={link.href} href={link.href} className={styles.card}>
                <span className={styles.cardTitle}>{link.title}</span>
                <span className={styles.cardText}>{link.description}</span>
              </Link>
            ))}
          </div>
        </section>
      ))}

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>External tools</h2>
        <div className={styles.grid}>
          {EXTERNAL.map((link) => (
            <a
              key={link.href}
              href={link.href}
              target="_blank"
              rel="noreferrer noopener"
              className={styles.card}
            >
              <span className={styles.cardTitle}>
                {link.title}
                <span className={styles.ext} aria-hidden="true">
                  {" "}
                  ↗
                </span>
              </span>
              <span className={styles.cardText}>{link.description}</span>
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}

export default AdminIndex;
