import type { ReactNode } from "react";
import { ImageIcon, ShieldCheck, Video } from "lucide-react";
import styles from "@/app/home.module.css";

/**
 * The above-the-fold product visual.
 *
 * This is a faithful render of the real SOP view at /dashboard/sops/[id],
 * with the same stat strip, numbered steps, decision branch, role tags, and
 * approval pill, rather than stock imagery, which reads as inauthentic and
 * undercuts the "will this actually produce something usable?" objection.
 *
 * SWAP POINT: when a real captured screenshot exists, replace everything
 * inside `.previewBody` with a single next/image <Image> at 2x and keep the
 * surrounding `.previewFrame` / `.previewChrome` markup as-is.
 */

interface PreviewStep {
  readonly n: number;
  readonly text: ReactNode;
  readonly role: string;
  readonly branches?: ReadonlyArray<{ readonly label: string; readonly target: string }>;
  readonly shot?: boolean;
}

const STEPS: ReadonlyArray<PreviewStep> = [
  {
    n: 1,
    text: (
      <>
        Open the shared <b>Refunds</b> queue and confirm the order is inside the
        30-day window.
      </>
    ),
    role: "Support",
  },
  {
    n: 2,
    text: <>Check whether the customer has an active subscription.</>,
    role: "Support",
    branches: [
      { label: "Yes", target: "Go to step 3" },
      { label: "No", target: "Go to step 5" },
    ],
  },
  {
    n: 3,
    text: (
      <>
        Issue the refund in <b>Lemon Squeezy</b> and paste the receipt ID into
        the ticket.
      </>
    ),
    role: "Finance",
    shot: true,
  },
];

export function SopPreviewCard(): JSX.Element {
  return (
    <div>
      <div className={styles.previewFrame}>
        <div className={styles.previewChrome}>
          <div className={styles.previewDots} aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <span className={styles.previewUrl}>
            sendabrief.com/dashboard/sops/handling-a-refund-request
          </span>
        </div>

        <div className={styles.previewBody}>
          <h2 className={styles.previewTitle}>Handling a refund request</h2>

          <div className={styles.previewStrip}>
            <span className={styles.previewBadge}>
              <Video size={11} aria-hidden="true" />
              From a meeting recording
            </span>
            <span className={styles.previewApproved}>
              <ShieldCheck size={11} aria-hidden="true" />
              Approved
            </span>
            <span className={styles.previewDot} aria-hidden="true">·</span>
            <span>9 steps</span>
            <span className={styles.previewDot} aria-hidden="true">·</span>
            <span>Review due in 84 days</span>
          </div>

          <div className={styles.previewTrigger}>
            <span className={styles.previewTriggerLabel}>Trigger</span>
            <span className={styles.previewTriggerValue}>
              A customer asks for a refund in the support inbox
            </span>
          </div>

          <div className={styles.previewSteps}>
            {STEPS.map((step) => (
              <div key={step.n} className={styles.previewStep}>
                <span className={styles.previewStepNum} aria-hidden="true">
                  {step.n}
                </span>
                <div>
                  <span className={styles.previewStepText}>{step.text}</span>
                  <span className={styles.previewRole}>{step.role}</span>

                  {step.branches && (
                    <div className={styles.previewBranch}>
                      {step.branches.map((branch) => (
                        <span key={branch.label} className={styles.previewBranchItem}>
                          <span className={styles.previewBranchLabel}>{branch.label}</span>
                          {" → "}
                          {branch.target}
                        </span>
                      ))}
                    </div>
                  )}

                  {step.shot && (
                    <div className={styles.previewShot}>
                      <ImageIcon size={12} aria-hidden="true" />
                      Screenshot captured at this click
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className={styles.previewFooter}>
            <span className={styles.previewChip}>Support</span>
            <span className={styles.previewChip}>Finance</span>
            <span className={styles.previewChip}>#billing</span>
            <span className={styles.previewChip}>Customer Ops</span>
          </div>
        </div>
      </div>

      <p className={styles.previewCaption}>
        What you get back: numbered steps, roles, decision branches, and a
        review date, not a wall of transcript.
      </p>
    </div>
  );
}
