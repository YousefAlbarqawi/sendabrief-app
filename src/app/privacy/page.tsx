import Link from "next/link";
import type { Metadata } from "next";
import { PublicNav } from "@/components/PublicNav";
import { PublicFooter } from "@/components/PublicFooter";
import styles from "../legal.module.css";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "Read Sendabrief's privacy policy. We explain what data we collect, who processes it, how it is used, and how it is protected.",
  alternates: {
    canonical: "https://sendabrief.com/privacy",
  },
  openGraph: {
    title: "Privacy Policy | Sendabrief",
    description: "Read Sendabrief's privacy policy.",
    url: "https://sendabrief.com/privacy",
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

export default function PrivacyPage(): JSX.Element {
  return (
    <>
      <PublicNav />
      <main className={styles.page}>
        <div className={styles.container}>
          <Link href="/" className={styles.back}>← Back to home</Link>

          <div className={styles.header}>
            <h1 className={styles.title}>Privacy Policy</h1>
            <p className={styles.updated}>Last updated: August 14, 2026</p>
          </div>

          <div className={styles.body}>
            <div className={styles.section}>
              <h2>1. Who We Are</h2>
              <p>
                Sendabrief (&quot;we&quot;, &quot;us&quot;, &quot;our&quot;) operates the
                sendabrief.com service and is based in Jordan. Contact us at{" "}
                <a href="mailto:support@sendabrief.com">support@sendabrief.com</a>.
              </p>
              <p>
                For personal data that you upload about other people (teammates, guests, or people
                appearing in a recording or screenshot), you are the controller of that data and we
                act as a processor on your behalf.
              </p>
            </div>

            <div className={styles.section}>
              <h2>2. Information We Collect</h2>
              <p>We collect the following categories of information:</p>
              <ul>
                <li>
                  <strong>Account data:</strong> your email address and a hashed password, managed
                  by Supabase Auth. If you sign in with Google, we receive your email address and
                  basic profile information from Google instead of a password
                </li>
                <li>
                  <strong>Workspace data:</strong> workspace name, your role, team memberships,
                  per-SOP access grants, and branding you upload (logo, colour, display name)
                </li>
                <li>
                  <strong>Content you submit:</strong> documents you upload (PDF, Word,
                  PowerPoint), meeting recordings and transcripts, voice notes, click-by-click
                  screenshots and narration audio captured by our browser extension, and any text
                  you type, plus the SOPs, drafts, versions, and translations generated from them
                </li>
                <li>
                  <strong>People you tell us about:</strong> the names and email addresses of
                  teammates you invite and of guests you assign a SOP task to, and any personal
                  data contained in the material you upload
                </li>
                <li>
                  <strong>Usage data:</strong> library search queries (including searches that
                  returned no results), step-level progress when someone runs through a SOP, SOP
                  views and read confirmations, webhook delivery logs, and API key usage metadata,
                  all associated with the acting workspace member
                </li>
                <li>
                  <strong>Billing data:</strong> subscription status, plan, and a Lemon Squeezy
                  customer and subscription identifier. We never receive or store card numbers
                </li>
                <li>
                  <strong>Browsing data on our public pages:</strong> pages viewed, links and
                  buttons clicked, scroll depth, referring site and campaign parameters, browser,
                  operating system, device type, approximate location derived from your IP
                  address, and a session replay. We set a persistent identifier in your browser
                  so repeat visits are recognised. This is collected by default rather than on
                  request. Anything you type is masked, and this does not run on your dashboard,
                  on SOPs shared with you, or on sign-in pages. See section 10
                </li>
              </ul>
            </div>

            <div className={styles.section}>
              <h2>3. How We Use Your Information</h2>
              <ul>
                <li>To provide the Service: generating, storing, versioning, exporting, translating, and sharing your SOPs</li>
                <li>To authenticate your account, enforce access controls, and protect against fraud and abuse</li>
                <li>To show your workspace its own usage analytics (what people search for, which SOPs get read and completed)</li>
                <li>To process payments and manage subscriptions via our merchant of record, Lemon Squeezy</li>
                <li>
                  To send account and workflow email: sign-up confirmation, password reset,
                  workspace and team invitations, guest task links, trial and billing notices, and
                  review reminders an owner or manager chooses to send
                </li>
                <li>To respond to support requests</li>
              </ul>
              <p>
                We do <strong>not</strong> use your submitted content to train AI models, sell your
                data, or share it with third parties for marketing purposes. We do not run
                advertising, and we do not track you across other websites.
              </p>
              <p>
                We also record how our public pages are used, including session replays, to
                find where the site is confusing. This runs by default and is described in
                section 10. <strong>Your SOP library is never recorded</strong>, and neither is
                any SOP shared with you by someone else.
              </p>
            </div>

            <div className={styles.section}>
              <h2>4. AI and Transcription Processing</h2>
              <p>
                Text, documents, transcripts, and step content you submit are sent to
                Anthropic&apos;s Claude API to generate and translate SOPs, to detect conflicts with
                existing SOPs, and to draft titles and step text. Audio and video you submit
                (meeting recordings, voice notes, and extension narration) are sent to Groq&apos;s
                Whisper API for transcription. Both are used only to produce the output you asked
                for, and their API terms prohibit training on your content.
              </p>
              <p>
                Our browser extension captures screenshots, never video. Before a screenshot leaves
                your browser, visible email addresses, phone numbers, national identifiers, and
                payment card numbers are detected and masked client-side. This is an automated
                pattern-matching safeguard, not a guarantee, so review captured screenshots before
                sharing a SOP.
              </p>
            </div>

            <div className={styles.section}>
              <h2>5. Data Storage and Security</h2>
              <p>
                Your data is stored in Supabase (Postgres, Auth, and Storage, hosted on AWS in
                Frankfurt, Germany) and encrypted at rest and in transit. Uploaded documents,
                audio, extension screenshots, and brand logos are held in Supabase Storage.
                Workspace data is isolated by
                Postgres row-level security, and access within a workspace is further restricted by
                role, team membership, and per-SOP grants. API keys are stored only as SHA-256
                hashes.
              </p>
              <p>
                Share links, embeds, and client portals are secured by an unguessable URL token
                rather than a login. Anyone with the link can view that content until the token is
                revoked from your dashboard.
              </p>
            </div>

            <div className={styles.section}>
              <h2>6. Third-Party Services and Subprocessors</h2>
              <ul>
                <li><strong>Supabase</strong>: database, authentication, and file storage (on AWS, Frankfurt)</li>
                <li><strong>Vercel</strong>: application hosting, edge delivery, and aggregate web analytics</li>
                <li><strong>PostHog</strong> (EU region): product analytics and session replay on our public pages. Not used on your dashboard or on shared SOPs</li>
                <li><strong>Anthropic</strong>: AI generation, extraction, translation, and conflict detection</li>
                <li><strong>Groq</strong>: speech-to-text transcription of audio and video you submit</li>
                <li><strong>Resend</strong>: transactional and workflow email delivery</li>
                <li><strong>Lemon Squeezy</strong>: payment processing and merchant of record</li>
                <li><strong>Google</strong>: optional sign-in, if you choose Google OAuth</li>
              </ul>
              <p>
                If you configure webhooks or use our public API, data about your SOPs is sent to
                the endpoints and integrations you choose. Those destinations are outside our
                control and are your responsibility.
              </p>
              <p>
                We will give notice before adding or replacing a subprocessor that processes your
                content. If you need a data processing agreement covering our handling of personal
                data on your behalf, email{" "}
                <a href="mailto:support@sendabrief.com">support@sendabrief.com</a> and we will
                provide one.
              </p>
            </div>

            <div className={styles.section}>
              <h2>7. International Transfers</h2>
              <p>
                Your account data, SOPs, and uploaded files are stored in the European Union
                (Frankfurt). Some of the subprocessors listed above operate outside the EU,
                primarily in the United States: content is transmitted to Anthropic and Groq for
                generation and transcription, to Resend for email delivery, and to Lemon Squeezy
                for payment processing. Those transfers rely on the European Commission&apos;s
                Standard Contractual Clauses or an equivalent transfer mechanism in each
                provider&apos;s terms.
              </p>
              <p>
                We operate from Jordan, so our own staff access to the systems described above
                takes place from outside the European Economic Area. Jordan is not currently the
                subject of an EU adequacy decision, and we rely on Standard Contractual Clauses and
                appropriate technical and organisational safeguards for that access. You may
                request details of the safeguards in place at{" "}
                <a href="mailto:support@sendabrief.com">support@sendabrief.com</a>.
              </p>
            </div>

            <div className={styles.section}>
              <h2>8. Data Retention and Deletion</h2>
              <p>
                We retain your data for as long as your account is active. Deleting your account
                from Settings immediately and permanently deletes your workspace and everything
                scoped to it: SOPs, versions, drafts, translations, teams, grants, guest records,
                invitations, analytics events, API keys, and webhooks. Files you uploaded to
                storage (documents, recordings, screenshots, logos) are purged in the same
                operation, which also invalidates any signed URLs pointing at them. Backups held
                by our infrastructure providers roll off on their own schedules.
              </p>
              <p>
                Guest access links and invitations expire on their own (guest access defaults to 14
                days) and can be revoked at any time. Records we are required to keep for legal or
                accounting purposes, such as billing records held by our merchant of record, are
                retained for the period required by law.
              </p>
              <p>
                The browsing data described in sections 2 and 10 is held separately by PostHog and
                is <strong>not</strong> removed when you delete your account, because it is tied to
                a browser identifier rather than to your account and is also collected from
                visitors who never create one. It is retained for as long as PostHog&apos;s
                retention settings for our project allow. To have it deleted, email us using the
                address in section 13 and we will remove the records associated with your browser
                identifier.
              </p>
            </div>

            <div className={styles.section}>
              <h2>9. Your Rights</h2>
              <p>
                Depending on where you live, you may have the right to:
              </p>
              <ul>
                <li>Access the personal data we hold about you</li>
                <li>Request correction of inaccurate data</li>
                <li>Request deletion of your account and all associated data</li>
                <li>Export your SOPs as PDF or Word documents, or retrieve them through our API</li>
                <li>Object to or restrict certain processing, and withdraw consent where processing is based on it</li>
                <li>Lodge a complaint with your local data protection authority</li>
              </ul>
              <p>
                To exercise these rights, email{" "}
                <a href="mailto:support@sendabrief.com">support@sendabrief.com</a>. If you are a
                member of someone else&apos;s workspace, or a guest who received a task link, we
                may need to direct your request to the workspace owner, who controls that data.
              </p>
            </div>

            <div className={styles.section}>
              <h2>10. Cookies, local storage, and session replay</h2>
              <p>
                <strong>Essential.</strong> Cookies required for authentication and session
                management. These cannot be turned off without breaking sign-in.
              </p>
              <p>
                <strong>Aggregate analytics.</strong> Vercel Web Analytics counts page views
                without cookies and without identifying you.
              </p>
              <p>
                <strong>Product analytics and session replay.</strong>{" "}
                PostHog (EU region) records how you move through our public pages, which
                elements you click, and a replay of the session, so we can find where the site
                is confusing. This runs by default and sets an identifier in your browser.
                Specifically:
              </p>
              <ul>
                <li>
                  <strong>Anything you type is hidden.</strong> All form fields and text inputs
                  are masked before a recording leaves your browser, so we never see what you
                  wrote.
                </li>
                <li>
                  <strong>Your dashboard is never recorded.</strong> Recording is switched off
                  entirely on your SOP library and settings, so your own operational documents
                  are never captured.
                </li>
                <li>
                  <strong>Shared SOPs are never recorded.</strong> If someone sent you a share
                  link, an embed, a client portal, or a task link, none of it is recorded. You
                  have no account with us and we do not collect behavioural data from you.
                </li>
                <li>
                  <strong>Sign-in pages are never recorded.</strong>
                </li>
                <li>
                  <strong>Content you generate at /try is hidden</strong>, even though it is not
                  a form field.
                </li>
              </ul>
              <p>
                To stop this, block <code>eu.i.posthog.com</code> in your browser or use an
                ad blocker or tracker blocker; most block it by default. Clearing this
                site&apos;s data removes the identifier, though a new one is set on your next
                visit. If you would like us to stop collecting this and delete what we hold
                about your visits, email us using the address in section 13.
              </p>
            </div>

            <div className={styles.section}>
              <h2>11. Children</h2>
              <p>
                Sendabrief is a business tool and is not directed at children. We do not knowingly
                collect personal data from anyone under 16.
              </p>
            </div>

            <div className={styles.section}>
              <h2>12. Changes to This Policy</h2>
              <p>
                We may update this Privacy Policy. We will notify you by email of material
                changes. Continued use of the Service after changes constitutes acceptance.
              </p>
            </div>

            <div className={styles.section}>
              <h2>13. Contact</h2>
              <p>
                Privacy questions or requests:{" "}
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
