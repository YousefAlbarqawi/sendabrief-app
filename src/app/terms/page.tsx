import Link from "next/link";
import type { Metadata } from "next";
import { PublicNav } from "@/components/PublicNav";
import { PublicFooter } from "@/components/PublicFooter";
import styles from "../legal.module.css";

const URL = "https://sendabrief.com/terms";
const DESCRIPTION =
  "Sendabrief Terms of Service. The rules for using our AI SOP generator and SOP library, our obligations, and yours.";

export const metadata: Metadata = {
  // The root layout's title template appends " | Sendabrief", so the brand is
  // not repeated here.
  title: "Terms of Service",
  description: DESCRIPTION,
  alternates: { canonical: URL },
  // Without its own openGraph block this page inherited the root one wholesale,
  // so a shared /terms link carried og:url of the homepage along with the
  // homepage's title and description.
  openGraph: {
    title: "Terms of Service",
    description: DESCRIPTION,
    url: URL,
    type: "website",
    images: ["/opengraph-image"],
  },
};

export default function TermsPage(): JSX.Element {
  return (
    <>
      <PublicNav />
      <main className={styles.page}>
        <div className={styles.container}>
          <Link href="/" className={styles.back}>← Back to home</Link>

          <div className={styles.header}>
            <h1 className={styles.title}>Terms of Service</h1>
            <p className={styles.updated}>Last updated: August 15, 2026</p>
          </div>

          <div className={styles.body}>
            <div className={styles.section}>
              <h2>1. Acceptance of Terms</h2>
              <p>
                By accessing or using Sendabrief (&quot;the Service&quot;), you agree to be bound
                by these Terms of Service. If you do not agree, do not use the Service.
              </p>
            </div>

            <div className={styles.section}>
              <h2>2. Description of Service</h2>
              <p>
                Sendabrief is an AI-powered platform for creating, storing, and governing Standard
                Operating Procedures (SOPs). You can create a SOP in five ways: write it manually,
                upload a document (PDF, Word, or PowerPoint), describe the process in text or by
                voice, supply a meeting transcript or recording, or import a click-by-click session
                captured with the Sendabrief browser extension.
              </p>
              <p>
                Around that library, the Service provides version history, a draft review and
                approval workflow, teams and roles, per-SOP access grants, guest task assignments,
                tags and folders, scheduled review cycles, read confirmation tracking, usage
                analytics, machine translation, PDF and Word export, public share links, embeds,
                client portals, a public REST API, and outbound webhooks. Availability of these
                features depends on your plan.
              </p>
            </div>

            <div className={styles.section}>
              <h2>3. Accounts and Workspaces</h2>
              <p>
                You must create an account to use the Service. Accounts are grouped into a
                workspace with a single owner. You are responsible for maintaining the
                confidentiality of your credentials and for all activity under your account, and
                you must provide accurate and complete information during registration.
              </p>
              <p>
                The workspace owner and any managers control who has access to the workspace and at
                what level: account-wide roles (owner, manager, editor, member), per-team roles
                (manager, member, read-only), and per-SOP access grants. Owners and managers may
                also issue access that does not require a Sendabrief account at all: guest task
                links, public share links, embeds, and client portals. Anyone holding such a link
                can view the content it points to, so you are responsible for who you send those
                links to and for revoking them when access should end.
              </p>
              <p>
                Workspace ownership may be transferred by the owner to an existing manager. API
                keys and webhook secrets are shown once at creation and are your responsibility to
                store securely.
              </p>
            </div>

            <div className={styles.section}>
              <h2>4. Acceptable Use</h2>
              <p>You agree not to:</p>
              <ul>
                <li>Use the Service for any unlawful purpose</li>
                <li>
                  Upload recordings, transcripts, documents, or screen captures you do not have the
                  right to share, including recordings of meetings or calls made without the
                  consent required in the participants&apos; jurisdiction
                </li>
                <li>
                  Upload special-category or regulated personal data (for example health, financial
                  account, or government identifier data) that you are not permitted to process
                  through a third-party service
                </li>
                <li>Attempt to reverse-engineer, probe, or circumvent the Service, its plan limits, or its access controls</li>
                <li>Exceed documented API rate limits, or use automated means to place unreasonable load on the Service</li>
                <li>Resell or sublicense access to the Service without permission</li>
                <li>Use the Service to generate content that violates applicable laws or infringes the rights of others</li>
              </ul>
            </div>

            <div className={styles.section}>
              <h2>5. Your Content</h2>
              <p>
                You retain ownership of all content you submit to the Service: documents,
                recordings, transcripts, voice notes, screenshots, narration, and the SOPs produced
                from them. By submitting content, you grant Sendabrief a limited licence to store
                and process it, and to transmit it to the subprocessors listed in our{" "}
                <Link href="/privacy">Privacy Policy</Link>, solely for the purpose of providing
                the Service to you. Neither we nor our AI providers use your content to train AI
                models.
              </p>
              <p>
                Where you submit content about other people (teammates you invite, guests you
                assign a SOP to, or individuals appearing in a recording or screenshot), you
                confirm you have the authority to provide that content to us for processing.
              </p>
            </div>

            <div className={styles.section}>
              <h2>6. Plans, Billing, and Payments</h2>
              <p>
                Sendabrief offers a Free plan and a paid plan, Sendabrief Pro, at $49 per month
                with no per-seat fees. Pro includes a 14-day free trial; a payment method is
                required to start the trial and you are not charged until the trial ends. Paid
                subscriptions are then billed in advance on a monthly basis and renew
                automatically until cancelled.
              </p>
              <p>
                Payments are processed by Lemon Squeezy, our authorised reseller and merchant of
                record. By subscribing, you agree to Lemon Squeezy&apos;s terms. Prices are subject
                to change with 30 days&apos; notice. Promotional codes, where issued, grant
                complimentary access for a fixed number of months, have no cash value, and are not
                a purchased subscription. See our <Link href="/refund">Refund Policy</Link> for
                trial, renewal, and cancellation terms.
              </p>
            </div>

            <div className={styles.section}>
              <h2>7. Plan Limits</h2>
              <p>
                The Free plan is limited to 5 SOPs and 1 member. The 5-SOP limit is a lifetime
                cap on SOPs created, not a monthly allowance. The Free plan includes scheduled
                review cycles, read-only share links, and PDF and Word export; those exports carry
                a small &quot;Generated by Sendabrief&quot; footer credit. Features listed as Pro,
                including teams, per-SOP
                grants, guest tasks, tags and folders, version history, conflict
                detection, analytics, translations, embeds, client portals, export without the
                Sendabrief footer and under your own branding, API access, and webhooks, are
                unavailable on the Free plan. Sendabrief reserves the right to modify plan limits
                with reasonable notice.
              </p>
            </div>

            <div className={styles.section}>
              <h2>8. AI Output and Disclaimer of Warranties</h2>
              <p>
                The Service is provided &quot;as is&quot; without warranties of any kind, express or
                implied. SOPs are generated by AI models from the material you supply, and
                transcription and translation are likewise machine-produced. Output may be
                incomplete, inaccurate, or misleading. You are responsible for reviewing and
                validating all generated SOPs, transcripts, and translations before relying on them
                operationally or publishing them to your team, clients, or guests.
              </p>
            </div>

            <div className={styles.section}>
              <h2>9. Limitation of Liability</h2>
              <p>
                To the maximum extent permitted by law, Sendabrief shall not be liable for any
                indirect, incidental, or consequential damages arising from your use of the Service.
                Our total liability shall not exceed the amount you paid in the 12 months preceding
                the claim.
              </p>
            </div>

            <div className={styles.section}>
              <h2>10. Termination</h2>
              <p>
                We may suspend or terminate your account if you violate these Terms. You may cancel
                your subscription or delete your account at any time from Settings. Deleting your
                account permanently deletes your workspace and its SOPs, as described in our{" "}
                <Link href="/privacy">Privacy Policy</Link>. Cancelling a paid subscription without
                deleting your account returns the workspace to the Free plan and locks Pro
                features, but does not delete your SOPs.
              </p>
            </div>

            <div className={styles.section}>
              <h2>11. Changes to Terms</h2>
              <p>
                We may update these Terms from time to time. We will notify you by email of material
                changes. Continued use of the Service after changes constitutes acceptance.
              </p>
            </div>

            <div className={styles.section}>
              <h2>12. Governing Law and Disputes</h2>
              <p>
                These Terms and any dispute arising out of them or out of your use of the Service
                are governed by the laws of the Hashemite Kingdom of Jordan, without regard to
                conflict-of-law rules. The competent courts of Amman, Jordan have exclusive
                jurisdiction, and you and Sendabrief submit to that jurisdiction.
              </p>
              <p>
                Before filing a claim, please contact us at{" "}
                <a href="mailto:support@sendabrief.com">support@sendabrief.com</a> so we can try to
                resolve the matter directly. If you are a consumer resident in the European Union,
                the United Kingdom, or another jurisdiction whose law gives you non-waivable rights
                to bring proceedings locally or to the protection of your home country&apos;s
                consumer law, nothing in this section limits those rights.
              </p>
            </div>

            <div className={styles.section}>
              <h2>13. Contact</h2>
              <p>
                Questions about these Terms?{" "}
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
