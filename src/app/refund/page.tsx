import Link from "next/link";
import type { Metadata } from "next";
import { PublicNav } from "@/components/PublicNav";
import { PublicFooter } from "@/components/PublicFooter";
import styles from "../legal.module.css";

export const metadata: Metadata = {
  title: "Refund Policy",
  description:
    "Sendabrief Pro comes with a 14-day free trial, so you can evaluate it before you're ever charged. Read our full refund policy.",
  alternates: {
    canonical: "https://sendabrief.com/refund",
  },
  openGraph: {
    title: "Refund Policy | Sendabrief",
    description: "A 14-day free trial on Sendabrief Pro, so you're never charged before you're ready.",
    url: "https://sendabrief.com/refund",
    // Next.js replaces the whole `openGraph` object rather than merging it, so
    // `images` has to be restated here or the page ships with no og:image at
    // all. Points at the root card since this page has no bespoke one.
    images: ["/opengraph-image"],
  },
  // Indexed and followed. `follow: false` here told crawlers to ignore the
  // internal links out of this page, which is not something a legal page needs.
  robots: {
    index: true,
    follow: true,
  },
};

export default function RefundPage(): JSX.Element {
  return (
    <>
      <PublicNav />
      <main className={styles.page}>
        <div className={styles.container}>
          <Link href="/" className={styles.back}>← Back to home</Link>

          <div className={styles.header}>
            <h1 className={styles.title}>Refund Policy</h1>
            <p className={styles.updated}>Last updated: August 15, 2026</p>
          </div>

          <div className={styles.body}>
            <div className={styles.section}>
              <h2>What You&apos;re Buying</h2>
              <p>
                Sendabrief has two plans. <strong>Free</strong> costs nothing, needs no card, and
                is limited to 5 SOPs and 1 member, with scheduled review cycles included. <strong>Sendabrief Pro</strong> is $49 per month
                with no per-seat fees, includes unlimited SOPs and members, and renews monthly until
                you cancel.
              </p>
            </div>

            <div className={styles.section}>
              <h2>14-Day Free Trial</h2>
              <p>
                Sendabrief Pro comes with a <strong>14-day free trial</strong> with full access to
                every Pro feature. A card is required to start the trial, but you are not charged
                until the trial ends. Cancel any time before then from your{" "}
                <Link href="/dashboard/settings/billing">billing settings</Link> and you will not
                be charged at all. Cancelling mid-trial ends your Pro access immediately rather
                than at the end of the trial period, because no payment has been taken for a period
                to honour.
              </p>
            </div>

            <div className={styles.section}>
              <h2>Refunds After Your Trial</h2>
              <p>
                Because you get full access to Sendabrief Pro before you are ever charged, we
                generally do not offer refunds once your trial converts to a paid subscription.
                If something is genuinely wrong, such as a billing error, a duplicate charge, or a
                real problem with the product, email{" "}
                <a href="mailto:support@sendabrief.com">support@sendabrief.com</a> and we will
                review it. We process approved refunds within 1 business day and funds typically
                appear within 5–10 business days depending on your bank.
              </p>
            </div>

            <div className={styles.section}>
              <h2>Renewals</h2>
              <p>
                Your subscription renews automatically each month until you cancel. Your next
                renewal date is always shown in your{" "}
                <Link href="/dashboard/settings/billing">billing settings</Link>. Refunds are not
                available for renewals after your first billing cycle, so cancel before your
                renewal date to avoid being charged for another month.
              </p>
            </div>

            <div className={styles.section}>
              <h2>Cancellation</h2>
              <p>
                Only the workspace owner can cancel the subscription, from{" "}
                <Link href="/dashboard/settings/billing">billing settings</Link>. If you cancel
                during your trial, Pro access ends immediately and you are never charged. If you
                cancel after you have been charged, you keep Pro access until the end of the
                billing period you have already paid for, and the workspace then reverts to the
                Free plan automatically.
              </p>
              <p>
                Your existing SOPs are always preserved on cancellation and nothing is deleted, but
                Pro-only features (teams, grants, guest tasks, tags and folders,
                version history, analytics, translations, embeds, client portals, export without
                the Sendabrief footer, API, and webhooks) stop working, and creating new SOPs is
                subject to the Free plan&apos;s limits. Scheduled review cycles, share links, and
                PDF/Word export keep working, since all three are included on the Free plan. Deleting your account is a separate action
                and does delete your data. See our <Link href="/privacy">Privacy Policy</Link>.
              </p>
            </div>

            <div className={styles.section}>
              <h2>Plan Changes and Promotional Codes</h2>
              <p>
                If you change plans mid-cycle, Lemon Squeezy handles the proration automatically:
                upgrades are charged immediately for the remainder of the period, and downgrades
                take effect at the start of your next billing period rather than refunding the
                current one.
              </p>
              <p>
                Promotional codes grant complimentary Pro access for a fixed number of months. They
                are not a purchase, have no cash value, and are not refundable or exchangeable.
              </p>
            </div>

            <div className={styles.section}>
              <h2>Payment Processing</h2>
              <p>
                Payments and refunds are processed by Lemon Squeezy, our authorised merchant of
                record. Lemon Squeezy acts as the reseller of Sendabrief subscriptions and handles
                all payment compliance, tax, and invoicing on our behalf. Nothing in this policy
                limits any statutory refund or cancellation rights you have under the consumer law
                of your country.
              </p>
            </div>

            <div className={styles.section}>
              <h2>Contact</h2>
              <p>
                Questions about billing or refunds?{" "}
                <a href="mailto:support@sendabrief.com">support@sendabrief.com</a>
              </p>
            </div>
          </div>
        </div>
      </main>
      <PublicFooter />
    </>
  );
}
