import Link from "next/link";
import type { Metadata } from "next";
import { getSopDraft } from "@/app/actions/get-sop-draft";
import { diffSopDraft } from "@/features/sop-review/lib/diff-sop";
import { SopDraftReview } from "@/features/sop-review/components/SopDraftReview";
import styles from "@/app/dashboard/sops/new/new-sop.module.css";

interface Props {
  params: { draftId: string };
}

export const metadata: Metadata = { title: "Review SOP draft" };

export default async function SopDraftReviewPage({ params }: Props): Promise<JSX.Element> {
  const result = await getSopDraft(params.draftId);

  if (result.error || !result.draft) {
    return (
      <div className={styles.gatePage}>
        <div className={styles.gateContent}>
          <h1 className={styles.gateTitle}>Can&apos;t open this draft</h1>
          <p className={styles.gateBody}>
            {result.error ?? "This draft could not be found."}
          </p>
          <Link href="/dashboard/team" className={styles.backLink}>
            ← Back to team
          </Link>
        </div>
      </div>
    );
  }

  const { draft } = result;
  const diff = draft.live ? diffSopDraft(draft.live, draft.proposed) : null;

  return (
    <SopDraftReview
      draftId={draft.id}
      isNewSop={draft.isNewSop}
      submittedByLabel={draft.submittedByLabel}
      submittedAt={draft.submittedAt}
      isSubmitter={draft.isSubmitter}
      proposed={draft.proposed}
      live={draft.live}
      diff={diff}
    />
  );
}
